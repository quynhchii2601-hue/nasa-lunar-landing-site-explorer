"""Windows-enforced isolated workers. No FLINT import in the parent process."""

import ctypes
import hashlib
import json
import math
import os
import subprocess
import tempfile
import time
from dataclasses import asdict, dataclass
from pathlib import Path


@dataclass(frozen=True)
class HardLimits:
    wall_s: float = 15
    cpu_user_s: float = 10
    memory_bytes: int = 512 * 1024**2

    def __post_init__(self):
        if any(type(x) not in (int, float) or not math.isfinite(x) or x <= 0
               for x in (self.wall_s, self.cpu_user_s)):
            raise ValueError('Worker time limits must be finite and positive')
        if type(self.memory_bytes) is not int or self.memory_bytes < 16*1024**2:
            raise ValueError('Committed-memory limit must be an integer >= 16 MiB')


def run_command(command, cwd, limits=None):
    """Suspend → assign OS Job → resume. Kill entire Job on wall expiry/cleanup.

    Windows CPU limit measures user-mode CPU, memory limit measures committed
    memory, not RSS. Working set is measured separately. Unsupported OS fails
    closed. This is internal process control, never a client-supplied command.
    """
    limits = limits or HardLimits()
    started = time.perf_counter()
    report = dict(status='unresolved_budget', reason='enforcement_unavailable',
                  configured=asdict(limits), enforcement='windows_job_object',
                  memory_metric='committed_bytes', cpu_limit_metric='user_mode_seconds')
    if os.name != 'nt':
        return report | {'reason': 'unsupported_platform', 'wall_s': time.perf_counter()-started}
    from ctypes import wintypes as w
    size = ctypes.c_size_t

    class Basic(ctypes.Structure):
        _fields_ = [('process_time', ctypes.c_longlong), ('job_time', ctypes.c_longlong),
                    ('flags', w.DWORD), ('working_min', size), ('working_max', size),
                    ('active_limit', w.DWORD), ('affinity', size), ('priority', w.DWORD), ('scheduling', w.DWORD)]

    class IO(ctypes.Structure):
        _fields_ = [(n, ctypes.c_ulonglong) for n in ('read_ops','write_ops','other_ops','read_bytes','write_bytes','other_bytes')]

    class Extended(ctypes.Structure):
        _fields_ = [('basic', Basic), ('io', IO), ('process_memory', size), ('job_memory', size),
                    ('peak_process_memory', size), ('peak_job_memory', size)]

    class Accounting(ctypes.Structure):
        _fields_ = [(n, ctypes.c_longlong) for n in ('user','kernel','period_user','period_kernel')] + [
            (n, w.DWORD) for n in ('faults','total_processes','active_processes','terminated_processes')]

    class Memory(ctypes.Structure):
        _fields_ = [('cb', w.DWORD), ('faults', w.DWORD)] + [(n, size) for n in
            ('peak_working_set','working_set','peak_paged','paged','peak_nonpaged','nonpaged','pagefile','peak_pagefile')]

    class Startup(ctypes.Structure):
        _fields_ = [('cb', w.DWORD), ('reserved', w.LPWSTR), ('desktop', w.LPWSTR), ('title', w.LPWSTR)] + [
            (n, w.DWORD) for n in ('x','y','xs','ys','xc','yc','fill','flags')] + [
            ('show', w.WORD), ('reserved_count', w.WORD), ('reserved_bytes', ctypes.POINTER(ctypes.c_byte)),
            ('stdin', w.HANDLE), ('stdout', w.HANDLE), ('stderr', w.HANDLE)]

    class Process(ctypes.Structure):
        _fields_ = [('process', w.HANDLE), ('thread', w.HANDLE), ('pid', w.DWORD), ('tid', w.DWORD)]

    kernel = ctypes.WinDLL('kernel32', use_last_error=True)
    signatures = {
        'CreateJobObjectW': ([ctypes.c_void_p, w.LPCWSTR], w.HANDLE),
        'SetInformationJobObject': ([w.HANDLE, ctypes.c_int, ctypes.c_void_p, w.DWORD], w.BOOL),
        'QueryInformationJobObject': ([w.HANDLE, ctypes.c_int, ctypes.c_void_p, w.DWORD, ctypes.c_void_p], w.BOOL),
        'AssignProcessToJobObject': ([w.HANDLE, w.HANDLE], w.BOOL),
        'CreateProcessW': ([w.LPCWSTR, w.LPWSTR, ctypes.c_void_p, ctypes.c_void_p, w.BOOL, w.DWORD,
                            ctypes.c_void_p, w.LPCWSTR, ctypes.POINTER(Startup), ctypes.POINTER(Process)], w.BOOL),
        'ResumeThread': ([w.HANDLE], w.DWORD),
        'WaitForSingleObject': ([w.HANDLE, w.DWORD], w.DWORD),
        'TerminateJobObject': ([w.HANDLE, w.UINT], w.BOOL),
        'TerminateProcess': ([w.HANDLE, w.UINT], w.BOOL),
        'GetExitCodeProcess': ([w.HANDLE, ctypes.POINTER(w.DWORD)], w.BOOL),
        'CloseHandle': ([w.HANDLE], w.BOOL),
    }
    for name, (args, result) in signatures.items():
        fn = getattr(kernel, name); fn.argtypes = args; fn.restype = result
    psapi = ctypes.WinDLL('psapi', use_last_error=True)
    psapi.GetProcessMemoryInfo.argtypes = [w.HANDLE, ctypes.POINTER(Memory), w.DWORD]
    psapi.GetProcessMemoryInfo.restype = w.BOOL

    def require(ok):
        if not ok: raise ctypes.WinError(ctypes.get_last_error())

    job, proc, assigned = None, Process(), False
    try:
        job = kernel.CreateJobObjectW(None, None); require(job)
        info = Extended()
        # PROCESS_TIME | JOB_TIME | PROCESS_MEMORY | JOB_MEMORY |
        # KILL_ON_JOB_CLOSE | DIE_ON_UNHANDLED_EXCEPTION
        info.basic.flags = 0x2 | 0x4 | 0x100 | 0x200 | 0x2000 | 0x400
        info.basic.process_time = info.basic.job_time = max(1, int(limits.cpu_user_s*10_000_000))
        info.process_memory = info.job_memory = limits.memory_bytes
        require(kernel.SetInformationJobObject(job, 9, ctypes.byref(info), ctypes.sizeof(info)))
        startup = Startup(); startup.cb = ctypes.sizeof(startup)
        startup.flags = 1; startup.show = 0  # STARTF_USESHOWWINDOW / SW_HIDE
        cmdline = ctypes.create_unicode_buffer(subprocess.list2cmdline([str(s) for s in command]))
        # CREATE_SUSPENDED | CREATE_NO_WINDOW; no handles inherited.
        require(kernel.CreateProcessW(str(command[0]), cmdline, None, None, False,
                                       0x4 | 0x08000000, None, str(Path(cwd).resolve()),
                                       ctypes.byref(startup), ctypes.byref(proc)))
        require(kernel.AssignProcessToJobObject(job, proc.process)); assigned = True
        if kernel.ResumeThread(proc.thread) == 0xFFFFFFFF:
            raise ctypes.WinError(ctypes.get_last_error())
        report.update(pid=proc.pid, assigned_before_resume=True)
        reason = None
        while True:
            remaining = limits.wall_s - (time.perf_counter()-started)
            if remaining <= 0:
                require(kernel.TerminateJobObject(job, 0xE0000001))
                reason = 'wall_deadline'
                break
            outcome = kernel.WaitForSingleObject(proc.process, max(1, min(50, int(remaining*1000))))
            if outcome == 0: break
            if outcome != 258: raise ctypes.WinError(ctypes.get_last_error())
        if kernel.WaitForSingleObject(proc.process, 5000) != 0:
            raise OSError('worker did not exit after termination')
        exit_code = w.DWORD(); require(kernel.GetExitCodeProcess(proc.process, ctypes.byref(exit_code)))
        peak = Extended(); account = Accounting(); memory = Memory(); memory.cb = ctypes.sizeof(memory)
        require(kernel.QueryInformationJobObject(job, 9, ctypes.byref(peak), ctypes.sizeof(peak), None))
        require(kernel.QueryInformationJobObject(job, 1, ctypes.byref(account), ctypes.sizeof(account), None))
        require(psapi.GetProcessMemoryInfo(proc.process, ctypes.byref(memory), ctypes.sizeof(memory)))
        report.update(exit_code=exit_code.value, cpu_user_s=account.user/10_000_000,
                      cpu_kernel_s=account.kernel/10_000_000,
                      peak_committed_bytes=int(peak.peak_job_memory), peak_working_set_bytes=int(memory.peak_working_set))
        if reason:
            report['reason'] = reason
        elif exit_code.value == 0:
            report.update(status='completed', reason='worker_completed')
        else:
            # An exit code alone does not establish that memory caused a crash.
            report['reason'] = 'worker_exit_nonzero'
    except OSError as error:
        report.update(reason='enforcement_or_monitor_failed', error=str(error))
    finally:
        if proc.process:
            # Also clean up the unassigned, still-suspended failure path.
            if assigned and job: kernel.TerminateJobObject(job, 0xE0000002)
            else: kernel.TerminateProcess(proc.process, 0xE0000002)
            kernel.WaitForSingleObject(proc.process, 5000)
        for handle in (proc.thread, proc.process, job):
            if handle: kernel.CloseHandle(handle)
    report['wall_s'] = time.perf_counter()-started
    return report


def run_horizon(request, *, interpreter=None, limits=None):
    """Bounded IPC + fixed worker entrypoint; no raster/native call in parent."""
    root = Path(__file__).resolve().parents[1]
    executable = Path(interpreter) if interpreter else root/'horizon_v2/numerical_study/.venv/Scripts/python.exe'
    if not executable.is_file(): raise ValueError('Arb worker interpreter is missing')
    body = json.dumps(request, allow_nan=False, sort_keys=True).encode('utf-8')
    if len(body) > 2*1024**2: raise ValueError('Worker request exceeds 2 MiB; use smaller raster windows')
    identity = hashlib.sha256(body).hexdigest()
    with tempfile.TemporaryDirectory(prefix='nasa_arb_') as folder:
        source, output = Path(folder)/'request.json', Path(folder)/'result.json'
        source.write_bytes(body)
        execution = run_command([executable, '-s', '-m', 'horizon_v2.worker_child', str(source), str(output)], root, limits)
        if execution['status'] != 'completed':
            return dict(status='unresolved_budget', reason=execution['reason'], lower_witness=None, upper=None,
                        coverage_certified=False, execution=execution, request_sha256=identity)
        try:
            if output.stat().st_size > 2*1024**2: raise ValueError('result size limit')
            result = json.loads(output.read_text(encoding='utf-8'))
            if result['request_sha256'] != identity: raise ValueError('request/result identity mismatch')
            if result['status'] not in ('bounded_finite_model','unresolved_budget','unresolved_coverage','unresolved_topology'):
                raise ValueError('unsupported worker status')
        except (OSError, ValueError, KeyError, TypeError) as error:
            result = dict(status='unresolved_budget', reason='invalid_worker_output', error=str(error),
                          lower_witness=None, upper=None, coverage_certified=False, request_sha256=identity)
        return result | {'execution': execution}

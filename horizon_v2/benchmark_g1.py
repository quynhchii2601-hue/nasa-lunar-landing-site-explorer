"""Reproducible small-clip CPU/RAM benchmark for Horizon V2 G1."""
from __future__ import annotations

import ctypes
import ctypes.wintypes
import time
import sys
from pathlib import Path

import numpy as np
from rasterio.transform import from_origin

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from horizon_v2.engine import BilinearDEM, DEMStack, horizon_interval_exact_enclosure, horizon_stack_interval

RADIUS_M = 1_737_400.0


class _ProcessMemoryCounters(ctypes.Structure):
    _fields_ = [
        ("cb", ctypes.wintypes.DWORD), ("PageFaultCount", ctypes.wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t),
    ]


def peak_working_set_mib() -> float:
    if __import__("os").name != "nt":
        raise RuntimeError("This benchmark's peak working-set reader currently requires Windows")
    counters = _ProcessMemoryCounters()
    counters.cb = ctypes.sizeof(counters)
    psapi = ctypes.WinDLL("psapi")
    kernel = ctypes.WinDLL("kernel32")
    get_info = psapi.GetProcessMemoryInfo
    get_info.argtypes = [ctypes.wintypes.HANDLE, ctypes.POINTER(_ProcessMemoryCounters), ctypes.wintypes.DWORD]
    get_info.restype = ctypes.wintypes.BOOL
    if not get_info(kernel.GetCurrentProcess(), ctypes.byref(counters), counters.cb):
        raise ctypes.WinError()
    return counters.PeakWorkingSetSize / 1024**2


def run_single(size: int) -> None:
    yy, xx = np.mgrid[:size, :size]
    center = size // 2
    heights = 500.0 * np.exp(-((xx-center)**2 + (yy-(center-30))**2) / 2.0)
    dem = BilinearDEM(heights, from_origin(-size/2, size/2, 1, 1), RADIUS_M)
    wall = time.perf_counter(); cpu = time.process_time()
    result = horizon_interval_exact_enclosure(
        dem, 0, -90, 0, 2, 0, 40, tolerance_deg=.02, max_evaluations=20_000)
    wall_s = time.perf_counter()-wall; cpu_s = time.process_time()-cpu
    width = result.upper_deg-result.lower_deg if result.lower_deg is not None else float("nan")
    print(f"single,{size}x{size},{wall_s:.5f},{cpu_s:.5f},{peak_working_set_mib():.2f},"
          f"{result.evaluations},{width:.8f},{result.status}")


def run_stack() -> None:
    layers = []
    for pixel, extent, height in ((1, 64, 0), (4, 128, 20), (16, 256, 40)):
        count = int(2*extent/pixel)
        layers.append(BilinearDEM(np.full((count, count), height),
                                  from_origin(-extent, extent, pixel, pixel), RADIUS_M,
                                  source_id=f"{pixel}m"))
    wall = time.perf_counter(); cpu = time.process_time()
    result = horizon_stack_interval(DEMStack(layers), 0, -90, 0, 2, 0, 100,
                                    tolerance_deg=.1, max_evaluations=20_000)
    wall_s = time.perf_counter()-wall; cpu_s = time.process_time()-cpu
    width = result.upper_deg-result.lower_deg if result.lower_deg is not None else float("nan")
    print(f"stack,1/4/16m,{wall_s:.5f},{cpu_s:.5f},{peak_working_set_mib():.2f},"
          f"{result.evaluations},{width:.8f},{result.status}")


if __name__ == "__main__":
    print("case,clip,wall_s,cpu_s,peak_working_set_MiB,evaluations,envelope_width_deg,status")
    for clip_size in (128, 256, 512):
        run_single(clip_size)
    run_stack()

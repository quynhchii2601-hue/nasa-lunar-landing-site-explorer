"""Arb adapter. Public scalar inputs are exact declarations, never libm floats."""
from contextlib import contextmanager
from dataclasses import dataclass
from fractions import Fraction
from threading import RLock
import ctypes
import os
import time

from flint import arb, fmpq, ctx

_LOCK = RLock()
_MEMORY_READER = None


class Unresolved(Exception):
    pass


def exact(value):
    if isinstance(value, bool) or not isinstance(value, (int, str, Fraction)):
        raise TypeError('Declare int/decimal string/Fraction; float geometry is forbidden')
    return Fraction(value)


def stored_binary(value):
    """Explicitly declare a stored IEEE sample as the fixed model value.

    This does NOT recover any pre-rounding value or validate its provenance.
    Never use this to certify a libm-derived geometry vector.
    """
    return Fraction.from_float(value)


def ball(value):
    q = exact(value)
    return arb(fmpq(q.numerator, q.denominator))


def interval(lo, hi):
    lo, hi = exact(lo), exact(hi)
    if lo > hi:
        raise ValueError('Reversed interval')
    return arb(fmpq((lo+hi).numerator, (lo+hi).denominator)/2,
               ball((hi-lo)/2))


def endpoint(value):
    m, e = value.man_exp()
    return Fraction(int(m))*Fraction(2)**int(e)


def bounds(value):
    if not value.is_finite():
        raise Unresolved('nonfinite_ball')
    return endpoint(value.lower()), endpoint(value.upper())


def compare(a, b):
    if a < b: return 'less'
    if a > b: return 'greater'
    if a.is_exact() and b.is_exact() and a == b: return 'equal'
    return 'overlap'


def acos(value):
    lo,hi=bounds(value)
    if lo < -1 or hi > 1: raise Unresolved('acos_domain_not_proven')
    result=value.acos();bounds(result)
    return result


@contextmanager
def precision(bits):
    # Serializes all adapter-owned context changes; foreign FLINT users must
    # not change ctx concurrently. Process isolation is the deployment policy.
    with _LOCK, ctx.workprec(bits):
        yield


def working_set():
    global _MEMORY_READER
    if os.name != 'nt':
        raise Unresolved('rss_monitor_requires_windows')
    if _MEMORY_READER is None:
        from ctypes import wintypes as w
        class Counters(ctypes.Structure):
            _fields_ = [('cb',w.DWORD),('faults',w.DWORD)]+[(n,ctypes.c_size_t) for n in
                ('peak','rss','p1','p2','p3','p4','p5','p6')]
        f=ctypes.WinDLL('psapi').GetProcessMemoryInfo
        f.argtypes=[w.HANDLE,ctypes.POINTER(Counters),w.DWORD]; f.restype=w.BOOL
        current=ctypes.WinDLL('kernel32').GetCurrentProcess;current.restype=w.HANDLE
        _MEMORY_READER=(Counters,f,current())
    Counters,f,handle=_MEMORY_READER
    c=Counters(); c.cb=ctypes.sizeof(c)
    if not f(handle,ctypes.byref(c),c.cb):
        raise Unresolved('rss_monitor_failed')
    return c.rss


@dataclass
class Limits:
    cpu_s: float = 10.
    ram_bytes: int = 512*1024**2
    nodes: int = 20000
    max_bits: int = 512


class Budget:
    def __init__(self, limits=None):
        self.limits=limits or Limits(); self.start=time.process_time(); self.used=0

    def tick(self):
        self.used+=1
        if self.used>self.limits.nodes: raise Unresolved('node_budget')
        if time.process_time()-self.start>self.limits.cpu_s: raise Unresolved('cpu_budget')
        if working_set()>self.limits.ram_bytes: raise Unresolved('ram_budget')


def escalate(operation, budget, precisions=(128,256,512)):
    reason='precision_exhausted'
    for bits in precisions:
        budget.tick()
        if not isinstance(bits,int) or bits<32 or bits>budget.limits.max_bits:
            raise Unresolved('precision_budget')
        try:
            with precision(bits): return operation(bits)
        except Unresolved as error:
            reason=str(error)
    raise Unresolved(reason)


def enu(lon, lat):
    lon,lat=ball(lon)/180,ball(lat)/180
    sl,cl=lon.sin_pi(),lon.cos_pi(); sp,cp=lat.sin_pi(),lat.cos_pi()
    return ((cp*cl,cp*sl,sp),(-sl,cl,arb(0)),(-sp*cl,-sp*sl,cp))


def arc(lon, lat, az, distance, radius):
    up,east,north=enu(lon,lat); a=ball(az)/180
    tangent=tuple(a.sin_pi()*e+a.cos_pi()*n for e,n in zip(east,north))
    t=distance/ball(radius)
    return tuple(t.cos()*u+t.sin()*v for u,v in zip(up,tangent))


def project(q, radius):
    den=1-q[2]
    if not den>0: raise Unresolved('projection_denominator')
    return 2*ball(radius)*q[1]/den, 2*ball(radius)*q[0]/den


def elevation(distance, height, radius, ground, agl):
    r=ball(radius); ro=r+ball(ground)+ball(agl); rt=r+height
    if not (r>0 and ro>0 and rt>0): raise Unresolved('radial_domain')
    t=distance/r
    y=rt*t.cos()-ro; x=rt*t.sin()
    if x.contains(0) and y.contains(0): raise Unresolved('observer_origin_ambiguous')
    result=arb.atan2(y,x)*180/arb.pi()
    bounds(result)
    return result


@dataclass(frozen=True)
class RootEvent:
    lo: Fraction
    hi: Fraction
    kind: str


def isolate(c,a,b,lo,hi,budget,tolerance='0.00000001'):
    """Interval exclusion + monotonicity/IVT; every nonexcluded box is retained.

    Coefficients may be Arb balls constructed from certified geometry. A
    repeated/tangent root whose existence is not proven remains unresolved.
    """
    if all(x.is_exact() and x==0 for x in (c,a,b)):
        return [RootEvent(exact(lo),exact(hi),'coincident')]
    queue=[(exact(lo),exact(hi))]; events=[];tol=exact(tolerance)
    def f(t): return c+a*t.cos()+b*t.sin()
    while queue:
        budget.tick();l,h=queue.pop();t=interval(l,h);v=f(t)
        if not v.contains(0): continue
        derivative=-a*t.sin()+b*t.cos()
        left,right=f(ball(l)),f(ball(h))
        # Natural trig intervals can be loose near a tangent. Strict monotonicity
        # plus equal strict endpoint signs proves absence even when the range
        # enclosure contains zero. This removes no possible tangent/root.
        if not derivative.contains(0) and ((left<0 and right<0) or (left>0 and right>0)):
            continue
        if h-l<=tol:
            crossing=(left<0 and right>0) or (left>0 and right<0)
            kind='simple' if not derivative.contains(0) and crossing else 'unresolved_contact'
            point=None
            for p,vp in ((l,left),(h,right)):
                if vp.is_exact() and vp==0:
                    dp=-a*ball(p).sin()+b*ball(p).cos()
                    second=-a*t.cos()-b*t.sin()
                    if not derivative.contains(0):
                        kind='simple_endpoint';point=p
                    elif dp.is_exact() and dp==0 and not second.contains(0):
                        kind='repeated_endpoint';point=p
            if point is not None:
                events.append(RootEvent(point,point,kind));continue
            events.append(RootEvent(l,h,kind))
        else:
            mid=(l+h)/2;queue.extend(((l,mid),(mid,h)))
    return events

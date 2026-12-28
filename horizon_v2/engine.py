"""Independent, model-only spherical horizon prototype.

This module is intentionally not imported by lunar_model.  It bounds the
continuous bilinear radial surface represented by supplied DEM pixel centers;
it does not bound unknown sub-pixel lunar terrain or far-field terrain.
"""
from __future__ import annotations

from dataclasses import dataclass
from math import acos, atan2, cos, degrees, hypot, isfinite, nextafter, radians, sin, pi
from typing import Callable

import numpy as np


@dataclass(frozen=True)
class Result:
    lower_deg: float | None
    upper_deg: float | None
    status: str
    evaluations: int
    unresolved_intervals: int


@dataclass(frozen=True)
class Sample:
    distance_m: float
    elevation_deg: float
    height_m: float
    source: int
    patch: tuple[int, int]
    uv: tuple[float, float]


class TopologyUncertain(RuntimeError):
    """A grid intersection cannot be classified safely in binary64."""


def elevation(radius_m: float, ground_m: float, observer_agl_m: float,
              distance_m: float, terrain_m: float) -> float:
    """Exact spherical radial model; all distances and heights are metres."""
    theta = distance_m / radius_m
    rt = radius_m + terrain_m
    ro = radius_m + ground_m + observer_agl_m
    return degrees(atan2(rt*cos(theta)-ro, rt*sin(theta)))


def _patch_value(corners: np.ndarray, u: float, v: float) -> float:
    a, b, c, d = map(float, corners.ravel())
    return (1-u)*(1-v)*a + u*(1-v)*b + (1-u)*v*c + u*v*d


def _patch_extrema(corners: np.ndarray, u0: float, u1: float,
                   v0: float, v1: float) -> tuple[float, float]:
    """Exact extrema of a bilinear patch over an axis-aligned UV rectangle.

    For fixed u/v the function is affine in the other variable, so extrema lie
    on the rectangle boundary; each edge is affine and attains extrema at its
    endpoints. Checking the four rectangle corners is therefore sufficient.
    """
    vals = [_patch_value(corners,u,v) for u in (u0,u1) for v in (v0,v1)]
    return min(vals), max(vals)


def _sector_vectors(site_lon_deg: float, site_lat_deg: float,
                    az0_deg: float, az1_deg: float, distance_m: float,
                    radius_m: float) -> np.ndarray:
    """Great-circle points at sector endpoints and cardinal extrema.

    The caller subdivides until the angle is narrow. The center is a witness;
    this helper is not used as a proof of the footprint enclosure.
    """
    up,east,north = _enu(site_lon_deg,site_lat_deg)
    azs=[az0_deg,(az0_deg+az1_deg)/2,az1_deg]
    for a in (0.,90.,180.,270.,360.):
        if _angle_in_sector(a,az0_deg,az1_deg): azs.append(a)
    theta=distance_m/radius_m
    return np.array([cos(theta)*up + sin(theta)*(sin(radians(a))*east+cos(radians(a))*north) for a in azs])


def _enu(lon_deg: float, lat_deg: float):
    lon,lat=radians(lon_deg),radians(lat_deg)
    up=np.array([cos(lat)*cos(lon),cos(lat)*sin(lon),sin(lat)])
    east=np.array([-sin(lon),cos(lon),0.])
    north=np.cross(up,east)
    return up,east,north


def _angle_in_sector(a: float, lo: float, hi: float) -> bool:
    return lo-1e-12 <= a <= hi+1e-12


class BilinearDEM:
    """One north-up raster. Pixel values are radial heights at pixel centers."""
    def __init__(self, values: np.ndarray, transform, radius_m: float,
                 source_id: str="dem"):
        if values.ndim != 2 or values.shape[0] < 2 or values.shape[1] < 2:
            raise ValueError('DEM must contain at least one bilinear patch')
        if transform.b != 0 or transform.d != 0 or transform.a <= 0 or transform.e >= 0:
            raise ValueError('Only north-up unrotated grids are supported')
        if not isfinite(radius_m) or radius_m <= 0:
            raise ValueError('Invalid lunar radius')
        self.z=np.asarray(values,dtype=float)
        self.t=transform
        self.radius=radius_m
        self.source_id=source_id

    def contains_support(self,x: float,y: float) -> bool:
        t=self.t
        col=(x-t.c)/t.a-.5;row=(y-t.f)/t.e-.5
        return (0. <= col <= self.z.shape[1]-1 and
                0. <= row <= self.z.shape[0]-1)

    def locate(self,x: float,y: float):
        t=self.t
        col=(x-t.c)/t.a-.5
        row=(y-t.f)/t.e-.5
        c,r=int(np.floor(col)),int(np.floor(row))
        # The interpolation support is closed at the outer pixel centers.
        # Use the final incident patch with u/v=1 on the maximum edges.
        if c==self.z.shape[1]-1 and abs(col-c)<=8*np.spacing(max(abs(col),1.)): c-=1
        if r==self.z.shape[0]-1 and abs(row-r)<=8*np.spacing(max(abs(row),1.)): r-=1
        if c<0 or r<0 or c+1>=self.z.shape[1] or r+1>=self.z.shape[0]: return None
        u,v=min(1.,max(0.,col-c)),min(1.,max(0.,row-r))
        q=self.z[r:r+2,c:c+2]
        if not np.isfinite(q).all(): return None
        return r,c,float(u),float(v),q

    def sample(self,x: float,y: float):
        loc=self.locate(x,y)
        if loc is None: return None
        r,c,u,v,q=loc
        return _patch_value(q,u,v), (r,c), (u,v)

    def xy_to_unit(self,x: float,y: float) -> np.ndarray:
        """Inverse spherical polar stereographic, lon0=0, k0=1, south pole."""
        rho=hypot(x,y)
        lon=atan2(x,y)
        colat=2*atan2(rho,2*self.radius)
        return np.array([sin(colat)*cos(lon),sin(colat)*sin(lon),-cos(colat)])

    def unit_to_xy(self,u: np.ndarray) -> tuple[float,float]:
        # South-polar stereographic, origin at the south pole.
        den=1-u[2]
        if den<=1e-15: raise ValueError('Projection singularity at north pole')
        return 2*self.radius*u[1]/den,2*self.radius*u[0]/den


class DEMStack:
    """Ordered multi-resolution bilinear sources; first valid source wins.

    Heights are never adjusted or blended. Bounds at a support transition are
    computed independently on each open side, so both one-sided seam limits
    remain in the final envelope.
    """
    def __init__(self, sources: list[BilinearDEM]):
        if not sources: raise ValueError('At least one DEM source is required')
        if any(s.radius!=sources[0].radius for s in sources):
            raise ValueError('DEM sources must use the same sphere radius')
        self.sources=list(sources);self.radius=sources[0].radius

    def sample(self,x: float,y: float):
        for i,dem in enumerate(self.sources):
            if not dem.contains_support(x,y):
                continue
            s=dem.sample(x,y)
            # A mask/NoData value inside a preferred source's declared support
            # is unknown, not permission to silently substitute a coarser DEM.
            if s is None: return None
            return s[0],s[1],s[2],i
        return None


def _angle_bounds(unit: np.ndarray, site_up: np.ndarray, cap_radius: float):
    center=acos(float(np.clip(np.dot(unit,site_up),-1,1)))
    return max(0.,center-cap_radius),min(np.pi,center+cap_radius)


def _elevation_upper(radius_max: float, ro_min: float, theta0: float,
                     theta1: float, radius_min: float | None=None) -> float:
    """Conservative max over radial terrain interval and angular interval.

    For fixed theta, derivative with respect to target radius changes sign at
    most once (from negative to positive), hence the maximum is at a radial
    endpoint. For fixed radius, angular extrema are endpoints or
    theta=acos(r/ro) when r<ro. Observer radius is maximized at ro_min.
    """
    if radius_min is None: radius_min=radius_max
    def f(r,theta): return atan2(r*cos(theta)-ro_min,r*sin(theta))
    candidates=[]
    for r in (radius_min,radius_max):
        angles=[theta0,theta1]
        ratio=r/ro_min
        if 0 < ratio < 1:
            critical=acos(ratio)
            if theta0 <= critical <= theta1: angles.append(critical)
        candidates.extend(f(r,t) for t in angles)
    return max(candidates)


def _trig_interval(lo: float, hi: float, fn: Callable[[float], float],
                   phase: float, period: float) -> tuple[float, float]:
    """Enclose sin/cos on an interval, including every interior extremum.

    One outward ULP is added to account for final binary64 rounding. Python's
    libm is not a formally verified correctly-rounded interval library, so this
    is an auditable numerical enclosure, not a machine-checked proof.
    """
    vals = [fn(lo), fn(hi)]
    k0 = int(np.ceil((lo - phase) / period))
    k1 = int(np.floor((hi - phase) / period))
    vals.extend(fn(phase + k * period) for k in range(k0, k1 + 1))
    return nextafter(min(vals), -np.inf), nextafter(max(vals), np.inf)


def _imul(a: tuple[float, float], b: tuple[float, float]):
    p = (a[0]*b[0], a[0]*b[1], a[1]*b[0], a[1]*b[1])
    return nextafter(min(p), -np.inf), nextafter(max(p), np.inf)


def _iadd(a: tuple[float, float], b: tuple[float, float]):
    return nextafter(a[0]+b[0], -np.inf), nextafter(a[1]+b[1], np.inf)


def _arc_xy_bounds(dem: BilinearDEM, up: np.ndarray, tangent: np.ndarray,
                   d0: float, d1: float):
    """Enclose projected coordinates of a complete great-circle arc interval.

    Component-wise interval arithmetic may include points not on the arc, but
    cannot omit an arc point (subject to libm caveat in _trig_interval).
    """
    a, b = d0/dem.radius, d1/dem.radius
    ci = _trig_interval(a, b, cos, 0., pi)
    si = _trig_interval(a, b, sin, pi/2, pi)
    q = [_iadd(_imul((float(up[j]),)*2, ci),
               _imul((float(tangent[j]),)*2, si)) for j in range(3)]
    den_lo = nextafter(1.-q[2][1], -np.inf)
    den_hi = nextafter(1.-q[2][0], np.inf)
    if den_lo <= 0:
        return None
    xi = _imul((2*dem.radius/den_hi, 2*dem.radius/den_lo), q[1])
    yi = _imul((2*dem.radius/den_hi, 2*dem.radius/den_lo), q[0])
    return xi, yi


def _arc_patch_upper(dem: BilinearDEM, xy_bounds, ground_m: float,
                     observer_agl_m: float, d0: float, d1: float) -> float:
    """Upper bound over every bilinear patch intersecting enclosed arc box.

    The box can over-include patches. A support edge, NoData patch, or
    projection singularity therefore returns 90 degrees (unresolved), never a
    fabricated visible result.
    """
    if xy_bounds is None:
        return 90.
    (x0,x1),(y0,y1) = xy_bounds
    t=dem.t
    c0=(x0-t.c)/t.a-.5; c1=(x1-t.c)/t.a-.5
    r0=(y1-t.f)/t.e-.5; r1=(y0-t.f)/t.e-.5
    h,w=dem.z.shape
    eps=32*np.finfo(float).eps*max(h,w,abs(c0),abs(c1),abs(r0),abs(r1),1.)
    if c0 < -eps or r0 < -eps or c1 > w-1+eps or r1 > h-1+eps:
        return 90.
    # Closed supports include both neighboring patches at exact grid lines.
    ca=max(0,int(np.floor(c0-eps))); cb=min(w-2,int(np.floor(c1+eps)))
    ra=max(0,int(np.floor(r0-eps))); rb=min(h-2,int(np.floor(r1+eps)))
    if ca>cb or ra>rb: return 90.
    patches=dem.z[ra:rb+2,ca:cb+2]
    if not np.isfinite(patches).all(): return 90.
    zmin=float(np.min(patches));zmax=float(np.max(patches))
    return _elevation_upper(dem.radius+zmax,dem.radius+ground_m+observer_agl_m,
                            d0/dem.radius,d1/dem.radius,dem.radius+zmin)


def _trig_roots(c: float, a: float, b: float, lo: float, hi: float):
    """Roots of c + a*cos(t) + b*sin(t)=0 on [lo,hi]."""
    amp=hypot(a,b)
    coeff_scale=max(abs(a),abs(b),abs(c),1.)
    if abs(c)<=128*np.finfo(float).eps*coeff_scale and amp<=128*np.finfo(float).eps*coeff_scale:
        return []  # numerically certified as coincident only under this guard; handled as both sides
    if amp == 0:
        if c==0: return []  # gridline-coincident identity, handled separately
        return []
    margin=amp-abs(c)
    if abs(margin) <= 128*np.finfo(float).eps*max(amp,abs(c),1.):
        phi=atan2(b,a);alpha=acos(max(-1.,min(1.,-c/amp)))
        possible=[]
        for base in (phi+alpha,phi-alpha):
            k0=int(np.ceil((lo-base)/(2*pi)));k1=int(np.floor((hi-base)/(2*pi)))
            possible.extend(base+2*pi*k for k in range(k0,k1+1))
        if possible:
            raise TopologyUncertain('tangent or near-tangent grid intersection')
        return []
    if margin < 0: return []
    phi=atan2(b,a)
    alpha=acos(max(-1.,min(1.,-c/amp)))
    roots=[]
    for base in (phi+alpha,phi-alpha):
        k0=int(np.ceil((lo-base)/(2*pi)))
        k1=int(np.floor((hi-base)/(2*pi)))
        roots.extend(base+2*pi*k for k in range(k0,k1+1))
    return roots


def _arc_patch_intervals(dem: BilinearDEM, up: np.ndarray, tangent: np.ndarray,
                         d0: float, d1: float):
    """Partition a spherical arc at every raster grid-line intersection.

    Under stereographic projection the great-circle has a circular image.
    A vertical grid line x=X satisfies 2R*q_y + X*q_z - X = 0, a linear
    trigonometric equation; horizontal lines are analogous. Solving these
    equations enumerates crossings without distance stepping. Tangencies are
    included as duplicate-free cuts and closed-contact neighboring patches
    are added by the interval UV enclosure in `_arc_patch_upper_exact`.
    """
    t0,t1=d0/dem.radius,d1/dem.radius
    # A stereographic denominator too close to zero amplifies coordinate error
    # without a certified bound. Keep such a query unresolved.
    ci=_trig_interval(t0,t1,cos,0.,pi);si=_trig_interval(t0,t1,sin,pi/2,pi)
    qz=_iadd(_imul((float(up[2]),)*2,ci),_imul((float(tangent[2]),)*2,si))
    if 1.-qz[1] <= 1e-12:
        raise TopologyUncertain('near stereographic singularity')
    cuts=[t0,t1]
    # x=2R*q_y/(1-q_z); y=2R*q_x/(1-q_z)
    for i in range(dem.z.shape[1]):
        X=dem.t.c+(i+.5)*dem.t.a
        roots=_trig_roots(-float(X),2*dem.radius*float(up[1])+float(X)*float(up[2]),
                          2*dem.radius*float(tangent[1])+float(X)*float(tangent[2]),t0,t1)
        for root in roots:
            pad=64*np.finfo(float).eps*max(abs(root),1.)
            cuts.extend((max(t0,root-pad),root,min(t1,root+pad)))
    for i in range(dem.z.shape[0]):
        Y=dem.t.f+(i+.5)*dem.t.e
        roots=_trig_roots(-float(Y),2*dem.radius*float(up[0])+float(Y)*float(up[2]),
                          2*dem.radius*float(tangent[0])+float(Y)*float(tangent[2]),t0,t1)
        for root in roots:
            pad=64*np.finfo(float).eps*max(abs(root),1.)
            cuts.extend((max(t0,root-pad),root,min(t1,root+pad)))
    cuts=sorted(max(t0,min(t1,float(x))) for x in cuts if t0-1e-14<=x<=t1+1e-14)
    unique=[]
    for x in cuts:
        if not unique or x > unique[-1]:
            unique.append(x)
    return [(unique[i]*dem.radius,unique[i+1]*dem.radius)
            for i in range(len(unique)-1) if unique[i+1]>unique[i]]


def _arc_patch_upper_exact(dem: BilinearDEM, up: np.ndarray, tangent: np.ndarray,
                           ground: float, agl: float, lo: float, hi: float):
    """Bound a cut arc segment with exact incident patch selection and UV box."""
    if hi==lo:
        # Point contacts are covered by adjacent intervals; degenerate case uses
        # a one-ULP expanded projected enclosure.
        pad=max(1e-12,abs(lo)*8*np.finfo(float).eps)
        return degrees(_arc_patch_upper(dem,_arc_xy_bounds(dem,up,tangent,max(0,lo-pad),hi+pad),
                                        ground,agl,lo,hi))
    xy=_arc_xy_bounds(dem,up,tangent,lo,hi)
    if xy is None: return 90.
    (x0,x1),(y0,y1)=xy;t=dem.t;h,w=dem.z.shape
    c0=(x0-t.c)/t.a-.5;c1=(x1-t.c)/t.a-.5
    r0=(y1-t.f)/t.e-.5;r1=(y0-t.f)/t.e-.5
    eps=64*np.finfo(float).eps*max(h,w,abs(c0),abs(c1),abs(r0),abs(r1),1.)
    if c0 < -eps or r0 < -eps or c1>w-1+eps or r1>h-1+eps: return 90.
    # The cut midpoint identifies the unique open-cell patch. If the arc lies
    # on a gridline for the whole interval, include both incident strips.
    mid=(lo+hi)/(2*dem.radius)
    q=cos(mid)*up+sin(mid)*tangent
    den=1-q[2]
    if den<=0: return 90.
    xm=2*dem.radius*q[1]/den;ym=2*dem.radius*q[0]/den
    cm=(xm-t.c)/t.a-.5;rm=(ym-t.f)/t.e-.5
    c=int(np.floor(cm));r=int(np.floor(rm))
    candidates={(r,c)}
    for i in range(w):
        X=t.c+(i+.5)*t.a
        A=2*dem.radius*up[1]+X*up[2];B=2*dem.radius*tangent[1]+X*tangent[2]
        if max(abs(A),abs(B),abs(X)) and abs(A)<=eps and abs(B)<=eps and abs(X)<=eps:
            candidates.update((rr,cc) for rr in (r,) for cc in (i-1,i))
    for i in range(h):
        Y=t.f+(i+.5)*t.e
        A=2*dem.radius*up[0]+Y*up[2];B=2*dem.radius*tangent[0]+Y*tangent[2]
        if abs(A)<=eps and abs(B)<=eps and abs(Y)<=eps:
            candidates.update((rr,cc) for rr in (i-1,i) for cc in (c,))
    upper=-90.
    for rr,cc in candidates:
        if not (0<=rr<h-1 and 0<=cc<w-1): return 90.
        patch=dem.z[rr:rr+2,cc:cc+2]
        if not np.isfinite(patch).all(): return 90.
        # Restrict bilinear extremum to the intersection of the projected
        # coordinate interval with this closed patch. This converges as d shrinks.
        u0=max(0.,c0-cc);u1=min(1.,c1-cc)
        v0=max(0.,r0-rr);v1=min(1.,r1-rr)
        if u0>u1+eps or v0>v1+eps: continue
        zlo,zhi=_patch_extrema(patch,max(0.,u0),min(1.,u1),max(0.,v0),min(1.,v1))
        upper=max(upper,_elevation_upper(dem.radius+zhi,dem.radius+ground+agl,
                                         lo/dem.radius,hi/dem.radius,dem.radius+zlo))
    return degrees(upper) if upper>-90 else 90.


def horizon_interval_exact_enclosure(dem: BilinearDEM, site_lon_deg: float,
                     site_lat_deg: float, ground_m: float, observer_agl_m: float,
                     azimuth_deg: float, distance_limit_m: float, *,
                     tolerance_deg: float=.001, max_evaluations: int=20000,
                     min_interval_m: float=.001) -> Result:
    """Branch-and-bound a complete radial arc with interval-enclosed patches.

    This is a finite DEM-support model bound, not a physical terrain bound.
    """
    if not (0 <= azimuth_deg <= 360 and 0 < distance_limit_m < pi*dem.radius
            and tolerance_deg > 0 and max_evaluations >= 3):
        raise ValueError('Invalid query')
    azimuth_deg=0. if azimuth_deg==360 else azimuth_deg
    up,east,north=_enu(site_lon_deg,site_lat_deg)
    a=radians(azimuth_deg)
    tangent=sin(a)*east+cos(a)*north
    try:
        stack=_arc_patch_intervals(dem,up,tangent,0.,distance_limit_m)
    except TopologyUncertain:
        return Result(None,90.,'unresolved_topology_or_numeric_condition',0,1)
    leaves=[]; best=None; evals=0; unresolved=0
    while stack:
        lo,hi=stack.pop()
        ub=_arc_patch_upper_exact(dem,up,tangent,ground_m,observer_agl_m,lo,hi)
        mid=(lo+hi)/2
        for d in (lo,mid,hi):
            if evals >= max_evaluations: break
            sm=_objective(dem,site_lon_deg,site_lat_deg,ground_m,observer_agl_m,azimuth_deg,d)
            evals+=1
            if sm and (best is None or sm.elevation_deg > best.elevation_deg): best=sm
        lower=best.elevation_deg if best else -90.
        if ub < 90 and ub-lower <= tolerance_deg:
            leaves.append(ub); continue
        if (hi-lo <= min_interval_m or evals >= max_evaluations):
            leaves.append(ub); unresolved+=1; continue
        # Unknown support can be a false positive of the closed UV enclosure.
        # Subdivide it until the arc is localized; actual NoData/edge contact
        # will remain unresolved at the configured spatial/resource limit.
        stack.extend(((mid,hi),(lo,mid)))
    if best is None:
        return Result(None,90.,'unresolved_missing_surface',evals,unresolved or 1)
    upper=max(leaves,default=90.)
    geometrically_tight=(unresolved==0 and upper-best.elevation_deg<=tolerance_deg)
    # The current Python/libm backend does not provide directed-rounding
    # transcendental functions. A tight numerical envelope is useful evidence,
    # but it is not a certified bound and must not be labeled bounded_model.
    status=('unresolved_numerical_guarantee' if geometrically_tight
            else 'unresolved_support_or_budget')
    return Result(best.elevation_deg,upper,status,evals,unresolved)


def horizon_stack_interval(stack_dem: DEMStack, site_lon_deg: float, site_lat_deg: float,
                           ground_m: float, observer_agl_m: float, azimuth_deg: float,
                           distance_limit_m: float, *, tolerance_deg: float=.001,
                           max_evaluations: int=20000,min_interval_m: float=.001) -> Result:
    """Bound ordered DEM stack while retaining one-sided seam limits."""
    sources=stack_dem.sources;R=stack_dem.radius
    if not (0<=azimuth_deg<=360 and 0<distance_limit_m<pi*R and tolerance_deg>0):
        raise ValueError('Invalid query')
    azimuth_deg=0. if azimuth_deg==360 else azimuth_deg
    up,east,north=_enu(site_lon_deg,site_lat_deg);a=radians(azimuth_deg)
    tangent=sin(a)*east+cos(a)*north
    cuts={0.,distance_limit_m}
    try:
        for dem in sources:
            for lo,hi in _arc_patch_intervals(dem,up,tangent,0.,distance_limit_m): cuts.update((lo,hi))
    except TopologyUncertain:
        return Result(None,90.,'unresolved_topology_or_numeric_condition',0,1)
    cuts=sorted(cuts);stack=[]
    for lo,hi in zip(cuts,cuts[1:]):
        if hi>lo: stack.append((lo,hi))
    best=None;leaves=[];evals=0;unresolved=0
    while stack:
        lo,hi=stack.pop();mid=(lo+hi)/2
        # Select by midpoint; all source grid/support boundaries are cuts.
        source=None
        q=cos(mid/R)*up+sin(mid/R)*tangent
        xy=sources[0].unit_to_xy(q)
        blocked=False
        for dem in sources:
            if dem.contains_support(*xy):
                if dem.sample(*xy) is None:
                    blocked=True
                else:
                    source=dem
                break
        if blocked: source=None
        if source is None: ub=90.
        else: ub=_arc_patch_upper_exact(source,up,tangent,ground_m,observer_agl_m,lo,hi)
        for d in (lo,mid,hi):
            if evals>=max_evaluations: break
            q=cos(d/R)*up+sin(d/R)*tangent;x,y=sources[0].unit_to_xy(q)
            s=stack_dem.sample(x,y);evals+=1
            if s is not None:
                z,patch,uv,idx=s
                sm=Sample(d,elevation(R,ground_m,observer_agl_m,d,z),z,idx,patch,uv)
                if best is None or sm.elevation_deg>best.elevation_deg: best=sm
        lower=best.elevation_deg if best else -90.
        if ub<90 and ub-lower<=tolerance_deg:
            leaves.append(ub);continue
        if hi-lo<=min_interval_m or evals>=max_evaluations:
            leaves.append(ub);unresolved+=1;continue
        stack.extend(((mid,hi),(lo,mid)))
    if best is None:return Result(None,90.,'unresolved_missing_surface',evals,unresolved or 1)
    U=max(leaves,default=90.)
    geometrically_tight=(unresolved==0 and U-best.elevation_deg<=tolerance_deg)
    status='unresolved_numerical_guarantee' if geometrically_tight else 'unresolved_support_or_budget'
    return Result(best.elevation_deg,U,status,evals,unresolved)


def bound_distance_interval(dem: BilinearDEM, site_lon_deg: float,site_lat_deg: float,
                            ground_m: float,observer_agl_m: float,
                            az0_deg: float,az1_deg: float,d0_m: float,d1_m: float,
                            projection_lipschitz: float=1.000001) -> float:
    """Conservative angular bound on a *distance/azimuth* box.

    Great-circle footprint is enclosed by a spherical cap around its center.
    A Lipschitz projection radius expands that cap to include the complete
    projected bounding box of every bilinear patch it could intersect. This is
    deliberately loose. If coordinate transforms or cap become singular, the
    caller must return unresolved.
    """
    if not (0 <= az0_deg <= az1_deg <= 360 and 0 <= d0_m <= d1_m < np.pi*dem.radius):
        raise ValueError('Invalid query box')
    amid=(az0_deg+az1_deg)/2
    dmid=(d0_m+d1_m)/2
    up,east,north=_enu(site_lon_deg,site_lat_deg)
    theta=dmid/dem.radius
    center=cos(theta)*up+sin(theta)*(sin(radians(amid))*east+cos(radians(amid))*north)
    half_d=(d1_m-d0_m)/(2*dem.radius)
    half_az=radians(az1_deg-az0_deg)/2
    cap=min(np.pi,half_d+2*sin(min(np.pi/2,half_az)/2)+1e-14)
    # Map the spherical cap conservatively to a projected x/y radius.
    if cap >= 0.25 or center[2] >= 0.95:
        return 90.0
    x0,y0=dem.unit_to_xy(center)
    angular_xy=2*dem.radius*cap/(max(1e-12,1-center[2]-2*sin(cap/2)))
    xy_radius=projection_lipschitz*angular_xy
    col0=(x0-xy_radius-dem.t.c)/dem.t.a-.5
    col1=(x0+xy_radius-dem.t.c)/dem.t.a-.5
    row0=(y0+xy_radius-dem.t.f)/dem.t.e-.5
    row1=(y0-xy_radius-dem.t.f)/dem.t.e-.5
    c0=max(0,int(np.floor(col0))-1);c1=min(dem.z.shape[1]-2,int(np.floor(col1))+1)
    r0=max(0,int(np.floor(row0))-1);r1=min(dem.z.shape[0]-2,int(np.floor(row1))+1)
    if col0 < 0 or row0 < 0 or col1 >= dem.z.shape[1]-1 or row1 >= dem.z.shape[0]-1:
        return 90.0
    if c0>c1 or r0>r1: return 90.0
    patch=dem.z[r0:r1+2,c0:c1+2]
    if not np.isfinite(patch).all(): return 90.0
    zmin=float(np.min(patch));zmax=float(np.max(patch))
    theta0,theta1=_angle_bounds(center,up,cap)
    return degrees(_elevation_upper(dem.radius+zmax,dem.radius+ground_m+observer_agl_m,
                                    theta0,theta1,dem.radius+zmin))


def _ray_point(dem,site_lon,site_lat,az,d):
    up,east,north=_enu(site_lon,site_lat)
    a=radians(az);t=d/dem.radius
    u=cos(t)*up+sin(t)*(sin(a)*east+cos(a)*north)
    x,y=dem.unit_to_xy(u)
    return u,x,y


def _objective(dem,site_lon,site_lat,ground,agl,az,d):
    _,x,y=_ray_point(dem,site_lon,site_lat,az,d)
    s=dem.sample(x,y)
    if s is None: return None
    z,patch,uv=s
    return Sample(d,elevation(dem.radius,ground,agl,d,z),z,0,patch,uv)


def horizon_interval(dem: BilinearDEM,site_lon_deg: float,site_lat_deg: float,
                     ground_m: float,observer_agl_m: float,azimuth_deg: float,
                     distance_limit_m: float,*,tolerance_deg: float=.001,
                     max_evaluations: int=20000,min_interval_m: float=.01) -> Result:
    """Compatibility entry point using continuous patch traversal (single DEM)."""
    return horizon_interval_exact_enclosure(
        dem,site_lon_deg,site_lat_deg,ground_m,observer_agl_m,azimuth_deg,
        distance_limit_m,tolerance_deg=tolerance_deg,
        max_evaluations=max_evaluations,min_interval_m=min_interval_m)

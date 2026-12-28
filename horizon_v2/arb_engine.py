"""Opt-in Arb prototype: exact declared raster model, certified enclosures.

This module neither imports nor modifies lunar_model or the binary64 engine.
Enclosures include possible contacts; unresolved topology is never discarded.
"""
from dataclasses import dataclass
from fractions import Fraction

from .arb_adapter import (arb, exact, ball, interval, bounds, enu, arc, project,
                          elevation, isolate, Budget, Unresolved, escalate)


class CoverageUnresolved(Unresolved):
    pass


def failure_status(reason):
    if reason in ('node_budget','cpu_budget','ram_budget','precision_budget',
                  'precision_exhausted','spatial_resolution_budget','rss_monitor_failed','rss_monitor_requires_windows'):
        return 'unresolved_budget'
    if reason in ('preferred_source_nodata_or_contact','source_support_not_proven'):
        return 'unresolved_coverage'
    return 'unresolved_topology'


def closed_indices(lo,hi,count):
    """All closed patches [i,i+1] intersecting an exact coordinate range."""
    ceil_lo=-((-lo.numerator)//lo.denominator)
    floor_hi=hi.numerator//hi.denominator
    return range(max(0,ceil_lo-1),min(count-2,floor_hi)+1)


@dataclass(frozen=True)
class DEM:
    values: tuple
    x0: Fraction  # coordinate of first pixel center, not raster outer edge
    y0: Fraction
    dx: Fraction
    dy: Fraction
    source: str = 'declared_model'

    def __post_init__(self):
        for name in ('x0','y0','dx','dy'):
            object.__setattr__(self,name,exact(getattr(self,name)))
        z=tuple(tuple(None if x is None else exact(x) for x in row) for row in self.values)
        if len(z)<2 or len(z[0])<2 or any(len(r)!=len(z[0]) for r in z):
            raise ValueError('Rectangular grid with at least one patch required')
        if self.dx<=0 or self.dy>=0: raise ValueError('North-up grid required')
        object.__setattr__(self,'values',z)

    def patch_range(self,x,y,budget):
        return self.patch_rectangle(*bounds(x),*bounds(y),budget)

    def patch_rectangle(self,xlo,xhi,ylo,yhi,budget):
        # These coordinate bounds are exact rationals. Avoid re-embedding a
        # support edge in an inflated ball before a support/index decision.
        cs=((xlo-self.x0)/self.dx,(xhi-self.x0)/self.dx)
        rs=((yhi-self.y0)/self.dy,(ylo-self.y0)/self.dy)
        h,w=len(self.values),len(self.values[0])
        c0,c1=cs;r0,r1=rs
        if c1<0 or r1<0 or c0>w-1 or r0>h-1: return None,False
        full=(c0>=0 and r0>=0 and c1<=w-1 and r1<=h-1)
        z=None
        # Closed patches: i <= coord <= i+1, including zero-length contacts.
        for r in closed_indices(r0,r1,h):
            for c in closed_indices(c0,c1,w):
                budget.tick()
                corners=(self.values[r][c],self.values[r][c+1],
                         self.values[r+1][c],self.values[r+1][c+1])
                if any(q is None for q in corners): raise CoverageUnresolved('preferred_source_nodata_or_contact')
                u=interval(max(Fraction(0),c0-c),min(Fraction(1),c1-c))
                v=interval(max(Fraction(0),r0-r),min(Fraction(1),r1-r))
                a,b,cc,d=map(ball,corners)
                value=(1-u)*(1-v)*a+u*(1-v)*b+(1-u)*v*cc+u*v*d
                z=value if z is None else z.union(value)
        return z,full


def surface(layers,x,y,budget,evidence=None):
    """Enclose the priority surface over a proved closed support partition.

    Exact support-edge cuts cover the whole coordinate rectangle. Every tile
    is evaluated as closed, so its edge/vertex and both seam limits survive.
    An earlier partially overlapping layer contributes to the union; a fully
    covering source stops fallback. NoData in any possibly selected source is
    unresolved. Extra candidates can cause false unknowns, never false bounds.
    """
    xl,xh=bounds(x);yl,yh=bounds(y)
    xs={xl,xh};ys={yl,yh}
    for layer in layers:
        for edge in (layer.x0,layer.x0+(len(layer.values[0])-1)*layer.dx):
            if xl<edge<xh: xs.add(edge)
        for edge in (layer.y0,layer.y0+(len(layer.values)-1)*layer.dy):
            if yl<edge<yh: ys.add(edge)
    def bands(cuts):
        v=sorted(cuts)
        return [(v[0],v[0])] if len(v)==1 else list(zip(v,v[1:]))
    result=None
    for xa,xb in bands(xs):
        for ya,yb in bands(ys):
            budget.tick();z=None;considered=[];stop=None
            for idx,layer in enumerate(layers):
                value,full=layer.patch_rectangle(xa,xb,ya,yb,budget)
                if value is not None:
                    z=value if z is None else z.union(value);considered.append(idx)
                if full and z is not None:
                    stop=idx;break
            if stop is None: raise CoverageUnresolved('source_support_not_proven')
            if evidence is not None:
                evidence.append((xa,xb,ya,yb,tuple(considered),stop))
            result=z if result is None else result.union(z)
    return result


def grid_events(layers,lon,lat,az,radius,end,budget):
    up,e,n=enu(lon,lat);a=ball(az)/180
    tangent=tuple(a.sin_pi()*ee+a.cos_pi()*nn for ee,nn in zip(e,n))
    R=ball(radius);events=[];tend=exact(end)/exact(radius)
    for idx,layer in enumerate(layers):
        for axis,count,start,step,component in (
            ('x',len(layer.values[0]),layer.x0,layer.dx,1),
            ('y',len(layer.values),layer.y0,layer.dy,0)):
            for i in range(count):
                X=ball(start+i*step)
                roots=isolate(-X,2*R*up[component]+X*up[2],
                              2*R*tangent[component]+X*tangent[2],
                              Fraction(0),tend,budget,tolerance=Fraction(1,1000)/exact(radius))
                events.extend((idx,axis,i,root) for root in roots)
    return events


@dataclass(frozen=True)
class Result:
    lower_witness: Fraction | None
    upper: Fraction
    status: str
    reason: str
    nodes: int
    bits: int
    events: tuple = ()
    corner_candidates: tuple = ()
    leaves: tuple = ()
    coverage_certified: bool = False


@dataclass(frozen=True)
class Leaf:
    lo: Fraction
    hi: Fraction
    upper: Fraction
    support_tiles: tuple


def contact_kind(left,right):
    """Classify only what root records prove, never midpoint coincidence."""
    a,b=left[3],right[3]
    if a.lo==a.hi==b.lo==b.hi and a.kind!='unresolved_contact' and b.kind!='unresolved_contact':
        return 'exact_corner'
    if ((a.kind=='coincident' and b.kind in ('simple','simple_endpoint','repeated_endpoint')) or
        (b.kind=='coincident' and a.kind in ('simple','simple_endpoint','repeated_endpoint'))):
        return 'coincident_corner'
    return 'possible_corner_enclosed'


def complete_partition(leaves,end):
    cursor=Fraction(0)
    for leaf in sorted(leaves,key=lambda leaf:(leaf.lo,leaf.hi)):
        if leaf.lo!=cursor or leaf.hi<=leaf.lo or not leaf.support_tiles: return False
        cursor=leaf.hi
    return cursor==end


def horizon(layers,lon,lat,az,end,*,radius='1737400',ground='0',agl='2',
            tolerance='0.02',limits=None,precisions=(128,256,512),topology=True):
    # Reject float parameters before any work; no wrapping libm approximations.
    lon,lat,az,end,radius,ground,agl,tol=map(exact,(lon,lat,az,end,radius,ground,agl,tolerance))
    if not (-90<=lat<=90 and 0<end and radius>0 and tol>0): raise ValueError('Invalid query')
    az%=360;budget=Budget(limits)
    def attempt(bits):
        if not ball(end)/ball(radius)<arb.pi(): raise Unresolved('distance_domain')
        events=grid_events(layers,lon,lat,az,radius,end,budget) if topology else []
        corners=[]
        # Preserve distinct root records; overlapping x/y enclosures may be an
        # exact corner or two very close crossings. Never merge them by epsilon.
        for i,left in enumerate(events):
            for j in range(i+1,len(events)):
                budget.tick();right=events[j]
                if left[0]==right[0] and left[1]!=right[1] and max(left[3].lo,right[3].lo)<=min(left[3].hi,right[3].hi):
                    corners.append((i,j,contact_kind(left,right)))
        cuts={Fraction(0),end}
        for _,_,_,event in events:
            if event.kind!='coincident': cuts.update((event.lo*radius,event.hi*radius))
        cuts=sorted(cuts);queue=list(zip(cuts,cuts[1:]));leaves=[];L=None
        while queue:
            budget.tick();lo,hi=queue.pop();mid=(lo+hi)/2
            def evaluate(d,trace=None):
                q=arc(lon,lat,az,d,radius);x,y=project(q,radius)
                z=surface(layers,x,y,budget,trace)
                return elevation(d,z,radius,ground,agl)
            for d in (lo,mid,hi):
                # Interval.lower at a fixed feasible distance is a conservative
                # witness for that distance, hence also for the maximum.
                try: witness=bounds(evaluate(ball(d)))[0]
                except Unresolved as error:
                    if failure_status(str(error))=='unresolved_budget': raise
                    continue
                L=witness if L is None else max(L,witness)
            trace=[]
            try: U=bounds(evaluate(interval(lo,hi),trace))[1]
            except Unresolved as error:
                if failure_status(str(error))=='unresolved_budget': raise
                if hi-lo<=Fraction(1,1000000): raise
                queue.extend(((lo,mid),(mid,hi)));continue
            if L is not None and U-L<=tol:
                leaves.append(Leaf(lo,hi,U,tuple(trace)))
            else:
                if hi-lo<=Fraction(1,1000000000): raise Unresolved('spatial_resolution_budget')
                queue.extend(((lo,mid),(mid,hi)))
        U=max(leaf.upper for leaf in leaves)
        certified=complete_partition(leaves,end) and L is not None and L<=U and U-L<=tol
        budget.tick()  # check resources after the final native operation as well
        # Event taxonomy is diagnostic. The closed coordinate/patch/support
        # enclosure independently covers all candidates, even ambiguous roots.
        if not certified:
            return Result(None,Fraction(90),'unresolved_topology','partition_invariant',
                          budget.used,bits,tuple(events),tuple(corners),tuple(leaves),False)
        return Result(L,U,'bounded_finite_model','closed_support_inclusion',
                      budget.used,bits,tuple(events),tuple(corners),tuple(leaves),True)
    try:
        return escalate(attempt,budget,precisions)
    except Unresolved as error:
        # Do not expose a partial numerical U as a completed global bound.
        return Result(None,Fraction(90),failure_status(str(error)),str(error),budget.used,0)

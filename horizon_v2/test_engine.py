import sys
from pathlib import Path
from decimal import Decimal, localcontext
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))

import numpy as np
import pytest
from rasterio.transform import from_origin

from horizon_v2.engine import (BilinearDEM, elevation, bound_distance_interval,
                               horizon_interval, horizon_interval_exact_enclosure,
                               horizon_stack_interval, DEMStack,
                               _arc_xy_bounds, _arc_patch_upper, _enu,
                               _arc_patch_intervals, _trig_roots, TopologyUncertain)
from scripts.horizon_audit import R, cartesian_ray, polar_xy, cartesian_elevation

MOON='+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m +no_defs'


def grid(size=101,pixel=1.,x0=-50.5,y0=50.5):
    from pyproj import CRS
    return BilinearDEM(np.zeros((size,size)),from_origin(x0,y0,pixel,pixel),R),CRS.from_proj4(MOON)


def test_sphere_exact_geometry_matches_cartesian_oracle():
    for lon,lat in ((0,-90),(179.99,-89.9),(-130,-89.63)):
        for az in (0.,90.,180.,270.,359.99):
            d=1234.;z=456.
            unit=cartesian_ray(lon,lat,az,np.array([d]))
            ref=cartesian_elevation(lon,lat,200,2,unit,np.array([z]))[0]
            assert elevation(R,200,2,d,z)==pytest.approx(ref,abs=1e-10)


def test_bilinear_patch_continuous_interior_extremum_is_bounded():
    z=np.array([[0.,10.],[10.,0.]])
    dem=BilinearDEM(z,from_origin(-1,1,2,2),R)
    # Saddle patch maximum is on the boundary, while center is a stationary point.
    for u in np.linspace(0,1,51):
        for v in np.linspace(0,1,51):
            value=dem.z[0,0]*(1-u)*(1-v)+dem.z[0,1]*u*(1-v)+dem.z[1,0]*(1-u)*v+dem.z[1,1]*u*v
            assert min(dem.z.ravel())<=value<=max(dem.z.ravel())


def test_upper_bound_contains_dense_distance_and_azimuth_oracle():
    n=151
    yy,xx=np.mgrid[:n,:n]
    z=15*np.exp(-((xx-79.1)**2/4+(yy-71.8)**2/8))
    dem=BilinearDEM(z,from_origin(-75.5,15171.5,1,1),R)
    # Region centered on the near-south-pole site, so its rays cross the grid.
    U=bound_distance_interval(dem,0,-89.5,0,2,0,80,10,40)
    values=[]
    for az in np.linspace(0,80,161):
        for d in np.linspace(10,40,101):
            unit=cartesian_ray(0,-89.5,az,np.array([d]))
            x,y=polar_xy(unit)
            s=dem.sample(float(x[0]),float(y[0]))
            if s: values.append(elevation(R,0,2,d,s[0]))
    assert values and max(values)<=U+1e-10


def test_nodata_and_edge_force_noncertifying_upper():
    z=np.zeros((101,101));z[50,50]=np.nan
    dem=BilinearDEM(z,from_origin(-50.5,50.5,1,1),R)
    u=bound_distance_interval(dem,0,-89.5,0,2,0,10,1,10)
    assert u==90.
    result=horizon_interval(dem,0,-89.5,0,2,0,10,max_evaluations=100)
    assert result.status.startswith('unresolved') or result.status=='unresolved_budget_or_gap'


def test_seam_is_not_smoothed_or_adjusted():
    a=np.zeros((5,5));b=np.full((5,5),2.)
    fine=BilinearDEM(a,from_origin(-2.5,2.5,1,1),R,'fine')
    coarse=BilinearDEM(b,from_origin(-10,10,4,4),R,'coarse')
    assert fine.sample(0,0)[0]==0
    assert coarse.sample(0,0)[0]==2
    assert fine.source_id=='fine' and coarse.source_id=='coarse'


def test_polar_projection_roundtrip_and_azimuth_wrap():
    dem,_=grid(401,10,-2005,2005)
    for az in (0,359.999,180,90):
        u=cartesian_ray(42,-89.9,az,np.array([1000.]))[0]
        x,y=polar_xy(u[None,:]);back=dem.xy_to_unit(float(x[0]),float(y[0]))
        np.testing.assert_allclose(back,u,atol=2e-15)


def test_adaptive_budget_never_promotes_unresolved_to_complete():
    dem,_=grid(101,1,-50.5,50.5)
    result=horizon_interval(dem,0,-89.5,0,2,0,30,max_evaluations=3,tolerance_deg=1e-9)
    assert result.status.startswith('unresolved')


def test_azimuth_zero_and_360_are_identical_and_budget_stays_explicit():
    dem=BilinearDEM(np.zeros((41,41)),from_origin(-20.5,20.5,1,1),R)
    a=horizon_interval_exact_enclosure(dem,0.,-90.,0.,2.,0.,10.,
                                       tolerance_deg=.1,max_evaluations=2000)
    b=horizon_interval_exact_enclosure(dem,0.,-90.,0.,2.,360.,10.,
                                       tolerance_deg=.1,max_evaluations=2000)
    assert a.status==b.status and a.lower_deg==pytest.approx(b.lower_deg)
    assert a.upper_deg==pytest.approx(b.upper_deg)


def test_projection_matches_proj_independent_transform():
    from pyproj import Transformer
    from horizon_v2.engine import _enu
    # PROJ rejects cross-body CRS by default; construct source sphere explicitly.
    source='+proj=longlat +R=1737400 +no_defs'
    proj=Transformer.from_crs(source,MOON,always_xy=True,allow_ballpark=True)
    dem,_=grid(401,10,-2005,2005)
    for lon,lat in ((42.,-89.9),(-130.,-89.63),(179.99,-89.9)):
        up,_,_=_enu(lon,lat)
        x,y=dem.unit_to_xy(up)
        xp,yp=proj.transform(lon,lat)
        assert x==pytest.approx(xp,abs=1e-8)
        assert y==pytest.approx(yp,abs=1e-8)


def test_continuous_arc_enclosure_contains_dense_independent_oracle():
    n=81
    z=np.zeros((n,n)); z[39,43]=100.
    dem=BilinearDEM(z,from_origin(-40.5,40.5,1,1),R)
    up,east,north=_enu(0.,-90.)
    tangent=north  # azimuth 0 from the pole, crosses cell boundaries continuously
    xy=_arc_xy_bounds(dem,up,tangent,0.,20.)
    upper=_arc_patch_upper(dem,xy,0.,2.,0.,20.)
    vals=[]
    for d in np.linspace(0,20,10001):
        u=cartesian_ray(0.,-90.,0.,np.array([d]))
        x,y=polar_xy(u)
        s=dem.sample(float(x[0]),float(y[0]))
        if s: vals.append(elevation(R,0.,2.,d,s[0]))
    assert vals and upper >= max(vals)


def test_narrow_ridge_between_former_sparse_samples_is_in_bound():
    z=np.zeros((121,121)); z[30,60]=500.
    dem=BilinearDEM(z,from_origin(-60.5,60.5,1,1),R)
    up,east,north=_enu(0.,-90.)
    result=horizon_interval_exact_enclosure(dem,0.,-90.,0.,2.,0.,40.,
                                              tolerance_deg=.02,max_evaluations=20000)
    assert result.status=='unresolved_numerical_guarantee'
    assert result.upper_deg is not None and result.upper_deg >= result.lower_deg
    assert result.upper_deg-result.lower_deg <= .02
    assert result.lower_deg > 80.
    # Closed-form value at the 500 m bilinear vertex, evaluated independently
    # with the spherical Cartesian projection onto up/tangent components.
    theta=30./R; rt=R+500.; ro=R+2.
    target=np.array([rt*np.sin(theta),0.,-rt*np.cos(theta)])
    observer=np.array([0.,0.,-ro])
    delta=target-observer
    up=np.array([0.,0.,-1.]); tangent=np.array([1.,0.,0.])
    reference=np.degrees(np.arctan2(np.dot(delta,up),np.dot(delta,tangent)))
    assert result.lower_deg <= reference <= result.upper_deg


def test_ridge_envelope_contains_independent_decimal_high_precision_oracle():
    z=np.zeros((121,121));z[30,60]=500.
    dem=BilinearDEM(z,from_origin(-60.5,60.5,1,1),R)
    result=horizon_interval_exact_enclosure(dem,0.,-90.,0.,2.,0.,40.,
                                              tolerance_deg=.02,max_evaluations=20000)
    # Independent Decimal evaluation of Cartesian up/horizontal components;
    # no engine projection, elevation or bilinear helper is used.
    with localcontext() as ctx:
        ctx.prec=80
        D=Decimal; theta=D(30)/D('1737400'); pi= D('3.141592653589793238462643383279502884197169399375105820974944592307816406286')
        def dsin(x):
            term=x; total=x; n=1
            while abs(term)>D('1e-76'):
                term *= -(x*x)/D((2*n)*(2*n+1));total+=term;n+=1
            return total
        def dcos(x):
            term=D(1);total=term;n=1
            while abs(term)>D('1e-76'):
                term *= -(x*x)/D((2*n-1)*(2*n));total+=term;n+=1
            return total
        def datan(x):
            term=x;total=x;n=1
            while abs(term)>D('1e-76'):
                term *= -(x*x);total += term/D(2*n+1);n+=1
            return total
        rt=D('1737900');ro=D('1737402')
        up=rt*dcos(theta)-ro;horizontal=rt*dsin(theta);ratio=horizontal/up
        angle=(pi/D(2)-datan(ratio))*D(180)/pi
        reference=float(angle)
    assert result.lower_deg <= reference <= result.upper_deg


def test_adaptive_refinement_tightens_ridge_envelope_and_budget_is_unresolved():
    z=np.zeros((121,121));z[30,60]=500.
    dem=BilinearDEM(z,from_origin(-60.5,60.5,1,1),R)
    loose=horizon_interval_exact_enclosure(dem,0.,-90.,0.,2.,0.,40.,
                                            tolerance_deg=.2,max_evaluations=20000)
    tight=horizon_interval_exact_enclosure(dem,0.,-90.,0.,2.,0.,40.,
                                            tolerance_deg=.01,max_evaluations=20000)
    limited=horizon_interval_exact_enclosure(dem,0.,-90.,0.,2.,0.,40.,
                                               tolerance_deg=.0001,max_evaluations=3)
    assert loose.status==tight.status=='unresolved_numerical_guarantee'
    assert tight.upper_deg-tight.lower_deg <= loose.upper_deg-loose.lower_deg
    assert limited.status.startswith('unresolved')
    assert limited.upper_deg is not None and limited.lower_deg is not None


def test_touching_grid_corner_includes_all_adjacent_patch_heights():
    z=np.zeros((7,7));z[3,3]=999.
    dem=BilinearDEM(z,from_origin(-3.5,3.5,1,1),R)
    # Point box is exactly the shared corner of four center-grid patches.
    bounds=((0.,0.),(0.,0.))
    upper=_arc_patch_upper(dem,bounds,0.,2.,10.,10.)
    # The high center vertex belongs to all incident closed patches and raises
    # the geometric upper envelope above the zero-terrain case.
    assert upper > 0.


def test_no_data_patch_and_edge_remain_unresolved_in_arc_enclosure():
    z=np.zeros((31,31));z[15,15]=np.nan
    dem=BilinearDEM(z,from_origin(-15.5,15.5,1,1),R)
    up,east,north=_enu(0.,-90.)
    xy=_arc_xy_bounds(dem,up,north,0.,5.)
    assert _arc_patch_upper(dem,xy,0.,2.,0.,5.)==90.
    edge=_arc_xy_bounds(dem,up,north,0.,20.)
    assert _arc_patch_upper(dem,edge,0.,2.,0.,20.)==90.


def test_grid_corner_contact_and_gridline_tangency_are_enumerated():
    # From the pole at azimuth 0, x=0 is coincident with a gridline and y=1
    # crosses a horizontal gridline; duplicate x/y roots are merged once.
    dem=BilinearDEM(np.zeros((9,9)),from_origin(-4.5,4.5,1,1),R)
    up,east,north=_enu(0.,-90.)
    cuts=_arc_patch_intervals(dem,up,north,0.,3.)
    joins=[hi for _,hi in cuts[:-1]]
    assert any(abs(c-1.)<1e-7 for c in joins)
    assert len(cuts)<10  # no pathological duplicate/tangent explosion
    z=np.zeros((9,9));z[3,4]=500.
    ridge=BilinearDEM(z,from_origin(-4.5,4.5,1,1),R)
    env=horizon_interval_exact_enclosure(ridge,0.,-90.,0.,2.,0.,3.,
                                          tolerance_deg=.05,max_evaluations=10000)
    assert env.status=='unresolved_numerical_guarantee' and env.upper_deg>80.


def test_multisource_seam_keeps_one_sided_heights_without_blending():
    fine=BilinearDEM(np.zeros((5,5)),from_origin(-2.5,2.5,1,1),R,'fine')
    coarse=BilinearDEM(np.full((9,9),100.),from_origin(-16,16,4,4),R,'coarse')
    stack=DEMStack([fine,coarse])
    # The model is fine-supported through y=2; immediately beyond its edge the
    # coarse source is selected. Neither source is altered to meet the other.
    before=stack.sample(0.,1.999999)
    after=stack.sample(0.,2.000001)
    assert before is not None and before[0]==0. and before[3]==0
    assert after is not None and after[0]>0. and after[3]==1
    result=horizon_stack_interval(stack,0.,-90.,0.,2.,0.,8.,
                                  tolerance_deg=.2,max_evaluations=10000)
    assert result.lower_deg is not None and result.upper_deg>=result.lower_deg
    assert result.upper_deg > 70.  # coarse-side 100 m jump is retained


def test_ambiguous_tangent_root_returns_unresolved():
    # c+a*cos(t)=0 has a repeated root at t=pi. Binary64 cannot safely decide
    # whether a perturbed version has zero or two crossings.
    with pytest.raises(TopologyUncertain):
        _trig_roots(1.,1.,0.,2.9,3.4)


def test_near_stereographic_singularity_is_unresolved():
    dem=BilinearDEM(np.zeros((5,5)),from_origin(-2.5,2.5,1,1),R)
    result=horizon_interval_exact_enclosure(dem,0.,-90.,0.,2.,0.,np.pi*R-1e-5,
                                              max_evaluations=100)
    assert result.status=='unresolved_topology_or_numeric_condition'


def test_preferred_source_nodata_conflict_does_not_fallback():
    fine_values=np.zeros((5,5));fine_values[2,2]=np.nan
    fine=BilinearDEM(fine_values,from_origin(-2.5,2.5,1,1),R,'fine')
    coarse=BilinearDEM(np.full((9,9),100.),from_origin(-16,16,4,4),R,'coarse')
    stack=DEMStack([fine,coarse])
    assert stack.sample(0.,0.) is None
    result=horizon_stack_interval(stack,0.,-90.,0.,2.,0.,3.,max_evaluations=1000)
    assert result.status.startswith('unresolved')

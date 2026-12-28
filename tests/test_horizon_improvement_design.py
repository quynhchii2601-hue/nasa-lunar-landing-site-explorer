"""Planning validation, not an implementation of a production horizon engine.

The small equation helper exists only in this test file. Tests expose current
sampling limitations and check proposed bound mathematics against 3D witnesses.
They do not certify DEM physical uncertainty or complete sector traversal.
"""
from math import acos, atan2, cos, degrees, sin

import numpy as np
import pytest
from pyproj import CRS, Transformer
from rasterio.transform import from_origin

from lunar_model.multiscale_horizon import multiscale_profile, classify_direction
from scripts.horizon_audit import R, cartesian_ray, polar_xy

MOON=CRS.from_proj4('+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m +no_defs')


def equation_upper(theta_min,theta_max,terrain_radius_max,observer_radius_min):
    """Design equation for 0<theta_min<=theta_max<pi, positive radii."""
    candidates=[theta_min,theta_max]
    if terrain_radius_max<observer_radius_min:
        critical=acos(terrain_radius_max/observer_radius_min)
        if theta_min<=critical<=theta_max:
            candidates.append(critical)
    return max(degrees(atan2(terrain_radius_max*cos(t)-observer_radius_min,
        terrain_radius_max*sin(t))) for t in candidates)


@pytest.mark.parametrize('terrain_z_max,observer_z_min,lo,hi',[
    (1000.,2.,.001,.2),(-100.,100.,.00001,.1),
    (0.,2.,.000001,.01),(12000.,800.,.15,.4),
    (0.,2.,1.4,2.1),(-5000.,2.,2.,3.13),
])
def test_design_cell_bound_contains_independent_cartesian_witnesses(terrain_z_max,observer_z_min,lo,hi):
    rng=np.random.default_rng(3021)
    theta=rng.uniform(lo,hi,2000)
    radius=R+terrain_z_max-rng.uniform(0,1000,2000)
    observer=R+observer_z_min+rng.uniform(0,100,2000)
    targets=np.column_stack([radius*np.sin(theta),np.zeros(len(theta)),radius*np.cos(theta)])
    targets[:,2]-=observer
    elevation=np.degrees(np.arctan2(targets[:,2],np.hypot(targets[:,0],targets[:,1])))
    bound=equation_upper(lo,hi,R+terrain_z_max,R+observer_z_min)
    assert elevation.max()<=bound+1e-10


def test_design_bound_must_check_interior_tangent_for_lower_terrain():
    ro=R+100.;rt=R
    critical=acos(rt/ro)
    a,b=critical/4,critical*4
    endpoints=max(degrees(atan2(rt*cos(t)-ro,rt*sin(t))) for t in (a,b))
    bound=equation_upper(a,b,rt,ro)
    assert bound>endpoints+.1
    assert bound==pytest.approx(-degrees(critical),abs=1e-10)


def test_design_max_height_bounds_bilinear_surface_but_not_unknown_subpixel_peak():
    corners=np.array([0.,10.,3.,7.])
    uv=np.linspace(0,1,31)
    u,v=np.meshgrid(uv,uv)
    interpolated=(1-u)*(1-v)*corners[0]+u*(1-v)*corners[1]+(1-u)*v*corners[2]+u*v*corners[3]
    assert interpolated.max()<=corners.max()
    unresolved_surface=interpolated+20*16*u*(1-u)*v*(1-v)
    # Identical values on the whole patch boundary still allow an interior peak.
    np.testing.assert_allclose(unresolved_surface[[0,-1],:],interpolated[[0,-1],:])
    np.testing.assert_allclose(unresolved_surface[:,[0,-1]],interpolated[:,[0,-1]])
    assert unresolved_surface.max()>corners.max()


def fixture(size=1001):
    site=dict(site_id='DESIGN',longitude_deg=0.,latitude_deg=-89.6,height_m=0.)
    x,y=polar_xy(cartesian_ray(0,-89.6,0,np.array([0.])))
    p=dict(crs=MOON,transform=from_origin(x[0]-size/2,y[0]+size/2,1,1))
    return site,np.zeros((size,size)),p


def test_current_radial_sampling_can_miss_one_meter_ridge():
    site,z,p=fixture()
    z[500-252,:]=100.
    _,coarse,_=multiscale_profile([(z,p)],site,radii_m=(100,200,300),azimuth_step_deg=90)
    _,dense,_=multiscale_profile([(z,p)],site,radii_m=(100,200,300),azimuth_step_deg=90,distance_factor=.5)
    assert coarse[0]['sampled_horizon_deg']<0
    assert dense[0]['sampled_horizon_deg']>5
    assert all(r['coverage_status']=='unknown' for r in dense)


@pytest.mark.parametrize('hole',[False,True])
def test_current_angular_sampling_misses_peak_or_nodata_between_rays(hole):
    site,z,p=fixture()
    # Between the four 90-degree rays; footprint is far from every sampled ray.
    x,y=polar_xy(cartesian_ray(0,-89.6,45,np.array([250.])))
    c=int((x[0]-p['transform'].c));r=int((p['transform'].f-y[0]))
    z[r-2:r+3,c-2:c+3]=np.nan if hole else 100.
    _,base,_=multiscale_profile([(z,p)],site,radii_m=(100,200,300),azimuth_step_deg=90)
    _,refined,_=multiscale_profile([(z,p)],site,radii_m=(100,200,300),azimuth_step_deg=45)
    assert all(d['coverage_complete'] for d in base)
    if hole:
        assert not refined[1]['coverage_complete']
        assert refined[1]['status']=='missing_terrain'
    else:
        assert max(d['sampled_horizon_deg'] for d in base)<0
        assert refined[1]['sampled_horizon_deg']>5
        # The proposed sector must include the cell, even if its center azimuth is unsampled.
        assert equation_upper(245/R,255/R,R+100,R+2)>refined[1]['sampled_horizon_deg']


def test_distant_low_terrain_with_unknown_region_still_cannot_certify_strict():
    complete,reason,_=classify_direction([1.,1.,1.],False,[100000.,200000.,285000.],R,0,2,.01)
    assert not complete and reason=='missing_terrain'
    complete,reason,_=classify_direction([1.,1.,1.],True,[100000.,200000.,285000.],R,0,2,.01)
    assert not complete and reason=='converged_but_unbounded_terrain_beyond_DEM'
    # Arbitrarily far terrain can be ruled out by geometry only once its angular
    # upper limit 90-theta falls below a genuinely certified directional lower H.
    theta=np.radians(100.)
    target=np.array([1e12*sin(theta),0.,1e12*cos(theta)-(R+2)])
    elevation=degrees(atan2(target[2],np.linalg.norm(target[:2])))
    assert elevation<90-degrees(theta)


@pytest.mark.parametrize('wrong_crs',[
    CRS.from_proj4('+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=1 +R=1737400 +units=m +no_defs'),
    CRS.from_proj4('+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +x_0=100 +R=1737400 +units=m +no_defs'),
    CRS.from_epsg(3857),
])
def test_runtime_rejects_numeric_projection_mismatch_without_resampling(wrong_crs):
    site,z,p=fixture(101)
    other=dict(p,crs=wrong_crs)
    with pytest.raises(ValueError):
        multiscale_profile([(z,p),(z,other)],site,radii_m=(10,20,30),azimuth_step_deg=90)


def test_identical_numeric_projection_does_not_establish_same_lunar_body_frame():
    # ME and PA can have identical projection parameters. WKT numeric equivalence
    # cannot establish body-frame registration; future proof must inspect provenance.
    numeric_me=MOON
    numeric_pa=CRS.from_wkt(MOON.to_wkt())
    transform=Transformer.from_crs(numeric_me,numeric_pa,always_xy=True)
    assert transform.transform(10000.,20000.)==(10000.,20000.)
    assert 'MOON_ME_DE421'!='MOON_PA_DE421'

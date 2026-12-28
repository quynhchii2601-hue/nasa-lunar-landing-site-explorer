"""Independent geometry oracles; synthetic truth is not lunar ground truth."""
import numpy as np
import pytest
from pyproj import CRS, Geod, Transformer
from rasterio.transform import from_origin

from lunar_model.raster import spherical_elevation, bilinear
from lunar_model.multiscale_horizon import multiscale_profile, sample_nested, classify_direction
from lunar_model.visibility import horizon_at, compute_visibility
from lunar_model.timebase import parse_utc
from scripts.horizon_audit import R, basis, cartesian_ray, cartesian_elevation, polar_xy

MOON = CRS.from_proj4('+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m +no_defs')


@pytest.mark.parametrize('lon,lat',[(0,-90),(179.999,-89.999999),(-179.999,-89.5),(130,-89.7),(-130,-89.63)])
@pytest.mark.parametrize('az',[0,90,180,270,359.75])
def test_cartesian_oracle_polar_geodesics_and_elevation(lon,lat,az):
    distances=np.array([5.,100.,25000.,30000.,285000.,400000.])
    targets=cartesian_ray(lon,lat,az,distances)
    lo,la,_=Geod(a=R,b=R).fwd(np.full(6,lon),np.full(6,lat),np.full(6,az),distances)
    expected=np.array([basis(a,b)[0] for a,b in zip(lo,la)])
    np.testing.assert_allclose(targets,expected,atol=2e-14,rtol=0)
    x,y=Transformer.from_crs(MOON.geodetic_crs,MOON,always_xy=True).transform(lo,la)
    ox,oy=polar_xy(targets)
    np.testing.assert_allclose(np.array([x,y]),np.array([ox,oy]),atol=1e-7,rtol=0)
    heights=np.array([-7000.,0.,100.,12000.,6000.,20000.])
    actual=spherical_elevation(R,800,2,distances,heights)
    oracle=cartesian_elevation(lon,lat,800,2,targets,heights)
    np.testing.assert_allclose(actual,oracle,atol=2e-8,rtol=0)


def test_analytic_sphere_surface_and_elevated_observer_tangent():
    distances=np.array([5.,1000.,285000.])
    np.testing.assert_allclose(spherical_elevation(R,0,0,distances,np.zeros(3)),-np.degrees(distances/(2*R)),atol=1e-8)
    for height in (2.,100.,1000.):
        tangent=np.arccos(R/(R+height))
        value=spherical_elevation(R,0,height,np.array([R*tangent]),np.array([0.]))[0]
        assert value==pytest.approx(-np.degrees(tangent),abs=1e-10)


@pytest.mark.parametrize('lon',[-170.,-45.,90.,179.])
def test_end_to_end_ridge_uses_true_north_not_grid_north(lon):
    lat=-89.6
    origin=cartesian_ray(lon,lat,0,np.array([0.]))
    x,y=polar_xy(origin)
    pixel=5.;size=241
    t=from_origin(x[0]-size*pixel/2,y[0]+size*pixel/2,pixel,pixel)
    columns,rows=np.meshgrid(np.arange(size)+.5,np.arange(size)+.5)
    px,py=t.c+pixel*columns,t.f-pixel*rows
    # Place a narrow mountain at 250 m true East, rotated in projection.
    rx,ry=polar_xy(cartesian_ray(lon,lat,90,np.array([250.])))
    z=100*np.exp(-((px-rx[0])**2+(py-ry[0])**2)/(2*10**2))
    site=dict(site_id='SYN',longitude_deg=lon,latitude_deg=lat,height_m=float(z[size//2,size//2]))
    h,d,_=multiscale_profile([(z,dict(crs=MOON,transform=t))],site,radii_m=(100,200,300),azimuth_step_deg=90)
    assert d[1]['sampled_horizon_deg']>15
    assert max(d[i]['sampled_horizon_deg'] for i in (0,2,3))<0
    assert all(r['coverage_status']=='unknown' for r in h)


def test_bilinear_plane_pixel_centers_edges_nodata_and_fallback():
    t=from_origin(-10,10,1,1)
    c,r=np.meshgrid(np.arange(20)+.5,np.arange(20)+.5)
    z=2*(c-10)+3*(10-r)+7
    x,y=np.array([-8.5,0.,8.5]),np.array([8.5,0.,-8.5])
    np.testing.assert_allclose(bilinear(z,t,x,y),2*x+3*y+7)
    z[9,9]=np.nan
    coarse=np.full((40,40),999.)
    vals,s=sample_nested(np.array([0.,-10.,-11.]),np.array([0.,0.,0.]),[(z,dict(transform=t)),(coarse,dict(transform=from_origin(-40,40,2,2)))])
    assert np.isnan(vals[0]) and s[0]==0
    assert vals[1]==vals[2]==999 and s[1]==s[2]==1
    assert np.isnan(bilinear(z,t,np.array([-10.]),np.array([0.]))[0])


def test_farther_unobserved_mountain_can_defeat_radius_convergence():
    up=cartesian_ray(0,-89.5,30,np.array([400000.]))
    mountain=cartesian_elevation(0,-89.5,0,2,up,np.array([60000.]))[0]
    assert mountain>0
    complete,reason,_=classify_direction([0.,0.,0.],True,[50000,150000,285000],R,0,2,.01)
    assert not complete and reason=='converged_but_unbounded_terrain_beyond_DEM'
    # 60 km is an adversarial mathematical counterexample, not observed lunar terrain.


def test_angular_aliasing_can_miss_narrow_mountain():
    d=285000.;width=80.
    lateral=d*np.sin(np.radians(.25))
    assert lateral>1200 and lateral>width
    # Smooth profiles at 0 and .5 deg cannot bound an intervening peak.
    p=[dict(site_id='S',azimuth_deg=a,horizon_elevation_deg=0.,observer_height_m=2.,coverage_status='complete') for a in (0.,.5)]
    assert horizon_at(p,.25,.5)==0
    assert 2*d*np.sin(np.radians(.25))>2400


def test_visibility_periodic_boundary_equality_and_unknown_for_both_bodies():
    def profile(unknown=False):
        return [dict(site_id='S',azimuth_deg=a,horizon_elevation_deg=None if unknown and a==0 else 2.,observer_height_m=2.,coverage_status='unknown' if unknown and a==0 else 'complete') for a in (0.,90.,180.,270.)]
    assert horizon_at(profile(),359.,90)==2
    assert horizon_at(profile(True),359.,90) is None
    ep=[dict(site_id='S',time_utc=parse_utc('2026-11-12T00:00:00Z'),sun_az_deg=0.,sun_el_deg=2.,earth_az_deg=180.,earth_el_deg=2.001)]
    known=compute_visibility(ep,profile(),90)[0]
    assert known['sun_visible'] is False and known['earth_visible'] is True
    unknown=compute_visibility(ep,profile(True),90)[0]
    assert unknown['sun_visible'] is None and unknown['earth_visible'] is True and unknown['both_visible'] is None

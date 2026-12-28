"""Fixture tổng hợp kiểm tra toán học/GIS; fixture Horizons là response JPL thật đã lưu."""

from copy import deepcopy
import json
import math
from pathlib import Path
from urllib.error import URLError

import numpy as np
import pytest
import rasterio
from rasterio.transform import from_origin
from pyproj import CRS,Transformer

from lunar_model.config import Constraints,DEMO_CRITERIA
from lunar_model.horizons import request_parameters,parse_response,query,HorizonsError
from lunar_model.io import load_manifest,read_table
from lunar_model.pipeline import evaluate_real
from lunar_model.phase2 import choose_sites,comparison,locate_inputs
from lunar_model.raster import (lunar_crs,inspect_raster,read_dem,horn_riley,terrain_layers,
                                save_layer,bilinear,spherical_elevation,horizon_profile,prepare_lroc)
from lunar_model.timebase import parse_utc

ROOT = Path(__file__).resolve().parents[1]
MOON = CRS.from_proj4("+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m")


def profile(size: int = 31) -> dict:
    """ROI tổng hợp quanh kinh tuyến 0, tránh đúng cực cho ENU xác định."""
    return dict(driver="GTiff",height=size,width=size,count=1,dtype="float32",
                crs=MOON.to_wkt(),transform=from_origin(-size*2.5,10000+size*2.5,5,5),nodata=-9999.)


@pytest.fixture
def archived() -> dict:
    return json.loads((ROOT/"tests/fixtures/horizons_sun_site04.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("crs",[None,"EPSG:4326","EPSG:3857","+proj=stere +lat_0=-90 +R=3390000 +units=m"])
def test_reject_missing_earth_and_other_body_crs(crs):
    with pytest.raises(ValueError):
        lunar_crs(crs)


def test_lunar_roundtrip_and_radius():
    crs = lunar_crs(MOON)
    assert crs.ellipsoid.semi_major_metre==1737400
    inverse = Transformer.from_crs(crs,crs.geodetic_crs,always_xy=True)
    forward = Transformer.from_crs(crs.geodetic_crs,crs,always_xy=True)
    lon,lat = inverse.transform(-3400,-7000)
    assert forward.transform(lon,lat)==pytest.approx((-3400,-7000),abs=1e-7)
    assert -90<lat<-89


def test_read_geotiff_mask_scale_units_and_checksum(tmp_path):
    path = tmp_path/"dem.tif"
    z = np.full((31,31),123.,dtype="float32")
    z[15,15] = -9999
    with rasterio.open(path,"w",**profile()) as dst:
        dst.write(z,1)
        dst.scales = (2.,)
        dst.offsets = (3.,)
        dst.set_band_unit(1,"m")
    result,p = read_dem(path)
    assert result[0,0]==249
    assert np.isnan(result[15,15])
    metadata = inspect_raster(path)
    assert metadata["valid_pixels"]==960
    assert metadata["band_units"]==["m"]
    assert len(metadata["sha256"])==64
    assert not metadata["includes_south_pole"]


def test_polar_bbox_includes_interior_pole(tmp_path):
    p = profile()
    p["transform"] = from_origin(-77.5,77.5,5,5)
    path = tmp_path/"polar.tif"
    with rasterio.open(path,"w",**p) as dst:
        dst.write(np.ones((31,31),dtype="float32"),1)
    metadata = inspect_raster(path)
    assert metadata["includes_south_pole"]
    assert metadata["lonlat_bounds_deg"][:3]==[-180,-90,180]


def test_horn_riley_flat_and_edges():
    p,q,tri = horn_riley(np.ones((5,5))*17,5,5)
    assert p[2,2]==q[2,2]==tri[2,2]==0
    assert np.isnan(tri[0]).all()
    slope,aspect,_ = terrain_layers(np.ones((5,5))*17,profile(5))
    assert slope[2,2]==0
    assert np.isnan(aspect[2,2])


def test_horn_riley_inclined_plane_hand_calculation():
    r,c = np.mgrid[:5,:5]
    z = 0.1*(5*c)+0.2*(-5*r)
    p,q,tri = horn_riley(z,5,5)
    assert p[2,2]==pytest.approx(0.1)
    assert q[2,2]==pytest.approx(0.2)
    assert tri[2,2]==pytest.approx(math.sqrt(7.5))
    assert math.degrees(math.atan(math.hypot(p[2,2],q[2,2])))==pytest.approx(12.604382648379184)


def test_horn_nodata_dilates_neighborhood():
    z = np.zeros((7,7))
    z[3,3] = np.nan
    for layer in horn_riley(z,5,5):
        assert np.isnan(layer[2:5,2:5]).all()
        assert np.isfinite(layer[1,1])


@pytest.mark.parametrize("xy,expected_aspect",[((0,10000),270),((10000,0),180)])
def test_aspect_grid_convergence_true_north(xy,expected_aspect):
    p = profile(5)
    p["transform"] = from_origin(xy[0]-12.5,xy[1]+12.5,5,5)
    _,cols = np.mgrid[:5,:5]
    z = (cols-2)*5.
    slope,aspect,tri = terrain_layers(z,p)
    assert aspect[2,2]==pytest.approx(expected_aspect,abs=0.001)
    assert slope[2,2]==pytest.approx(45,abs=0.002)


def test_bilinear_does_not_bridge_nodata_or_edges():
    t = from_origin(0,3,1,1)
    z = np.ones((3,3))*4
    z[1,1] = np.nan
    assert np.isnan(bilinear(z,t,np.array([1.,-1]),np.array([2.,2.]))).all()
    assert bilinear(np.arange(9).reshape(3,3),t,np.array([1.]),np.array([2.]))[0]==2


def test_curved_horizon_uniform_sphere_hand_calculation():
    radius,distance = 1737400.,10000.
    result = spherical_elevation(radius,0,0,np.array([distance]),np.array([0.]))[0]
    assert result==pytest.approx(-math.degrees(distance/(2*radius)),abs=1e-9)


def test_curved_obstacle_hand_calculation():
    r,d,z,h = 1737400.,100.,10.,2.
    expected = math.degrees(math.atan2((r+z)*math.cos(d/r)-(r+h),(r+z)*math.sin(d/r)))
    assert spherical_elevation(r,0,h,np.array([d]),np.array([z]))[0]==pytest.approx(expected)
    assert 4.57<expected<4.58


def test_horizon_local_evidence_does_not_certify_far_field():
    p = profile()
    z = np.zeros((31,31))
    inverse = Transformer.from_crs(MOON,MOON.geodetic_crs,always_xy=True)
    lon,lat = inverse.transform(0,10000)
    site = dict(site_id="SYNTHETIC",longitude_deg=lon,latitude_deg=lat,height_m=0)
    h,d = horizon_profile(z,p,site,2,90,5,200)
    assert len(h)==len(d)==4
    assert all(v["coverage_status"]=="unknown" and v["horizon_elevation_deg"] is None for v in h)
    assert all(v["local_max_elevation_deg"]<0 and 0<v["continuous_distance_m"]<200 for v in d)
    z[14:17,14:17]=np.nan
    _,d = horizon_profile(z,p,site,2,90,5,200)
    assert any(v["valid_sample_count"]==0 and v["local_max_elevation_deg"] is None for v in d)


def test_horizon_profile_known_ridge_angle():
    p = profile()
    z = np.zeros((31,31))
    z[11,:] = 10  # ridge 20 m north of center, height 10 m
    inverse = Transformer.from_crs(MOON,MOON.geodetic_crs,always_xy=True)
    lon,lat = inverse.transform(0,10000)
    site = dict(site_id="SYNTHETIC",longitude_deg=lon,latitude_deg=lat,height_m=0)
    _,d = horizon_profile(z,p,site,0,90,5,100)
    expected = spherical_elevation(1737400,0,0,np.array([20.]),np.array([10.]))[0]
    assert d[0]["local_max_elevation_deg"]==pytest.approx(expected,abs=0.003)
    assert d[1]["local_max_elevation_deg"]<0


def test_candidate_footprint_uses_valid_dem_and_max_slope():
    p = profile(101)
    z = np.ones((101,101))*25
    slope = np.ones((101,101))*2
    slope[30:70,30:70]=5
    aspect = np.zeros((101,101))
    tri = np.ones((101,101))
    sites,stats = choose_sites(z,(slope,aspect,tri),p,Path("synthetic.tif"),20)
    assert len({s["site_id"] for s in sites})==3
    assert all(s["height_m"]==25 for s in sites)
    assert all(s["slope_deg"]==r["slope_max_deg"] and r["footprint_valid_fraction"]==1
               for s,r in zip(sites,stats))
    with pytest.raises(ValueError):
        choose_sites(z,(np.full(z.shape,np.nan),aspect,tri),p,Path("synthetic.tif"),20)


@pytest.mark.parametrize("kwargs",[dict(azimuth_step_deg=7),dict(distance_step_m=0),dict(observer_height_m=-1)])
def test_horizon_invalid_config(kwargs):
    with pytest.raises(ValueError):
        horizon_profile(np.zeros((31,31)),profile(),{},**kwargs)


def test_derived_raster_roundtrip_and_lroc_crop_preserve_original(tmp_path):
    p = profile()
    source,dest = tmp_path/"lroc.tif",tmp_path/"aligned.tif"
    save_layer(source,np.ones((31,31))*8,p,"DN")
    before = source.read_bytes()
    assert prepare_lroc(source,dest,p)["action"]=="reuse_original"
    shifted = dict(p,transform=from_origin(-75,10075,5,5))
    meta = prepare_lroc(source,dest,shifted)
    assert not meta["reprojected"]
    assert source.read_bytes()==before
    values,_ = read_dem(dest)
    assert np.nanmean(values)==pytest.approx(8)
    with pytest.raises(ValueError):
        prepare_lroc(source,source,p)


def test_slope_comparison_hand_mae_and_missing():
    result = comparison(np.array([1.,3.,np.nan]),np.array([2.,5.,8.]))
    assert result["mae_deg"]==1.5
    assert result["rmse_deg"]==pytest.approx(math.sqrt(2.5))
    assert result["pixel_count"]==2
    with pytest.raises(ValueError):
        comparison(np.array([np.nan]),np.array([1.]))


def test_missing_files_and_actual_location_search(tmp_path):
    with pytest.raises(ValueError):
        locate_inputs(tmp_path)
    for name in ("Site04_final_adj_5mpp_surf.tif","Site04_final_adj_5mpp_slp.tif","WAC_ROI_SOUTH_SUMMER_128P.TIF"):
        (tmp_path/name).write_bytes(b"fixture")
    assert locate_inputs(tmp_path)["dem"]==tmp_path/"Site04_final_adj_5mpp_surf.tif"


def test_horizons_request_height_m_to_km_east_longitude():
    start,stop = parse_utc("2026-11-12T00:00:00Z"),parse_utc("2026-11-19T00:00:00Z")
    site = dict(longitude_deg=-154,latitude_deg=-89.7,height_m=1500)
    p = request_parameters(site,10,start,stop,1,2,1737400)
    assert p["SITE_COORD"]=="'-154.000000000000,-89.700000000000,1.502000000000'"
    assert p["CENTER"]=="'coord@301'" and p["APPARENT"]=="'AIRLESS'"
    assert p["QUANTITIES"]=="'4'" and p["TIME_TYPE"]=="'UT'"
    for bad in (-1,0,1/3600):
        with pytest.raises(HorizonsError):
            request_parameters(site,10,start,stop,bad,2,1737400)
    with pytest.raises(HorizonsError):
        request_parameters(site,10,start,stop,1,2,6371000)


def test_actual_archived_horizons_parser(archived):
    rows = parse_response(archived["response"],archived["request"])
    assert len(rows)==169
    assert rows[0]["time_utc"]==parse_utc("2026-11-12T00:00:00Z")
    assert rows[-1]["time_utc"]==parse_utc("2026-11-19T00:00:00Z")
    assert 0<=rows[0]["az_deg"]<360 and -90<=rows[0]["el_deg"]<=90


@pytest.mark.parametrize("old,new",[("(301)","(399)"),("1737.4, 1737.4, 1737.4","1738.0, 1738.0, 1738.0"),
                                    ("NO (AIRLESS)","YES (REFRACTED)"),("MEAN_ME (high precision)","IAU_MOON"),
                                    ("Azimuth_(a-app)","WRONG_LABEL"),("$$EOE","BAD")])
def test_horizons_rejects_wrong_frame_body_units_or_response(archived,old,new):
    archived["response"]["result"] = archived["response"]["result"].replace(old,new)
    with pytest.raises(HorizonsError):
        parse_response(archived["response"],archived["request"])


def test_horizons_missing_sample_and_nan(archived):
    original = archived["response"]["result"]
    lines = original.splitlines(keepends=True)
    index = next(i for i,line in enumerate(lines) if line.startswith(" 2026-Nov-12 01:00:00"))
    archived["response"]["result"] = "".join(lines[:index]+lines[index+1:])
    with pytest.raises(HorizonsError,match="timestamp"):
        parse_response(archived["response"],archived["request"])
    fields = lines[index].split(",")
    fields[3] = "nan"
    lines[index] = ",".join(fields)
    archived["response"]["result"] = "".join(lines)
    with pytest.raises(HorizonsError,match="AZ/EL"):
        parse_response(archived["response"],archived["request"])


def test_horizons_wrong_observer_and_unsupported_version(archived):
    archived["request"]["SITE_COORD"] = "'0,-89,1'"
    with pytest.raises(HorizonsError,match="cao độ"):
        parse_response(archived["response"],archived["request"])
    archived["response"]["signature"]["version"] = "99.0"
    with pytest.raises(HorizonsError,match="version"):
        parse_response(archived["response"],archived["request"])


def test_horizons_cache_offline_no_repeat_and_timeout(tmp_path,archived):
    calls = []
    def transport(url,timeout):
        calls.append(url)
        return archived["response"]
    rows,meta = query(archived["request"],tmp_path,transport=transport)
    cached,cached_meta = query(archived["request"],tmp_path,offline=True)
    assert rows==cached and len(calls)==1 and cached_meta["from_cache"]
    new_request = dict(archived["request"],COMMAND="'399'")
    with pytest.raises(HorizonsError,match="Offline"):
        query(new_request,tmp_path,offline=True)
    def timeout(url,seconds):
        raise URLError("timed out")
    with pytest.raises(HorizonsError,match="timed out"):
        query(new_request,tmp_path,transport=timeout)
    assert len(list(tmp_path.glob("*.error.json")))==1


def test_horizons_error_invalid_json_payload_and_corrupt_cache(tmp_path,archived):
    for payload in ({"error":"API down"},None,{"signature":{},"result":"garbage"}):
        with pytest.raises(HorizonsError):
            query(archived["request"],tmp_path,transport=lambda u,t:payload)
    _,meta = query(archived["request"],tmp_path,transport=lambda u,t:archived["response"])
    Path(meta["path"]).write_text("{bad",encoding="utf-8")
    with pytest.raises(HorizonsError,match="Cache"):
        query(archived["request"],tmp_path,offline=True)


def test_real_pipeline_existing_math_and_unknown_gating():
    # Synthetic integration fixture only; no claim these are NASA observations.
    folder = ROOT/"data/demo"
    metadata = load_manifest(folder/"manifest.json")
    metadata.update(data_label="REAL",reference_frame="MOON_ME_DE421",reference_radius_m=1737400,
                    raster_metadata=dict(dem=dict(crs_wkt=MOON.to_wkt(),sha256="a"*64,
                                         source_url="synthetic_unit_fixture",reference_radius_m=1737400)),
                    horizons=dict(provenance=[dict(site_id=s,target=t) for s in ("DEMO_A","DEMO_B") for t in (10,399)]))
    metadata["horizon"]["method"]="body_fixed_3d"
    sites,horizon,ephemeris = [read_table(folder/f"{name}.csv",name) for name in ("sites","horizon","ephemeris")]
    result = evaluate_real(sites,horizon,ephemeris,metadata,["2026-01-01T00:00:00Z"],4,1,DEMO_CRITERIA,Constraints())
    assert len(result[2])==len(result[3])==2 and not result[4]
    horizon[0].update(coverage_status="unknown",horizon_elevation_deg=None)
    result = evaluate_real(sites,horizon,ephemeris,metadata,["2026-01-01T00:00:00Z"],4,1,DEMO_CRITERIA,Constraints())
    assert any("unknown" in r["reason"] for r in result[4])
    assert len(result[2])<2


def test_real_pipeline_rejects_missing_provenance():
    folder = ROOT/"data/demo"
    metadata = load_manifest(folder/"manifest.json")
    metadata.update(data_label="REAL",reference_frame="MOON_ME_DE421")
    sites,horizon,ephemeris = [read_table(folder/f"{name}.csv",name) for name in ("sites","horizon","ephemeris")]
    with pytest.raises(ValueError,match="REAL"):
        evaluate_real(sites,horizon,ephemeris,metadata,["2026-01-01T00:00:00Z"],4,1,DEMO_CRITERIA,Constraints())

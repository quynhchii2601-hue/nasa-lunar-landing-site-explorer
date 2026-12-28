"""GĐ3: COG/Range giả lập nhỏ, ứng viên xác định và chân trời nhiều bán kính."""

from contextlib import nullcontext
import hashlib
from pathlib import Path
from urllib.request import Request,urlopen

import numpy as np
import pytest
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from pyproj import CRS,Transformer

from lunar_model import range_cache,wide_dem
from lunar_model.candidates import search_candidates
from lunar_model.multiscale_horizon import classify_direction,sample_nested,multiscale_profile
from lunar_model.phase3 import protected_output,overlap_statistics,evaluate_outputs,conditional_assumptions
from lunar_model.range_cache import RangeCache
from lunar_model.raster import spherical_elevation
from lunar_model.validation import validate_real_provenance

MOON = CRS.from_proj4("+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m")


def profile(size=101,res=5):
    return dict(driver="GTiff",count=1,height=size,width=size,dtype="float32",crs=MOON.to_wkt(),
                transform=from_origin(-size*res/2,10000+size*res/2,res,res),nodata=-9999.)


def fixture_data(size=101):
    z = np.ones((size,size))*100
    return z,(np.ones_like(z)*5,np.ones_like(z)*90,np.ones_like(z)*0.2),profile(size)


def test_deterministic_candidates_footprints_spacing_and_thresholds():
    z,layers,p = fixture_data()
    layers[0][40:60,40:60]=11
    kwargs = dict(count=8,footprint_radius_m=20,center_step_m=10,min_separation_m=70)
    a,footprints,report = search_candidates(z,layers,p,Path("synthetic.tif"),**kwargs)
    b,_,_ = search_candidates(z,layers,p,Path("synthetic.tif"),**kwargs)
    assert a==b and len(a)==8
    assert all(s["slope_deg"]<=10 for s in a)
    assert not report["thresholds_relaxed"]
    for i,first in enumerate(footprints):
        for second in footprints[i+1:]:
            assert np.hypot(first["x_m"]-second["x_m"],first["y_m"]-second["y_m"])>=70
    assert report["hard_threshold_passing_centers"]<report["total_centers_tested"]


@pytest.mark.parametrize("failure",["slope","tri","nodata"])
def test_no_candidates_no_threshold_relaxation(failure):
    z,layers,p = fixture_data()
    if failure=="slope": layers[0][:]=10.001
    if failure=="tri": layers[2][:]=8.001
    if failure=="nodata": z[:]=np.nan
    sites,_,report = search_candidates(z,layers,p,Path("synthetic.tif"),footprint_radius_m=20)
    assert sites==[] and not report["thresholds_relaxed"]
    assert report["status"]=="insufficient_candidates_no_threshold_relaxation"


def test_candidates_low_tri_quantile_excludes_rougher_region():
    z,layers,p = fixture_data(201)
    layers[2][:,:100]=0.1
    layers[2][:,100:]=2
    sites,footprints,report = search_candidates(z,layers,p,Path("synthetic.tif"),
                                               footprint_radius_m=20,min_separation_m=100)
    assert sites and all(f["column"]<100 for f in footprints)
    assert report["tri_mean_cutoff_m"]==pytest.approx(0.1)


@pytest.mark.parametrize("changes,covered,ceiling,reason",[
    ([0,1,1,1,1],True,None,"converged_but_unbounded_terrain_beyond_DEM"),
    ([0,0,0,1,2],True,12000,"radius_not_converged"),
    ([0,1,1,1,1],False,12000,"missing_terrain"),
    ([-5,-5,-5,-5,-5],True,12000,"unseen_terrain_could_raise_horizon"),
])
def test_convergence_does_not_imply_unseen_terrain_is_flat(changes,covered,ceiling,reason):
    complete,status,_ = classify_direction(changes,covered,[50000,100000,150000,200000,250000],
                                           1737400,0,2,0.01,ceiling)
    assert not complete and status==reason


def test_explicit_ceiling_geometric_bound_and_monotonicity():
    complete,reason,bound = classify_direction([0,1,1,1,1],True,[50000,100000,150000,200000,250000],
                                               1737400,0,2,0.01,12000)
    assert complete and "assumption" in reason
    farther = spherical_elevation(1737400,0,2,np.linspace(250000,np.pi*1737400-1,10000),np.full(10000,12000))
    assert farther.max()==pytest.approx(bound)
    assert np.all(np.diff(farther)<0)
    with pytest.raises(ValueError):
        classify_direction([1,0,0],True,[1,2,3],1737400,0,2,0.01,12000)


def test_missing_maximum_keeps_unknown():
    result = classify_direction([None,None,None],False,[1,2,3],1737400,0,2,0.01,12000)
    assert not result[0]


@pytest.mark.parametrize("kwargs",[
    {"tolerance_deg":float("nan")},{"tolerance_deg":float("inf")},
    {"radius_m":float("nan")},{"radius_m":0},{"ground_height_m":float("inf")},
    {"observer_height_m":-1},{"radii_m":[1,2,2]},
])
def test_classify_direction_rejects_nonfinite_or_invalid_geometry(kwargs):
    values=dict(maxima=[0,1,1],covered=True,radii_m=[100,200,300],radius_m=1737400,
                ground_height_m=0,observer_height_m=2,tolerance_deg=.01,terrain_ceiling_m=12000)
    values.update(kwargs)
    with pytest.raises(ValueError):
        classify_direction(**values)


def test_classify_direction_nan_tolerance_never_promotes_unknown():
    with pytest.raises(ValueError):
        classify_direction([0,1,1],True,[100,200,300],1737400,0,2,float("nan"),12000)


def test_phase3_evaluate_outputs_uses_manifest_criteria_and_records_them(tmp_path):
    from lunar_model.config import Criterion
    from lunar_model.timebase import parse_utc
    criteria=[Criterion("sun_ratio_pct",1,0,100,True),Criterion("earth_ratio_pct",0,0,100,True),
              Criterion("slope_deg",0,0,20,False),Criterion("tri_value",0,0,10,False)]
    sites=[dict(site_id="A",latitude_deg=-89,longitude_deg=0,height_m=0,slope_deg=1,aspect_deg=0,
                tri_value=1,tri_method="Riley",dem_source="fixture")]
    horizon=[dict(site_id="A",azimuth_deg=float(a),horizon_elevation_deg=-90,
                  observer_height_m=2,coverage_status="complete") for a in (0,90,180,270)]
    times=["2026-01-01T00:00:00Z","2026-01-01T01:00:00Z"]
    ephemeris=[dict(site_id="A",time_utc=parse_utc(t),sun_az_deg=0,sun_el_deg=20,
                    earth_az_deg=180,earth_el_deg=20) for t in times]
    manifest=dict(data_label="REAL",reference_frame="MOON_ME_DE421",
                  time_coverage_utc=[times[0],"2026-01-01T02:00:00Z"],
                  horizons=dict(status="success",provenance=[{"site_id":"A","target":10},{"site_id":"A","target":399}]),
                  raster_metadata=dict(dem=dict(sha256=("a"*64),source_url="fixture",reference_radius_m=1737400,crs_wkt=MOON.to_wkt())),criteria=[c.__dict__ for c in criteria],constraints={},
                  body="Moon",reference_radius_m=1737400,vertical_datum="fixture",tri_method="Riley",source="fixture",
                  longitude_convention="east_positive_-180_180",latitude_type="planetocentric",
                  units={"angle":"deg","length":"m","duration":"h","time":"UTC"},
                  horizon=dict(method="body_fixed_3d",azimuth_step_deg=90,observer_height_m=2,search_radius_m=100))
    report=evaluate_outputs(tmp_path,sites,horizon,ephemeris,manifest,[times[0]],2,1)
    import csv
    with (tmp_path/"scenarios.csv").open(encoding="utf-8",newline="") as stream:
        scenarios=list(csv.DictReader(stream))
    assert float(scenarios[0]["mcda_score"])==pytest.approx(1)
    assert report["criteria"]==[c.__dict__ for c in criteria]


def test_conditional_assumptions_use_actual_azimuth_step():
    assumptions=conditional_assumptions(12000,2.5)
    assert "2.5 deg rays" in assumptions[1]
    assert "0.5 deg rays" not in assumptions[1]


def test_nested_priority_nodata_not_replaced_by_coarse_and_outside_fallback():
    fine = np.ones((11,11))
    fine[4:7,4:7]=np.nan
    p = dict(transform=from_origin(0,11,1,1))
    coarse = np.ones((21,21))*3
    cp = dict(transform=from_origin(-10,21,2,2))
    values,sources = sample_nested(np.array([1.,5.,-5.]),np.array([10.,6.,5.]),[(fine,p),(coarse,cp)])
    assert values[0]==1 and sources[0]==0
    assert np.isnan(values[1]) and sources[1]==0
    assert values[2]==3 and sources[2]==1


def test_multiscale_profile_uniform_surface_radii_and_unknown_default():
    p = profile(401)
    z = np.zeros((401,401))
    inv = Transformer.from_crs(MOON,MOON.geodetic_crs,always_xy=True)
    lon,lat = inv.transform(0,10000)
    site = dict(site_id="SYNTHETIC",latitude_deg=lat,longitude_deg=lon,height_m=0)
    h,d,c = multiscale_profile([(z,p)],site,radii_m=(100,200,300),azimuth_step_deg=90,
                               observer_height_m=0,tolerance_deg=0.0001)
    assert len(h)==4 and len(c)==12
    assert all(r["coverage_status"]=="unknown" for r in h)
    assert all(r["coverage_complete"] for r in d)
    h,_,_ = multiscale_profile([(z,p)],site,radii_m=(100,200,300),azimuth_step_deg=90,
                               observer_height_m=0,tolerance_deg=0.0001,terrain_ceiling_m=0)
    assert all(r["coverage_status"]=="complete" for r in h)


def test_multiscale_new_distant_ridge_prevents_convergence():
    p = profile(401)
    z = np.zeros((401,401))
    z[150,:]=100  # 250 m north
    inv = Transformer.from_crs(MOON,MOON.geodetic_crs,always_xy=True)
    lon,lat = inv.transform(0,10000)
    site = dict(site_id="SYNTHETIC",latitude_deg=lat,longitude_deg=lon,height_m=0)
    h,d,_ = multiscale_profile([(z,p)],site,radii_m=(100,200,300),azimuth_step_deg=90,
                               observer_height_m=0,terrain_ceiling_m=500)
    assert h[0]["coverage_status"]=="unknown"
    assert d[0]["status"]=="radius_not_converged"


class Response:
    def __init__(self,data,status=206,headers=None):
        self.data,self.status,self.headers = data,status,headers or {}
    def __enter__(self): return self
    def __exit__(self,*args): pass
    def read(self,n): return self.data[:n]


def server_fixture(monkeypatch,truncate_first=False,status=206,etag="test"):
    data = bytes(range(256))*4
    metadata = dict(url="https://example.invalid/fixture.TIF",etag="test",content_length_bytes=len(data))
    calls = []
    def transport(request,timeout):
        calls.append(request)
        start,end = map(int,request.headers["Range"].removeprefix("bytes=").split("-"))
        block = data[start:end+1]
        if truncate_first and len(calls)==1: block=block[:-1]
        return Response(block,status,dict(ETag=etag,**{"Content-Range":f"bytes {start}-{end}/{len(data)}"}))
    monkeypatch.setattr(range_cache,"urlopen",transport)
    return data,metadata,calls


def test_range_cache_exact_bytes_offline_and_hash_validation(tmp_path,monkeypatch):
    data,metadata,calls = server_fixture(monkeypatch)
    cache = RangeCache(metadata,tmp_path,block_bytes=64)
    assert cache.read_range(5,130)==data[5:131]
    assert len(calls)==3
    cache.offline=True
    assert cache.read_range(5,130)==data[5:131] and len(calls)==3
    block = next(cache.folder.glob("*.bin"))
    block.write_bytes(b"x"*64)
    with pytest.raises(ValueError,match="hỏng"):
        cache.read_range(0,191)
    cache.pool.shutdown()


def test_range_cache_retries_short_read_and_budget(tmp_path,monkeypatch):
    data,metadata,calls = server_fixture(monkeypatch,truncate_first=True)
    cache = RangeCache(metadata,tmp_path,block_bytes=64)
    assert cache.read_range(0,63)==data[:64] and len(calls)==2
    assert cache.stats()["requested_bytes_including_retries"]==128
    cache.pool.shutdown()
    limited = RangeCache(metadata,tmp_path/"limited",max_transfer_mib=32/1024**2,block_bytes=64)
    with pytest.raises(ValueError,match="ngân sách"):
        limited.read_range(0,63)
    limited.pool.shutdown()


@pytest.mark.parametrize("status,etag",[(200,"test"),(206,"different")])
def test_range_cache_rejects_full_download_and_source_change(tmp_path,monkeypatch,status,etag):
    _,metadata,_ = server_fixture(monkeypatch,status=status,etag=etag)
    cache = RangeCache(metadata,tmp_path,block_bytes=64)
    with pytest.raises(ValueError): cache.read_range(0,63)
    cache.pool.shutdown()


def test_range_proxy_head_and_single_range_only(tmp_path,monkeypatch):
    data,metadata,_ = server_fixture(monkeypatch)
    with RangeCache(metadata,tmp_path,block_bytes=64) as cache:
        url = cache.url.removeprefix("/vsicurl/")
        with urlopen(Request(url,method="HEAD"),timeout=3) as response:
            assert int(response.headers["Content-Length"])==len(data)
        with urlopen(Request(url,headers={"Range":"bytes=20-90"}),timeout=3) as response:
            assert response.status==206 and response.read()==data[20:91]


def test_cog_subset_native_and_overview_cache(tmp_path,monkeypatch):
    p = profile(64,20)
    source = tmp_path/"source.TIF"
    z = np.arange(64*64,dtype="float32").reshape(64,64)
    with rasterio.open(source,"w",**p) as dst:
        dst.write(z,1)
        dst.build_overviews([2,4],Resampling.average)
    class Proxy:
        url = str(source)
        def __enter__(self): return self
        def __exit__(self,*args): pass
        def stats(self): return dict(requested_bytes_including_retries=0)
    monkeypatch.setattr(wide_dem,"RangeCache",lambda *a,**k:Proxy())
    # Window coordinates centered on (0,0), so move fixture to surround origin.
    with rasterio.open(source,"r+") as dst:
        dst.transform = from_origin(-640,640,20,20)
    metadata = dict(url="synthetic",etag="fixture",content_length_bytes=source.stat().st_size,
                    resolution_m=[20,20],overviews=[2,4])
    cache = tmp_path/"cache"
    a,ap,am = wide_dem.cache_window(cache,metadata,160,20)
    assert a.shape==(16,16) and np.allclose(a,z[24:40,24:40])
    b,bp,bm = wide_dem.cache_window(cache,metadata,160,80)
    assert b.shape==(4,4) and bp["transform"].a==80
    assert not am["from_cache"]
    _,_,cached = wide_dem.cache_window(cache,metadata,160,20)
    assert cached["from_cache"]
    with pytest.raises(ValueError,match="vượt"):
        wide_dem.cache_window(cache,metadata,100000,20,max_window_mib=1)
    with pytest.raises(ValueError,match="Offline"):
        wide_dem.cache_window(tmp_path/"empty_cache",metadata,160,20,offline=True)


def test_overlap_statistics_no_automatic_datum_correction():
    z,_,p = fixture_data()
    stats = overlap_statistics(z,p,z-2,p)
    assert stats["median_difference_m"]==2
    assert not stats["automatic_vertical_correction"]


@pytest.mark.parametrize("target",["data/raw","data/raw/derived","data/processed/demo", "data/processed/site04_real","."])
def test_phase3_protects_original_data_and_prior_outputs(tmp_path,target):
    with pytest.raises(ValueError): protected_output(tmp_path,tmp_path/target)
    assert protected_output(tmp_path,tmp_path/"data/processed/phase3").name=="phase3"


def test_phase3_ceiling_cannot_be_passed_as_unconditional_nasa_result():
    metadata = dict(data_label="REAL",reference_frame="MOON_ME_DE421",body="Moon",reference_radius_m=1737400,
                    units=dict(angle="deg",length="m",duration="h",time="UTC"),
                    longitude_convention="east_positive_-180_180",latitude_type="planetocentric",phase=3,
                    raster_metadata=dict(dem=dict(sha256="a"*64,source_url="synthetic_fixture",reference_radius_m=1737400,crs_wkt=MOON.to_wkt())),
                    horizons=dict(provenance=[dict(site_id="T",target=target) for target in (10,399)]),
                    horizon=dict(method="body_fixed_3d",terrain_ceiling_m=12000))
    with pytest.raises(ValueError,match="giả định"):
        validate_real_provenance(metadata,{"T"})
    metadata.update(result_class="NASA_DERIVED_CONDITIONAL_MODEL",assumptions=["Synthetic test ceiling"])
    validate_real_provenance(metadata,{"T"})


def test_phase3_end_to_end_strict_and_conditional_remain_separate(tmp_path,monkeypatch):
    """Synthetic sources only in pytest temp; checks integration and preservation."""
    import json
    from lunar_model import phase3
    from lunar_model.io import load_manifest,read_table
    from lunar_model.raster import save_layer
    from lunar_model.timebase import interval_starts
    root = tmp_path
    old = root/"data/processed/site04_real"
    demo = root/"data/processed/demo"
    raw = root/"data/raw/lola/Site04_final_adj_5mpp_surf.tif"
    old.mkdir(parents=True);demo.mkdir(parents=True);raw.parent.mkdir(parents=True)
    (demo/"marker.txt").write_text("Do not overwrite DEMO")
    z,layers,p = fixture_data(601)
    save_layer(raw,z,p,"m")
    source_hash = phase3.checksum(raw)
    for name,values in zip(("slope","aspect","tri"),layers):
        save_layer(old/f"{name}.tif",values,p,"m" if name=="tri" else "deg",source_sha256=source_hash)
    original = load_manifest(Path(__file__).resolve().parents[1]/"data/demo/manifest.json")
    original.update(data_label="REAL",reference_frame="MOON_ME_DE421",reference_radius_m=1737400,
                    raster_metadata=dict(dem=dict(sha256=source_hash,source_url="synthetic_test_fixture",reference_radius_m=1737400,crs_wkt=MOON.to_wkt())),
                    horizons=dict(provenance=[],errors=[]))
    (old/"run_manifest.json").write_text(json.dumps(original),encoding="utf-8")
    monkeypatch.setattr(phase3,"probe_remote",lambda:dict(url="synthetic_test_fixture",etag="fixture",content_length_bytes=1024))
    monkeypatch.setattr(phase3,"cache_window",lambda *a,**k:(z,p,dict(synthetic=True)))
    def synthetic_horizon(layers,site,radii_m,azimuth_step_deg):
        h,d,c = [],[],[]
        for az in (0,90,180,270):
            h.append(dict(site_id=site["site_id"],azimuth_deg=az,horizon_elevation_deg=None,observer_height_m=2,coverage_status="unknown"))
            d.append(dict(site_id=site["site_id"],azimuth_deg=az,coverage_complete=True))
            c.extend(dict(site_id=site["site_id"],azimuth_deg=az,radius_m=r,sampled_max_elevation_deg=10) for r in radii_m)
        return h,d,c
    monkeypatch.setattr(phase3,"multiscale_profile",synthetic_horizon)
    def synthetic_ephemeris(sites,start,stop,step_hours,*args):
        hours = (stop-start).total_seconds()/3600
        times = interval_starts(start,hours,step_hours)+[stop]
        rows = [dict(site_id=s["site_id"],time_utc=t,sun_az_deg=180,sun_el_deg=20,earth_az_deg=180,earth_el_deg=20)
                for s in sites for t in times]
        provenance = [dict(site_id=s["site_id"],target=target,from_cache=True) for s in sites for target in (10,399)]
        return rows,provenance
    monkeypatch.setattr(phase3,"fetch_ephemeris",synthetic_ephemeris)
    out = root/"data/processed/phase3"
    report = phase3.run_phase3(root,out,terrain_ceiling_m=12000,azimuth_step_deg=90,
                               landings=["2026-11-12T00:00:00Z","2026-11-26T00:00:00Z"])
    assert report["prior_outputs_unchanged"] and report["evaluated_count"]==0
    assert report["blocked_count"]==16
    conditional = out/"conditional_ceiling_12000m"
    scenarios = read_table(conditional/"scenarios.csv","scenarios")
    assert len(scenarios)==16
    assert all(r["sun_ratio_pct"]==100 and r["earth_ratio_pct"]==100 and r["feasible"] for r in scenarios)
    assert len(read_table(conditional/"ranking.csv","scenarios"))==16
    model = json.loads((conditional/"run_manifest.json").read_text(encoding="utf-8"))
    assert model["result_class"]=="NASA_DERIVED_CONDITIONAL_MODEL" and model["assumptions"]
    assert "90 deg rays" in model["assumptions"][1]
    assert [c["weight"] for c in model["criteria"]]==[.35,.35,.2,.1]
    strict_manifest=json.loads((out/"run_manifest.json").read_text(encoding="utf-8"))
    assert strict_manifest["files"]["solar_incidence"]=="solar_incidence.csv"
    assert (out/"solar_incidence.csv").is_file()
    assert (demo/"marker.txt").read_text()=="Do not overwrite DEMO"
    assert json.loads((old/"run_manifest.json").read_text(encoding="utf-8"))==original

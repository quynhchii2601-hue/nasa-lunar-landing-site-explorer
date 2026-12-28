"""Read-only formula audit. Writes evidence only; never reruns/writes NASA pipelines.

Run: .venv/Scripts/python.exe scripts/formula_audit_checks.py
Synthetic counterexamples below are audit fixtures, not NASA observations.
"""

import ast
from collections import defaultdict
from copy import deepcopy
import csv
from datetime import datetime,timedelta,timezone
from decimal import Decimal,localcontext
import hashlib
import itertools
import json
import math
from pathlib import Path
import subprocess
import sys
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))

import numpy as np
import rasterio
from rasterio.transform import from_origin
from rasterio.windows import Window,from_bounds

from lunar_model.config import DEMO_CRITERIA,Criterion,Constraints
from lunar_model.horizons import request_parameters
from lunar_model.metrics import summarize
from lunar_model.multiscale_horizon import classify_direction,sample_nested
from lunar_model.optimization import evaluate_candidates
from lunar_model.phase2 import comparison
from lunar_model import phase3
from lunar_model.raster import horn_riley,terrain_layers,spherical_elevation,bilinear
from lunar_model.scoring import normalize
from lunar_model.visibility import compute_visibility


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream,"sha256").hexdigest()


def read_csv(path):
    with path.open(encoding="utf-8",newline="") as stream:
        return list(csv.DictReader(stream))


def utc(value):
    return datetime.fromisoformat(value.replace("Z","+00:00"))


def snapshot():
    paths = list((ROOT/"data").rglob("*"))+list((ROOT/"lunar_model").glob("*.py"))+list((ROOT/"tests").rglob("*.py"))
    paths += [ROOT/p for p in ("PROJECT_REQUIREMENTS.md","docs/SRS.md","docs/PHASE_2_VALIDATION.md",
                               "docs/PHASE_3_VALIDATION.md","main.py","pyproject.toml","requirements.txt")]
    return {str(p.relative_to(ROOT)):sha(p) for p in sorted(set(paths)) if p.is_file()}


def vector_elevation(radius,z0,agl,d,z1,az=37,latitude=-89.3,longitude=-130):
    """Independent full body-fixed vector construction, no production geodesic."""
    phi,lam,a = map(math.radians,(latitude,longitude,az))
    delta = d/radius
    phi2 = math.asin(math.sin(phi)*math.cos(delta)+math.cos(phi)*math.sin(delta)*math.cos(a))
    lam2 = lam+math.atan2(math.sin(a)*math.sin(delta)*math.cos(phi),math.cos(delta)-math.sin(phi)*math.sin(phi2))
    def unit(p,l): return np.array([math.cos(p)*math.cos(l),math.cos(p)*math.sin(l),math.sin(p)])
    up = unit(phi,lam)
    east = np.array([-math.sin(lam),math.cos(lam),0])
    north = np.array([-math.sin(phi)*math.cos(lam),-math.sin(phi)*math.sin(lam),math.cos(phi)])
    v = (radius+z1)*unit(phi2,lam2)-(radius+z0+agl)*up
    return math.degrees(math.atan2(float(v@up),math.hypot(float(v@east),float(v@north))))


def decimal_score(row):
    with localcontext() as context:
        context.prec = 45
        s,e,b,t = (Decimal(str(row[k])) for k in ("sun_ratio_pct","earth_ratio_pct","slope_deg","tri_value"))
        clip = lambda v:min(Decimal(1),max(Decimal(0),v))
        return (Decimal(".35")*clip(s/100)+Decimal(".35")*clip(e/100)
                +Decimal(".20")*clip((20-b)/20)+Decimal(".10")*clip((10-t)/10))


def main():
    before = snapshot()
    print(f"Protected baseline: {len(before)} existing files",flush=True)
    evidence = dict(audit_time_utc=datetime.now(timezone.utc).isoformat(),checks=[],findings=[])
    def check(name,details):
        evidence["checks"].append(dict(id=name,status="passed",details=details))
        print(name,"passed",flush=True)

    # Independent exact stencil values, not expected numbers computed by production helpers.
    z = np.array([[Decimal(11),Decimal(12),Decimal(13)],
                  [Decimal(14),Decimal(10),Decimal(15)],
                  [Decimal(16),Decimal(17),Decimal(18)]],dtype=object)
    expected_tri = Decimal(204).sqrt()
    actual_tri = horn_riley(z.astype(float),5,5)[2][1,1]
    assert abs(actual_tri-float(expected_tri))<1e-12
    check("A01_Riley_8_neighbors",dict(squared_differences_sum=204,expected_m=str(expected_tri),actual_m=actual_tri))
    rows,cols = np.mgrid[:5,:5]
    plane = .1*(cols*5)+.2*(-rows*5)
    p,q,tri = horn_riley(plane,5,5)
    expected_slope = math.degrees(math.atan(math.sqrt(.05)))
    assert abs(p[2,2]-.1)<1e-14 and abs(q[2,2]-.2)<1e-14
    assert abs(tri[2,2]-math.sqrt(7.5))<1e-12
    check("A02_Horn_plane",dict(p=float(p[2,2]),q=float(q[2,2]),slope_deg=expected_slope,
                                tri_m=float(tri[2,2]),expected_aspect_deg=math.degrees(math.atan2(-.1,-.2))%360))

    # Analytic south-polar stereo Jacobian, independent of PyProj Geod finite difference.
    radius,phi,lam = 1737400.,math.radians(-89),math.radians(37)
    rho = 2*radius*math.tan(math.pi/4+phi/2)
    x,y = rho*math.sin(lam),rho*math.cos(lam)
    profile = dict(crs=f"+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R={radius:g} +units=m",
                   transform=from_origin(x-12.5,y+12.5,5,5))
    z = 1000+.1*((cols-2)*5)-.2*(-(rows-2)*5)
    slope,aspect,_ = terrain_layers(z,profile)
    scale = 2/(1-math.sin(phi))*radius/(radius+1000)
    east = scale*(.1*math.cos(lam)-(-.2)*math.sin(lam))
    north = scale*(.1*math.sin(lam)+(-.2)*math.cos(lam))
    expected_aspect = math.degrees(math.atan2(-east,-north))%360
    expected_slope = math.degrees(math.atan(math.hypot(east,north)))
    assert abs(slope[2,2]-expected_slope)<1e-5 and abs(aspect[2,2]-expected_aspect)<1e-4
    check("A03_true_north_analytic_Jacobian",dict(longitude_deg=37,latitude_deg=-89,
          expected_aspect_deg=expected_aspect,actual_aspect_deg=float(aspect[2,2]),
          expected_slope_deg=expected_slope,actual_slope_deg=float(slope[2,2])))

    cases=[]
    for d,z0,h,z1 in [(100,0,2,10),(285000,863.7864379882812,2,1500),(10000,0,0,0)]:
        expected = vector_elevation(radius,z0,h,d,z1)
        actual = float(spherical_elevation(radius,z0,h,np.array([d]),np.array([z1]))[0])
        assert abs(expected-actual)<1e-6
        cases.append(dict(distance_m=d,expected_deg=expected,actual_deg=actual))
    assert abs(cases[-1]["actual_deg"]+math.degrees(10000/(2*radius)))<1e-9
    check("A04_spherical_full_3D_vectors",cases)

    flat = np.zeros((5,5));flat[2,2]=np.nan
    assert all(np.isnan(v[1:4,1:4]).all() for v in horn_riley(flat,5,5))
    t=from_origin(0,5,1,1)
    assert np.isnan(bilinear(flat,t,np.array([2.]),np.array([3.]))[0])
    v,_ = sample_nested(np.array([2.]),np.array([3.]),[(flat,dict(transform=t)),(np.zeros((5,5)),dict(transform=t))])
    assert np.isnan(v[0])
    assert classify_direction([1,1,1],False,[100,200,300],radius,0,2,.01,12000)[0] is False
    check("A05_NoData",dict(gradient_hole_retained=True,bilinear_hole_retained=True,nested_hole_not_filled=True))

    start = utc("2026-11-21T00:00:00Z")
    horizon = [dict(site_id="SYNTHETIC",azimuth_deg=az,horizon_elevation_deg=10 if az==270 else 0,
                    observer_height_m=2,coverage_status="complete") for az in (0,90,180,270)]
    ephemeris = [dict(site_id="SYNTHETIC",time_utc=start,sun_az_deg=315,sun_el_deg=5,earth_az_deg=315,earth_el_deg=6)]
    result=compute_visibility(ephemeris,horizon,90)[0]
    assert result["sun_visible"] is False and result["earth_visible"] is True and result["both_visible"] is False
    horizon[0].update(coverage_status="unknown",horizon_elevation_deg=None)
    assert compute_visibility(ephemeris,horizon,90)[0]["sun_visible"] is None
    check("A06_visibility_wrap_and_equality",dict(interpolated_horizon_deg=5,sun_equal_is_visible=False,earth_above_is_visible=True))

    def states(sun,earth):
        return [dict(site_id="SYNTHETIC",time_utc=start+timedelta(hours=i),sun_visible=s,
                     earth_visible=e,both_visible=s and e) for i,(s,e) in enumerate(zip(sun,earth))]
    full = summarize(states([True]*168+[False],[True]*168+[False]),"SYNTHETIC",start,168,1)
    assert full["sun_hours"]==full["earth_hours"]==full["both_hours"]==168
    partial = summarize(states([False,True,False],[False,False,True]),"SYNTHETIC",start,2.5,1)
    assert (partial["sun_hours"],partial["earth_hours"],partial["both_hours"])==(1,.5,0)
    assert (partial["sun_ratio_pct"],partial["earth_ratio_pct"],partial["max_dark_hours"],partial["max_comm_gap_hours"])==(40,20,1,2)
    check("A07_time_168_and_partial_intervals",dict(seven_days=full,partial_2_5h=partial))
    check("A08_hourly_alias_counterexample",dict(kind="Synthetic counterexample, NOT measured NASA error",
          hourly_samples_visible_pct=full["sun_ratio_pct"],assumed_shadow_each_hour_minutes=[20,40],
          continuous_visible_hours=str(Decimal(168)*Decimal(40)/60),continuous_visible_pct=str(Decimal(100)*40/60),
          conclusion="100% hourly samples do not prove continuously visible"))

    benefits=Criterion("x",1,0,100,True);cost=Criterion("x",1,0,20,False)
    assert normalize(25,benefits)==.25 and normalize(5,cost)==.75
    assert normalize(30,cost)==0 and normalize(-1,cost)==1
    check("A09_normalization",dict(benefit_25_of_100=.25,cost_5_of_20=.75,weights=[c.weight for c in DEMO_CRITERIA]))
    score_rows=[dict(site_id="A",landing_time_utc=start,sun_ratio_pct=100,earth_ratio_pct=100,
                     slope_deg=11,tri_value=0,max_dark_hours=0,max_comm_gap_hours=0),
                dict(site_id="B",landing_time_utc=start,sun_ratio_pct=70,earth_ratio_pct=70,
                     slope_deg=5,tri_value=2,max_dark_hours=1,max_comm_gap_hours=1)]
    evaluated,ranked=evaluate_candidates(score_rows,Constraints(50,50,10,8,48,48),DEMO_CRITERIA)
    assert [r["site_id"] for r in ranked]==["B"] and evaluated[0]["mcda_score"] is None
    assert abs(ranked[0]["mcda_score"]-float(decimal_score(score_rows[1])))<1e-14
    check("A10_constraints_before_ranking",dict(rejected="A",ranked=["B"],score_B=ranked[0]["mcda_score"]))
    mae=comparison(np.array([1,3,np.nan]),np.array([2,5,8]))
    assert mae["mae_deg"]==1.5 and abs(mae["rmse_deg"]-math.sqrt(2.5))<1e-14
    check("A11_MAE_hand",mae)

    base=ROOT/"data/processed/site04_phase3"
    conditional=base/"conditional_ceiling_12000m"
    sites=read_csv(base/"sites.csv")
    scenario_rows=read_csv(conditional/"scenarios.csv")
    ranking=read_csv(conditional/"ranking.csv")
    manifest=json.loads((conditional/"run_manifest.json").read_text(encoding="utf-8"))
    eph=read_csv(base/"ephemeris.csv")
    eph_index={(r["site_id"],utc(r["time_utc"])):r for r in eph}
    site_index={r["site_id"]:r for r in sites}
    cache_comparisons=0;max_cache_delta=0.
    for provenance in manifest["horizons"]["provenance"]:
        saved=json.loads(Path(provenance["path"]).read_text(encoding="utf-8"))
        params=saved["request"]
        site=site_index[provenance["site_id"]]
        expected_height=(float(site["height_m"])+2)/1000
        coords=list(map(float,params["SITE_COORD"].strip("'").split(",")))
        assert abs(coords[2]-expected_height)<1e-11 and params["QUANTITIES"]=="'4'" and params["APPARENT"]=="'AIRLESS'"
        target="sun" if params["COMMAND"]=="'10'" else "earth"
        assert params["COMMAND"] in ("'10'","'399'") and params["CENTER"]=="'coord@301'"
        raw=saved["response"]["result"].split("$$SOE")[1].split("$$EOE")[0].strip()
        count=0
        for fields in csv.reader(raw.splitlines()):
            stamp=datetime.strptime(fields[0].strip(),"%Y-%b-%d %H:%M:%S").replace(tzinfo=timezone.utc)
            row=eph_index[(site["site_id"],stamp)]
            for name,index in (("az",3),("el",4)):
                delta=abs(float(fields[index])-float(row[f"{target}_{name}_deg"]))
                max_cache_delta=max(max_cache_delta,delta);cache_comparisons+=1
                assert delta==0
            count+=1
        assert count==505
    check("A12_NASA_raw_ephemeris_copy",dict(request_count=len(manifest["horizons"]["provenance"]),
          scalar_angles_compared=cache_comparisons,max_abs_difference_deg=max_cache_delta,
          independent_ephemeris_validation=False))

    visibility=read_csv(conditional/"visibility.csv")
    by_site=defaultdict(list)
    for r in visibility: by_site[r["site_id"]].append(r)
    duration_values=[]
    for row in scenario_rows:
        landing=utc(row["landing_time_utc"]);end=landing+timedelta(days=7)
        selected=[r for r in by_site[row["site_id"]] if landing<=utc(r["time_utc"])<end]
        assert len(selected)==168
        for body in ("sun","earth","both"):
            flags=[int(r[f"{body}_visible"]) for r in selected]
            expected=100*sum(flags)/168
            assert abs(expected-float(row[f"{body}_ratio_pct"]))<1e-12
            if body!="both":
                gap=max((len(list(g)) for flag,g in itertools.groupby(flags) if flag==0),default=0)
                name="max_dark_hours" if body=="sun" else "max_comm_gap_hours"
                assert float(row[name])==gap
        duration_values.append((end-landing).total_seconds()/3600)
    check("A13_NASA_120_missions_independent_counts",dict(scenarios=len(scenario_rows),
          selected_intervals_per_mission=168,duration_range_hours=[min(duration_values),max(duration_values)]))

    independently_feasible=[]
    for row in scenario_rows:
        valid=(float(row["sun_ratio_pct"])>=50 and float(row["earth_ratio_pct"])>=50
               and float(row["slope_deg"])<=10 and float(row["tri_value"])<=8
               and float(row["max_dark_hours"])<=48 and float(row["max_comm_gap_hours"])<=48)
        assert valid==(row["feasible"]=="1")
        if valid:
            assert abs(float(row["mcda_score"])-float(decimal_score(row)))<1e-14
            independently_feasible.append(row)
        else: assert row["mcda_score"]=="" and json.loads(row["rejection_reasons"])
    expected_order=sorted(independently_feasible,key=lambda r:(-float(r["mcda_score"]),r["site_id"],r["landing_time_utc"]))
    assert ranking==expected_order and len(ranking)==19
    check("A14_NASA_MCDA_constraints_argmax",dict(scenarios=len(scenario_rows),feasible=len(ranking),
          rejected=len(scenario_rows)-len(ranking),best=ranking[0],best_decimal_score=str(decimal_score(ranking[0]))))

    conv=read_csv(base/"horizon_convergence.csv")
    groups=defaultdict(list)
    for r in conv: groups[(r["site_id"],r["azimuth_deg"])].append(r)
    final_change=0.
    for values in groups.values():
        v=[float(r["sampled_max_elevation_deg"]) for r in values]
        assert len(v)==7 and all(b>=a-1e-8 for a,b in zip(v,v[1:]))
        delta=max(v[-1]-v[-2],v[-2]-v[-3]);final_change=max(final_change,delta)
        assert delta<=.01 and all(r["coverage_complete"]=="True" for r in values)
    strict_h=read_csv(base/"horizon.csv")
    assert all(r["coverage_status"]=="unknown" and r["horizon_elevation_deg"]=="" for r in strict_h)
    assert not read_csv(base/"scenarios.csv") and not read_csv(base/"ranking.csv")
    assert manifest["result_class"]=="NASA_DERIVED_CONDITIONAL_MODEL" and manifest["assumptions"]
    assert manifest["horizon"]["terrain_ceiling_m"]==12000 and manifest["horizon"]["far_field_certified"] is False
    check("A15_convergence_and_scope",dict(directions=len(groups),convergence_rows=len(conv),
          last_two_changes_max_deg=final_change,strict_all_unknown=True,conditional_label_preserved=True))

    # NASA DEM: independent spherical projection inverse and analytic rotation.
    samples=[]
    with rasterio.open(ROOT/"data/raw/lola/Site04_final_adj_5mpp_surf.tif") as dem, \
            rasterio.open(ROOT/"data/processed/site04_real/slope.tif") as slope_src, \
            rasterio.open(ROOT/"data/processed/site04_real/aspect.tif") as aspect_src, \
            rasterio.open(ROOT/"data/processed/site04_real/tri.tif") as tri_src:
        for site in sites:
            r_text,c_text=site["site_id"].split("_R")[1].split("_C")
            r,c=int(r_text),int(c_text)
            stencil=dem.read(1,window=Window(c-1,r-1,3,3)).astype(float)
            a,b,cc,d,e,f,g,h,i=map(float,stencil.ravel())
            pg=((cc+2*f+i)-(a+2*d+g))/40
            qg=((a+2*b+cc)-(g+2*h+i))/40
            tri_value=math.sqrt(math.fsum((v-e)**2 for v in (a,b,cc,d,f,g,h,i)))
            x=dem.transform.c+(c+.5)*5;y=dem.transform.f-(r+.5)*5
            rho=math.hypot(x,y);phi=2*math.atan(rho/(2*radius))-math.pi/2;lam=math.atan2(x,y)
            assert abs(math.degrees(phi)-float(site["latitude_deg"]))<1e-9
            assert abs((math.degrees(lam)-float(site["longitude_deg"])+180)%360-180)<1e-9
            k=2/(1-math.sin(phi))*radius/(radius+e)
            pe=k*(pg*math.cos(lam)-qg*math.sin(lam));pn=k*(pg*math.sin(lam)+qg*math.cos(lam))
            expected_slope=math.degrees(math.atan(math.hypot(pe,pn)))
            expected_aspect=math.degrees(math.atan2(-pe,-pn))%360
            observed=[s.read(1,window=Window(c,r,1,1))[0,0].item() for s in (slope_src,aspect_src,tri_src)]
            assert abs(observed[0]-expected_slope)<1e-6
            assert abs((observed[1]-expected_aspect+180)%360-180)<5e-5
            assert abs(observed[2]-tri_value)<1e-6
            samples.append(dict(site_id=site["site_id"],center_slope_expected_deg=expected_slope,
                                center_slope_stored_deg=observed[0],aspect_expected_deg=expected_aspect,
                                aspect_stored_deg=observed[1],TRI_expected_m=tri_value,TRI_stored_m=observed[2]))
    check("A16_NASA_stencils_and_true_north",samples)

    count=0;sum_abs=0.;sum_square=0.
    with rasterio.open(ROOT/"data/processed/site04_real/slope.tif") as src, \
            rasterio.open(ROOT/"data/raw/lola/Site04_final_adj_5mpp_slp.tif") as ref:
        for _,window in src.block_windows(1):
            a=src.read(1,window=window,masked=True).astype("float64")
            b=ref.read(1,window=window,masked=True).astype("float64")
            difference=(a-b).compressed();difference=difference[np.isfinite(difference)]
            count+=len(difference);sum_abs+=float(np.abs(difference).sum());sum_square+=float((difference**2).sum())
    stored=json.loads((ROOT/"data/processed/site04_real/slope_comparison.json").read_text(encoding="utf-8"))
    assert count==stored["pixel_count"] and abs(sum_abs/count-stored["mae_deg"])<1e-6
    check("A17_NASA_whole_slope_MAE",dict(pixel_count=count,mae_recomputed_from_saved_float32_deg=sum_abs/count,
           mae_recorded_float64_deg=stored["mae_deg"],rmse_recomputed_deg=math.sqrt(sum_square/count)))

    # Incidence reference is deliberately NOT a production implementation.
    incidence=[]
    for beta,az_difference,expected in [(0,0,60),(20,0,40),(20,180,80)]:
        el=math.radians(30);b=math.radians(beta);da=math.radians(az_difference)
        angle=math.degrees(math.acos(math.sin(el)*math.cos(b)+math.cos(el)*math.sin(b)*math.cos(da)))
        assert abs(angle-expected)<1e-12
        incidence.append(dict(beta_deg=beta,delta_az_deg=az_difference,sun_el_deg=30,expected_incidence_deg=expected))
    check("A18_incidence_reference_only",dict(production_implemented=False,hand_cases=incidence))

    # Height discrepancy on actual overlapping data, independent bilinear implementation.
    with rasterio.open(ROOT/"data/raw/lola/Site04_final_adj_5mpp_surf.tif") as src, \
            rasterio.open(ROOT/"data/cache/wide_dem/LDEM_80S_subset_20m_45000extent.tif") as wide:
        rr,cc=np.meshgrid(np.arange(1,src.height-1,20),np.arange(1,src.width-1,20),indexing="ij")
        surface=src.read(1).astype("float64")
        tw=from_bounds(src.bounds.left-40,src.bounds.bottom-40,src.bounds.right+40,src.bounds.top+40,wide.transform)
        window=Window(math.floor(tw.col_off),math.floor(tw.row_off),math.ceil(tw.width),math.ceil(tw.height))
        wz=wide.read(1,window=window,masked=True).astype("float64").filled(np.nan)
        wt=wide.window_transform(window)
        xx=src.transform.c+src.transform.a*(cc+.5);yy=src.transform.f+src.transform.e*(rr+.5)
        u=(xx-wt.c)/wt.a-.5;v=(yy-wt.f)/wt.e-.5
        c0=np.floor(u).astype(int);r0=np.floor(v).astype(int)
        fu=u-c0;fv=v-r0
        interpolated=(wz[r0,c0]*(1-fu)*(1-fv)+wz[r0,c0+1]*fu*(1-fv)
                      +wz[r0+1,c0]*(1-fu)*fv+wz[r0+1,c0+1]*fu*fv)
        difference=surface[rr,cc]-interpolated
        difference=difference[np.isfinite(difference)]
    recorded=json.loads((base/"dem_overlap.json").read_text(encoding="utf-8"))
    expected_mae=float(np.abs(difference).sum()/len(difference))
    assert len(difference)==recorded["sample_count"] and abs(expected_mae-recorded["mae_m"])<1e-10
    check("A19_NASA_height_MAE_independent",dict(sample_count=len(difference),mae_recomputed_m=expected_mae,
          mae_recorded_m=recorded["mae_m"],independent_ground_truth=False))

    # Counterexamples do not write any hypothetical scenario or modify existing results.
    observed=classify_direction([0,1,1],True,[50000,100000,250000],radius,0,2,float("nan"),12000)
    assert observed[0] is True  # observation of current defect, NOT a correctness assertion
    evidence["findings"].append(dict(id="I01",status="confirmed_defect",function="classify_direction",
          input="tolerance_deg=NaN",observed=list(observed),expected="Reject non-finite tolerance or retain unknown",
          current_saved_results_affected="Not demonstrated: actual pipeline uses finite 0.01"))

    from lunar_model.io import read_table
    one_id=ranking[0]["site_id"];one_site=[s for s in read_table(base/"sites.csv","sites") if s["site_id"]==one_id]
    one_h=[r for r in read_table(conditional/"horizon.csv","horizon") if r["site_id"]==one_id]
    one_e=[r for r in read_table(base/"ephemeris.csv","ephemeris") if r["site_id"]==one_id]
    hypothetical=deepcopy(manifest)
    for criterion in hypothetical["criteria"]: criterion["weight"]=1. if criterion["name"]=="sun_ratio_pct" else 0.
    captured={}
    def capture(path,table,rows): captured[Path(path).name]=rows
    with patch.object(Path,"mkdir",return_value=None),patch.object(phase3,"write_table",side_effect=capture), \
            patch.object(phase3,"write_auxiliary"),patch.object(phase3,"dump_json"):
        returned=phase3.evaluate_outputs(ROOT/"AUDIT_NO_WRITE",one_site,one_h,one_e,hypothetical,
                                         [ranking[0]["landing_time_utc"]],168,1)
    actual_score=captured["scenarios.csv"][0]["mcda_score"]
    assert abs(actual_score-.967393441349268)<1e-12 and returned["criteria"][0]["weight"]==1
    evidence["findings"].append(dict(id="I02",status="confirmed_metadata_contract_defect",
          function="phase3.evaluate_outputs",hypothetical_manifest_weights=[1,0,0,0],
          score_implied_by_hypothetical_manifest=1.,actual_score_using_hardcoded_defaults=actual_score,
          current_saved_results_affected="No: recorded criteria currently equal DEMO_CRITERIA",
          filesystem_writes_in_reproduction=False))
    source=(ROOT/"lunar_model/phase3.py").read_text(encoding="utf-8")
    assert "0.5 deg rays" in source
    evidence["findings"].append(dict(id="I03",status="confirmed_static_metadata_defect",
          function="phase3.run_phase3",issue="Assumption text hardcodes 0.5 deg although CLI accepts other azimuth_step_deg",
          current_saved_results_affected="No: current azimuth_step_deg is 0.5"))

    # Run existing tests unchanged; pytest's configured temporary directory is inside workspace.
    assert (ROOT/".pytest_tmp").resolve().is_relative_to(ROOT)
    pytest=subprocess.run([sys.executable,"-m","pytest","-q","-p","no:cacheprovider"],cwd=ROOT,
                           capture_output=True,text=True,encoding="utf-8")
    evidence["existing_pytest"]=dict(returncode=pytest.returncode,stdout=pytest.stdout,stderr=pytest.stderr)
    assert pytest.returncode==0
    after=snapshot()
    evidence["preservation"]=dict(existing_files_checked=len(before),unchanged=before==after,
          changed_existing_paths=[p for p in before if before[p]!=after.get(p)],
          baseline_aggregate_sha256=hashlib.sha256(json.dumps(before,sort_keys=True).encode()).hexdigest(),
          final_aggregate_sha256=hashlib.sha256(json.dumps(after,sort_keys=True).encode()).hexdigest())
    assert before==after,"Audit changed existing protected files"
    evidence["source_locations"]={}
    for folder in (ROOT/"lunar_model",ROOT/"tests"):
        for path in folder.glob("*.py"):
            tree=ast.parse(path.read_text(encoding="utf-8"))
            evidence["source_locations"][str(path.relative_to(ROOT))]={n.name:n.lineno for n in tree.body if isinstance(n,(ast.FunctionDef,ast.ClassDef))}
    path=ROOT/"docs/FORMULA_AUDIT_EVIDENCE.json"
    path.write_text(json.dumps(evidence,ensure_ascii=False,indent=2,allow_nan=False),encoding="utf-8")
    print(f"{len(evidence['checks'])} independent check groups passed; {len(evidence['findings'])} defects recorded",flush=True)
    print(pytest.stdout.strip(),flush=True)
    print("Protected files unchanged:",len(before),flush=True)


if __name__=="__main__":
    main()

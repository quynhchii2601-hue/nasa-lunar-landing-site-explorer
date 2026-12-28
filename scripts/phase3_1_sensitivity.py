"""Offline sensitivity analysis using cached real Horizons rows and conditional horizon."""
import csv
import argparse
import json
from datetime import timedelta
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))

from lunar_model.config import Criterion,Constraints,DEMO_CRITERIA
from lunar_model.horizons import fetch_ephemeris
from lunar_model.io import read_table
from lunar_model.metrics import summarize
from lunar_model.optimization import evaluate_candidates
from lunar_model.raster import solar_incidence
from lunar_model.timebase import parse_utc,format_utc
from lunar_model.visibility import compute_visibility


def main() -> None:
    parser=argparse.ArgumentParser(description="Offline Phase 3.1 time/MCDA sensitivity")
    parser.add_argument("--output",type=Path,default=None,
                        help="New result directory; existing directories are never overwritten")
    args=parser.parse_args()
    root=Path(__file__).resolve().parents[1]
    source=root/"data/processed/site04_phase3/conditional_ceiling_12000m"
    output=(args.output or root/"data/processed/site04_phase3_1_reproduction").resolve()
    if output.exists():
        raise FileExistsError(f"Refusing to overwrite existing output: {output}")
    output.mkdir(parents=True)
    sites=read_table(source/"sites.csv","sites")
    site=next(s for s in sites if s["site_id"]=="SITE04_R1641_C86")
    horizon=read_table(source/"horizon.csv","horizon")
    profile=[r for r in horizon if r["site_id"]==site["site_id"]]
    max_gap=json.loads((source/"run_manifest.json").read_text(encoding="utf-8"))["horizon"]["azimuth_step_deg"]
    start=parse_utc("2026-11-21T00:00:00Z")
    stop=start+timedelta(hours=168)
    cache=root/"data/cache/horizons"
    sensitivity=[]
    transitions={}
    ephemerides={}
    for hours in (1.0,0.5,0.25):
        rows,provenance=fetch_ephemeris([site],start,stop,hours,2,1737400,cache,offline=True)
        ephemerides[hours]=rows
        states=compute_visibility(rows,profile,max_gap)
        metric=summarize(states,site["site_id"],start,168,hours)
        sensitivity.append(dict(step_minutes=hours*60,step_hours=hours,
                                ephemeris_rows=len(rows),interval_count=len(states)-1,
                                interval_hours=168,
                                sun_ratio_pct=metric["sun_ratio_pct"],earth_ratio_pct=metric["earth_ratio_pct"],
                                both_ratio_pct=metric["both_ratio_pct"],max_dark_hours=metric["max_dark_hours"],
                                max_comm_gap_hours=metric["max_comm_gap_hours"],
                                horizon_scope="conditional_ceiling_12000m",
                                all_horizons_cache_hits=all(p["from_cache"] for p in provenance)))
        transitions[str(int(hours*60))]={}
        for body in ("sun_visible","earth_visible"):
            changes=[]
            for i,row in enumerate(states):
                before=states[i-1][body] if i else None
                if i and row[body] != before:
                    changes.append(dict(time_utc=format_utc(row["time_utc"]),from_state=before,to_state=row[body]))
            transitions[str(int(hours*60))][body]=changes
    rows=json.load((source/"metrics.json").open(encoding="utf-8"))
    constraints=Constraints(50,50,10,8,48,48)
    criteria={
        "default_0.35_0.35_0.20_0.10":DEMO_CRITERIA,
        "sun_only":(Criterion("sun_ratio_pct",1,0,100,True),Criterion("earth_ratio_pct",0,0,100,True),
                    Criterion("slope_deg",0,0,20,False),Criterion("tri_value",0,0,10,False)),
        "terrain_only":(Criterion("sun_ratio_pct",0,0,100,True),Criterion("earth_ratio_pct",0,0,100,True),
                         Criterion("slope_deg",.5,0,20,False),Criterion("tri_value",.5,0,10,False)),
    }
    mcda={}
    for label,weights in criteria.items():
        evaluated,ranked=evaluate_candidates(rows,constraints,weights)
        mcda[label]=dict(weights=[c.weight for c in weights],feasible_count=len(ranked),
                         top=[dict(site_id=r["site_id"],landing_time_utc=format_utc(parse_utc(r["landing_time_utc"]) if isinstance(r["landing_time_utc"],str) else r["landing_time_utc"]),
                                   score=r["mcda_score"]) for r in ranked[:5]])
    with (output/"time_sensitivity.csv").open("w",encoding="utf-8-sig",newline="") as stream:
        writer=csv.DictWriter(stream,fieldnames=list(sensitivity[0]))
        writer.writeheader();writer.writerows(sensitivity)
    (output/"state_transitions.json").write_text(json.dumps(transitions,indent=2),encoding="utf-8")
    (output/"mcda_weight_sensitivity.json").write_text(json.dumps(mcda,indent=2),encoding="utf-8")
    real_rows=[r for r in read_table(source/"ephemeris.csv","ephemeris") if r["site_id"]==site["site_id"]]
    fields=["site_id","time_utc","sun_az_deg","sun_el_deg","slope_deg","downslope_aspect_deg",
            "incidence_deg","signed_cos_incidence","input_label"]
    with (output/"solar_incidence_real.csv").open("w",encoding="utf-8-sig",newline="") as stream:
        writer=csv.DictWriter(stream,fieldnames=fields);writer.writeheader()
        for row in real_rows:
            angle,cosine=solar_incidence(row["sun_az_deg"],row["sun_el_deg"],site["slope_deg"],site["aspect_deg"])
            writer.writerow(dict(site_id=row["site_id"],time_utc=format_utc(row["time_utc"]),
                                 sun_az_deg=row["sun_az_deg"],sun_el_deg=row["sun_el_deg"],
                                 slope_deg=site["slope_deg"],downslope_aspect_deg=site["aspect_deg"],
                                 incidence_deg=angle,signed_cos_incidence=cosine,
                                 input_label="NASA_JPL_HORIZONS + NASA_LOLA_DERIVED"))
    print(json.dumps(dict(sensitivity=sensitivity,transitions=transitions,mcda=mcda),indent=2))


if __name__=="__main__":
    main()

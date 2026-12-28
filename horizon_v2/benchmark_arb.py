"""Run with study Python: python -m horizon_v2.benchmark_arb."""
import json
from pathlib import Path
import time
from collections import Counter
from .arb_engine import DEM,horizon
from .arb_adapter import Limits,working_set


def main():
    rows=[]
    z=[[0]*121 for _ in range(121)];z[30][60]=500
    grid=DEM(tuple(map(tuple,z)),-60,60,1,-1,'ridge_1m')
    layers=[]
    for pixel,height in ((5,0),(20,100),(80,200)):
        layers.append(DEM(tuple(tuple(height for _ in range(9)) for _ in range(9)),
                          -4*pixel,4*pixel,pixel,-pixel,f'{pixel}m'))
    masked=DEM(((0,0,0),(0,None,0),(0,0,0)),-1,1,1,-1,'masked')
    R=1737400
    tangent=[DEM(((0,0,0),(0,500,0),(0,0,0)),2*R-1,1,1,-1),
             DEM(((0,0,0),)*3,2*R-100000,100000,100000,-100000)]
    gap=[DEM(((0,0,0),)*3,-1,2,1,-1),DEM(((0,0,0),)*3,-1,5,1,-1)]
    for label,data,end,topology in (('ridge_enclosure',[grid],40,False),
                                    ('ridge_with_roots',[grid],40,True),
                                    ('seam_5_20_80',layers,100,True),
                                    ('interior_tangent',tangent,60000,True),
                                    ('masked_source',[masked,*layers],'0.1',False),
                                    ('support_gap',gap,4,False),
                                    ('node_budget',[grid],40,False),
                                    ('singular_projection',[grid],'0.1',False)):
        w=time.perf_counter();c=time.process_time()
        is_tangent=label=='interior_tangent'
        r=horizon(data,89 if is_tangent else 0,0 if is_tangent else (90 if label=='singular_projection' else -90),
                  90 if is_tangent else 0,end,
                  limits=Limits(cpu_s=30,nodes=1 if label=='node_budget' else 100000),topology=topology)
        row=dict(case=label,wall_s=time.perf_counter()-w,cpu_s=time.process_time()-c,
                 rss_after_bytes=working_set(),nodes=r.nodes,bits=r.bits,status=r.status,
                 reason=r.reason,events=len(r.events),corner_candidates=len(r.corner_candidates),
                 coverage_certified=r.coverage_certified,leaves=len(r.leaves),
                 L=str(r.lower_witness),U=str(r.upper),
                 width_deg=float(r.upper-r.lower_witness) if r.lower_witness is not None else None)
        rows.append(row)
    data=dict(cases=rows,status_counts=dict(Counter(row['status'] for row in rows)),
              reason_counts=dict(Counter(row['reason'] for row in rows)))
    target=Path(__file__).with_name('arb_topology_benchmark_results.json')
    target.write_text(json.dumps(data,indent=2),encoding='utf-8')
    print(json.dumps(data,indent=2))


if __name__=='__main__':main()

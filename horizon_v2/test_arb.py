import unittest
from fractions import Fraction as F
import mpmath as mp
from flint import ctx
from horizon_v2.arb_adapter import (ball,interval,bounds,precision,exact,compare,
    enu,arc,project,isolate,Budget,Limits,Unresolved,elevation,escalate,acos)
from horizon_v2.arb_engine import DEM,surface,horizon,grid_events


def dem(size=9,height=0,pixel=1):
    return DEM(tuple(tuple(height for _ in range(size)) for _ in range(size)),
               -(size//2)*pixel,(size//2)*pixel,pixel,-pixel)


class Tests(unittest.TestCase):
    def test_input_context_and_comparison(self):
        with self.assertRaises(TypeError): exact(0.1)
        old=ctx.prec
        with precision(128):
            self.assertEqual(compare(interval(0,2),ball(1)),'overlap')
            self.assertEqual(compare(ball(0),ball(1)),'less')
        self.assertEqual(old,ctx.prec)

    def test_geometry_against_independent_oracle(self):
        with precision(128),mp.workdps(100):
            for lat in ('-90','-89.999999','-89.5'):
                q=arc('42',lat,'359.9',ball('30'),'1737400')
                x,y=project(q,'1737400')
                lon=mp.radians(42);p=mp.radians(mp.mpf(lat));a=mp.radians(mp.mpf('359.9'));t=mp.mpf(30)/1737400
                up=[mp.cos(p)*mp.cos(lon),mp.cos(p)*mp.sin(lon),mp.sin(p)]
                east=[-mp.sin(lon),mp.cos(lon),0];north=[-mp.sin(p)*mp.cos(lon),-mp.sin(p)*mp.sin(lon),mp.cos(p)]
                ref=[mp.cos(t)*u+mp.sin(t)*(mp.sin(a)*e+mp.cos(a)*n) for u,e,n in zip(up,east,north)]
                for value,truth in zip((x,y),(2*1737400*ref[1]/(1-ref[2]),2*1737400*ref[0]/(1-ref[2]))):
                    lo,hi=bounds(value)
                    self.assertTrue(mp.mpf(lo.numerator)/lo.denominator<=truth<=mp.mpf(hi.numerator)/hi.denominator)

    def test_singularity(self):
        with precision(128),self.assertRaises(Unresolved):
            project(arc('0','90','0',ball(0),'1737400'),'1737400')

    def test_tangent_only_vertex_and_mask_at_seam(self):
        # Equatorial eastward great circle: projected x=2R*cos(t),
        # y=-2R*sin(t). The patch to the right of x=2R is touched only at t=0.
        R=1737400;z=((0,0,0),(0,500,0),(0,0,0))
        grid=DEM(z,2*R-1,1,1,-1)
        with precision(128):
            events=grid_events([grid],90,0,90,R,1,Budget())
            self.assertTrue(any(axis=='x' and i==1 and root.kind=='repeated_endpoint'
                                and root.lo==root.hi==0 for _,axis,i,root in events))
            x,y=project(arc(90,0,90,ball(0),R),R)
            self.assertTrue(surface([grid],x,y,Budget()).contains(500))
            masked=DEM(((0,0,None),(0,500,0),(0,0,0)),2*R-1,1,1,-1)
            with self.assertRaises(Unresolved):
                surface([masked,grid],x,y,Budget())

    def test_roots_simple_repeated_coincident(self):
        with precision(128):
            simple=isolate(ball(0),ball(0),ball(1),'-0.1','0.1',Budget(),tolerance='0.001')
            self.assertTrue(simple and all(e.kind=='simple_endpoint' for e in simple))
            tangent=isolate(ball(-1),ball(1),ball(0),'-0.1','0.1',Budget(),tolerance='0.001')
            self.assertTrue(tangent and all(e.kind=='repeated_endpoint' for e in tangent))
            ambiguous=isolate(ball(-1),ball(0),ball(1),'1.5','1.6',Budget(),tolerance='0.001')
            self.assertTrue(any(e.kind=='unresolved_contact' for e in ambiguous))
            self.assertEqual(isolate(ball(0),ball(0),ball(0),0,1,Budget())[0].kind,'coincident')

    def test_contact_nodata_and_priority(self):
        z=[[0]*5 for _ in range(5)];z[1][1]=None
        fine=DEM(tuple(map(tuple,z)),-2,2,1,-1)
        with precision(128),self.assertRaises(Unresolved):
            surface([fine,dem(9,100,4)],ball(0),ball(0),Budget())

    def test_shared_vertex_and_seam(self):
        fine=dem(5,0);coarse=dem(9,100,4)
        with precision(128):
            self.assertTrue(surface([fine,coarse],ball(0),ball(0),Budget()).contains(0))
            self.assertTrue(surface([fine,coarse],ball(0),interval('1.9','2.1'),Budget()).contains(100))
            self.assertTrue(surface([fine,coarse],ball(0),ball('2.1'),Budget()).contains(100))

    def test_lower_witness_and_near_observer(self):
        with precision(128):
            x=elevation(ball(0),ball(0),'1737400','0','2')
            self.assertTrue(x.contains(-90))
            d=interval(29,31);e=elevation(d,interval(0,500),'1737400','0','2')
            self.assertGreater(bounds(e)[1],80)

    def test_resource_failure(self):
        result=horizon([dem()],0,-90,0,3,limits=Limits(nodes=1))
        self.assertEqual(result.status,'unresolved_budget')
        self.assertEqual(result.upper,90)

    def test_precision_escalation_and_limits(self):
        old=ctx.prec;attempts=[]
        def op(bits):
            attempts.append(bits)
            if bits<128: raise Unresolved('need_precision')
            return bounds(ball('1/3'))
        lo,hi=escalate(op,Budget(),(64,128))
        self.assertTrue(lo<=F(1,3)<=hi)
        self.assertEqual(attempts,[64,128]);self.assertEqual(ctx.prec,old)
        for limits in (Limits(cpu_s=-1),Limits(ram_bytes=1)):
            self.assertEqual(horizon([dem()],0,-90,0,3,limits=limits).status,'unresolved_budget')
        with precision(128),self.assertRaises(Unresolved): acos(interval('0.9','1.1'))

    def test_ridge_oracle(self):
        z=[[0]*121 for _ in range(121)];z[30][60]=500
        grid=DEM(tuple(map(tuple,z)),-60,60,1,-1)
        result=horizon([grid],0,-90,0,40,limits=Limits(cpu_s=30,nodes=100000),topology=False)
        self.assertIsNotNone(result.lower_witness,result)
        with mp.workdps(100):
            # Exact projected vertex y=30 has t=2*atan(y/(2R)); d is
            # slightly below 30 m. Do not treat projected distance as arc length.
            t=2*mp.atan(mp.mpf(30)/(2*1737400))
            ref=mp.atan2(1737900*mp.cos(t)-1737402,1737900*mp.sin(t))*180/mp.pi
            L,U=result.lower_witness,result.upper
            self.assertTrue(mp.mpf(L.numerator)/L.denominator<=ref<=mp.mpf(U.numerator)/U.denominator)
        self.assertLessEqual(result.upper-result.lower_witness,F('0.02'))
        self.assertEqual(result.status,'bounded_finite_model')
        self.assertTrue(result.coverage_certified)

    def test_support_mosaic_closed_partition_and_gap(self):
        left=DEM(((10,10,10),)*3,-2,1,1,-1)
        right=DEM(((20,20,20),)*3,0,1,1,-1)
        with precision(128):
            box=interval(-1,1);lo,hi=bounds(box)
            trace=[];z=surface([left,right],box,ball(0),Budget(),trace)
            self.assertTrue(z.contains(10) and z.contains(20))
            self.assertEqual([(row[0],row[1]) for row in trace],[(lo,F(0)),(F(0),hi)])
            gap_left=DEM(((10,10,10),)*3,F('-2.1'),1,1,-1)
            gap_right=DEM(((20,20,20),)*3,F('0.1'),1,1,-1)
            with self.assertRaises(Unresolved):
                surface([gap_left,gap_right],interval(-1,1),ball(0),Budget())

    def test_near_coincident_roots_are_not_dropped(self):
        with precision(128),mp.workdps(100):
            c=F(1)-F(1,10**12)
            roots=isolate(-ball(c),ball(0),ball(1),'1.5','1.6',Budget(),tolerance='0.001')
            one=mp.asin(mp.mpf(c.numerator)/c.denominator)
            for ref in (one,mp.pi-one):
                self.assertTrue(any(mp.mpf(e.lo.numerator)/e.lo.denominator<=ref<=mp.mpf(e.hi.numerator)/e.hi.denominator
                                    for e in roots))
            self.assertTrue(any(e.kind=='unresolved_contact' for e in roots))

    def test_tangent_unique_maximum_can_be_bounded(self):
        R=1737400;grid=DEM(((0,0,0),(0,500,0),(0,0,0)),2*R-1,1,1,-1)
        coarse=DEM(((0,0,0),)*3,2*R-100000,100000,100000,-100000)
        # Start one degree before tangency. Observer ground is 0 in the coarse
        # DEM; the fine 500 m vertex is touched at positive distance R*pi/180.
        r=horizon([grid,coarse],89,0,90,60000,limits=Limits(nodes=50000,cpu_s=20))
        self.assertEqual(r.status,'bounded_finite_model',r)
        with mp.workdps(100):
            t=mp.pi/180
            ref=mp.atan2((R+500)*mp.cos(t)-(R+2),(R+500)*mp.sin(t))*180/mp.pi
            L,U=r.lower_witness,r.upper
            self.assertTrue(mp.mpf(L.numerator)/L.denominator<=ref<=mp.mpf(U.numerator)/U.denominator)
        self.assertTrue(any(e.kind=='unresolved_contact' for *_,e in r.events))
        self.assertLessEqual(r.upper-r.lower_witness,F('0.02'))

    def test_failure_categories(self):
        masked=DEM(((0,0,0),(0,None,0),(0,0,0)),-1,1,1,-1)
        r=horizon([masked,dem(9,100,4)],0,-90,0,'0.1',topology=False)
        self.assertEqual(r.status,'unresolved_coverage')
        self.assertFalse(r.coverage_certified)
        singular=horizon([dem()],0,90,0,'0.1',topology=False)
        self.assertEqual(singular.status,'unresolved_topology')

    def test_corner_peak_and_leaf_partition(self):
        z=[[0]*121 for _ in range(121)];z[30][60]=500
        grid=DEM(tuple(map(tuple,z)),-60,60,1,-1)
        r=horizon([grid],0,-90,0,40,limits=Limits(nodes=100000,cpu_s=20))
        self.assertEqual(r.status,'bounded_finite_model')
        self.assertTrue(r.corner_candidates)
        from horizon_v2.arb_engine import complete_partition
        self.assertTrue(complete_partition(r.leaves,F(40)))
        self.assertFalse(complete_partition(r.leaves[:-1],F(40)))
        self.assertLessEqual(r.upper-r.lower_witness,F('0.02'))


if __name__=='__main__': unittest.main()

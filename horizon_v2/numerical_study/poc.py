"""Standalone rigorous Arb elevation enclosure; no Horizon engine imports.

Inputs are exact decimal rationals, not pre-rounded float geometry. All returned
bounds remain exact dyadic numbers; display strings are never used as bounds.
"""
from fractions import Fraction
import json
import platform
import sys
import time
import unittest
from pathlib import Path

import flint
from flint import arb, fmpq, ctx
import gmpy2
import mpmath as mp


def rational(value):
    q=Fraction(str(value))
    return fmpq(q.numerator,q.denominator)


def interval(lo, hi):
    a, b = rational(lo), rational(hi)
    if a > b:
        raise ValueError('Reversed input interval')
    return arb((a+b)/2, arb((b-a)/2))


def enclosure(d0, d1, z0, z1, ground='0', agl='2', radius='1737400', bits=128):
    """Enclose every EL(d,z) in a box; reject ambiguous angular domain.

    The ball radius includes propagated input and rounding errors. Bounds on
    the range also bound its supremum from above, not necessarily tightly.
    """
    with ctx.workprec(bits):
        r = arb(rational(radius))
        ro = r + arb(rational(ground)) + arb(rational(agl))
        rt = r + interval(z0, z1)
        theta = interval(d0, d1)/r
        if not (r > 0 and ro > 0 and rt > 0 and theta > 0 and theta < arb.pi()):
            return None
        horizontal = rt*theta.sin()
        vertical = rt*theta.cos()-ro
        if not horizontal > 0:
            return None  # no branch/origin guess
        angle = arb.atan2(vertical, horizontal)*180/arb.pi()
        if not angle.is_finite():
            return None
        return angle.lower(), angle.upper()


def dyadic(x):
    m, e = x.man_exp()
    return int(m), int(e)


def oracle(d, z):
    # Independent Python mpmath arithmetic and Cartesian construction; no Arb.
    with mp.workdps(120):
        r = mp.mpf(1737400)
        t = mp.mpf(str(d))/r
        target_x = (r+mp.mpf(str(z)))*mp.sin(t)
        target_z = -(r+mp.mpf(str(z)))*mp.cos(t)
        up_component = -target_z-(r+2)
        return +mp.atan2(up_component, abs(target_x))*180/mp.pi


CASES = [('ridge', '29', '31', '0', '500'),
         ('flat', '1900', '2100', '0', '0'),
         ('near_observer', '0.000000000001', '0.000000000002', '0', '0'),
         ('far', '280000', '285000', '-1000', '2000'),
         ('near_antipode', '5458000', '5458100', '0', '500')]


class Tests(unittest.TestCase):
    def test_oracle_witnesses(self):
        for name, d0, d1, z0, z1 in CASES:
            with self.subTest(name=name), mp.workdps(120):
                bounds = enclosure(d0,d1,z0,z1)
                self.assertIsNotNone(bounds)
                a,b = (mp.mpf(dyadic(x)[0])*mp.power(2,dyadic(x)[1]) for x in bounds)
                for fd in (0, Fraction(1,2), 1):
                    for fz in (0, Fraction(1,2), 1):
                        d = Fraction(d0)+(Fraction(d1)-Fraction(d0))*fd
                        z = Fraction(z0)+(Fraction(z1)-Fraction(z0))*fz
                        ref = oracle(str(mp.mpf(d.numerator)/d.denominator),
                                     str(mp.mpf(z.numerator)/z.denominator))
                        self.assertTrue(a <= ref <= b, (name, ref, a, b))

    def test_unresolved_origin_and_invalid_domain(self):
        self.assertIsNone(enclosure('0','0','0','0'))
        self.assertIsNone(enclosure('0','1','0','0'))
        self.assertIsNone(enclosure('6000000','6000001','0','0'))

    def test_precision_restored(self):
        old=ctx.prec
        enclosure('29','31','0','500',bits=256)
        self.assertEqual(ctx.prec,old)

    def test_exact_bounds(self):
        a,b=enclosure('30','30','500','500')
        self.assertTrue(a.is_exact() and b.is_exact() and a <= b)


def run():
    result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(Tests))
    rows=[]
    for bits in (80,128,256):
        start=time.perf_counter();cpu=time.process_time()
        for _ in range(1000):
            bounds=enclosure('30','30','500','500',bits=bits)
        rows.append(dict(bits=bits,iterations=1000,wall_s=time.perf_counter()-start,
                         cpu_s=time.process_time()-cpu,
                         lower_dyadic=dyadic(bounds[0]),upper_dyadic=dyadic(bounds[1]),
                         display_lower=str(bounds[0]),display_upper=str(bounds[1])))
        ma,ea=dyadic(bounds[0]);mb,eb=dyadic(bounds[1])
        rows[-1]['width_deg_display']=float(Fraction(mb)*Fraction(2)**eb-Fraction(ma)*Fraction(2)**ea)
    data=dict(python=sys.version,platform=platform.platform(),flint=flint.__version__,
              gmpy2=gmpy2.version(),mpfr=gmpy2.mpfr_version(),mpmath=mp.__version__,
              tests=result.testsRun,failures=len(result.failures),errors=len(result.errors),
              oracle_witnesses=45,benchmarks=rows)
    Path(__file__).with_name('results.json').write_text(json.dumps(data,indent=2),encoding='utf-8')
    print(json.dumps(data,indent=2))
    raise SystemExit(not result.wasSuccessful())


if __name__=='__main__':
    run()

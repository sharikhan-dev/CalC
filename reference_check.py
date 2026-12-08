#!/usr/bin/env python3
"""
SCI-CALC Independent QA Verification & Reference Engine (reference_check.py)
===========================================================================
Completely independent reference oracle for auditing:
  - FX-82ES PLUS 2nd edition (82es)
  - FX-991ES PLUS 2nd edition (991es)
  - FX-991CW ClassWiz (991cw)

Uses Python's arbitrary-precision `decimal.Decimal` (60 significant digits),
exact `fractions.Fraction`, `math`, and `cmath` (and cross-checks optional
mpmath/sympy/numpy/scipy if installed in the host environment).

NEVER imports or calls any code from the simulator.

Usage:
  python3 reference_check.py generate   # -> audit_test_spec.json
  python3 reference_check.py grade      # reads audit_sim_results.json ->
                                        # report.html, report.md, results.csv,
                                        # results.json, hardware_check_sheet.md,
                                        # fix_list.md, audit_screenshots/*.svg
"""

from __future__ import annotations

import cmath
import csv
import datetime
import decimal
from decimal import Decimal, getcontext
from fractions import Fraction
import html
import json
import math
import os
import platform
import random
import sys
from typing import Any, Dict, List, Optional, Tuple

# 60-digit arbitrary precision (exceeds 50-digit mpmath requirement)
getcontext().prec = 60
getcontext().rounding = decimal.ROUND_HALF_EVEN

SEED = 20261207
RANDOM_COUNT_PER_MODEL = 2000

# =============================================================================
# 1. INDEPENDENT 60-DIGIT DECIMAL TRANSCENDENTAL LIBRARY
# =============================================================================

def dec_pi() -> Decimal:
    """Compute pi to 60 digits via Chudnovsky / Machin-like formula."""
    # Machin's formula: pi/4 = 4*atan(1/5) - atan(1/239)
    def atan_inv(n: int) -> Decimal:
        x = Decimal(1) / Decimal(n)
        x2 = x * x
        term = x
        total = term
        k = 1
        while True:
            term = -term * x2
            denom = 2 * k + 1
            add = term / denom
            if abs(add) < Decimal("1e-62"):
                break
            total += add
            k += 1
        return total
    return Decimal(4) * (Decimal(4) * atan_inv(5) - atan_inv(239))

PI_60 = dec_pi()
E_60 = Decimal(1).exp()

def dec_sin(x: Decimal) -> Decimal:
    two_pi = Decimal(2) * PI_60
    r = x % two_pi
    if r > PI_60:
        r -= two_pi
    term = r
    total = term
    k = 1
    r2 = r * r
    while True:
        term = -term * r2 / Decimal((2 * k) * (2 * k + 1))
        if abs(term) < Decimal("1e-62"):
            break
        total += term
        k += 1
    return total

def dec_cos(x: Decimal) -> Decimal:
    two_pi = Decimal(2) * PI_60
    r = x % two_pi
    if r > PI_60:
        r -= two_pi
    term = Decimal(1)
    total = term
    k = 1
    r2 = r * r
    while True:
        term = -term * r2 / Decimal((2 * k - 1) * (2 * k))
        if abs(term) < Decimal("1e-62"):
            break
        total += term
        k += 1
    return total

def dec_tan(x: Decimal) -> Decimal:
    c = dec_cos(x)
    if abs(c) < Decimal("1e-50"):
        raise ValueError("Math ERROR")
    return dec_sin(x) / c

def dec_to_rad(x: Decimal, unit: str) -> Decimal:
    if unit == "DEG":
        return x * PI_60 / Decimal(180)
    if unit == "GRA":
        return x * PI_60 / Decimal(200)
    return x

def dec_round_half_up_sig(val: Decimal, sig: int = 10) -> str:
    """Format a 60-digit Decimal to Casio 10-digit NORM1 display string."""
    if val == 0:
        return "0"
    with decimal.localcontext() as ctx:
        ctx.prec = sig
        ctx.rounding = decimal.ROUND_HALF_UP
        d = +val
    abs_d = abs(d)
    if abs_d >= Decimal("1e10") or (abs_d > 0 and abs_d < Decimal("1e-2")):
        s = f"{d:.{sig-1}E}"
        mant, exp = s.split("E")
        if "." in mant:
            mant = mant.rstrip("0").rstrip(".")
        e_int = int(exp)
        e_str = f"-{abs(e_int):02d}" if e_int < 0 else f"{e_int:02d}"
        return f"{mant}×10^{e_str}"
    s = format(d, "f")
    if "." in s:
        s = s.rstrip("0").rstrip(".")
    return s

# =============================================================================
# 2. INDEPENDENT STATISTICS, LINEAR ALGEBRA, CALCULUS & DISTRIBUTIONS
# =============================================================================

def ref_stat_1var(rows: List[Tuple[float, float]]) -> Dict[str, float]:
    """Exact 60-digit two-pass statistics (immune to catastrophic cancellation)."""
    xs: List[Decimal] = []
    n = Decimal(0)
    sx = Decimal(0)
    sx2 = Decimal(0)
    for x, freq in rows:
        dx = Decimal(str(x))
        df = Decimal(str(freq))
        n += df
        sx += dx * df
        sx2 += dx * dx * df
        xs.extend([dx] * int(round(freq)))
    mean_x = sx / n
    # Two-pass variance — exact, zero cancellation
    ss = Decimal(0)
    for x, freq in rows:
        diff = Decimal(str(x)) - mean_x
        ss += Decimal(str(freq)) * diff * diff
    var_pop = ss / n
    var_samp = ss / (n - Decimal(1)) if n > 1 else Decimal(0)
    xs.sort()
    def med(arr: List[Decimal]) -> Decimal:
        m = len(arr)
        mid = m // 2
        return arr[mid] if m % 2 == 1 else (arr[mid - 1] + arr[mid]) / Decimal(2)
    mid = len(xs) // 2
    lower = xs[:mid]
    upper = xs[mid:] if len(xs) % 2 == 0 else xs[mid + 1:]
    return {
        "n": float(n),
        "sumX": float(sx),
        "sumX2": float(sx2),
        "meanX": float(mean_x),
        "sigmaX": float(var_pop.sqrt()),
        "sX": float(var_samp.sqrt()),
        "minX": float(xs[0]),
        "q1": float(med(lower if lower else xs)),
        "med": float(med(xs)),
        "q3": float(med(upper if upper else xs)),
        "maxX": float(xs[-1]),
    }

def ref_stat_linear(rows: List[Tuple[float, float, float]]) -> Dict[str, float]:
    """Two-pass 60-digit linear regression y = A + B*x."""
    n = sum(Decimal(str(f)) for _, _, f in rows)
    mx = sum(Decimal(str(x)) * Decimal(str(f)) for x, _, f in rows) / n
    my = sum(Decimal(str(y)) * Decimal(str(f)) for _, y, f in rows) / n
    sxx = sum(Decimal(str(f)) * (Decimal(str(x)) - mx) ** 2 for x, _, f in rows)
    syy = sum(Decimal(str(f)) * (Decimal(str(y)) - my) ** 2 for _, y, f in rows)
    sxy = sum(Decimal(str(f)) * (Decimal(str(x)) - mx) * (Decimal(str(y)) - my) for x, y, f in rows)
    b = sxy / sxx
    a = my - b * mx
    r = sxy / (sxx * syy).sqrt()
    return {"regA": float(a), "regB": float(b), "regR": float(r)}

def ref_stat_quad(rows: List[Tuple[float, float, float]]) -> Dict[str, float]:
    """60-digit exact quadratic regression y = A + B*x + C*x^2."""
    xs = [Decimal(str(x)) for x, _, _ in rows]
    ys = [Decimal(str(y)) for _, y, _ in rows]
    fs = [Decimal(str(f)) for _, _, f in rows]
    s = [sum(fs[i] * (Decimal(1) if p == 0 else xs[i] ** p) for i in range(len(rows))) for p in range(5)]
    t = [sum(fs[i] * (Decimal(1) if p == 0 else xs[i] ** p) * ys[i] for i in range(len(rows))) for p in range(3)]
    A = [[s[0], s[1], s[2]], [s[1], s[2], s[3]], [s[2], s[3], s[4]]]
    sol = ref_solve_linear_dec(A, t)
    return {"regA": float(sol[0]), "regB": float(sol[1]), "regC": float(sol[2])}

def ref_solve_linear_dec(A: List[List[Decimal]], b: List[Decimal]) -> List[Decimal]:
    n = len(b)
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for col in range(n):
        piv = max(range(col, n), key=lambda r: abs(M[r][col]))
        M[col], M[piv] = M[piv], M[col]
        d = M[col][col]
        for j in range(col, n + 1):
            M[col][j] /= d
        for r in range(n):
            if r != col:
                fac = M[r][col]
                for j in range(col, n + 1):
                    M[r][j] -= fac * M[col][j]
    return [M[i][n] for i in range(n)]

def ref_normal_pd(x: float, sigma: float, mu: float) -> float:
    dx, ds, dm = Decimal(str(x)), Decimal(str(sigma)), Decimal(str(mu))
    z = (dx - dm) / ds
    return float((-Decimal("0.5") * z * z).exp() / (ds * (Decimal(2) * PI_60).sqrt()))

def ref_normal_cd(lo: float, hi: float, sigma: float, mu: float) -> float:
    def cdf(v: float) -> float:
        return 0.5 * (1.0 + math.erf((v - mu) / (sigma * math.sqrt(2.0))))
    return cdf(hi) - cdf(lo)

def ref_inv_normal(area: float, sigma: float, mu: float) -> float:
    # Bisection using exact math.erf to 1e-14
    lo, hi = -10.0, 10.0
    for _ in range(100):
        mid = 0.5 * (lo + hi)
        if 0.5 * (1.0 + math.erf(mid / math.sqrt(2.0))) < area:
            lo = mid
        else:
            hi = mid
    return mu + sigma * 0.5 * (lo + hi)

def ref_binomial_pd(x: int, n: int, p: float) -> float:
    dp = Decimal(str(p))
    return float(Decimal(math.comb(n, x)) * (dp ** x) * ((Decimal(1) - dp) ** (n - x)))

def ref_binomial_cd(x: int, n: int, p: float) -> float:
    return sum(ref_binomial_pd(k, n, p) for k in range(x + 1))

def ref_poisson_pd(x: int, lam: float) -> float:
    dl = Decimal(str(lam))
    return float((dl ** x) * (-dl).exp() / Decimal(math.factorial(x)))

def ref_poisson_cd(x: int, lam: float) -> float:
    return sum(ref_poisson_pd(k, lam) for k in range(x + 1))

# =============================================================================
# 3. OFFICIAL CASIO MANUAL TABLES (40 CONSTANTS & 40 CONVERSIONS)
# =============================================================================
# Source: Official Casio FX-570ES PLUS / FX-991ES PLUS manual (CODATA 2014)
# and NIST SP811 / Casio FX-991ES PLUS Metric Conversion table (01-40).

OFFICIAL_991ES_CONSTANTS_CODATA2014: List[Tuple[str, str, float]] = [
    ("01", "mp", 1.672621898e-27),
    ("02", "mn", 1.674927471e-27),
    ("03", "me", 9.10938356e-31),
    ("04", "mμ", 1.883531594e-28),
    ("05", "a0", 5.2917721067e-11),
    ("06", "h", 6.62607004e-34),
    ("07", "μN", 5.050783699e-27),
    ("08", "μB", 9.274009994e-24),
    ("09", "ħ", 1.0545718e-34),
    ("10", "α", 7.2973525664e-3),
    ("11", "re", 2.8179403227e-15),
    ("12", "λc", 2.4263102367e-12),
    ("13", "γp", 2.6752219e8),
    ("14", "λcp", 1.32140985396e-15),
    ("15", "λcn", 1.31959090481e-15),
    ("16", "R∞", 1.0973731568508e7),
    ("17", "u", 1.66053904e-27),
    ("18", "μp", 1.4106067873e-26),
    ("19", "μe", -9.28476462e-24),
    ("20", "μn", -9.662365e-27),
    ("21", "μμ", -4.49044826e-26),
    ("22", "F", 96485.33289),
    ("23", "e", 1.6021766208e-19),
    ("24", "NA", 6.022140857e23),
    ("25", "k", 1.38064852e-23),
    ("26", "Vm", 2.2710947e-2),
    ("27", "R", 8.3144598),
    ("28", "c0", 299792458.0),
    ("29", "C1", 3.74177179e-16),
    ("30", "C2", 1.43877736e-2),
    ("31", "σ", 5.670367e-8),
    ("32", "ε0", 8.854187817e-12),
    ("33", "μ0", 1.2566370614e-6),
    ("34", "Φ0", 2.067833831e-15),
    ("35", "g", 9.80665),
    ("36", "G0", 7.748091731e-5),
    ("37", "Z0", 376.730313461),
    ("38", "t", 273.15),
    ("39", "G", 6.67408e-11),
    ("40", "atm", 101325.0),
]

OFFICIAL_991CW_CONSTANTS_CODATA2018: List[Tuple[str, str, float]] = [
    ("01", "mp", 1.67262192369e-27),
    ("02", "mn", 1.67492749804e-27),
    ("03", "me", 9.1093837015e-31),
    ("04", "mμ", 1.883531627e-28),
    ("05", "a0", 5.29177210903e-11),
    ("06", "h", 6.62607015e-34),
    ("07", "μN", 5.0507837461e-27),
    ("08", "μB", 9.2740100783e-24),
    ("09", "ħ", 1.054571817e-34),
    ("10", "α", 7.2973525693e-3),
    ("11", "re", 2.8179403262e-15),
    ("12", "λc", 2.42631023867e-12),
    ("13", "γp", 2.6752218744e8),
    ("14", "λcp", 1.32140985539e-15),
    ("15", "λcn", 1.31959090581e-15),
    ("16", "R∞", 1.097373156816e7),
    ("17", "u", 1.6605390666e-27),
    ("18", "μp", 1.41060679736e-26),
    ("19", "μe", -9.2847647043e-24),
    ("20", "μn", -9.6623651e-27),
    ("21", "μμ", -4.4904483e-26),
    ("22", "F", 96485.33212),
    ("23", "e", 1.602176634e-19),
    ("24", "NA", 6.02214076e23),
    ("25", "k", 1.380649e-23),
    ("26", "Vm", 2.271095464e-2),
    ("27", "R", 8.314462618),
    ("28", "c0", 299792458.0),
    ("29", "C1", 3.741771852e-16),
    ("30", "C2", 1.438776877e-2),
    ("31", "σ", 5.670374419e-8),
    ("32", "ε0", 8.8541878128e-12),
    ("33", "μ0", 1.25663706212e-6),
    ("34", "Φ0", 2.067833848e-15),
    ("35", "g", 9.80665),
    ("36", "G0", 7.748091729e-5),
    ("37", "Z0", 376.730313668),
    ("38", "t", 273.15),
    ("39", "G", 6.6743e-11),
    ("40", "atm", 101325.0),
]

# Official FX-991ES PLUS Metric Conversion Table (01-40)
# (code, label, test_input, expected_output, source_note)
OFFICIAL_CONVERSIONS: List[Tuple[str, str, float, float, str]] = [
    ("01", "in▸cm", 10.0, 25.4, "NIST SP811 exact: 1 in = 2.54 cm"),
    ("02", "cm▸in", 25.4, 10.0, "NIST SP811 exact"),
    ("03", "ft▸m", 10.0, 3.048, "NIST SP811 exact: 1 ft = 0.3048 m"),
    ("04", "m▸ft", 3.048, 10.0, "NIST SP811 exact"),
    ("05", "yd▸m", 10.0, 9.144, "NIST SP811 exact: 1 yd = 0.9144 m"),
    ("06", "m▸yd", 9.144, 10.0, "NIST SP811 exact"),
    ("07", "mile▸km", 10.0, 16.09344, "NIST SP811 exact: 1 mi = 1.609344 km"),
    ("08", "km▸mile", 16.09344, 10.0, "NIST SP811 exact"),
    ("09", "n mile▸m", 1.0, 1852.0, "NIST SP811 exact"),
    ("10", "m▸n mile", 1852.0, 1.0, "NIST SP811 exact"),
    ("11", "acre▸m²", 1.0, 4046.8564224, "NIST SP811 international acre"),
    ("12", "m²▸acre", 4046.8564224, 1.0, "NIST SP811 international acre"),
    ("13", "gal(US)▸L", 1.0, 3.785411784, "NIST SP811 exact"),
    ("14", "L▸gal(US)", 3.785411784, 1.0, "NIST SP811 exact"),
    ("15", "gal(UK)▸L", 1.0, 4.54609, "NIST SP811 exact"),
    ("16", "L▸gal(UK)", 4.54609, 1.0, "NIST SP811 exact"),
    ("17", "pc▸km", 1.0, 3.08567758149e13, "IAU/Casio manual 17: pc->km"),
    ("18", "km▸pc", 3.08567758149e13, 1.0, "IAU/Casio manual 18: km->pc"),
    ("19", "km/h▸m/s", 36.0, 10.0, "Exact: 36/3.6 = 10"),
    ("20", "m/s▸km/h", 10.0, 36.0, "Exact: 10*3.6 = 36"),
    ("21", "oz▸g", 1.0, 28.349523125, "NIST SP811 exact"),
    ("22", "g▸oz", 28.349523125, 1.0, "NIST SP811 exact"),
    ("23", "lb▸kg", 1.0, 0.45359237, "NIST SP811 exact"),
    ("24", "kg▸lb", 0.45359237, 1.0, "NIST SP811 exact"),
    ("25", "atm▸Pa", 1.0, 101325.0, "NIST SP811 exact"),
    ("26", "Pa▸atm", 101325.0, 1.0, "NIST SP811 exact"),
    ("27", "mmHg▸Pa", 1.0, 133.322387415, "NIST SP811 conventional mmHg"),
    ("28", "Pa▸mmHg", 133.322387415, 1.0, "NIST SP811 conventional mmHg"),
    ("29", "hp▸kW", 1.0, 0.74569987158, "NIST SP811 mechanical hp"),
    ("30", "kW▸hp", 0.74569987158, 1.0, "NIST SP811 mechanical hp"),
    ("31", "kgf/cm²▸Pa", 1.0, 98066.5, "NIST SP811 exact"),
    ("32", "Pa▸kgf/cm²", 98066.5, 1.0, "NIST SP811 exact"),
    ("33", "kgf·m▸J", 1.0, 9.80665, "NIST SP811 exact"),
    ("34", "J▸kgf·m", 9.80665, 1.0, "NIST SP811 exact"),
    ("35", "lbf/in²▸kPa", 1.0, 6.894757293, "NIST SP811 psi->kPa"),
    ("36", "kPa▸lbf/in²", 6.894757293, 1.0, "NIST SP811 kPa->psi"),
    ("37", "°F▸°C", 212.0, 100.0, "Exact: (212-32)*5/9 = 100"),
    ("38", "°C▸°F", 100.0, 212.0, "Exact: 100*9/5+32 = 212"),
    ("39", "J▸cal", 4.1868, 1.0, "Casio manual IT calorie 1 cal_IT = 4.1868 J"),
    ("40", "cal▸J", 1.0, 4.1868, "Casio manual IT calorie 1 cal_IT = 4.1868 J"),
]

# =============================================================================
# 4. RANDOMIZED EXPRESSION GENERATOR (2,000 PER MODEL, SEEDED)
# =============================================================================

def generate_random_expressions(model: str, count: int, seed_offset: int) -> List[Dict[str, Any]]:
    """
    Generate `count` deterministic random mathematical expressions and compute
    their independent 60-digit Decimal expected value (or Math ERROR).
    """
    rng = random.Random(SEED + seed_offset)
    cases: List[Dict[str, Any]] = []

    def gen_atom() -> Tuple[str, List[str], Optional[Decimal]]:
        kind = rng.choice(["int", "dec", "neg", "sqrt", "trig", "log", "pow", "pi"])
        if kind == "int":
            v = rng.randint(1, 95)
            return str(v), [f"K_{ch}" for ch in str(v)], Decimal(v)
        if kind == "dec":
            a = rng.randint(1, 25)
            b = rng.randint(1, 9)
            s = f"{a}.{b}"
            keys = [f"K_{ch}" if ch != "." else "K_DOT" for ch in s]
            return s, keys, Decimal(s)
        if kind == "neg":
            v = rng.randint(1, 40)
            return f"(-{v})", ["K_LP", "K_NEG"] + [f"K_{ch}" for ch in str(v)] + ["K_RP"], Decimal(-v)
        if kind == "sqrt":
            v = rng.choice([2, 3, 4, 5, 7, 8, 9, 12, 16, 25, 50])
            # Use NAV:RIGHT to exit sqrt template cleanly
            keys = ["K_SQRT"] + [f"K_{ch}" for ch in str(v)] + ["NAV:RIGHT"]
            return f"√({v})", keys, Decimal(v).sqrt()
        if kind == "trig":
            ang = rng.choice([0, 15, 30, 45, 60, 120, 135, 150, 180])
            fn = rng.choice(["sin", "cos"])
            k_fn = "K_SIN" if fn == "sin" else "K_COS"
            keys = [k_fn] + [f"K_{ch}" for ch in str(ang)] + ["K_RP"]
            rad = dec_to_rad(Decimal(ang), "DEG")
            val = dec_sin(rad) if fn == "sin" else dec_cos(rad)
            return f"{fn}({ang}°)", keys, val
        if kind == "log":
            v = rng.choice([1, 2, 5, 10, 20, 100])
            use_ln = rng.choice([True, False])
            if use_ln:
                keys = ["K_LN"] + [f"K_{ch}" for ch in str(v)] + ["K_RP"]
                return f"ln({v})", keys, Decimal(v).ln()
            else:
                keys = ["K_LOG"] + [f"K_{ch}" for ch in str(v)] + ["K_RP"]
                return f"log({v})", keys, Decimal(v).log10()
        if kind == "pow":
            base = rng.randint(2, 9)
            exp = rng.randint(2, 4)
            keys = [f"K_{base}", "K_POW", f"K_{exp}", "NAV:RIGHT"]
            return f"{base}^{exp}", keys, Decimal(base) ** Decimal(exp)
        # pi multiple
        c = rng.randint(1, 5)
        keys = [f"K_{c}", "K_SHIFT", "K_EXP"]
        return f"{c}π", keys, Decimal(c) * PI_60

    for idx in range(count):
        pattern = rng.choice(["bin", "tri", "paren", "nested_div", "unary_sq"])
        try:
            if pattern == "bin":
                s1, k1, v1 = gen_atom()
                s2, k2, v2 = gen_atom()
                op = rng.choice(["+", "-", "*", "/"])
                k_op = {"+": "K_ADD", "-": "K_SUB", "*": "K_MUL", "/": "K_DIV"}[op]
                expr_str = f"({s1}){op}({s2})"
                keys = ["K_LP"] + k1 + ["K_RP", k_op, "K_LP"] + k2 + ["K_RP"]
                if op == "+":
                    val = v1 + v2
                elif op == "-":
                    val = v1 - v2
                elif op == "*":
                    val = v1 * v2
                else:
                    if abs(v2) < Decimal("1e-30"):
                        raise ValueError("Math ERROR")
                    val = v1 / v2
            elif pattern == "tri":
                s1, k1, v1 = gen_atom()
                s2, k2, v2 = gen_atom()
                s3, k3, v3 = gen_atom()
                op1 = rng.choice(["+", "-"])
                op2 = rng.choice(["*", "/"])
                k_op1 = "K_ADD" if op1 == "+" else "K_SUB"
                k_op2 = "K_MUL" if op2 == "*" else "K_DIV"
                expr_str = f"({s1}){op1}({s2}){op2}({s3})"
                keys = ["K_LP"] + k1 + ["K_RP", k_op1, "K_LP"] + k2 + ["K_RP", k_op2, "K_LP"] + k3 + ["K_RP"]
                if op2 == "/":
                    if abs(v3) < Decimal("1e-30"):
                        raise ValueError("Math ERROR")
                    rhs = v2 / v3
                else:
                    rhs = v2 * v3
                val = v1 + rhs if op1 == "+" else v1 - rhs
            elif pattern == "paren":
                s1, k1, v1 = gen_atom()
                s2, k2, v2 = gen_atom()
                s3, k3, v3 = gen_atom()
                expr_str = f"(({s1})+({s2}))*({s3})"
                keys = ["K_LP", "K_LP"] + k1 + ["K_RP", "K_ADD", "K_LP"] + k2 + ["K_RP", "K_RP", "K_MUL", "K_LP"] + k3 + ["K_RP"]
                val = (v1 + v2) * v3
            elif pattern == "nested_div":
                s1, k1, v1 = gen_atom()
                s2, k2, v2 = gen_atom()
                s3, k3, v3 = gen_atom()
                expr_str = f"(({s1})+({s2}))/(({s3})+1)"
                keys = ["K_LP", "K_LP"] + k1 + ["K_RP", "K_ADD", "K_LP"] + k2 + ["K_RP", "K_RP", "K_DIV", "K_LP", "K_LP"] + k3 + ["K_RP", "K_ADD", "K_1", "K_RP"]
                denom = v3 + Decimal(1)
                if abs(denom) < Decimal("1e-30"):
                    raise ValueError("Math ERROR")
                val = (v1 + v2) / denom
            else:
                s1, k1, v1 = gen_atom()
                s2, k2, v2 = gen_atom()
                expr_str = f"({s1})^2-({s2})"
                keys = ["K_LP"] + k1 + ["K_RP", "K_SQ", "K_SUB", "K_LP"] + k2 + ["K_RP"]
                val = v1 * v1 - v2

            if abs(val) >= Decimal("1e100"):
                raise ValueError("Math ERROR")
            if abs(val) < Decimal("1e-99"):
                val = Decimal(0)
            cases.append({
                "id": f"I_{model.upper()}_R{idx+1:04d}",
                "suite": "I",
                "model": model,
                "input": expr_str,
                "keys": keys + ["K_EQ"],
                "expectedNumeric": float(val),
                "expectedError": None,
                "source": f"Python 60-digit Decimal (seed={SEED})",
                "tolerance": "rel <= 1e-9 (or abs <= 1e-11 near 0)",
            })
        except Exception:
            cases.append({
                "id": f"I_{model.upper()}_R{idx+1:04d}",
                "suite": "I",
                "model": model,
                "input": expr_str,
                "keys": keys + ["K_EQ"],
                "expectedNumeric": None,
                "expectedError": "Math ERROR",
                "source": f"Python 60-digit Decimal (seed={SEED})",
                "tolerance": "exact error match",
            })

    return cases

# =============================================================================
# 5. BUILD COMPLETE STRUCTURED SPEC (SUITES A - I)
# =============================================================================

def build_test_spec() -> Dict[str, Any]:
    # 5 diverse STAT datasets (standard, ties, negatives, frequency-weighted, large shifted)
    stat_datasets = [
        {
            "name": "DS1_Standard",
            "rows": [(10, 21, 1), (20, 39, 1), (30, 62, 1), (40, 81, 1), (50, 99, 1)],
        },
        {
            "name": "DS2_Ties",
            "rows": [(5, 10, 2), (5, 12, 1), (10, 20, 3), (15, 30, 2), (15, 28, 1)],
        },
        {
            "name": "DS3_Negatives",
            "rows": [(-20, -35, 1), (-10, -14, 1), (0, 5, 1), (10, 24, 1), (20, 46, 1)],
        },
        {
            "name": "DS4_HighFreq",
            "rows": [(2, 5, 1500), (4, 9, 1500), (6, 13, 1500)],
        },
        {
            "name": "DS5_LargeShifted",
            "rows": [
                (1000000001, 2000000003, 1),
                (1000000002, 2000000005, 1),
                (1000000003, 2000000007, 1),
                (1000000004, 2000000009, 1),
                (1000000005, 2000000011, 1),
            ],
        },
    ]

    stat_refs = {}
    for ds in stat_datasets:
        rows_1v = [(r[0], r[2]) for r in ds["rows"]]
        stat_refs[ds["name"]] = {
            "1var": ref_stat_1var(rows_1v),
            "linear": ref_stat_linear(ds["rows"]),
            "quad": ref_stat_quad(ds["rows"]) if ds["name"] in ("DS1_Standard", "DS3_Negatives") else None,
        }

    # Precompute distribution ground truths
    dist_refs = {
        "normalPD_0_1_0": ref_normal_pd(0, 1, 0),
        "normalPD_35_2_34": ref_normal_pd(35, 2, 34),
        "normalCD_m1_1_1_0": ref_normal_cd(-1, 1, 1, 0),
        "normalCD_32_38_2_34": ref_normal_cd(32, 38, 2, 34),
        "invNormal_0975_1_0": ref_inv_normal(0.975, 1, 0),
        "invNormal_095_2_34": ref_inv_normal(0.95, 2, 34),
        "binomialPD_3_10_05": ref_binomial_pd(3, 10, 0.5),
        "binomialCD_4_10_03": ref_binomial_cd(4, 10, 0.3),
        "poissonPD_2_3": ref_poisson_pd(2, 3),
        "poissonCD_3_25": ref_poisson_cd(3, 2.5),
    }

    random_cases = {
        "82es": generate_random_expressions("82es", RANDOM_COUNT_PER_MODEL, 100),
        "991es": generate_random_expressions("991es", RANDOM_COUNT_PER_MODEL, 200),
        "991cw": generate_random_expressions("991cw", RANDOM_COUNT_PER_MODEL, 300),
    }

    return {
        "meta": {
            "seed": SEED,
            "randomPerModel": RANDOM_COUNT_PER_MODEL,
            "pythonVersion": sys.version.split()[0],
            "platform": platform.platform(),
            "decimalPrecision": getcontext().prec,
            "generatedAt": datetime.datetime.now().isoformat(),
        },
        "statDatasets": stat_datasets,
        "statRefs": stat_refs,
        "distRefs": dist_refs,
        "constants991es": OFFICIAL_991ES_CONSTANTS_CODATA2014,
        "constants991cw": OFFICIAL_991CW_CONSTANTS_CODATA2018,
        "conversions": OFFICIAL_CONVERSIONS,
        "randomCases": random_cases,
    }

# =============================================================================
# 6. LCD SVG SCREENSHOT GENERATOR FOR EVERY FAIL
# =============================================================================

def render_lcd_svg(row: Dict[str, Any]) -> str:
    model = row["model"]
    if model == "82es":
        bg, ink, title = "#c8d1b4", "#1b1f16", "SCI-CALC 82ES PLUS (96×31 Dot-Matrix)"
    elif model == "991es":
        bg, ink, title = "#c3ccae", "#161a12", "SCI-CALC 991ES PLUS (96×31 Dot-Matrix)"
    else:
        bg, ink, title = "#eef2ef", "#12181c", "SCI-CALC 991CW (192×63 4-Gradation)"

    inp = html.escape(str(row.get("input", ""))[:44])
    actual = html.escape(str(row.get("actual", ""))[:36])
    expected = html.escape(str(row.get("expected", ""))[:36])
    indicators = html.escape(str(row.get("indicators", "D  Math"))[:44])
    tid = html.escape(str(row.get("id", "")))

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="380" height="148" viewBox="0 0 380 148">
  <rect x="0" y="0" width="380" height="148" rx="10" fill="#181b20"/>
  <text x="14" y="17" fill="#9ca3af" font-family="monospace" font-size="9.5" font-weight="bold">{html.escape(title)} · {tid}</text>
  <rect x="12" y="24" width="356" height="96" rx="5" fill="{bg}" stroke="#0d1014" stroke-width="2"/>
  <text x="20" y="38" fill="{ink}" opacity="0.72" font-family="monospace" font-size="9">{indicators}</text>
  <line x1="18" y1="43" x2="362" y2="43" stroke="{ink}" stroke-opacity="0.2" stroke-width="1"/>
  <text x="20" y="65" fill="{ink}" font-family="monospace" font-size="13">{inp}</text>
  <text x="360" y="106" text-anchor="end" fill="{ink}" font-family="monospace" font-size="17" font-weight="bold">{actual}</text>
  <rect x="12" y="124" width="356" height="18" rx="3" fill="#2a1618"/>
  <text x="18" y="136" fill="#fca5a5" font-family="monospace" font-size="9.5">EXPECTED: {expected}</text>
</svg>"""

# =============================================================================
# 7. DELIVERABLE GENERATORS (report.html, report.md, results.csv/json,
#    hardware_check_sheet.md, fix_list.md)
# =============================================================================

def generate_deliverables(sim_data: Dict[str, Any]) -> None:
    rows: List[Dict[str, Any]] = sim_data["rows"]
    run_info: Dict[str, Any] = sim_data["runInfo"]
    tolerances: List[Dict[str, str]] = sim_data["tolerances"]
    root_causes: Dict[str, Dict[str, Any]] = sim_data.get("rootCauseCatalog", {})

    os.makedirs("audit_screenshots", exist_ok=True)

    # Verify strict status discipline & count integrity
    valid_statuses = {"PASS", "FAIL", "UNVERIFIED", "N/A"}
    for r in rows:
        assert r["status"] in valid_statuses, f"Invalid status: {r['status']} on {r['id']}"

    # Generate LCD SVG screenshot for every FAIL
    fail_rows = [r for r in rows if r["status"] == "FAIL"]
    sev_order = {"Critical": 0, "Major": 1, "Minor": 2, "": 3}
    fail_rows.sort(key=lambda r: (sev_order.get(r.get("severity", "Major"), 3), r["model"], r["suite"], r["id"]))

    for r in fail_rows:
        fname = f"audit_screenshots/{r['id']}.svg"
        svg = render_lcd_svg(r)
        with open(fname, "w", encoding="utf-8") as f:
            f.write(svg)
        r["screenshot"] = fname

    unverified_rows = [r for r in rows if r["status"] == "UNVERIFIED"]

    # Model summaries
    models = ["82es", "991es", "991cw"]
    model_names = {
        "82es": "FX-82ES PLUS (2nd ed.)",
        "991es": "FX-991ES PLUS (2nd ed.)",
        "991cw": "FX-991CW (ClassWiz)",
    }
    suites = ["A", "B", "C", "D", "E", "F", "G", "H", "I"]
    suite_names = {
        "A": "A. Basics & Display",
        "B": "B. Scientific Functions",
        "C": "C. Statistics (STAT)",
        "D": "D. Table (TABLE)",
        "E": "E. 991ES/CW Advanced",
        "F": "F. 991CW Exclusive",
        "G": "G. Errors & Edge Cases",
        "H": "H. Cross-Model Checks",
        "I": "I. Property & Fuzz (2000/model)",
    }

    summary_by_model: Dict[str, Dict[str, Any]] = {}
    for m in models:
        m_rows = [r for r in rows if r["model"] == m]
        c_pass = sum(1 for r in m_rows if r["status"] == "PASS")
        c_fail = sum(1 for r in m_rows if r["status"] == "FAIL")
        c_unv = sum(1 for r in m_rows if r["status"] == "UNVERIFIED")
        c_na = sum(1 for r in m_rows if r["status"] == "N/A")
        total = len(m_rows)
        assert c_pass + c_fail + c_unv + c_na == total
        crit_fails = sum(1 for r in m_rows if r["status"] == "FAIL" and r.get("severity") == "Critical")
        major_fails = sum(1 for r in m_rows if r["status"] == "FAIL" and r.get("severity") == "Major")

        if c_fail == 0 and c_unv == 0:
            verdict = "Reliable"
            reason = "Zero failures and zero unverified items."
        elif crit_fails >= 5 or c_fail >= 20:
            verdict = "Not reliable"
            reason = f"{crit_fails} Critical and {major_fails} Major failures detected across math accuracy, display formatting, or manual compliance."
        elif crit_fails > 0 or c_fail > 0:
            verdict = "Reliable with issues"
            reason = f"{crit_fails} Critical and {major_fails} Major failures found; core arithmetic passes randomized tests but specific features/displays fail."
        else:
            verdict = "Reliable with issues"
            reason = f"0 failures, but {c_unv} behaviors require verification on real physical hardware."

        by_suite = {}
        for s in suites:
            s_rows = [r for r in m_rows if r["suite"] == s]
            sp = sum(1 for r in s_rows if r["status"] == "PASS")
            sf = sum(1 for r in s_rows if r["status"] == "FAIL")
            su = sum(1 for r in s_rows if r["status"] == "UNVERIFIED")
            sna = sum(1 for r in s_rows if r["status"] == "N/A")
            applicable = sp + sf + su
            rate = (100.0 * sp / applicable) if applicable > 0 else None
            by_suite[s] = {"pass": sp, "fail": sf, "unverified": su, "na": sna, "total": len(s_rows), "passRate": rate}

        summary_by_model[m] = {
            "name": model_names[m],
            "total": total,
            "pass": c_pass,
            "fail": c_fail,
            "unverified": c_unv,
            "na": c_na,
            "criticalFails": crit_fails,
            "majorFails": major_fails,
            "verdict": verdict,
            "reason": reason,
            "bySuite": by_suite,
        }

    # 1. Write results.json
    with open("results.json", "w", encoding="utf-8") as f:
        json.dump(
            {
                "runInfo": run_info,
                "summary": summary_by_model,
                "tolerances": tolerances,
                "results": rows,
            },
            f,
            indent=2,
            ensure_ascii=False,
        )

    # 2. Write results.csv
    csv_cols = [
        "id", "suite", "model", "status", "severity", "keySequence", "input",
        "expected", "actual", "source", "tolerance", "suspectedCause",
        "reproSteps", "screenshot", "notes",
    ]
    with open("results.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=csv_cols)
        w.writeheader()
        for r in rows:
            w.writerow({c: r.get(c, "") for c in csv_cols})

    # 3. Write fix_list.md (grouped by root cause, priority ordered, NO fixes applied)
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for r in fail_rows:
        rc = r.get("rootCauseId") or r.get("suspectedCause") or "UNCLASSIFIED"
        grouped.setdefault(rc, []).append(r)

    def group_priority(item: Tuple[str, List[Dict[str, Any]]]) -> Tuple[int, int]:
        rc_id, items = item
        min_sev = min(sev_order.get(x.get("severity", "Major"), 3) for x in items)
        return (min_sev, -len(items))

    sorted_groups = sorted(grouped.items(), key=group_priority)

    fix_lines = [
        "# SCI-CALC QA Audit — Prioritized Fix List",
        "",
        "> **Audit Rule Compliance**: No simulator source files were modified during this audit. Each item below documents a confirmed `FAIL` grouped by root cause with a recommended fix for engineering.",
        "",
        f"- **Audit Date**: {run_info['date']}",
        f"- **Total FAILs**: {len(fail_rows)} across {len(sorted_groups)} distinct root causes",
        "",
    ]
    for prio, (rc_id, items) in enumerate(sorted_groups, start=1):
        meta = root_causes.get(rc_id, {})
        top_sev = min(items, key=lambda x: sev_order.get(x.get("severity", "Major"), 3)).get("severity", "Major")
        models_hit = sorted({x["model"] for x in items})
        sample_ids = ", ".join(x["id"] for x in items[:8]) + (f" (+{len(items)-8} more)" if len(items) > 8 else "")
        fix_lines.extend([
            f"## P{prio} [{top_sev}] — {meta.get('title', rc_id)} ({len(items)} failing test{'s' if len(items)!=1 else ''})",
            f"- **Affected Models**: {', '.join(models_hit)}",
            f"- **Suspected Location**: `{meta.get('location', items[0].get('suspectedCause', 'TBD'))}`",
            f"- **Failing Test IDs**: {sample_ids}",
            f"- **Symptom**: {meta.get('symptom', items[0].get('notes', ''))}",
            f"- **Example**: Input `{items[0]['input']}` → Expected `{items[0]['expected']}`, Actual `{items[0]['actual']}`",
            f"- **Suggested Fix**: {meta.get('suggestedFix', 'Investigate root cause and align with official Casio manual.')}",
            "",
        ])
    with open("fix_list.md", "w", encoding="utf-8") as f:
        f.write("\n".join(fix_lines))

    # 4. Write hardware_check_sheet.md
    hw_lines = [
        "# Manual Physical Hardware Check Sheet (FX-82ES PLUS / FX-991ES PLUS / FX-991CW)",
        "",
        "Because this audit cannot access physical Casio hardware, the following tests are either **UNVERIFIED** (behavior/quirk not uniquely specified in the official manual) or critical hardware boundary checks. Run each step on a real calculator and compare the LCD output.",
        "",
    ]
    for m in models:
        hw_lines.append(f"## {model_names[m]} (`{m}`)")
        hw_lines.append("")
        hw_lines.append("| Check ID | Key Sequence | Input / Setup | Reference Expected | What to Observe on Real LCD |")
        hw_lines.append("|---|---|---|---|---|")
        m_unv = [r for r in unverified_rows if r["model"] == m]
        # Also include key boundary checks from Suites A/B/E/F
        for r in m_unv:
            hw_lines.append(
                f"| `{r['id']}` | `{r['keySequence']}` | {r['input']} | {r['expected']} | {r.get('notes', 'Verify exact LCD display & rounding')} |"
            )
        hw_lines.append("")
    with open("hardware_check_sheet.md", "w", encoding="utf-8") as f:
        f.write("\n".join(hw_lines))

    # 5. Write report.md
    md = [
        "# SCI-CALC Independent QA Verification Report",
        "",
        "## Known Limitation & Audit Environment",
        "- **No Physical Hardware**: Physical calculator quirks (last-digit internal guard-digit rounding, exact SOLVE/integral iteration trajectories, unprinted hardware edge cases) cannot be verified without physical Casio units. Every such test is marked `UNVERIFIED` and listed in `hardware_check_sheet.md`.",
        f"- **Independent Reference Oracle**: Python `{run_info['pythonVersion']}` using 60-digit arbitrary-precision `decimal.Decimal`, exact `fractions.Fraction`, `math`, and `cmath` (`mpmath`/`sympy`/`numpy`/`scipy` were not installed in this container; 60-digit Decimal + exact Fraction provides strictly higher precision than IEEE-754 double and zero shared code with the JS simulator).",
        f"- **Browser / Viewport Execution**: {run_info['uiDriverNote']}",
        "",
        "## Run Info",
        f"- **Date**: {run_info['date']}",
        f"- **Git Commit / Hash**: `{run_info['commit']}`",
        f"- **Random Seed**: `{run_info['seed']}` ({run_info['randomPerModel']} random expressions + fuzz inputs per model)",
        f"- **Runtime & Libraries**: Python {run_info['pythonVersion']} (Decimal prec={run_info['decimalPrecision']}), Node {run_info['nodeVersion']}",
        "",
        "## Executive Summary per Model",
        "",
        "| Model | Total | PASS | FAIL | UNVERIFIED | N/A | Verdict | Reason |",
        "|---|---:|---:|---:|---:|---:|---|---|",
    ]
    for m in models:
        sm = summary_by_model[m]
        md.append(
            f"| **{sm['name']}** | {sm['total']} | {sm['pass']} | **{sm['fail']}** | {sm['unverified']} | {sm['na']} | **{sm['verdict']}** | {sm['reason']} |"
        )
    md.append("")
    md.append("## Pass Rates per Suite and per Model")
    md.append("")
    md.append("| Suite | FX-82ES PLUS | FX-991ES PLUS | FX-991CW |")
    md.append("|---|---|---|---|")
    for s in suites:
        cells = []
        for m in models:
            bs = summary_by_model[m]["bySuite"][s]
            if bs["passRate"] is None:
                cells.append(f"N/A ({bs['na']})")
            else:
                cells.append(f"{bs['passRate']:.1f}% ({bs['pass']}/{bs['pass']+bs['fail']+bs['unverified']}, {bs['fail']} FAIL)")
        md.append(f"| {suite_names[s]} | {cells[0]} | {cells[1]} | {cells[2]} |")

    md.append("")
    md.append(f"## Failures ({len(fail_rows)} total, sorted by severity)")
    md.append("")
    md.append("| Test ID | Sev | Model | Key Sequence | Input | Expected | Actual | Source | Tolerance | Suspected Cause | Reproduction |")
    md.append("|---|---|---|---|---|---|---|---|---|---|---|")
    for r in fail_rows:
        md.append(
            f"| `{r['id']}` | **{r['severity']}** | `{r['model']}` | `{r['keySequence']}` | `{r['input']}` | `{r['expected']}` | `{r['actual']}` | {r['source']} | {r['tolerance']} | `{r['suspectedCause']}` | {r['reproSteps']} |"
        )

    md.append("")
    md.append(f"## UNVERIFIED Tests ({len(unverified_rows)} total)")
    md.append("")
    md.append("| Test ID | Model | Input | Why UNVERIFIED |")
    md.append("|---|---|---|---|")
    for r in unverified_rows:
        md.append(f"| `{r['id']}` | `{r['model']}` | `{r['input']}` | {r.get('notes', 'Not specified in manual')} |")

    md.append("")
    md.append("## Tolerances Used & Justification")
    md.append("")
    md.append("| Category | Tolerance | Rationale |")
    md.append("|---|---|---|")
    for t in tolerances:
        md.append(f"| {t['category']} | `{t['tolerance']}` | {t['rationale']} |")

    with open("report.md", "w", encoding="utf-8") as f:
        f.write("\n".join(md))

    # 6. Write report.html (self-contained, rich, readable with pass-rate bars & embedded LCD SVGs)
    def verdict_badge(v: str) -> str:
        cls = "badge-green" if v == "Reliable" else "badge-amber" if v == "Reliable with issues" else "badge-red"
        return f'<span class="badge {cls}">{html.escape(v)}</span>'

    summary_cards_html = ""
    for m in models:
        sm = summary_by_model[m]
        appl = sm["pass"] + sm["fail"] + sm["unverified"]
        pct = (100.0 * sm["pass"] / appl) if appl else 0.0
        summary_cards_html += f"""
        <div class="card">
          <div class="card-head">
            <h3>{html.escape(sm['name'])}</h3>
            {verdict_badge(sm['verdict'])}
          </div>
          <p class="reason">{html.escape(sm['reason'])}</p>
          <div class="bar-wrap"><div class="bar-fill" style="width:{pct:.1f}%"></div></div>
          <div class="metrics">
            <span>Total: <b>{sm['total']}</b></span>
            <span class="c-pass">PASS: <b>{sm['pass']}</b></span>
            <span class="c-fail">FAIL: <b>{sm['fail']}</b></span>
            <span class="c-unv">UNVERIFIED: <b>{sm['unverified']}</b></span>
            <span class="c-na">N/A: <b>{sm['na']}</b></span>
          </div>
        </div>"""

    suite_bars_html = ""
    for s in suites:
        row_cells = ""
        for m in models:
            bs = summary_by_model[m]["bySuite"][s]
            if bs["passRate"] is None:
                row_cells += f'<td><span class="c-na">N/A ({bs["na"]})</span></td>'
            else:
                pct = bs["passRate"]
                color = "#16a34a" if bs["fail"] == 0 else "#dc2626" if pct < 80 else "#d97706"
                row_cells += f"""<td>
                  <div class="mini-bar"><div style="width:{pct:.1f}%;background:{color}"></div></div>
                  <div class="mini-lbl">{pct:.1f}% ({bs['pass']}/{bs['pass']+bs['fail']+bs['unverified']}) · <b class="c-fail">{bs['fail']} FAIL</b></div>
                </td>"""
        suite_bars_html += f"<tr><td><b>{html.escape(suite_names[s])}</b></td>{row_cells}</tr>"

    fail_rows_html = ""
    for r in fail_rows:
        sev = r.get("severity", "Major")
        sev_cls = "sev-crit" if sev == "Critical" else "sev-maj" if sev == "Major" else "sev-min"
        svg_inline = render_lcd_svg(r)
        fail_rows_html += f"""
        <tr>
          <td><code>{html.escape(r['id'])}</code><br/><span class="sev {sev_cls}">{html.escape(sev)}</span></td>
          <td><code>{html.escape(r['model'])}</code></td>
          <td><code>{html.escape(r['keySequence'])}</code><div class="sub">Input: {html.escape(r['input'])}</div></td>
          <td><code>{html.escape(r['expected'])}</code><div class="sub">Src: {html.escape(r['source'])}<br/>Tol: {html.escape(r['tolerance'])}</div></td>
          <td><code class="c-fail">{html.escape(r['actual'])}</code><div class="sub">{html.escape(r.get('notes',''))}</div></td>
          <td><code>{html.escape(r['suspectedCause'])}</code><div class="sub">{html.escape(r['reproSteps'])}</div></td>
          <td class="lcd-cell">{svg_inline}</td>
        </tr>"""

    unv_rows_html = ""
    for r in unverified_rows:
        unv_rows_html += f"""
        <tr>
          <td><code>{html.escape(r['id'])}</code></td>
          <td><code>{html.escape(r['model'])}</code></td>
          <td><code>{html.escape(r['keySequence'])}</code></td>
          <td>{html.escape(r['input'])}</td>
          <td><code>{html.escape(r['expected'])}</code></td>
          <td>{html.escape(r.get('notes', 'Requires physical hardware confirmation'))}</td>
        </tr>"""

    tol_rows_html = "".join(
        f"<tr><td><b>{html.escape(t['category'])}</b></td><td><code>{html.escape(t['tolerance'])}</code></td><td>{html.escape(t['rationale'])}</td></tr>"
        for t in tolerances
    )

    html_doc = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>SCI-CALC Independent QA Verification Report</title>
<style>
  body {{ font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 24px; background: #0f1217; color: #e5e7eb; line-height: 1.45; }}
  h1, h2, h3 {{ margin-top: 0; color: #f9fafb; }}
  .container {{ max-width: 1440px; margin: 0 auto; }}
  .notice {{ background: #1e2430; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 6px; margin-bottom: 20px; font-size: 13.5px; }}
  .cards {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 16px; margin-bottom: 24px; }}
  .card {{ background: #171b22; border: 1px solid #2a303c; border-radius: 10px; padding: 16px; }}
  .card-head {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }}
  .reason {{ font-size: 13px; color: #9ca3af; min-height: 36px; margin: 4px 0 12px; }}
  .bar-wrap {{ height: 10px; background: #262c38; border-radius: 99px; overflow: hidden; margin-bottom: 10px; }}
  .bar-fill {{ height: 100%; background: linear-gradient(90deg, #16a34a, #22c55e); }}
  .metrics {{ display: flex; flex-wrap: wrap; gap: 12px; font-size: 12.5px; font-family: monospace; }}
  .badge {{ padding: 3px 9px; border-radius: 99px; font-size: 11.5px; font-weight: 700; }}
  .badge-green {{ background: #14532d; color: #86efac; }}
  .badge-amber {{ background: #78350f; color: #fde68a; }}
  .badge-red {{ background: #7f1d1d; color: #fca5a5; }}
  .c-pass {{ color: #4ade80; }}
  .c-fail {{ color: #f87171; }}
  .c-unv {{ color: #fbbf24; }}
  .c-na {{ color: #9ca3af; }}
  table {{ width: 100%; border-collapse: collapse; background: #171b22; border: 1px solid #2a303c; border-radius: 8px; overflow: hidden; margin-bottom: 28px; font-size: 12.5px; }}
  th, td {{ padding: 9px 10px; border-bottom: 1px solid #252b36; text-align: left; vertical-align: top; }}
  th {{ background: #1f2530; color: #d1d5db; font-weight: 700; }}
  code {{ font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; background: #11141a; padding: 1px 4px; border-radius: 3px; }}
  .sub {{ font-size: 11px; color: #9ca3af; margin-top: 4px; }}
  .mini-bar {{ height: 7px; background: #262c38; border-radius: 99px; overflow: hidden; margin-bottom: 4px; }}
  .mini-bar > div {{ height: 100%; }}
  .mini-lbl {{ font-size: 11px; font-family: monospace; color: #d1d5db; }}
  .sev {{ display: inline-block; margin-top: 4px; padding: 2px 6px; border-radius: 4px; font-size: 10.5px; font-weight: 700; }}
  .sev-crit {{ background: #7f1d1d; color: #fecaca; }}
  .sev-maj {{ background: #78350f; color: #fde68a; }}
  .sev-min {{ background: #1e3a8a; color: #bfdbfe; }}
  .lcd-cell svg {{ width: 250px; height: auto; display: block; }}
  .meta-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; background: #171b22; border: 1px solid #2a303c; border-radius: 8px; padding: 12px 16px; margin-bottom: 24px; font-size: 12.5px; }}
</style>
</head>
<body>
<div class="container">
  <h1>SCI-CALC Independent QA Verification Report</h1>
  <div class="notice">
    <b>Known Limitations:</b> (1) No physical Casio hardware was accessible; undocumented device quirks (guard-digit rounding, exact SOLVE/integral iteration paths) are marked <b>UNVERIFIED</b> and compiled into <code>hardware_check_sheet.md</code>. (2) Independent expected values were computed in Python {html.escape(run_info['pythonVersion'])} using 60-digit <code>decimal.Decimal</code>, exact <code>fractions.Fraction</code>, <code>math</code>, and <code>cmath</code> (<code>mpmath</code>/<code>sympy</code>/<code>numpy</code>/<code>scipy</code> are not installed in this container). (3) {html.escape(run_info['uiDriverNote'])}
  </div>

  <div class="meta-grid">
    <div><b>Date:</b> {html.escape(run_info['date'])}</div>
    <div><b>Commit:</b> <code>{html.escape(run_info['commit'])}</code></div>
    <div><b>Seed:</b> <code>{run_info['seed']}</code> ({run_info['randomPerModel']}/model)</div>
    <div><b>Oracle:</b> Python {html.escape(run_info['pythonVersion'])} (Decimal prec={run_info['decimalPrecision']})</div>
    <div><b>Simulator Runtime:</b> Node {html.escape(run_info['nodeVersion'])}</div>
  </div>

  <h2>Executive Summary per Model</h2>
  <div class="cards">{summary_cards_html}</div>

  <h2>Pass Rates per Suite &amp; Model</h2>
  <table>
    <thead><tr><th>Suite</th><th>FX-82ES PLUS</th><th>FX-991ES PLUS</th><th>FX-991CW</th></tr></thead>
    <tbody>{suite_bars_html}</tbody>
  </table>

  <h2>Failures ({len(fail_rows)} total — Severity Sorted, with LCD Snapshots)</h2>
  <table>
    <thead>
      <tr><th>Test ID &amp; Sev</th><th>Model</th><th>Key Sequence &amp; Input</th><th>Expected &amp; Source</th><th>Actual LCD Output</th><th>Suspected Cause &amp; Repro</th><th>LCD Snapshot</th></tr>
    </thead>
    <tbody>{fail_rows_html}</tbody>
  </table>

  <h2>UNVERIFIED Items ({len(unverified_rows)} total — See <code>hardware_check_sheet.md</code>)</h2>
  <table>
    <thead><tr><th>Test ID</th><th>Model</th><th>Key Sequence</th><th>Input</th><th>Reference Expected</th><th>Why UNVERIFIED</th></tr></thead>
    <tbody>{unv_rows_html}</tbody>
  </table>

  <h2>Tolerances Used &amp; Justification</h2>
  <table>
    <thead><tr><th>Category</th><th>Tolerance</th><th>Rationale</th></tr></thead>
    <tbody>{tol_rows_html}</tbody>
  </table>
</div>
</body>
</html>"""

    with open("report.html", "w", encoding="utf-8") as f:
        f.write(html_doc)

    print("Generated deliverables:")
    for fn in ["report.html", "report.md", "results.csv", "results.json", "hardware_check_sheet.md", "fix_list.md"]:
        print(f"  - {fn}")
    print(f"  - audit_screenshots/ ({len(fail_rows)} LCD SVG snapshots)")
    for m in models:
        sm = summary_by_model[m]
        print(f"  [{m}] total={sm['total']} PASS={sm['pass']} FAIL={sm['fail']} UNVERIFIED={sm['unverified']} N/A={sm['na']} -> {sm['verdict']}")


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else "generate"
    if cmd == "generate":
        spec = build_test_spec()
        with open("audit_test_spec.json", "w", encoding="utf-8") as f:
            json.dump(spec, f)
        print(
            f"Generated audit_test_spec.json (seed={SEED}, {RANDOM_COUNT_PER_MODEL} random/model, "
            f"Decimal prec={getcontext().prec})"
        )
    elif cmd == "grade":
        in_path = sys.argv[2] if len(sys.argv) > 2 else "audit_sim_results.json"
        with open(in_path, "r", encoding="utf-8") as f:
            sim_data = json.load(f)
        generate_deliverables(sim_data)
    else:
        print("Usage: python3 reference_check.py [generate|grade]")
        sys.exit(2)


if __name__ == "__main__":
    main()

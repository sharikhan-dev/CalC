import Decimal from 'decimal.js';
import type { ExactResult } from '../core/types';

Decimal.set({ precision: 24, rounding: Decimal.ROUND_HALF_UP });

const EPS = 1e-11;

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function lcm(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return Math.abs(Math.round(a) * Math.round(b)) / gcd(a, b);
}

/**
 * Continued fraction approximation to recover exact rational p/q (|q| <= maxDen)
 */
export function toRational(x: number, maxDen = 10000): { num: number; den: number } | null {
  if (!Number.isFinite(x)) return null;
  if (Math.abs(x) > 1e9) return null;
  if (Math.abs(x) < 1e-13) return { num: 0, den: 1 };

  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);

  // Exact integer check
  if (Math.abs(ax - Math.round(ax)) < EPS) {
    return { num: sign * Math.round(ax), den: 1 };
  }

  let h1 = 1, h2 = 0;
  let k1 = 0, k2 = 1;
  let b = ax;
  for (let i = 0; i < 24; i++) {
    const a = Math.floor(b);
    const h = a * h1 + h2;
    const k = a * k1 + k2;
    if (k > maxDen) break;
    h2 = h1; h1 = h;
    k2 = k1; k1 = k;
    if (Math.abs(ax - h1 / k1) < EPS * Math.max(1, ax)) {
      const g = gcd(h1, k1);
      return { num: sign * (h1 / g), den: k1 / g };
    }
    const rem = b - a;
    if (rem < 1e-13) break;
    b = 1 / rem;
  }
  return null;
}

/**
 * Reduce sqrt(n) -> coeff * sqrt(rad) where rad is square-free
 */
export function simplifySquareRoot(n: number): { coeff: number; rad: number } {
  if (n <= 0 || !Number.isInteger(n)) return { coeff: 1, rad: n };
  let coeff = 1;
  let rad = n;
  for (let d = 2; d * d <= rad; d++) {
    while (rad % (d * d) === 0) {
      coeff *= d;
      rad /= d * d;
    }
  }
  return { coeff, rad };
}

/**
 * Prime factorization for FACT function (991ES / 991CW)
 */
export function primeFactorize(n: number): { prime: number; exp: number }[] | null {
  if (!Number.isInteger(n) || n < 2 || n > 9999999999) return null;
  const factors: { prime: number; exp: number }[] = [];
  let rem = n;
  for (let d = 2; d * d <= rem && d <= 100000; d += d === 2 ? 1 : 2) {
    if (rem % d === 0) {
      let exp = 0;
      while (rem % d === 0) {
        rem /= d;
        exp++;
      }
      factors.push({ prime: d, exp });
    }
  }
  if (rem > 1) {
    factors.push({ prime: rem, exp: 1 });
  }
  return factors;
}

/**
 * Attempt to recognize an exact Casio-style result from a high-precision number:
 * 1) Integer or clean fraction (p/q)
 * 2) Pi multiple: (p/q) * pi
 * 3) Single surd: (a * sqrt(r)) / b
 * 4) Two-term surd (e.g., (sqrt(6) ± sqrt(2))/4, a + b*sqrt(r))
 */
export function recognizeExact(val: number, preferExact = true, allowSurdPi = true): ExactResult {
  if (!Number.isFinite(val)) {
    return { kind: 'decimal', numeric: val };
  }
  // Clean near-zero
  if (Math.abs(val) < 1e-13) {
    return { kind: 'rational', numeric: 0, num: 0, den: 1 };
  }
  if (!preferExact) {
    return { kind: 'decimal', numeric: val };
  }

  // 1. Clean rational
  const rat = toRational(val, 2000);
  if (rat && Math.abs(rat.num) <= 9999999 && rat.den <= 2000) {
    return {
      kind: 'rational',
      numeric: rat.num / rat.den,
      num: rat.num,
      den: rat.den,
    };
  }

  if (!allowSurdPi) {
    return { kind: 'decimal', numeric: val };
  }

  // 2. Pi multiple: val / pi is rational
  const piRatio = toRational(val / Math.PI, 360);
  if (piRatio && piRatio.num !== 0 && Math.abs(piRatio.num) <= 500 && piRatio.den <= 360) {
    const approx = (piRatio.num / piRatio.den) * Math.PI;
    if (Math.abs(approx - val) < 1e-11 * Math.max(1, Math.abs(val))) {
      return {
        kind: 'pi',
        numeric: val,
        piNum: piRatio.num,
        piDen: piRatio.den,
      };
    }
  }

  // 3. Single square root multiple: val^2 is rational
  const sq = val * val;
  if (sq > 1e-9 && sq < 1e7) {
    const sqRat = toRational(sq, 500);
    if (sqRat && sqRat.num > 0 && sqRat.den > 0) {
      const check = Math.sqrt(sqRat.num / sqRat.den) * (val < 0 ? -1 : 1);
      if (Math.abs(check - val) < 1e-11 * Math.max(1, Math.abs(val))) {
        // Rationalize denominator: sqrt(num/den) = sqrt(num*den)/den
        const prod = sqRat.num * sqRat.den;
        const { coeff, rad } = simplifySquareRoot(prod);
        if (rad > 1 && rad <= 999) {
          const g = gcd(coeff, sqRat.den);
          const sign = val < 0 ? -1 : 1;
          return {
            kind: 'surd',
            numeric: val,
            surdTerms: [{ coeff: sign * (coeff / g), rad }],
            surdDen: sqRat.den / g,
          };
        }
      }
    }
  }

  // 4. Common two-term surds: (a + b*sqrt(r))/d or (a*sqrt(r1) + b*sqrt(r2))/d
  const commonRadicals = [2, 3, 5, 6, 7, 10];
  // Check a + b*sqrt(r) with denominator d in [1,2,3,4,6]
  for (const d of [1, 2, 4, 3, 6]) {
    const scaled = val * d;
    for (const r of commonRadicals) {
      const sr = Math.sqrt(r);
      for (let b = -12; b <= 12; b++) {
        if (b === 0) continue;
        const rem = scaled - b * sr;
        const a = Math.round(rem);
        if (a !== 0 && Math.abs(a) <= 24 && Math.abs(rem - a) < 1e-10) {
          const g = gcd(gcd(Math.abs(a), Math.abs(b)), d);
          return {
            kind: 'surd',
            numeric: val,
            surdTerms: [
              { coeff: a / g, rad: 1 },
              { coeff: b / g, rad: r },
            ],
            surdDen: d / g,
          };
        }
      }
    }
  }

  // Check (a*sqrt(6) ± b*sqrt(2))/4 etc. (sin 15°, cos 15°, sin 75°, etc.)
  const pairRadicals: [number, number][] = [
    [6, 2],
    [3, 2],
    [5, 2],
    [5, 3],
  ];
  for (const d of [1, 2, 4]) {
    const scaled = val * d;
    for (const [r1, r2] of pairRadicals) {
      const s1 = Math.sqrt(r1);
      const s2 = Math.sqrt(r2);
      for (let a = -6; a <= 6; a++) {
        if (a === 0) continue;
        for (let b = -6; b <= 6; b++) {
          if (b === 0) continue;
          if (Math.abs(a * s1 + b * s2 - scaled) < 1e-10) {
            const g = gcd(gcd(Math.abs(a), Math.abs(b)), d);
            return {
              kind: 'surd',
              numeric: val,
              surdTerms: [
                { coeff: a / g, rad: r1 },
                { coeff: b / g, rad: r2 },
              ],
              surdDen: d / g,
            };
          }
        }
      }
    }
  }

  return { kind: 'decimal', numeric: val };
}

/**
 * Clean 15-digit Casio internal mantissa rounding to prevent 0.30000000000000004
 */
export function casioPrecision(val: number): number {
  if (!Number.isFinite(val)) return val;
  if (Math.abs(val) >= 1e100) {
    throw new Error('Math ERROR');
  }
  if (Math.abs(val) < 1e-99) return 0;
  try {
    const rounded10 = new Decimal(val).toSignificantDigits(10);
    if (rounded10.abs().gte('1e100')) {
      throw new Error('Math ERROR');
    }
    return new Decimal(val).toSignificantDigits(14).toNumber();
  } catch (err) {
    if (err instanceof Error && err.message === 'Math ERROR') throw err;
    return val;
  }
}

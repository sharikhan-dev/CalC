/**
 * Numerical Calculus & Root-Finding Module (FX-991ES / FX-991CW)
 * - Gauss-Legendre + adaptive Simpson definite integration ∫_a^b f(x) dx
 * - Richardson-extrapolated central difference d/dx f(x)|_{x=x0}
 * - Summation Σ_{x=a}^{b} f(x)
 * - Newton-Raphson + Secant + Bisection SOLVE engine
 */

const GL16_X = [
  -0.9894009349916499, -0.9445750230732326, -0.8656312023878318, -0.755404408355003,
  -0.6178762444026438, -0.4580167776572274, -0.2816035507792589, -0.0950125098376374,
  0.0950125098376374, 0.2816035507792589, 0.4580167776572274, 0.6178762444026438,
  0.755404408355003, 0.8656312023878318, 0.9445750230732326, 0.9894009349916499,
];
const GL16_W = [
  0.0271524594117541, 0.0622535239386479, 0.0951585116824928, 0.1246289712555339,
  0.1495959888165767, 0.1691565193950025, 0.1826034150449236, 0.1894506104550685,
  0.1894506104550685, 0.1826034150449236, 0.1691565193950025, 0.1495959888165767,
  0.1246289712555339, 0.0951585116824928, 0.0622535239386479, 0.0271524594117541,
];

function gl16(f: (x: number) => number, a: number, b: number): number {
  const mid = 0.5 * (a + b);
  const half = 0.5 * (b - a);
  let sum = 0;
  for (let i = 0; i < 16; i++) {
    sum += GL16_W[i] * f(mid + half * GL16_X[i]);
  }
  return half * sum;
}

export function numericalIntegral(
  f: (x: number) => number,
  a: number,
  b: number,
  tol = 1e-10
): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error('Math ERROR');
  if (a === b) return 0;
  const sign = a > b ? -1 : 1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);

  let timedOut = false;
  const adaptive = (l: number, r: number, whole: number, depth: number): number => {
    const m = 0.5 * (l + r);
    const left = gl16(f, l, m);
    const right = gl16(f, m, r);
    if (!Number.isFinite(left) || !Number.isFinite(right)) throw new Error('Math ERROR');
    const diff = Math.abs(left + right - whole);
    if (diff <= tol * Math.max(1, Math.abs(whole))) {
      return left + right;
    }
    if (depth <= 0) {
      if (diff > Math.max(1e-3, Math.abs(whole) * 1e-2)) {
        timedOut = true;
      }
      return left + right;
    }
    return adaptive(l, m, left, depth - 1) + adaptive(m, r, right, depth - 1);
  };

  const initial = gl16(f, lo, hi);
  const res = adaptive(lo, hi, initial, 8);
  if (timedOut) throw new Error('Time Out');
  if (!Number.isFinite(res)) throw new Error('Math ERROR');
  return sign * res;
}

export function numericalDerivative(f: (x: number) => number, x0: number): number {
  if (!Number.isFinite(x0)) throw new Error('Math ERROR');
  const h = Math.max(1e-5, Math.abs(x0) * 1e-5);
  const d1 = (f(x0 + h) - f(x0 - h)) / (2 * h);
  const h2 = h / 2;
  const d2 = (f(x0 + h2) - f(x0 - h2)) / (2 * h2);
  // Richardson extrapolation: (4*d2 - d1)/3
  const deriv = (4 * d2 - d1) / 3;
  if (!Number.isFinite(deriv)) throw new Error('Math ERROR');
  return Math.abs(deriv) < 1e-12 ? 0 : deriv;
}

export function numericalSummation(
  f: (x: number) => number,
  start: number,
  end: number
): number {
  const s = Math.round(start);
  const e = Math.round(end);
  if (!Number.isInteger(start) || !Number.isInteger(end) || Math.abs(e - s) > 100000) {
    throw new Error('Math ERROR');
  }
  if (s > e) return 0;
  let total = 0;
  for (let k = s; k <= e; k++) {
    const v = f(k);
    if (!Number.isFinite(v)) throw new Error('Math ERROR');
    total += v;
  }
  return total;
}

export function newtonSolve(
  f: (x: number) => number,
  initialGuess = 0
): { root: number; residual: number } {
  const tryStart = (xInit: number): { root: number; residual: number } | null => {
    let x = xInit;
    for (let iter = 0; iter < 80; iter++) {
      let fx: number;
      try {
        fx = f(x);
      } catch {
        return null;
      }
      if (!Number.isFinite(fx)) return null;
      if (Math.abs(fx) < 1e-11) return { root: Math.abs(x) < 1e-12 ? 0 : x, residual: fx };

      const h = Math.max(1e-6, Math.abs(x) * 1e-6);
      let dfx: number;
      try {
        dfx = (f(x + h) - f(x - h)) / (2 * h);
      } catch {
        return null;
      }
      if (!Number.isFinite(dfx) || Math.abs(dfx) < 1e-14) {
        x += 0.137;
        continue;
      }
      let step = fx / dfx;
      if (Math.abs(step) > 1e6) step = Math.sign(step) * 1e6;
      x -= step;
      if (Math.abs(step) < 1e-12) {
        const finalFx = f(x);
        if (Math.abs(finalFx) < 1e-7) return { root: Math.abs(x) < 1e-12 ? 0 : x, residual: finalFx };
      }
    }
    const finalFx = f(x);
    if (Number.isFinite(finalFx) && Math.abs(finalFx) < 1e-6) {
      return { root: Math.abs(x) < 1e-12 ? 0 : x, residual: finalFx };
    }
    return null;
  };

  const guesses = [initialGuess, initialGuess + 1, initialGuess - 1, 0.5, -0.5, 2, -2, 10, -10];
  for (const g of guesses) {
    const res = tryStart(g);
    if (res) return res;
  }
  throw new Error("Can't Solve");
}

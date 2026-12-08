/**
 * Statistical Distributions Module (FX-991CW ClassWiz)
 * Normal PD, Normal CD, Inverse Normal, Binomial PD/CD, Poisson PD/CD
 */

/**
 * W. J. Cody (1969) rational Chebyshev approximation for erf(x) — full IEEE 754 double precision (~1e-15).
 */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  if (ax === 0) return 0;
  if (ax >= 6) return sign;

  if (ax <= 0.46875) {
    const a = [
      3.1611237438705656, 1.13864154151050156e2, 3.77485237685302021e2,
      3.20937758913846947e3, 1.85777706184603153e-1,
    ];
    const b = [
      2.36012909523441209e1, 2.44024637934444173e2, 1.28261652607737228e3,
      2.84423683343917062e3,
    ];
    const ysq = ax * ax;
    let xnum = a[4] * ysq;
    let xden = ysq;
    for (let i = 0; i < 3; i++) {
      xnum = (xnum + a[i]) * ysq;
      xden = (xden + b[i]) * ysq;
    }
    return sign * (ax * (xnum + a[3])) / (xden + b[3]);
  }

  if (ax <= 4.0) {
    const c = [
      5.64188496988670089e-1, 8.88314979438837594, 6.61191906371416295e1,
      2.98635138197400131e2, 8.8195222124176909e2, 1.71204761263407058e3,
      2.05107837782607147e3, 1.23033935479799725e3, 2.15311535474403846e-8,
    ];
    const d = [
      1.57449261107098347e1, 1.17693950891312499e2, 5.37181101862009858e2,
      1.62138957456669019e3, 3.29079923573345963e3, 4.36261909014324716e3,
      3.43936767414372164e3, 1.23033935480374942e3,
    ];
    let xnum = c[8] * ax;
    let xden = ax;
    for (let i = 0; i < 7; i++) {
      xnum = (xnum + c[i]) * ax;
      xden = (xden + d[i]) * ax;
    }
    const erfcVal = ((xnum + c[7]) / (xden + d[7])) * Math.exp(-ax * ax);
    return sign * (1 - erfcVal);
  }

  const p = [
    3.05326634961232344e-1, 3.60344899949804439e-1, 1.25781726111229246e-1,
    1.60837851487422766e-2, 6.58749161529837803e-4, 1.63153871373020978e-2,
  ];
  const q = [
    2.56852019228982242, 1.87295284992346047, 5.27905102951428412e-1,
    6.05183413124413191e-2, 2.33520497626869185e-3,
  ];
  const ysq = 1 / (ax * ax);
  let xnum = p[5] * ysq;
  let xden = ysq;
  for (let i = 0; i < 4; i++) {
    xnum = (xnum + p[i]) * ysq;
    xden = (xden + q[i]) * ysq;
  }
  const erfcVal =
    (Math.exp(-ax * ax) / ax) * (1 / Math.sqrt(Math.PI) - (ysq * (xnum + p[4])) / (xden + q[4]));
  return sign * (1 - erfcVal);
}

export function normalPD(x: number, sigma: number, mu: number): number {
  if (sigma <= 0) throw new Error('Math ERROR');
  const z = (x - mu) / sigma;
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI));
}

export function normalCDF(x: number, sigma: number, mu: number): number {
  if (sigma <= 0) throw new Error('Math ERROR');
  return 0.5 * (1 + erf((x - mu) / (sigma * Math.SQRT2)));
}

export function normalCD(lower: number, upper: number, sigma: number, mu: number): number {
  if (sigma <= 0) throw new Error('Math ERROR');
  if (upper <= lower) return 0;
  return normalCDF(upper, sigma, mu) - normalCDF(lower, sigma, mu);
}

// Peter John Acklam inverse standard normal CDF
export function inverseNormal(area: number, sigma: number, mu: number): number {
  if (area <= 0 || area >= 1 || sigma <= 0) throw new Error('Math ERROR');
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.383577518672690e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416,
  ];
  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let z: number;
  if (area < pLow) {
    const q = Math.sqrt(-2 * Math.log(area));
    z =
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (area <= pHigh) {
    const q = area - 0.5;
    const r = q * q;
    z =
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - area));
    z =
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  return mu + sigma * z;
}

function logFact(n: number): number {
  let s = 0;
  for (let i = 2; i <= n; i++) s += Math.log(i);
  return s;
}

export function binomialPD(x: number, n: number, p: number): number {
  if (!Number.isInteger(x) || !Number.isInteger(n) || x < 0 || x > n || p < 0 || p > 1) {
    throw new Error('Math ERROR');
  }
  if (p === 0) return x === 0 ? 1 : 0;
  if (p === 1) return x === n ? 1 : 0;
  const logComb = logFact(n) - logFact(x) - logFact(n - x);
  return Math.exp(logComb + x * Math.log(p) + (n - x) * Math.log(1 - p));
}

export function binomialCD(x: number, n: number, p: number): number {
  const kMax = Math.floor(x);
  let sum = 0;
  for (let k = 0; k <= Math.min(kMax, n); k++) {
    sum += binomialPD(k, n, p);
  }
  return Math.min(1, sum);
}

export function poissonPD(x: number, lambda: number): number {
  if (!Number.isInteger(x) || x < 0 || lambda <= 0) throw new Error('Math ERROR');
  return Math.exp(x * Math.log(lambda) - lambda - logFact(x));
}

export function poissonCD(x: number, lambda: number): number {
  const kMax = Math.floor(x);
  let sum = 0;
  for (let k = 0; k <= kMax; k++) {
    sum += poissonPD(k, lambda);
  }
  return Math.min(1, sum);
}

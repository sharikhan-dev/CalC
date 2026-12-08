/**
 * Statistical Distributions Module (FX-991CW ClassWiz)
 * Normal PD, Normal CD, Inverse Normal, Binomial PD/CD, Poisson PD/CD
 */

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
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

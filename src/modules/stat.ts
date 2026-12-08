import type { StatRow, StatType } from '../core/types';

export interface StatSummary {
  n: number;
  sumX: number;
  sumX2: number;
  meanX: number;
  sigmaX: number;
  sX: number;
  minX: number;
  q1: number;
  med: number;
  q3: number;
  maxX: number;
  // 2-var & regression
  sumY?: number;
  sumY2?: number;
  sumXY?: number;
  meanY?: number;
  sigmaY?: number;
  sY?: number;
  regA?: number;
  regB?: number;
  regC?: number;
  regR?: number;
}

function medianOfSorted(arr: number[]): number {
  const n = arr.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 === 1 ? arr[mid] : (arr[mid - 1] + arr[mid]) / 2;
}

export function computeStatistics(rows: StatRow[], statType: StatType): StatSummary | null {
  const valid = rows.filter((r) => Number.isFinite(r.x) && r.freq > 0);
  if (valid.length === 0) return null;

  let n = 0;
  let sumX = 0;
  let sumX2 = 0;
  const expandedX: number[] = [];

  for (const r of valid) {
    n += r.freq;
    sumX += r.x * r.freq;
    sumX2 += r.x * r.x * r.freq;
    const count = Math.min(Math.round(r.freq), 1000);
    for (let k = 0; k < count; k++) expandedX.push(r.x);
  }
  if (n === 0) return null;

  expandedX.sort((a, b) => a - b);
  const meanX = sumX / n;
  const varPopX = Math.max(0, sumX2 / n - meanX * meanX);
  const sigmaX = Math.sqrt(varPopX);
  const sX = n > 1 ? Math.sqrt((varPopX * n) / (n - 1)) : 0;

  const mid = Math.floor(expandedX.length / 2);
  const lowerHalf = expandedX.slice(0, mid);
  const upperHalf = expandedX.length % 2 === 0 ? expandedX.slice(mid) : expandedX.slice(mid + 1);

  const summary: StatSummary = {
    n,
    sumX,
    sumX2,
    meanX,
    sigmaX,
    sX,
    minX: expandedX[0],
    q1: medianOfSorted(lowerHalf.length ? lowerHalf : expandedX),
    med: medianOfSorted(expandedX),
    q3: medianOfSorted(upperHalf.length ? upperHalf : expandedX),
    maxX: expandedX[expandedX.length - 1],
  };

  if (statType === '1-VAR') return summary;

  const pairs = valid.filter((r) => r.y !== undefined && Number.isFinite(r.y));
  if (pairs.length < 2) return summary;

  let sumY = 0, sumY2 = 0, sumXY = 0;
  for (const r of pairs) {
    const y = r.y!;
    sumY += y * r.freq;
    sumY2 += y * y * r.freq;
    sumXY += r.x * y * r.freq;
  }
  const meanY = sumY / n;
  const varPopY = Math.max(0, sumY2 / n - meanY * meanY);
  summary.sumY = sumY;
  summary.sumY2 = sumY2;
  summary.sumXY = sumXY;
  summary.meanY = meanY;
  summary.sigmaY = Math.sqrt(varPopY);
  summary.sY = n > 1 ? Math.sqrt((varPopY * n) / (n - 1)) : 0;

  // Quadratic regression: y = A + Bx + Cx^2
  if (statType === '_+CX2') {
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
    let t0 = 0, t1 = 0, t2 = 0;
    for (const r of pairs) {
      const f = r.freq, x = r.x, y = r.y!;
      const x2 = x * x;
      s0 += f; s1 += f * x; s2 += f * x2; s3 += f * x2 * x; s4 += f * x2 * x2;
      t0 += f * y; t1 += f * x * y; t2 += f * x2 * y;
    }
    const sol = solve3x3(
      [
        [s0, s1, s2],
        [s1, s2, s3],
        [s2, s3, s4],
      ],
      [t0, t1, t2]
    );
    if (sol) {
      summary.regA = sol[0];
      summary.regB = sol[1];
      summary.regC = sol[2];
    }
    return summary;
  }

  // Linearizable regressions: transform (x, y) -> (u, v)
  let su = 0, sv = 0, su2 = 0, sv2 = 0, suv = 0, fn = 0;
  for (const r of pairs) {
    const f = r.freq;
    let u = r.x;
    let v = r.y!;
    if (statType === 'LN_X') {
      if (u <= 0) return summary;
      u = Math.log(u);
    } else if (statType === 'E_X') {
      if (v <= 0) return summary;
      v = Math.log(v);
    } else if (statType === 'A_BX') {
      if (v <= 0) return summary;
      v = Math.log(v);
    } else if (statType === 'A_XB') {
      if (u <= 0 || v <= 0) return summary;
      u = Math.log(u);
      v = Math.log(v);
    } else if (statType === '1_X') {
      if (u === 0) return summary;
      u = 1 / u;
    }
    fn += f;
    su += f * u;
    sv += f * v;
    su2 += f * u * u;
    sv2 += f * v * v;
    suv += f * u * v;
  }

  const denom = fn * su2 - su * su;
  if (Math.abs(denom) > 1e-14) {
    const b = (fn * suv - su * sv) / denom;
    const a = (sv - b * su) / fn;
    const denomR = Math.sqrt(Math.max(0, denom * (fn * sv2 - sv * sv)));
    const r = denomR > 0 ? (fn * suv - su * sv) / denomR : 0;

    if (statType === 'E_X') {
      summary.regA = Math.exp(a);
      summary.regB = b;
    } else if (statType === 'A_BX') {
      summary.regA = Math.exp(a);
      summary.regB = Math.exp(b);
    } else if (statType === 'A_XB') {
      summary.regA = Math.exp(a);
      summary.regB = b;
    } else {
      summary.regA = a;
      summary.regB = b;
    }
    summary.regR = r;
  }

  return summary;
}

export function estimateYHat(summary: StatSummary, statType: StatType, x: number): number | null {
  const { regA: A, regB: B, regC: C } = summary;
  if (A === undefined || B === undefined) return null;
  switch (statType) {
    case 'A+BX': return A + B * x;
    case '_+CX2': return A + B * x + (C ?? 0) * x * x;
    case 'LN_X': return x > 0 ? A + B * Math.log(x) : null;
    case 'E_X': return A * Math.exp(B * x);
    case 'A_BX': return A * Math.pow(B, x);
    case 'A_XB': return x > 0 ? A * Math.pow(x, B) : null;
    case '1_X': return x !== 0 ? A + B / x : null;
    default: return null;
  }
}

function solve3x3(m: number[][], b: number[]): number[] | null {
  const a = m.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < 3; i++) {
    let maxRow = i;
    for (let k = i + 1; k < 3; k++) {
      if (Math.abs(a[k][i]) > Math.abs(a[maxRow][i])) maxRow = k;
    }
    [a[i], a[maxRow]] = [a[maxRow], a[i]];
    if (Math.abs(a[i][i]) < 1e-14) return null;
    for (let k = i + 1; k < 3; k++) {
      const f = a[k][i] / a[i][i];
      for (let j = i; j <= 3; j++) a[k][j] -= f * a[i][j];
    }
  }
  const x = [0, 0, 0];
  for (let i = 2; i >= 0; i--) {
    let s = a[i][3];
    for (let j = i + 1; j < 3; j++) s -= a[i][j] * x[j];
    x[i] = s / a[i][i];
  }
  return x;
}

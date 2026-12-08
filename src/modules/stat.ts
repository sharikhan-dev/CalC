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

/**
 * Exact O(k) weighted order statistic (1-indexed rank in [1, totalWeight]) on sorted (val, freq) pairs.
 * Eliminates the 1000-row expansion cap and works accurately for arbitrary large integer frequencies.
 */
function weightedValueAt(sorted: { x: number; freq: number }[], rank1Based: number): number {
  let acc = 0;
  for (const item of sorted) {
    acc += item.freq;
    if (acc >= rank1Based) return item.x;
  }
  return sorted[sorted.length - 1].x;
}

function weightedMedianInSlice(
  sorted: { x: number; freq: number }[],
  startRank1: number,
  endRank1: number
): number {
  const len = endRank1 - startRank1 + 1;
  if (len <= 0) return sorted[0].x;
  if (len % 2 === 1) {
    return weightedValueAt(sorted, startRank1 + Math.floor(len / 2));
  }
  const r1 = startRank1 + len / 2 - 1;
  const r2 = r1 + 1;
  return (weightedValueAt(sorted, r1) + weightedValueAt(sorted, r2)) / 2;
}

export function computeStatistics(rows: StatRow[], statType: StatType): StatSummary | null {
  const valid = rows.filter((r) => Number.isFinite(r.x) && Number.isFinite(r.freq) && r.freq > 0);
  if (valid.length === 0) return null;

  let n = 0;
  let sumX = 0;
  let sumX2 = 0;

  for (const r of valid) {
    n += r.freq;
    sumX += r.x * r.freq;
    sumX2 += r.x * r.x * r.freq;
  }
  if (n <= 0) return null;

  // Numerically stable two-pass centered variance (avoids catastrophic cancellation for large means)
  const meanX = sumX / n;
  let ssX = 0;
  for (const r of valid) {
    const dx = r.x - meanX;
    ssX += r.freq * dx * dx;
  }
  const varPopX = Math.max(0, ssX / n);
  const sigmaX = Math.sqrt(varPopX);
  const sX = n > 1 ? Math.sqrt(ssX / (n - 1)) : 0;

  // Weighted exact quartiles (Casio inclusive/exclusive split on integer total N)
  const sorted = valid
    .map((r) => ({ x: r.x, freq: r.freq }))
    .sort((a, b) => a.x - b.x);
  const totalCount = Math.round(n);
  const half = Math.floor(totalCount / 2);
  const med = weightedMedianInSlice(sorted, 1, totalCount);
  const q1 = half >= 1 ? weightedMedianInSlice(sorted, 1, half) : sorted[0].x;
  const upperStart = totalCount % 2 === 0 ? half + 1 : half + 2;
  const q3 = upperStart <= totalCount ? weightedMedianInSlice(sorted, upperStart, totalCount) : sorted[sorted.length - 1].x;

  const summary: StatSummary = {
    n,
    sumX,
    sumX2,
    meanX,
    sigmaX,
    sX,
    minX: sorted[0].x,
    q1,
    med,
    q3,
    maxX: sorted[sorted.length - 1].x,
  };

  if (statType === '1-VAR') return summary;

  const pairs = valid.filter((r) => r.y !== undefined && Number.isFinite(r.y));
  if (pairs.length < 2) return summary;

  let nPairs = 0;
  let sumY = 0, sumY2 = 0, sumXY = 0;
  for (const r of pairs) {
    const y = r.y!;
    nPairs += r.freq;
    sumY += y * r.freq;
    sumY2 += y * y * r.freq;
    sumXY += r.x * y * r.freq;
  }
  const meanY = sumY / nPairs;
  let ssY = 0;
  for (const r of pairs) {
    const dy = r.y! - meanY;
    ssY += r.freq * dy * dy;
  }
  const varPopY = Math.max(0, ssY / nPairs);
  summary.sumY = sumY;
  summary.sumY2 = sumY2;
  summary.sumXY = sumXY;
  summary.meanY = meanY;
  summary.sigmaY = Math.sqrt(varPopY);
  summary.sY = nPairs > 1 ? Math.sqrt(ssY / (nPairs - 1)) : 0;

  // Quadratic regression: y = A + B*x + C*x^2 (centered around meanX for stability)
  if (statType === '_+CX2') {
    const mx = pairs.reduce((acc, r) => acc + r.x * r.freq, 0) / nPairs;
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;
    let t0 = 0, t1 = 0, t2 = 0;
    for (const r of pairs) {
      const f = r.freq;
      const dx = r.x - mx;
      const y = r.y!;
      const dx2 = dx * dx;
      s0 += f;
      s1 += f * dx;
      s2 += f * dx2;
      s3 += f * dx2 * dx;
      s4 += f * dx2 * dx2;
      t0 += f * y;
      t1 += f * dx * y;
      t2 += f * dx2 * y;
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
      // Uncenter: y = a0 + b0*(x - mx) + c0*(x - mx)^2
      const [a0, b0, c0] = sol;
      summary.regA = a0 - b0 * mx + c0 * mx * mx;
      summary.regB = b0 - 2 * c0 * mx;
      summary.regC = c0;
    }
    return summary;
  }

  // Linearizable regressions: transform (x, y) -> (u, v), then use centered two-pass sums
  const uv: { u: number; v: number; f: number }[] = [];
  let fn = 0;
  let su = 0;
  let sv = 0;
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
    uv.push({ u, v, f });
    fn += f;
    su += f * u;
    sv += f * v;
  }

  const meanU = su / fn;
  const meanV = sv / fn;
  let sUU = 0, sVV = 0, sUV = 0;
  for (const p of uv) {
    const du = p.u - meanU;
    const dv = p.v - meanV;
    sUU += p.f * du * du;
    sVV += p.f * dv * dv;
    sUV += p.f * du * dv;
  }

  if (Math.abs(sUU) > 1e-18) {
    const b = sUV / sUU;
    const a = meanV - b * meanU;
    const denomR = Math.sqrt(Math.max(0, sUU * sVV));
    const r = denomR > 0 ? Math.max(-1, Math.min(1, sUV / denomR)) : 0;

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

/**
 * Inverse regression estimate x̂ (and [x̂1, x̂2] for quadratic _+CX2) matching Casio STAT REG menu.
 */
export function estimateXHat(
  summary: StatSummary,
  statType: StatType,
  y: number
): number | [number, number] | null {
  const { regA: A, regB: B, regC: C } = summary;
  if (A === undefined || B === undefined) return null;
  switch (statType) {
    case 'A+BX':
      if (Math.abs(B) < 1e-15) return null;
      return (y - A) / B;
    case '_+CX2': {
      const c = C ?? 0;
      if (Math.abs(c) < 1e-15) {
        if (Math.abs(B) < 1e-15) return null;
        return (y - A) / B;
      }
      const disc = B * B - 4 * c * (A - y);
      if (disc < -1e-12) return null;
      const sd = Math.sqrt(Math.max(0, disc));
      const x1 = (-B + sd) / (2 * c);
      const x2 = (-B - sd) / (2 * c);
      return [x1, x2];
    }
    case 'LN_X':
      if (Math.abs(B) < 1e-15) return null;
      return Math.exp((y - A) / B);
    case 'E_X':
      if (Math.abs(B) < 1e-15 || A === 0 || y / A <= 0) return null;
      return Math.log(y / A) / B;
    case 'A_BX':
      if (B <= 0 || Math.abs(Math.log(B)) < 1e-15 || A === 0 || y / A <= 0) return null;
      return Math.log(y / A) / Math.log(B);
    case 'A_XB':
      if (Math.abs(B) < 1e-15 || A === 0 || y / A <= 0) return null;
      return Math.pow(y / A, 1 / B);
    case '1_X':
      if (Math.abs(y - A) < 1e-15) return null;
      return B / (y - A);
    default:
      return null;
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

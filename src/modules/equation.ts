import type { ComplexVal } from '../core/types';

export interface LinearSystemResult {
  status: 'unique' | 'infinite' | 'none';
  values?: number[];
}

export function solveLinearSystem(matrix: number[][], rhs: number[]): LinearSystemResult {
  const n = rhs.length;
  const aug = matrix.map((row, i) => [...row.slice(0, n), rhs[i]]);

  let rank = 0;
  for (let col = 0; col < n; col++) {
    let pivot = rank;
    for (let row = rank + 1; row < n; row++) {
      if (Math.abs(aug[row][col]) > Math.abs(aug[pivot][col])) pivot = row;
    }
    if (Math.abs(aug[pivot][col]) < 1e-12) continue;
    [aug[rank], aug[pivot]] = [aug[pivot], aug[rank]];
    const div = aug[rank][col];
    for (let j = col; j <= n; j++) aug[rank][j] /= div;
    for (let row = 0; row < n; row++) {
      if (row === rank) continue;
      const factor = aug[row][col];
      for (let j = col; j <= n; j++) aug[row][j] -= factor * aug[rank][j];
    }
    rank++;
  }

  for (let row = rank; row < n; row++) {
    if (Math.abs(aug[row][n]) > 1e-9) {
      return { status: 'none' };
    }
  }
  if (rank < n) {
    return { status: 'infinite' };
  }

  return {
    status: 'unique',
    values: aug.map((row) => (Math.abs(row[n]) < 1e-12 ? 0 : row[n])),
  };
}

/**
 * Solve polynomial a_0 * x^d + a_1 * x^(d-1) + ... + a_d = 0 (degree 2, 3, or 4)
 * Uses exact quadratic formula for d=2 and Durand-Kerner complex iteration for d=3,4
 */
export function solvePolynomial(coeffs: number[]): ComplexVal[] {
  // Trim leading zeros
  let c = [...coeffs];
  while (c.length > 1 && Math.abs(c[0]) < 1e-14) c.shift();
  const deg = c.length - 1;
  if (deg <= 0) return [];
  if (deg === 1) {
    const r = -c[1] / c[0];
    return [{ re: Math.abs(r) < 1e-12 ? 0 : r, im: 0 }];
  }
  if (deg === 2) {
    const [a, b, d] = c;
    const disc = b * b - 4 * a * d;
    if (disc >= 0) {
      const sd = Math.sqrt(disc);
      return [
        { re: (-b + sd) / (2 * a), im: 0 },
        { re: (-b - sd) / (2 * a), im: 0 },
      ];
    } else {
      const sd = Math.sqrt(-disc);
      return [
        { re: -b / (2 * a), im: sd / (2 * a) },
        { re: -b / (2 * a), im: -sd / (2 * a) },
      ];
    }
  }

  // Normalize to monic polynomial
  const lead = c[0];
  const m = c.map((v) => v / lead);

  const evalPoly = (z: ComplexVal): ComplexVal => {
    let re = m[0];
    let im = 0;
    for (let i = 1; i < m.length; i++) {
      const nr = re * z.re - im * z.im + m[i];
      const ni = re * z.im + im * z.re;
      re = nr;
      im = ni;
    }
    return { re, im };
  };

  // Initialize asymmetric starting roots on a circle
  const roots: ComplexVal[] = [];
  const radius = 1 + Math.max(...m.slice(1).map(Math.abs));
  for (let i = 0; i < deg; i++) {
    const angle = (2 * Math.PI * i) / deg + 0.37;
    roots.push({ re: radius * Math.cos(angle), im: radius * Math.sin(angle) });
  }

  for (let iter = 0; iter < 300; iter++) {
    let maxStep = 0;
    for (let i = 0; i < deg; i++) {
      const pz = evalPoly(roots[i]);
      let denomRe = 1;
      let denomIm = 0;
      for (let j = 0; j < deg; j++) {
        if (i === j) continue;
        const dr = roots[i].re - roots[j].re;
        const di = roots[i].im - roots[j].im;
        const nr = denomRe * dr - denomIm * di;
        const ni = denomRe * di + denomIm * dr;
        denomRe = nr;
        denomIm = ni;
      }
      const dMag2 = denomRe * denomRe + denomIm * denomIm;
      if (dMag2 < 1e-28) continue;
      const stepRe = (pz.re * denomRe + pz.im * denomIm) / dMag2;
      const stepIm = (pz.im * denomRe - pz.re * denomIm) / dMag2;
      roots[i].re -= stepRe;
      roots[i].im -= stepIm;
      maxStep = Math.max(maxStep, Math.hypot(stepRe, stepIm));
    }
    if (maxStep < 1e-12) break;
  }

  return roots.map((r) => ({
    re: Math.abs(r.re) < 1e-10 ? 0 : r.re,
    im: Math.abs(r.im) < 1e-9 ? 0 : r.im,
  }));
}

export type IneqOp = '>' | '<' | '≥' | '≤';

export function solvePolynomialInequality(coeffs: number[], op: IneqOp): string {
  const roots = solvePolynomial(coeffs);
  const realRoots = roots
    .filter((r) => Math.abs(r.im) < 1e-7)
    .map((r) => r.re)
    .sort((a, b) => a - b);

  // Deduplicate close roots
  const uniq: number[] = [];
  for (const r of realRoots) {
    if (uniq.length === 0 || Math.abs(r - uniq[uniq.length - 1]) > 1e-6) {
      uniq.push(r);
    }
  }

  const evalP = (x: number) => coeffs.reduce((acc, c) => acc * x + c, 0);
  const satisfies = (v: number) => {
    if (op === '>') return v > 1e-11;
    if (op === '<') return v < -1e-11;
    if (op === '≥') return v >= -1e-11;
    return v <= 1e-11;
  };
  const fmt = (n: number) => Number(n.toPrecision(6)).toString();
  const inclusive = op === '≥' || op === '≤';
  const lt = inclusive ? '≤' : '<';

  // Sample intervals (-inf, r0), (r0, r1), ..., (rLast, +inf)
  const points: number[] = [];
  if (uniq.length === 0) {
    return satisfies(evalP(0)) ? 'All Real Numbers' : 'No Solution';
  }
  points.push(uniq[0] - 1);
  for (let i = 0; i < uniq.length - 1; i++) {
    points.push((uniq[i] + uniq[i + 1]) / 2);
  }
  points.push(uniq[uniq.length - 1] + 1);

  const segments: string[] = [];
  for (let i = 0; i < points.length; i++) {
    if (satisfies(evalP(points[i]))) {
      if (i === 0) segments.push(`x ${lt} ${fmt(uniq[0])}`);
      else if (i === points.length - 1) segments.push(`${fmt(uniq[uniq.length - 1])} ${lt} x`);
      else segments.push(`${fmt(uniq[i - 1])} ${lt} x ${lt} ${fmt(uniq[i])}`);
    }
  }

  // Also check isolated roots when inclusive
  if (inclusive) {
    for (const r of uniq) {
      const covered = segments.some((s) => s.includes(fmt(r)));
      if (!covered) segments.push(`x = ${fmt(r)}`);
    }
  }

  if (segments.length === 0) return 'No Solution';
  if (segments.length === points.length && inclusive) return 'All Real Numbers';
  return segments.join(', ');
}

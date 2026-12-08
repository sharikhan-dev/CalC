import type { AngleUnit, MatrixData, VectorData } from '../core/types';

// ================= MATRIX OPERATIONS (up to 4x4) =================

export function matAdd(a: MatrixData, b: MatrixData): MatrixData {
  if (a.rows !== b.rows || a.cols !== b.cols) throw new Error('Dimension ERROR');
  return {
    rows: a.rows,
    cols: a.cols,
    values: a.values.map((row, r) => row.map((v, c) => v + b.values[r][c])),
  };
}

export function matSub(a: MatrixData, b: MatrixData): MatrixData {
  if (a.rows !== b.rows || a.cols !== b.cols) throw new Error('Dimension ERROR');
  return {
    rows: a.rows,
    cols: a.cols,
    values: a.values.map((row, r) => row.map((v, c) => v - b.values[r][c])),
  };
}

export function matScale(a: MatrixData, k: number): MatrixData {
  if (!Number.isFinite(k)) throw new Error('Math ERROR');
  return {
    rows: a.rows,
    cols: a.cols,
    values: a.values.map((row) =>
      row.map((v) => {
        const prod = v * k;
        return Math.abs(prod) < 1e-12 ? 0 : prod;
      })
    ),
  };
}

export function matMul(a: MatrixData, b: MatrixData): MatrixData {
  if (a.cols !== b.rows) throw new Error('Dimension ERROR');
  const values = Array.from({ length: a.rows }, (_, r) =>
    Array.from({ length: b.cols }, (_, c) => {
      let s = 0;
      for (let k = 0; k < a.cols; k++) s += a.values[r][k] * b.values[k][c];
      return Math.abs(s) < 1e-12 ? 0 : s;
    })
  );
  return { rows: a.rows, cols: b.cols, values };
}

export function matTranspose(a: MatrixData): MatrixData {
  const values = Array.from({ length: a.cols }, (_, c) =>
    Array.from({ length: a.rows }, (_, r) => a.values[r][c])
  );
  return { rows: a.cols, cols: a.rows, values };
}

export function matDet(a: MatrixData): number {
  if (a.rows !== a.cols) throw new Error('Dimension ERROR');
  const n = a.rows;
  const m = a.values.map((r) => [...r]);
  let det = 1;
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(m[r][i]) > Math.abs(m[pivot][i])) pivot = r;
    }
    if (Math.abs(m[pivot][i]) < 1e-14) return 0;
    if (pivot !== i) {
      [m[i], m[pivot]] = [m[pivot], m[i]];
      det = -det;
    }
    det *= m[i][i];
    for (let r = i + 1; r < n; r++) {
      const f = m[r][i] / m[i][i];
      for (let c = i; c < n; c++) m[r][c] -= f * m[i][c];
    }
  }
  return Math.abs(det) < 1e-12 ? 0 : det;
}

export function matInverse(a: MatrixData): MatrixData {
  if (a.rows !== a.cols) throw new Error('Dimension ERROR');
  const n = a.rows;
  const aug = a.values.map((row, r) => [
    ...row,
    ...Array.from({ length: n }, (_, c) => (r === c ? 1 : 0)),
  ]);

  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(aug[r][i]) > Math.abs(aug[pivot][i])) pivot = r;
    }
    if (Math.abs(aug[pivot][i]) < 1e-13) throw new Error('Math ERROR');
    [aug[i], aug[pivot]] = [aug[pivot], aug[i]];
    const div = aug[i][i];
    for (let c = 0; c < 2 * n; c++) aug[i][c] /= div;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = aug[r][i];
      for (let c = 0; c < 2 * n; c++) aug[r][c] -= f * aug[i][c];
    }
  }

  return {
    rows: n,
    cols: n,
    values: aug.map((row) => row.slice(n).map((v) => (Math.abs(v) < 1e-12 ? 0 : v))),
  };
}

// ================= VECTOR OPERATIONS (2D / 3D) =================

export function vctAdd(a: VectorData, b: VectorData): VectorData {
  if (a.dim !== b.dim) throw new Error('Dimension ERROR');
  return { dim: a.dim, values: a.values.map((v, i) => v + b.values[i]) };
}

export function vctSub(a: VectorData, b: VectorData): VectorData {
  if (a.dim !== b.dim) throw new Error('Dimension ERROR');
  return { dim: a.dim, values: a.values.map((v, i) => v - b.values[i]) };
}

export function vctDot(a: VectorData, b: VectorData): number {
  if (a.dim !== b.dim) throw new Error('Dimension ERROR');
  return a.values.reduce((acc, v, i) => acc + v * b.values[i], 0);
}

export function vctCross(a: VectorData, b: VectorData): VectorData {
  if (a.dim !== b.dim) throw new Error('Dimension ERROR');
  const ax = a.values[0] ?? 0, ay = a.values[1] ?? 0, az = a.values[2] ?? 0;
  const bx = b.values[0] ?? 0, by = b.values[1] ?? 0, bz = b.values[2] ?? 0;
  return {
    dim: 3,
    values: [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx],
  };
}

export function vctAbs(a: VectorData): number {
  return Math.sqrt(a.values.reduce((acc, v) => acc + v * v, 0));
}

export function vctAngle(a: VectorData, b: VectorData, unit: AngleUnit): number {
  const ma = vctAbs(a);
  const mb = vctAbs(b);
  if (ma === 0 || mb === 0) throw new Error('Math ERROR');
  const cosT = Math.max(-1, Math.min(1, vctDot(a, b) / (ma * mb)));
  const rad = Math.acos(cosT);
  if (unit === 'DEG') return (rad * 180) / Math.PI;
  if (unit === 'GRA') return (rad * 200) / Math.PI;
  return rad;
}

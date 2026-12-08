/**
 * ClassWiz FX-991CW Specialized Apps:
 * - Ratio Solver (A:B = X:D / A:B = C:X)
 * - Spreadsheet Formula Engine (A1..E45 cells with $A$1/$A1/A$1 absolute refs,
 *   =SUM, =MEAN, =MIN, =MAX, Fill Formula, Fill Value, Column 1-VAR Stats, strict Circular ERROR detection)
 * - Math Box (Dice Roll & Coin Toss probability simulation)
 */
import { computeStatistics, type StatSummary } from './stat';

export interface PeriodicElement {
  z: number;
  symbol: string;
  name: string;
  mass: number;
  category: string;
}

export const PERIODIC_ELEMENTS: PeriodicElement[] = [
  { z: 1, symbol: 'H', name: 'Hydrogen', mass: 1.008, category: 'Nonmetal' },
  { z: 2, symbol: 'He', name: 'Helium', mass: 4.0026, category: 'Noble Gas' },
  { z: 3, symbol: 'Li', name: 'Lithium', mass: 6.94, category: 'Alkali Metal' },
  { z: 4, symbol: 'Be', name: 'Beryllium', mass: 9.0122, category: 'Alkaline Earth' },
  { z: 5, symbol: 'B', name: 'Boron', mass: 10.81, category: 'Metalloid' },
  { z: 6, symbol: 'C', name: 'Carbon', mass: 12.011, category: 'Nonmetal' },
  { z: 7, symbol: 'N', name: 'Nitrogen', mass: 14.007, category: 'Nonmetal' },
  { z: 8, symbol: 'O', name: 'Oxygen', mass: 15.999, category: 'Nonmetal' },
  { z: 9, symbol: 'F', name: 'Fluorine', mass: 18.998, category: 'Halogen' },
  { z: 10, symbol: 'Ne', name: 'Neon', mass: 20.18, category: 'Noble Gas' },
  { z: 11, symbol: 'Na', name: 'Sodium', mass: 22.99, category: 'Alkali Metal' },
  { z: 12, symbol: 'Mg', name: 'Magnesium', mass: 24.305, category: 'Alkaline Earth' },
  { z: 13, symbol: 'Al', name: 'Aluminium', mass: 26.982, category: 'Post-Transition' },
  { z: 14, symbol: 'Si', name: 'Silicon', mass: 28.085, category: 'Metalloid' },
  { z: 15, symbol: 'P', name: 'Phosphorus', mass: 30.974, category: 'Nonmetal' },
  { z: 16, symbol: 'S', name: 'Sulfur', mass: 32.06, category: 'Nonmetal' },
  { z: 17, symbol: 'Cl', name: 'Chlorine', mass: 35.45, category: 'Halogen' },
  { z: 18, symbol: 'Ar', name: 'Argon', mass: 39.948, category: 'Noble Gas' },
  { z: 19, symbol: 'K', name: 'Potassium', mass: 39.098, category: 'Alkali Metal' },
  { z: 20, symbol: 'Ca', name: 'Calcium', mass: 40.078, category: 'Alkaline Earth' },
  { z: 26, symbol: 'Fe', name: 'Iron', mass: 55.845, category: 'Transition' },
  { z: 29, symbol: 'Cu', name: 'Copper', mass: 63.546, category: 'Transition' },
  { z: 47, symbol: 'Ag', name: 'Silver', mass: 107.87, category: 'Transition' },
  { z: 79, symbol: 'Au', name: 'Gold', mass: 196.97, category: 'Transition' },
];

export function solveRatio(
  mode: 'A:B=X:D' | 'A:B=C:X',
  a: number,
  b: number,
  cOrD: number
): number {
  if (mode === 'A:B=X:D') {
    if (b === 0) throw new Error('Math ERROR');
    return (a * cOrD) / b;
  } else {
    if (a === 0) throw new Error('Math ERROR');
    return (b * cOrD) / a;
  }
}

export function evalSpreadsheetCellStrict(
  ref: string,
  cells: Record<string, string>,
  visited = new Set<string>()
): number {
  const normRef = ref.replace(/\$/g, '').toUpperCase();
  if (visited.has(normRef)) throw new Error('Circular ERROR');
  visited.add(normRef);

  const raw = (cells[normRef] ?? '').trim();
  if (!raw) return 0;
  if (!raw.startsWith('=')) {
    const n = Number(raw);
    if (!Number.isFinite(n)) throw new Error('Syntax ERROR');
    return n;
  }

  let expr = raw.slice(1).toUpperCase().trim();

  // Range functions with optional $ absolute markers: SUM($A$1:$A$5), MEAN(A1:A5), MIN(A1:B3), MAX(...)
  expr = expr.replace(
    /(SUM|MEAN|MIN|MAX)\(\$?([A-E])\$?(\d+):\$?([A-E])\$?(\d+)\)/g,
    (_, fn, c1, r1, c2, r2) => {
      const vals: number[] = [];
      const colStart = c1.charCodeAt(0);
      const colEnd = c2.charCodeAt(0);
      const rowStart = parseInt(r1, 10);
      const rowEnd = parseInt(r2, 10);
      for (let c = Math.min(colStart, colEnd); c <= Math.max(colStart, colEnd); c++) {
        for (let r = Math.min(rowStart, rowEnd); r <= Math.max(rowStart, rowEnd); r++) {
          const key = `${String.fromCharCode(c)}${r}`;
          vals.push(evalSpreadsheetCellStrict(key, cells, new Set(visited)));
        }
      }
      if (vals.length === 0) return '0';
      if (fn === 'SUM') return String(vals.reduce((a, b) => a + b, 0));
      if (fn === 'MEAN') return String(vals.reduce((a, b) => a + b, 0) / vals.length);
      if (fn === 'MIN') return String(Math.min(...vals));
      if (fn === 'MAX') return String(Math.max(...vals));
      return '0';
    }
  );

  // Replace individual cell references including $A$1, $A1, A$1, A1
  expr = expr.replace(/(?<![A-Z0-9_])(\$?)([A-E])(\$?)(\d+)\b/g, (_, _dc, col, _dr, row) => {
    const v = evalSpreadsheetCellStrict(`${col}${row}`, cells, new Set(visited));
    return `(${v})`;
  });

  // Safe arithmetic evaluation (only digits, + - * / ( ) . spaces, scientific e/E)
  if (!/^[0-9+\-*/().\sEe]+$/.test(expr)) throw new Error('Syntax ERROR');
  let res: number;
  try {
    const fn = new Function(`return (${expr});`);
    res = Number(fn());
  } catch {
    throw new Error('Syntax ERROR');
  }
  if (!Number.isFinite(res)) throw new Error('Math ERROR');
  return res;
}

export function evalSpreadsheetCell(
  ref: string,
  cells: Record<string, string>,
  visited = new Set<string>()
): number {
  try {
    return evalSpreadsheetCellStrict(ref, cells, visited);
  } catch {
    return NaN;
  }
}

/**
 * ClassWiz Spreadsheet "Fill Formula" (TOOLS -> Fill Formula):
 * Copies a formula from startCell across range (startCol..endCol, startRow..endRow),
 * adjusting relative references (A1) while locking absolute references ($A$1, $A1, A$1).
 */
export function fillFormula(
  cells: Record<string, string>,
  formula: string,
  rangeStart: string,
  rangeEnd: string
): Record<string, string> {
  const m1 = /^([A-E])(\d+)$/i.exec(rangeStart.trim());
  const m2 = /^([A-E])(\d+)$/i.exec(rangeEnd.trim());
  if (!m1 || !m2) throw new Error('Range ERROR');

  const c1 = m1[1].toUpperCase().charCodeAt(0);
  const r1 = parseInt(m1[2], 10);
  const c2 = m2[1].toUpperCase().charCodeAt(0);
  const r2 = parseInt(m2[2], 10);
  const colMin = Math.min(c1, c2);
  const colMax = Math.max(c1, c2);
  const rowMin = Math.min(r1, r2);
  const rowMax = Math.max(r1, r2);
  if (rowMin < 1 || rowMax > 45) throw new Error('Range ERROR');

  const next = { ...cells };
  const baseFormula = formula.trim().startsWith('=') ? formula.trim() : `=${formula.trim()}`;

  for (let c = colMin; c <= colMax; c++) {
    for (let r = rowMin; r <= rowMax; r++) {
      const dc = c - colMin;
      const dr = r - rowMin;
      const shifted = baseFormula.replace(
        /(?<![A-Z0-9_])(\$?)([A-E])(\$?)(\d+)\b/gi,
        (_, absCol: string, colChar: string, absRow: string, rowDigits: string) => {
          const origCol = colChar.toUpperCase().charCodeAt(0);
          const origRow = parseInt(rowDigits, 10);
          const newColCode = absCol ? origCol : Math.min(69, Math.max(65, origCol + dc));
          const newRow = absRow ? origRow : Math.min(45, Math.max(1, origRow + dr));
          return `${absCol}${String.fromCharCode(newColCode)}${absRow}${newRow}`;
        }
      );
      next[`${String.fromCharCode(c)}${r}`] = shifted;
    }
  }
  return next;
}

/**
 * ClassWiz Spreadsheet "Fill Value" (TOOLS -> Fill Value):
 * Writes a constant numeric value across all cells in rangeStart:rangeEnd.
 */
export function fillValue(
  cells: Record<string, string>,
  value: string,
  rangeStart: string,
  rangeEnd: string
): Record<string, string> {
  const m1 = /^([A-E])(\d+)$/i.exec(rangeStart.trim());
  const m2 = /^([A-E])(\d+)$/i.exec(rangeEnd.trim());
  if (!m1 || !m2) throw new Error('Range ERROR');
  const c1 = m1[1].toUpperCase().charCodeAt(0);
  const r1 = parseInt(m1[2], 10);
  const c2 = m2[1].toUpperCase().charCodeAt(0);
  const r2 = parseInt(m2[2], 10);
  const rowMin = Math.min(r1, r2);
  const rowMax = Math.max(r1, r2);
  if (rowMin < 1 || rowMax > 45) throw new Error('Range ERROR');

  const next = { ...cells };
  for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
    for (let r = rowMin; r <= rowMax; r++) {
      next[`${String.fromCharCode(c)}${r}`] = value.trim();
    }
  }
  return next;
}

/**
 * ClassWiz Spreadsheet 1-VAR Statistics on a column (e.g. A1:A45).
 */
export function computeSpreadsheetColumnStats(
  cells: Record<string, string>,
  col: 'A' | 'B' | 'C' | 'D' | 'E',
  maxRow = 45
): StatSummary | null {
  const rows: { x: number; freq: number }[] = [];
  for (let r = 1; r <= maxRow; r++) {
    const key = `${col}${r}`;
    if (!cells[key]?.trim()) continue;
    const v = evalSpreadsheetCell(key, cells);
    if (Number.isFinite(v)) rows.push({ x: v, freq: 1 });
  }
  if (rows.length === 0) return null;
  return computeStatistics(rows, '1-VAR');
}

// ================= MATH BOX (Dice Roll & Coin Toss) =================

export interface DiceRollResult {
  diceCount: number;
  attempts: number;
  rolls: number[][];
  sumCounts: Record<number, number>;
  meanSum: number;
}

export function rollDice(diceCount: 1 | 2 | 3, attempts: number): DiceRollResult {
  const safeAttempts = Math.max(1, Math.min(250, Math.round(attempts)));
  const rolls: number[][] = [];
  const sumCounts: Record<number, number> = {};
  let totalSum = 0;

  for (let i = 0; i < safeAttempts; i++) {
    const one: number[] = [];
    let s = 0;
    for (let d = 0; d < diceCount; d++) {
      const face = Math.floor(Math.random() * 6) + 1;
      one.push(face);
      s += face;
    }
    rolls.push(one);
    sumCounts[s] = (sumCounts[s] ?? 0) + 1;
    totalSum += s;
  }

  return {
    diceCount,
    attempts: safeAttempts,
    rolls,
    sumCounts,
    meanSum: totalSum / safeAttempts,
  };
}

export interface CoinTossResult {
  coinsCount: number;
  attempts: number;
  headsTotal: number;
  tailsTotal: number;
  headsFreqByTrial: Record<number, number>;
}

export function tossCoins(coinsCount: 1 | 2 | 3, attempts: number): CoinTossResult {
  const safeAttempts = Math.max(1, Math.min(250, Math.round(attempts)));
  let headsTotal = 0;
  let tailsTotal = 0;
  const headsFreqByTrial: Record<number, number> = {};

  for (let i = 0; i < safeAttempts; i++) {
    let trialHeads = 0;
    for (let c = 0; c < coinsCount; c++) {
      if (Math.random() < 0.5) {
        headsTotal++;
        trialHeads++;
      } else {
        tailsTotal++;
      }
    }
    headsFreqByTrial[trialHeads] = (headsFreqByTrial[trialHeads] ?? 0) + 1;
  }

  return {
    coinsCount,
    attempts: safeAttempts,
    headsTotal,
    tailsTotal,
    headsFreqByTrial,
  };
}

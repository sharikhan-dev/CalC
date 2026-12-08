/**
 * ClassWiz FX-991CW Specialized Apps:
 * - Periodic Table (elements + atomic mass + molar mass calculator)
 * - Ratio Solver (A:B = X:D / A:B = C:X)
 * - Spreadsheet Formula Engine (A1..E10 cells with =SUM, =MEAN, =MIN, =MAX, arithmetic)
 */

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
  { z: 22, symbol: 'Ti', name: 'Titanium', mass: 47.867, category: 'Transition' },
  { z: 24, symbol: 'Cr', name: 'Chromium', mass: 51.996, category: 'Transition' },
  { z: 25, symbol: 'Mn', name: 'Manganese', mass: 54.938, category: 'Transition' },
  { z: 26, symbol: 'Fe', name: 'Iron', mass: 55.845, category: 'Transition' },
  { z: 27, symbol: 'Co', name: 'Cobalt', mass: 58.933, category: 'Transition' },
  { z: 28, symbol: 'Ni', name: 'Nickel', mass: 58.693, category: 'Transition' },
  { z: 29, symbol: 'Cu', name: 'Copper', mass: 63.546, category: 'Transition' },
  { z: 30, symbol: 'Zn', name: 'Zinc', mass: 65.38, category: 'Transition' },
  { z: 35, symbol: 'Br', name: 'Bromine', mass: 79.904, category: 'Halogen' },
  { z: 36, symbol: 'Kr', name: 'Krypton', mass: 83.798, category: 'Noble Gas' },
  { z: 47, symbol: 'Ag', name: 'Silver', mass: 107.87, category: 'Transition' },
  { z: 50, symbol: 'Sn', name: 'Tin', mass: 118.71, category: 'Post-Transition' },
  { z: 53, symbol: 'I', name: 'Iodine', mass: 126.9, category: 'Halogen' },
  { z: 54, symbol: 'Xe', name: 'Xenon', mass: 131.29, category: 'Noble Gas' },
  { z: 56, symbol: 'Ba', name: 'Barium', mass: 137.33, category: 'Alkaline Earth' },
  { z: 74, symbol: 'W', name: 'Tungsten', mass: 183.84, category: 'Transition' },
  { z: 78, symbol: 'Pt', name: 'Platinum', mass: 195.08, category: 'Transition' },
  { z: 79, symbol: 'Au', name: 'Gold', mass: 196.97, category: 'Transition' },
  { z: 80, symbol: 'Hg', name: 'Mercury', mass: 200.59, category: 'Transition' },
  { z: 82, symbol: 'Pb', name: 'Lead', mass: 207.2, category: 'Post-Transition' },
  { z: 88, symbol: 'Ra', name: 'Radium', mass: 226.0, category: 'Alkaline Earth' },
  { z: 92, symbol: 'U', name: 'Uranium', mass: 238.03, category: 'Actinide' },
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

export function evalSpreadsheetCell(
  ref: string,
  cells: Record<string, string>,
  visited = new Set<string>()
): number {
  if (visited.has(ref)) return NaN;
  visited.add(ref);
  const raw = (cells[ref] ?? '').trim();
  if (!raw) return 0;
  if (!raw.startsWith('=')) {
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }

  let expr = raw.slice(1).toUpperCase().trim();

  // Range functions: SUM(A1:A5), MEAN(A1:A5), MIN(A1:A5), MAX(A1:A5)
  expr = expr.replace(/(SUM|MEAN|MIN|MAX)\(([A-E])(\d+):([A-E])(\d+)\)/g, (_, fn, c1, r1, c2, r2) => {
    const vals: number[] = [];
    const colStart = c1.charCodeAt(0);
    const colEnd = c2.charCodeAt(0);
    const rowStart = parseInt(r1, 10);
    const rowEnd = parseInt(r2, 10);
    for (let c = Math.min(colStart, colEnd); c <= Math.max(colStart, colEnd); c++) {
      for (let r = Math.min(rowStart, rowEnd); r <= Math.max(rowStart, rowEnd); r++) {
        const key = `${String.fromCharCode(c)}${r}`;
        vals.push(evalSpreadsheetCell(key, cells, new Set(visited)));
      }
    }
    if (vals.length === 0) return '0';
    if (fn === 'SUM') return String(vals.reduce((a, b) => a + b, 0));
    if (fn === 'MEAN') return String(vals.reduce((a, b) => a + b, 0) / vals.length);
    if (fn === 'MIN') return String(Math.min(...vals));
    if (fn === 'MAX') return String(Math.max(...vals));
    return '0';
  });

  // Replace individual cell references like A1, B3
  expr = expr.replace(/\b([A-E])(\d+)\b/g, (_, col, row) => {
    const v = evalSpreadsheetCell(`${col}${row}`, cells, new Set(visited));
    return `(${Number.isFinite(v) ? v : 0})`;
  });

  // Safe arithmetic evaluation (only digits, + - * / ( ) . spaces)
  if (!/^[0-9+\-*/().\s]+$/.test(expr)) return NaN;
  try {
    const fn = new Function(`return (${expr});`);
    const res = Number(fn());
    return Number.isFinite(res) ? res : NaN;
  } catch {
    return NaN;
  }
}

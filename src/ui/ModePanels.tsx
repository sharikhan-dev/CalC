import React, { useEffect, useMemo, useState } from 'react';
import type { CalculatorState } from '../core/stateMachine';
import type { BaseMode, MatrixData, StatRow, StatType, VectorData } from '../core/types';
import { computeStatistics, estimateXHat, estimateYHat } from '../modules/stat';
import { solveLinearSystem, solvePolynomial, solvePolynomialInequality, type IneqOp } from '../modules/equation';
import { matAdd, matDet, matInverse, matMul, matScale, matSub, matTranspose, vctAbs, vctAdd, vctAngle, vctCross, vctDot, vctSub } from '../modules/matrixVector';
import { binomialCD, binomialPD, inverseNormal, normalCD, normalPD, poissonCD, poissonPD } from '../modules/distribution';
import {
  computeSpreadsheetColumnStats,
  evalSpreadsheetCellStrict,
  fillFormula,
  fillValue,
  PERIODIC_ELEMENTS,
  solveRatio,
} from '../modules/cwApps';
import { evaluateToVal } from '../engine/evaluator';
import { exprToPlainString } from '../core/tokens';

interface ModePanelProps {
  state: CalculatorState;
  onPatchState: (patch: Partial<CalculatorState>) => void;
  onAction: (action: string) => void;
}

const fmtNum = (n: number) => {
  if (!Number.isFinite(n)) return 'ERR';
  if (Math.abs(n) < 1e-11) return '0';
  return Number(n.toPrecision(6)).toString();
};

export const ModePanel: React.FC<ModePanelProps> = ({ state, onPatchState }) => {
  switch (state.mode) {
    case 'STAT':
      return <StatLcdPanel state={state} onPatchState={onPatchState} />;
    case 'TABLE':
      return <TableLcdPanel state={state} onPatchState={onPatchState} />;
    case 'EQN':
      return <EqnLcdPanel model={state.model} />;
    case 'MATRIX':
      return <MatrixLcdPanel state={state} onPatchState={onPatchState} />;
    case 'VECTOR':
      return <VectorLcdPanel state={state} onPatchState={onPatchState} />;
    case 'BASE-N':
      return <BaseNLcdBar state={state} onPatchState={onPatchState} />;
    case 'DIST':
      return <DistLcdPanel />;
    case 'SPREADSHEET':
      return <SpreadsheetLcdPanel state={state} onPatchState={onPatchState} />;
    case 'INEQ':
      return <IneqLcdPanel />;
    case 'RATIO':
      return <RatioLcdPanel />;
    case 'MATHBOX':
      return <MathBoxLcdPanel />;
    case 'PERIODIC':
      return <PeriodicLcdPanel />;
    default:
      return null;
  }
};

/* ================= STAT MODE ================= */
const STAT_TYPES: { id: StatType; label: string }[] = [
  { id: '1-VAR', label: '1-VAR' },
  { id: 'A+BX', label: 'A+BX' },
  { id: '_+CX2', label: '+CX²' },
  { id: 'LN_X', label: 'ln X' },
  { id: 'E_X', label: 'e^X' },
  { id: 'A_BX', label: 'A·B^X' },
  { id: 'A_XB', label: 'A·X^B' },
  { id: '1_X', label: '1/X' },
];

const StatLcdPanel: React.FC<{ state: CalculatorState; onPatchState: (p: Partial<CalculatorState>) => void }> = ({
  state,
  onPatchState,
}) => {
  const [tab, setTab] = useState<'DATA' | 'CALC'>('DATA');
  const [estX, setEstX] = useState('25');
  const [estY, setEstY] = useState('50');
  const summary = useMemo(() => computeStatistics(state.statRows, state.statType), [state.statRows, state.statType]);

  const updateRow = (idx: number, field: keyof StatRow, val: string) => {
    const num = parseFloat(val);
    const next = state.statRows.map((r, i) => (i === idx ? { ...r, [field]: Number.isFinite(num) ? num : 0 } : r));
    onPatchState({ statRows: next });
  };

  const addRow = () => {
    onPatchState({ statRows: [...state.statRows, { x: 0, y: 0, freq: 1 }] });
  };

  const yHat = summary ? estimateYHat(summary, state.statType, parseFloat(estX)) : null;
  const xHat = summary ? estimateXHat(summary, state.statType, parseFloat(estY)) : null;

  return (
    <div className="flex flex-col h-full text-[10px] leading-tight overflow-hidden">
      <div className="flex items-center justify-between border-b border-current/25 pb-0.5 mb-1 gap-1">
        <select
          aria-label="Statistic regression type"
          value={state.statType}
          onChange={(e) => onPatchState({ statType: e.target.value as StatType })}
          className="bg-transparent font-bold text-[10px] border border-current/35 rounded px-1 py-0 focus:outline-none"
        >
          {STAT_TYPES.map((t) => (
            <option key={t.id} value={t.id} className="bg-[#c8d1b4] text-[#1b1f16]">
              {t.label}
            </option>
          ))}
        </select>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setTab('DATA')}
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${tab === 'DATA' ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
          >
            DATA
          </button>
          <button
            type="button"
            onClick={() => setTab('CALC')}
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${tab === 'CALC' ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
          >
            STAT
          </button>
        </div>
      </div>

      {tab === 'DATA' ? (
        <div className="flex-1 overflow-y-auto pr-0.5 space-y-0.5">
          <div className="grid grid-cols-4 gap-1 font-bold opacity-75 text-[9px]">
            <span>#</span>
            <span>X</span>
            <span>{state.statType === '1-VAR' ? 'FREQ' : 'Y'}</span>
            <span />
          </div>
          {state.statRows.map((r, i) => (
            <div key={i} className="grid grid-cols-4 gap-1 items-center">
              <span className="opacity-65">{i + 1}</span>
              <input
                type="number"
                value={r.x}
                onChange={(e) => updateRow(i, 'x', e.target.value)}
                className="w-full bg-current/5 border border-current/25 rounded px-1 py-0 text-[10px] font-mono tabular-nums"
              />
              {state.statType === '1-VAR' ? (
                <input
                  type="number"
                  value={r.freq}
                  onChange={(e) => updateRow(i, 'freq', e.target.value)}
                  className="w-full bg-current/5 border border-current/25 rounded px-1 py-0 text-[10px] font-mono tabular-nums"
                />
              ) : (
                <input
                  type="number"
                  value={r.y ?? 0}
                  onChange={(e) => updateRow(i, 'y', e.target.value)}
                  className="w-full bg-current/5 border border-current/25 rounded px-1 py-0 text-[10px] font-mono tabular-nums"
                />
              )}
              <button
                type="button"
                onClick={() => onPatchState({ statRows: state.statRows.filter((_, idx) => idx !== i) })}
                className="text-[9px] opacity-60 hover:opacity-100 text-right pr-1"
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={addRow}
            className="w-full mt-0.5 border border-dashed border-current/40 rounded text-[9px] py-0.5 font-semibold hover:bg-current/10"
          >
            + Add Row
          </button>
        </div>
      ) : summary ? (
        <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[9.5px] tabular-nums">
          <div>n = {fmtNum(summary.n)}</div>
          <div>x̄ = {fmtNum(summary.meanX)}</div>
          <div>Σx = {fmtNum(summary.sumX)}</div>
          <div>Σx² = {fmtNum(summary.sumX2)}</div>
          <div>σx = {fmtNum(summary.sigmaX)}</div>
          <div>sx = {fmtNum(summary.sX)}</div>
          <div>Med = {fmtNum(summary.med)}</div>
          <div>Q1/Q3 = {fmtNum(summary.q1)}/{fmtNum(summary.q3)}</div>
          {summary.regA !== undefined && (
            <>
              <div className="font-bold">A = {fmtNum(summary.regA)}</div>
              <div className="font-bold">B = {fmtNum(summary.regB ?? 0)}</div>
              {summary.regC !== undefined && <div className="font-bold">C = {fmtNum(summary.regC)}</div>}
              {summary.regR !== undefined && <div>r = {fmtNum(summary.regR)}</div>}
              <div className="col-span-2 flex items-center gap-1 pt-0.5 border-t border-current/20 flex-wrap">
                <span>ŷ(</span>
                <input
                  type="number"
                  value={estX}
                  onChange={(e) => setEstX(e.target.value)}
                  className="w-10 bg-current/10 border border-current/30 rounded px-1 text-[9px]"
                />
                <span>)={yHat !== null ? fmtNum(yHat) : 'ERR'}</span>
                <span className="ml-1">x̂(</span>
                <input
                  type="number"
                  value={estY}
                  onChange={(e) => setEstY(e.target.value)}
                  className="w-10 bg-current/10 border border-current/30 rounded px-1 text-[9px]"
                />
                <span>
                  )=
                  {xHat === null
                    ? 'ERR'
                    : Array.isArray(xHat)
                    ? `${fmtNum(xHat[0])},${fmtNum(xHat[1])}`
                    : fmtNum(xHat)}
                </span>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="opacity-70 text-center py-3">Enter data rows</div>
      )}
    </div>
  );
};

/* ================= TABLE MODE ================= */
const TableLcdPanel: React.FC<{ state: CalculatorState; onPatchState: (p: Partial<CalculatorState>) => void }> = ({
  state,
  onPatchState,
}) => {
  const activeExpr = state.expr.length > 0 ? state.expr : state.tableExpr;
  const tableCalc = useMemo(() => {
    const step = state.tableStep;
    if (!Number.isFinite(step) || step <= 0 || state.tableEnd < state.tableStart) {
      return { error: 'Range ERROR' as const, rows: [] as { x: number; fx: string }[] };
    }
    const maxRows = state.model === '991cw' ? 45 : 30;
    const expectedCount = Math.floor((state.tableEnd - state.tableStart) / step + 1e-9) + 1;
    if (expectedCount > maxRows) {
      return { error: 'Range ERROR' as const, maxRows, rows: [] as { x: number; fx: string }[] };
    }
    const out: { x: number; fx: string }[] = [];
    for (let i = 0; i < expectedCount; i++) {
      const x = Number((state.tableStart + i * step).toPrecision(12));
      try {
        const val = evaluateToVal(activeExpr, {
          angleUnit: state.setup.angleUnit,
          mode: 'COMP',
          baseMode: 'DEC',
          setup: state.setup,
          ans: state.ans,
          preAns: state.preAns,
          vars: { ...state.vars, X: x },
        });
        out.push({ x, fx: fmtNum(val.re) });
      } catch {
        out.push({ x, fx: 'ERR' });
      }
    }
    return { error: null, rows: out };
  }, [activeExpr, state.tableStart, state.tableEnd, state.tableStep, state.setup, state.ans, state.preAns, state.vars]);
  const rows = tableCalc.rows;

  return (
    <div className="flex flex-col h-full text-[9.5px] overflow-hidden">
      <div className="flex items-center justify-between gap-1 border-b border-current/25 pb-0.5 mb-1">
        <span className="font-bold truncate">f(X) = {exprToPlainString(activeExpr) || 'X²'}</span>
        <div className="flex items-center gap-1 shrink-0">
          <label className="flex items-center gap-0.5">
            S:
            <input
              type="number"
              value={state.tableStart}
              onChange={(e) => onPatchState({ tableStart: parseFloat(e.target.value) || 0 })}
              className="w-8 bg-current/10 border border-current/30 rounded px-0.5 text-[9px] font-mono"
            />
          </label>
          <label className="flex items-center gap-0.5">
            E:
            <input
              type="number"
              value={state.tableEnd}
              onChange={(e) => onPatchState({ tableEnd: parseFloat(e.target.value) || 5 })}
              className="w-8 bg-current/10 border border-current/30 rounded px-0.5 text-[9px] font-mono"
            />
          </label>
          <label className="flex items-center gap-0.5">
            Δ:
            <input
              type="number"
              value={state.tableStep}
              onChange={(e) => onPatchState({ tableStep: Math.max(0.1, parseFloat(e.target.value) || 1) })}
              className="w-8 bg-current/10 border border-current/30 rounded px-0.5 text-[9px] font-mono"
            />
          </label>
        </div>
      </div>
      {tableCalc.error ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center">
          <div className="text-[13px] font-bold">{tableCalc.error}</div>
          <div className="text-[8.5px] opacity-80 mt-1">
            Max {state.model === '991cw' ? 45 : 30} rows (Start ≤ End, Δ &gt; 0)
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto font-mono tabular-nums">
          <div className="grid grid-cols-3 border-b border-current/25 font-bold text-[9px]">
            <span>#</span>
            <span>X</span>
            <span className="text-right">f(X)</span>
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-3 border-b border-current/10 py-[1px]">
              <span className="opacity-60">{i + 1}</span>
              <span>{fmtNum(r.x)}</span>
              <span className="text-right font-semibold">{r.fx}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ================= EQN MODE ================= */
const EqnLcdPanel: React.FC<{ model: string }> = ({ model }) => {
  const maxOrder = model === '991cw' ? 4 : 3;
  const [kind, setKind] = useState<'SIMUL' | 'POLY'>('POLY');
  const [order, setOrder] = useState<number>(2);
  const [polyCoeffs, setPolyCoeffs] = useState<number[]>([1, -3, 2, 0, 0]);
  const [simMat, setSimMat] = useState<number[][]>([
    [2, 1, 0, 0],
    [1, -1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ]);
  const [simRhs, setSimRhs] = useState<number[]>([5, 1, 0, 0]);

  const polyRoots = useMemo(() => {
    if (kind !== 'POLY') return [];
    return solvePolynomial(polyCoeffs.slice(0, order + 1));
  }, [kind, polyCoeffs, order]);

  const simSol = useMemo(() => {
    if (kind !== 'SIMUL') return null;
    const m = simMat.slice(0, order).map((r) => r.slice(0, order));
    const b = simRhs.slice(0, order);
    return solveLinearSystem(m, b);
  }, [kind, simMat, simRhs, order]);

  const varNames = ['x', 'y', 'z', 't'];
  const polyLabels = ['a', 'b', 'c', 'd', 'e'];

  return (
    <div className="flex flex-col h-full text-[9.5px] overflow-hidden">
      <div className="flex items-center justify-between gap-1 border-b border-current/25 pb-0.5 mb-1">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setKind('POLY')}
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${kind === 'POLY' ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
          >
            POLY
          </button>
          <button
            type="button"
            onClick={() => setKind('SIMUL')}
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${kind === 'SIMUL' ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
          >
            SIMUL
          </button>
        </div>
        <div className="flex items-center gap-1">
          <span>{kind === 'POLY' ? 'Deg:' : 'Unk:'}</span>
          {[2, 3, ...(maxOrder === 4 ? [4] : [])].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setOrder(n)}
              className={`w-4 h-4 rounded text-[9px] font-bold ${order === n ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {kind === 'POLY' ? (
        <div className="flex-1 flex flex-col justify-between overflow-y-auto">
          <div className="grid grid-cols-5 gap-1">
            {Array.from({ length: order + 1 }).map((_, idx) => (
              <label key={idx} className="flex flex-col text-[8.5px]">
                <span className="opacity-70">{polyLabels[idx]}x^{order - idx}</span>
                <input
                  type="number"
                  value={polyCoeffs[idx]}
                  onChange={(e) => {
                    const next = [...polyCoeffs];
                    next[idx] = parseFloat(e.target.value) || 0;
                    setPolyCoeffs(next);
                  }}
                  className="bg-current/10 border border-current/30 rounded px-1 py-0.5 font-mono text-[9.5px]"
                />
              </label>
            ))}
          </div>
          <div className="mt-1 pt-1 border-t border-current/25 font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-0.5">
            {polyRoots.map((r, i) => (
              <span key={i} className="font-bold">
                x{i + 1} = {fmtNum(r.re)}
                {Math.abs(r.im) > 1e-8 ? `${r.im > 0 ? '+' : '−'}${fmtNum(Math.abs(r.im))}i` : ''}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between overflow-y-auto">
          <div className="space-y-0.5">
            {Array.from({ length: order }).map((_, r) => (
              <div key={r} className="flex items-center gap-0.5">
                {Array.from({ length: order }).map((__, c) => (
                  <input
                    key={c}
                    type="number"
                    value={simMat[r][c]}
                    onChange={(e) => {
                      const next = simMat.map((row) => [...row]);
                      next[r][c] = parseFloat(e.target.value) || 0;
                      setSimMat(next);
                    }}
                    className="w-9 bg-current/10 border border-current/30 rounded px-1 text-[9px] font-mono"
                  />
                ))}
                <span className="font-bold">=</span>
                <input
                  type="number"
                  value={simRhs[r]}
                  onChange={(e) => {
                    const next = [...simRhs];
                    next[r] = parseFloat(e.target.value) || 0;
                    setSimRhs(next);
                  }}
                  className="w-9 bg-current/10 border border-current/30 rounded px-1 text-[9px] font-mono"
                />
              </div>
            ))}
          </div>
          <div className="mt-1 pt-1 border-t border-current/25 font-mono font-bold flex flex-wrap gap-x-3">
            {simSol?.status === 'unique' &&
              simSol.values?.map((v, i) => (
                <span key={i}>
                  {varNames[i]} = {fmtNum(v)}
                </span>
              ))}
            {simSol?.status === 'infinite' && <span>Infinite Solutions</span>}
            {simSol?.status === 'none' && <span>No Solution</span>}
          </div>
        </div>
      )}
    </div>
  );
};

/* ================= MATRIX MODE ================= */
const MatrixLcdPanel: React.FC<{ state: CalculatorState; onPatchState: (p: Partial<CalculatorState>) => void }> = ({
  state,
  onPatchState,
}) => {
  const isCW = state.model === '991cw';
  const matKeys = isCW ? (['MatA', 'MatB', 'MatC', 'MatD'] as const) : (['MatA', 'MatB', 'MatC'] as const);
  const [selected, setSelected] = useState<'MatA' | 'MatB' | 'MatC' | 'MatD'>('MatA');
  const [scalarK, setScalarK] = useState('2');
  const [opResult, setOpResult] = useState<string | null>(null);
  const mat = state.matrices[selected];

  const setDim = (rows: number, cols: number) => {
    const values = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => mat.values[r]?.[c] ?? (r === c ? 1 : 0))
    );
    onPatchState({
      matrices: { ...state.matrices, [selected]: { rows, cols, values } },
    });
  };

  const setCell = (r: number, c: number, v: string) => {
    const nextVals = mat.values.map((row) => [...row]);
    nextVals[r][c] = parseFloat(v) || 0;
    onPatchState({
      matrices: { ...state.matrices, [selected]: { ...mat, values: nextVals } },
    });
  };

  const runOp = (op: 'ADD' | 'SUB' | 'MUL' | 'SCALE' | 'DET' | 'TRN' | 'INV') => {
    try {
      const A = state.matrices.MatA;
      const B = state.matrices.MatB;
      if (op === 'DET') {
        setOpResult(`det(${selected}) = ${fmtNum(matDet(mat))}`);
        return;
      }
      let out: MatrixData;
      if (op === 'ADD') out = matAdd(A, B);
      else if (op === 'SUB') out = matSub(A, B);
      else if (op === 'MUL') out = matMul(A, B);
      else if (op === 'SCALE') out = matScale(mat, parseFloat(scalarK) || 0);
      else if (op === 'TRN') out = matTranspose(mat);
      else out = matInverse(mat);

      onPatchState({ matrices: { ...state.matrices, MatAns: out } });
      setOpResult(out.values.map((row) => `[${row.map(fmtNum).join(', ')}]`).join(' '));
    } catch (e) {
      setOpResult(e instanceof Error ? e.message : 'Math ERROR');
    }
  };

  const dimChoices: [number, number][] = isCW
    ? [[2, 2], [2, 3], [3, 3], [4, 4]]
    : [[2, 2], [2, 3], [3, 2], [3, 3]];

  return (
    <div className="flex flex-col h-full text-[9px] overflow-hidden">
      <div className="flex items-center justify-between border-b border-current/25 pb-0.5 mb-1">
        <div className="flex gap-0.5">
          {matKeys.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setSelected(m)}
              className={`px-1 py-0.5 rounded font-bold ${selected === m ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="flex gap-0.5">
          {dimChoices.map(([r, c]) => (
            <button
              key={`${r}x${c}`}
              type="button"
              onClick={() => setDim(r, c)}
              className={`px-1 rounded text-[8px] ${mat.rows === r && mat.cols === c ? 'bg-current text-[var(--calc-lcd-bg)] font-bold' : 'border border-current/30'}`}
            >
              {r}×{c}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-2 flex-1 items-center overflow-auto">
        <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${mat.cols}, minmax(0, 1fr))` }}>
          {mat.values.map((row, r) =>
            row.map((val, c) => (
              <input
                key={`${r}-${c}`}
                type="number"
                value={val}
                onChange={(e) => setCell(r, c, e.target.value)}
                className="w-8 bg-current/10 border border-current/30 rounded px-0.5 py-0.5 font-mono text-center text-[9px]"
              />
            ))
          )}
        </div>
        <div className="flex flex-wrap gap-0.5 flex-1 items-center">
          {(['ADD', 'SUB', 'MUL', 'DET', 'TRN', 'INV'] as const).map((op) => (
            <button
              key={op}
              type="button"
              onClick={() => runOp(op)}
              className="px-1.5 py-0.5 border border-current/40 rounded font-bold hover:bg-current/15"
            >
              {op === 'ADD' ? 'A+B' : op === 'SUB' ? 'A−B' : op === 'MUL' ? 'A×B' : op === 'INV' ? 'M⁻¹' : op}
            </button>
          ))}
          <div className="flex items-center gap-0.5">
            <input
              type="number"
              value={scalarK}
              onChange={(e) => setScalarK(e.target.value)}
              className="w-7 bg-current/10 border border-current/30 rounded px-0.5 text-[8.5px] font-mono"
            />
            <button
              type="button"
              onClick={() => runOp('SCALE')}
              className="px-1 py-0.5 border border-current/40 rounded font-bold hover:bg-current/15"
            >
              k×M
            </button>
          </div>
        </div>
      </div>
      {opResult && (
        <div className="border-t border-current/25 pt-0.5 font-mono font-bold truncate" title={opResult}>
          {opResult}
        </div>
      )}
    </div>
  );
};

/* ================= VECTOR MODE ================= */
const VectorLcdPanel: React.FC<{ state: CalculatorState; onPatchState: (p: Partial<CalculatorState>) => void }> = ({
  state,
  onPatchState,
}) => {
  const vctKeys = state.model === '991cw' ? (['VctA', 'VctB', 'VctC', 'VctD'] as const) : (['VctA', 'VctB', 'VctC'] as const);
  const [selected, setSelected] = useState<'VctA' | 'VctB' | 'VctC' | 'VctD'>('VctA');
  const [res, setRes] = useState<string | null>(null);
  const vct = state.vectors[selected];

  const updateVal = (idx: number, val: string) => {
    const next = [...vct.values];
    next[idx] = parseFloat(val) || 0;
    onPatchState({ vectors: { ...state.vectors, [selected]: { ...vct, values: next } } });
  };

  const runOp = (op: 'ADD' | 'SUB' | 'DOT' | 'CROSS' | 'ABS' | 'ANGLE') => {
    try {
      const A = state.vectors.VctA;
      const B = state.vectors.VctB;
      if (op === 'DOT') setRes(`A·B = ${fmtNum(vctDot(A, B))}`);
      else if (op === 'ABS') setRes(`|${selected}| = ${fmtNum(vctAbs(vct))}`);
      else if (op === 'ANGLE') setRes(`∠(A,B) = ${fmtNum(vctAngle(A, B, state.setup.angleUnit))} ${state.setup.angleUnit}`);
      else {
        const out: VectorData = op === 'ADD' ? vctAdd(A, B) : op === 'SUB' ? vctSub(A, B) : vctCross(A, B);
        onPatchState({ vectors: { ...state.vectors, VctAns: out } });
        setRes(`[${out.values.map(fmtNum).join(', ')}]`);
      }
    } catch (e) {
      setRes(e instanceof Error ? e.message : 'Math ERROR');
    }
  };

  return (
    <div className="flex flex-col h-full text-[9px] justify-between">
      <div className="flex items-center justify-between border-b border-current/25 pb-0.5">
        <div className="flex gap-0.5 items-center">
          {vctKeys.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setSelected(k)}
              className={`px-1 py-0.5 rounded font-bold ${selected === k ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
            >
              {k}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              const nextDim: 2 | 3 = vct.dim === 3 ? 2 : 3;
              const nextVals = nextDim === 2 ? vct.values.slice(0, 2) : [vct.values[0] ?? 0, vct.values[1] ?? 0, vct.values[2] ?? 0];
              onPatchState({ vectors: { ...state.vectors, [selected]: { dim: nextDim, values: nextVals } } });
            }}
            className="px-1 py-0.5 rounded border border-current/40 text-[8px] font-bold"
          >
            {vct.dim}D
          </button>
        </div>
        <div className="flex gap-1 items-center font-mono">
          {(['x', 'y', 'z'] as const).slice(0, vct.dim).map((axis, idx) => (
            <label key={axis} className="flex items-center gap-0.5">
              <span>{axis}:</span>
              <input
                type="number"
                value={vct.values[idx] ?? 0}
                onChange={(e) => updateVal(idx, e.target.value)}
                className="w-8 bg-current/10 border border-current/30 rounded px-0.5 text-[9px]"
              />
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1 my-1">
        {(['ADD', 'SUB', 'DOT', 'CROSS', 'ABS', 'ANGLE'] as const).map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => runOp(op)}
            className="px-1.5 py-0.5 border border-current/40 rounded font-bold hover:bg-current/15"
          >
            {op === 'ADD' ? 'A+B' : op === 'SUB' ? 'A−B' : op === 'DOT' ? 'A·B' : op === 'CROSS' ? 'A×B' : op === 'ABS' ? 'Abs' : 'Angle'}
          </button>
        ))}
      </div>
      <div className="border-t border-current/25 pt-0.5 font-mono font-bold text-[10.5px]">
        {res ?? 'Select operation above'}
      </div>
    </div>
  );
};

/* ================= BASE-N QUICK BAR ================= */
const BaseNLcdBar: React.FC<{ state: CalculatorState; onPatchState: (p: Partial<CalculatorState>) => void }> = ({
  state,
  onPatchState,
}) => (
  <div className="flex items-center justify-between text-[8.5px] border-b border-current/20 pb-0.5 mb-0.5">
    <div className="flex gap-1">
      {(['DEC', 'HEX', 'BIN', 'OCT'] as BaseMode[]).map((b) => (
        <button
          key={b}
          type="button"
          onClick={() => onPatchState({ baseMode: b, result: state.result ? { ...state.result, baseMode: b } : null })}
          className={`px-1.5 py-0.2 rounded font-bold ${state.baseMode === b ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
        >
          {b}
        </button>
      ))}
    </div>
    <span className="opacity-70 font-mono">
      {state.baseMode === 'BIN' ? '16-bit BIN' : '32-bit Signed'}
    </span>
  </div>
);

/* ================= CLASSWIZ DIST ================= */
const DistLcdPanel: React.FC = () => {
  const [distType, setDistType] = useState<'NPD' | 'NCD' | 'INVN' | 'BPD' | 'BCD' | 'PPD' | 'PCD'>('NCD');
  const [p1, setP1] = useState('-1');
  const [p2, setP2] = useState('1');
  const [p3, setP3] = useState('1');
  const [p4, setP4] = useState('0');

  const computed = useMemo(() => {
    try {
      const a = parseFloat(p1), b = parseFloat(p2), c = parseFloat(p3), d = parseFloat(p4);
      if (distType === 'NPD') return normalPD(a, b, c);
      if (distType === 'NCD') return normalCD(a, b, c, d);
      if (distType === 'INVN') return inverseNormal(a, b, c);
      if (distType === 'BPD') return binomialPD(Math.round(a), Math.round(b), c);
      if (distType === 'BCD') return binomialCD(Math.round(a), Math.round(b), c);
      if (distType === 'PPD') return poissonPD(Math.round(a), b);
      return poissonCD(Math.round(a), b);
    } catch {
      return NaN;
    }
  }, [distType, p1, p2, p3, p4]);

  const labels =
    distType === 'NCD'
      ? ['Lower', 'Upper', 'σ', 'μ']
      : distType === 'NPD'
      ? ['x', 'σ', 'μ']
      : distType === 'INVN'
      ? ['Area', 'σ', 'μ']
      : distType === 'BPD' || distType === 'BCD'
      ? ['x', 'N', 'p']
      : ['x', 'λ'];

  const setters = [setP1, setP2, setP3, setP4];
  const vals = [p1, p2, p3, p4];

  return (
    <div className="flex flex-col h-full text-[9px] justify-between">
      <div className="flex items-center justify-between border-b border-current/25 pb-0.5">
        <span className="font-bold">DISTRIBUTION</span>
        <select
          value={distType}
          onChange={(e) => {
            const next = e.target.value as typeof distType;
            setDistType(next);
            if (next === 'INVN') { setP1('0.95'); setP2('1'); setP3('0'); }
            else if (next === 'BPD' || next === 'BCD') { setP1('3'); setP2('10'); setP3('0.5'); }
            else if (next === 'PPD' || next === 'PCD') { setP1('2'); setP2('3'); }
            else if (next === 'NPD') { setP1('0'); setP2('1'); setP3('0'); }
            else { setP1('-1'); setP2('1'); setP3('1'); setP4('0'); }
          }}
          className="bg-transparent border border-current/35 rounded px-1 font-bold text-[9px]"
        >
          <option value="NPD">Normal PD</option>
          <option value="NCD">Normal CD</option>
          <option value="INVN">Inverse Normal</option>
          <option value="BPD">Binomial PD</option>
          <option value="BCD">Binomial CD</option>
          <option value="PPD">Poisson PD</option>
          <option value="PCD">Poisson CD</option>
        </select>
      </div>
      <div className="grid grid-cols-4 gap-1 my-1">
        {labels.map((lbl, idx) => (
          <label key={lbl} className="flex flex-col">
            <span className="opacity-70 text-[8.5px]">{lbl}</span>
            <input
              type="number"
              step="any"
              value={vals[idx]}
              onChange={(e) => setters[idx](e.target.value)}
              className="bg-current/10 border border-current/30 rounded px-1 py-0.5 font-mono text-[9.5px]"
            />
          </label>
        ))}
      </div>
      <div className="border-t border-current/25 pt-0.5 font-mono font-bold text-[11px] text-right">
        p = {Number.isFinite(computed) ? computed.toPrecision(8) : 'Math ERROR'}
      </div>
    </div>
  );
};

/* ================= CLASSWIZ SPREADSHEET ================= */
const SpreadsheetLcdPanel: React.FC<{ state: CalculatorState; onPatchState: (p: Partial<CalculatorState>) => void }> = ({
  state,
  onPatchState,
}) => {
  const [activeCell, setActiveCell] = useState('A1');
  const [sheetInfo, setSheetInfo] = useState<string | null>(null);
  const cols = ['A', 'B', 'C', 'D', 'E'] as const;
  const rows = [1, 2, 3, 4, 5];

  const appAction = state.cwUi?.cwAppAction;
  useEffect(() => {
    if (!appAction || appAction.app !== 'SPREADSHEET') return;
    if (appAction.command === 'CLEAR') {
      onPatchState({ spreadsheet: {} });
      setSheetInfo('Cleared');
    } else if (appAction.command === 'FILL_FORMULA') {
      const formula = state.spreadsheet[activeCell] || '=A1*2';
      const col = activeCell[0];
      try {
        const next = fillFormula(state.spreadsheet, formula, `${col}1`, `${col}5`);
        onPatchState({ spreadsheet: next });
        setSheetInfo(`Filled ${col}1:${col}5`);
      } catch (e) {
        setSheetInfo(e instanceof Error ? e.message : 'Range ERROR');
      }
    } else if (appAction.command === 'FILL_VALUE') {
      const val = state.spreadsheet[activeCell] || '0';
      const col = activeCell[0];
      try {
        const next = fillValue(state.spreadsheet, val, `${col}1`, `${col}5`);
        onPatchState({ spreadsheet: next });
        setSheetInfo(`Filled ${val} in ${col}1:${col}5`);
      } catch (e) {
        setSheetInfo(e instanceof Error ? e.message : 'Range ERROR');
      }
    } else if (appAction.command === 'COL_STATS') {
      const col = activeCell[0] as 'A' | 'B' | 'C' | 'D' | 'E';
      const st = computeSpreadsheetColumnStats(state.spreadsheet, col);
      setSheetInfo(st ? `${col}: n=${st.n} x̄=${fmtNum(st.meanX)} Σ=${fmtNum(st.sumX)}` : `${col}: no data`);
    } else if (appAction.command.startsWith('INSERT_')) {
      const fn = appAction.command.slice('INSERT_'.length);
      onPatchState({ spreadsheet: { ...state.spreadsheet, [activeCell]: `=${fn}(A1:A5)` } });
    }
  }, [appAction?.nonce]);

  return (
    <div className="flex flex-col h-full text-[9px] overflow-hidden">
      <div className="flex items-center gap-1 border-b border-current/25 pb-0.5 mb-0.5">
        <span className="font-bold w-6">{activeCell}</span>
        <input
          type="text"
          value={state.spreadsheet[activeCell] ?? ''}
          onChange={(e) =>
            onPatchState({ spreadsheet: { ...state.spreadsheet, [activeCell]: e.target.value } })
          }
          placeholder="Value or =SUM($A$1:$A$3)"
          className="flex-1 bg-current/10 border border-current/30 rounded px-1 py-0 font-mono text-[9.5px]"
        />
      </div>
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse font-mono text-[8.5px] tabular-nums">
          <thead>
            <tr className="border-b border-current/25">
              <th className="w-4 text-left opacity-60"></th>
              {cols.map((c) => (
                <th key={c} className="text-center font-bold border-l border-current/15">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r} className="border-b border-current/15">
                <td className="opacity-60 font-bold">{r}</td>
                {cols.map((c) => {
                  const ref = `${c}${r}`;
                  let display = '';
                  if (state.spreadsheet[ref]) {
                    try {
                      display = fmtNum(evalSpreadsheetCellStrict(ref, state.spreadsheet));
                    } catch (e) {
                      display = e instanceof Error && e.message === 'Circular ERROR' ? 'CIRC!' : 'ERR';
                    }
                  }
                  return (
                    <td
                      key={ref}
                      onClick={() => setActiveCell(ref)}
                      className={`border-l border-current/15 px-1 text-right cursor-pointer ${
                        activeCell === ref ? 'bg-current text-[var(--calc-lcd-bg)] font-bold' : ''
                      }`}
                    >
                      {display}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sheetInfo && (
        <div className="border-t border-current/20 pt-0.5 text-[8px] font-mono truncate opacity-85">
          {sheetInfo}
        </div>
      )}
    </div>
  );
};

/* ================= CLASSWIZ INEQUALITY ================= */
const IneqLcdPanel: React.FC = () => {
  const [op, setOp] = useState<IneqOp>('>');
  const [coeffs, setCoeffs] = useState([1, -5, 6]);
  const sol = useMemo(() => solvePolynomialInequality(coeffs, op), [coeffs, op]);

  return (
    <div className="flex flex-col h-full text-[9.5px] justify-between">
      <div className="flex items-center justify-between border-b border-current/25 pb-0.5">
        <span className="font-bold">ax² + bx + c {op} 0</span>
        <div className="flex gap-0.5">
          {(['>', '<', '≥', '≤'] as IneqOp[]).map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setOp(o)}
              className={`px-1.5 rounded font-bold ${op === o ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
            >
              {o}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5 my-1">
        {['a', 'b', 'c'].map((lbl, i) => (
          <label key={lbl} className="flex items-center gap-1">
            <span>{lbl}=</span>
            <input
              type="number"
              value={coeffs[i]}
              onChange={(e) => {
                const next = [...coeffs];
                next[i] = parseFloat(e.target.value) || 0;
                setCoeffs(next);
              }}
              className="w-full bg-current/10 border border-current/30 rounded px-1 font-mono"
            />
          </label>
        ))}
      </div>
      <div className="border-t border-current/25 pt-1 font-mono font-bold text-[10.5px] text-right">
        {sol}
      </div>
    </div>
  );
};

/* ================= CLASSWIZ RATIO ================= */
const RatioLcdPanel: React.FC = () => {
  const [mode, setMode] = useState<'A:B=X:D' | 'A:B=C:X'>('A:B=X:D');
  const [a, setA] = useState(3);
  const [b, setB] = useState(4);
  const [cd, setCd] = useState(20);
  const x = useMemo(() => {
    try { return solveRatio(mode, a, b, cd); } catch { return NaN; }
  }, [mode, a, b, cd]);

  return (
    <div className="flex flex-col h-full text-[9.5px] justify-between">
      <div className="flex items-center justify-between border-b border-current/25 pb-0.5">
        <span className="font-bold">RATIO</span>
        <div className="flex gap-1">
          {(['A:B=X:D', 'A:B=C:X'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-1 rounded text-[8.5px] font-bold ${mode === m ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5 my-1">
        <label className="flex items-center gap-1">A:<input type="number" value={a} onChange={(e) => setA(parseFloat(e.target.value) || 0)} className="w-full bg-current/10 border border-current/30 rounded px-1 font-mono" /></label>
        <label className="flex items-center gap-1">B:<input type="number" value={b} onChange={(e) => setB(parseFloat(e.target.value) || 0)} className="w-full bg-current/10 border border-current/30 rounded px-1 font-mono" /></label>
        <label className="flex items-center gap-1">{mode === 'A:B=X:D' ? 'D:' : 'C:'}<input type="number" value={cd} onChange={(e) => setCd(parseFloat(e.target.value) || 0)} className="w-full bg-current/10 border border-current/30 rounded px-1 font-mono" /></label>
      </div>
      <div className="border-t border-current/25 pt-1 font-mono font-bold text-[11px] text-right">
        X = {fmtNum(x)}
      </div>
    </div>
  );
};

/* ================= CLASSWIZ MATH BOX ================= */
const MathBoxLcdPanel: React.FC = () => {
  const [tool, setTool] = useState<'DICE' | 'COIN'>('DICE');
  const [lastRoll, setLastRoll] = useState<string>('Press Roll');
  const [tally, setTally] = useState<Record<string, number>>({});

  const roll = () => {
    if (tool === 'DICE') {
      const d1 = Math.floor(Math.random() * 6) + 1;
      const d2 = Math.floor(Math.random() * 6) + 1;
      const sum = String(d1 + d2);
      setLastRoll(`[${d1}] + [${d2}] = ${sum}`);
      setTally((prev) => ({ ...prev, [sum]: (prev[sum] ?? 0) + 1 }));
    } else {
      const side = Math.random() < 0.5 ? 'Heads' : 'Tails';
      setLastRoll(side);
      setTally((prev) => ({ ...prev, [side]: (prev[side] ?? 0) + 1 }));
    }
  };

  return (
    <div className="flex flex-col h-full text-[9.5px] justify-between">
      <div className="flex items-center justify-between border-b border-current/25 pb-0.5">
        <span className="font-bold">MATH BOX</span>
        <div className="flex gap-1">
          {(['DICE', 'COIN'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setTool(t); setTally({}); setLastRoll('Ready'); }}
              className={`px-1.5 rounded text-[8.5px] font-bold ${tool === t ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between my-1">
        <span className="font-mono font-bold text-[12px]">{lastRoll}</span>
        <button
          type="button"
          onClick={roll}
          className="px-2.5 py-1 rounded bg-current text-[var(--calc-lcd-bg)] font-bold text-[9.5px]"
        >
          {tool === 'DICE' ? 'Roll 2d6' : 'Toss Coin'}
        </button>
      </div>
      <div className="text-[8.5px] font-mono opacity-80 truncate border-t border-current/20 pt-0.5">
        {Object.entries(tally).map(([k, v]) => `${k}:${v}`).join(' · ') || 'No trials yet'}
      </div>
    </div>
  );
};

/* ================= CLASSWIZ PERIODIC TABLE ================= */
const PeriodicLcdPanel: React.FC = () => {
  const [selectedZ, setSelectedZ] = useState(6);
  const [molarSum, setMolarSum] = useState(0);
  const el = PERIODIC_ELEMENTS.find((e) => e.z === selectedZ) ?? PERIODIC_ELEMENTS[0];

  return (
    <div className="flex flex-col h-full text-[9px] justify-between overflow-hidden">
      <div className="flex items-center justify-between border-b border-current/25 pb-0.5">
        <span className="font-bold">PERIODIC TABLE</span>
        <span className="font-mono">Molar Σ: {molarSum.toFixed(3)} g/mol</span>
      </div>
      <div className="flex gap-1 overflow-x-auto py-1">
        {PERIODIC_ELEMENTS.map((item) => (
          <button
            key={item.z}
            type="button"
            onClick={() => setSelectedZ(item.z)}
            className={`px-1.5 py-0.5 rounded shrink-0 font-mono text-[9px] border ${
              item.z === selectedZ
                ? 'bg-current text-[var(--calc-lcd-bg)] border-current font-bold'
                : 'border-current/30'
            }`}
          >
            {item.symbol}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-current/25 pt-0.5">
        <div className="font-mono">
          <span className="font-bold text-[10.5px]">{el.z} {el.symbol}</span> · {el.name} ({el.mass})
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setMolarSum((s) => s + el.mass)}
            className="px-1.5 py-0.5 bg-current text-[var(--calc-lcd-bg)] rounded font-bold text-[8.5px]"
          >
            +Mass
          </button>
          <button
            type="button"
            onClick={() => setMolarSum(0)}
            className="px-1 py-0.5 border border-current/35 rounded text-[8.5px]"
          >
            CLR
          </button>
        </div>
      </div>
    </div>
  );
};

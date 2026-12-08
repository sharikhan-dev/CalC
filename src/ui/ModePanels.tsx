import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CalculatorState } from '../core/stateMachine';
import type { BaseMode, MatrixData, StatRow, StatType, VectorData } from '../core/types';
import { computeStatistics, estimateYHat } from '../modules/stat';
import { solveLinearSystem, solvePolynomial, solvePolynomialInequality, type IneqOp } from '../modules/equation';
import {
  matAdd,
  matDet,
  matInverse,
  matMul,
  matSub,
  matTranspose,
  vctAbs,
  vctAdd,
  vctAngle,
  vctCross,
  vctDot,
} from '../modules/matrixVector';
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
import { MathExprRenderer } from './MathNodeRenderer';

interface ModePanelProps {
  state: CalculatorState;
  onPatchState: (patch: Partial<CalculatorState>) => void;
  onAction: (action: string) => void;
}

const INV = 'bg-[var(--calc-lcd-ink)] text-[var(--calc-lcd-bg)]';

const fmtNum = (n: number) => {
  if (!Number.isFinite(n)) return 'ERR';
  if (Math.abs(n) < 1e-11) return '0';
  return Number(n.toPrecision(6)).toString();
};

function getWindow(total: number, activeIdx: number, visible: number): { start: number; end: number } {
  if (total <= visible) return { start: 0, end: total };
  const clamped = Math.max(0, Math.min(total - 1, activeIdx));
  const half = Math.floor(visible / 2);
  let start = clamped - half;
  if (start < 0) start = 0;
  if (start + visible > total) start = total - visible;
  return { start, end: start + visible };
}

function parseNumericInput(action: string, currentBuf: string): string | null {
  if (!action.startsWith('CHAR:')) return null;
  const ch = action.slice(5);
  if (/^[0-9]$/.test(ch)) return currentBuf + ch;
  if (ch === '.') return currentBuf.includes('.') ? currentBuf : (currentBuf === '' ? '0.' : currentBuf + '.');
  if (ch === '−' || ch === '-') {
    if (currentBuf === '') return '-';
    if (currentBuf.startsWith('-')) return currentBuf.slice(1);
    return '-' + currentBuf;
  }
  return null;
}

function useModeKey(state: CalculatorState, handler: (action: string) => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const lastNonceRef = useRef<number>(state.modeKeyEvent?.nonce ?? 0);

  useEffect(() => {
    const ev = state.modeKeyEvent;
    if (!ev || ev.nonce === lastNonceRef.current) return;
    lastNonceRef.current = ev.nonce;
    handlerRef.current(ev.action);
  }, [state.modeKeyEvent]);
}

export const ModePanel: React.FC<ModePanelProps> = ({ state, onPatchState }) => {
  switch (state.mode) {
    case 'STAT':
      return <StatLcdPanel state={state} onPatchState={onPatchState} />;
    case 'TABLE':
      return <TableLcdPanel state={state} onPatchState={onPatchState} />;
    case 'EQN':
      return <EqnLcdPanel state={state} />;
    case 'MATRIX':
      return <MatrixLcdPanel state={state} onPatchState={onPatchState} />;
    case 'VECTOR':
      return <VectorLcdPanel state={state} onPatchState={onPatchState} />;
    case 'BASE-N':
      return <BaseNLcdBar state={state} />;
    case 'DIST':
      return <DistLcdPanel state={state} />;
    case 'SPREADSHEET':
      return <SpreadsheetLcdPanel state={state} onPatchState={onPatchState} />;
    case 'INEQ':
      return <IneqLcdPanel state={state} />;
    case 'RATIO':
      return <RatioLcdPanel state={state} />;
    case 'MATHBOX':
      return <MathBoxLcdPanel state={state} />;
    case 'PERIODIC':
      return <PeriodicLcdPanel state={state} />;
    default:
      return null;
  }
};

/* ================= BASE-N TOP INDICATOR STRIP ================= */
const BaseNLcdBar: React.FC<{ state: CalculatorState }> = ({ state }) => {
  const bases: BaseMode[] = ['DEC', 'HEX', 'BIN', 'OCT'];
  return (
    <div className="flex items-center justify-between text-[8px] font-bold border-b border-current/25 pb-[2px] mb-[2px] shrink-0">
      <div className="flex items-center gap-1">
        {bases.map((b) => (
          <span
            key={b}
            className={`px-1 leading-tight ${state.baseMode === b ? INV : 'opacity-45'}`}
          >
            {b}
          </span>
        ))}
      </div>
      <span className="opacity-70 text-[7.5px]">
        {state.model === '991cw' ? 'TOOLS:Base' : 'x²/xⁿ/log/ln'}
      </span>
    </div>
  );
};

/* ================= STAT MODE (1-VAR & REGRESSION) ================= */
const STAT_TYPES: { id: StatType; label: string }[] = [
  { id: '1-VAR', label: '1:1-VAR' },
  { id: 'A+BX', label: '2:A+BX' },
  { id: '_+CX2', label: '3:_+CX²' },
  { id: 'LN_X', label: '4:ln X' },
  { id: 'E_X', label: '5:e^X' },
  { id: 'A_BX', label: '6:A·B^X' },
  { id: 'A_XB', label: '7:A·X^B' },
  { id: '1_X', label: '8:1/X' },
];

const StatLcdPanel: React.FC<{
  state: CalculatorState;
  onPatchState: (p: Partial<CalculatorState>) => void;
}> = ({ state, onPatchState }) => {
  const [step, setStep] = useState<'MENU' | 'DATA' | 'RESULTS'>('MENU');
  const [menuIdx, setMenuIdx] = useState(0);
  const [rowIdx, setRowIdx] = useState(0);
  const [colIdx, setColIdx] = useState(0); // 0=x, 1=y (if 2var), last=freq (if statFreq)
  const [buf, setBuf] = useState('');
  const [resIdx, setResIdx] = useState(0);

  const isTwoVar = state.statType !== '1-VAR';
  const showFreq = state.setup.statFreq;
  const cols = useMemo(() => {
    const c: ('x' | 'y' | 'freq')[] = ['x'];
    if (isTwoVar) c.push('y');
    if (showFreq) c.push('freq');
    return c;
  }, [isTwoVar, showFreq]);

  const rows = state.statRows;
  const statRes = useMemo(() => computeStatistics(rows, state.statType), [rows, state.statType]);

  const resultItems = useMemo(() => {
    if (!statRes) return [{ k: 'Status', v: 'No Data' }];
    const list = [
      { k: 'n', v: fmtNum(statRes.n) },
      { k: 'x̄', v: fmtNum(statRes.meanX) },
      { k: 'Σx', v: fmtNum(statRes.sumX) },
      { k: 'Σx²', v: fmtNum(statRes.sumX2) },
      { k: 'σx', v: fmtNum(statRes.sigmaX) },
      { k: 'sx', v: fmtNum(statRes.sX) },
      { k: 'minX', v: fmtNum(statRes.minX) },
      { k: 'maxX', v: fmtNum(statRes.maxX) },
    ];
    if (isTwoVar) {
      if (statRes.meanY !== undefined) list.push({ k: 'ȳ', v: fmtNum(statRes.meanY) });
      if (statRes.regA !== undefined) list.push({ k: 'A', v: fmtNum(statRes.regA) });
      if (statRes.regB !== undefined) list.push({ k: 'B', v: fmtNum(statRes.regB) });
      if (statRes.regC !== undefined) list.push({ k: 'C', v: fmtNum(statRes.regC) });
      if (statRes.regR !== undefined) list.push({ k: 'r', v: fmtNum(statRes.regR) });
      const yHat = estimateYHat(statRes, state.statType, 10);
      if (yHat !== null) list.push({ k: 'ŷ(10)', v: fmtNum(yHat) });
    }
    return list;
  }, [statRes, isTwoVar, state.statType]);

  useEffect(() => {
    const act = state.cwUi?.cwAppAction;
    if (!act || act.app !== 'STAT') return;
    if (act.command === 'TYPE_1VAR') { onPatchState({ statType: '1-VAR' }); setStep('DATA'); }
    if (act.command === 'TYPE_LIN') { onPatchState({ statType: 'A+BX' }); setStep('DATA'); }
    if (act.command === 'TYPE_QUAD') { onPatchState({ statType: '_+CX2' }); setStep('DATA'); }
    if (act.command === 'TYPE_LN') { onPatchState({ statType: 'LN_X' }); setStep('DATA'); }
    if (act.command === 'CLEAR') { onPatchState({ statRows: [{ x: 0, y: 0, freq: 1 }] }); setRowIdx(0); setBuf(''); }
  }, [state.cwUi?.cwAppAction?.nonce]);

  useModeKey(state, (action) => {
    if (step === 'MENU') {
      if (action.startsWith('CHAR:')) {
        const d = parseInt(action.slice(5), 10);
        if (d >= 1 && d <= STAT_TYPES.length) {
          onPatchState({ statType: STAT_TYPES[d - 1].id });
          setMenuIdx(d - 1);
          setRowIdx(0);
          setColIdx(0);
          setBuf('');
          setStep('DATA');
        }
        return;
      }
      if (action === 'NAV:RIGHT') setMenuIdx((i) => (i + 1) % STAT_TYPES.length);
      if (action === 'NAV:LEFT') setMenuIdx((i) => (i - 1 + STAT_TYPES.length) % STAT_TYPES.length);
      if (action === 'NAV:DOWN') setMenuIdx((i) => (i + 2) % STAT_TYPES.length);
      if (action === 'NAV:UP') setMenuIdx((i) => (i - 2 + STAT_TYPES.length) % STAT_TYPES.length);
      if (action === 'EVAL' || action === 'NAV:OK') {
        onPatchState({ statType: STAT_TYPES[menuIdx].id });
        setRowIdx(0);
        setColIdx(0);
        setBuf('');
        setStep('DATA');
      }
      return;
    }

    if (step === 'DATA') {
      if (action === 'AC') {
        if (buf !== '') { setBuf(''); return; }
        setResIdx(0);
        setStep('RESULTS');
        return;
      }
      if (action === 'CW_BACK') {
        setBuf('');
        setStep('MENU');
        return;
      }
      if (action === 'DEL') {
        if (buf !== '') { setBuf(buf.slice(0, -1)); return; }
        if (rows.length > 1) {
          const next = rows.filter((_, i) => i !== rowIdx);
          onPatchState({ statRows: next });
          setRowIdx(Math.min(rowIdx, next.length - 1));
        }
        return;
      }
      const nextNum = parseNumericInput(action, buf);
      if (nextNum !== null) { setBuf(nextNum); return; }

      if (action === 'EVAL' || action === 'NAV:OK') {
        if (buf !== '') {
          const val = parseFloat(buf);
          if (Number.isFinite(val)) {
            const field = cols[Math.min(colIdx, cols.length - 1)];
            const nextRows: StatRow[] = rows.map((r, i) => (i === rowIdx ? { ...r, [field]: val } : r));
            onPatchState({ statRows: nextRows });
          }
          setBuf('');
          if (rowIdx + 1 < rows.length) {
            setRowIdx(rowIdx + 1);
          } else {
            onPatchState({ statRows: [...rows, { x: 0, y: 0, freq: 1 }] });
            setRowIdx(rows.length);
          }
        } else {
          setResIdx(0);
          setStep('RESULTS');
        }
        return;
      }
      if (action === 'NAV:UP') { setBuf(''); setRowIdx((r) => Math.max(0, r - 1)); }
      if (action === 'NAV:DOWN') {
        setBuf('');
        if (rowIdx + 1 < rows.length) {
          setRowIdx(rowIdx + 1);
        } else if (rows.length < 30) {
          onPatchState({ statRows: [...rows, { x: 0, y: 0, freq: 1 }] });
          setRowIdx(rows.length);
        }
      }
      if (action === 'NAV:LEFT') { setBuf(''); setColIdx((c) => Math.max(0, c - 1)); }
      if (action === 'NAV:RIGHT') { setBuf(''); setColIdx((c) => Math.min(cols.length - 1, c + 1)); }
      return;
    }

    if (step === 'RESULTS') {
      if (action === 'NAV:DOWN') setResIdx((i) => Math.min(resultItems.length - 1, i + 1));
      if (action === 'NAV:UP') setResIdx((i) => Math.max(0, i - 1));
      if (action === 'AC' || action === 'CW_BACK' || action === 'EVAL' || action === 'NAV:OK') {
        setStep('DATA');
      }
    }
  });

  if (step === 'MENU') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[8.5px]">
        <div className="grid grid-cols-2 gap-x-2 gap-y-[1px] flex-1 content-center font-bold">
          {STAT_TYPES.map((st, idx) => (
            <div key={st.id} className={`px-1 leading-tight truncate ${idx === menuIdx ? INV : ''}`}>
              {st.label}
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
          <span>STAT Type</span>
          <span>1–8 or ▲▼ [=]</span>
        </div>
      </div>
    );
  }

  if (step === 'RESULTS') {
    const { start, end } = getWindow(resultItems.length, resIdx, 3);
    const slice = resultItems.slice(start, end);
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/25 pb-[1px] shrink-0">
          <span>STAT {state.statType} Calc</span>
          <span>{resIdx + 1}/{resultItems.length}</span>
        </div>
        <div className="flex-1 flex flex-col justify-center gap-[1px]">
          {slice.map((item, i) => {
            const absIdx = start + i;
            return (
              <div
                key={item.k}
                className={`flex justify-between px-1 leading-tight font-mono ${absIdx === resIdx ? `${INV} font-bold` : ''}`}
              >
                <span>{item.k}</span>
                <span>{item.v}</span>
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
          <span>▲▼:Scroll</span>
          <span>[AC]/[=]:Data</span>
        </div>
      </div>
    );
  }

  const safeCol = Math.min(colIdx, cols.length - 1);
  const { start, end } = getWindow(rows.length, rowIdx, 3);
  const visibleRows = rows.slice(start, end);

  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[8.5px]">
      <div className="flex justify-between font-bold border-b border-current/25 pb-[1px] shrink-0">
        <span>STAT {state.statType} ({rows.length})</span>
        <span>{buf !== '' ? `Edit:${buf}_` : '[AC]:Calc'}</span>
      </div>
      <div className="flex-1 flex flex-col justify-start">
        <div className="grid grid-cols-[18px_repeat(auto-fit,minmax(0,1fr))] border-b border-current/20 font-bold text-[8px] opacity-80">
          <span>#</span>
          {cols.map((c) => (
            <span key={c} className="text-right pr-1 uppercase">{c}</span>
          ))}
        </div>
        {visibleRows.map((row, i) => {
          const absRow = start + i;
          return (
            <div key={absRow} className="grid grid-cols-[18px_repeat(auto-fit,minmax(0,1fr))] leading-tight font-mono">
              <span className="opacity-70">{absRow + 1}</span>
              {cols.map((c, ci) => {
                const active = absRow === rowIdx && ci === safeCol;
                const val = c === 'x' ? row.x : c === 'y' ? (row.y ?? 0) : row.freq;
                return (
                  <span key={c} className={`text-right px-1 truncate ${active ? `${INV} font-bold` : ''}`}>
                    {active && buf !== '' ? `${buf}_` : fmtNum(val)}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
        <span>◀▶▲▼:Cell  0-9+[=]</span>
        <span>[=]:Stats</span>
      </div>
    </div>
  );
};

/* ================= TABLE MODE ================= */
const TableLcdPanel: React.FC<{
  state: CalculatorState;
  onPatchState: (p: Partial<CalculatorState>) => void;
}> = ({ state, onPatchState }) => {
  const [step, setStep] = useState<'EXPR' | 'RANGE' | 'RESULT'>('EXPR');
  const [rangeField, setRangeField] = useState<0 | 1 | 2>(0); // 0=Start, 1=End, 2=Step
  const [buf, setBuf] = useState('');
  const [rowIdx, setRowIdx] = useState(0);

  const activeExpr = state.expr.length > 0 ? state.expr : state.tableExpr;

  const { rows, rangeError } = useMemo(() => {
    const out: { x: number; fx: string }[] = [];
    const stepVal = state.tableStep;
    if (!Number.isFinite(stepVal) || stepVal <= 0) return { rows: out, rangeError: true };
    const expectedCount = Math.floor((state.tableEnd - state.tableStart) / stepVal + 1e-9) + 1;
    if (expectedCount <= 0 || expectedCount > 30) return { rows: out, rangeError: true };

    for (let i = 0; i < expectedCount; i++) {
      const x = state.tableStart + i * stepVal;
      try {
        const v = evaluateToVal(activeExpr, {
          angleUnit: state.setup.angleUnit,
          mode: 'COMP',
          baseMode: 'DEC',
          setup: state.setup,
          ans: state.ans,
          preAns: state.preAns,
          vars: { ...state.vars, X: x },
        });
        out.push({ x, fx: fmtNum(v.re) });
      } catch {
        out.push({ x, fx: 'ERR' });
      }
    }
    return { rows: out, rangeError: false };
  }, [activeExpr, state.tableStart, state.tableEnd, state.tableStep, state.setup, state.ans, state.preAns, state.vars]);

  useEffect(() => {
    const act = state.cwUi?.cwAppAction;
    if (!act || act.app !== 'TABLE') return;
    if (act.command === 'RANGE') { setStep('RANGE'); setRangeField(0); setBuf(''); }
  }, [state.cwUi?.cwAppAction?.nonce]);

  useModeKey(state, (action) => {
    if (step === 'EXPR') {
      if (action === 'EVAL' || action === 'NAV:OK') {
        if (state.expr.length > 0) {
          onPatchState({ tableExpr: state.expr });
        }
        setRangeField(0);
        setBuf('');
        setStep('RANGE');
      }
      return;
    }

    if (step === 'RANGE') {
      if (action === 'CW_BACK') { setBuf(''); setStep('EXPR'); return; }
      if (action === 'AC') {
        if (buf !== '') { setBuf(''); return; }
        setStep('EXPR');
        return;
      }
      if (action === 'DEL') { setBuf(buf.slice(0, -1)); return; }
      const nextNum = parseNumericInput(action, buf);
      if (nextNum !== null) { setBuf(nextNum); return; }

      if (action === 'NAV:UP') { setBuf(''); setRangeField((f) => (f === 0 ? 2 : ((f - 1) as 0 | 1 | 2))); return; }
      if (action === 'NAV:DOWN') { setBuf(''); setRangeField((f) => ((f + 1) % 3) as 0 | 1 | 2); return; }
      if (action === 'EVAL' || action === 'NAV:OK') {
        if (buf !== '') {
          const val = parseFloat(buf);
          if (Number.isFinite(val)) {
            if (rangeField === 0) onPatchState({ tableStart: val });
            else if (rangeField === 1) onPatchState({ tableEnd: val });
            else onPatchState({ tableStep: val });
          }
          setBuf('');
        }
        if (rangeField < 2) {
          setRangeField((rangeField + 1) as 0 | 1 | 2);
        } else {
          setRowIdx(0);
          setStep('RESULT');
        }
      }
      return;
    }

    if (step === 'RESULT') {
      if (action === 'NAV:DOWN') setRowIdx((i) => Math.min(Math.max(0, rows.length - 1), i + 1));
      if (action === 'NAV:UP') setRowIdx((i) => Math.max(0, i - 1));
      if (action === 'AC' || action === 'CW_BACK') setStep('EXPR');
      if (action === 'EVAL' || action === 'NAV:OK') { setRangeField(0); setBuf(''); setStep('RANGE'); }
    }
  });

  if (step === 'EXPR') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden">
        <div className="text-[8.5px] font-bold border-b border-current/25 pb-[1px] flex justify-between">
          <span>TABLE — Enter f(X)</span>
          <span>Range [{state.tableStart}..{state.tableEnd}]</span>
        </div>
        <div className="flex-1 flex items-center text-[13px] font-mono overflow-hidden">
          <span className="font-bold mr-1 shrink-0">f(X)=</span>
          {state.expr.length > 0 ? (
            <MathExprRenderer nodes={state.expr} cursor={state.cursor} showCursor overwrite={state.insertOverwrite} />
          ) : (
            <span className="truncate opacity-90">{exprToPlainString(state.tableExpr)}</span>
          )}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
          <span>Type expr in X</span>
          <span className={`px-1 font-bold ${INV}`}>[=] Range</span>
        </div>
      </div>
    );
  }

  if (step === 'RANGE') {
    const fields = [
      { label: 'Start?', val: state.tableStart },
      { label: 'End?', val: state.tableEnd },
      { label: 'Step?', val: state.tableStep },
    ];
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9.5px]">
        <div className="text-[8.5px] font-bold border-b border-current/25 pb-[1px] flex justify-between">
          <span>TABLE Range</span>
          <span>f(X)={exprToPlainString(activeExpr)}</span>
        </div>
        <div className="flex-1 flex flex-col justify-center gap-[2px] font-mono">
          {fields.map((f, idx) => {
            const active = idx === rangeField;
            return (
              <div key={f.label} className={`flex justify-between px-1.5 leading-tight ${active ? `${INV} font-bold` : ''}`}>
                <span>{f.label}</span>
                <span>{active && buf !== '' ? `${buf}_` : f.val}</span>
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
          <span>▲▼:Field  0-9:Val</span>
          <span>[=]:Next/Go</span>
        </div>
      </div>
    );
  }

  if (rangeError) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center">
        <div className={`px-2 py-0.5 font-bold text-[12px] ${INV}`}>Range ERROR</div>
        <div className="text-[8.5px] opacity-80 mt-1">Step &gt; 0 &amp; ≤ 30 rows</div>
        <div className="text-[8px] opacity-75 mt-1">[=]:Edit Range  [AC]:f(X)</div>
      </div>
    );
  }

  const { start, end } = getWindow(rows.length, rowIdx, 3);
  const slice = rows.slice(start, end);

  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[8.5px]">
      <div className="flex justify-between font-bold border-b border-current/25 pb-[1px] shrink-0">
        <span className="truncate">f(X)={exprToPlainString(activeExpr)}</span>
        <span>{rowIdx + 1}/{rows.length}</span>
      </div>
      <div className="flex-1 flex flex-col justify-start font-mono">
        <div className="grid grid-cols-[20px_1fr_1fr] border-b border-current/20 font-bold text-[8px] opacity-80">
          <span>#</span>
          <span className="text-right pr-2">X</span>
          <span className="text-right pr-1">f(X)</span>
        </div>
        {slice.map((r, i) => {
          const absIdx = start + i;
          return (
            <div key={absIdx} className={`grid grid-cols-[20px_1fr_1fr] leading-tight ${absIdx === rowIdx ? `${INV} font-bold` : ''}`}>
              <span className="pl-0.5">{absIdx + 1}</span>
              <span className="text-right pr-2">{fmtNum(r.x)}</span>
              <span className="text-right pr-1">{r.fx}</span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
        <span>▲▼:Row</span>
        <span>[=]:Range  [AC]:f(X)</span>
      </div>
    </div>
  );
};

/* ================= EQN MODE ================= */
type EqnKind = 'SIM2' | 'SIM3' | 'QUAD' | 'CUBIC' | 'SIM4' | 'QUARTIC';

const EqnLcdPanel: React.FC<{ state: CalculatorState }> = ({ state }) => {
  const isCW = state.model === '991cw';
  const menuItems: { id: EqnKind; label: string }[] = isCW
    ? [
        { id: 'SIM2', label: '1:Simul 2×2' },
        { id: 'SIM3', label: '2:Simul 3×3' },
        { id: 'QUAD', label: '3:ax²+bx+c=0' },
        { id: 'CUBIC', label: '4:ax³+bx²+cx+d' },
        { id: 'SIM4', label: '5:Simul 4×4' },
        { id: 'QUARTIC', label: '6:ax⁴+..+e=0' },
      ]
    : [
        { id: 'SIM2', label: '1:anX+bnY=cn' },
        { id: 'SIM3', label: '2:anX+bnY+cnZ' },
        { id: 'QUAD', label: '3:aX²+bX+c=0' },
        { id: 'CUBIC', label: '4:aX³+bX²+cX+d' },
      ];

  const [step, setStep] = useState<'MENU' | 'INPUT' | 'RESULT'>('MENU');
  const [menuIdx, setMenuIdx] = useState(0);
  const [kind, setKind] = useState<EqnKind>('QUAD');
  const [coeffs, setCoeffs] = useState<number[]>([1, -5, 6]);
  const [cellIdx, setCellIdx] = useState(0);
  const [buf, setBuf] = useState('');
  const [resIdx, setResIdx] = useState(0);

  const labels = useMemo(() => {
    if (kind === 'QUAD') return ['a', 'b', 'c'];
    if (kind === 'CUBIC') return ['a', 'b', 'c', 'd'];
    if (kind === 'QUARTIC') return ['a', 'b', 'c', 'd', 'e'];
    if (kind === 'SIM2') return ['a₁', 'b₁', 'c₁', 'a₂', 'b₂', 'c₂'];
    if (kind === 'SIM3') return ['a₁', 'b₁', 'c₁', 'd₁', 'a₂', 'b₂', 'c₂', 'd₂', 'a₃', 'b₃', 'c₃', 'd₃'];
    return ['a₁', 'b₁', 'c₁', 'd₁', 'e₁', 'a₂', 'b₂', 'c₂', 'd₂', 'e₂', 'a₃', 'b₃', 'c₃', 'd₃', 'e₃', 'a₄', 'b₄', 'c₄', 'd₄', 'e₄'];
  }, [kind]);

  const selectKind = (k: EqnKind) => {
    setKind(k);
    if (k === 'QUAD') setCoeffs([1, -5, 6]);
    else if (k === 'CUBIC') setCoeffs([1, -6, 11, -6]);
    else if (k === 'QUARTIC') setCoeffs([1, 0, -5, 0, 4]);
    else if (k === 'SIM2') setCoeffs([2, 1, 5, 1, -1, 1]);
    else if (k === 'SIM3') setCoeffs([1, 1, 1, 6, 2, -1, 1, 3, 1, 2, -1, 2]);
    else setCoeffs([1, 0, 0, 0, 1, 0, 1, 0, 0, 2, 0, 0, 1, 0, 3, 0, 0, 0, 1, 4]);
    setCellIdx(0);
    setBuf('');
    setStep('INPUT');
  };

  const solutionLines = useMemo(() => {
    if (kind === 'QUAD' || kind === 'CUBIC' || kind === 'QUARTIC') {
      const roots = solvePolynomial(coeffs);
      if (roots.length === 0) return ['No Solution'];
      return roots.map((r, idx) => {
        const im = Math.abs(r.im) < 1e-8 ? '' : `${r.im >= 0 ? '+' : '−'}${fmtNum(Math.abs(r.im))}i`;
        return `X${idx + 1} = ${fmtNum(r.re)}${im}`;
      });
    }
    const n = kind === 'SIM2' ? 2 : kind === 'SIM3' ? 3 : 4;
    const A: number[][] = [];
    const b: number[] = [];
    for (let r = 0; r < n; r++) {
      const row: number[] = [];
      for (let c = 0; c < n; c++) row.push(coeffs[r * (n + 1) + c] ?? 0);
      A.push(row);
      b.push(coeffs[r * (n + 1) + n] ?? 0);
    }
    const sol = solveLinearSystem(A, b);
    if (sol.status === 'none') return ['No Solution'];
    if (sol.status === 'infinite' || !sol.values) return ['Infinite Sol.'];
    const names = ['X', 'Y', 'Z', 'T'];
    return sol.values.map((v, i) => `${names[i]} = ${fmtNum(v)}`);
  }, [kind, coeffs]);

  useModeKey(state, (action) => {
    if (step === 'MENU') {
      if (action.startsWith('CHAR:')) {
        const d = parseInt(action.slice(5), 10);
        if (d >= 1 && d <= menuItems.length) {
          setMenuIdx(d - 1);
          selectKind(menuItems[d - 1].id);
        }
        return;
      }
      if (action === 'NAV:DOWN' || action === 'NAV:RIGHT') setMenuIdx((i) => (i + 1) % menuItems.length);
      if (action === 'NAV:UP' || action === 'NAV:LEFT') setMenuIdx((i) => (i - 1 + menuItems.length) % menuItems.length);
      if (action === 'EVAL' || action === 'NAV:OK') selectKind(menuItems[menuIdx].id);
      return;
    }

    if (step === 'INPUT') {
      if (action === 'CW_BACK') { setBuf(''); setStep('MENU'); return; }
      if (action === 'AC') {
        if (buf !== '') { setBuf(''); return; }
        setStep('MENU');
        return;
      }
      if (action === 'DEL') { setBuf(buf.slice(0, -1)); return; }
      const nextNum = parseNumericInput(action, buf);
      if (nextNum !== null) { setBuf(nextNum); return; }

      if (action === 'NAV:LEFT' || action === 'NAV:UP') { setBuf(''); setCellIdx((i) => Math.max(0, i - 1)); return; }
      if (action === 'NAV:RIGHT' || action === 'NAV:DOWN') { setBuf(''); setCellIdx((i) => Math.min(labels.length - 1, i + 1)); return; }
      if (action === 'EVAL' || action === 'NAV:OK') {
        if (buf !== '') {
          const val = parseFloat(buf);
          if (Number.isFinite(val)) {
            setCoeffs((prev) => prev.map((v, i) => (i === cellIdx ? val : v)));
          }
          setBuf('');
        }
        if (cellIdx + 1 < labels.length) {
          setCellIdx(cellIdx + 1);
        } else {
          setResIdx(0);
          setStep('RESULT');
        }
      }
      return;
    }

    if (step === 'RESULT') {
      if (action === 'NAV:DOWN') setResIdx((i) => Math.min(solutionLines.length - 1, i + 1));
      if (action === 'NAV:UP') setResIdx((i) => Math.max(0, i - 1));
      if (action === 'EVAL' || action === 'NAV:OK' || action === 'AC') setStep('INPUT');
      if (action === 'CW_BACK') setStep('MENU');
    }
  });

  if (step === 'MENU') {
    const { start, end } = getWindow(menuItems.length, menuIdx, 4);
    const slice = menuItems.slice(start, end);
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex-1 flex flex-col justify-center gap-[1px] font-bold">
          {slice.map((m, i) => (
            <div key={m.id} className={`px-1 leading-tight truncate ${start + i === menuIdx ? INV : ''}`}>
              {m.label}
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
          <span>EQN Type</span>
          <span>1–{menuItems.length} or ▲▼ [=]</span>
        </div>
      </div>
    );
  }

  if (step === 'RESULT') {
    const { start, end } = getWindow(solutionLines.length, resIdx, 3);
    const slice = solutionLines.slice(start, end);
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[10px]">
        <div className="flex justify-between text-[8.5px] font-bold border-b border-current/25 pb-[1px]">
          <span>EQN Solution ({kind})</span>
          <span>{resIdx + 1}/{solutionLines.length}</span>
        </div>
        <div className="flex-1 flex flex-col justify-center gap-[2px] font-mono font-bold">
          {slice.map((line, i) => (
            <div key={line} className={`px-1 leading-tight ${start + i === resIdx ? INV : ''}`}>
              {line}
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
          <span>▲▼:Roots</span>
          <span>[=]:Edit  [AC]:Back</span>
        </div>
      </div>
    );
  }

  const { start, end } = getWindow(labels.length, cellIdx, 6);
  const visibleLabels = labels.slice(start, end);

  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
      <div className="flex justify-between font-bold border-b border-current/25 pb-[1px] shrink-0">
        <span>EQN {kind} ({cellIdx + 1}/{labels.length})</span>
        <span>{buf !== '' ? `${labels[cellIdx]}=${buf}_` : `${labels[cellIdx]}=${fmtNum(coeffs[cellIdx] ?? 0)}`}</span>
      </div>
      <div className="grid grid-cols-3 gap-1 flex-1 content-center font-mono">
        {visibleLabels.map((lbl, i) => {
          const absIdx = start + i;
          const active = absIdx === cellIdx;
          return (
            <div
              key={lbl}
              className={`flex justify-between px-1 border border-current/30 leading-tight ${active ? `${INV} font-bold border-[var(--calc-lcd-ink)]` : ''}`}
            >
              <span>{lbl}</span>
              <span className="truncate ml-1">{active && buf !== '' ? `${buf}_` : fmtNum(coeffs[absIdx] ?? 0)}</span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
        <span>◀▶:Coeff  0-9+[=]</span>
        <span>[=] at end:Solve</span>
      </div>
    </div>
  );
};

/* ================= MATRIX MODE ================= */
const MATRIX_MENU = [
  { id: 'EDIT_A', label: '1:Edit MatA' },
  { id: 'EDIT_B', label: '2:Edit MatB' },
  { id: 'EDIT_C', label: '3:Edit MatC' },
  { id: 'ADD', label: '4:MatA + MatB' },
  { id: 'SUB', label: '5:MatA − MatB' },
  { id: 'MUL', label: '6:MatA × MatB' },
  { id: 'DET', label: '7:det(MatA)' },
  { id: 'INV', label: '8:MatA⁻¹' },
] as const;

const MatrixLcdPanel: React.FC<{
  state: CalculatorState;
  onPatchState: (p: Partial<CalculatorState>) => void;
}> = ({ state, onPatchState }) => {
  const [step, setStep] = useState<'MENU' | 'EDIT' | 'RESULT'>('MENU');
  const [menuIdx, setMenuIdx] = useState(0);
  const [activeMat, setActiveMat] = useState<'MatA' | 'MatB' | 'MatC'>('MatA');
  const [rIdx, setRIdx] = useState(0);
  const [cIdx, setCIdx] = useState(0);
  const [buf, setBuf] = useState('');
  const [resTitle, setResTitle] = useState('');
  const [resMat, setResMat] = useState<number[][] | null>(null);
  const [resScalar, setResScalar] = useState<string | null>(null);

  const mat = state.matrices[activeMat];

  const runOp = (op: string) => {
    const A = state.matrices.MatA;
    const B = state.matrices.MatB;
    try {
      if (op === 'ADD') {
        const m = matAdd(A, B);
        setResTitle('MatA + MatB'); setResMat(m.values); setResScalar(null);
      } else if (op === 'SUB') {
        const m = matSub(A, B);
        setResTitle('MatA − MatB'); setResMat(m.values); setResScalar(null);
      } else if (op === 'MUL') {
        const m = matMul(A, B);
        setResTitle('MatA × MatB'); setResMat(m.values); setResScalar(null);
      } else if (op === 'DET') {
        const d = matDet(A);
        setResTitle('det(MatA)'); setResMat(null); setResScalar(fmtNum(d));
      } else if (op === 'INV') {
        const m = matInverse(A);
        setResTitle('MatA⁻¹'); setResMat(m.values); setResScalar(null);
      } else if (op === 'TRN') {
        const m = matTranspose(A);
        setResTitle('Trn(MatA)'); setResMat(m.values); setResScalar(null);
      }
      setStep('RESULT');
    } catch (err) {
      setResTitle('ERROR');
      setResMat(null);
      setResScalar(err instanceof Error ? err.message : 'Dimension ERROR');
      setStep('RESULT');
    }
  };

  useEffect(() => {
    const act = state.cwUi?.cwAppAction;
    if (!act || act.app !== 'MATRIX') return;
    runOp(act.command);
  }, [state.cwUi?.cwAppAction?.nonce]);

  const executeMenu = (idx: number) => {
    const item = MATRIX_MENU[idx];
    if (!item) return;
    if (item.id === 'EDIT_A') { setActiveMat('MatA'); setRIdx(0); setCIdx(0); setBuf(''); setStep('EDIT'); }
    else if (item.id === 'EDIT_B') { setActiveMat('MatB'); setRIdx(0); setCIdx(0); setBuf(''); setStep('EDIT'); }
    else if (item.id === 'EDIT_C') { setActiveMat('MatC'); setRIdx(0); setCIdx(0); setBuf(''); setStep('EDIT'); }
    else runOp(item.id);
  };

  useModeKey(state, (action) => {
    if (step === 'MENU') {
      if (action.startsWith('CHAR:')) {
        const d = parseInt(action.slice(5), 10);
        if (d >= 1 && d <= MATRIX_MENU.length) { setMenuIdx(d - 1); executeMenu(d - 1); }
        return;
      }
      if (action === 'NAV:RIGHT') setMenuIdx((i) => (i + 1) % MATRIX_MENU.length);
      if (action === 'NAV:LEFT') setMenuIdx((i) => (i - 1 + MATRIX_MENU.length) % MATRIX_MENU.length);
      if (action === 'NAV:DOWN') setMenuIdx((i) => (i + 2) % MATRIX_MENU.length);
      if (action === 'NAV:UP') setMenuIdx((i) => (i - 2 + MATRIX_MENU.length) % MATRIX_MENU.length);
      if (action === 'EVAL' || action === 'NAV:OK') executeMenu(menuIdx);
      return;
    }

    if (step === 'EDIT') {
      if (action === 'AC') {
        if (buf !== '') { setBuf(''); return; }
        setStep('MENU');
        return;
      }
      if (action === 'CW_BACK') { setBuf(''); setStep('MENU'); return; }
      if (action === 'TOGGLE_SD') {
        const nextDim = mat.rows === 2 ? 3 : 2;
        const vals = Array.from({ length: nextDim }, (_, r) =>
          Array.from({ length: nextDim }, (_, c) => mat.values[r]?.[c] ?? (r === c ? 1 : 0))
        );
        const updated: MatrixData = { rows: nextDim, cols: nextDim, values: vals };
        onPatchState({ matrices: { ...state.matrices, [activeMat]: updated } });
        setRIdx(0); setCIdx(0); setBuf('');
        return;
      }
      if (action === 'DEL') { setBuf(buf.slice(0, -1)); return; }
      const nextNum = parseNumericInput(action, buf);
      if (nextNum !== null) { setBuf(nextNum); return; }

      if (action === 'NAV:LEFT') { setBuf(''); setCIdx((c) => Math.max(0, c - 1)); }
      if (action === 'NAV:RIGHT') { setBuf(''); setCIdx((c) => Math.min(mat.cols - 1, c + 1)); }
      if (action === 'NAV:UP') { setBuf(''); setRIdx((r) => Math.max(0, r - 1)); }
      if (action === 'NAV:DOWN') { setBuf(''); setRIdx((r) => Math.min(mat.rows - 1, r + 1)); }
      if (action === 'EVAL' || action === 'NAV:OK') {
        if (buf !== '') {
          const val = parseFloat(buf);
          if (Number.isFinite(val)) {
            const nextVals = mat.values.map((row, ri) => row.map((v, ci) => (ri === rIdx && ci === cIdx ? val : v)));
            onPatchState({ matrices: { ...state.matrices, [activeMat]: { ...mat, values: nextVals } } });
          }
          setBuf('');
        }
        if (cIdx + 1 < mat.cols) setCIdx(cIdx + 1);
        else if (rIdx + 1 < mat.rows) { setRIdx(rIdx + 1); setCIdx(0); }
        else { setRIdx(0); setCIdx(0); }
      }
      return;
    }

    if (step === 'RESULT') {
      if (action === 'AC' || action === 'CW_BACK' || action === 'EVAL' || action === 'NAV:OK') setStep('MENU');
    }
  });

  if (step === 'MENU') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[8.5px]">
        <div className="grid grid-cols-2 gap-x-2 gap-y-[1px] flex-1 content-center font-bold">
          {MATRIX_MENU.map((m, idx) => (
            <div key={m.id} className={`px-1 leading-tight truncate ${idx === menuIdx ? INV : ''}`}>
              {m.label}
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
          <span>MATRIX</span>
          <span>1–8 or ▲▼ [=]</span>
        </div>
      </div>
    );
  }

  if (step === 'RESULT') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/25 pb-[1px]">
          <span>{resTitle}</span>
          <span>[AC]:Menu</span>
        </div>
        <div className="flex-1 flex items-center justify-center font-mono">
          {resScalar !== null ? (
            <div className="text-[15px] font-bold">{resScalar}</div>
          ) : resMat ? (
            <div className="border-l-2 border-r-2 border-current px-2 py-0.5 space-y-[1px]">
              {resMat.map((row, ri) => (
                <div key={ri} className="flex gap-3 justify-end">
                  {row.map((v, ci) => (
                    <span key={ci} className="min-w-[28px] text-right font-bold">{fmtNum(v)}</span>
                  ))}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[8.5px]">
      <div className="flex justify-between font-bold border-b border-current/25 pb-[1px] shrink-0">
        <span>{activeMat} ({mat.rows}×{mat.cols}) [{rIdx + 1},{cIdx + 1}]</span>
        <span>{buf !== '' ? `${buf}_` : 'S⇔D:Dim'}</span>
      </div>
      <div className="flex-1 flex items-center justify-center font-mono">
        <div className="border-l-2 border-r-2 border-current px-1.5 py-0.5 space-y-[1px]">
          {mat.values.map((row, ri) => (
            <div key={ri} className="flex gap-1.5">
              {row.map((v, ci) => {
                const active = ri === rIdx && ci === cIdx;
                return (
                  <span key={ci} className={`min-w-[34px] text-right px-1 ${active ? `${INV} font-bold` : ''}`}>
                    {active && buf !== '' ? `${buf}_` : fmtNum(v)}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
        <span>◀▶▲▼:Cell  0-9+[=]</span>
        <span>[AC]:Menu</span>
      </div>
    </div>
  );
};

/* ================= VECTOR MODE ================= */
const VECTOR_MENU = [
  { id: 'EDIT_A', label: '1:Edit VctA' },
  { id: 'EDIT_B', label: '2:Edit VctB' },
  { id: 'EDIT_C', label: '3:Edit VctC' },
  { id: 'DOT', label: '4:VctA · VctB' },
  { id: 'CROSS', label: '5:VctA × VctB' },
  { id: 'ANGLE', label: '6:Angle(A,B)' },
  { id: 'ABS', label: '7:Abs(VctA)' },
  { id: 'ADD', label: '8:VctA + VctB' },
] as const;

const VectorLcdPanel: React.FC<{
  state: CalculatorState;
  onPatchState: (p: Partial<CalculatorState>) => void;
}> = ({ state, onPatchState }) => {
  const [step, setStep] = useState<'MENU' | 'EDIT' | 'RESULT'>('MENU');
  const [menuIdx, setMenuIdx] = useState(0);
  const [activeVct, setActiveVct] = useState<'VctA' | 'VctB' | 'VctC'>('VctA');
  const [cIdx, setCIdx] = useState(0);
  const [buf, setBuf] = useState('');
  const [resTitle, setResTitle] = useState('');
  const [resText, setResText] = useState('');

  const vct = state.vectors[activeVct];

  const runOp = (op: string) => {
    const A = state.vectors.VctA;
    const B = state.vectors.VctB;
    try {
      if (op === 'DOT') { setResTitle('VctA · VctB'); setResText(fmtNum(vctDot(A, B))); }
      else if (op === 'CROSS') { setResTitle('VctA × VctB'); setResText(`[${vctCross(A, B).values.map(fmtNum).join(', ')}]`); }
      else if (op === 'ANGLE') {
        const ang = vctAngle(A, B, state.setup.angleUnit);
        setResTitle(`Angle (${state.setup.angleUnit})`);
        setResText(fmtNum(ang));
      } else if (op === 'ABS') { setResTitle('|VctA|'); setResText(fmtNum(vctAbs(A))); }
      else if (op === 'ADD') { setResTitle('VctA + VctB'); setResText(`[${vctAdd(A, B).values.map(fmtNum).join(', ')}]`); }
      setStep('RESULT');
    } catch (err) {
      setResTitle('ERROR');
      setResText(err instanceof Error ? err.message : 'Dimension ERROR');
      setStep('RESULT');
    }
  };

  useEffect(() => {
    const act = state.cwUi?.cwAppAction;
    if (!act || act.app !== 'VECTOR') return;
    runOp(act.command);
  }, [state.cwUi?.cwAppAction?.nonce]);

  const executeMenu = (idx: number) => {
    const item = VECTOR_MENU[idx];
    if (!item) return;
    if (item.id === 'EDIT_A') { setActiveVct('VctA'); setCIdx(0); setBuf(''); setStep('EDIT'); }
    else if (item.id === 'EDIT_B') { setActiveVct('VctB'); setCIdx(0); setBuf(''); setStep('EDIT'); }
    else if (item.id === 'EDIT_C') { setActiveVct('VctC'); setCIdx(0); setBuf(''); setStep('EDIT'); }
    else runOp(item.id);
  };

  useModeKey(state, (action) => {
    if (step === 'MENU') {
      if (action.startsWith('CHAR:')) {
        const d = parseInt(action.slice(5), 10);
        if (d >= 1 && d <= VECTOR_MENU.length) { setMenuIdx(d - 1); executeMenu(d - 1); }
        return;
      }
      if (action === 'NAV:RIGHT') setMenuIdx((i) => (i + 1) % VECTOR_MENU.length);
      if (action === 'NAV:LEFT') setMenuIdx((i) => (i - 1 + VECTOR_MENU.length) % VECTOR_MENU.length);
      if (action === 'NAV:DOWN') setMenuIdx((i) => (i + 2) % VECTOR_MENU.length);
      if (action === 'NAV:UP') setMenuIdx((i) => (i - 2 + VECTOR_MENU.length) % VECTOR_MENU.length);
      if (action === 'EVAL' || action === 'NAV:OK') executeMenu(menuIdx);
      return;
    }

    if (step === 'EDIT') {
      if (action === 'AC') { if (buf !== '') { setBuf(''); return; } setStep('MENU'); return; }
      if (action === 'CW_BACK') { setBuf(''); setStep('MENU'); return; }
      if (action === 'TOGGLE_SD') {
        const nextDim: 2 | 3 = vct.dim === 3 ? 2 : 3;
        const vals = nextDim === 2 ? [vct.values[0] ?? 0, vct.values[1] ?? 0] : [vct.values[0] ?? 0, vct.values[1] ?? 0, vct.values[2] ?? 0];
        const updated: VectorData = { dim: nextDim, values: vals };
        onPatchState({ vectors: { ...state.vectors, [activeVct]: updated } });
        setCIdx(0); setBuf('');
        return;
      }
      if (action === 'DEL') { setBuf(buf.slice(0, -1)); return; }
      const nextNum = parseNumericInput(action, buf);
      if (nextNum !== null) { setBuf(nextNum); return; }
      if (action === 'NAV:LEFT' || action === 'NAV:UP') { setBuf(''); setCIdx((c) => Math.max(0, c - 1)); }
      if (action === 'NAV:RIGHT' || action === 'NAV:DOWN') { setBuf(''); setCIdx((c) => Math.min(vct.dim - 1, c + 1)); }
      if (action === 'EVAL' || action === 'NAV:OK') {
        if (buf !== '') {
          const val = parseFloat(buf);
          if (Number.isFinite(val)) {
            const nextVals = vct.values.map((v, i) => (i === cIdx ? val : v));
            onPatchState({ vectors: { ...state.vectors, [activeVct]: { ...vct, values: nextVals } } });
          }
          setBuf('');
        }
        setCIdx((c) => (c + 1) % vct.dim);
      }
      return;
    }

    if (step === 'RESULT') {
      if (action === 'AC' || action === 'CW_BACK' || action === 'EVAL' || action === 'NAV:OK') setStep('MENU');
    }
  });

  if (step === 'MENU') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[8.5px]">
        <div className="grid grid-cols-2 gap-x-2 gap-y-[1px] flex-1 content-center font-bold">
          {VECTOR_MENU.map((m, idx) => (
            <div key={m.id} className={`px-1 leading-tight truncate ${idx === menuIdx ? INV : ''}`}>
              {m.label}
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
          <span>VECTOR</span>
          <span>1–8 or ▲▼ [=]</span>
        </div>
      </div>
    );
  }

  if (step === 'RESULT') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/25 pb-[1px]">
          <span>{resTitle}</span>
          <span>[AC]:Menu</span>
        </div>
        <div className="flex-1 flex items-center justify-center font-mono text-[14px] font-bold">
          {resText}
        </div>
      </div>
    );
  }

  const axes = ['x', 'y', 'z'];
  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
      <div className="flex justify-between font-bold border-b border-current/25 pb-[1px]">
        <span>{activeVct} ({vct.dim}D)</span>
        <span>S⇔D:2D/3D</span>
      </div>
      <div className="flex-1 flex items-center justify-center gap-2 font-mono">
        {vct.values.map((v, i) => {
          const active = i === cIdx;
          return (
            <div key={i} className={`px-1.5 py-0.5 border border-current/35 ${active ? `${INV} font-bold border-[var(--calc-lcd-ink)]` : ''}`}>
              <span className="opacity-75 mr-1">{axes[i]}:</span>
              <span>{active && buf !== '' ? `${buf}_` : fmtNum(v)}</span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
        <span>◀▶:Axis  0-9+[=]</span>
        <span>[AC]:Menu</span>
      </div>
    </div>
  );
};

/* ================= DISTRIBUTION MODE (CW) ================= */
type DistKind = 'NPD' | 'NCD' | 'INVN' | 'BPD' | 'BCD' | 'PPD' | 'PCD';
const DIST_MENU: { id: DistKind; label: string; params: string[]; defaults: number[] }[] = [
  { id: 'NPD', label: '1:Normal PD', params: ['x', 'σ', 'μ'], defaults: [1, 1, 0] },
  { id: 'NCD', label: '2:Normal CD', params: ['Lower', 'Upper', 'σ', 'μ'], defaults: [-1, 1, 1, 0] },
  { id: 'INVN', label: '3:Inverse Normal', params: ['Area', 'σ', 'μ'], defaults: [0.95, 1, 0] },
  { id: 'BPD', label: '4:Binomial PD', params: ['x', 'N', 'p'], defaults: [3, 10, 0.5] },
  { id: 'BCD', label: '5:Binomial CD', params: ['x', 'N', 'p'], defaults: [3, 10, 0.5] },
  { id: 'PPD', label: '6:Poisson PD', params: ['x', 'λ'], defaults: [2, 3] },
  { id: 'PCD', label: '7:Poisson CD', params: ['x', 'λ'], defaults: [2, 3] },
];

const DistLcdPanel: React.FC<{ state: CalculatorState }> = ({ state }) => {
  const [step, setStep] = useState<'MENU' | 'INPUT' | 'RESULT'>('MENU');
  const [menuIdx, setMenuIdx] = useState(0);
  const [activeDef, setActiveDef] = useState(DIST_MENU[1]);
  const [vals, setVals] = useState<number[]>(DIST_MENU[1].defaults);
  const [pIdx, setPIdx] = useState(0);
  const [buf, setBuf] = useState('');

  const pickDist = (idx: number) => {
    const d = DIST_MENU[idx];
    if (!d) return;
    setMenuIdx(idx);
    setActiveDef(d);
    setVals([...d.defaults]);
    setPIdx(0);
    setBuf('');
    setStep('INPUT');
  };

  const resultVal = useMemo(() => {
    try {
      switch (activeDef.id) {
        case 'NPD': return normalPD(vals[0], vals[1], vals[2]);
        case 'NCD': return normalCD(vals[0], vals[1], vals[2], vals[3]);
        case 'INVN': return inverseNormal(vals[0], vals[1], vals[2]);
        case 'BPD': return binomialPD(Math.round(vals[0]), Math.round(vals[1]), vals[2]);
        case 'BCD': return binomialCD(Math.round(vals[0]), Math.round(vals[1]), vals[2]);
        case 'PPD': return poissonPD(Math.round(vals[0]), vals[1]);
        case 'PCD': return poissonCD(Math.round(vals[0]), vals[1]);
      }
    } catch {
      return NaN;
    }
  }, [activeDef, vals]);

  useModeKey(state, (action) => {
    if (step === 'MENU') {
      if (action.startsWith('CHAR:')) {
        const d = parseInt(action.slice(5), 10);
        if (d >= 1 && d <= DIST_MENU.length) pickDist(d - 1);
        return;
      }
      if (action === 'NAV:DOWN') setMenuIdx((i) => (i + 1) % DIST_MENU.length);
      if (action === 'NAV:UP') setMenuIdx((i) => (i - 1 + DIST_MENU.length) % DIST_MENU.length);
      if (action === 'EVAL' || action === 'NAV:OK') pickDist(menuIdx);
      return;
    }
    if (step === 'INPUT') {
      if (action === 'CW_BACK') { setBuf(''); setStep('MENU'); return; }
      if (action === 'AC') { if (buf !== '') { setBuf(''); return; } setStep('MENU'); return; }
      if (action === 'DEL') { setBuf(buf.slice(0, -1)); return; }
      const nextNum = parseNumericInput(action, buf);
      if (nextNum !== null) { setBuf(nextNum); return; }
      if (action === 'NAV:UP') { setBuf(''); setPIdx((i) => Math.max(0, i - 1)); return; }
      if (action === 'NAV:DOWN') { setBuf(''); setPIdx((i) => Math.min(activeDef.params.length - 1, i + 1)); return; }
      if (action === 'EVAL' || action === 'NAV:OK') {
        if (buf !== '') {
          const v = parseFloat(buf);
          if (Number.isFinite(v)) setVals((prev) => prev.map((x, i) => (i === pIdx ? v : x)));
          setBuf('');
        }
        if (pIdx + 1 < activeDef.params.length) setPIdx(pIdx + 1);
        else setStep('RESULT');
      }
      return;
    }
    if (step === 'RESULT') {
      if (action === 'EVAL' || action === 'NAV:OK' || action === 'AC') setStep('INPUT');
      if (action === 'CW_BACK') setStep('MENU');
    }
  });

  if (step === 'MENU') {
    const { start, end } = getWindow(DIST_MENU.length, menuIdx, 4);
    const slice = DIST_MENU.slice(start, end);
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex-1 flex flex-col justify-center gap-[1px] font-bold">
          {slice.map((d, i) => (
            <div key={d.id} className={`px-1 leading-tight ${start + i === menuIdx ? INV : ''}`}>
              {d.label}
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
          <span>DISTRIBUTION</span>
          <span>▲▼ [OK]</span>
        </div>
      </div>
    );
  }

  if (step === 'RESULT') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="font-bold border-b border-current/25 pb-[1px]">{activeDef.label}</div>
        <div className="flex-1 flex items-center justify-between font-mono px-1">
          <span className="font-bold text-[12px]">{activeDef.id === 'INVN' ? 'x =' : 'p ='}</span>
          <span className="font-bold text-[16px]">{Number.isFinite(resultVal) ? Number(resultVal.toPrecision(8)) : 'Math ERROR'}</span>
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
          <span>[OK]:Edit</span>
          <span>[↩]:Dist List</span>
        </div>
      </div>
    );
  }

  const { start, end } = getWindow(activeDef.params.length, pIdx, 3);
  const slice = activeDef.params.slice(start, end);
  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
      <div className="font-bold border-b border-current/25 pb-[1px]">{activeDef.label}</div>
      <div className="flex-1 flex flex-col justify-center gap-[1px] font-mono">
        {slice.map((lbl, i) => {
          const absIdx = start + i;
          const active = absIdx === pIdx;
          return (
            <div key={lbl} className={`flex justify-between px-1.5 leading-tight ${active ? `${INV} font-bold` : ''}`}>
              <span>{lbl}</span>
              <span>{active && buf !== '' ? `${buf}_` : vals[absIdx]}</span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
        <span>▲▼:Param  0-9+[OK]</span>
        <span>[↩]:Back</span>
      </div>
    </div>
  );
};

/* ================= SPREADSHEET MODE (CW) ================= */
const SHEET_COLS = ['A', 'B', 'C'] as const;

const SpreadsheetLcdPanel: React.FC<{
  state: CalculatorState;
  onPatchState: (p: Partial<CalculatorState>) => void;
}> = ({ state, onPatchState }) => {
  const [rIdx, setRIdx] = useState(0); // 0..9 -> rows 1..10
  const [cIdx, setCIdx] = useState(0); // 0..2 -> A..C
  const [buf, setBuf] = useState('');
  const [infoLine, setInfoLine] = useState('');

  const activeRef = `${SHEET_COLS[cIdx]}${rIdx + 1}`;
  const activeRaw = state.spreadsheet[activeRef] ?? '';

  useEffect(() => {
    const act = state.cwUi?.cwAppAction;
    if (!act || act.app !== 'SPREADSHEET') return;
    if (act.command === 'INSERT_SUM') {
      onPatchState({ spreadsheet: { ...state.spreadsheet, [activeRef]: `=SUM(${SHEET_COLS[cIdx]}1:${SHEET_COLS[cIdx]}3)` } });
      setInfoLine(`${activeRef}=SUM`);
    } else if (act.command === 'INSERT_MEAN') {
      onPatchState({ spreadsheet: { ...state.spreadsheet, [activeRef]: `=MEAN(${SHEET_COLS[cIdx]}1:${SHEET_COLS[cIdx]}3)` } });
      setInfoLine(`${activeRef}=MEAN`);
    } else if (act.command === 'INSERT_MIN') {
      onPatchState({ spreadsheet: { ...state.spreadsheet, [activeRef]: `=MIN(${SHEET_COLS[cIdx]}1:${SHEET_COLS[cIdx]}3)` } });
      setInfoLine(`${activeRef}=MIN`);
    } else if (act.command === 'INSERT_MAX') {
      onPatchState({ spreadsheet: { ...state.spreadsheet, [activeRef]: `=MAX(${SHEET_COLS[cIdx]}1:${SHEET_COLS[cIdx]}3)` } });
      setInfoLine(`${activeRef}=MAX`);
    } else if (act.command === 'FILL_FORMULA') {
      const next = fillFormula(state.spreadsheet, `=${SHEET_COLS[0]}1*2`, `${SHEET_COLS[cIdx]}1`, `${SHEET_COLS[cIdx]}4`);
      onPatchState({ spreadsheet: next });
      setInfoLine('Filled Formula');
    } else if (act.command === 'FILL_VALUE') {
      const next = fillValue(state.spreadsheet, '10', `${SHEET_COLS[cIdx]}1`, `${SHEET_COLS[cIdx]}4`);
      onPatchState({ spreadsheet: next });
      setInfoLine('Filled Value');
    } else if (act.command === 'COL_STATS') {
      const st = computeSpreadsheetColumnStats(state.spreadsheet, SHEET_COLS[cIdx], 10);
      setInfoLine(st ? `${SHEET_COLS[cIdx]}: n=${st.n} x̄=${fmtNum(st.meanX)}` : 'No numbers');
    } else if (act.command === 'CLEAR') {
      onPatchState({ spreadsheet: {} });
      setInfoLine('Cleared');
    }
  }, [state.cwUi?.cwAppAction?.nonce]);

  useModeKey(state, (action) => {
    setInfoLine('');
    if (action === 'AC') { setBuf(''); return; }
    if (action === 'DEL') {
      if (buf !== '') { setBuf(buf.slice(0, -1)); return; }
      const next = { ...state.spreadsheet };
      delete next[activeRef];
      onPatchState({ spreadsheet: next });
      return;
    }
    const nextNum = parseNumericInput(action, buf);
    if (nextNum !== null) { setBuf(nextNum); return; }
    if (action === 'NAV:UP') { setBuf(''); setRIdx((r) => Math.max(0, r - 1)); return; }
    if (action === 'NAV:DOWN') { setBuf(''); setRIdx((r) => Math.min(9, r + 1)); return; }
    if (action === 'NAV:LEFT') { setBuf(''); setCIdx((c) => Math.max(0, c - 1)); return; }
    if (action === 'NAV:RIGHT') { setBuf(''); setCIdx((c) => Math.min(SHEET_COLS.length - 1, c + 1)); return; }
    if (action === 'EVAL' || action === 'NAV:OK') {
      if (buf !== '') {
        onPatchState({ spreadsheet: { ...state.spreadsheet, [activeRef]: buf } });
        setBuf('');
      }
      setRIdx((r) => Math.min(9, r + 1));
    }
  });

  const { start, end } = getWindow(10, rIdx, 3);
  const rowIndices = Array.from({ length: end - start }, (_, i) => start + i);

  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[8.5px]">
      <div className="flex justify-between font-bold border-b border-current/25 pb-[1px] shrink-0 font-mono">
        <span className="truncate">{activeRef}:{buf !== '' ? `${buf}_` : (activeRaw || '0')}</span>
        <span className="opacity-75 truncate ml-1">{infoLine || 'TOOLS/CAT'}</span>
      </div>
      <div className="flex-1 flex flex-col justify-start font-mono">
        <div className="grid grid-cols-[16px_1fr_1fr_1fr] border-b border-current/20 font-bold text-[8px] opacity-80">
          <span />
          {SHEET_COLS.map((c) => (
            <span key={c} className="text-center">{c}</span>
          ))}
        </div>
        {rowIndices.map((ri) => (
          <div key={ri} className="grid grid-cols-[16px_1fr_1fr_1fr] leading-tight">
            <span className="opacity-70">{ri + 1}</span>
            {SHEET_COLS.map((col, ci) => {
              const ref = `${col}${ri + 1}`;
              const active = ri === rIdx && ci === cIdx;
              let display = '';
              if (active && buf !== '') {
                display = `${buf}_`;
              } else if (state.spreadsheet[ref]) {
                try {
                  display = fmtNum(evalSpreadsheetCellStrict(ref, state.spreadsheet));
                } catch {
                  display = 'ERR';
                }
              }
              return (
                <span key={ref} className={`text-right px-1 truncate border-l border-current/15 ${active ? `${INV} font-bold` : ''}`}>
                  {display}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
        <span>◀▶▲▼:Cell  0-9+[EXE]</span>
        <span>DEL:Clear</span>
      </div>
    </div>
  );
};

/* ================= INEQUALITY MODE (CW) ================= */
const INEQ_MENU: { deg: 2 | 3; op: IneqOp; label: string }[] = [
  { deg: 2, op: '>', label: '1:ax²+bx+c > 0' },
  { deg: 2, op: '<', label: '2:ax²+bx+c < 0' },
  { deg: 2, op: '≥', label: '3:ax²+bx+c ≥ 0' },
  { deg: 2, op: '≤', label: '4:ax²+bx+c ≤ 0' },
  { deg: 3, op: '>', label: '5:ax³+bx²+cx+d > 0' },
  { deg: 3, op: '<', label: '6:ax³+bx²+cx+d < 0' },
];

const IneqLcdPanel: React.FC<{ state: CalculatorState }> = ({ state }) => {
  const [step, setStep] = useState<'MENU' | 'INPUT' | 'RESULT'>('MENU');
  const [menuIdx, setMenuIdx] = useState(0);
  const [active, setActive] = useState(INEQ_MENU[1]);
  const [coeffs, setCoeffs] = useState<number[]>([1, -3, 2]);
  const [cIdx, setCIdx] = useState(0);
  const [buf, setBuf] = useState('');

  const pick = (idx: number) => {
    const item = INEQ_MENU[idx];
    if (!item) return;
    setMenuIdx(idx);
    setActive(item);
    setCoeffs(item.deg === 2 ? [1, -3, 2] : [1, -6, 11, -6]);
    setCIdx(0);
    setBuf('');
    setStep('INPUT');
  };

  const solution = useMemo(() => solvePolynomialInequality(coeffs, active.op), [coeffs, active.op]);

  useModeKey(state, (action) => {
    if (step === 'MENU') {
      if (action.startsWith('CHAR:')) {
        const d = parseInt(action.slice(5), 10);
        if (d >= 1 && d <= INEQ_MENU.length) pick(d - 1);
        return;
      }
      if (action === 'NAV:DOWN') setMenuIdx((i) => (i + 1) % INEQ_MENU.length);
      if (action === 'NAV:UP') setMenuIdx((i) => (i - 1 + INEQ_MENU.length) % INEQ_MENU.length);
      if (action === 'EVAL' || action === 'NAV:OK') pick(menuIdx);
      return;
    }
    if (step === 'INPUT') {
      if (action === 'CW_BACK') { setBuf(''); setStep('MENU'); return; }
      if (action === 'AC') { if (buf !== '') { setBuf(''); return; } setStep('MENU'); return; }
      if (action === 'DEL') { setBuf(buf.slice(0, -1)); return; }
      const nextNum = parseNumericInput(action, buf);
      if (nextNum !== null) { setBuf(nextNum); return; }
      if (action === 'NAV:LEFT' || action === 'NAV:UP') { setBuf(''); setCIdx((i) => Math.max(0, i - 1)); return; }
      if (action === 'NAV:RIGHT' || action === 'NAV:DOWN') { setBuf(''); setCIdx((i) => Math.min(coeffs.length - 1, i + 1)); return; }
      if (action === 'EVAL' || action === 'NAV:OK') {
        if (buf !== '') {
          const v = parseFloat(buf);
          if (Number.isFinite(v)) setCoeffs((prev) => prev.map((x, i) => (i === cIdx ? v : x)));
          setBuf('');
        }
        if (cIdx + 1 < coeffs.length) setCIdx(cIdx + 1);
        else setStep('RESULT');
      }
      return;
    }
    if (step === 'RESULT') {
      if (action === 'EVAL' || action === 'NAV:OK' || action === 'AC') setStep('INPUT');
      if (action === 'CW_BACK') setStep('MENU');
    }
  });

  if (step === 'MENU') {
    const { start, end } = getWindow(INEQ_MENU.length, menuIdx, 4);
    const slice = INEQ_MENU.slice(start, end);
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex-1 flex flex-col justify-center gap-[1px] font-bold">
          {slice.map((m, i) => (
            <div key={m.label} className={`px-1 leading-tight ${start + i === menuIdx ? INV : ''}`}>
              {m.label}
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
          <span>INEQUALITY</span>
          <span>▲▼ [OK]</span>
        </div>
      </div>
    );
  }

  if (step === 'RESULT') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="font-bold border-b border-current/25 pb-[1px]">{active.label}</div>
        <div className="flex-1 flex items-center justify-center font-mono text-[13px] font-bold text-center px-1">
          {solution}
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
          <span>[OK]:Edit</span>
          <span>[↩]:Menu</span>
        </div>
      </div>
    );
  }

  const names = active.deg === 2 ? ['a', 'b', 'c'] : ['a', 'b', 'c', 'd'];
  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
      <div className="font-bold border-b border-current/25 pb-[1px]">{active.label}</div>
      <div className="flex-1 flex items-center justify-center gap-1.5 font-mono">
        {names.map((n, i) => {
          const isCur = i === cIdx;
          return (
            <div key={n} className={`px-1.5 py-0.5 border border-current/35 ${isCur ? `${INV} font-bold border-[var(--calc-lcd-ink)]` : ''}`}>
              <span className="opacity-75 mr-1">{n}:</span>
              <span>{isCur && buf !== '' ? `${buf}_` : fmtNum(coeffs[i] ?? 0)}</span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
        <span>◀▶:Coeff  0-9+[EXE]</span>
        <span>[↩]:Back</span>
      </div>
    </div>
  );
};

/* ================= RATIO MODE (CW) ================= */
const RatioLcdPanel: React.FC<{ state: CalculatorState }> = ({ state }) => {
  const [step, setStep] = useState<'MENU' | 'INPUT' | 'RESULT'>('MENU');
  const [form, setForm] = useState<'A:B=X:D' | 'A:B=C:X'>('A:B=X:D');
  const [vals, setVals] = useState<[number, number, number]>([3, 5, 20]);
  const [fIdx, setFIdx] = useState(0);
  const [buf, setBuf] = useState('');

  const labels = form === 'A:B=X:D' ? ['A', 'B', 'D'] : ['A', 'B', 'C'];
  const xVal = useMemo(() => {
    try {
      return solveRatio(form, vals[0], vals[1], vals[2]);
    } catch {
      return NaN;
    }
  }, [form, vals]);

  useModeKey(state, (action) => {
    if (step === 'MENU') {
      if (action === 'CHAR:1') { setForm('A:B=X:D'); setFIdx(0); setBuf(''); setStep('INPUT'); return; }
      if (action === 'CHAR:2') { setForm('A:B=C:X'); setFIdx(0); setBuf(''); setStep('INPUT'); return; }
      if (action === 'NAV:UP' || action === 'NAV:DOWN') setForm((f) => (f === 'A:B=X:D' ? 'A:B=C:X' : 'A:B=X:D'));
      if (action === 'EVAL' || action === 'NAV:OK') { setFIdx(0); setBuf(''); setStep('INPUT'); }
      return;
    }
    if (step === 'INPUT') {
      if (action === 'CW_BACK') { setBuf(''); setStep('MENU'); return; }
      if (action === 'AC') { if (buf !== '') { setBuf(''); return; } setStep('MENU'); return; }
      if (action === 'DEL') { setBuf(buf.slice(0, -1)); return; }
      const nextNum = parseNumericInput(action, buf);
      if (nextNum !== null) { setBuf(nextNum); return; }
      if (action === 'NAV:UP' || action === 'NAV:LEFT') { setBuf(''); setFIdx((i) => Math.max(0, i - 1)); return; }
      if (action === 'NAV:DOWN' || action === 'NAV:RIGHT') { setBuf(''); setFIdx((i) => Math.min(2, i + 1)); return; }
      if (action === 'EVAL' || action === 'NAV:OK') {
        if (buf !== '') {
          const v = parseFloat(buf);
          if (Number.isFinite(v)) {
            const next: [number, number, number] = [...vals] as [number, number, number];
            next[fIdx] = v;
            setVals(next);
          }
          setBuf('');
        }
        if (fIdx < 2) setFIdx(fIdx + 1);
        else setStep('RESULT');
      }
      return;
    }
    if (step === 'RESULT') {
      if (action === 'EVAL' || action === 'NAV:OK' || action === 'AC') setStep('INPUT');
      if (action === 'CW_BACK') setStep('MENU');
    }
  });

  if (step === 'MENU') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[10px]">
        <div className="font-bold border-b border-current/25 pb-[1px] text-[8.5px]">RATIO</div>
        <div className="flex-1 flex flex-col justify-center gap-1 font-bold font-mono">
          <div className={`px-1.5 py-0.5 ${form === 'A:B=X:D' ? INV : ''}`}>1: A : B = X : D</div>
          <div className={`px-1.5 py-0.5 ${form === 'A:B=C:X' ? INV : ''}`}>2: A : B = C : X</div>
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
          <span>▲▼ / 1–2</span>
          <span>[OK] Select</span>
        </div>
      </div>
    );
  }

  if (step === 'RESULT') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="font-bold border-b border-current/25 pb-[1px]">RATIO ({form})</div>
        <div className="flex-1 flex items-center justify-between font-mono px-1">
          <span className="text-[13px] font-bold">X =</span>
          <span className="text-[18px] font-bold">{Number.isFinite(xVal) ? fmtNum(xVal) : 'Math ERROR'}</span>
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
          <span>[OK]:Edit</span>
          <span>[↩]:Form</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9.5px]">
      <div className="font-bold border-b border-current/25 pb-[1px] text-[8.5px]">RATIO ({form})</div>
      <div className="flex-1 flex items-center justify-center gap-2 font-mono">
        {labels.map((lbl, i) => {
          const isCur = i === fIdx;
          return (
            <div key={lbl} className={`px-2 py-0.5 border border-current/35 ${isCur ? `${INV} font-bold border-[var(--calc-lcd-ink)]` : ''}`}>
              <span className="opacity-75 mr-1">{lbl}=</span>
              <span>{isCur && buf !== '' ? `${buf}_` : fmtNum(vals[i])}</span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
        <span>◀▶:Val  0-9+[EXE]</span>
        <span>[↩]:Form</span>
      </div>
    </div>
  );
};

/* ================= MATH BOX (CW: DICE / COIN) ================= */
const MathBoxLcdPanel: React.FC<{ state: CalculatorState }> = ({ state }) => {
  const [step, setStep] = useState<'MENU' | 'RUN'>('MENU');
  const [tool, setTool] = useState<'DICE' | 'COIN'>('DICE');
  const [counts, setCounts] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [total, setTotal] = useState(0);

  const roll = (t: 'DICE' | 'COIN', trials = 10) => {
    const sides = t === 'DICE' ? 6 : 2;
    setCounts((prev) => {
      const next = prev.length === sides ? [...prev] : Array(sides).fill(0);
      for (let i = 0; i < trials; i++) {
        next[Math.floor(Math.random() * sides)] += 1;
      }
      return next;
    });
    setTotal((n) => n + trials);
  };

  useEffect(() => {
    const act = state.cwUi?.cwAppAction;
    if (!act || act.app !== 'MATHBOX') return;
    if (act.command === 'DICE') { setTool('DICE'); setCounts([0, 0, 0, 0, 0, 0]); setTotal(0); setStep('RUN'); }
    if (act.command === 'COIN') { setTool('COIN'); setCounts([0, 0]); setTotal(0); setStep('RUN'); }
    if (act.command === 'RESET') { setCounts(tool === 'DICE' ? [0, 0, 0, 0, 0, 0] : [0, 0]); setTotal(0); }
  }, [state.cwUi?.cwAppAction?.nonce]);

  useModeKey(state, (action) => {
    if (step === 'MENU') {
      if (action === 'CHAR:1') { setTool('DICE'); setCounts([0, 0, 0, 0, 0, 0]); setTotal(0); setStep('RUN'); return; }
      if (action === 'CHAR:2') { setTool('COIN'); setCounts([0, 0]); setTotal(0); setStep('RUN'); return; }
      if (action === 'NAV:UP' || action === 'NAV:DOWN') setTool((t) => (t === 'DICE' ? 'COIN' : 'DICE'));
      if (action === 'EVAL' || action === 'NAV:OK') {
        setCounts(tool === 'DICE' ? [0, 0, 0, 0, 0, 0] : [0, 0]);
        setTotal(0);
        setStep('RUN');
      }
      return;
    }
    if (action === 'EVAL' || action === 'NAV:OK') { roll(tool, 10); return; }
    if (action === 'NAV:UP' || action === 'NAV:RIGHT') { roll(tool, 1); return; }
    if (action === 'AC') { setCounts(tool === 'DICE' ? [0, 0, 0, 0, 0, 0] : [0, 0]); setTotal(0); return; }
    if (action === 'CW_BACK') setStep('MENU');
  });

  if (step === 'MENU') {
    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[10px]">
        <div className="font-bold border-b border-current/25 pb-[1px] text-[8.5px]">MATH BOX</div>
        <div className="flex-1 flex flex-col justify-center gap-1 font-bold">
          <div className={`px-1.5 py-0.5 ${tool === 'DICE' ? INV : ''}`}>1: Dice Roll (1–6)</div>
          <div className={`px-1.5 py-0.5 ${tool === 'COIN' ? INV : ''}`}>2: Coin Toss (H/T)</div>
        </div>
        <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
          <span>▲▼ / 1–2</span>
          <span>[OK] Start</span>
        </div>
      </div>
    );
  }

  const labels = tool === 'DICE' ? ['1', '2', '3', '4', '5', '6'] : ['H', 'T'];
  const maxVal = Math.max(1, ...counts);

  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[8.5px]">
      <div className="flex justify-between font-bold border-b border-current/25 pb-[1px]">
        <span>{tool === 'DICE' ? 'DICE ROLL' : 'COIN TOSS'}</span>
        <span>Trials: {total}</span>
      </div>
      <div className="flex-1 flex items-end justify-around gap-1.5 px-1 py-1">
        {labels.map((lbl, i) => {
          const c = counts[i] ?? 0;
          const hPct = Math.round((c / maxVal) * 100);
          return (
            <div key={lbl} className="flex flex-col items-center flex-1 h-full justify-end">
              <span className="text-[7.5px] font-mono leading-none mb-[1px]">{c}</span>
              <div className="w-full flex-1 flex items-end justify-center">
                <div className="w-4 bg-[var(--calc-lcd-ink)] transition-all" style={{ height: `${Math.max(6, hPct)}%` }} />
              </div>
              <span className="text-[8px] font-bold leading-none mt-[1px]">{lbl}</span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
        <span>[EXE]:+10  ▲:+1</span>
        <span>[AC]:Reset [↩]:Back</span>
      </div>
    </div>
  );
};

/* ================= PERIODIC TABLE ================= */
const PeriodicLcdPanel: React.FC<{ state: CalculatorState }> = ({ state }) => {
  const [idx, setIdx] = useState(0);
  const el = PERIODIC_ELEMENTS[idx] ?? PERIODIC_ELEMENTS[0];

  useModeKey(state, (action) => {
    if (action === 'NAV:RIGHT' || action === 'NAV:DOWN') setIdx((i) => (i + 1) % PERIODIC_ELEMENTS.length);
    if (action === 'NAV:LEFT' || action === 'NAV:UP') setIdx((i) => (i - 1 + PERIODIC_ELEMENTS.length) % PERIODIC_ELEMENTS.length);
  });

  return (
    <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
      <div className="flex justify-between font-bold border-b border-current/25 pb-[1px]">
        <span>PERIODIC TABLE</span>
        <span>Z = {el.z}</span>
      </div>
      <div className="flex-1 flex items-center justify-between px-1">
        <div className="flex items-baseline gap-2">
          <span className={`px-1.5 py-0.5 text-[15px] font-bold font-mono ${INV}`}>{el.symbol}</span>
          <span className="text-[11px] font-bold">{el.name}</span>
        </div>
        <span className="font-mono text-[10px] font-bold">{el.mass} u</span>
      </div>
      <div className="flex justify-between text-[7.5px] opacity-75 border-t border-current/20 pt-[1px]">
        <span>◀▶:Browse Elements</span>
        <span>{idx + 1}/{PERIODIC_ELEMENTS.length}</span>
      </div>
    </div>
  );
};

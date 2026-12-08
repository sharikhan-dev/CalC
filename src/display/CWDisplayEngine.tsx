import React from 'react';
import type { CalculatorState } from '../core/stateMachine';
import type { VariableName } from '../core/types';
import { MODEL_REGISTRY } from '../models/registry';
import { SCIENTIFIC_CONSTANTS, UNIT_CONVERSIONS } from '../engine/constants';
import { ExactResultRenderer, MathExprRenderer } from '../ui/MathNodeRenderer';
import { ModePanel } from '../ui/ModePanels';
import { computeIndicators } from './IndicatorManager';
import type { DisplayEngineProps } from './ESDisplayEngine';

const FULL_PANEL_MODES = new Set([
  'STAT', 'TABLE', 'EQN', 'MATRIX', 'VECTOR', 'DIST', 'SPREADSHEET', 'INEQ', 'RATIO', 'MATHBOX', 'PERIODIC',
]);

/**
 * CWDisplayEngine — Separate High-Resolution ClassWiz LCD engine for FX-991CW.
 * Features hi-res typography, icon-tile HOME launcher, CATALOG menu, and ClassWiz status header.
 */
export const CWDisplayEngine: React.FC<DisplayEngineProps> = ({
  state,
  cursorBlinkMs,
  onPatchState,
  onAction,
}) => {
  const ind = computeIndicators(state);
  const bundle = MODEL_REGISTRY[state.model];
  const isFullPanel = FULL_PANEL_MODES.has(state.mode) && !state.menu;
  const blinkStyle = { animationDuration: `${cursorBlinkMs * 2}ms` };

  return (
    <div
      className="lcd-hires relative w-full h-full rounded-[5px] overflow-hidden flex flex-col justify-between px-2.5 py-1.5 select-none"
      style={{
        backgroundColor: bundle.display.screenBg,
        color: bundle.display.screenInk,
        fontFamily: 'var(--font-sans)',
        boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.22), inset 0 0 0 1px rgba(0,0,0,0.12)',
      }}
    >
      {/* ClassWiz Hi-Res Status Bar */}
      <div className="flex items-center justify-between text-[8.5px] font-semibold tracking-tight border-b border-current/15 pb-[2px] mb-[2px] shrink-0">
        <div className="flex items-center gap-1">
          <span className={`px-1 rounded-[2px] ${ind.shift ? 'bg-current text-[var(--calc-lcd-bg)]' : 'opacity-20'}`}>S</span>
          <span className={`px-1 rounded-[2px] ${ind.alpha ? 'bg-current text-[var(--calc-lcd-bg)]' : 'opacity-20'}`}>A</span>
          <span className={ind.memoryM ? 'opacity-100 font-bold' : 'opacity-20'}>M</span>
          <span className="px-1 rounded-[2px] bg-current/12 font-bold text-[8px]">
            {ind.activeModeShort ?? 'CALC'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          {ind.overwrite && <span className="bg-current text-[var(--calc-lcd-bg)] px-1 rounded-[2px] text-[7.5px]">OVR</span>}
          <span className="px-1 rounded-[2px] bg-current text-[var(--calc-lcd-bg)] leading-tight text-[8px] font-bold">
            {ind.angleChar}
          </span>
          <span className={ind.fix ? 'opacity-100 font-bold' : 'opacity-20'}>FIX</span>
          <span className={ind.sci ? 'opacity-100 font-bold' : 'opacity-20'}>SCI</span>
          <span className={ind.hasReplay ? 'opacity-85' : 'opacity-20'}>▲▼</span>
        </div>
      </div>

      {/* ClassWiz Body */}
      <div className="flex-1 overflow-hidden flex flex-col justify-between relative">
        {state.error ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center">
            <div className="px-2.5 py-0.5 bg-current text-[var(--calc-lcd-bg)] rounded-[3px] text-[13px] font-bold">
              {state.error.type}
            </div>
            <div className="text-[9px] opacity-80 mt-2 flex gap-3 font-mono">
              <span>[AC]: Cancel</span>
              <span>[◀][▶]: Goto</span>
            </div>
          </div>
        ) : state.menu ? (
          <CWMenuView state={state} onPatchState={onPatchState} onAction={onAction} />
        ) : isFullPanel ? (
          <ModePanel state={state} onPatchState={onPatchState} onAction={onAction} />
        ) : (
          <>
            {state.mode === 'BASE-N' && (
              <ModePanel state={state} onPatchState={onPatchState} onAction={onAction} />
            )}
            <div className="flex-1 flex items-start overflow-x-auto overflow-y-hidden text-[16px] leading-snug pt-1">
              {state.expr.length === 0 && !state.result ? (
                <span
                  aria-label="Calculator cursor ready"
                  className="lcd-cursor inline-block w-[2px] h-[19px] bg-current rounded-[0.5px]"
                  style={blinkStyle}
                />
              ) : (
                <MathExprRenderer
                  nodes={state.expr}
                  cursor={state.cursor}
                  showCursor={!state.result}
                  overwrite={state.insertOverwrite}
                />
              )}
            </div>
            <div className="flex items-end justify-between gap-2 min-h-[28px] pt-0.5">
              <div className="text-[9px] font-mono opacity-75 truncate">
                {state.result?.secondary
                  ? `${state.result.secondary.label}=${Number(state.result.secondary.value.toPrecision(7))}`
                  : state.statusToast ?? ''}
              </div>
              <div className="text-[20px] font-bold leading-none text-right tabular-nums overflow-x-auto">
                {state.result && (
                  <ExactResultRenderer
                    result={state.result}
                    setup={state.setup}
                    forceDecimal={state.forceDecimal}
                    forceMixed={state.forceMixed}
                    forceDMS={state.forceDMS}
                    engShift={state.engShift}
                  />
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const CWMenuView: React.FC<{
  state: CalculatorState;
  onPatchState: (p: Partial<CalculatorState>) => void;
  onAction: (action: string) => void;
}> = ({ state, onPatchState, onAction }) => {
  const menu = state.menu!;
  const bundle = MODEL_REGISTRY[state.model];

  if (menu.type === 'CW_HOME' || menu.type === 'MODE') {
    return (
      <div className="flex-1 overflow-y-auto">
        <div className="flex justify-between items-center text-[8.5px] font-bold border-b border-current/20 pb-0.5 mb-1 sticky top-0 bg-[var(--calc-lcd-bg)]">
          <span>HOME</span>
          <button type="button" onClick={() => onPatchState({ menu: null })} className="underline">BACK</button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {bundle.modes.map((app) => (
            <button
              key={app.id}
              type="button"
              onClick={() => onAction(`MODE:${app.id}`)}
              className={`flex flex-col items-center justify-center py-1 px-1 rounded-[3px] border text-center transition-colors ${
                state.mode === app.id
                  ? 'bg-current text-[var(--calc-lcd-bg)] border-current font-bold'
                  : 'border-current/25 hover:bg-current/10'
              }`}
            >
              <span className="text-[11px] font-mono leading-none mb-0.5">{app.icon ?? '■'}</span>
              <span className="text-[8.5px] leading-tight truncate w-full">{app.label}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_CATALOG') {
    const items = [
      { label: '∫dx Integral', action: 'TPL:integral' },
      { label: 'd/dx Deriv', action: 'TPL:deriv' },
      { label: 'Σ Sum', action: 'TPL:sum' },
      { label: 'Hyperbolic', action: 'MENU:HYP' },
      { label: 'Constants', action: 'MENU:CONST' },
      { label: 'Unit Conv', action: 'MENU:CONV' },
      { label: 'GCD(', action: 'FUNC:GCD' },
      { label: 'LCM(', action: 'FUNC:LCM' },
      { label: 'Conjg(', action: 'FUNC:Conjg' },
      { label: 'Arg(', action: 'FUNC:Arg' },
      { label: 'RanInt#(', action: 'FUNC:RanInt' },
      { label: 'Angle Unit', action: 'MENU:DRG' },
    ];
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-0.5 mb-1">
          <span>CATALOG</span>
          <button type="button" onClick={() => onPatchState({ menu: null })} className="underline">ESC</button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {items.map((it) => (
            <button key={it.label} type="button" onClick={() => onAction(it.action)} className="text-left px-1.5 py-0.5 rounded-[3px] border border-current/25 font-semibold hover:bg-current/15 truncate">
              {it.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_QR') {
    const shareUrl = `${window.location.origin}/#/991cw`;
    return (
      <div className="flex-1 flex items-center justify-between gap-2 text-[9px] px-1">
        <div className="space-y-1">
          <div className="font-bold text-[10px]">QR SHARE LINK</div>
          <div className="opacity-80 break-all font-mono text-[8px]">{shareUrl}</div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(shareUrl).catch(() => {});
              onPatchState({ menu: null, statusToast: 'Link copied' });
            }}
            className="px-2 py-0.5 bg-current text-[var(--calc-lcd-bg)] rounded-[3px] font-bold"
          >
            Copy Link
          </button>
        </div>
        <svg viewBox="0 0 21 21" className="w-14 h-14 shrink-0 fill-current border border-current p-0.5">
          <rect x="0" y="0" width="7" height="7" /><rect x="1" y="1" width="5" height="5" fill="var(--calc-lcd-bg)" /><rect x="2" y="2" width="3" height="3" />
          <rect x="14" y="0" width="7" height="7" /><rect x="15" y="1" width="5" height="5" fill="var(--calc-lcd-bg)" /><rect x="16" y="2" width="3" height="3" />
          <rect x="0" y="14" width="7" height="7" /><rect x="1" y="15" width="5" height="5" fill="var(--calc-lcd-bg)" /><rect x="2" y="16" width="3" height="3" />
          <rect x="9" y="3" width="2" height="2" /><rect x="9" y="8" width="3" height="3" /><rect x="14" y="10" width="4" height="2" /><rect x="14" y="15" width="5" height="3" />
        </svg>
      </div>
    );
  }

  if (menu.type === 'SETUP') {
    return (
      <div className="flex-1 overflow-y-auto text-[9px] space-y-1">
        <div className="flex justify-between font-bold border-b border-current/20 pb-0.5">
          <span>SETTINGS</span>
          <button type="button" onClick={() => onPatchState({ menu: null })} className="underline">DONE</button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <button type="button" onClick={() => onPatchState({ setup: { ...state.setup, ioFormat: state.setup.ioFormat === 'MthIO' ? 'LineIO' : 'MthIO' } })} className="text-left px-1.5 py-0.5 rounded-[3px] border border-current/25">Input: <b>{state.setup.ioFormat}</b></button>
          <button type="button" onClick={() => { const o = ['DEG', 'RAD', 'GRA'] as const; onPatchState({ setup: { ...state.setup, angleUnit: o[(o.indexOf(state.setup.angleUnit) + 1) % 3] } }); }} className="text-left px-1.5 py-0.5 rounded-[3px] border border-current/25">Angle: <b>{state.setup.angleUnit}</b></button>
          <button type="button" onClick={() => { const o = ['NORM1', 'NORM2', 'FIX', 'SCI'] as const; onPatchState({ setup: { ...state.setup, numberFormat: o[(o.indexOf(state.setup.numberFormat) + 1) % 4] } }); }} className="text-left px-1.5 py-0.5 rounded-[3px] border border-current/25">Format: <b>{state.setup.numberFormat}</b></button>
          <button type="button" onClick={() => onPatchState({ setup: { ...state.setup, fractionFormat: state.setup.fractionFormat === 'd/c' ? 'ab/c' : 'd/c' } })} className="text-left px-1.5 py-0.5 rounded-[3px] border border-current/25">Fraction: <b>{state.setup.fractionFormat}</b></button>
        </div>
      </div>
    );
  }

  if (menu.type === 'CLR') {
    if (menu.clrChoice) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center text-center text-[10.5px]">
          <div className="font-bold">Initialize {menu.clrChoice}?</div>
          <div className="flex gap-2 mt-2 text-[9.5px]">
            <button type="button" onClick={() => onAction('EVAL')} className="px-2.5 py-0.5 bg-current text-[var(--calc-lcd-bg)] rounded-[3px] font-bold">Yes (EXE)</button>
            <button type="button" onClick={() => onPatchState({ menu: null })} className="px-2.5 py-0.5 border border-current/40 rounded-[3px] font-bold">Cancel</button>
          </div>
        </div>
      );
    }
    return (
      <div className="flex-1 flex flex-col justify-center space-y-1 text-[10px]">
        <div className="font-bold border-b border-current/20">Reset</div>
        <button type="button" onClick={() => onAction('CHAR:1')} className="text-left px-1 hover:bg-current/15">1: Settings &amp; Data</button>
        <button type="button" onClick={() => onAction('CHAR:2')} className="text-left px-1 hover:bg-current/15">2: Variable Memory</button>
        <button type="button" onClick={() => onAction('CHAR:3')} className="text-left px-1 hover:bg-current/15">3: Initialize All</button>
      </div>
    );
  }

  if (menu.type === 'STO' || menu.type === 'RCL') {
    const vars: VariableName[] = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 mb-1">
          <span>{menu.type === 'STO' ? 'STORE VARIABLE' : 'VARIABLE LIST'}</span>
          <button type="button" onClick={() => onPatchState({ menu: null })} className="underline">ESC</button>
        </div>
        <div className="grid grid-cols-3 gap-1 font-mono">
          {vars.map((v) => (
            <button key={v} type="button" onClick={() => onAction(`VAR:${v}`)} className="flex justify-between px-1.5 py-0.5 rounded-[3px] border border-current/25 hover:bg-current/15">
              <b>{v}</b><span className="truncate ml-1">{Number(state.vars[v].toPrecision(4))}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'CONST' || menu.type === 'CONV') {
    const isConst = menu.type === 'CONST';
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 mb-0.5 sticky top-0 bg-[var(--calc-lcd-bg)]">
          <span>{isConst ? 'SCIENTIFIC CONSTANTS' : 'UNIT CONVERSIONS'}</span>
          <button type="button" onClick={() => onPatchState({ menu: null })} className="underline">ESC</button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {isConst
            ? SCIENTIFIC_CONSTANTS.map((c) => (
                <button key={c.code} type="button" onClick={() => onAction(`INSERT_CONST:${c.code}`)} className="text-left px-1 py-0.5 rounded-[2px] border border-current/20 truncate hover:bg-current/15">
                  <b>{c.symbol}</b> {c.name}
                </button>
              ))
            : UNIT_CONVERSIONS.map((c) => (
                <button key={c.code} type="button" onClick={() => onAction(`INSERT_CONV:${c.code}`)} className="text-left px-1 py-0.5 rounded-[2px] border border-current/20 truncate hover:bg-current/15">
                  {c.label}
                </button>
              ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'HYP') {
    const items = [
      { l: 'sinh', fn: 'sinh' }, { l: 'cosh', fn: 'cosh' }, { l: 'tanh', fn: 'tanh' },
      { l: 'sinh⁻¹', fn: 'asinh' }, { l: 'cosh⁻¹', fn: 'acosh' }, { l: 'tanh⁻¹', fn: 'atanh' },
    ];
    return (
      <div className="flex-1 grid grid-cols-3 gap-1 items-center text-[9.5px]">
        {items.map((h) => (
          <button key={h.fn} type="button" onClick={() => onAction(`FUNC:${h.fn}`)} className="px-1.5 py-1 rounded-[3px] border border-current/30 font-semibold hover:bg-current/15">
            {h.l}
          </button>
        ))}
      </div>
    );
  }

  if (menu.type === 'DRG') {
    return (
      <div className="flex-1 flex flex-col justify-center gap-1.5 text-[10px]">
        <div className="font-bold border-b border-current/20">Angle Unit</div>
        <div className="grid grid-cols-3 gap-1.5">
          <button type="button" onClick={() => onAction('CHAR:°')} className="py-1 rounded-[3px] border border-current/30 font-bold">Degree (°)</button>
          <button type="button" onClick={() => onAction('CHAR:ʳ')} className="py-1 rounded-[3px] border border-current/30 font-bold">Radian (ʳ)</button>
          <button type="button" onClick={() => onAction('CHAR:ᵍ')} className="py-1 rounded-[3px] border border-current/30 font-bold">Gradian (ᵍ)</button>
        </div>
      </div>
    );
  }

  if (menu.type === 'CALC_PROMPT' || menu.type === 'SOLVE_PROMPT') {
    const vars = menu.promptVars ?? [];
    const curVar = vars[menu.promptIndex ?? 0] ?? 'X';
    return (
      <div className="flex-1 flex flex-col justify-between py-0.5">
        <div className="text-[9.5px] font-bold">{menu.type === 'SOLVE_PROMPT' ? `SOLVE (${curVar})` : `CALC (${curVar})`}</div>
        <div className="text-[17px] font-bold flex justify-between">
          <span>{curVar} =</span>
          <span className="font-mono">{menu.promptInput || state.vars[curVar]}</span>
        </div>
        <div className="flex justify-end">
          <button type="button" onClick={() => onAction('EVAL')} className="px-2 py-0.5 bg-current text-[var(--calc-lcd-bg)] rounded-[3px] text-[9px] font-bold">
            Execute (EXE)
          </button>
        </div>
      </div>
    );
  }

  return null;
};

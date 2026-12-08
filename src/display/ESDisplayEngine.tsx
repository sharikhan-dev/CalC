import React, { useEffect, useRef, useState } from 'react';
import type { CalculatorState } from '../core/stateMachine';
import type { VariableName } from '../core/types';
import { MODEL_REGISTRY } from '../models/registry';
import { SCIENTIFIC_CONSTANTS_991ES, UNIT_CONVERSIONS } from '../engine/constants';
import { ExactResultRenderer, MathExprRenderer } from '../ui/MathNodeRenderer';
import { ModePanel } from '../ui/ModePanels';
import { computeIndicators } from './IndicatorManager';

export interface DisplayEngineProps {
  state: CalculatorState;
  cursorBlinkMs: number;
  onPatchState: (patch: Partial<CalculatorState>) => void;
  onAction: (action: string) => void;
}

const FULL_PANEL_MODES = new Set([
  'STAT', 'TABLE', 'EQN', 'MATRIX', 'VECTOR', 'DIST', 'SPREADSHEET', 'INEQ', 'RATIO', 'MATHBOX', 'PERIODIC',
]);

const INV = 'bg-[var(--calc-lcd-ink)] text-[var(--calc-lcd-bg)]';

/**
 * ESDisplayEngine — Dedicated Dot-Matrix LCD layout for FX-82ES PLUS & FX-991ES PLUS.
 * Pure non-touch hardware LCD: numbered ES menus, inverted monochrome highlights,
 * monospace dot-matrix grid, and ES error framing.
 */
export const ESDisplayEngine: React.FC<DisplayEngineProps> = ({
  state,
  cursorBlinkMs,
  onPatchState,
  onAction,
}) => {
  const ind = computeIndicators(state);
  const bundle = MODEL_REGISTRY[state.model];
  const isFullPanel = FULL_PANEL_MODES.has(state.mode) && !state.menu;
  const blinkStyle = { animationDuration: `${cursorBlinkMs * 2}ms` };
  const exprScrollRef = useRef<HTMLDivElement | null>(null);
  const [overflowArrows, setOverflowArrows] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false,
  });

  useEffect(() => {
    const el = exprScrollRef.current;
    if (!el) return;
    el.scrollLeft = el.scrollWidth;
    setOverflowArrows({
      left: el.scrollLeft > 2,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
    });
  }, [state.expr, state.cursor]);

  return (
    <div
      className="lcd-dot-matrix relative w-full h-full rounded-[5px] overflow-hidden flex flex-col justify-between px-2.5 py-1.5 select-none pointer-events-none"
      style={{
        backgroundColor: bundle.display.screenBg,
        color: bundle.display.screenInk,
        fontFamily: 'var(--font-mono)',
        boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.32), inset 0 0 0 1px rgba(0,0,0,0.14)',
      }}
    >
      {/* ES Top Status Annunciator Strip */}
      <div className="flex items-center justify-between text-[8px] font-bold tracking-tight border-b border-current/20 pb-[2px] mb-[2px] shrink-0">
        <div className="flex items-center gap-1">
          <span className={`px-[2.5px] leading-tight ${ind.shift ? INV : 'opacity-20'}`}>S</span>
          <span className={`px-[2.5px] leading-tight ${ind.alpha ? INV : 'opacity-20'}`}>A</span>
          <span className={ind.memoryM ? 'opacity-100' : 'opacity-20'}>M</span>
          <span className={`px-[2px] leading-tight ${ind.sto ? INV : 'opacity-20'}`}>STO</span>
          <span className={`px-[2px] leading-tight ${ind.rcl ? INV : 'opacity-20'}`}>RCL</span>
          {ind.activeModeShort && (
            <span className={`${INV} px-1 text-[7.5px] leading-tight`}>
              {ind.activeModeShort}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {ind.overwrite && <span className={`${INV} px-0.5 text-[7px] leading-tight`}>INS</span>}
          <span className="px-[2.5px] border border-current/70 leading-none py-[0.5px]">{ind.angleChar}</span>
          <span className={ind.fix ? 'opacity-100' : 'opacity-20'}>FIX</span>
          <span className={ind.sci ? 'opacity-100' : 'opacity-20'}>SCI</span>
          <span className={ind.mathIO ? 'opacity-100' : 'opacity-20'}>Math</span>
          <span className={ind.hasReplay ? 'opacity-90' : 'opacity-20'}>▲▼</span>
          <span className={ind.disp ? 'opacity-100' : 'opacity-20'}>Disp</span>
        </div>
      </div>

      {/* ES Screen Body */}
      <div className="flex-1 overflow-hidden flex flex-col justify-between relative">
        {state.error ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-1">
            <div className="text-[14.5px] font-bold tracking-tight">{state.error.type}</div>
            <div className="text-[9px] opacity-85 mt-2 flex gap-4 font-semibold">
              <span>[AC] :Cancel</span>
              <span>[◀][▶]:Goto</span>
            </div>
          </div>
        ) : state.menu ? (
          <ESMenuView state={state} />
        ) : isFullPanel ? (
          <ModePanel state={state} onPatchState={onPatchState} onAction={onAction} />
        ) : (
          <>
            {state.mode === 'BASE-N' && (
              <ModePanel state={state} onPatchState={onPatchState} onAction={onAction} />
            )}
            <div className="relative flex-1 flex items-start overflow-hidden pt-1">
              {overflowArrows.left && (
                <span aria-hidden="true" className="text-[9px] font-bold pr-0.5 pt-1 opacity-85 shrink-0">
                  ◀
                </span>
              )}
              <div
                ref={exprScrollRef}
                className="flex-1 flex items-start overflow-hidden text-[15.5px] leading-snug"
              >
                {state.expr.length === 0 && !state.result ? (
                  <span
                    aria-label="Calculator cursor ready"
                    className="lcd-cursor inline-block w-[2.5px] h-[19px] bg-[var(--calc-lcd-ink)]"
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
              {overflowArrows.right && (
                <span aria-hidden="true" className="text-[9px] font-bold pl-0.5 pt-1 opacity-85 shrink-0">
                  ▶
                </span>
              )}
            </div>
            <div className="flex items-end justify-between gap-2 min-h-[28px] pt-0.5">
              <div className="text-[9px] opacity-75 truncate">
                {state.result?.secondary
                  ? `${state.result.secondary.label}=${Number(state.result.secondary.value.toPrecision(7))}`
                  : state.statusToast ?? ''}
              </div>
              <div className="text-[19px] font-bold leading-none text-right tabular-nums overflow-hidden">
                {state.result && (
                  <ExactResultRenderer
                    result={state.result}
                    setup={state.setup}
                    forceDecimal={
                      state.forceDecimal ||
                      state.setup.ioFormat === 'LineIO' ||
                      state.setup.mathOutput === 'LineO'
                    }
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

const ESMenuView: React.FC<{ state: CalculatorState }> = ({ state }) => {
  const menu = state.menu!;
  const bundle = MODEL_REGISTRY[state.model];

  if (menu.type === 'MODE') {
    const is82 = bundle.modes.length <= 3;
    const selectedIdx = Math.min(
      bundle.modes.length - 1,
      Math.max(0, menu.selectedIndex ?? Math.max(0, bundle.modes.findIndex((m) => m.id === state.mode)))
    );

    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden">
        <div
          className={
            is82
              ? 'flex flex-col justify-center gap-[3px] flex-1 text-[11px]'
              : 'grid grid-cols-2 gap-x-2 gap-y-[2px] flex-1 content-center text-[9.5px]'
          }
        >
          {bundle.modes.map((m, idx) => {
            const focused = idx === selectedIdx;
            const current = state.mode === m.id;
            return (
              <div
                key={m.id}
                className={`flex items-center justify-between px-1.5 py-[1px] font-bold leading-tight ${
                  focused ? INV : ''
                }`}
              >
                <span className="truncate">
                  {m.index}:{m.label}
                </span>
                {current && <span className="text-[8px] ml-1">{focused ? '◀' : '●'}</span>}
              </div>
            );
          })}
        </div>
        <div className="flex justify-between items-center text-[7.5px] opacity-75 border-t border-current/20 pt-[1px] shrink-0">
          <span>MODE</span>
          <span>1–{bundle.modes.length} or ▲▼ [=]</span>
        </div>
      </div>
    );
  }

  if (menu.type === 'SETUP') {
    const page = menu.page ?? 0;
    if (menu.setupSubMenu === 'MTHIO') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1 text-[10px]">
          <div className="font-bold border-b border-current/25 pb-[1px]">Result Format?</div>
          <div className={`px-1 py-[1px] font-bold ${state.setup.mathOutput === 'MathO' ? INV : ''}`}>
            1:MathO (MathI/MathO)
          </div>
          <div className={`px-1 py-[1px] font-bold ${state.setup.mathOutput === 'LineO' ? INV : ''}`}>
            2:LineO (MathI/LineO)
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'FIX' || menu.setupSubMenu === 'SCI') {
      const curVal = menu.setupSubMenu === 'FIX' ? state.setup.fixDigits : state.setup.sciDigits;
      return (
        <div className="flex-1 flex flex-col justify-center gap-1.5 text-[10px]">
          <div className="font-bold border-b border-current/25 pb-[1px]">
            {menu.setupSubMenu === 'FIX' ? 'Fix 0~9?' : 'Sci 0~9?'}
          </div>
          <div className="grid grid-cols-5 gap-1 text-center font-bold">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <div
                key={n}
                className={`border border-current/40 py-[1px] ${curVal === n ? INV : ''}`}
              >
                {n}
              </div>
            ))}
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'NORM') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1.5 text-[10px]">
          <div className="font-bold border-b border-current/25 pb-[1px]">Norm 1~2?</div>
          <div className="grid grid-cols-2 gap-1.5 text-center font-bold">
            <div className={`border border-current/40 py-1 ${state.setup.numberFormat === 'NORM1' ? INV : ''}`}>1:Norm 1</div>
            <div className={`border border-current/40 py-1 ${state.setup.numberFormat === 'NORM2' ? INV : ''}`}>2:Norm 2</div>
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'STAT_FREQ') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1.5 text-[10px]">
          <div className="font-bold border-b border-current/25 pb-[1px]">Frequency?</div>
          <div className="grid grid-cols-2 gap-1.5 text-center font-bold">
            <div className={`border border-current/40 py-1 ${state.setup.statFreq ? INV : ''}`}>1:ON</div>
            <div className={`border border-current/40 py-1 ${!state.setup.statFreq ? INV : ''}`}>2:OFF</div>
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'DISP') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1.5 text-[10px]">
          <div className="font-bold border-b border-current/25 pb-[1px]">Decimal Mark?</div>
          <div className="grid grid-cols-2 gap-1.5 text-center font-bold">
            <div className={`border border-current/40 py-1 ${state.setup.decimalMark === 'DOT' ? INV : ''}`}>1:Dot</div>
            <div className={`border border-current/40 py-1 ${state.setup.decimalMark === 'COMMA' ? INV : ''}`}>2:Comma</div>
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'CMPLX_FMT') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1.5 text-[10px]">
          <div className="font-bold border-b border-current/25 pb-[1px]">CMPLX Output?</div>
          <div className="grid grid-cols-2 gap-1.5 text-center font-bold">
            <div className={`border border-current/40 py-1 ${state.setup.complexOutput === 'a+bi' ? INV : ''}`}>1:a+bi</div>
            <div className={`border border-current/40 py-1 ${state.setup.complexOutput === 'r<theta' ? INV : ''}`}>2:r∠θ</div>
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'ENG_SYM') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1.5 text-[10px]">
          <div className="font-bold border-b border-current/25 pb-[1px]">ENG Symbol?</div>
          <div className="grid grid-cols-2 gap-1.5 text-center font-bold">
            <div className={`border border-current/40 py-1 ${state.setup.engSymbols ? INV : ''}`}>1:ON</div>
            <div className={`border border-current/40 py-1 ${!state.setup.engSymbols ? INV : ''}`}>2:OFF</div>
          </div>
        </div>
      );
    }

    if (page === 0) {
      return (
        <div className="flex-1 flex flex-col justify-between text-[9px] overflow-hidden">
          <div className="grid grid-cols-2 gap-x-2 gap-y-[2px] font-bold flex-1 content-center">
            <div className={`px-1 ${state.setup.ioFormat === 'MthIO' ? INV : ''}`}>1:MthIO</div>
            <div className={`px-1 ${state.setup.ioFormat === 'LineIO' ? INV : ''}`}>2:LineIO</div>
            <div className={`px-1 ${state.setup.angleUnit === 'DEG' ? INV : ''}`}>3:Deg</div>
            <div className={`px-1 ${state.setup.angleUnit === 'RAD' ? INV : ''}`}>4:Rad</div>
            <div className={`px-1 ${state.setup.angleUnit === 'GRA' ? INV : ''}`}>5:Gra</div>
            <div className={`px-1 ${state.setup.numberFormat === 'FIX' ? INV : ''}`}>6:Fix</div>
            <div className={`px-1 ${state.setup.numberFormat === 'SCI' ? INV : ''}`}>7:Sci</div>
            <div className={`px-1 ${state.setup.numberFormat.startsWith('NORM') ? INV : ''}`}>8:Norm</div>
          </div>
          <div className="flex justify-between items-center text-[7.5px] opacity-80 border-t border-current/20 pt-[1px] shrink-0">
            <span>SETUP 1/2</span>
            <span>▼ Page 2</span>
          </div>
        </div>
      );
    }

    return (
      <div className="flex-1 flex flex-col justify-between text-[9px] overflow-hidden">
        <div className="grid grid-cols-2 gap-x-2 gap-y-[2px] font-bold flex-1 content-center">
          <div className={`px-1 ${state.setup.fractionFormat === 'ab/c' ? INV : ''}`}>1:ab/c</div>
          <div className={`px-1 ${state.setup.fractionFormat === 'd/c' ? INV : ''}`}>2:d/c</div>
          <div className="px-1">3:STAT</div>
          <div className="px-1">4:Disp</div>
          {state.model !== '82es' && (
            <>
              <div className="px-1">5:CMPLX</div>
              <div className="px-1">6:ENG Sym</div>
            </>
          )}
        </div>
        <div className="flex justify-between items-center text-[7.5px] opacity-80 border-t border-current/20 pt-[1px] shrink-0">
          <span>SETUP 2/2</span>
          <span>▲ Page 1</span>
        </div>
      </div>
    );
  }

  if (menu.type === 'CLR') {
    if (menu.clrChoice) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center text-center text-[11px]">
          <div className="font-bold">Reset {menu.clrChoice}?</div>
          <div className="flex gap-3 mt-2 text-[9.5px]">
            <span className={`px-2 py-0.5 font-bold ${INV}`}>[=] : Yes</span>
            <span className="px-2 py-0.5 border border-current/45 font-bold">[AC] : Cancel</span>
          </div>
        </div>
      );
    }
    return (
      <div className="flex-1 flex flex-col justify-center space-y-0.5 text-[10.5px]">
        <div className="font-bold border-b border-current/25">Clear?</div>
        <div className="px-1 font-bold">1:Setup</div>
        <div className="px-1 font-bold">2:Memory</div>
        <div className="px-1 font-bold">3:All</div>
      </div>
    );
  }

  if (menu.type === 'DRG') {
    return (
      <div className="flex-1 flex flex-col justify-center gap-1.5 text-[10.5px]">
        <div className="font-bold border-b border-current/25">DRG▸</div>
        <div className="grid grid-cols-3 gap-1.5 text-center font-bold">
          <div className="py-1 border border-current/40">1:°</div>
          <div className="py-1 border border-current/40">2:ʳ</div>
          <div className="py-1 border border-current/40">3:ᵍ</div>
        </div>
      </div>
    );
  }

  if (menu.type === 'HYP') {
    const items = ['1:sinh', '2:cosh', '3:tanh', '4:sinh⁻¹', '5:cosh⁻¹', '6:tanh⁻¹'];
    return (
      <div className="flex-1 flex flex-col justify-center gap-1 text-[9.5px]">
        <div className="font-bold border-b border-current/25 text-[8.5px]">HYP (Press 1–6)</div>
        <div className="grid grid-cols-3 gap-1 font-bold">
          {items.map((label) => (
            <div key={label} className="px-1 py-0.5 border border-current/35">
              {label}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'STO' || menu.type === 'RCL') {
    const vars: VariableName[] = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];
    return (
      <div className="flex-1 flex flex-col justify-between text-[9px] overflow-hidden">
        <div className="flex justify-between font-bold border-b border-current/25 pb-[1px] shrink-0">
          <span>{menu.type} — Press A–F, X, Y, M</span>
          <span>[AC]</span>
        </div>
        <div className="grid grid-cols-3 gap-1 flex-1 content-center">
          {vars.map((v) => (
            <div key={v} className="flex justify-between px-1 border border-current/30">
              <b>{v}</b>
              <span className="truncate ml-1">{Number(state.vars[v].toPrecision(4))}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'CMPLX_MENU') {
    return (
      <div className="flex-1 flex flex-col justify-center gap-1 text-[10px]">
        <div className="font-bold border-b border-current/25">CMPLX (1–4)</div>
        <div className="grid grid-cols-2 gap-1 font-bold">
          <div className="px-1 py-0.5 border border-current/35">1:arg</div>
          <div className="px-1 py-0.5 border border-current/35">2:Conjg</div>
          <div className={`px-1 py-0.5 border border-current/35 ${state.setup.complexOutput === 'r<theta' ? INV : ''}`}>3:▸r∠θ</div>
          <div className={`px-1 py-0.5 border border-current/35 ${state.setup.complexOutput === 'a+bi' ? INV : ''}`}>4:▸a+bi</div>
        </div>
      </div>
    );
  }

  if (menu.type === 'BASE_MENU') {
    return (
      <div className="flex-1 flex flex-col justify-center gap-1 text-[9.5px]">
        <div className="font-bold border-b border-current/25">BASE LOGIC (1–6)</div>
        <div className="grid grid-cols-3 gap-1 font-bold">
          <div className="px-1 py-0.5 border border-current/35">1:and</div>
          <div className="px-1 py-0.5 border border-current/35">2:or</div>
          <div className="px-1 py-0.5 border border-current/35">3:xor</div>
          <div className="px-1 py-0.5 border border-current/35">4:xnor</div>
          <div className="px-1 py-0.5 border border-current/35">5:Not(</div>
          <div className="px-1 py-0.5 border border-current/35">6:Neg(</div>
        </div>
      </div>
    );
  }

  if (menu.type === 'CONST' || menu.type === 'CONV') {
    const isConst = menu.type === 'CONST';
    const list = isConst ? SCIENTIFIC_CONSTANTS_991ES : UNIT_CONVERSIONS;
    const perPage = 8;
    const pageCount = Math.ceil(list.length / perPage);
    const page = Math.min(pageCount - 1, Math.max(0, menu.page ?? 0));
    const slice = list.slice(page * perPage, page * perPage + perPage);
    const buf = menu.codeBuffer ?? '';

    return (
      <div className="flex-1 flex flex-col justify-between text-[8.5px] overflow-hidden">
        <div className="flex justify-between font-bold border-b border-current/25 pb-[1px] shrink-0">
          <span>
            {isConst ? 'CONST' : 'CONV'} [{buf.padEnd(2, '_')}]
          </span>
          <span>
            Pg {page + 1}/{pageCount} ▲▼
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-1.5 gap-y-[1px] flex-1 content-center">
          {slice.map((item) => (
            <div key={item.code} className="px-1 border border-current/20 truncate leading-tight">
              <b>{item.code}:</b>
              {'symbol' in item ? `${item.symbol} ${item.name}` : item.label}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'CALC_PROMPT' || menu.type === 'SOLVE_PROMPT') {
    const vars = menu.promptVars ?? [];
    const curVar = vars[menu.promptIndex ?? 0] ?? 'X';
    return (
      <div className="flex-1 flex flex-col justify-between py-0.5">
        <div className="text-[9.5px] font-bold">
          {menu.type === 'SOLVE_PROMPT' ? `SOLVE (${curVar})` : `CALC (${curVar})`}
        </div>
        <div className="text-[17px] font-bold flex justify-between">
          <span>{curVar}?</span>
          <span>{menu.promptInput || state.vars[curVar]}</span>
        </div>
        <div className="flex justify-between items-center text-[8.5px]">
          <span className="opacity-75">Type value</span>
          <span className={`px-1.5 py-[1px] font-bold ${INV}`}>[=] Confirm</span>
        </div>
      </div>
    );
  }

  return null;
};

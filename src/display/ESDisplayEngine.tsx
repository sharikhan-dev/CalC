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

/**
 * ESDisplayEngine — Dedicated Dot-Matrix LCD layout for FX-82ES PLUS & FX-991ES PLUS.
 * Uses numbered ES menus (1:COMP 2:STAT...), monospace dot-matrix grid, and ES error framing.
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
    // Auto-scroll right when typing so cursor stays visible
    el.scrollLeft = el.scrollWidth;
    const sync = () => {
      setOverflowArrows({
        left: el.scrollLeft > 2,
        right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
      });
    };
    sync();
    el.addEventListener('scroll', sync);
    return () => el.removeEventListener('scroll', sync);
  }, [state.expr, state.cursor]);

  return (
    <div
      className="lcd-dot-matrix relative w-full h-full rounded-[5px] overflow-hidden flex flex-col justify-between px-2.5 py-1.5 select-none"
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
          <span className={`px-[2px] ${ind.shift ? 'bg-current text-[var(--calc-lcd-bg)]' : 'opacity-20'}`}>S</span>
          <span className={`px-[2px] ${ind.alpha ? 'bg-current text-[var(--calc-lcd-bg)]' : 'opacity-20'}`}>A</span>
          <span className={ind.memoryM ? 'opacity-100' : 'opacity-20'}>M</span>
          <span className={ind.sto ? 'bg-current text-[var(--calc-lcd-bg)] px-0.5' : 'opacity-20'}>STO</span>
          <span className={ind.rcl ? 'bg-current text-[var(--calc-lcd-bg)] px-0.5' : 'opacity-20'}>RCL</span>
          {ind.activeModeShort && (
            <span className="bg-current text-[var(--calc-lcd-bg)] px-1 text-[7.5px]">
              {ind.activeModeShort}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {ind.overwrite && <span className="bg-current text-[var(--calc-lcd-bg)] px-0.5 text-[7px]">INS</span>}
          <span className="px-[2.5px] border border-current/60 leading-none py-[0.5px]">{ind.angleChar}</span>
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
            <div className="text-[15px] font-bold tracking-tight">{state.error.type}</div>
            <div className="text-[9.5px] opacity-85 mt-2 flex gap-4 font-semibold">
              <span>[AC] :Cancel</span>
              <span>[◀][▶]:Goto</span>
            </div>
          </div>
        ) : state.menu ? (
          <ESMenuView state={state} onPatchState={onPatchState} onAction={onAction} />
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
                className="flex-1 flex items-start overflow-x-auto overflow-y-hidden no-scrollbar text-[15.5px] leading-snug"
              >
                {state.expr.length === 0 && !state.result ? (
                  <span
                    aria-label="Calculator cursor ready"
                    className="lcd-cursor inline-block w-[2.5px] h-[19px] bg-current"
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
              <div className="text-[19px] font-bold leading-none text-right tabular-nums overflow-x-auto no-scrollbar">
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

const ESMenuView: React.FC<{
  state: CalculatorState;
  onPatchState: (p: Partial<CalculatorState>) => void;
  onAction: (action: string) => void;
}> = ({ state, onPatchState, onAction }) => {
  const menu = state.menu!;
  const bundle = MODEL_REGISTRY[state.model];

  if (menu.type === 'MODE') {
    return (
      <div className="flex-1 overflow-y-auto text-[10px]">
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-0.5">
          {bundle.modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onAction(`MODE:${m.id}`)}
              className={`text-left px-1 py-0.5 font-bold ${
                state.mode === m.id ? 'bg-current text-[var(--calc-lcd-bg)]' : 'hover:bg-current/15'
              }`}
            >
              {m.index}:{m.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'SETUP') {
    const page = menu.page ?? 0;
    if (menu.setupSubMenu === 'MTHIO') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1 text-[10px]">
          <div className="font-bold border-b border-current/25">Result Format?</div>
          <button type="button" onClick={() => onAction('CHAR:1')} className="text-left px-1 hover:bg-current/15 font-bold">
            1:MathO (MathI/MathO)
          </button>
          <button type="button" onClick={() => onAction('CHAR:2')} className="text-left px-1 hover:bg-current/15 font-bold">
            2:LineO (MathI/LineO)
          </button>
        </div>
      );
    }
    if (menu.setupSubMenu === 'FIX' || menu.setupSubMenu === 'SCI') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1 text-[10px]">
          <div className="font-bold border-b border-current/25">
            {menu.setupSubMenu === 'FIX' ? 'Fix 0~9?' : 'Sci 0~9?'}
          </div>
          <div className="grid grid-cols-5 gap-1">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <button key={n} type="button" onClick={() => onAction(`CHAR:${n}`)} className="border border-current/35 py-0.5 font-bold hover:bg-current/15">
                {n}
              </button>
            ))}
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'NORM') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1 text-[10px]">
          <div className="font-bold border-b border-current/25">Norm 1~2?</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => onAction('CHAR:1')} className="border border-current/35 py-1 font-bold hover:bg-current/15">1:Norm 1</button>
            <button type="button" onClick={() => onAction('CHAR:2')} className="border border-current/35 py-1 font-bold hover:bg-current/15">2:Norm 2</button>
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'STAT_FREQ') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1 text-[10px]">
          <div className="font-bold border-b border-current/25">Frequency?</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => onAction('CHAR:1')} className="border border-current/35 py-1 font-bold hover:bg-current/15">1:ON</button>
            <button type="button" onClick={() => onAction('CHAR:2')} className="border border-current/35 py-1 font-bold hover:bg-current/15">2:OFF</button>
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'DISP') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1 text-[10px]">
          <div className="font-bold border-b border-current/25">Decimal Mark?</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => onAction('CHAR:1')} className="border border-current/35 py-1 font-bold hover:bg-current/15">1:Dot</button>
            <button type="button" onClick={() => onAction('CHAR:2')} className="border border-current/35 py-1 font-bold hover:bg-current/15">2:Comma</button>
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'CMPLX_FMT') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1 text-[10px]">
          <div className="font-bold border-b border-current/25">CMPLX Output?</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => onAction('CHAR:1')} className="border border-current/35 py-1 font-bold hover:bg-current/15">1:a+bi</button>
            <button type="button" onClick={() => onAction('CHAR:2')} className="border border-current/35 py-1 font-bold hover:bg-current/15">2:r∠θ</button>
          </div>
        </div>
      );
    }
    if (menu.setupSubMenu === 'ENG_SYM') {
      return (
        <div className="flex-1 flex flex-col justify-center gap-1 text-[10px]">
          <div className="font-bold border-b border-current/25">ENG Symbol?</div>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => onAction('CHAR:1')} className="border border-current/35 py-1 font-bold hover:bg-current/15">1:ON</button>
            <button type="button" onClick={() => onAction('CHAR:2')} className="border border-current/35 py-1 font-bold hover:bg-current/15">2:OFF</button>
          </div>
        </div>
      );
    }

    if (page === 0) {
      return (
        <div className="flex-1 flex flex-col justify-between text-[9px] pt-0.5">
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-bold">
            <button type="button" onClick={() => onAction('CHAR:1')} className="text-left px-1 hover:bg-current/15">1:MthIO</button>
            <button type="button" onClick={() => onAction('CHAR:2')} className="text-left px-1 hover:bg-current/15">2:LineIO</button>
            <button type="button" onClick={() => onAction('CHAR:3')} className="text-left px-1 hover:bg-current/15">3:Deg</button>
            <button type="button" onClick={() => onAction('CHAR:4')} className="text-left px-1 hover:bg-current/15">4:Rad</button>
            <button type="button" onClick={() => onAction('CHAR:5')} className="text-left px-1 hover:bg-current/15">5:Gra</button>
            <button type="button" onClick={() => onAction('CHAR:6')} className="text-left px-1 hover:bg-current/15">6:Fix</button>
            <button type="button" onClick={() => onAction('CHAR:7')} className="text-left px-1 hover:bg-current/15">7:Sci</button>
            <button type="button" onClick={() => onAction('CHAR:8')} className="text-left px-1 hover:bg-current/15">8:Norm</button>
          </div>
          <div className="flex justify-between items-center text-[8px] opacity-80 border-t border-current/20 pt-0.5">
            <span>Page 1/2</span>
            <button type="button" onClick={() => onAction('NAV:DOWN')} className="underline font-bold">▼ More</button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex-1 flex flex-col justify-between text-[9px] pt-0.5">
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-bold">
          <button type="button" onClick={() => onAction('CHAR:1')} className="text-left px-1 hover:bg-current/15">1:ab/c</button>
          <button type="button" onClick={() => onAction('CHAR:2')} className="text-left px-1 hover:bg-current/15">2:d/c</button>
          <button type="button" onClick={() => onAction('CHAR:3')} className="text-left px-1 hover:bg-current/15">3:STAT</button>
          <button type="button" onClick={() => onAction('CHAR:4')} className="text-left px-1 hover:bg-current/15">4:Disp</button>
          {state.model !== '82es' && (
            <>
              <button type="button" onClick={() => onAction('CHAR:5')} className="text-left px-1 hover:bg-current/15">5:CMPLX</button>
              <button type="button" onClick={() => onAction('CHAR:6')} className="text-left px-1 hover:bg-current/15">6:ENG Sym</button>
            </>
          )}
        </div>
        <div className="flex justify-between items-center text-[8px] opacity-80 border-t border-current/20 pt-0.5">
          <span>Page 2/2</span>
          <button type="button" onClick={() => onAction('NAV:UP')} className="underline font-bold">▲ Back</button>
        </div>
      </div>
    );
  }

  if (menu.type === 'CLR') {
    if (menu.clrChoice) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center text-center text-[11px]">
          <div className="font-bold">Reset {menu.clrChoice}?</div>
          <div className="flex gap-3 mt-2 text-[10px]">
            <button type="button" onClick={() => onAction('EVAL')} className="px-2 py-0.5 bg-current text-[var(--calc-lcd-bg)] font-bold">[=] : Yes</button>
            <button type="button" onClick={() => onPatchState({ menu: null })} className="px-2 py-0.5 border border-current/40 font-bold">[AC] : Cancel</button>
          </div>
        </div>
      );
    }
    return (
      <div className="flex-1 flex flex-col justify-center space-y-0.5 text-[10.5px]">
        <div className="font-bold border-b border-current/25">Clear?</div>
        <button type="button" onClick={() => onAction('CHAR:1')} className="text-left px-1 hover:bg-current/15">1:Setup</button>
        <button type="button" onClick={() => onAction('CHAR:2')} className="text-left px-1 hover:bg-current/15">2:Memory</button>
        <button type="button" onClick={() => onAction('CHAR:3')} className="text-left px-1 hover:bg-current/15">3:All</button>
      </div>
    );
  }

  if (menu.type === 'DRG') {
    return (
      <div className="flex-1 flex flex-col justify-center gap-1.5 text-[10.5px]">
        <div className="font-bold border-b border-current/25">DRG▸</div>
        <div className="grid grid-cols-3 gap-1">
          <button type="button" onClick={() => onAction('CHAR:°')} className="py-1 border border-current/35 font-bold">1:°</button>
          <button type="button" onClick={() => onAction('CHAR:ʳ')} className="py-1 border border-current/35 font-bold">2:ʳ</button>
          <button type="button" onClick={() => onAction('CHAR:ᵍ')} className="py-1 border border-current/35 font-bold">3:ᵍ</button>
        </div>
      </div>
    );
  }

  if (menu.type === 'HYP') {
    const items = [
      { l: '1:sinh', fn: 'sinh' }, { l: '2:cosh', fn: 'cosh' }, { l: '3:tanh', fn: 'tanh' },
      { l: '4:sinh⁻¹', fn: 'asinh' }, { l: '5:cosh⁻¹', fn: 'acosh' }, { l: '6:tanh⁻¹', fn: 'atanh' },
    ];
    return (
      <div className="flex-1 grid grid-cols-3 gap-1 items-center text-[9.5px]">
        {items.map((h) => (
          <button key={h.fn} type="button" onClick={() => onAction(`FUNC:${h.fn}`)} className="text-left px-1 py-1 border border-current/30 font-bold hover:bg-current/15">
            {h.l}
          </button>
        ))}
      </div>
    );
  }

  if (menu.type === 'STO' || menu.type === 'RCL') {
    const vars: VariableName[] = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];
    return (
      <div className="flex-1 overflow-y-auto text-[9.5px]">
        <div className="flex justify-between font-bold border-b border-current/25 mb-1">
          <span>{menu.type}</span>
          <button type="button" onClick={() => onPatchState({ menu: null })} className="underline text-[8.5px]">ESC</button>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {vars.map((v) => (
            <button key={v} type="button" onClick={() => onAction(`VAR:${v}`)} className="flex justify-between px-1 border border-current/30 hover:bg-current/15">
              <b>{v}</b><span className="truncate ml-1">{Number(state.vars[v].toPrecision(4))}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'CMPLX_MENU') {
    return (
      <div className="flex-1 flex flex-col justify-center gap-1 text-[10px]">
        <div className="font-bold border-b border-current/25">CMPLX</div>
        <div className="grid grid-cols-2 gap-1 font-bold">
          <button type="button" onClick={() => onAction('CHAR:1')} className="text-left px-1 py-0.5 border border-current/30 hover:bg-current/15">1:arg</button>
          <button type="button" onClick={() => onAction('CHAR:2')} className="text-left px-1 py-0.5 border border-current/30 hover:bg-current/15">2:Conjg</button>
          <button type="button" onClick={() => onAction('CHAR:3')} className="text-left px-1 py-0.5 border border-current/30 hover:bg-current/15">3:▸r∠θ</button>
          <button type="button" onClick={() => onAction('CHAR:4')} className="text-left px-1 py-0.5 border border-current/30 hover:bg-current/15">4:▸a+bi</button>
        </div>
      </div>
    );
  }

  if (menu.type === 'BASE_MENU') {
    return (
      <div className="flex-1 flex flex-col justify-center gap-1 text-[9.5px]">
        <div className="font-bold border-b border-current/25">BASE LOGIC</div>
        <div className="grid grid-cols-3 gap-1 font-bold">
          <button type="button" onClick={() => onAction('CHAR:1')} className="text-left px-1 py-0.5 border border-current/30 hover:bg-current/15">1:and</button>
          <button type="button" onClick={() => onAction('CHAR:2')} className="text-left px-1 py-0.5 border border-current/30 hover:bg-current/15">2:or</button>
          <button type="button" onClick={() => onAction('CHAR:3')} className="text-left px-1 py-0.5 border border-current/30 hover:bg-current/15">3:xor</button>
          <button type="button" onClick={() => onAction('CHAR:4')} className="text-left px-1 py-0.5 border border-current/30 hover:bg-current/15">4:xnor</button>
          <button type="button" onClick={() => onAction('CHAR:5')} className="text-left px-1 py-0.5 border border-current/30 hover:bg-current/15">5:Not(</button>
          <button type="button" onClick={() => onAction('CHAR:6')} className="text-left px-1 py-0.5 border border-current/30 hover:bg-current/15">6:Neg(</button>
        </div>
      </div>
    );
  }

  if (menu.type === 'CONST') {
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/25 mb-0.5 sticky top-0 bg-[var(--calc-lcd-bg)]">
          <span>CONST 01–40 {menu.codeBuffer ? `[${menu.codeBuffer}_]` : ''}</span>
          <button type="button" onClick={() => onPatchState({ menu: null })} className="underline">ESC</button>
        </div>
        <div className="grid grid-cols-2 gap-0.5">
          {SCIENTIFIC_CONSTANTS_991ES.map((c) => (
            <button key={c.code} type="button" onClick={() => onAction(`INSERT_CONST:${c.code}`)} className="text-left px-1 border border-current/20 truncate hover:bg-current/15">
              <b>{c.code}:{c.symbol}</b> {c.name}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'CONV') {
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/25 mb-0.5 sticky top-0 bg-[var(--calc-lcd-bg)]">
          <span>CONV 01–40 {menu.codeBuffer ? `[${menu.codeBuffer}_]` : ''}</span>
          <button type="button" onClick={() => onPatchState({ menu: null })} className="underline">ESC</button>
        </div>
        <div className="grid grid-cols-2 gap-0.5">
          {UNIT_CONVERSIONS.map((c) => (
            <button key={c.code} type="button" onClick={() => onAction(`INSERT_CONV:${c.code}`)} className="text-left px-1 border border-current/20 truncate hover:bg-current/15">
              <b>{c.code}</b> {c.label}
            </button>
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
        <div className="text-[9.5px] font-bold">{menu.type === 'SOLVE_PROMPT' ? `SOLVE (${curVar})` : `CALC (${curVar})`}</div>
        <div className="text-[17px] font-bold flex justify-between">
          <span>{curVar}?</span>
          <span>{menu.promptInput || state.vars[curVar]}</span>
        </div>
        <div className="flex justify-end">
          <button type="button" onClick={() => onAction('EVAL')} className="px-2 py-0.5 bg-current text-[var(--calc-lcd-bg)] text-[9px] font-bold">
            [=] Confirm
          </button>
        </div>
      </div>
    );
  }

  return null;
};

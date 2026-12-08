import React from 'react';
import type { CalculatorState } from '../core/stateMachine';
import {
  CW_VARIABLES,
  getCWCatalogCategories,
  getCWFormatItems,
  getCWSettingsScreen,
  getCWToolsItems,
  getCWUi,
} from '../core/cwStateMachine';
import { MODEL_REGISTRY } from '../models/registry';
import { getScientificConstants, UNIT_CONVERSIONS } from '../engine/constants';
import { ExactResultRenderer, MathExprRenderer } from '../ui/MathNodeRenderer';
import { ModePanel } from '../ui/ModePanels';
import { computeIndicators } from './IndicatorManager';
import type { DisplayEngineProps } from './ESDisplayEngine';

const FULL_PANEL_MODES = new Set([
  'STAT', 'TABLE', 'EQN', 'MATRIX', 'VECTOR', 'DIST', 'SPREADSHEET', 'INEQ', 'RATIO', 'MATHBOX', 'PERIODIC',
]);

/**
 * CWDisplayEngine — Dedicated High-Resolution 192×63 4-Gradation ClassWiz LCD engine for FX-991CW.
 * Separate layout & UX from ESDisplayEngine:
 * - 4-gradation monochrome greyscale styling + user contrast levels (1–5)
 * - Cursor-selected 4-column HOME icon app launcher (exact 13 manual apps)
 * - Hierarchical SETTINGS tree, context-sensitive CATALOG & TOOLS, VARIABLE Store/Recall, FORMAT popup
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
  const contrastLevel = state.setup.cwContrast ?? 3;
  const contrastFilter = `contrast(${0.86 + contrastLevel * 0.06})`;

  return (
    <div
      className="lcd-hires relative w-full h-full rounded-[5px] overflow-hidden flex flex-col justify-between px-2.5 py-1.5 select-none"
      style={{
        backgroundColor: bundle.display.screenBg,
        color: bundle.display.screenInk,
        fontFamily: 'var(--font-sans)',
        filter: contrastFilter,
        boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.22), inset 0 0 0 1px rgba(0,0,0,0.12)',
      }}
    >
      {/* ClassWiz 4-Gradation Status Bar */}
      <div className="flex items-center justify-between text-[8.5px] font-semibold tracking-tight border-b border-current/20 pb-[2px] mb-[2px] shrink-0">
        <div className="flex items-center gap-1">
          <span className={`px-1 rounded-[2px] ${ind.shift ? 'bg-current text-[var(--calc-lcd-bg)]' : 'opacity-20'}`}>S</span>
          <span className={`px-1 rounded-[2px] ${ind.alpha ? 'bg-current text-[var(--calc-lcd-bg)]' : 'opacity-20'}`}>A</span>
          <span className={ind.memoryM ? 'opacity-100 font-bold' : 'opacity-20'}>M</span>
          <span className="px-1 rounded-[2px] bg-current/15 font-bold text-[8px]">
            {state.mode === 'VERIFY' ? 'VER' : ind.activeModeShort ?? 'CALC'}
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
  const ui = getCWUi(state);
  const bundle = MODEL_REGISTRY[state.model];

  if (menu.type === 'CW_HOME' || menu.type === 'MODE') {
    return (
      <div className="flex-1 overflow-y-auto">
        <div className="flex justify-between items-center text-[8.5px] font-bold border-b border-current/20 pb-0.5 mb-1 sticky top-0 bg-[var(--calc-lcd-bg)]">
          <span>HOME ({ui.homeIndex + 1}/{bundle.modes.length})</span>
          <button type="button" onClick={() => onAction('CW_BACK')} className="underline">BACK</button>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {bundle.modes.map((app, idx) => {
            const focused = idx === ui.homeIndex;
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => onAction(`MODE:${app.id}`)}
                className={`flex flex-col items-center justify-center py-0.5 px-0.5 rounded-[3px] border text-center transition-colors ${
                  focused
                    ? 'bg-current text-[var(--calc-lcd-bg)] border-current font-bold'
                    : state.mode === app.id
                    ? 'bg-current/15 border-current/60 font-semibold'
                    : 'border-current/25 hover:bg-current/10'
                }`}
              >
                <span className="text-[10px] font-mono leading-none mb-0.5">{app.icon ?? '■'}</span>
                <span className="text-[7.5px] leading-tight truncate w-full">{app.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_SETTINGS') {
    const screen = getCWSettingsScreen(state, ui.settingsPath);
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-0.5 mb-1 sticky top-0 bg-[var(--calc-lcd-bg)]">
          <span>{screen.title}</span>
          <button type="button" onClick={() => onAction('CW_BACK')} className="underline">↩ BACK</button>
        </div>
        {screen.infoLines && (
          <div className="space-y-0.5 mb-1 text-[8.5px] font-mono opacity-85">
            {screen.infoLines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        )}
        <div className="space-y-0.5">
          {screen.items.map((item, idx) => {
            const focused = idx === ui.settingsIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.nextPath) {
                    onPatchState({ cwUi: { ...ui, settingsPath: item.nextPath, settingsIndex: 0 } });
                  } else if (item.action) {
                    onAction(item.action);
                  }
                }}
                className={`w-full flex items-center justify-between px-1.5 py-0.5 rounded-[2px] text-left ${
                  focused
                    ? 'bg-current text-[var(--calc-lcd-bg)] font-bold'
                    : 'hover:bg-current/10'
                }`}
              >
                <span className="truncate">
                  {item.active ? '● ' : ''}
                  {item.label}
                </span>
                {item.value && <span className="font-mono text-[8px] opacity-85 ml-1 shrink-0">{item.value}</span>}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_CATALOG') {
    const cats = getCWCatalogCategories(state.mode);
    const activeCat = cats[ui.catalogCategoryIndex] ?? cats[0];
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-0.5 mb-1 sticky top-0 bg-[var(--calc-lcd-bg)]">
          <span>{ui.catalogInSubmenu ? `CATALOG ▸ ${activeCat.label}` : `CATALOG (${state.mode})`}</span>
          <button type="button" onClick={() => onAction('CW_BACK')} className="underline">↩ BACK</button>
        </div>
        {!ui.catalogInSubmenu ? (
          <div className="space-y-0.5">
            {cats.map((cat, idx) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => onPatchState({ cwUi: { ...ui, catalogCategoryIndex: idx, catalogInSubmenu: true, catalogItemIndex: 0 } })}
                className={`w-full flex justify-between px-1.5 py-0.5 rounded-[2px] text-left ${
                  idx === ui.catalogCategoryIndex ? 'bg-current text-[var(--calc-lcd-bg)] font-bold' : 'hover:bg-current/10'
                }`}
              >
                <span>{cat.label}</span>
                <span>▸</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-0.5">
            {activeCat.items.map((item, idx) => (
              <button
                key={`${item.label}-${idx}`}
                type="button"
                onClick={() => onAction(item.action)}
                className={`w-full flex justify-between px-1.5 py-0.5 rounded-[2px] text-left ${
                  idx === ui.catalogItemIndex ? 'bg-current text-[var(--calc-lcd-bg)] font-bold' : 'hover:bg-current/10'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {item.hint && <span className="font-mono text-[8px] opacity-75 ml-1">{item.hint}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (menu.type === 'CW_TOOLS') {
    const items = getCWToolsItems(state.mode);
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-0.5 mb-1 sticky top-0 bg-[var(--calc-lcd-bg)]">
          <span>TOOLS ({state.mode})</span>
          <button type="button" onClick={() => onAction('CW_BACK')} className="underline">↩ BACK</button>
        </div>
        <div className="space-y-0.5">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onAction(item.action)}
              className={`w-full text-left px-1.5 py-0.5 rounded-[2px] ${
                idx === ui.toolsIndex ? 'bg-current text-[var(--calc-lcd-bg)] font-bold' : 'hover:bg-current/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_FORMAT') {
    const items = getCWFormatItems(state);
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-0.5 mb-1 sticky top-0 bg-[var(--calc-lcd-bg)]">
          <span>FORMAT</span>
          <button type="button" onClick={() => onAction('CW_BACK')} className="underline">↩ BACK</button>
        </div>
        <div className="grid grid-cols-2 gap-0.5">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onAction(item.action)}
              className={`text-left px-1.5 py-0.5 rounded-[2px] truncate ${
                idx === ui.formatIndex ? 'bg-current text-[var(--calc-lcd-bg)] font-bold' : 'border border-current/20 hover:bg-current/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_VARIABLE') {
    const selectedVar = CW_VARIABLES[ui.variableIndex];
    return (
      <div className="flex-1 overflow-y-auto text-[9px] flex flex-col justify-between">
        <div>
          <div className="flex justify-between font-bold border-b border-current/20 pb-0.5 mb-1 sticky top-0 bg-[var(--calc-lcd-bg)]">
            <span>VARIABLE</span>
            <button type="button" onClick={() => onAction('CW_BACK')} className="underline">↩ BACK</button>
          </div>
          <div className="grid grid-cols-3 gap-0.5 font-mono">
            {CW_VARIABLES.map((v, idx) => (
              <button
                key={v}
                type="button"
                onClick={() => onPatchState({ cwUi: { ...ui, variableIndex: idx, variableActionMode: true, variableActionIndex: 0 } })}
                className={`flex justify-between px-1 py-0.5 rounded-[2px] border ${
                  idx === ui.variableIndex ? 'bg-current text-[var(--calc-lcd-bg)] border-current font-bold' : 'border-current/25 hover:bg-current/10'
                }`}
              >
                <b>{v}</b>
                <span className="truncate ml-1">{Number(state.vars[v].toPrecision(4))}</span>
              </button>
            ))}
          </div>
        </div>
        {ui.variableActionMode && (
          <div className="flex items-center justify-between border-t border-current/25 pt-1 mt-1">
            <span className="font-bold">{selectedVar}:</span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => {
                  const val = state.result?.numeric ?? state.ans.numeric;
                  onPatchState({
                    vars: { ...state.vars, [selectedVar]: val },
                    menu: null,
                    cwUi: { ...ui, variableActionMode: false },
                    statusToast: `→ ${selectedVar}`,
                  });
                }}
                className={`px-2 py-0.5 rounded-[2px] font-bold ${
                  ui.variableActionIndex === 0 ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'
                }`}
              >
                Store
              </button>
              <button
                type="button"
                onClick={() => {
                  onPatchState({ cwUi: { ...ui, variableActionMode: false }, menu: null });
                  onAction(`VAR:${selectedVar}`);
                }}
                className={`px-2 py-0.5 rounded-[2px] font-bold ${
                  ui.variableActionIndex === 1 ? 'bg-current text-[var(--calc-lcd-bg)]' : 'border border-current/35'
                }`}
              >
                Recall
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (menu.type === 'CW_QR') {
    const shareUrl = `${window.location.origin}/#/991cw`;
    return (
      <div className="flex-1 flex items-center justify-between gap-2 text-[9px] px-1">
        <div className="space-y-1">
          <div className="font-bold text-[10px]">QR CODE (Ver {state.setup.cwQrVersion ?? 11})</div>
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

  if (menu.type === 'STO' || menu.type === 'RCL') {
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 mb-1">
          <span>{menu.type === 'STO' ? 'STORE VARIABLE' : 'VARIABLE LIST'}</span>
          <button type="button" onClick={() => onPatchState({ menu: null })} className="underline">ESC</button>
        </div>
        <div className="grid grid-cols-3 gap-1 font-mono">
          {CW_VARIABLES.map((v) => (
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
    const cwConsts = getScientificConstants('991cw');
    return (
      <div className="flex-1 overflow-y-auto text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 mb-0.5 sticky top-0 bg-[var(--calc-lcd-bg)]">
          <span>{isConst ? `SCIENTIFIC CONSTANTS (01–${cwConsts.length})` : 'UNIT CONVERSIONS (01–40)'}</span>
          <button type="button" onClick={() => onPatchState({ menu: null })} className="underline">ESC</button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {isConst
            ? cwConsts.map((c) => (
                <button key={c.code} type="button" onClick={() => onAction(`INSERT_CONST:${c.code}`)} className="text-left px-1 py-0.5 rounded-[2px] border border-current/20 truncate hover:bg-current/15">
                  <b>{c.code}:{c.symbol}</b> {c.name}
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

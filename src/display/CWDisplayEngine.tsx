import React from 'react';
import type { CalculatorState } from '../core/stateMachine';
import {
  CW_HOME_COLS,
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

const INV = 'bg-[var(--calc-lcd-ink)] text-[var(--calc-lcd-bg)]';

/** Computes a crisp sliding window of `visible` rows so the active cursor index is always on-screen with zero clipping. */
function getWindowRange(total: number, activeIdx: number, visible: number): { start: number; end: number } {
  if (total <= visible) return { start: 0, end: total };
  const clamped = Math.max(0, Math.min(total - 1, activeIdx));
  const half = Math.floor(visible / 2);
  let start = clamped - half;
  if (start < 0) start = 0;
  if (start + visible > total) start = total - visible;
  return { start, end: start + visible };
}

/** Authentic 3px ClassWiz right-edge monochrome LCD scroll bar. */
const CWScrollBar: React.FC<{ total: number; visible: number; start: number }> = ({
  total,
  visible,
  start,
}) => {
  if (total <= visible) return null;
  const thumbPct = Math.max(18, Math.round((visible / total) * 100));
  const maxStart = Math.max(1, total - visible);
  const topPct = Math.round((start / maxStart) * (100 - thumbPct));
  return (
    <div className="w-[3px] shrink-0 ml-1 bg-[var(--calc-lcd-ink)]/15 rounded-full relative overflow-hidden">
      <div
        className="w-full bg-[var(--calc-lcd-ink)] rounded-full absolute left-0"
        style={{ height: `${thumbPct}%`, top: `${topPct}%` }}
      />
    </div>
  );
};

/**
 * CWDisplayEngine — Dedicated High-Resolution 192×63 4-Gradation ClassWiz LCD engine for FX-991CW.
 * Pure non-touch hardware LCD:
 * - 4-gradation monochrome greyscale styling + user contrast levels (1–5)
 * - Sliding 2×4 HOME icon app launcher (exact 13 manual apps) with active app header + scroll thumb
 * - Sliding 4-row hierarchical SETTINGS, context-sensitive CATALOG & TOOLS, VARIABLE Store/Recall, FORMAT popup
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
      className="lcd-hires relative w-full h-full rounded-[5px] overflow-hidden flex flex-col justify-between px-2.5 py-1.5 select-none pointer-events-none"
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
          <span className={`px-1 rounded-[2px] leading-tight ${ind.shift ? INV : 'opacity-20'}`}>S</span>
          <span className={`px-1 rounded-[2px] leading-tight ${ind.alpha ? INV : 'opacity-20'}`}>A</span>
          <span className={ind.memoryM ? 'opacity-100 font-bold' : 'opacity-20'}>M</span>
          <span className="px-1 rounded-[2px] bg-[var(--calc-lcd-ink)]/15 font-bold text-[8px] leading-tight">
            {state.mode === 'VERIFY' ? 'VER' : ind.activeModeShort ?? 'CALC'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-mono">
          {ind.overwrite && <span className={`${INV} px-1 rounded-[2px] text-[7.5px] leading-tight`}>OVR</span>}
          <span className={`px-1 rounded-[2px] ${INV} leading-tight text-[8px] font-bold`}>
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
            <div className={`px-2.5 py-0.5 ${INV} rounded-[3px] text-[13px] font-bold`}>
              {state.error.type}
            </div>
            <div className="text-[9px] opacity-80 mt-2 flex gap-3 font-mono">
              <span>[AC]: Cancel</span>
              <span>[◀][▶]: Goto</span>
            </div>
          </div>
        ) : state.menu ? (
          <CWMenuView state={state} />
        ) : isFullPanel ? (
          <ModePanel state={state} onPatchState={onPatchState} onAction={onAction} />
        ) : (
          <>
            {state.mode === 'BASE-N' && (
              <ModePanel state={state} onPatchState={onPatchState} onAction={onAction} />
            )}
            <div className="flex-1 flex items-start overflow-hidden text-[16px] leading-snug pt-1">
              {state.expr.length === 0 && !state.result ? (
                <span
                  aria-label="Calculator cursor ready"
                  className="lcd-cursor inline-block w-[2px] h-[19px] bg-[var(--calc-lcd-ink)] rounded-[0.5px]"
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
              <div className="text-[20px] font-bold leading-none text-right tabular-nums overflow-hidden">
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

const CWMenuView: React.FC<{ state: CalculatorState }> = ({ state }) => {
  const menu = state.menu!;
  const ui = getCWUi(state);
  const bundle = MODEL_REGISTRY[state.model];

  if (menu.type === 'CW_HOME' || menu.type === 'MODE') {
    const apps = bundle.modes;
    const focusedIdx = Math.min(apps.length - 1, Math.max(0, ui.homeIndex));
    const focusedApp = apps[focusedIdx];
    const totalRows = Math.ceil(apps.length / CW_HOME_COLS);
    const activeRow = Math.floor(focusedIdx / CW_HOME_COLS);
    const visibleRows = 2;
    const startRow = Math.min(Math.max(0, totalRows - visibleRows), Math.max(0, activeRow - 1));
    const visibleApps = apps.slice(startRow * CW_HOME_COLS, (startRow + visibleRows) * CW_HOME_COLS);

    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden">
        <div className="flex justify-between items-center text-[8.5px] font-bold border-b border-current/20 pb-[1px] mb-[2px] shrink-0">
          <span className="truncate">
            HOME · {focusedApp?.label ?? 'Calculate'}
          </span>
          <span className="font-mono opacity-80 shrink-0 ml-1">
            {focusedIdx + 1}/{apps.length}
          </span>
        </div>
        <div className="flex flex-1 overflow-hidden">
          <div className="grid grid-cols-4 grid-rows-2 gap-1 flex-1">
            {visibleApps.map((app, i) => {
              const absIdx = startRow * CW_HOME_COLS + i;
              const focused = absIdx === focusedIdx;
              const isCurrent = state.mode === app.id;
              return (
                <div
                  key={app.id}
                  className={`flex flex-col items-center justify-center px-0.5 rounded-[3px] border text-center overflow-hidden ${
                    focused
                      ? `${INV} border-[var(--calc-lcd-ink)] font-bold`
                      : isCurrent
                      ? 'bg-[var(--calc-lcd-ink)]/14 border-current/60 font-semibold'
                      : 'border-current/25'
                  }`}
                >
                  <span className="text-[10.5px] font-mono leading-none mb-[2px]">
                    {app.icon ?? '■'}
                  </span>
                  <span className="text-[7px] leading-none truncate w-full px-0.5">
                    {app.label}
                  </span>
                </div>
              );
            })}
          </div>
          <CWScrollBar total={totalRows} visible={visibleRows} start={startRow} />
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_SETTINGS') {
    const screen = getCWSettingsScreen(state, ui.settingsPath);
    if (screen.infoLines) {
      return (
        <div className="flex-1 flex flex-col justify-between overflow-hidden text-[8.5px]">
          <div className="flex justify-between font-bold border-b border-current/20 pb-[1px] shrink-0">
            <span>{screen.title}</span>
            <span className="opacity-75">↩ BACK</span>
          </div>
          <div className="space-y-[1px] font-mono opacity-90 flex-1 flex flex-col justify-center">
            {screen.infoLines.map((line) => (
              <div key={line} className="truncate leading-tight">{line}</div>
            ))}
          </div>
        </div>
      );
    }

    const visibleCount = 4;
    const { start, end } = getWindowRange(screen.items.length, ui.settingsIndex, visibleCount);
    const slice = screen.items.slice(start, end);

    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-[1px] mb-[2px] shrink-0">
          <span className="truncate">{screen.title}</span>
          <span className="text-[8px] opacity-75 shrink-0 ml-1">OK / ↩</span>
        </div>
        <div className="flex flex-1 overflow-hidden">
          <div className="flex-1 flex flex-col gap-[2px] justify-start">
            {slice.map((item, i) => {
              const absIdx = start + i;
              const focused = absIdx === ui.settingsIndex;
              return (
                <div
                  key={item.id}
                  className={`w-full flex items-center justify-between px-1.5 py-[1px] rounded-[2px] leading-tight ${
                    focused ? `${INV} font-bold` : ''
                  }`}
                >
                  <span className="truncate">
                    {item.active ? '● ' : ''}
                    {item.label}
                  </span>
                  {item.value ? (
                    <span className="font-mono text-[8px] opacity-90 ml-1 shrink-0">{item.value}</span>
                  ) : item.nextPath ? (
                    <span className="text-[8px] ml-1 shrink-0">▸</span>
                  ) : null}
                </div>
              );
            })}
          </div>
          <CWScrollBar total={screen.items.length} visible={visibleCount} start={start} />
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_CATALOG') {
    const cats = getCWCatalogCategories(state.mode);
    const activeCat = cats[ui.catalogCategoryIndex] ?? cats[0];
    const list = ui.catalogInSubmenu ? activeCat.items : cats;
    const activeIdx = ui.catalogInSubmenu ? ui.catalogItemIndex : ui.catalogCategoryIndex;
    const visibleCount = 4;
    const { start, end } = getWindowRange(list.length, activeIdx, visibleCount);
    const slice = list.slice(start, end);

    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-[1px] mb-[2px] shrink-0">
          <span className="truncate">
            {ui.catalogInSubmenu ? `CATALOG ▸ ${activeCat.label}` : `CATALOG (${state.mode})`}
          </span>
          <span className="text-[8px] opacity-75 shrink-0 ml-1">
            {activeIdx + 1}/{list.length}
          </span>
        </div>
        <div className="flex flex-1 overflow-hidden">
          <div className="flex-1 flex flex-col gap-[2px] justify-start">
            {slice.map((entry, i) => {
              const absIdx = start + i;
              const focused = absIdx === activeIdx;
              const hint = 'hint' in entry ? entry.hint : undefined;
              return (
                <div
                  key={`${entry.label}-${absIdx}`}
                  className={`w-full flex items-center justify-between px-1.5 py-[1px] rounded-[2px] leading-tight ${
                    focused ? `${INV} font-bold` : ''
                  }`}
                >
                  <span className="truncate">{entry.label}</span>
                  {ui.catalogInSubmenu ? (
                    hint ? <span className="font-mono text-[8px] opacity-80 ml-1 shrink-0">{hint}</span> : null
                  ) : (
                    <span className="text-[8px] ml-1 shrink-0">▸</span>
                  )}
                </div>
              );
            })}
          </div>
          <CWScrollBar total={list.length} visible={visibleCount} start={start} />
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_TOOLS') {
    const items = getCWToolsItems(state.mode);
    const visibleCount = 4;
    const { start, end } = getWindowRange(items.length, ui.toolsIndex, visibleCount);
    const slice = items.slice(start, end);

    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-[1px] mb-[2px] shrink-0">
          <span>TOOLS ({state.mode})</span>
          <span className="text-[8px] opacity-75">OK / ↩</span>
        </div>
        <div className="flex flex-1 overflow-hidden">
          <div className="flex-1 flex flex-col gap-[2px] justify-start">
            {slice.map((item, i) => {
              const absIdx = start + i;
              const focused = absIdx === ui.toolsIndex;
              return (
                <div
                  key={item.id}
                  className={`w-full px-1.5 py-[1px] rounded-[2px] truncate leading-tight ${
                    focused ? `${INV} font-bold` : ''
                  }`}
                >
                  {item.label}
                </div>
              );
            })}
          </div>
          <CWScrollBar total={items.length} visible={visibleCount} start={start} />
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_FORMAT') {
    const items = getCWFormatItems(state);
    const visibleCount = 4;
    const { start, end } = getWindowRange(items.length, ui.formatIndex, visibleCount);
    const slice = items.slice(start, end);

    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-[1px] mb-[2px] shrink-0">
          <span>FORMAT</span>
          <span className="text-[8px] opacity-75">
            {ui.formatIndex + 1}/{items.length}
          </span>
        </div>
        <div className="flex flex-1 overflow-hidden">
          <div className="flex-1 flex flex-col gap-[2px] justify-start">
            {slice.map((item, i) => {
              const absIdx = start + i;
              const focused = absIdx === ui.formatIndex;
              return (
                <div
                  key={item.id}
                  className={`w-full px-1.5 py-[1px] rounded-[2px] truncate leading-tight ${
                    focused ? `${INV} font-bold` : ''
                  }`}
                >
                  {item.label}
                </div>
              );
            })}
          </div>
          <CWScrollBar total={items.length} visible={visibleCount} start={start} />
        </div>
      </div>
    );
  }

  if (menu.type === 'CW_VARIABLE') {
    const selectedVar = CW_VARIABLES[ui.variableIndex];
    return (
      <div className="flex-1 overflow-hidden text-[9px] flex flex-col justify-between">
        <div className="flex justify-between font-bold border-b border-current/20 pb-[1px] shrink-0">
          <span>VARIABLE</span>
          <span className="text-[8px] opacity-75">{ui.variableActionMode ? '◀▶ OK' : '▲▼ OK'}</span>
        </div>
        <div className="grid grid-cols-3 gap-0.5 font-mono flex-1 content-center">
          {CW_VARIABLES.map((v, idx) => (
            <div
              key={v}
              className={`flex justify-between px-1 py-[1px] rounded-[2px] border leading-tight ${
                idx === ui.variableIndex ? `${INV} border-[var(--calc-lcd-ink)] font-bold` : 'border-current/25'
              }`}
            >
              <b>{v}</b>
              <span className="truncate ml-1">{Number(state.vars[v].toPrecision(4))}</span>
            </div>
          ))}
        </div>
        {ui.variableActionMode && (
          <div className="flex items-center justify-between border-t border-current/25 pt-[2px] shrink-0">
            <span className="font-bold">{selectedVar}:</span>
            <div className="flex gap-1.5">
              <span
                className={`px-2 py-[0.5px] rounded-[2px] font-bold ${
                  ui.variableActionIndex === 0 ? INV : 'border border-current/40'
                }`}
              >
                Store
              </span>
              <span
                className={`px-2 py-[0.5px] rounded-[2px] font-bold ${
                  ui.variableActionIndex === 1 ? INV : 'border border-current/40'
                }`}
              >
                Recall
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (menu.type === 'CW_QR') {
    const shareUrl = `${window.location.origin}/#/991cw`;
    return (
      <div className="flex-1 flex items-center justify-between gap-2 text-[9px] px-1 overflow-hidden">
        <div className="space-y-1 min-w-0">
          <div className="font-bold text-[10px]">QR CODE (Ver {state.setup.cwQrVersion ?? 11})</div>
          <div className="opacity-80 truncate font-mono text-[8px]">{shareUrl}</div>
          <span className={`inline-block px-1.5 py-[1px] ${INV} rounded-[2px] font-bold text-[8px]`}>
            [OK] / [↩] Close
          </span>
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
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[9px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-[1px] shrink-0">
          <span>{menu.type === 'STO' ? 'STORE VARIABLE' : 'VARIABLE LIST'}</span>
          <span className="opacity-75">A–F,X,Y,M</span>
        </div>
        <div className="grid grid-cols-3 gap-1 font-mono flex-1 content-center">
          {CW_VARIABLES.map((v) => (
            <div key={v} className="flex justify-between px-1 py-[1px] rounded-[2px] border border-current/25">
              <b>{v}</b>
              <span className="truncate ml-1">{Number(state.vars[v].toPrecision(4))}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (menu.type === 'CONST' || menu.type === 'CONV') {
    const isConst = menu.type === 'CONST';
    const list = isConst ? getScientificConstants('991cw') : UNIT_CONVERSIONS;
    const perPage = 8;
    const pageCount = Math.ceil(list.length / perPage);
    const page = Math.min(pageCount - 1, Math.max(0, menu.page ?? 0));
    const slice = list.slice(page * perPage, page * perPage + perPage);
    const buf = menu.codeBuffer ?? '';

    return (
      <div className="flex-1 flex flex-col justify-between overflow-hidden text-[8.5px]">
        <div className="flex justify-between font-bold border-b border-current/20 pb-[1px] shrink-0">
          <span>
            {isConst ? 'CONSTANTS' : 'CONVERSIONS'} [{buf.padEnd(2, '_')}]
          </span>
          <span>
            {page + 1}/{pageCount} ▲▼
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-1 gap-y-[1px] flex-1 content-center">
          {slice.map((item) => (
            <div key={item.code} className="px-1 rounded-[2px] border border-current/20 truncate leading-tight">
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
          <span>{curVar} =</span>
          <span className="font-mono">{menu.promptInput || state.vars[curVar]}</span>
        </div>
        <div className="flex justify-between items-center text-[8.5px]">
          <span className="opacity-75">Enter value</span>
          <span className={`px-2 py-[1px] ${INV} rounded-[2px] font-bold`}>[EXE] Confirm</span>
        </div>
      </div>
    );
  }

  return null;
};

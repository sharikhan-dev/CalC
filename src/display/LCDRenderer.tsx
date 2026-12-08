import React from 'react';
import type { CalculatorState } from '../core/stateMachine';
import { MODEL_REGISTRY } from '../models/registry';
import { formatExactText } from '../engine/math-evaluator';
import { ESDisplayEngine } from './ESDisplayEngine';
import { CWDisplayEngine } from './CWDisplayEngine';

interface LCDRendererProps {
  state: CalculatorState;
  cursorBlinkMs: number;
  onPatchState: (patch: Partial<CalculatorState>) => void;
  onAction: (action: string) => void;
}

/**
 * Hardware LCD Glass container.
 * Strictly non-touch / non-interactive (`pointer-events-none select-none`) just like a real
 * physical scientific calculator screen — all interaction flows through the physical keypad.
 */
export const LCDRenderer: React.FC<LCDRendererProps> = ({
  state,
  cursorBlinkMs,
  onPatchState,
  onAction,
}) => {
  const bundle = MODEL_REGISTRY[state.model];
  const liveAnnouncement = state.error
    ? state.error.type
    : state.result
    ? formatExactText(state.result, state.setup)
    : '';

  return (
    <div
      className="relative rounded-[10px] p-[6px] shrink-0 pointer-events-none select-none"
      style={{
        height: `${bundle.display.bezelHeightPx}px`,
        backgroundColor: 'var(--calc-bezel)',
        boxShadow: 'inset 0 3px 7px rgba(0,0,0,0.82), 0 1px 0 rgba(255,255,255,0.1)',
      }}
      aria-live="polite"
      aria-atomic="false"
    >
      <span className="sr-only">{liveAnnouncement}</span>

      {!state.poweredOn ? (
        <div
          className="w-full h-full rounded-[5px] flex flex-col items-center justify-center select-none"
          style={{
            backgroundColor: bundle.display.screenBg,
            color: bundle.display.screenInk,
            boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.32)',
          }}
        >
          <span className="opacity-25 text-[11px] font-mono tracking-widest">POWER OFF</span>
          <span className="opacity-25 text-[9px] mt-1 font-mono">Press ON to wake</span>
        </div>
      ) : bundle.display.engine === 'CW' ? (
        <CWDisplayEngine
          state={state}
          cursorBlinkMs={cursorBlinkMs}
          onPatchState={onPatchState}
          onAction={onAction}
        />
      ) : (
        <ESDisplayEngine
          state={state}
          cursorBlinkMs={cursorBlinkMs}
          onPatchState={onPatchState}
          onAction={onAction}
        />
      )}
    </div>
  );
};

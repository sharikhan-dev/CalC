import React from 'react';
import type { CalculatorState } from '../core/stateMachine';
import { MODEL_REGISTRY, type KeySpec } from '../models/registry';
import { LCDRenderer } from '../display/LCDRenderer';
import { Keypad } from '../ui/Keypad';

interface CalculatorShellProps {
  state: CalculatorState;
  pressedKeyId: string | null;
  helpMode: boolean;
  cursorBlinkMs: number;
  onPatchState: (patch: Partial<CalculatorState>) => void;
  onAction: (action: string) => void;
  onKeyPress: (key: KeySpec) => void;
  onNavPress: (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | 'OK') => void;
  onHoverKey?: (key: KeySpec | null) => void;
  onBrandClick?: () => void;
}

/**
 * CalculatorShell — Renders the outermost physical calculator body at its exact
 * fixed design dimensions (380x800, 77x162mm ratio) with zero outer wrapper card
 * and zero overflow:hidden clipping.
 */
export const CalculatorShell: React.FC<CalculatorShellProps> = ({
  state,
  pressedKeyId,
  helpMode,
  cursorBlinkMs,
  onPatchState,
  onAction,
  onKeyPress,
  onNavPress,
  onHoverKey,
  onBrandClick,
}) => {
  const bundle = MODEL_REGISTRY[state.model];
  const hw = bundle.hardware;

  const bodyBackground =
    state.model === '991es'
      ? 'linear-gradient(180deg, var(--calc-body-top) 0%, var(--calc-body) 25.5%, var(--calc-faceplate) 26.2%, #292c32 100%)'
      : 'linear-gradient(180deg, var(--calc-body-top) 0%, var(--calc-body) 28%, var(--calc-body-bottom) 100%)';

  return (
    <div
      data-calc-device={state.model}
      className={`${hw.themeClass} calc-device-root relative flex flex-col`}
      style={{
        width: `${hw.designWidth}px`,
        height: `${hw.designHeight}px`,
        borderRadius: hw.cornerRadius,
        padding: '15px 16px 20px 16px',
        background: bodyBackground,
        border: '1px solid var(--calc-body-rim)',
        boxShadow:
          '0 24px 52px -10px rgba(0, 0, 0, 0.72), 0 8px 20px -4px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 -4px 8px rgba(0, 0, 0, 0.45)',
      }}
    >
      {/* Top Brand Wordmark & Recessed Solar Cell Strip */}
      <div
        className="flex items-center justify-between gap-2 px-1 shrink-0"
        style={{ height: '36px', marginBottom: '8px' }}
      >
        <button
          type="button"
          data-calc-brand-switcher="true"
          onClick={onBrandClick}
          title="Change calculator model"
          aria-label={`Current calculator ${hw.brandName} ${hw.modelCode}. Tap to change calculator model`}
          className="flex flex-col justify-center text-left rounded-md px-1 -mx-1 py-0.5 hover:bg-white/8 active:bg-white/12 transition-colors cursor-pointer"
        >
          <div className="flex items-baseline gap-1.5">
            <span
              className="font-bold tracking-wider text-slate-100 leading-none"
              style={{ fontFamily: 'var(--font-display)', fontSize: '3.6cqw' }}
            >
              {hw.brandName}
            </span>
            <span
              className="font-mono font-semibold italic leading-none"
              style={{ color: 'var(--calc-brand-accent)', fontSize: '3.0cqw' }}
            >
              {hw.modelCode}
            </span>
          </div>
          <span
            className="font-semibold tracking-[0.1em] uppercase leading-none mt-[4px]"
            style={{ color: 'var(--calc-sub-label)', fontSize: '1.95cqw' }}
          >
            {hw.subtitle}
          </span>
        </button>

        {hw.hasSolar ? (
          <div
            className="solar-panel w-[78px] h-[23px] rounded-[4px] border border-black/75 overflow-hidden grid grid-cols-4 divide-x divide-amber-200/15 shrink-0"
            title="Two-Way Solar Cell"
            aria-hidden="true"
          >
            <div />
            <div />
            <div />
            <div />
          </div>
        ) : (
          <div className="text-right shrink-0 flex flex-col items-end">
            <span className="font-mono font-semibold tracking-wider text-slate-300 leading-none" style={{ fontSize: '2.05cqw' }}>
              252 FUNCTIONS
            </span>
            <span className="font-mono tracking-wider text-slate-400 leading-none mt-[3px]" style={{ fontSize: '1.65cqw' }}>
              DOT MATRIX
            </span>
          </div>
        )}
      </div>

      {/* Recessed LCD Screen (Dispatches ESDisplayEngine vs CWDisplayEngine) */}
      <LCDRenderer
        state={state}
        cursorBlinkMs={cursorBlinkMs}
        onPatchState={onPatchState}
        onAction={onAction}
      />

      {/* Molded Faceplate Ridge Line */}
      <div
        className="w-full shrink-0"
        style={{
          height: '2px',
          margin: '10px 0',
          background:
            'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.12) 20%, rgba(255,255,255,0.12) 80%, transparent 100%)',
        }}
      />

      {/* Physical Keypad driven by model keypad.json */}
      <Keypad
        bundle={bundle}
        shiftActive={state.shift}
        alphaActive={state.alpha}
        pressedKeyId={pressedKeyId}
        helpMode={helpMode}
        onKeyPress={onKeyPress}
        onNavPress={onNavPress}
        onHoverKey={onHoverKey}
      />
    </div>
  );
};

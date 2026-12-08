import type { CalculatorState } from '../core/stateMachine';
import { MODEL_REGISTRY } from '../models/registry';

export interface IndicatorSnapshot {
  shift: boolean;
  alpha: boolean;
  memoryM: boolean;
  sto: boolean;
  rcl: boolean;
  angleChar: 'D' | 'R' | 'G';
  fix: boolean;
  sci: boolean;
  mathIO: boolean;
  hasReplay: boolean;
  disp: boolean;
  overwrite: boolean;
  activeModeShort: string | null;
}

export function computeIndicators(state: CalculatorState): IndicatorSnapshot {
  const bundle = MODEL_REGISTRY[state.model];
  const modeEntry = bundle.modes.find((m) => m.id === state.mode);
  const modeShort =
    state.mode === 'COMP' ? null : (modeEntry?.short ?? modeEntry?.label ?? state.mode);

  return {
    shift: state.shift,
    alpha: state.alpha,
    memoryM: Math.abs(state.vars.M) > 1e-12,
    sto: state.menu?.type === 'STO',
    rcl: state.menu?.type === 'RCL',
    angleChar: state.setup.angleUnit === 'DEG' ? 'D' : state.setup.angleUnit === 'RAD' ? 'R' : 'G',
    fix: state.setup.numberFormat === 'FIX',
    sci: state.setup.numberFormat === 'SCI',
    mathIO: state.setup.ioFormat === 'MthIO',
    hasReplay: state.history.length > 0,
    disp: Boolean(state.result?.secondary),
    overwrite: state.insertOverwrite,
    activeModeShort: modeShort,
  };
}

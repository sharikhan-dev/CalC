import type { CalculatorState } from '../core/stateMachine';
import { soundEngine } from '../audio/soundEngine';

export function powerOn(state: CalculatorState): CalculatorState {
  soundEngine.play('power_on');
  return {
    ...state,
    poweredOn: true,
    shift: false,
    alpha: false,
    error: null,
    menu: null,
    expr: [],
    cursor: { path: [], offset: 0 },
    result: null,
    historyIndex: -1,
  };
}

export function powerOff(state: CalculatorState): CalculatorState {
  soundEngine.play('power_off');
  return {
    ...state,
    poweredOn: false,
    shift: false,
    alpha: false,
    menu: null,
    error: null,
  };
}

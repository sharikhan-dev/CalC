import type { ModifierState } from './ShiftManager';

export function toggleAlpha(state: ModifierState): ModifierState {
  return {
    shift: false,
    alpha: !state.alpha,
  };
}

export function consumeAlpha(state: ModifierState): ModifierState {
  return {
    ...state,
    alpha: false,
  };
}

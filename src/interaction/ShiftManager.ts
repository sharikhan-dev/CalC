export interface ModifierState {
  shift: boolean;
  alpha: boolean;
}

export function toggleShift(state: ModifierState): ModifierState {
  return {
    shift: !state.shift,
    alpha: false,
  };
}

export function consumeShift(state: ModifierState): ModifierState {
  return {
    ...state,
    shift: false,
  };
}

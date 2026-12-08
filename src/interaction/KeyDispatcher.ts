import type { KeySpec } from '../models/registry';
import type { SoundKind } from '../audio/soundEngine';

export interface ResolvedKeyEvent {
  action: string;
  keyId: string | null;
  sound: SoundKind;
}

export function resolvePhysicalKeyAction(
  key: KeySpec,
  shiftActive: boolean,
  alphaActive: boolean
): string {
  if (key.action === 'SHIFT' || key.action === 'ALPHA' || key.action === 'POWER_ON') {
    return key.action;
  }
  if (shiftActive) {
    return key.shiftAction ?? 'NOOP';
  }
  if (alphaActive) {
    if (key.alphaAction) return key.alphaAction;
    if (key.action === 'AC') return 'AC';
    return 'NOOP';
  }
  return key.action;
}

export function mapKeyboardEvent(e: KeyboardEvent): ResolvedKeyEvent | null {
  const key = e.key;

  if (/^[0-9]$/.test(key)) return { action: `CHAR:${key}`, keyId: `K_${key}`, sound: 'num' };
  if (key === '.') return { action: 'CHAR:.', keyId: 'K_DOT', sound: 'num' };
  if (key === '+') return { action: 'CHAR:+', keyId: 'K_ADD', sound: 'op' };
  if (key === '-') return { action: 'CHAR:−', keyId: 'K_SUB', sound: 'op' };
  if (key === '*') return { action: 'CHAR:×', keyId: 'K_MUL', sound: 'op' };
  if (key === '/') return { action: 'CHAR:÷', keyId: 'K_DIV', sound: 'op' };
  if (key === '(') return { action: 'CHAR:(', keyId: 'K_LP', sound: 'fn' };
  if (key === ')') return { action: 'CHAR:)', keyId: 'K_RP', sound: 'fn' };
  if (key === '^') return { action: 'TPL:pow', keyId: 'K_POW', sound: 'fn' };
  if (key === '!') return { action: 'CHAR:!', keyId: null, sound: 'fn' };
  if (key === '%') return { action: 'CHAR:%', keyId: null, sound: 'fn' };
  if (key === 'Enter' || key === '=') return { action: 'EVAL', keyId: 'K_EQ', sound: 'accent' };
  if (key === 'Backspace') return { action: 'DEL', keyId: 'K_DEL', sound: 'accent' };
  if (key === 'Escape') return { action: 'AC', keyId: 'K_AC', sound: 'accent' };
  if (key === 'ArrowLeft') return { action: 'NAV:LEFT', keyId: 'DPAD_LEFT', sound: 'dpad' };
  if (key === 'ArrowRight') return { action: 'NAV:RIGHT', keyId: 'DPAD_RIGHT', sound: 'dpad' };
  if (key === 'ArrowUp') return { action: 'NAV:UP', keyId: 'DPAD_UP', sound: 'dpad' };
  if (key === 'ArrowDown') return { action: 'NAV:DOWN', keyId: 'DPAD_DOWN', sound: 'dpad' };
  if (key === 'p' || key === 'P') return { action: 'CONST:pi', keyId: 'K_EXP', sound: 'fn' };
  if (key === 's') return { action: 'FUNC:sin', keyId: 'K_SIN', sound: 'fn' };
  if (key === 'c') return { action: 'FUNC:cos', keyId: 'K_COS', sound: 'fn' };
  if (key === 't') return { action: 'FUNC:tan', keyId: 'K_TAN', sound: 'fn' };
  if (key === 'r') return { action: 'TPL:sqrt', keyId: 'K_SQRT', sound: 'fn' };
  if (key === 'f') return { action: 'TPL:frac', keyId: 'K_FRAC', sound: 'fn' };
  if (key === 'l') return { action: 'FUNC:log', keyId: 'K_LOG', sound: 'fn' };
  if (key === 'n') return { action: 'FUNC:ln', keyId: 'K_LN', sound: 'fn' };
  if (key === 'd') return { action: 'TOGGLE_SD', keyId: 'K_SD', sound: 'fn' };
  if (key === 'x' || key === 'X') return { action: 'VAR:X', keyId: null, sound: 'fn' };
  if (key === 'y' || key === 'Y') return { action: 'VAR:Y', keyId: null, sound: 'fn' };

  return null;
}

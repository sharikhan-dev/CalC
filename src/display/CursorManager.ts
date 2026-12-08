export {
  deleteAtCursor,
  extractPrecedingAtom,
  getSlotAtPath,
  insertNodesAtCursor,
  moveCursorLeft,
  moveCursorRight,
  moveCursorVertical,
} from '../core/tokens';

/**
 * Configurable simulator timing defaults.
 * These are user-tunable simulator UX settings (not claims about physical Casio timings).
 */
export interface SimulatorTimingSettings {
  cursorBlinkMs: number; // default ~500ms half-cycle (1000ms full period)
  pressStateMs: number; // default 110ms for keyboard press flash
  calcDelayMs: number; // default 0ms (optional simulated delay for heavy ops)
}

export const DEFAULT_TIMING_SETTINGS: SimulatorTimingSettings = {
  cursorBlinkMs: 500,
  pressStateMs: 110,
  calcDelayMs: 0,
};

const TIMING_STORAGE_KEY = 'scicalc_timing_settings_v1';

export function loadTimingSettings(): SimulatorTimingSettings {
  try {
    const raw = localStorage.getItem(TIMING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TIMING_SETTINGS };
    const p = JSON.parse(raw);
    return {
      cursorBlinkMs: typeof p.cursorBlinkMs === 'number' ? Math.max(200, Math.min(1200, p.cursorBlinkMs)) : 500,
      pressStateMs: typeof p.pressStateMs === 'number' ? Math.max(40, Math.min(300, p.pressStateMs)) : 110,
      calcDelayMs: typeof p.calcDelayMs === 'number' ? Math.max(0, Math.min(600, p.calcDelayMs)) : 0,
    };
  } catch {
    return { ...DEFAULT_TIMING_SETTINGS };
  }
}

export function saveTimingSettings(settings: SimulatorTimingSettings): void {
  try {
    localStorage.setItem(TIMING_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

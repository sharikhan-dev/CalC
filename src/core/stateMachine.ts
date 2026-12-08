import type {
  BaseMode,
  CalcError,
  CalcMode,
  CursorPos,
  CWUiState,
  ExactResult,
  ExprNode,
  HistoryEntry,
  MatrixData,
  MenuOverlay,
  ModelId,
  SetupConfig,
  StatRow,
  StatType,
  VariableName,
  VectorData,
} from './types';
import {
  cloneNodes,
  collectVariables,
  deleteAtCursor,
  exprToPlainString,
  extractPrecedingAtom,
  insertNodesAtCursor,
  moveCursorLeft,
  moveCursorRight,
  moveCursorVertical,
} from './tokens';
import { evaluateExpression, evaluateToVal } from '../engine/evaluator';
import { primeFactorize } from '../engine/exact';
import { newtonSolve } from '../modules/calculus';
import { getScientificConstants, UNIT_CONVERSIONS } from '../engine/constants';
import { soundEngine } from '../audio/soundEngine';
import { resolveModelError } from '../engine/error-handler';
import { MODEL_REGISTRY } from '../models/registry';
import { createInitialCWUi, reduceCWAction } from './cwStateMachine';

export interface CalculatorState {
  model: ModelId;
  poweredOn: boolean;
  mode: CalcMode;
  baseMode: BaseMode;
  statType: StatType;
  setup: SetupConfig;
  shift: boolean;
  alpha: boolean;
  insertOverwrite: boolean;
  expr: ExprNode[];
  cursor: CursorPos;
  result: ExactResult | null;
  forceDecimal: boolean;
  forceMixed: boolean;
  forceDMS: boolean;
  engShift: number;
  error: CalcError | null;
  ans: ExactResult;
  preAns: ExactResult;
  vars: Record<VariableName, number>;
  history: HistoryEntry[];
  historyIndex: number; // -1 when editing fresh expression
  menu: MenuOverlay | null;
  // Module persistent states per model
  statRows: StatRow[];
  matrices: Record<'MatA' | 'MatB' | 'MatC' | 'MatD' | 'MatAns', MatrixData>;
  vectors: Record<'VctA' | 'VctB' | 'VctC' | 'VctD' | 'VctAns', VectorData>;
  spreadsheet: Record<string, string>;
  tableExpr: ExprNode[];
  tableStart: number;
  tableEnd: number;
  tableStep: number;
  statusToast?: string;
  cwUi?: CWUiState;
  modeKeyEvent?: { action: string; nonce: number };
}

const FULL_PANEL_MODES = new Set<CalcMode>([
  'STAT', 'TABLE', 'EQN', 'MATRIX', 'VECTOR', 'DIST', 'SPREADSHEET', 'INEQ', 'RATIO', 'MATHBOX', 'PERIODIC',
]);

export const DEFAULT_SETUP: SetupConfig = {
  ioFormat: 'MthIO',
  mathOutput: 'MathO',
  angleUnit: 'DEG',
  numberFormat: 'NORM1',
  fixDigits: 2,
  sciDigits: 3,
  fractionFormat: 'd/c',
  decimalMark: 'DOT',
  statFreq: false,
  complexOutput: 'a+bi',
  engSymbols: false,
  cwContrast: 3,
  cwAutoPowerOff: 10,
  cwQrVersion: 11,
};

export const ZERO_RESULT: ExactResult = { kind: 'rational', numeric: 0, num: 0, den: 1 };

export const DEFAULT_VARS: Record<VariableName, number> = {
  A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, X: 0, Y: 0, M: 0,
};

export function createInitialState(model: ModelId): CalculatorState {
  return {
    model,
    poweredOn: true,
    mode: 'COMP',
    baseMode: 'DEC',
    statType: '1-VAR',
    setup: { ...DEFAULT_SETUP },
    shift: false,
    alpha: false,
    insertOverwrite: false,
    expr: [],
    cursor: { path: [], offset: 0 },
    result: null,
    forceDecimal: false,
    forceMixed: false,
    forceDMS: false,
    engShift: 0,
    error: null,
    ans: { ...ZERO_RESULT },
    preAns: { ...ZERO_RESULT },
    vars: { ...DEFAULT_VARS },
    history: [],
    historyIndex: -1,
    menu: null,
    statRows: [
      { x: 10, y: 21, freq: 1 },
      { x: 20, y: 39, freq: 1 },
      { x: 30, y: 62, freq: 1 },
      { x: 40, y: 81, freq: 1 },
    ],
    matrices: {
      MatA: { rows: 2, cols: 2, values: [[2, 1], [5, 3]] },
      MatB: { rows: 2, cols: 2, values: [[1, 4], [2, 2]] },
      MatC: { rows: 3, cols: 3, values: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] },
      MatD: { rows: 2, cols: 2, values: [[1, 0], [0, 1]] },
      MatAns: { rows: 2, cols: 2, values: [[0, 0], [0, 0]] },
    },
    vectors: {
      VctA: { dim: 3, values: [2, 3, -1] },
      VctB: { dim: 3, values: [4, -1, 2] },
      VctC: { dim: 3, values: [1, 0, 0] },
      VctD: { dim: 3, values: [0, 1, 0] },
      VctAns: { dim: 3, values: [0, 0, 0] },
    },
    spreadsheet: {
      A1: '12', B1: '4', C1: '=A1*B1',
      A2: '18', B2: '6', C2: '=A2*B2',
      A3: '25', B3: '5', C3: '=A3*B3',
      A4: '=SUM(A1:A3)', B4: '=MEAN(B1:B3)', C4: '=SUM(C1:C3)',
    },
    tableExpr: [
      { kind: 'const', name: 'X', display: 'X' },
      { kind: 'char', value: '²' },
      { kind: 'char', value: '−' },
      { kind: 'char', value: '2' },
      { kind: 'const', name: 'X', display: 'X' },
    ],
    tableStart: -2,
    tableEnd: 4,
    tableStep: 1,
    cwUi: model === '991cw' ? createInitialCWUi() : undefined,
  };
}

const STORAGE_PREFIX = 'scicalc_state_v2_';

export function loadModelState(model: ModelId): CalculatorState {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + model);
    if (!raw) return createInitialState(model);
    const parsed = JSON.parse(raw) as Partial<CalculatorState>;
    const base = createInitialState(model);
    return {
      ...base,
      ...parsed,
      model,
      setup: { ...base.setup, ...(parsed.setup ?? {}) },
      vars: { ...base.vars, ...(parsed.vars ?? {}) },
      menu: null,
      error: null,
      shift: false,
      alpha: false,
    };
  } catch {
    return createInitialState(model);
  }
}

export function saveModelState(state: CalculatorState) {
  try {
    const serializable = {
      ...state,
      menu: null,
      error: null,
      shift: false,
      alpha: false,
      modeKeyEvent: undefined,
    };
    localStorage.setItem(STORAGE_PREFIX + state.model, JSON.stringify(serializable));
  } catch {
    // ignore quota errors
  }
}

function isBinaryOperatorChar(ch: string): boolean {
  return ['+', '−', '×', '÷', '^', '²', '³', '⁻¹', '!', '%', 'P', 'C', '÷R', 'and', 'or', 'xor', 'xnor'].includes(ch);
}

export function reduceCalculatorAction(state: CalculatorState, rawAction: string): CalculatorState {
  // Power handling
  if (rawAction === 'POWER_ON') {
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

  if (!state.poweredOn) return state;

  if (rawAction === 'POWER_OFF') {
    soundEngine.play('power_off');
    return {
      ...state,
      poweredOn: false,
      shift: false,
      alpha: false,
      menu: null,
      error: null,
      expr: [],
      cursor: { path: [], offset: 0 },
      result: null,
      historyIndex: -1,
    };
  }

  // Clear error on AC, or jump back to exact error location on LEFT/RIGHT (Locate-Error)
  if (state.error) {
    if (rawAction === 'AC') {
      return { ...state, error: null, expr: [], cursor: { path: [], offset: 0 }, result: null, shift: false, alpha: false };
    }
    if (rawAction === 'NAV:LEFT' || rawAction === 'NAV:RIGHT' || rawAction === 'DEL') {
      return {
        ...state,
        error: null,
        cursor: state.error.errorPos ?? { path: [], offset: state.expr.length },
        shift: false,
        alpha: false,
      };
    }
    // Any other key clears error and starts fresh
    state = { ...state, error: null };
  }

  // Unsupported SHIFT/ALPHA combo -> consume modifier without accidental function
  if (rawAction === 'NOOP') {
    return { ...state, shift: false, alpha: false };
  }

  // Dedicated FX-991CW (ClassWiz) menu/navigation reducer
  if (state.model === '991cw') {
    const cwHandled = reduceCWAction(state, rawAction, reduceCalculatorAction);
    if (cwHandled) return cwHandled;
  }

  // Modifier keys
  if (rawAction === 'SHIFT') {
    return { ...state, shift: !state.shift, alpha: false };
  }
  if (rawAction === 'ALPHA') {
    return { ...state, alpha: !state.alpha, shift: false };
  }

  // Always reset shift/alpha after consuming a non-modifier action
  const s: CalculatorState = { ...state, shift: false, alpha: false };

  // Handle AC anytime
  if (rawAction === 'AC') {
    const nextNonce = (s.modeKeyEvent?.nonce ?? 0) + 1;
    return {
      ...s,
      expr: [],
      cursor: { path: [], offset: 0 },
      result: null,
      forceDecimal: false,
      forceMixed: false,
      forceDMS: false,
      engShift: 0,
      historyIndex: -1,
      menu: null,
      modeKeyEvent: !s.menu && FULL_PANEL_MODES.has(s.mode) ? { action: 'AC', nonce: nextNonce } : s.modeKeyEvent,
    };
  }

  // Handle CALC / SOLVE interactive variable prompt
  if (s.menu && (s.menu.type === 'CALC_PROMPT' || s.menu.type === 'SOLVE_PROMPT')) {
    if (rawAction.startsWith('CHAR:')) {
      const ch = rawAction.slice(5);
      if (/^[0-9.\-−]$/.test(ch)) {
        const mapped = ch === '−' ? '-' : ch;
        return {
          ...s,
          menu: { ...s.menu, promptInput: (s.menu.promptInput ?? '') + mapped },
        };
      }
      return s;
    }
    if (rawAction === 'DEL') {
      return {
        ...s,
        menu: { ...s.menu, promptInput: (s.menu.promptInput ?? '').slice(0, -1) },
      };
    }
    if (rawAction === 'EVAL' || rawAction === 'NAV:OK') {
      const varsList = s.menu.promptVars ?? [];
      const idx = s.menu.promptIndex ?? 0;
      const curVar = varsList[idx];
      const nextVars = { ...s.vars };
      if (curVar && s.menu.promptInput && s.menu.promptInput.trim() !== '') {
        const parsed = parseFloat(s.menu.promptInput);
        if (Number.isFinite(parsed)) nextVars[curVar] = parsed;
      }
      if (idx + 1 < varsList.length) {
        return {
          ...s,
          vars: nextVars,
          menu: { ...s.menu, promptIndex: idx + 1, promptInput: '' },
        };
      }
      // Execute CALC or SOLVE!
      if (s.menu.type === 'CALC_PROMPT') {
        return runEvaluation({ ...s, vars: nextVars, menu: null }, false);
      } else {
        return runSolve({ ...s, vars: nextVars, menu: null });
      }
    }
    return s;
  }

  // Handle CLR confirmation menu
  if (s.menu?.type === 'CLR') {
    if (!s.menu.clrChoice) {
      if (rawAction === 'CHAR:1') return { ...s, menu: { type: 'CLR', clrChoice: 'SETUP' } };
      if (rawAction === 'CHAR:2') return { ...s, menu: { type: 'CLR', clrChoice: 'MEMORY' } };
      if (rawAction === 'CHAR:3') return { ...s, menu: { type: 'CLR', clrChoice: 'ALL' } };
    } else {
      if (rawAction === 'EVAL' || rawAction === 'NAV:OK') {
        const choice = s.menu.clrChoice;
        if (choice === 'SETUP') {
          return { ...s, setup: { ...DEFAULT_SETUP }, menu: null, statusToast: 'Setup Initialized' };
        }
        if (choice === 'MEMORY') {
          return { ...s, vars: { ...DEFAULT_VARS }, ans: { ...ZERO_RESULT }, preAns: { ...ZERO_RESULT }, menu: null, statusToast: 'Memory Cleared' };
        }
        const fresh = createInitialState(s.model);
        return { ...fresh, statusToast: 'Reset All Complete' };
      }
      if (rawAction === 'AC' || rawAction === 'DEL') {
        return { ...s, menu: null };
      }
    }
    return s;
  }

  // Handle STO / RCL quick variable selection (accepts both VAR:* and direct ES physical variable keys without ALPHA!)
  if (s.menu?.type === 'STO' || s.menu?.type === 'RCL') {
    const directEsVarMap: Record<string, VariableName> = {
      'CHAR:−': 'A',
      DMS_KEY: 'B',
      'MENU:HYP': 'C',
      'FUNC:sin': 'D',
      'FUNC:cos': 'E',
      'FUNC:tan': 'F',
      'CHAR:)': 'X',
      TOGGLE_SD: 'Y',
      M_PLUS: 'M',
    };
    const varName: VariableName | undefined = rawAction.startsWith('VAR:')
      ? (rawAction.slice(4) as VariableName)
      : directEsVarMap[rawAction];

    if (varName) {
      if (s.menu.type === 'STO') {
        let valToStore = s.result ? s.result.numeric : s.ans.numeric;
        if (s.expr.length > 0 && !s.result) {
          try {
            const evalRes = evaluateExpression(s.expr, {
              angleUnit: s.setup.angleUnit,
              mode: s.mode,
              baseMode: s.baseMode,
              setup: s.setup,
              ans: s.ans,
              preAns: s.preAns,
              vars: s.vars,
            });
            valToStore = evalRes.numeric;
          } catch {
            // fallback
          }
        }
        return {
          ...s,
          vars: { ...s.vars, [varName]: valToStore },
          menu: null,
          statusToast: `→ ${varName}`,
        };
      } else {
        const val = s.vars[varName] ?? 0;
        return {
          ...s,
          menu: null,
          result: { kind: 'decimal', numeric: val },
          statusToast: `${varName} = ${val}`,
        };
      }
    }
    // Also allow closing menu on AC or non-var
  }

  // Handle MODE numbered selection + D-pad cursor navigation via physical keypad
  if (s.menu?.type === 'MODE') {
    const bundle = MODEL_REGISTRY[s.model];
    const count = bundle.modes.length;
    const curSel = Math.min(count - 1, Math.max(0, s.menu.selectedIndex ?? Math.max(0, bundle.modes.findIndex((m) => m.id === s.mode))));
    if (rawAction.startsWith('CHAR:')) {
      const num = Number(rawAction.slice(5));
      const target = bundle.modes.find((m) => m.index === num);
      if (target) {
        const nextSetup =
          target.id === 'STAT' && (s.model === '82es' || s.model === '991es')
            ? { ...s.setup, ioFormat: 'LineIO' as const }
            : s.setup;
        return {
          ...s,
          mode: target.id,
          setup: nextSetup,
          menu: null,
          expr: [],
          cursor: { path: [], offset: 0 },
          result: null,
          error: null,
        };
      }
      return s;
    }
    if (rawAction === 'NAV:RIGHT') {
      return { ...s, menu: { ...s.menu, selectedIndex: (curSel + 1) % count } };
    }
    if (rawAction === 'NAV:LEFT') {
      return { ...s, menu: { ...s.menu, selectedIndex: (curSel - 1 + count) % count } };
    }
    if (rawAction === 'NAV:DOWN') {
      const cols = count <= 3 ? 1 : 2;
      return { ...s, menu: { ...s.menu, selectedIndex: (curSel + cols) % count } };
    }
    if (rawAction === 'NAV:UP') {
      const cols = count <= 3 ? 1 : 2;
      return { ...s, menu: { ...s.menu, selectedIndex: (curSel - cols + count) % count } };
    }
    if (rawAction === 'EVAL' || rawAction === 'NAV:OK') {
      const target = bundle.modes[curSel];
      if (target) {
        const nextSetup =
          target.id === 'STAT' && (s.model === '82es' || s.model === '991es')
            ? { ...s.setup, ioFormat: 'LineIO' as const }
            : s.setup;
        return {
          ...s,
          mode: target.id,
          setup: nextSetup,
          menu: null,
          expr: [],
          cursor: { path: [], offset: 0 },
          result: null,
          error: null,
        };
      }
    }
    if (rawAction === 'DEL') {
      return { ...s, menu: null };
    }
    if (rawAction !== 'MENU:MODE' && !rawAction.startsWith('MENU:') && !rawAction.startsWith('MODE:')) {
      return s;
    }
  }

  // Handle ES 2-page SETUP menu via physical keypad (1-8, UP/DOWN, sub-menus)
  if (s.menu?.type === 'SETUP') {
    const page = s.menu.page ?? 0;
    const sub = s.menu.setupSubMenu;
    if (sub) {
      if (rawAction.startsWith('CHAR:')) {
        const d = Number(rawAction.slice(5));
        if (sub === 'MTHIO' && (d === 1 || d === 2)) {
          return {
            ...s,
            setup: { ...s.setup, ioFormat: 'MthIO', mathOutput: d === 1 ? 'MathO' : 'LineO' },
            menu: null,
            statusToast: d === 1 ? 'MathI/MathO' : 'MathI/LineO',
          };
        }
        if (sub === 'FIX' && Number.isInteger(d) && d >= 0 && d <= 9) {
          return {
            ...s,
            setup: { ...s.setup, numberFormat: 'FIX', fixDigits: d },
            menu: null,
            statusToast: `Fix ${d}`,
          };
        }
        if (sub === 'SCI' && Number.isInteger(d) && d >= 0 && d <= 9) {
          return {
            ...s,
            setup: { ...s.setup, numberFormat: 'SCI', sciDigits: d },
            menu: null,
            statusToast: `Sci ${d}`,
          };
        }
        if (sub === 'NORM' && (d === 1 || d === 2)) {
          return {
            ...s,
            setup: { ...s.setup, numberFormat: d === 1 ? 'NORM1' : 'NORM2' },
            menu: null,
            statusToast: `Norm ${d}`,
          };
        }
        if (sub === 'STAT_FREQ' && (d === 1 || d === 2)) {
          return {
            ...s,
            setup: { ...s.setup, statFreq: d === 1 },
            menu: null,
            statusToast: d === 1 ? 'STAT Freq ON' : 'STAT Freq OFF',
          };
        }
        if (sub === 'DISP' && (d === 1 || d === 2)) {
          return {
            ...s,
            setup: { ...s.setup, decimalMark: d === 1 ? 'DOT' : 'COMMA' },
            menu: null,
            statusToast: d === 1 ? 'Disp Dot' : 'Disp Comma',
          };
        }
        if (sub === 'CMPLX_FMT' && (d === 1 || d === 2)) {
          return {
            ...s,
            setup: { ...s.setup, complexOutput: d === 1 ? 'a+bi' : 'r<theta' },
            menu: null,
            statusToast: d === 1 ? 'a+bi' : 'r∠θ',
          };
        }
        if (sub === 'ENG_SYM' && (d === 1 || d === 2)) {
          return {
            ...s,
            setup: { ...s.setup, engSymbols: d === 1 },
            menu: null,
            statusToast: d === 1 ? 'ENG Sym ON' : 'ENG Sym OFF',
          };
        }
      }
      if (rawAction === 'DEL' || rawAction === 'NAV:LEFT') {
        return { ...s, menu: { ...s.menu, setupSubMenu: undefined } };
      }
      return s;
    }

    if (rawAction === 'NAV:DOWN') return { ...s, menu: { ...s.menu, page: (page + 1) % 2 } };
    if (rawAction === 'NAV:UP') return { ...s, menu: { ...s.menu, page: (page + 1) % 2 } };
    if (rawAction.startsWith('CHAR:')) {
      const d = Number(rawAction.slice(5));
      if (page === 0) {
        if (d === 1) return { ...s, menu: { ...s.menu, setupSubMenu: 'MTHIO' } };
        if (d === 2) return { ...s, setup: { ...s.setup, ioFormat: 'LineIO', mathOutput: 'LineO' }, menu: null, statusToast: 'LineI/LineO' };
        if (d === 3) return { ...s, setup: { ...s.setup, angleUnit: 'DEG' }, menu: null, statusToast: 'Deg' };
        if (d === 4) return { ...s, setup: { ...s.setup, angleUnit: 'RAD' }, menu: null, statusToast: 'Rad' };
        if (d === 5) return { ...s, setup: { ...s.setup, angleUnit: 'GRA' }, menu: null, statusToast: 'Gra' };
        if (d === 6) return { ...s, menu: { ...s.menu, setupSubMenu: 'FIX' } };
        if (d === 7) return { ...s, menu: { ...s.menu, setupSubMenu: 'SCI' } };
        if (d === 8) return { ...s, menu: { ...s.menu, setupSubMenu: 'NORM' } };
      } else {
        if (d === 1) return { ...s, setup: { ...s.setup, fractionFormat: 'ab/c' }, menu: null, statusToast: 'ab/c' };
        if (d === 2) return { ...s, setup: { ...s.setup, fractionFormat: 'd/c' }, menu: null, statusToast: 'd/c' };
        if (d === 3) return { ...s, menu: { ...s.menu, setupSubMenu: 'STAT_FREQ' } };
        if (d === 4) return { ...s, menu: { ...s.menu, setupSubMenu: 'DISP' } };
        if (d === 5 && s.model !== '82es') return { ...s, menu: { ...s.menu, setupSubMenu: 'CMPLX_FMT' } };
        if (d === 6 && s.model !== '82es') return { ...s, menu: { ...s.menu, setupSubMenu: 'ENG_SYM' } };
      }
    }
  }

  // Handle HYP numbered selection (1:sinh .. 6:tanh⁻¹)
  if (s.menu?.type === 'HYP' && rawAction.startsWith('CHAR:')) {
    const hypMap: Record<string, string> = {
      '1': 'sinh',
      '2': 'cosh',
      '3': 'tanh',
      '4': 'asinh',
      '5': 'acosh',
      '6': 'atanh',
    };
    const fn = hypMap[rawAction.slice(5)];
    if (fn) {
      return reduceCalculatorAction({ ...s, menu: null }, `FUNC:${fn}`);
    }
  }

  // Handle DRG numbered selection (1:°, 2:ʳ, 3:ᵍ)
  if (s.menu?.type === 'DRG' && rawAction.startsWith('CHAR:')) {
    const drgMap: Record<string, string> = { '1': '°', '2': 'ʳ', '3': 'ᵍ' };
    const ch = drgMap[rawAction.slice(5)];
    if (ch) {
      return reduceCalculatorAction({ ...s, menu: null }, `CHAR:${ch}`);
    }
  }

  // Handle CMPLX submenu (1:arg, 2:Conjg, 3:▸r∠θ, 4:▸a+bi)
  if (s.menu?.type === 'CMPLX_MENU' && rawAction.startsWith('CHAR:')) {
    const d = rawAction.slice(5);
    if (d === '1') return reduceCalculatorAction({ ...s, menu: null }, 'FUNC:Arg');
    if (d === '2') return reduceCalculatorAction({ ...s, menu: null }, 'FUNC:Conjg');
    if (d === '3') {
      return {
        ...s,
        menu: null,
        setup: { ...s.setup, complexOutput: 'r<theta' },
        statusToast: '▸r∠θ',
      };
    }
    if (d === '4') {
      return {
        ...s,
        menu: null,
        setup: { ...s.setup, complexOutput: 'a+bi' },
        statusToast: '▸a+bi',
      };
    }
  }

  // Handle BASE logic submenu (1:and, 2:or, 3:xor, 4:xnor, 5:Not(, 6:Neg()
  if (s.menu?.type === 'BASE_MENU' && rawAction.startsWith('CHAR:')) {
    const d = rawAction.slice(5);
    if (d === '1') return reduceCalculatorAction({ ...s, menu: null }, 'CHAR:and');
    if (d === '2') return reduceCalculatorAction({ ...s, menu: null }, 'CHAR:or');
    if (d === '3') return reduceCalculatorAction({ ...s, menu: null }, 'CHAR:xor');
    if (d === '4') return reduceCalculatorAction({ ...s, menu: null }, 'CHAR:xnor');
    if (d === '5') return reduceCalculatorAction({ ...s, menu: null }, 'FUNC:Not');
    if (d === '6') return reduceCalculatorAction({ ...s, menu: null }, 'FUNC:Neg');
  }

  // Handle 2-digit keypad code entry (01–40 on ES, 01–47 on CW) & pagination inside CONST / CONV menus
  if (s.menu?.type === 'CONST' || s.menu?.type === 'CONV') {
    const total = s.menu.type === 'CONST' ? getScientificConstants(s.model).length : UNIT_CONVERSIONS.length;
    const perPage = 8;
    const pageCount = Math.max(1, Math.ceil(total / perPage));
    const curPage = s.menu.page ?? 0;
    if (rawAction === 'NAV:DOWN' || rawAction === 'NAV:RIGHT') {
      return { ...s, menu: { ...s.menu, page: (curPage + 1) % pageCount } };
    }
    if (rawAction === 'NAV:UP' || rawAction === 'NAV:LEFT') {
      return { ...s, menu: { ...s.menu, page: (curPage - 1 + pageCount) % pageCount } };
    }
    if (rawAction === 'DEL') {
      if (s.menu.codeBuffer) {
        return { ...s, menu: { ...s.menu, codeBuffer: s.menu.codeBuffer.slice(0, -1) } };
      }
      return { ...s, menu: null };
    }
    if (rawAction.startsWith('CHAR:')) {
      const ch = rawAction.slice(5);
      if (/^[0-9]$/.test(ch)) {
        const nextBuf = ((s.menu.codeBuffer ?? '') + ch).slice(-2);
        if (nextBuf.length === 2) {
          const prefix = s.menu.type === 'CONST' ? 'INSERT_CONST:' : 'INSERT_CONV:';
          const modelConsts = getScientificConstants(s.model);
          const valid =
            s.menu.type === 'CONST'
              ? modelConsts.some((c) => c.code === nextBuf)
              : UNIT_CONVERSIONS.some((c) => c.code === nextBuf);
          if (valid) {
            return reduceCalculatorAction({ ...s, menu: null }, `${prefix}${nextBuf}`);
          }
          return { ...s, menu: { ...s.menu, codeBuffer: '' }, statusToast: `Code ${nextBuf} invalid` };
        }
        return { ...s, menu: { ...s.menu, codeBuffer: nextBuf } };
      }
      return s;
    }
  }

  // Direct Complex output format switching (used by CW CATALOG)
  if (rawAction.startsWith('CMPLX_FMT:')) {
    const fmt = rawAction.slice('CMPLX_FMT:'.length) as 'a+bi' | 'r<theta';
    return {
      ...s,
      menu: null,
      setup: { ...s.setup, complexOutput: fmt },
      statusToast: fmt === 'r<theta' ? '▸r∠θ' : '▸a+bi',
    };
  }

  // Context-aware SHIFT+2 (CMPLX) and SHIFT+3 (BASE)
  if (rawAction === 'SHIFT_CMPLX') {
    if (s.mode === 'CMPLX') {
      return { ...s, menu: s.menu?.type === 'CMPLX_MENU' ? null : { type: 'CMPLX_MENU' } };
    }
    return reduceCalculatorAction(s, 'MODE:CMPLX');
  }
  if (rawAction === 'SHIFT_BASE') {
    if (s.mode === 'BASE-N') {
      return { ...s, menu: s.menu?.type === 'BASE_MENU' ? null : { type: 'BASE_MENU' } };
    }
    return reduceCalculatorAction(s, 'MODE:BASE-N');
  }

  // Open menus
  if (rawAction.startsWith('MENU:')) {
    const mType = rawAction.slice(5) as MenuOverlay['type'];
    const bundle = MODEL_REGISTRY[s.model];
    const modeIdx = mType === 'MODE' ? Math.max(0, bundle.modes.findIndex((m) => m.id === s.mode)) : 0;
    return {
      ...s,
      menu: s.menu?.type === mType ? null : { type: mType, page: 0, selectedIndex: modeIdx, codeBuffer: '' },
    };
  }

  // Direct mode switch (e.g. SHIFT+1 STAT, MODE click)
  if (rawAction.startsWith('MODE:')) {
    const nextMode = rawAction.slice(5) as CalcMode;
    const bundle = MODEL_REGISTRY[s.model];
    if (!bundle.modes.some((m) => m.id === nextMode)) {
      return s;
    }
    const nextSetup =
      nextMode === 'STAT' && (s.model === '82es' || s.model === '991es')
        ? { ...s.setup, ioFormat: 'LineIO' as const }
        : s.setup;
    return {
      ...s,
      mode: nextMode,
      setup: nextSetup,
      menu: null,
      expr: [],
      cursor: { path: [], offset: 0 },
      result: null,
      error: null,
    };
  }

  // BASE-N radix switching (via BASE:* actions or physical DEC/HEX/BIN/OCT keys in BASE-N mode)
  const baseShortcutMap: Record<string, 'DEC' | 'HEX' | 'BIN' | 'OCT'> = {
    'BASE:DEC': 'DEC',
    'BASE:HEX': 'HEX',
    'BASE:BIN': 'BIN',
    'BASE:OCT': 'OCT',
  };
  let targetBase = baseShortcutMap[rawAction];
  if (!targetBase && s.mode === 'BASE-N' && !s.menu) {
    if (rawAction === 'CHAR:²') targetBase = 'DEC';
    else if (rawAction === 'TPL:pow') targetBase = 'HEX';
    else if (rawAction === 'FUNC:log') targetBase = 'BIN';
    else if (rawAction === 'FUNC:ln') targetBase = 'OCT';
  }
  if (targetBase) {
    const convertedResult =
      s.result && s.result.kind === 'basen'
        ? { ...s.result, baseMode: targetBase }
        : s.result;
    return {
      ...s,
      baseMode: targetBase,
      result: convertedResult,
      expr: s.result ? [] : s.expr,
      cursor: s.result ? { path: [], offset: 0 } : s.cursor,
      error: null,
      menu: null,
    };
  }

  // Forward physical keypad presses into interactive full-panel LCD modes (non-touch hardware operation)
  if (!s.menu && FULL_PANEL_MODES.has(s.mode)) {
    const nextEvent = { action: rawAction, nonce: (s.modeKeyEvent?.nonce ?? 0) + 1 };
    if (s.mode !== 'TABLE') {
      return { ...s, modeKeyEvent: nextEvent };
    }
    // In TABLE mode, also allow expression editing actions to update state.expr (matches manual & unit tests)
    if (rawAction === 'EVAL' || rawAction === 'EVAL_APPROX' || rawAction === 'NAV:OK' || rawAction === 'NAV:UP' || rawAction === 'NAV:DOWN') {
      return { ...s, modeKeyEvent: nextEvent };
    }
    // Attach event and fall through to update s.expr/s.cursor for f(X) input
    s.modeKeyEvent = nextEvent;
  }

  // Toggle INS overwrite mode
  if (rawAction === 'TOGGLE_INS') {
    return { ...s, insertOverwrite: !s.insertOverwrite };
  }

  // Navigation arrows (Replay + Cursor)
  if (rawAction === 'NAV:LEFT') {
    if (s.result && s.expr.length > 0) {
      // Pressing ◀ after result jumps to end of expression for editing (Section 5)
      return { ...s, result: null, cursor: { path: [], offset: s.expr.length } };
    }
    return { ...s, cursor: moveCursorLeft(s.expr, s.cursor) };
  }
  if (rawAction === 'NAV:RIGHT') {
    if (s.result && s.expr.length > 0) {
      // Pressing ▶ after result jumps to start of expression for editing
      return { ...s, result: null, cursor: { path: [], offset: 0 } };
    }
    return { ...s, cursor: moveCursorRight(s.expr, s.cursor) };
  }
  if (rawAction === 'NAV:UP') {
    const vert = moveCursorVertical(s.expr, s.cursor, 'up');
    if (vert && !s.result) return { ...s, cursor: vert };
    // Replay history backwards
    if (s.history.length > 0) {
      const nextIdx = s.historyIndex === -1 ? s.history.length - 1 : Math.max(0, s.historyIndex - 1);
      const entry = s.history[nextIdx];
      return {
        ...s,
        historyIndex: nextIdx,
        expr: cloneNodes(entry.expression),
        cursor: { path: [], offset: entry.expression.length },
        result: entry.result,
        forceDecimal: false,
        forceDMS: false,
        engShift: 0,
      };
    }
    return s;
  }
  if (rawAction === 'NAV:DOWN') {
    const vert = moveCursorVertical(s.expr, s.cursor, 'down');
    if (vert && !s.result) return { ...s, cursor: vert };
    if (s.history.length > 0 && s.historyIndex !== -1) {
      if (s.historyIndex + 1 < s.history.length) {
        const nextIdx = s.historyIndex + 1;
        const entry = s.history[nextIdx];
        return {
          ...s,
          historyIndex: nextIdx,
          expr: cloneNodes(entry.expression),
          cursor: { path: [], offset: entry.expression.length },
          result: entry.result,
          forceDecimal: false,
          forceDMS: false,
          engShift: 0,
        };
      }
      return { ...s, historyIndex: -1, expr: [], cursor: { path: [], offset: 0 }, result: null };
    }
    return s;
  }

  // Toggle S⇔D, mixed fraction, ENG, DMS, FACT
  if (rawAction === 'TOGGLE_SD') {
    if (!s.result) return s;
    return { ...s, forceDecimal: !s.forceDecimal, forceDMS: false, engShift: 0 };
  }
  if (rawAction === 'TOGGLE_MIXED') {
    if (!s.result) return s;
    return { ...s, forceDecimal: false, forceMixed: !s.forceMixed };
  }
  if (rawAction === 'ENG_RIGHT' || rawAction === 'ENG_OR_I') {
    if (rawAction === 'ENG_OR_I' && s.mode === 'CMPLX' && !s.result) {
      return insertExprToken(s, { kind: 'const', name: 'i', display: 'i' });
    }
    if (!s.result) return s;
    const nextShift = s.engShift === -1 ? 1 : s.engShift + 1;
    return { ...s, forceDecimal: true, engShift: nextShift };
  }
  if (rawAction === 'ENG_LEFT') {
    if (!s.result) return s;
    const nextShift = s.engShift <= 1 ? -1 : s.engShift - 1;
    return { ...s, forceDecimal: true, engShift: nextShift };
  }
  if (rawAction === 'DMS_KEY') {
    if (s.result) {
      return { ...s, forceDMS: !s.forceDMS };
    }
    return insertExprToken(s, { kind: 'char', value: '°' });
  }
  if (rawAction === 'FACT') {
    if (!s.result) return s;
    const val = s.result.numeric;
    const rounded = Math.round(val);
    if (!Number.isFinite(val) || Math.abs(val - rounded) > 1e-11) {
      return { ...s, statusToast: 'Integer ≥ 2 required' };
    }
    const factors = primeFactorize(rounded);
    if (!factors) return s;
    if (s.result.kind === 'fact') {
      return { ...s, result: { kind: 'rational', numeric: rounded, num: rounded, den: 1 } };
    }
    return { ...s, result: { kind: 'fact', numeric: rounded, factors } };
  }

  // M+ / M-
  if (rawAction === 'M_PLUS' || rawAction === 'M_MINUS') {
    const sign = rawAction === 'M_PLUS' ? 1 : -1;
    let evaluated = s;
    if (s.expr.length > 0 && !s.result) {
      evaluated = runEvaluation(s, false);
      if (evaluated.error) return evaluated;
    }
    const delta = (evaluated.result ? evaluated.result.numeric : evaluated.ans.numeric) * sign;
    return {
      ...evaluated,
      vars: { ...evaluated.vars, M: evaluated.vars.M + delta },
      statusToast: rawAction === 'M_PLUS' ? 'M+' : 'M−',
    };
  }

  // CALC and SOLVE prompts
  if (rawAction === 'START_CALC' || rawAction === 'START_SOLVE') {
    if (s.expr.length === 0) return s;
    const foundVars = Array.from(collectVariables(s.expr)) as VariableName[];
    if (rawAction === 'START_SOLVE') {
      if (!foundVars.includes('X')) {
        soundEngine.play('error');
        return {
          ...s,
          error: resolveModelError(s.model, new Error('Variable ERROR')),
          result: null,
        };
      }
      return {
        ...s,
        menu: {
          type: 'SOLVE_PROMPT',
          promptVars: foundVars,
          promptIndex: 0,
          promptInput: '',
          promptMode: 'SOLVE',
        },
      };
    }
    if (foundVars.length === 0) {
      return runEvaluation(s, false);
    }
    return {
      ...s,
      menu: {
        type: 'CALC_PROMPT',
        promptVars: foundVars,
        promptIndex: 0,
        promptInput: '',
        promptMode: 'CALC',
      },
    };
  }

  // DEL
  if (rawAction === 'DEL') {
    if (s.result) {
      // Editing after result clears result and keeps expr
      const { expr, cursor } = deleteAtCursor(s.expr, { path: [], offset: s.expr.length });
      return { ...s, expr, cursor, result: null };
    }
    const { expr, cursor } = deleteAtCursor(s.expr, s.cursor);
    return { ...s, expr, cursor };
  }

  // Evaluate (= or SHIFT ≈)
  if (rawAction === 'EVAL' || rawAction === 'EVAL_APPROX') {
    return runEvaluation(s, rawAction === 'EVAL_APPROX');
  }

  // Close menu if user starts typing
  const cleanState: CalculatorState = s.menu ? { ...s, menu: null } : s;

  // Insert constant from CONST menu
  if (rawAction.startsWith('INSERT_CONST:')) {
    const code = rawAction.slice(13);
    const c = getScientificConstants(cleanState.model).find((item) => item.code === code);
    if (!c) return cleanState;
    return insertExprToken(cleanState, { kind: 'const', name: c.symbol, display: c.symbol, value: c.value });
  }

  // Insert unit conversion from CONV menu (wraps or multiplies current value)
  if (rawAction.startsWith('INSERT_CONV:')) {
    const code = rawAction.slice(12);
    const conv = UNIT_CONVERSIONS.find((item) => item.code === code);
    if (!conv) return cleanState;
    const baseVal = cleanState.result
      ? cleanState.result.numeric
      : cleanState.expr.length > 0
      ? (() => {
          try {
            return evaluateExpression(cleanState.expr, {
              angleUnit: cleanState.setup.angleUnit,
              mode: cleanState.mode,
              baseMode: cleanState.baseMode,
              setup: cleanState.setup,
              ans: cleanState.ans,
              preAns: cleanState.preAns,
              vars: cleanState.vars,
            }).numeric;
          } catch {
            return cleanState.ans.numeric;
          }
        })()
      : cleanState.ans.numeric;
    const out = conv.fn ? conv.fn(baseVal) : baseVal * (conv.factor ?? 1);
    const res: ExactResult = { kind: 'decimal', numeric: out };
    return {
      ...cleanState,
      expr: [],
      cursor: { path: [], offset: 0 },
      result: res,
      ans: res,
      preAns: cleanState.ans,
      forceDecimal: true,
      statusToast: `${baseVal} ${conv.label}`,
    };
  }

  // Character insertion
  if (rawAction.startsWith('CHAR:')) {
    const ch = rawAction.slice(5);
    return insertExprToken(cleanState, { kind: 'char', value: ch }, isBinaryOperatorChar(ch));
  }

  // Variable insertion (in BASE-N HEX mode, A–F act as hexadecimal digits)
  if (rawAction.startsWith('VAR:')) {
    const v = rawAction.slice(4) as VariableName;
    if (cleanState.mode === 'BASE-N' && cleanState.baseMode === 'HEX' && /^[A-F]$/.test(v)) {
      return insertExprToken(cleanState, { kind: 'char', value: v });
    }
    return insertExprToken(cleanState, { kind: 'const', name: v, display: v });
  }

  // Built-in constant insertion
  if (rawAction.startsWith('CONST:')) {
    const name = rawAction.slice(6);
    const displayMap: Record<string, string> = {
      pi: 'π',
      e: 'e',
      i: 'i',
      Ans: 'Ans',
      PreAns: 'PreAns',
      'Ran#': 'Ran#',
    };
    return insertExprToken(cleanState, {
      kind: 'const',
      name,
      display: displayMap[name] ?? name,
    });
  }

  // Function insertion (adds open paren visually in display)
  if (rawAction.startsWith('FUNC:')) {
    const fn = rawAction.slice(5);
    const displayMap: Record<string, string> = {
      sin: 'sin(', cos: 'cos(', tan: 'tan(',
      asin: 'sin⁻¹(', acos: 'cos⁻¹(', atan: 'tan⁻¹(',
      sinh: 'sinh(', cosh: 'cosh(', tanh: 'tanh(',
      asinh: 'sinh⁻¹(', acosh: 'cosh⁻¹(', atanh: 'tanh⁻¹(',
      log: 'log(', ln: 'ln(',
      Pol: 'Pol(', Rec: 'Rec(', Rnd: 'Rnd(', RanInt: 'RanInt#(',
      GCD: 'GCD(', LCM: 'LCM(',
      Conjg: 'Conjg(', Arg: 'Arg(', Not: 'Not(', Neg: 'Neg(',
    };
    return insertExprToken(cleanState, {
      kind: 'func',
      name: fn,
      display: displayMap[fn] ?? `${fn}(`,
    });
  }

  // 2D Math Template insertion
  if (rawAction.startsWith('TPL:')) {
    const tpl = rawAction.slice(4);
    let base = cleanState;
    if (base.result) {
      // Pressing a/b or x^n after a result uses Ans as base!
      if (tpl === 'pow') {
        base = {
          ...base,
          expr: [{ kind: 'const', name: 'Ans', display: 'Ans' }],
          cursor: { path: [], offset: 1 },
          result: null,
        };
      } else {
        base = { ...base, expr: [], cursor: { path: [], offset: 0 }, result: null };
      }
    }

    if (tpl === 'frac') {
      // Auto-extract preceding number/atom into numerator just like real Casio!
      const { expr: stripped, cursor: c2, extracted } = extractPrecedingAtom(base.expr, base.cursor);
      const node: ExprNode = { kind: 'frac', slots: [extracted, []] };
      const { expr, cursor } = insertNodesAtCursor(stripped, c2, [node]);
      return { ...base, expr, cursor, result: null };
    }
    if (tpl === 'mixed_frac') {
      return insertTemplateDirect(base, { kind: 'mixed_frac', slots: [[], [], []] });
    }
    if (tpl === 'sqrt') return insertTemplateDirect(base, { kind: 'sqrt', slots: [[]] });
    if (tpl === 'cbrt') return insertTemplateDirect(base, { kind: 'cbrt', slots: [[]] });
    if (tpl === 'nroot') return insertTemplateDirect(base, { kind: 'nroot', slots: [[], []] });
    if (tpl === 'pow') {
      // If empty expression, insert Ans^□
      if (base.expr.length === 0) {
        const withAns: CalculatorState = {
          ...base,
          expr: [{ kind: 'const', name: 'Ans', display: 'Ans' }],
          cursor: { path: [], offset: 1 },
        };
        return insertTemplateDirect(withAns, { kind: 'pow', slots: [[]] });
      }
      return insertTemplateDirect(base, { kind: 'pow', slots: [[]] });
    }
    if (tpl === 'pow10') return insertTemplateDirect(base, { kind: 'pow10', slots: [[]] });
    if (tpl === 'powe') return insertTemplateDirect(base, { kind: 'powe', slots: [[]] });
    if (tpl === 'logbase') return insertTemplateDirect(base, { kind: 'logbase', slots: [[], []] });
    if (tpl === 'abs') return insertTemplateDirect(base, { kind: 'abs', slots: [[]] });
    if (tpl === 'integral') return insertTemplateDirect(base, { kind: 'integral', slots: [[], [], []] });
    if (tpl === 'deriv') return insertTemplateDirect(base, { kind: 'deriv', slots: [[], []] });
    if (tpl === 'sum') return insertTemplateDirect(base, { kind: 'sum', slots: [[], [], []] });
  }

  return cleanState;
}

function insertTemplateDirect(state: CalculatorState, node: ExprNode): CalculatorState {
  const { expr, cursor } = insertNodesAtCursor(state.expr, state.cursor, [node], false);
  return { ...state, expr, cursor, result: null, forceDecimal: false, forceDMS: false, engShift: 0 };
}

function insertExprToken(state: CalculatorState, node: ExprNode, autoAns = false): CalculatorState {
  let workingExpr = state.expr;
  let workingCursor = state.cursor;

  if (state.result) {
    // Pressing an operator after evaluation auto-inserts Ans (Section 5)
    if (autoAns) {
      workingExpr = [{ kind: 'const', name: 'Ans', display: 'Ans' }];
      workingCursor = { path: [], offset: 1 };
    } else {
      workingExpr = [];
      workingCursor = { path: [], offset: 0 };
    }
  } else if (workingExpr.length === 0 && autoAns && !(node.kind === 'char' && (node.value === '−' || node.value === '+'))) {
    workingExpr = [{ kind: 'const', name: 'Ans', display: 'Ans' }];
    workingCursor = { path: [], offset: 1 };
  }

  const { expr, cursor } = insertNodesAtCursor(workingExpr, workingCursor, [node], state.insertOverwrite);
  return {
    ...state,
    expr,
    cursor,
    result: null,
    forceDecimal: false,
    forceMixed: false,
    forceDMS: false,
    engShift: 0,
    historyIndex: -1,
  };
}

function runEvaluation(state: CalculatorState, forceApprox: boolean): CalculatorState {
  if (state.expr.length === 0) {
    // Re-evaluating empty screen returns Ans if available
    return state;
  }

  const nextVars = { ...state.vars };
  try {
    const res = evaluateExpression(state.expr, {
      angleUnit: state.setup.angleUnit,
      mode: state.mode,
      baseMode: state.baseMode,
      setup: state.setup,
      ans: state.ans,
      preAns: state.preAns,
      vars: nextVars,
      onStoreVar: (name, val) => {
        nextVars[name] = val;
      },
    });

    const entry: HistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      expression: cloneNodes(state.expr),
      result: res,
      mode: state.mode,
      angleUnit: state.setup.angleUnit,
      timestamp: Date.now(),
    };
    const nextHistory = [...state.history.slice(-29), entry];

    return {
      ...state,
      vars: nextVars,
      result: res,
      preAns: state.ans,
      ans: res,
      forceDecimal: forceApprox,
      forceMixed: false,
      forceDMS: false,
      engShift: 0,
      error: null,
      history: nextHistory,
      historyIndex: -1,
    };
  } catch (err) {
    soundEngine.play('error');
    const errorPos = locateErrorPos(state.expr);
    const resolved = resolveModelError(state.model, err, errorPos);
    return {
      ...state,
      error: { ...resolved, errorPos },
      result: null,
    };
  }
}

function locateErrorPos(expr: ExprNode[]): CursorPos {
  // Locate common error positions (empty template slot, division by 0, trailing operator, unmatched '(')
  for (let i = 0; i < expr.length; i++) {
    const node = expr[i];
    if ('slots' in node) {
      for (let sIdx = 0; sIdx < node.slots.length; sIdx++) {
        if (node.slots[sIdx].length === 0) {
          return { path: [{ nodeIndex: i, slotIndex: sIdx }], offset: 0 };
        }
      }
      if (
        node.kind === 'frac' &&
        node.slots[1].length === 1 &&
        node.slots[1][0].kind === 'char' &&
        node.slots[1][0].value === '0'
      ) {
        return { path: [{ nodeIndex: i, slotIndex: 1 }], offset: 1 };
      }
    }
    const next = expr[i + 1];
    if (
      node.kind === 'char' &&
      node.value === '÷' &&
      next &&
      next.kind === 'char' &&
      next.value === '0'
    ) {
      return { path: [], offset: i + 2 };
    }
  }
  return { path: [], offset: expr.length };
}

function runSolve(state: CalculatorState): CalculatorState {
  try {
    // Split on top-level '=' if present, else solve expr = 0
    const eqIdx = state.expr.findIndex((n) => n.kind === 'char' && n.value === '=');
    const lhs = eqIdx >= 0 ? state.expr.slice(0, eqIdx) : state.expr;
    const rhs = eqIdx >= 0 ? state.expr.slice(eqIdx + 1) : null;

    const evalAtX = (x: number) => {
      const ctx = {
        angleUnit: state.setup.angleUnit,
        mode: state.mode,
        baseMode: state.baseMode,
        setup: state.setup,
        ans: state.ans,
        preAns: state.preAns,
        vars: { ...state.vars, X: x },
      };
      const l = evaluateToVal(lhs, ctx).re;
      const r = rhs && rhs.length > 0 ? evaluateToVal(rhs, ctx).re : 0;
      return l - r;
    };

    const { root, residual } = newtonSolve(evalAtX, state.vars.X || 0);
    const res: ExactResult = {
      kind: 'decimal',
      numeric: root,
      secondary: { label: 'L−R', value: Math.abs(residual) < 1e-11 ? 0 : residual },
    };

    return {
      ...state,
      vars: { ...state.vars, X: root },
      result: res,
      preAns: state.ans,
      ans: res,
      forceDecimal: true,
      error: null,
      statusToast: 'X solved',
    };
  } catch {
    soundEngine.play('error');
    return {
      ...state,
      error: resolveModelError(state.model, new Error("Can't Solve")),
      result: null,
    };
  }
}

export type ModelId = '82es' | '991es' | '991cw';

export type AngleUnit = 'DEG' | 'RAD' | 'GRA';

export type NumberFormatMode = 'NORM1' | 'NORM2' | 'FIX' | 'SCI';

export type FractionFormat = 'd/c' | 'ab/c';

export type DecimalMark = 'DOT' | 'COMMA';

export type IOFormat = 'MthIO' | 'LineIO';

export type CalcMode =
  | 'COMP'
  | 'CMPLX'
  | 'STAT'
  | 'BASE-N'
  | 'EQN'
  | 'MATRIX'
  | 'TABLE'
  | 'VECTOR'
  | 'DIST'
  | 'SPREADSHEET'
  | 'INEQ'
  | 'VERIFY'
  | 'RATIO'
  | 'MATHBOX'
  | 'PERIODIC';

export type BaseMode = 'DEC' | 'HEX' | 'BIN' | 'OCT';

export type StatType =
  | '1-VAR'
  | 'A+BX'
  | '_+CX2'
  | 'LN_X'
  | 'E_X'
  | 'A_BX'
  | 'A_XB'
  | '1_X';

export interface SetupConfig {
  ioFormat: IOFormat;
  mathOutput: 'MathO' | 'LineO' | 'DecimalO';
  angleUnit: AngleUnit;
  numberFormat: NumberFormatMode;
  fixDigits: number; // 0-9
  sciDigits: number; // 0-9
  fractionFormat: FractionFormat;
  decimalMark: DecimalMark;
  statFreq: boolean;
  complexOutput: 'a+bi' | 'r<theta';
  engSymbols: boolean;
  cwContrast?: number; // 1-5
  cwAutoPowerOff?: 10 | 60;
  cwQrVersion?: 3 | 11;
}

export type VariableName = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'X' | 'Y' | 'M';

export interface ComplexVal {
  re: number;
  im: number;
}

export interface ExactResult {
  kind: 'rational' | 'surd' | 'pi' | 'decimal' | 'complex' | 'dms' | 'matrix' | 'vector' | 'basen' | 'fact' | 'boolean' | 'text';
  numeric: number;
  // For exact fraction p/q
  num?: number;
  den?: number;
  // For surd: (a*sqrt(r1) + b*sqrt(r2)) / den
  surdTerms?: { coeff: number; rad: number }[];
  surdDen?: number;
  // For pi multiple: (num/den)*pi
  piNum?: number;
  piDen?: number;
  // For complex
  complex?: ComplexVal;
  // For matrix/vector
  matrix?: number[][];
  vector?: number[];
  // For base-n
  baseVal?: number;
  baseMode?: BaseMode;
  // For prime factorization
  factors?: { prime: number; exp: number }[];
  // For verify mode or text
  text?: string;
  // Additional info (e.g. Pol/Rec secondary value)
  secondary?: { label: string; value: number };
}

export type ExprNode =
  | { kind: 'char'; value: string } // digits 0-9, '.', operators +, -, *, /, (, ), ,, :, =, <, >, !, %, °, ∠, etc.
  | { kind: 'const'; name: 'pi' | 'e' | 'i' | 'Ans' | 'PreAns' | VariableName | string; display: string; value?: number }
  | { kind: 'func'; name: string; display: string } // sin(, cos(, log(, etc.
  | { kind: 'frac'; slots: [ExprNode[], ExprNode[]] } // num / den
  | { kind: 'mixed_frac'; slots: [ExprNode[], ExprNode[], ExprNode[]] } // whole, num, den
  | { kind: 'sqrt'; slots: [ExprNode[]] }
  | { kind: 'cbrt'; slots: [ExprNode[]] }
  | { kind: 'nroot'; slots: [ExprNode[], ExprNode[]] } // index, radicand
  | { kind: 'pow'; slots: [ExprNode[]] } // superscript exponent attached to previous atom
  | { kind: 'pow10'; slots: [ExprNode[]] } // 10^□
  | { kind: 'powe'; slots: [ExprNode[]] } // e^□
  | { kind: 'logbase'; slots: [ExprNode[], ExprNode[]] } // log_base(arg)
  | { kind: 'abs'; slots: [ExprNode[]] } // |□|
  | { kind: 'integral'; slots: [ExprNode[], ExprNode[], ExprNode[]] } // expr, lower, upper
  | { kind: 'deriv'; slots: [ExprNode[], ExprNode[]] } // expr, x_val
  | { kind: 'sum'; slots: [ExprNode[], ExprNode[], ExprNode[]] }; // expr, start, end

export interface SlotStep {
  nodeIndex: number;
  slotIndex: number;
}

export interface CursorPos {
  path: SlotStep[];
  offset: number;
}

export interface HistoryEntry {
  id: string;
  expression: ExprNode[];
  result: ExactResult;
  mode: CalcMode;
  angleUnit: AngleUnit;
  timestamp: number;
}

export interface CalcError {
  type:
    | 'Math ERROR'
    | 'Syntax ERROR'
    | 'Stack ERROR'
    | 'Argument ERROR'
    | 'Dimension ERROR'
    | 'Variable ERROR'
    | 'Range ERROR'
    | 'Circular ERROR'
    | "Can't Solve"
    | 'Time Out';
  message?: string;
  errorPos?: CursorPos;
}

export interface StatRow {
  x: number;
  y?: number;
  freq: number;
}

export interface MatrixData {
  rows: number;
  cols: number;
  values: number[][];
}

export interface VectorData {
  dim: 2 | 3;
  values: number[];
}

export type CWSettingsPath =
  | 'ROOT'
  | 'CALC_SETTINGS'
  | 'CALC_IO'
  | 'CALC_ANGLE'
  | 'CALC_NUMFMT'
  | 'CALC_NUMFMT_FIX'
  | 'CALC_NUMFMT_SCI'
  | 'CALC_NUMFMT_NORM'
  | 'CALC_ENG'
  | 'CALC_FRAC'
  | 'CALC_CMPLX'
  | 'CALC_STAT'
  | 'CALC_DEC'
  | 'SYS_SETTINGS'
  | 'SYS_CONTRAST'
  | 'SYS_APO'
  | 'SYS_QR'
  | 'RESET'
  | 'RESET_CONFIRM'
  | 'GET_STARTED';

export interface CWUiState {
  homeIndex: number;
  settingsPath: CWSettingsPath;
  settingsIndex: number;
  resetTarget?: 'SETTINGS' | 'MEMORY' | 'ALL';
  catalogCategoryIndex: number;
  catalogItemIndex: number;
  catalogInSubmenu: boolean;
  toolsIndex: number;
  formatIndex: number;
  variableIndex: number;
  variableActionMode: boolean;
  variableActionIndex: number; // 0 = Store, 1 = Recall
  cwAppAction?: { app: CalcMode; command: string; nonce: number };
}

export interface MenuOverlay {
  type:
    | 'MODE'
    | 'SETUP'
    | 'CLR'
    | 'DRG'
    | 'HYP'
    | 'CONST'
    | 'CONV'
    | 'STO'
    | 'RCL'
    | 'CMPLX_MENU'
    | 'BASE_MENU'
    | 'OPTN'
    | 'CALC_PROMPT'
    | 'SOLVE_PROMPT'
    | 'CW_HOME'
    | 'CW_CATALOG'
    | 'CW_TOOLS'
    | 'CW_FORMAT'
    | 'CW_VARIABLE'
    | 'CW_SETTINGS'
    | 'CW_QR';
  page?: number;
  selectedIndex?: number;
  promptVars?: VariableName[];
  promptIndex?: number;
  promptInput?: string;
  promptMode?: 'CALC' | 'SOLVE';
  clrChoice?: 'SETUP' | 'MEMORY' | 'ALL';
  setupSubMenu?: 'MTHIO' | 'FIX' | 'SCI' | 'NORM' | 'STAT_FREQ' | 'DISP' | 'CMPLX_FMT' | 'ENG_SYM';
  codeBuffer?: string;
}

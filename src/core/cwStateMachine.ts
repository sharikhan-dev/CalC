/**
 * Dedicated FX-991CW (ClassWiz) State Machine & Menu Engine
 * =========================================================
 * Separate from ES numbered-menu interaction:
 * - Cursor-driven HOME app launcher (exact 13 official manual apps, 4-col grid)
 * - Hierarchical SETTINGS tree (Calc Settings, System Settings, Reset, Get Started)
 * - Context-sensitive CATALOG and TOOLS per active app
 * - VARIABLE list with Store / Recall selector
 * - FORMAT output popup (Standard, Decimal, Improper, Mixed, ENG →/←, DMS, Prime Factor)
 * - Full BACK (↩) screen unwinding
 */
import type { CalcMode, CWSettingsPath, CWUiState, VariableName } from './types';
import {
  DEFAULT_SETUP,
  DEFAULT_VARS,
  ZERO_RESULT,
  type CalculatorState,
} from './stateMachine';
import { MODEL_REGISTRY } from '../models/registry';
import { getScientificConstants, UNIT_CONVERSIONS } from '../engine/constants';
import { primeFactorize } from '../engine/exact';

export const CW_HOME_COLS = 4;
export const CW_VARIABLES: VariableName[] = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];

export function createInitialCWUi(): CWUiState {
  return {
    homeIndex: 0,
    settingsPath: 'ROOT',
    settingsIndex: 0,
    catalogCategoryIndex: 0,
    catalogItemIndex: 0,
    catalogInSubmenu: false,
    toolsIndex: 0,
    formatIndex: 0,
    variableIndex: 0,
    variableActionMode: false,
    variableActionIndex: 0,
  };
}

export function getCWUi(state: CalculatorState): CWUiState {
  return state.cwUi ?? createInitialCWUi();
}

export interface CWCatalogItem {
  label: string;
  action: string;
  hint?: string;
}

export interface CWCatalogCategory {
  id: string;
  label: string;
  items: CWCatalogItem[];
}

export function getCWCatalogCategories(mode: CalcMode): CWCatalogCategory[] {
  const cwConsts = getScientificConstants('991cw');

  const funcAnalysis: CWCatalogCategory = {
    id: 'FUNC_ANALYSIS',
    label: 'Func Analysis',
    items: [
      { label: 'Integration (∫dx)', action: 'TPL:integral' },
      { label: 'Derivative (d/dx)', action: 'TPL:deriv' },
      { label: 'Summation (Σ)', action: 'TPL:sum' },
      { label: 'Logarithm (log□)', action: 'TPL:logbase' },
    ],
  };

  const probability: CWCatalogCategory = {
    id: 'PROBABILITY',
    label: 'Probability',
    items: [
      { label: 'Factorial (!)', action: 'CHAR:!' },
      { label: 'Permutation (P)', action: 'CHAR:P' },
      { label: 'Combination (C)', action: 'CHAR:C' },
      { label: 'Percent (%)', action: 'CHAR:%' },
      { label: 'Random Number (Ran#)', action: 'CONST:Ran#' },
      { label: 'Random Integer (RanInt#)', action: 'FUNC:RanInt' },
    ],
  };

  const numericCalc: CWCatalogCategory = {
    id: 'NUMERIC_CALC',
    label: 'Numeric Calc',
    items: [
      { label: 'Absolute Value (Abs)', action: 'TPL:abs' },
      { label: 'Round (Rnd)', action: 'FUNC:Rnd' },
      { label: 'Remainder (÷R)', action: 'CHAR:÷R' },
      { label: 'GCD(', action: 'FUNC:GCD' },
      { label: 'LCM(', action: 'FUNC:LCM' },
    ],
  };

  const hyperbolic: CWCatalogCategory = {
    id: 'HYPERBOLIC',
    label: 'Hyperbolic/Trig',
    items: [
      { label: 'sinh(', action: 'FUNC:sinh' },
      { label: 'cosh(', action: 'FUNC:cosh' },
      { label: 'tanh(', action: 'FUNC:tanh' },
      { label: 'sinh⁻¹(', action: 'FUNC:asinh' },
      { label: 'cosh⁻¹(', action: 'FUNC:acosh' },
      { label: 'tanh⁻¹(', action: 'FUNC:atanh' },
    ],
  };

  const angleCoord: CWCatalogCategory = {
    id: 'ANGLE_COORD',
    label: 'Angle/Coord/Sexag.',
    items: [
      { label: 'Degree (°)', action: 'CHAR:°' },
      { label: 'Radian (ʳ)', action: 'CHAR:ʳ' },
      { label: 'Gradian (ᵍ)', action: 'CHAR:ᵍ' },
      { label: 'Pol(x,y)', action: 'FUNC:Pol' },
      { label: 'Rec(r,θ)', action: 'FUNC:Rec' },
    ],
  };

  const sciConst: CWCatalogCategory = {
    id: 'SCI_CONST',
    label: 'Sci Constants (47)',
    items: cwConsts.map((c) => ({
      label: `${c.symbol} (${c.name})`,
      action: `INSERT_CONST:${c.code}`,
      hint: c.unit,
    })),
  };

  const unitConv: CWCatalogCategory = {
    id: 'UNIT_CONV',
    label: 'Unit Conversions (40)',
    items: UNIT_CONVERSIONS.map((c) => ({
      label: `${c.code}: ${c.label}`,
      action: `INSERT_CONV:${c.code}`,
    })),
  };

  const verifyCat: CWCatalogCategory = {
    id: 'VERIFY_OPS',
    label: 'Verify Relations',
    items: [
      { label: 'Equal (=)', action: 'CHAR:=' },
      { label: 'Not Equal (≠)', action: 'CHAR:≠' },
      { label: 'Greater (>)', action: 'CHAR:>' },
      { label: 'Less (<)', action: 'CHAR:<' },
      { label: 'Greater/Eq (≥)', action: 'CHAR:≥' },
      { label: 'Less/Eq (≤)', action: 'CHAR:≤' },
    ],
  };

  if (mode === 'BASE-N') {
    return [
      {
        id: 'BASE_LOGIC',
        label: 'Logic Operations',
        items: [
          { label: 'and', action: 'CHAR:and' },
          { label: 'or', action: 'CHAR:or' },
          { label: 'xor', action: 'CHAR:xor' },
          { label: 'xnor', action: 'CHAR:xnor' },
          { label: 'Not(', action: 'FUNC:Not' },
          { label: 'Neg(', action: 'FUNC:Neg' },
        ],
      },
      {
        id: 'BASE_SWITCH',
        label: 'Number Base',
        items: [
          { label: 'Decimal (DEC)', action: 'BASE:DEC' },
          { label: 'Hexadecimal (HEX)', action: 'BASE:HEX' },
          { label: 'Binary (BIN)', action: 'BASE:BIN' },
          { label: 'Octal (OCT)', action: 'BASE:OCT' },
        ],
      },
    ];
  }

  if (mode === 'CMPLX') {
    return [
      {
        id: 'COMPLEX_CAT',
        label: 'Complex',
        items: [
          { label: 'Imaginary Unit (i)', action: 'CONST:i' },
          { label: 'Polar Angle (∠)', action: 'CHAR:∠' },
          { label: 'Argument (Arg)', action: 'FUNC:Arg' },
          { label: 'Conjugate (Conjg)', action: 'FUNC:Conjg' },
          { label: 'Absolute (Abs)', action: 'TPL:abs' },
          { label: '▸r∠θ (Polar)', action: 'CMPLX_FMT:r<theta' },
          { label: '▸a+bi (Rect)', action: 'CMPLX_FMT:a+bi' },
        ],
      },
      hyperbolic,
      angleCoord,
    ];
  }

  if (mode === 'SPREADSHEET') {
    return [
      {
        id: 'SHEET_FUNC',
        label: 'Spreadsheet Func',
        items: [
          { label: '=SUM(A1:A5)', action: 'CW_APP:SPREADSHEET:INSERT_SUM' },
          { label: '=MEAN(A1:A5)', action: 'CW_APP:SPREADSHEET:INSERT_MEAN' },
          { label: '=MIN(A1:A5)', action: 'CW_APP:SPREADSHEET:INSERT_MIN' },
          { label: '=MAX(A1:A5)', action: 'CW_APP:SPREADSHEET:INSERT_MAX' },
        ],
      },
      numericCalc,
    ];
  }

  if (mode === 'MATRIX') {
    return [
      {
        id: 'MATRIX_CAT',
        label: 'Matrix Calc',
        items: [
          { label: 'MatA + MatB', action: 'CW_APP:MATRIX:ADD' },
          { label: 'MatA − MatB', action: 'CW_APP:MATRIX:SUB' },
          { label: 'MatA × MatB', action: 'CW_APP:MATRIX:MUL' },
          { label: 'Determinant (det)', action: 'CW_APP:MATRIX:DET' },
          { label: 'Inverse (Mat⁻¹)', action: 'CW_APP:MATRIX:INV' },
          { label: 'Transpose (Trn)', action: 'CW_APP:MATRIX:TRN' },
        ],
      },
    ];
  }

  if (mode === 'VECTOR') {
    return [
      {
        id: 'VECTOR_CAT',
        label: 'Vector Calc',
        items: [
          { label: 'Dot Product (·)', action: 'CW_APP:VECTOR:DOT' },
          { label: 'Cross Product (×)', action: 'CW_APP:VECTOR:CROSS' },
          { label: 'Angle(VctA, VctB)', action: 'CW_APP:VECTOR:ANGLE' },
          { label: 'Magnitude |VctA|', action: 'CW_APP:VECTOR:ABS' },
        ],
      },
    ];
  }

  if (mode === 'STAT') {
    return [
      {
        id: 'STAT_CAT',
        label: 'Statistics Calc',
        items: [
          { label: '1-Variable', action: 'CW_APP:STAT:TYPE_1VAR' },
          { label: 'Linear (y=a+bx)', action: 'CW_APP:STAT:TYPE_LIN' },
          { label: 'Quadratic (y=a+bx+cx²)', action: 'CW_APP:STAT:TYPE_QUAD' },
          { label: 'Logarithmic (y=a+b ln x)', action: 'CW_APP:STAT:TYPE_LN' },
        ],
      },
      probability,
    ];
  }

  return [
    funcAnalysis,
    probability,
    numericCalc,
    hyperbolic,
    angleCoord,
    verifyCat,
    sciConst,
    unitConv,
  ];
}

export interface CWToolsItem {
  id: string;
  label: string;
  action: string;
}

export function getCWToolsItems(mode: CalcMode): CWToolsItem[] {
  switch (mode) {
    case 'COMP':
    case 'VERIFY':
      return [
        { id: 'CALC', label: 'CALC (Evaluate with X)', action: 'START_CALC' },
        { id: 'SOLVE', label: 'SOLVE (Numeric Root)', action: 'START_SOLVE' },
        {
          id: 'VERIFY',
          label: mode === 'VERIFY' ? 'Verify Mode: ON (Exit)' : 'Verify Mode (TRUE/FALSE)',
          action: 'CW_TOGGLE_VERIFY',
        },
        { id: 'QR', label: 'Generate QR Code', action: 'CW_QR' },
      ];
    case 'CMPLX':
      return [
        { id: 'TO_POLAR', label: 'Format: ▸r∠θ (Polar)', action: 'CMPLX_FMT:r<theta' },
        { id: 'TO_RECT', label: 'Format: ▸a+bi (Rect)', action: 'CMPLX_FMT:a+bi' },
        { id: 'QR', label: 'Generate QR Code', action: 'CW_QR' },
      ];
    case 'BASE-N':
      return [
        { id: 'DEC', label: 'Base: DEC (Decimal)', action: 'BASE:DEC' },
        { id: 'HEX', label: 'Base: HEX (Hexadecimal)', action: 'BASE:HEX' },
        { id: 'BIN', label: 'Base: BIN (Binary)', action: 'BASE:BIN' },
        { id: 'OCT', label: 'Base: OCT (Octal)', action: 'BASE:OCT' },
      ];
    case 'SPREADSHEET':
      return [
        { id: 'FILL_FORMULA', label: 'Fill Formula', action: 'CW_APP:SPREADSHEET:FILL_FORMULA' },
        { id: 'FILL_VALUE', label: 'Fill Value', action: 'CW_APP:SPREADSHEET:FILL_VALUE' },
        { id: 'COL_STATS', label: 'Column 1-VAR Stats', action: 'CW_APP:SPREADSHEET:COL_STATS' },
        { id: 'CLEAR', label: 'Clear All Cells', action: 'CW_APP:SPREADSHEET:CLEAR' },
      ];
    case 'MATHBOX':
      return [
        { id: 'DICE', label: 'Dice Roll', action: 'CW_APP:MATHBOX:DICE' },
        { id: 'COIN', label: 'Coin Toss', action: 'CW_APP:MATHBOX:COIN' },
        { id: 'RESET', label: 'Reset Trials', action: 'CW_APP:MATHBOX:RESET' },
      ];
    case 'STAT':
      return [
        { id: 'CLEAR_DATA', label: 'Clear Data Rows', action: 'CW_APP:STAT:CLEAR' },
        { id: 'TOGGLE_FREQ', label: 'Toggle Frequency Column', action: 'CW_TOGGLE_FREQ' },
        { id: 'QR', label: 'Generate QR Code', action: 'CW_QR' },
      ];
    case 'TABLE':
      return [
        { id: 'EDIT_RANGE', label: 'Table Range (Start/End/Step)', action: 'CW_APP:TABLE:RANGE' },
        { id: 'QR', label: 'Generate QR Code', action: 'CW_QR' },
      ];
    default:
      return [
        { id: 'QR', label: 'Generate QR Code', action: 'CW_QR' },
        { id: 'SETTINGS', label: 'Open Settings', action: 'CW_SETTINGS' },
      ];
  }
}

export interface CWFormatItem {
  id: string;
  label: string;
  action: string;
}

export function getCWFormatItems(_state: CalculatorState): CWFormatItem[] {
  return [
    { id: 'STANDARD', label: 'Standard (Exact)', action: 'CW_FMT:STANDARD' },
    { id: 'DECIMAL', label: 'Decimal', action: 'CW_FMT:DECIMAL' },
    { id: 'IMPROPER', label: 'Improper Fraction (d/c)', action: 'CW_FMT:IMPROPER' },
    { id: 'MIXED', label: 'Mixed Fraction (ab/c)', action: 'CW_FMT:MIXED' },
    { id: 'ENG', label: 'ENG Shift Right (→)', action: 'CW_FMT:ENG' },
    { id: 'ENG_LEFT', label: 'ENG Shift Left (←)', action: 'CW_FMT:ENG_LEFT' },
    { id: 'DMS', label: 'Sexagesimal (° ′ ″)', action: 'CW_FMT:DMS' },
    { id: 'FACT', label: 'Prime Factor (FACT)', action: 'CW_FMT:FACT' },
  ];
}

export interface CWSettingsItem {
  id: string;
  label: string;
  value?: string;
  nextPath?: CWSettingsPath;
  action?: string;
  active?: boolean;
}

export interface CWSettingsScreen {
  title: string;
  parentPath: CWSettingsPath | null;
  items: CWSettingsItem[];
  infoLines?: string[];
}

export function getCWSettingsScreen(state: CalculatorState, path: CWSettingsPath): CWSettingsScreen {
  const s = state.setup;
  const ui = getCWUi(state);

  switch (path) {
    case 'ROOT':
      return {
        title: 'SETTINGS',
        parentPath: null,
        items: [
          { id: 'CALC', label: 'Calc Settings', nextPath: 'CALC_SETTINGS' },
          { id: 'SYS', label: 'System Settings', nextPath: 'SYS_SETTINGS' },
          { id: 'RESET', label: 'Reset', nextPath: 'RESET' },
          { id: 'STARTED', label: 'Get Started', nextPath: 'GET_STARTED' },
        ],
      };

    case 'CALC_SETTINGS': {
      const ioLabel =
        s.ioFormat === 'MthIO'
          ? s.mathOutput === 'DecimalO'
            ? 'MathI/DecO'
            : 'MathI/MathO'
          : s.mathOutput === 'DecimalO'
          ? 'LineI/DecO'
          : 'LineI/LineO';
      return {
        title: 'Calc Settings',
        parentPath: 'ROOT',
        items: [
          { id: 'IO', label: 'Input/Output', value: ioLabel, nextPath: 'CALC_IO' },
          { id: 'ANGLE', label: 'Angle Unit', value: s.angleUnit, nextPath: 'CALC_ANGLE' },
          { id: 'NUMFMT', label: 'Number Format', value: s.numberFormat, nextPath: 'CALC_NUMFMT' },
          { id: 'ENG', label: 'Engineer Symbol', value: s.engSymbols ? 'On' : 'Off', nextPath: 'CALC_ENG' },
          { id: 'FRAC', label: 'Fraction Result', value: s.fractionFormat, nextPath: 'CALC_FRAC' },
          { id: 'CMPLX', label: 'Complex Result', value: s.complexOutput, nextPath: 'CALC_CMPLX' },
          { id: 'STAT', label: 'Statistics Freq', value: s.statFreq ? 'On' : 'Off', nextPath: 'CALC_STAT' },
          { id: 'DEC', label: 'Decimal Mark', value: s.decimalMark === 'COMMA' ? 'Comma' : 'Dot', nextPath: 'CALC_DEC' },
        ],
      };
    }

    case 'CALC_IO':
      return {
        title: 'Input/Output',
        parentPath: 'CALC_SETTINGS',
        items: [
          {
            id: 'MATH_MATH',
            label: 'MathI/MathO',
            action: 'CW_SET_IO:MthIO:MathO',
            active: s.ioFormat === 'MthIO' && s.mathOutput === 'MathO',
          },
          {
            id: 'MATH_DEC',
            label: 'MathI/DecimalO',
            action: 'CW_SET_IO:MthIO:DecimalO',
            active: s.ioFormat === 'MthIO' && s.mathOutput === 'DecimalO',
          },
          {
            id: 'LINE_LINE',
            label: 'LineI/LineO',
            action: 'CW_SET_IO:LineIO:LineO',
            active: s.ioFormat === 'LineIO' && s.mathOutput === 'LineO',
          },
          {
            id: 'LINE_DEC',
            label: 'LineI/DecimalO',
            action: 'CW_SET_IO:LineIO:DecimalO',
            active: s.ioFormat === 'LineIO' && s.mathOutput === 'DecimalO',
          },
        ],
      };

    case 'CALC_ANGLE':
      return {
        title: 'Angle Unit',
        parentPath: 'CALC_SETTINGS',
        items: [
          { id: 'DEG', label: 'Degree', action: 'CW_SET_ANGLE:DEG', active: s.angleUnit === 'DEG' },
          { id: 'RAD', label: 'Radian', action: 'CW_SET_ANGLE:RAD', active: s.angleUnit === 'RAD' },
          { id: 'GRA', label: 'Gradian', action: 'CW_SET_ANGLE:GRA', active: s.angleUnit === 'GRA' },
        ],
      };

    case 'CALC_NUMFMT':
      return {
        title: 'Number Format',
        parentPath: 'CALC_SETTINGS',
        items: [
          { id: 'FIX', label: 'Fix (0–9)', value: s.numberFormat === 'FIX' ? String(s.fixDigits) : undefined, nextPath: 'CALC_NUMFMT_FIX' },
          { id: 'SCI', label: 'Sci (0–9)', value: s.numberFormat === 'SCI' ? String(s.sciDigits) : undefined, nextPath: 'CALC_NUMFMT_SCI' },
          { id: 'NORM', label: 'Norm (1/2)', value: s.numberFormat.startsWith('NORM') ? s.numberFormat : undefined, nextPath: 'CALC_NUMFMT_NORM' },
        ],
      };

    case 'CALC_NUMFMT_FIX':
      return {
        title: 'Fix (0–9)',
        parentPath: 'CALC_NUMFMT',
        items: Array.from({ length: 10 }, (_, i) => ({
          id: `FIX_${i}`,
          label: `Fix ${i}`,
          action: `CW_SET_FIX:${i}`,
          active: s.numberFormat === 'FIX' && s.fixDigits === i,
        })),
      };

    case 'CALC_NUMFMT_SCI':
      return {
        title: 'Sci (0–9)',
        parentPath: 'CALC_NUMFMT',
        items: Array.from({ length: 10 }, (_, i) => ({
          id: `SCI_${i}`,
          label: `Sci ${i}`,
          action: `CW_SET_SCI:${i}`,
          active: s.numberFormat === 'SCI' && s.sciDigits === i,
        })),
      };

    case 'CALC_NUMFMT_NORM':
      return {
        title: 'Norm',
        parentPath: 'CALC_NUMFMT',
        items: [
          { id: 'NORM1', label: 'Norm 1', action: 'CW_SET_NORM:NORM1', active: s.numberFormat === 'NORM1' },
          { id: 'NORM2', label: 'Norm 2', action: 'CW_SET_NORM:NORM2', active: s.numberFormat === 'NORM2' },
        ],
      };

    case 'CALC_ENG':
      return {
        title: 'Engineer Symbol',
        parentPath: 'CALC_SETTINGS',
        items: [
          { id: 'ON', label: 'On', action: 'CW_SET_ENG:ON', active: s.engSymbols },
          { id: 'OFF', label: 'Off', action: 'CW_SET_ENG:OFF', active: !s.engSymbols },
        ],
      };

    case 'CALC_FRAC':
      return {
        title: 'Fraction Result',
        parentPath: 'CALC_SETTINGS',
        items: [
          { id: 'MIXED', label: 'ab/c (Mixed)', action: 'CW_SET_FRAC:ab/c', active: s.fractionFormat === 'ab/c' },
          { id: 'IMPROPER', label: 'd/c (Improper)', action: 'CW_SET_FRAC:d/c', active: s.fractionFormat === 'd/c' },
        ],
      };

    case 'CALC_CMPLX':
      return {
        title: 'Complex Result',
        parentPath: 'CALC_SETTINGS',
        items: [
          { id: 'RECT', label: 'a+bi', action: 'CW_SET_CMPLX:a+bi', active: s.complexOutput === 'a+bi' },
          { id: 'POLAR', label: 'r∠θ', action: 'CW_SET_CMPLX:r<theta', active: s.complexOutput === 'r<theta' },
        ],
      };

    case 'CALC_STAT':
      return {
        title: 'Statistics Frequency',
        parentPath: 'CALC_SETTINGS',
        items: [
          { id: 'ON', label: 'On', action: 'CW_SET_FREQ:ON', active: s.statFreq },
          { id: 'OFF', label: 'Off', action: 'CW_SET_FREQ:OFF', active: !s.statFreq },
        ],
      };

    case 'CALC_DEC':
      return {
        title: 'Decimal Mark',
        parentPath: 'CALC_SETTINGS',
        items: [
          { id: 'DOT', label: 'Dot (.)', action: 'CW_SET_DEC:DOT', active: s.decimalMark === 'DOT' },
          { id: 'COMMA', label: 'Comma (,)', action: 'CW_SET_DEC:COMMA', active: s.decimalMark === 'COMMA' },
        ],
      };

    case 'SYS_SETTINGS':
      return {
        title: 'System Settings',
        parentPath: 'ROOT',
        items: [
          { id: 'CONTRAST', label: 'Contrast', value: `Lv ${s.cwContrast ?? 3}`, nextPath: 'SYS_CONTRAST' },
          { id: 'APO', label: 'Auto Power Off', value: `${s.cwAutoPowerOff ?? 10} Min`, nextPath: 'SYS_APO' },
          { id: 'QR', label: 'QR Code Version', value: `Ver ${s.cwQrVersion ?? 11}`, nextPath: 'SYS_QR' },
        ],
      };

    case 'SYS_CONTRAST':
      return {
        title: 'Contrast (1–5)',
        parentPath: 'SYS_SETTINGS',
        items: [1, 2, 3, 4, 5].map((lv) => ({
          id: `LV_${lv}`,
          label: `Level ${lv}${lv === 3 ? ' (Default)' : ''}`,
          action: `CW_SET_CONTRAST:${lv}`,
          active: (s.cwContrast ?? 3) === lv,
        })),
      };

    case 'SYS_APO':
      return {
        title: 'Auto Power Off',
        parentPath: 'SYS_SETTINGS',
        items: [
          { id: 'APO_10', label: '10 Min', action: 'CW_SET_APO:10', active: (s.cwAutoPowerOff ?? 10) === 10 },
          { id: 'APO_60', label: '60 Min', action: 'CW_SET_APO:60', active: (s.cwAutoPowerOff ?? 10) === 60 },
        ],
      };

    case 'SYS_QR':
      return {
        title: 'QR Code Version',
        parentPath: 'SYS_SETTINGS',
        items: [
          { id: 'QR_3', label: 'Version 3', action: 'CW_SET_QR:3', active: (s.cwQrVersion ?? 11) === 3 },
          { id: 'QR_11', label: 'Version 11', action: 'CW_SET_QR:11', active: (s.cwQrVersion ?? 11) === 11 },
        ],
      };

    case 'RESET':
      return {
        title: 'Reset',
        parentPath: 'ROOT',
        items: [
          { id: 'R_SET', label: 'Settings & Data', action: 'CW_STAGE_RESET:SETTINGS' },
          { id: 'R_MEM', label: 'Variable Memory', action: 'CW_STAGE_RESET:MEMORY' },
          { id: 'R_ALL', label: 'Initialize All', action: 'CW_STAGE_RESET:ALL' },
        ],
      };

    case 'RESET_CONFIRM':
      return {
        title: `Reset ${ui.resetTarget ?? 'ALL'}?`,
        parentPath: 'RESET',
        items: [
          { id: 'YES', label: 'Yes (Initialize)', action: `CW_EXEC_RESET:${ui.resetTarget ?? 'ALL'}` },
          { id: 'NO', label: 'Cancel', action: 'CW_BACK' },
        ],
      };

    case 'GET_STARTED':
      return {
        title: 'Get Started',
        parentPath: 'ROOT',
        items: [{ id: 'OK', label: 'Close', action: 'CW_BACK' }],
        infoLines: [
          'SCI-CALC 991CW (ClassWiz)',
          'HOME: Choose from 13 apps',
          'CATALOG: Context functions',
          'TOOLS: App actions & Verify',
          'VAR: Store / Recall A–F,X,Y,M',
        ],
      };
  }
}

function patchCWUi(state: CalculatorState, patch: Partial<CWUiState>): CalculatorState {
  return {
    ...state,
    cwUi: { ...getCWUi(state), ...patch },
  };
}

/**
 * Intercepts FX-991CW specific actions and menu navigation.
 * Returns updated CalculatorState if handled, or null to let shared reducer run.
 */
export function reduceCWAction(
  state: CalculatorState,
  action: string,
  dispatchShared: (s: CalculatorState, a: string) => CalculatorState
): CalculatorState | null {
  if (state.model !== '991cw') return null;

  const ui = getCWUi(state);

  // Opening CW top-level screens
  if (action === 'CW_HOME') {
    const apps = MODEL_REGISTRY['991cw'].modes;
    const currentIdx = Math.max(0, apps.findIndex((m) => m.id === state.mode));
    return {
      ...patchCWUi(state, { homeIndex: currentIdx }),
      menu: { type: 'CW_HOME' },
      shift: false,
      alpha: false,
      error: null,
    };
  }

  if (action === 'CW_SETTINGS') {
    return {
      ...patchCWUi(state, { settingsPath: 'ROOT', settingsIndex: 0 }),
      menu: { type: 'CW_SETTINGS' },
      shift: false,
      alpha: false,
      error: null,
    };
  }

  if (action === 'CW_RESET_MENU') {
    return {
      ...patchCWUi(state, { settingsPath: 'RESET', settingsIndex: 0 }),
      menu: { type: 'CW_SETTINGS' },
      shift: false,
      alpha: false,
      error: null,
    };
  }

  if (action === 'CW_CATALOG') {
    return {
      ...patchCWUi(state, { catalogCategoryIndex: 0, catalogItemIndex: 0, catalogInSubmenu: false }),
      menu: { type: 'CW_CATALOG' },
      shift: false,
      alpha: false,
      error: null,
    };
  }

  if (action === 'CW_TOOLS') {
    return {
      ...patchCWUi(state, { toolsIndex: 0 }),
      menu: { type: 'CW_TOOLS' },
      shift: false,
      alpha: false,
      error: null,
    };
  }

  if (action === 'CW_FORMAT') {
    return {
      ...patchCWUi(state, { formatIndex: 0 }),
      menu: { type: 'CW_FORMAT' },
      shift: false,
      alpha: false,
      error: null,
    };
  }

  if (action === 'CW_VARIABLE') {
    return {
      ...patchCWUi(state, { variableIndex: 0, variableActionMode: false, variableActionIndex: 0 }),
      menu: { type: 'CW_VARIABLE' },
      shift: false,
      alpha: false,
      error: null,
    };
  }

  if (action === 'CW_QR') {
    return {
      ...state,
      menu: { type: 'CW_QR' },
      shift: false,
      alpha: false,
      error: null,
    };
  }

  if (action === 'CW_TOGGLE_VERIFY') {
    const nextMode: CalcMode = state.mode === 'VERIFY' ? 'COMP' : 'VERIFY';
    return {
      ...state,
      mode: nextMode,
      menu: null,
      expr: [],
      cursor: { path: [], offset: 0 },
      result: null,
      error: null,
      statusToast: nextMode === 'VERIFY' ? 'Verify Mode ON' : 'Calculate Mode',
    };
  }

  if (action === 'CW_TOGGLE_FREQ') {
    const nextFreq = !state.setup.statFreq;
    return {
      ...state,
      setup: { ...state.setup, statFreq: nextFreq },
      menu: null,
      statusToast: `Freq ${nextFreq ? 'On' : 'Off'}`,
    };
  }

  if (action.startsWith('CW_APP:')) {
    const [, app, command] = action.split(':');
    return {
      ...patchCWUi(state, {
        cwAppAction: { app: app as CalcMode, command, nonce: (ui.cwAppAction?.nonce ?? 0) + 1 },
      }),
      menu: null,
    };
  }

  // Direct settings setters
  if (action.startsWith('CW_SET_IO:')) {
    const [, ioFormat, mathOutput] = action.split(':');
    return {
      ...state,
      setup: {
        ...state.setup,
        ioFormat: ioFormat as 'MthIO' | 'LineIO',
        mathOutput: mathOutput as 'MathO' | 'LineO' | 'DecimalO',
      },
      menu: null,
      statusToast: `${ioFormat === 'MthIO' ? 'MathI' : 'LineI'}/${mathOutput}`,
    };
  }
  if (action.startsWith('CW_SET_ANGLE:')) {
    const unit = action.slice('CW_SET_ANGLE:'.length) as 'DEG' | 'RAD' | 'GRA';
    return { ...state, setup: { ...state.setup, angleUnit: unit }, menu: null, statusToast: `Angle: ${unit}` };
  }
  if (action.startsWith('CW_SET_FIX:')) {
    const n = parseInt(action.slice('CW_SET_FIX:'.length), 10);
    return {
      ...state,
      setup: { ...state.setup, numberFormat: 'FIX', fixDigits: n },
      menu: null,
      statusToast: `Fix ${n}`,
    };
  }
  if (action.startsWith('CW_SET_SCI:')) {
    const n = parseInt(action.slice('CW_SET_SCI:'.length), 10);
    return {
      ...state,
      setup: { ...state.setup, numberFormat: 'SCI', sciDigits: n },
      menu: null,
      statusToast: `Sci ${n}`,
    };
  }
  if (action.startsWith('CW_SET_NORM:')) {
    const nf = action.slice('CW_SET_NORM:'.length) as 'NORM1' | 'NORM2';
    return { ...state, setup: { ...state.setup, numberFormat: nf }, menu: null, statusToast: nf };
  }
  if (action.startsWith('CW_SET_ENG:')) {
    const on = action.endsWith('ON');
    return { ...state, setup: { ...state.setup, engSymbols: on }, menu: null, statusToast: `ENG Sym ${on ? 'On' : 'Off'}` };
  }
  if (action.startsWith('CW_SET_FRAC:')) {
    const f = action.slice('CW_SET_FRAC:'.length) as 'd/c' | 'ab/c';
    return { ...state, setup: { ...state.setup, fractionFormat: f }, menu: null, statusToast: `Frac ${f}` };
  }
  if (action.startsWith('CW_SET_CMPLX:')) {
    const c = action.slice('CW_SET_CMPLX:'.length) as 'a+bi' | 'r<theta';
    return { ...state, setup: { ...state.setup, complexOutput: c }, menu: null, statusToast: `Cmplx ${c}` };
  }
  if (action.startsWith('CW_SET_FREQ:')) {
    const on = action.endsWith('ON');
    return { ...state, setup: { ...state.setup, statFreq: on }, menu: null, statusToast: `Freq ${on ? 'On' : 'Off'}` };
  }
  if (action.startsWith('CW_SET_DEC:')) {
    const dm = action.slice('CW_SET_DEC:'.length) as 'DOT' | 'COMMA';
    return { ...state, setup: { ...state.setup, decimalMark: dm }, menu: null, statusToast: `Dec ${dm}` };
  }
  if (action.startsWith('CW_SET_CONTRAST:')) {
    const lv = parseInt(action.slice('CW_SET_CONTRAST:'.length), 10);
    return { ...state, setup: { ...state.setup, cwContrast: lv }, menu: null, statusToast: `Contrast Lv ${lv}` };
  }
  if (action.startsWith('CW_SET_APO:')) {
    const mins = parseInt(action.slice('CW_SET_APO:'.length), 10) as 10 | 60;
    return { ...state, setup: { ...state.setup, cwAutoPowerOff: mins }, menu: null, statusToast: `APO ${mins} Min` };
  }
  if (action.startsWith('CW_SET_QR:')) {
    const ver = parseInt(action.slice('CW_SET_QR:'.length), 10) as 3 | 11;
    return { ...state, setup: { ...state.setup, cwQrVersion: ver }, menu: null, statusToast: `QR Ver ${ver}` };
  }

  if (action.startsWith('CW_STAGE_RESET:')) {
    const target = action.slice('CW_STAGE_RESET:'.length) as 'SETTINGS' | 'MEMORY' | 'ALL';
    return patchCWUi(state, { settingsPath: 'RESET_CONFIRM', settingsIndex: 0, resetTarget: target });
  }

  if (action.startsWith('CW_EXEC_RESET:')) {
    const target = action.slice('CW_EXEC_RESET:'.length) as 'SETTINGS' | 'MEMORY' | 'ALL';
    const next: CalculatorState = { ...state, menu: null, error: null };
    if (target === 'SETTINGS' || target === 'ALL') {
      next.setup = { ...DEFAULT_SETUP };
    }
    if (target === 'MEMORY' || target === 'ALL') {
      next.vars = { ...DEFAULT_VARS };
      next.ans = { ...ZERO_RESULT };
      next.preAns = { ...ZERO_RESULT };
    }
    if (target === 'ALL') {
      next.mode = 'COMP';
      next.expr = [];
      next.cursor = { path: [], offset: 0 };
      next.result = null;
      next.history = [];
      next.statRows = [];
      next.spreadsheet = {};
    }
    return { ...next, statusToast: `Reset ${target} OK` };
  }

  // FORMAT popup executions
  if (action.startsWith('CW_FMT:')) {
    const fmt = action.slice('CW_FMT:'.length);
    if (fmt === 'STANDARD') {
      return { ...state, menu: null, forceDecimal: false, forceMixed: false, forceDMS: false, engShift: 0 };
    }
    if (fmt === 'DECIMAL') {
      return { ...state, menu: null, forceDecimal: true, forceMixed: false, forceDMS: false, engShift: 0 };
    }
    if (fmt === 'IMPROPER') {
      return {
        ...state,
        menu: null,
        forceDecimal: false,
        forceMixed: false,
        forceDMS: false,
        engShift: 0,
        setup: { ...state.setup, fractionFormat: 'd/c' },
      };
    }
    if (fmt === 'MIXED') {
      return { ...state, menu: null, forceDecimal: false, forceMixed: true, forceDMS: false, engShift: 0 };
    }
    if (fmt === 'ENG') {
      const nextShift = state.engShift < 0 ? state.engShift + 1 : state.engShift + 1;
      const adjusted = state.engShift === -1 ? 1 : nextShift;
      return { ...state, menu: null, forceDecimal: true, forceDMS: false, engShift: adjusted };
    }
    if (fmt === 'ENG_LEFT') {
      const nextShift = state.engShift <= 1 ? -1 : state.engShift - 1;
      return { ...state, menu: null, forceDecimal: true, forceDMS: false, engShift: nextShift };
    }
    if (fmt === 'DMS') {
      return { ...state, menu: null, forceDMS: true, engShift: 0 };
    }
    if (fmt === 'FACT') {
      if (!state.result) return { ...state, menu: null };
      const val = state.result.numeric;
      const rounded = Math.round(val);
      if (!Number.isFinite(val) || Math.abs(val - rounded) > 1e-11) {
        return { ...state, menu: null, statusToast: 'Integer ≥ 2 required' };
      }
      const factors = primeFactorize(rounded);
      if (!factors) return { ...state, menu: null, statusToast: 'Integer ≥ 2 required' };
      return {
        ...state,
        menu: null,
        result: { kind: 'fact', numeric: rounded, factors },
      };
    }
  }

  // BACK key unwinding
  if (action === 'CW_BACK') {
    if (!state.menu) {
      return {
        ...state,
        modeKeyEvent: { action: 'CW_BACK', nonce: (state.modeKeyEvent?.nonce ?? 0) + 1 },
      };
    }
    if (state.menu.type === 'CW_SETTINGS') {
      const screen = getCWSettingsScreen(state, ui.settingsPath);
      if (screen.parentPath) {
        return patchCWUi(state, { settingsPath: screen.parentPath, settingsIndex: 0 });
      }
      return { ...state, menu: null };
    }
    if (state.menu.type === 'CW_CATALOG' && ui.catalogInSubmenu) {
      return patchCWUi(state, { catalogInSubmenu: false, catalogItemIndex: 0 });
    }
    if (state.menu.type === 'CW_VARIABLE' && ui.variableActionMode) {
      return patchCWUi(state, { variableActionMode: false });
    }
    return { ...state, menu: null };
  }

  // Cursor / OK / EXE navigation inside CW menus
  if (state.menu) {
    const mt = state.menu.type;

    if (mt === 'CW_HOME') {
      const apps = MODEL_REGISTRY['991cw'].modes;
      const count = apps.length;
      if (action === 'NAV:RIGHT') {
        return patchCWUi(state, { homeIndex: (ui.homeIndex + 1) % count });
      }
      if (action === 'NAV:LEFT') {
        return patchCWUi(state, { homeIndex: (ui.homeIndex - 1 + count) % count });
      }
      if (action === 'NAV:DOWN') {
        const nextIdx = ui.homeIndex + CW_HOME_COLS < count ? ui.homeIndex + CW_HOME_COLS : ui.homeIndex % CW_HOME_COLS;
        return patchCWUi(state, { homeIndex: Math.min(count - 1, nextIdx) });
      }
      if (action === 'NAV:UP') {
        const prevIdx = ui.homeIndex - CW_HOME_COLS >= 0 ? ui.homeIndex - CW_HOME_COLS : count - 1;
        return patchCWUi(state, { homeIndex: Math.max(0, prevIdx) });
      }
      if (action === 'NAV:OK' || action === 'EVAL') {
        const chosen = apps[ui.homeIndex];
        if (chosen) {
          return dispatchShared({ ...state, menu: null }, `MODE:${chosen.id}`);
        }
      }
    }

    if (mt === 'CW_SETTINGS') {
      const screen = getCWSettingsScreen(state, ui.settingsPath);
      const count = screen.items.length;
      if (action === 'NAV:DOWN' && count > 0) {
        return patchCWUi(state, { settingsIndex: (ui.settingsIndex + 1) % count });
      }
      if (action === 'NAV:UP' && count > 0) {
        return patchCWUi(state, { settingsIndex: (ui.settingsIndex - 1 + count) % count });
      }
      if (action === 'NAV:LEFT') {
        return reduceCWAction(state, 'CW_BACK', dispatchShared);
      }
      if (action === 'NAV:OK' || action === 'EVAL' || action === 'NAV:RIGHT') {
        const item = screen.items[ui.settingsIndex];
        if (!item) return state;
        if (item.nextPath) {
          return patchCWUi(state, { settingsPath: item.nextPath, settingsIndex: 0 });
        }
        if (item.action) {
          const handled = reduceCWAction(state, item.action, dispatchShared);
          return handled ?? dispatchShared({ ...state, menu: null }, item.action);
        }
      }
    }

    if (mt === 'CW_CATALOG') {
      const cats = getCWCatalogCategories(state.mode);
      if (!ui.catalogInSubmenu) {
        if (action === 'NAV:DOWN') {
          return patchCWUi(state, { catalogCategoryIndex: (ui.catalogCategoryIndex + 1) % cats.length });
        }
        if (action === 'NAV:UP') {
          return patchCWUi(state, { catalogCategoryIndex: (ui.catalogCategoryIndex - 1 + cats.length) % cats.length });
        }
        if (action === 'NAV:OK' || action === 'EVAL' || action === 'NAV:RIGHT') {
          return patchCWUi(state, { catalogInSubmenu: true, catalogItemIndex: 0 });
        }
      } else {
        const cat = cats[ui.catalogCategoryIndex] ?? cats[0];
        const items = cat.items;
        if (action === 'NAV:DOWN') {
          return patchCWUi(state, { catalogItemIndex: (ui.catalogItemIndex + 1) % items.length });
        }
        if (action === 'NAV:UP') {
          return patchCWUi(state, { catalogItemIndex: (ui.catalogItemIndex - 1 + items.length) % items.length });
        }
        if (action === 'NAV:LEFT') {
          return patchCWUi(state, { catalogInSubmenu: false, catalogItemIndex: 0 });
        }
        if (action === 'NAV:OK' || action === 'EVAL') {
          const item = items[ui.catalogItemIndex];
          if (item) {
            const cleared = { ...state, menu: null };
            const cwRes = reduceCWAction(cleared, item.action, dispatchShared);
            return cwRes ?? dispatchShared(cleared, item.action);
          }
        }
      }
    }

    if (mt === 'CW_TOOLS') {
      const items = getCWToolsItems(state.mode);
      if (action === 'NAV:DOWN') {
        return patchCWUi(state, { toolsIndex: (ui.toolsIndex + 1) % items.length });
      }
      if (action === 'NAV:UP') {
        return patchCWUi(state, { toolsIndex: (ui.toolsIndex - 1 + items.length) % items.length });
      }
      if (action === 'NAV:OK' || action === 'EVAL') {
        const item = items[ui.toolsIndex];
        if (item) {
          const cleared = { ...state, menu: null };
          const cwRes = reduceCWAction(cleared, item.action, dispatchShared);
          return cwRes ?? dispatchShared(cleared, item.action);
        }
      }
    }

    if (mt === 'CW_FORMAT') {
      const items = getCWFormatItems(state);
      if (action === 'NAV:DOWN') {
        return patchCWUi(state, { formatIndex: (ui.formatIndex + 1) % items.length });
      }
      if (action === 'NAV:UP') {
        return patchCWUi(state, { formatIndex: (ui.formatIndex - 1 + items.length) % items.length });
      }
      if (action === 'NAV:OK' || action === 'EVAL') {
        const item = items[ui.formatIndex];
        if (item) {
          return reduceCWAction(state, item.action, dispatchShared) ?? state;
        }
      }
    }

    if (mt === 'CW_VARIABLE') {
      if (!ui.variableActionMode) {
        if (action === 'NAV:DOWN') {
          return patchCWUi(state, { variableIndex: (ui.variableIndex + 1) % CW_VARIABLES.length });
        }
        if (action === 'NAV:UP') {
          return patchCWUi(state, { variableIndex: (ui.variableIndex - 1 + CW_VARIABLES.length) % CW_VARIABLES.length });
        }
        if (action === 'NAV:OK' || action === 'EVAL' || action === 'NAV:RIGHT') {
          return patchCWUi(state, { variableActionMode: true, variableActionIndex: 0 });
        }
      } else {
        if (action === 'NAV:LEFT' || action === 'NAV:RIGHT' || action === 'NAV:UP' || action === 'NAV:DOWN') {
          return patchCWUi(state, { variableActionIndex: ui.variableActionIndex === 0 ? 1 : 0 });
        }
        if (action === 'NAV:OK' || action === 'EVAL') {
          const varName = CW_VARIABLES[ui.variableIndex];
          if (ui.variableActionIndex === 0) {
            // Store current result / ans into selected variable
            const val = state.result?.numeric ?? state.ans.numeric;
            return {
              ...patchCWUi(state, { variableActionMode: false }),
              vars: { ...state.vars, [varName]: val },
              menu: null,
              statusToast: `→ ${varName}`,
            };
          } else {
            // Recall variable into expression
            return dispatchShared(
              { ...patchCWUi(state, { variableActionMode: false }), menu: null },
              `VAR:${varName}`
            );
          }
        }
      }
    }

    if (mt === 'CW_QR') {
      if (action === 'NAV:OK' || action === 'EVAL') {
        return { ...state, menu: null };
      }
    }
  }

  return null;
}

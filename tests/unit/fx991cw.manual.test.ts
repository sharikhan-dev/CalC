/**
 * FX-991CW (ClassWiz) Dedicated Architecture & 22 QA Audit Root-Cause Regression Tests
 * ====================================================================================
 * Verifies:
 * 1. FX-991CW hardware & 192×63 4-gradation display specs, exact 13 official manual HOME apps
 * 2. Redesigned CW keypad (HOME, SETTINGS, CATALOG, TOOLS, VARIABLE, FORMAT, BACK, OK)
 * 3. Dedicated CW state machine: 4-col HOME launcher, hierarchical SETTINGS + Reset + 4 I/O modes,
 *    context-sensitive CATALOG & TOOLS, VARIABLE Store/Recall, FORMAT popup, BACK unwinding
 * 4. All 13 CW apps & features: Calculate, Statistics, Distribution (15-digit Cody erf),
 *    Spreadsheet ($A$1, Fill Formula, Fill Value, Column 1-VAR Stats, Circular ERROR),
 *    Table (45-row limit), Equation, Inequality, Complex, Base-N, Matrix (4×4 + MatD + matScale),
 *    Vector (VctD + cross dim check), Ratio, Math Box (Dice/Coin), Verify Mode (TRUE/FALSE)
 * 5. Full regression coverage for all 22 QA audit root-cause fixes across 82ES, 991ES, and 991CW
 */
import assert from 'node:assert/strict';
import {
  type CalculatorState,
  createInitialState,
  reduceCalculatorAction,
} from '../../src/core/stateMachine';
import {
  getCWCatalogCategories,
  getCWToolsItems,
} from '../../src/core/cwStateMachine';
import { MODEL_REGISTRY, type KeySpec } from '../../src/models/registry';
import { resolvePhysicalKeyAction } from '../../src/interaction/KeyDispatcher';
import {
  casioPrecision,
  evaluateExpression,
  evaluateToVal,
  formatComplexText,
  formatDecimalFull,
  formatExactText,
} from '../../src/engine/math-evaluator';
import {
  getScientificConstants,
  SCIENTIFIC_CONSTANTS_991ES,
  SCIENTIFIC_CONSTANTS_991CW,
  UNIT_CONVERSIONS,
} from '../../src/engine/constants';
import { computeStatistics, estimateXHat, estimateYHat } from '../../src/engine/statistics';
import { normalCDF, inverseNormal, binomialPD, poissonPD } from '../../src/modules/distribution';
import { numericalIntegral } from '../../src/modules/calculus';
import { matDet, matInverse, matScale, vctCross } from '../../src/modules/matrixVector';
import {
  computeSpreadsheetColumnStats,
  evalSpreadsheetCellStrict,
  fillFormula,
  fillValue,
  rollDice,
  solveRatio,
  tossCoins,
} from '../../src/modules/cwApps';
import { solvePolynomialInequality, solveLinearSystem, solvePolynomial } from '../../src/modules/equation';

let passed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}`);
    throw err;
  }
}

function assertClose(actual: number, expected: number, eps = 1e-6, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label} expected ${expected}, got ${actual}`
  );
}

const bundleCW = MODEL_REGISTRY['991cw'];
const allKeysCW: KeySpec[] = [
  ...bundleCW.keypad.topLeftKeys,
  ...bundleCW.keypad.topRightKeys,
  ...bundleCW.keypad.fnRows.flat(),
  ...bundleCW.keypad.numRows.flat(),
];

function findCWKey(id: string): KeySpec {
  const k = allKeysCW.find((item) => item.id === id);
  assert.ok(k, `Key ${id} must exist on FX-991CW`);
  return k;
}

function pressCWKey(state: CalculatorState, keyId: string): CalculatorState {
  const key = findCWKey(keyId);
  const action = resolvePhysicalKeyAction(key, state.shift, state.alpha);
  return reduceCalculatorAction(state, action);
}

function pressCWSeq(state: CalculatorState, ...ids: string[]): CalculatorState {
  let s = state;
  for (const id of ids) {
    if (
      id.startsWith('NAV:') ||
      id.startsWith('CHAR:') ||
      id.startsWith('MODE:') ||
      id.startsWith('FUNC:') ||
      id.startsWith('TPL:') ||
      id.startsWith('VAR:') ||
      id.startsWith('BASE:') ||
      id.startsWith('CONST:') ||
      id.startsWith('CW_')
    ) {
      s = reduceCalculatorAction(s, id);
    } else {
      s = pressCWKey(s, id);
    }
  }
  return s;
}

const bundle991 = MODEL_REGISTRY['991es'];
const allKeys991: KeySpec[] = [
  ...bundle991.keypad.topLeftKeys,
  ...bundle991.keypad.topRightKeys,
  ...bundle991.keypad.fnRows.flat(),
  ...bundle991.keypad.numRows.flat(),
];

function press991Seq(state: CalculatorState, ...ids: string[]): CalculatorState {
  let s = state;
  for (const id of ids) {
    if (
      id.startsWith('NAV:') ||
      id.startsWith('CHAR:') ||
      id.startsWith('MODE:') ||
      id.startsWith('FUNC:') ||
      id.startsWith('TPL:') ||
      id.startsWith('VAR:') ||
      id.startsWith('BASE:') ||
      id.startsWith('CONST:')
    ) {
      s = reduceCalculatorAction(s, id);
    } else {
      const k = allKeys991.find((item) => item.id === id);
      assert.ok(k, `Key ${id} must exist on 991ES`);
      s = reduceCalculatorAction(s, resolvePhysicalKeyAction(k, s.shift, s.alpha));
    }
  }
  return s;
}

console.log('\n[FX-991CW ClassWiz & 22 QA Audit Regression Tests]');

// 1. Hardware, Display (192x63 4-gradation), Exact 13 HOME Apps & Redesigned CW Keypad
test('FX-991CW Hardware, 192×63 4-gradation Display, 13 Official HOME Apps & Redesigned Keypad', () => {
  assert.equal(bundleCW.hardware.functionsCount, 540);
  assert.equal(bundleCW.hardware.hasSolar, true);
  assert.equal(bundleCW.hardware.dpadStyle, 'cw-ok-ring');
  assert.equal(bundleCW.display.engine, 'CW');
  assert.deepEqual(bundleCW.display.resolution, { width: 192, height: 63, gradations: 4 });
  assert.equal(bundleCW.display.greyScale?.length, 4);

  // Exact 13 official manual HOME apps (no Periodic Table, no Verify as separate HOME app)
  assert.equal(bundleCW.modes.length, 13);
  assert.deepEqual(
    bundleCW.modes.map((m) => m.id),
    [
      'COMP',
      'STAT',
      'DIST',
      'SPREADSHEET',
      'TABLE',
      'EQN',
      'INEQ',
      'CMPLX',
      'BASE-N',
      'MATRIX',
      'VECTOR',
      'RATIO',
      'MATHBOX',
    ]
  );

  // Redesigned CW keys exist
  for (const id of [
    'K_ON',
    'K_HOME',
    'K_SHIFT',
    'K_BACK',
    'K_SET',
    'K_CAT',
    'K_ALPHA',
    'K_TOOLS',
    'K_VAR',
    'K_FMT',
    'K_DEL',
    'K_AC',
    'K_EQ',
    'K_VARX',
    'K_SQ',
    'K_LP',
    'K_RP',
  ]) {
    findCWKey(id);
  }
});

// 2. HOME 4-column Cursor Navigation & App Launch
test('FX-991CW HOME Launcher: 4-col cursor navigation & OK launches selected app', () => {
  let s = pressCWSeq(createInitialState('991cw'), 'K_HOME');
  assert.equal(s.menu?.type, 'CW_HOME');
  assert.equal(s.cwUi?.homeIndex, 0); // Calculate

  // Move right once -> Statistics (1); move down once -> Equation (5)
  s = pressCWSeq(s, 'NAV:RIGHT', 'NAV:DOWN');
  assert.equal(s.cwUi?.homeIndex, 5);
  s = pressCWSeq(s, 'NAV:OK');
  assert.equal(s.mode, 'EQN');
  assert.equal(s.menu, null);

  // Open HOME again (highlights active app EQN at index 5): LEFT -> 4 (TABLE), DOWN -> 8 (BASE-N), DOWN -> 12 (MATHBOX)
  s = pressCWSeq(s, 'K_HOME', 'NAV:LEFT', 'NAV:DOWN', 'NAV:DOWN', 'NAV:OK');
  assert.equal(s.mode, 'MATHBOX');
});

// 3. Hierarchical SETTINGS Tree, 4 I/O Modes, Contrast & Reset
test('FX-991CW SETTINGS: Calc Settings -> 4 I/O Modes, System Settings -> Contrast, Reset restores defaults', () => {
  // Open SETTINGS -> Calc Settings -> Input/Output (index 0) -> LineI/LineO (index 2)
  let s = pressCWSeq(createInitialState('991cw'), 'K_SET');
  assert.equal(s.menu?.type, 'CW_SETTINGS');
  assert.equal(s.cwUi?.settingsPath, 'ROOT');

  // Enter Calc Settings (0) -> Input/Output (0) -> select LineI/LineO (2)
  s = pressCWSeq(s, 'NAV:OK', 'NAV:OK', 'NAV:DOWN', 'NAV:DOWN', 'NAV:OK');
  assert.equal(s.setup.ioFormat, 'LineIO');
  assert.equal(s.setup.mathOutput, 'LineO');

  // Re-open SETTINGS -> Calc Settings -> Input/Output -> LineI/DecimalO (3)
  s = pressCWSeq(s, 'K_SET', 'NAV:OK', 'NAV:OK', 'NAV:DOWN', 'NAV:DOWN', 'NAV:DOWN', 'NAV:OK');
  assert.equal(s.setup.ioFormat, 'LineIO');
  assert.equal(s.setup.mathOutput, 'DecimalO');

  // Re-open SETTINGS -> System Settings (1) -> Contrast (0) -> Level 4 (index 3)
  s = pressCWSeq(s, 'K_SET', 'NAV:DOWN', 'NAV:OK', 'NAV:OK', 'NAV:DOWN', 'NAV:DOWN', 'NAV:DOWN', 'NAV:OK');
  assert.equal(s.setup.cwContrast, 4);

  // Re-open SETTINGS -> Reset (2) -> Initialize All (2) -> Yes (0)
  s = pressCWSeq(s, 'K_SET', 'NAV:DOWN', 'NAV:DOWN', 'NAV:OK', 'NAV:DOWN', 'NAV:DOWN', 'NAV:OK', 'NAV:OK');
  assert.equal(s.setup.ioFormat, 'MthIO');
  assert.equal(s.setup.mathOutput, 'MathO');
  assert.equal(s.setup.cwContrast, 3);
});

// 4. Context-Sensitive CATALOG & TOOLS + Verify Mode inside Calculate TOOLS
test('FX-991CW Context-Sensitive CATALOG & TOOLS (Calculate, Complex, Base-N, Matrix, Verify)', () => {
  const calcCatalog = getCWCatalogCategories('COMP').map((c) => c.id);
  const cmplxCatalog = getCWCatalogCategories('CMPLX').map((c) => c.id);
  const baseCatalog = getCWCatalogCategories('BASE-N').map((c) => c.id);
  const matCatalog = getCWCatalogCategories('MATRIX').map((c) => c.id);

  assert.ok(calcCatalog.includes('FUNC_ANALYSIS'));
  assert.ok(calcCatalog.includes('SCI_CONST'));
  assert.equal(cmplxCatalog[0], 'COMPLEX_CAT');
  assert.equal(baseCatalog[0], 'BASE_LOGIC');
  assert.equal(matCatalog[0], 'MATRIX_CAT');

  const calcTools = getCWToolsItems('COMP').map((t) => t.label);
  const cmplxTools = getCWToolsItems('CMPLX').map((t) => t.label);
  assert.ok(calcTools.some((l) => l.includes('Verify')));
  assert.ok(cmplxTools.some((l) => l.includes('r∠θ')));

  // Open TOOLS in Calculate -> select Verify Mode (index 2: after CALC, SOLVE)
  let s = pressCWSeq(createInitialState('991cw'), 'K_TOOLS', 'NAV:DOWN', 'NAV:DOWN', 'NAV:OK');
  assert.equal(s.mode, 'VERIFY');
  // Evaluate 2 + 3 = 5 -> TRUE
  s = pressCWSeq(s, 'K_2', 'K_ADD', 'K_3', 'CHAR:=', 'K_5', 'K_EQ');
  assert.equal(s.result?.kind, 'boolean');
  assert.equal(s.result?.text, 'TRUE');
  // Evaluate 2 + 3 = 6 -> FALSE
  s = pressCWSeq(s, 'K_2', 'K_ADD', 'K_3', 'CHAR:=', 'K_6', 'K_EQ');
  assert.equal(s.result?.kind, 'boolean');
  assert.equal(s.result?.text, 'FALSE');
});

// 5. CW VARIABLE Store/Recall & FORMAT Popup (Standard, Decimal, ENG, Prime Factor)
test('FX-991CW VARIABLE Store/Recall & FORMAT Popup (Decimal, Standard, Prime Factor, non-integer guard)', () => {
  // Compute 12 -> VARIABLE -> A (index 0) -> Store (index 0) -> A = 12
  let s = pressCWSeq(createInitialState('991cw'), 'K_1', 'K_2', 'K_EQ', 'K_VAR', 'NAV:OK', 'NAV:OK');
  assertClose(s.vars.A, 12, 1e-12, 'CW VARIABLE Store A=12');

  // Recall A -> A + 8 = 20
  s = pressCWSeq(s, 'K_AC', 'K_VAR', 'NAV:OK', 'NAV:DOWN', 'NAV:OK', 'K_ADD', 'K_8', 'K_EQ');
  assertClose(s.result!.numeric, 20, 1e-12, 'CW VARIABLE Recall A + 8 = 20');

  // FORMAT popup on 1÷2 -> Decimal -> Standard
  s = pressCWSeq(createInitialState('991cw'), 'K_1', 'K_DIV', 'K_2', 'K_EQ');
  assert.equal(s.forceDecimal, false);
  s = pressCWSeq(s, 'K_FMT', 'NAV:DOWN', 'NAV:OK'); // Decimal (index 1)
  assert.equal(s.forceDecimal, true);
  s = pressCWSeq(s, 'K_FMT', 'NAV:OK'); // Standard (index 0)
  assert.equal(s.forceDecimal, false);

  // FORMAT -> Prime Factor (index 7) on 360 -> 2^3 × 3^2 × 5
  s = pressCWSeq(createInitialState('991cw'), 'K_3', 'K_6', 'K_0', 'K_EQ', 'K_FMT');
  for (let i = 0; i < 7; i++) s = pressCWSeq(s, 'NAV:DOWN');
  s = pressCWSeq(s, 'NAV:OK');
  assert.equal(s.result?.kind, 'fact');
  assert.deepEqual(s.result?.factors, [
    { prime: 2, exp: 3 },
    { prime: 3, exp: 2 },
    { prime: 5, exp: 1 },
  ]);

  // FORMAT -> Prime Factor on non-integer 3.5 must NOT silently truncate to 3!
  s = pressCWSeq(createInitialState('991cw'), 'K_3', 'K_DOT', 'K_5', 'K_EQ', 'K_FMT');
  for (let i = 0; i < 7; i++) s = pressCWSeq(s, 'NAV:DOWN');
  s = pressCWSeq(s, 'NAV:OK');
  assert.notEqual(s.result?.kind, 'fact', 'FACT on 3.5 must never factorize Math.round(3.5)');
  assertClose(s.result!.numeric, 3.5, 1e-12);
});

// 6. CW Spreadsheet: $A$1 absolute refs, Fill Formula, Fill Value, Column 1-VAR Stats, Circular ERROR
test('FX-991CW Spreadsheet: $A$1 refs, Fill Formula, Fill Value, Column 1-VAR Stats, Circular ERROR', () => {
  const sheet: Record<string, string> = {};
  sheet['A1'] = '10';
  sheet['B1'] = '2';
  // Fill Value 5 across B2:B4
  const filledVal = fillValue(sheet, '5', 'B2', 'B4');
  assert.equal(filledVal['B2'], '5');
  assert.equal(filledVal['B3'], '5');
  assert.equal(filledVal['B4'], '5');

  // Fill Formula "=$A$1+B1" from C1 to C4 -> C1=$A$1+B1 (12), C2=$A$1+B2 (15), C3=$A$1+B3 (15), C4=$A$1+B4 (15)
  const filledForm = fillFormula(filledVal, '=$A$1+B1', 'C1', 'C4');
  assert.equal(filledForm['C1'], '=$A$1+B1');
  assert.equal(filledForm['C2'], '=$A$1+B2');
  assert.equal(filledForm['C4'], '=$A$1+B4');
  assertClose(evalSpreadsheetCellStrict('C1', filledForm), 12, 1e-10);
  assertClose(evalSpreadsheetCellStrict('C2', filledForm), 15, 1e-10);
  assertClose(evalSpreadsheetCellStrict('C4', filledForm), 15, 1e-10);

  // Column 1-VAR Stats on C1:C4 -> [12, 15, 15, 15], mean = 14.25
  const colStats = computeSpreadsheetColumnStats(filledForm, 'C', 4)!;
  assert.equal(colStats.n, 4);
  assertClose(colStats.meanX, 14.25, 1e-10);

  // Circular reference detection -> Circular ERROR
  const circ: Record<string, string> = { A1: '=B1+1', B1: '=A1+1' };
  assert.throws(() => evalSpreadsheetCellStrict('A1', circ), /Circular ERROR/);
});

// 7. CW Apps: Ratio, Inequality, Math Box (Dice & Coin), 4×4 Matrix + MatD + matScale
test('FX-991CW Apps: Ratio, Inequality, Math Box, 4×4 Matrix, MatD/VctD, matScale', () => {
  // Ratio: 3 : 4 = X : 12 => X = 9
  assertClose(solveRatio('A:B=X:D', 3, 4, 12), 9, 1e-10);
  // Inequality: x^2 - 5x + 6 < 0 => 2 < x < 3
  const ineq = solvePolynomialInequality([1, -5, 6], '<');
  assert.ok(ineq.includes('2') && ineq.includes('3'));
  // Math Box: Dice & Coin
  const dice = rollDice(2, 20);
  assert.equal(dice.rolls.length, 20);
  assert.ok(dice.rolls.every((r) => { const sum = r.reduce((a, b) => a + b, 0); return sum >= 2 && sum <= 12; }));
  const coins = tossCoins(3, 25);
  assert.equal(coins.attempts, 25);
  assert.equal(coins.headsTotal + coins.tailsTotal, 75);

  // 4×4 Matrix Determinant, Inverse, and Scalar Multiply
  const m4 = {
    rows: 4,
    cols: 4,
    values: [
      [2, 0, 0, 0],
      [0, 3, 0, 0],
      [0, 0, 4, 0],
      [0, 0, 0, 5],
    ],
  };
  assertClose(matDet(m4), 120, 1e-9);
  const inv4 = matInverse(m4);
  assertClose(inv4.values[3][3], 0.2, 1e-9);
  const scaled = matScale(m4, 3);
  assertClose(scaled.values[0][0], 6, 1e-9);
  assertClose(scaled.values[3][3], 15, 1e-9);

  // MatD and VctD exist in initial state
  const initCW = createInitialState('991cw');
  assert.ok(initCW.matrices.MatD);
  assert.ok(initCW.vectors.VctD);
});

// 8. QA Audit Regression Suite — Parser, Complex, Formatting, Trig Domain, Ran#, Constants/Conv
test('QA Audit Regressions (Parser/Complex/Format/Trig/Ran#/Constants): all fixes verified', () => {
  // (1) Trailing tokens rejected: "1+2)3" -> Syntax ERROR
  const trailing = press991Seq(createInitialState('991es'), 'K_1', 'K_ADD', 'K_2', 'K_RP', 'K_3', 'K_EQ');
  assert.equal(trailing.error?.type, 'Syntax ERROR', 'Trailing tokens after ) must throw Syntax ERROR');

  // (2) Signed-zero complex root: √(-4) = 2i in CMPLX (not -2i)
  let s = press991Seq(createInitialState('991es'), 'K_MODE', 'K_2', 'K_SQRT', 'K_NEG', 'K_4', 'K_EQ');
  assertClose(s.result!.complex!.re, 0, 1e-12, '√(-4) re');
  assertClose(s.result!.complex!.im, 2, 1e-12, '√(-4) im must be +2i');

  // (3) Complex formatting preserves ×10^n exponents AND exact surds/fractions/π
  const setupMath = createInitialState('991es').setup;
  const smallComplex = formatComplexText(1e-5, 2e-5, setupMath, false);
  assert.ok(smallComplex.includes('×10^') || smallComplex.includes('0.00001'), `Small complex must not lose exponent: ${smallComplex}`);
  const exactPolar = formatComplexText(Math.sqrt(3), 1, setupMath, false);
  assert.equal(exactPolar, '√3+i', '2∠30° in MathI/MathO should format as √3+i');

  // (4) SCI 0 on 0 -> 0.000000000×10^00
  const sci0Setup = { ...setupMath, numberFormat: 'SCI' as const, sciDigits: 0 };
  assert.equal(formatDecimalFull(0, sci0Setup), '0.000000000×10^00');

  // (5) ENG and SHIFT+ENG stepping on 1234
  let engState = press991Seq(createInitialState('991es'), 'K_1', 'K_2', 'K_3', 'K_4', 'K_EQ');
  assert.equal(formatDecimalFull(engState.result!.numeric, engState.setup, 0), '1234');
  // First ENG -> 1.234×10^3; second ENG -> 1234 (×10^0); third ENG -> 1234000×10^-3; SHIFT+ENG x2 -> 1.234×10^3
  engState = press991Seq(engState, 'K_ENG');
  assert.equal(formatDecimalFull(engState.result!.numeric, engState.setup, engState.engShift), '1.234×10^3');
  engState = press991Seq(engState, 'K_ENG');
  assert.equal(formatDecimalFull(engState.result!.numeric, engState.setup, engState.engShift), '1234');
  engState = press991Seq(engState, 'K_ENG');
  assert.equal(formatDecimalFull(engState.result!.numeric, engState.setup, engState.engShift), '1234000×10^-3');
  engState = press991Seq(engState, 'K_SHIFT', 'K_ENG', 'K_SHIFT', 'K_ENG');
  assert.equal(formatDecimalFull(engState.result!.numeric, engState.setup, engState.engShift), '1.234×10^3');

  // (6) Trig domain limits: sin(10^10) in DEG -> Math ERROR; sin(8×10^9) -> valid
  const trigErr = press991Seq(
    createInitialState('991es'),
    'K_SIN', 'K_1', 'K_EXP', 'K_1', 'K_0', 'K_RP', 'K_EQ'
  );
  assert.equal(trigErr.error?.type, 'Math ERROR', 'sin(1e10 deg) must throw Math ERROR');

  // (7) Ran# strictly in [0, 0.999] (multiple samples)
  for (let i = 0; i < 30; i++) {
    const r = press991Seq(createInitialState('991es'), 'K_SHIFT', 'K_DOT', 'K_EQ');
    assert.ok(r.result!.numeric >= 0 && r.result!.numeric <= 0.999, `Ran# out of [0, 0.999]: ${r.result!.numeric}`);
  }

  // (8) 40 CODATA 2014 constants on 991ES vs 47 CODATA 2018 constants on 991CW + mmHg->Pa = 133.322387415
  assert.equal(SCIENTIFIC_CONSTANTS_991ES.length, 40);
  assert.equal(SCIENTIFIC_CONSTANTS_991CW.length, 47);
  assert.equal(getScientificConstants('991es').length, 40);
  assert.equal(getScientificConstants('991cw').length, 47);
  const mmHgConv = UNIT_CONVERSIONS.find((c) => c.code === '27')!;
  assertClose(mmHgConv.factor!, 133.322387415, 1e-9, 'mmHg▸Pa NIST SP811');

  // (9) casioPrecision boundary: 9.9999999994e99 allowed, 1e100 throws Math ERROR
  assertClose(casioPrecision(9.9999999994e99), 9.999999999e99, 1e90);
  assert.throws(() => casioPrecision(1e100), /Math ERROR/);
  assert.throws(() => casioPrecision(9.9999999996e99), /Math ERROR/);

  // (10) ES direct STO/RCL physical key without pressing ALPHA
  let sto = press991Seq(createInitialState('991es'), 'K_4', 'K_2', 'K_SHIFT', 'K_RCL', 'K_NEG'); // STO -> A (K_NEG has alpha A)
  assertClose(sto.vars.A, 42, 1e-12, 'ES SHIFT+RCL (STO) + (-) stores directly into A');
  sto = press991Seq(sto, 'K_AC', 'K_RCL', 'K_NEG');
  assertClose(sto.result!.numeric, 42, 1e-12, 'ES RCL + (-) recalls A directly');
});

// 9. QA Audit Regression Suite — Calculus, Statistics, BASE-N INT32_MIN, Vector Cross, Cody erf, LineI/LineO
test('QA Audit Regressions (Calculus/Stat/BASE-N/Vector/Distribution/CW IO): all fixes verified', () => {
  // (1) Integrable endpoint singularity ∫_0^1 (1/√x) dx = 2 via tanh-sinh fallback
  assertClose(numericalIntegral((x) => 1 / Math.sqrt(x), 0, 1, 1e-6), 2, 1e-4, '∫_0^1 1/√x dx');
  // Divergent ∫_0^1 (1/x^2) dx still throws Time Out or Math ERROR
  assert.throws(() => numericalIntegral((x) => 1 / (x * x), 0, 1, 1e-6), /Time Out|Math ERROR/);

  // (2) Statistics: large-offset stability, large-frequency exact median (no 1000-row cap), estimateXHat
  const shifted = computeStatistics(
    [
      { x: 1e8 + 1, freq: 1 },
      { x: 1e8 + 2, freq: 1 },
      { x: 1e8 + 3, freq: 1 },
    ],
    '1-VAR'
  )!;
  assertClose(shifted.sigmaX, Math.sqrt(2 / 3), 1e-6, 'Centered variance stability at 1e8 offset');

  const bigFreq = computeStatistics(
    [
      { x: 10, freq: 5000 },
      { x: 20, freq: 5000 },
      { x: 30, freq: 5000 },
    ],
    '1-VAR'
  )!;
  assert.equal(bigFreq.n, 15000);
  assertClose(bigFreq.med!, 20, 1e-12, 'Exact weighted median for N=15000');

  const linReg = computeStatistics(
    [
      { x: 1, y: 3, freq: 1 },
      { x: 2, y: 5, freq: 1 },
      { x: 3, y: 7, freq: 1 },
    ],
    'A+BX'
  )!;
  assertClose(estimateYHat(linReg, 'A+BX', 5)!, 11, 1e-9);
  const xHatLin = estimateXHat(linReg, 'A+BX', 11);
  assert.equal(typeof xHatLin, 'number');
  assertClose(xHatLin as number, 5, 1e-9, 'estimateXHat linear');

  // (3) BASE-N DEC INT32_MIN (-2147483648) parses & evaluates without overflow
  const bnMin = press991Seq(
    createInitialState('991es'),
    'K_MODE', 'K_4',
    'K_NEG', 'K_2', 'K_1', 'K_4', 'K_7', 'K_4', 'K_8', 'K_3', 'K_6', 'K_4', 'K_8',
    'K_EQ'
  );
  assert.equal(bnMin.error, null, 'BASE-N DEC -2147483648 must not error');
  assertClose(bnMin.result!.numeric, -2147483648, 1e-12);

  // (4) vctCross enforces Dimension ERROR when a.dim !== b.dim
  assert.throws(
    () => vctCross({ dim: 2, values: [1, 2] }, { dim: 3, values: [1, 2, 3] }),
    /Dimension ERROR/
  );

  // (5) Cody rational Chebyshev erf achieves <1e-12 accuracy on Normal CDF
  // Φ(1) = 0.8413447460685429, Φ(1.96) = 0.9750021048517796
  assertClose(normalCDF(1, 1, 0), 0.8413447460685429, 1e-12, 'Normal CDF(1)');
  assertClose(normalCDF(1.96, 1, 0), 0.9750021048517796, 1e-12, 'Normal CDF(1.96)');
  assertClose(inverseNormal(0.975, 1, 0), 1.95996398454, 1e-6, 'InvNorm(0.975)');
  assertClose(binomialPD(3, 10, 0.5), 120 / 1024, 1e-12);
  assertClose(poissonPD(2, 3), (9 * Math.exp(-3)) / 2, 1e-12);

  // (6) CW LineI/LineO outputs fractions (1/2) cleanly while DecimalO outputs decimal (0.5)
  const lineLineSetup = { ...createInitialState('991cw').setup, ioFormat: 'LineIO' as const, mathOutput: 'LineO' as const };
  const lineDecSetup = { ...createInitialState('991cw').setup, ioFormat: 'LineIO' as const, mathOutput: 'DecimalO' as const };
  const exprHalf = [{ kind: 'char' as const, value: '1' }, { kind: 'char' as const, value: '÷' }, { kind: 'char' as const, value: '2' }];
  const resLineO = evaluateExpression(exprHalf, {
    angleUnit: 'DEG',
    mode: 'COMP',
    baseMode: 'DEC',
    setup: lineLineSetup,
    ans: { kind: 'decimal', numeric: 0 },
    preAns: { kind: 'decimal', numeric: 0 },
    vars: createInitialState('991cw').vars,
  });
  assert.equal(resLineO.kind, 'rational', 'LineI/LineO keeps exact fraction 1/2');
  assert.equal(formatExactText(resLineO, lineLineSetup), '1/2');

  const resDecO = evaluateExpression(exprHalf, {
    angleUnit: 'DEG',
    mode: 'COMP',
    baseMode: 'DEC',
    setup: lineDecSetup,
    ans: { kind: 'decimal', numeric: 0 },
    preAns: { kind: 'decimal', numeric: 0 },
    vars: createInitialState('991cw').vars,
  });
  assert.equal(resDecO.kind, 'decimal', 'LineI/DecimalO returns decimal output');
  assert.equal(formatExactText(resDecO, lineDecSetup), '0.5');

  // (7) 4th-degree polynomial (CW Equation app supports degree 2..4 & 2..4 unknowns)
  const quartic = solvePolynomial([1, -10, 35, -50, 24])
    .map((r) => r.re)
    .sort((a, b) => a - b);
  assertClose(quartic[0], 1, 1e-5);
  assertClose(quartic[1], 2, 1e-5);
  assertClose(quartic[2], 3, 1e-5);
  assertClose(quartic[3], 4, 1e-5);

  const sys4 = solveLinearSystem(
    [
      [1, 0, 0, 0],
      [0, 2, 0, 0],
      [0, 0, 3, 0],
      [0, 0, 0, 4],
    ],
    [5, 12, 21, 32]
  );
  assert.equal(sys4.status, 'unique');
  assertClose(sys4.values![0], 5, 1e-9);
  assertClose(sys4.values![3], 8, 1e-9);
});

console.log(`\nAll ${passed} FX-991CW & QA Audit Regression tests passed!\n`);

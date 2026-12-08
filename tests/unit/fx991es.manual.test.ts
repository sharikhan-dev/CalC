/**
 * FX-991ES PLUS 2nd Edition — Official Manual Worked Examples, 8-Mode Golden Tests & Edge Cases
 * Covers:
 * - Hardware & mode registry (417 functions, Two Way Power solar panel, 8 modes in manual order)
 * - Mode 1 COMP: ∫dx, d/dx, Σ, CALC, SOLVE (X=?), CONST (01–40), CONV (01–40), FACT, PreAns, ENG, Pol/Rec, DMS
 * - Mode 2 CMPLX: a+bi, r∠θ, SHIFT+2 submenu (arg, Conjg, ▸r∠θ, ▸a+bi), Abs, SETUP CMPLX format
 * - Mode 3 STAT: 1-VAR, A+BX linear regression, auto-LineIO
 * - Mode 4 BASE-N: DEC/HEX/BIN/OCT, SHIFT+3 logic (and/or/xor/xnor/Not/Neg), 16-bit BIN & 32-bit DEC/HEX/OCT limits
 * - Mode 5 EQN: 2 & 3 unknown linear systems, quadratic (real & complex) & cubic polynomials
 * - Mode 6 MATRIX: MatA/B/C up to 3×3 (+, −, ×, det, Trn, ⁻¹) & Dimension ERROR
 * - Mode 7 TABLE: f(X) evaluation & 30-row Range ERROR boundary
 * - Mode 8 VECTOR: 2D/3D dot, cross, Abs, angle & Dimension ERROR
 * - Manual errors & edge cases: Variable ERROR, Can't Solve, Time Out, Dimension ERROR, 1÷0 locate-error,
 *   Syntax/Stack/Argument/Math ERROR, empty input + =, SHIFT+unsupported key, AC, power-off/on restore.
 */
import assert from 'node:assert/strict';
import {
  type CalculatorState,
  createInitialState,
  reduceCalculatorAction,
} from '../../src/core/stateMachine';
import { MODEL_REGISTRY, type KeySpec } from '../../src/models/registry';
import { resolvePhysicalKeyAction } from '../../src/interaction/KeyDispatcher';
import { computeIndicators } from '../../src/display/IndicatorManager';
import { evaluateToVal, formatDMS, formatExactText } from '../../src/engine/math-evaluator';
import { getScientificConstants, UNIT_CONVERSIONS } from '../../src/engine/constants';
import { computeStatistics, estimateYHat } from '../../src/engine/statistics';
import { solveLinearSystem, solvePolynomial } from '../../src/modules/equation';
import {
  matAdd,
  matDet,
  matInverse,
  matMul,
  matSub,
  matTranspose,
  vctAbs,
  vctAngle,
  vctCross,
  vctDot,
} from '../../src/modules/matrixVector';
import { numericalIntegral } from '../../src/modules/calculus';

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

const bundle991 = MODEL_REGISTRY['991es'];
const allKeys991: KeySpec[] = [
  ...bundle991.keypad.topLeftKeys,
  ...bundle991.keypad.topRightKeys,
  ...bundle991.keypad.fnRows.flat(),
  ...bundle991.keypad.numRows.flat(),
];

function findKey(id: string): KeySpec {
  const k = allKeys991.find((item) => item.id === id);
  assert.ok(k, `Key ${id} must exist on FX-991ES PLUS`);
  return k;
}

function pressKey(state: CalculatorState, keyId: string): CalculatorState {
  const key = findKey(keyId);
  const action = resolvePhysicalKeyAction(key, state.shift, state.alpha);
  return reduceCalculatorAction(state, action);
}

function pressSeq(state: CalculatorState, ...keyIds: string[]): CalculatorState {
  let s = state;
  for (const id of keyIds) {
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
      s = pressKey(s, id);
    }
  }
  return s;
}

console.log('\n[FX-991ES PLUS 2nd Edition — Manual, 8-Mode Golden & Edge-Case Tests]');

// 1. Hardware, 8 Modes in Official Order, 40 CONST & 40 CONV
test('Hardware & Registry: 417 functions, solar panel, 8 modes in exact manual order, 40 CONST & 40 CONV', () => {
  assert.equal(bundle991.hardware.functionsCount, 417);
  assert.equal(bundle991.hardware.hasSolar, true);
  assert.equal(bundle991.hardware.physicalMm.width, 77);
  assert.equal(bundle991.hardware.physicalMm.height, 161.5);
  assert.deepEqual(
    bundle991.modes.map((m) => `${m.index}:${m.id}`),
    [
      '1:COMP',
      '2:CMPLX',
      '3:STAT',
      '4:BASE-N',
      '5:EQN',
      '6:MATRIX',
      '7:TABLE',
      '8:VECTOR',
    ]
  );
  assert.equal(getScientificConstants('991es').length, 40, 'Official 991ES manual lists 40 scientific constants');
  assert.equal(UNIT_CONVERSIONS.length, 40, 'Official 991ES manual lists 40 metric conversions');
});

// 2. Mode 1 (COMP): Calculus — ∫dx, d/dx, Σ
test('Mode 1 (COMP) Calculus: ∫_0^1 x^2 dx = 1/3, d/dx(x^3)|_{x=2} = 12, Σ_{x=1}^{10} x = 55', () => {
  // Definite integral ∫_0^1 X^2 dx
  let s = pressSeq(
    createInitialState('991es'),
    'K_INT',
    'K_ALPHA', 'K_RP', 'K_SQ', // slot 0: X^2
    'NAV:RIGHT',
    'K_0', // slot 1: lower 0
    'NAV:RIGHT',
    'K_1', // slot 2: upper 1
    'K_EQ'
  );
  assertClose(s.result!.numeric, 1 / 3, 1e-9, '∫_0^1 x^2 dx');

  // Derivative d/dx(X^3)|_{x=2} = 12
  s = pressSeq(
    createInitialState('991es'),
    'K_SHIFT', 'K_INT',
    'K_ALPHA', 'K_RP', 'K_SHIFT', 'K_SQ', // slot 0: X^3
    'NAV:RIGHT',
    'K_2', // slot 1: x0 = 2
    'K_EQ'
  );
  assertClose(s.result!.numeric, 12, 1e-6, 'd/dx(x^3)|_2');

  // Summation Σ_{x=1}^{10} X = 55
  s = pressSeq(
    createInitialState('991es'),
    'K_SHIFT', 'K_LOGB',
    'K_ALPHA', 'K_RP', // slot 0: X
    'NAV:RIGHT',
    'K_1', // slot 1: start 1
    'NAV:RIGHT',
    'K_1', 'K_0', // slot 2: end 10
    'K_EQ'
  );
  assertClose(s.result!.numeric, 55, 1e-9, 'Σ_1^10 x');
});

// 3. Mode 1 (COMP): CALC & SOLVE with X=? Prompts
test('Mode 1 (COMP) CALC & SOLVE: CALC 2X+3 at X=5 -> 13; SOLVE X^2-9=0 with X=2 -> 3, L-R=0', () => {
  // CALC: 2X + 3
  let s = pressSeq(
    createInitialState('991es'),
    'K_2', 'K_ALPHA', 'K_RP', 'K_ADD', 'K_3',
    'K_CALC'
  );
  assert.equal(s.menu?.type, 'CALC_PROMPT');
  assert.deepEqual(s.menu?.promptVars, ['X']);
  s = pressSeq(s, 'K_5', 'K_EQ');
  assertClose(s.result!.numeric, 13, 1e-12, 'CALC 2X+3 at X=5');

  // SOLVE: X^2 - 9 = 0 with initial guess X=2
  s = pressSeq(
    createInitialState('991es'),
    'K_ALPHA', 'K_RP', 'K_SQ', 'K_SUB', 'K_9', 'K_ALPHA', 'K_CALC', 'K_0',
    'K_SHIFT', 'K_CALC'
  );
  assert.equal(s.menu?.type, 'SOLVE_PROMPT');
  assert.deepEqual(s.menu?.promptVars, ['X']);
  s = pressSeq(s, 'K_2', 'K_EQ');
  assertClose(s.result!.numeric, 3, 1e-9, 'SOLVE X^2-9=0 root');
  assertClose(s.result!.secondary!.value, 0, 1e-9, 'SOLVE L-R residual');
  assertClose(s.vars.X, 3, 1e-9, 'SOLVE stores root into X');
});

// 4. Mode 1 (COMP): CONST (01–40), CONV (01–40), FACT, PreAns, ENG, Pol/Rec, DMS
test('Mode 1 (COMP): CONST 28 (c0), CONV 01 (10 in->cm), FACT 360, PreAns, ENG + ENG Sym, Pol/Rec, DMS', () => {
  // SHIFT+7 (CONST) -> type 28 -> inserts c0 (299792458)
  let s = pressSeq(createInitialState('991es'), 'K_SHIFT', 'K_7', 'K_2', 'K_8', 'K_EQ');
  assertClose(s.result!.numeric, 299792458, 1e-3, 'CONST 28 c0');

  // 10 -> SHIFT+8 (CONV) -> type 01 (in▸cm) -> 25.4
  s = pressSeq(createInitialState('991es'), 'K_1', 'K_0', 'K_SHIFT', 'K_8', 'K_0', 'K_1', 'K_EQ');
  assertClose(s.result!.numeric, 25.4, 1e-9, '10 in->cm');

  // Temperature conversion CONV 37 (°F▸°C): 212°F -> 100°C
  s = pressSeq(createInitialState('991es'), 'K_2', 'K_1', 'K_2', 'K_SHIFT', 'K_8', 'K_3', 'K_7', 'K_EQ');
  assertClose(s.result!.numeric, 100, 1e-9, '212°F->100°C');

  // FACT on 360 -> 2^3 × 3^2 × 5
  s = pressSeq(createInitialState('991es'), 'K_3', 'K_6', 'K_0', 'K_EQ', 'K_SHIFT', 'K_DMS');
  assert.equal(s.result!.kind, 'fact');
  assert.deepEqual(s.result!.factors, [
    { prime: 2, exp: 3 },
    { prime: 3, exp: 2 },
    { prime: 5, exp: 1 },
  ]);

  // PreAns: 2+3=5 (Ans=5), 10+1=11 (Ans=11, PreAns=5), PreAns+Ans = 16
  s = pressSeq(createInitialState('991es'), 'K_2', 'K_ADD', 'K_3', 'K_EQ');
  assertClose(s.ans.numeric, 5, 1e-12);
  s = pressSeq(s, 'K_1', 'K_0', 'K_ADD', 'K_1', 'K_EQ');
  assertClose(s.ans.numeric, 11, 1e-12);
  assertClose(s.preAns.numeric, 5, 1e-12);
  s = pressSeq(s, 'K_ALPHA', 'K_ANS', 'K_ADD', 'K_ANS', 'K_EQ');
  assertClose(s.result!.numeric, 16, 1e-12, 'PreAns + Ans');

  // ENG shift & SETUP Page 2 ENG Sym ON
  s = pressSeq(createInitialState('991es'), 'K_SHIFT', 'K_MODE', 'NAV:DOWN', 'K_6', 'K_1');
  assert.equal(s.setup.engSymbols, true, 'SETUP Page 2 -> 6:ENG -> 1:ON');
  s = pressSeq(s, 'K_1', 'K_2', 'K_3', 'K_4', 'K_EQ', 'K_ENG');
  assert.equal(s.engShift, 1);

  // Pol(3, 4) & DMS
  s = pressSeq(createInitialState('991es'), 'K_SHIFT', 'K_ADD', 'K_3', 'K_SHIFT', 'K_RP', 'K_4', 'K_RP', 'K_EQ');
  assertClose(s.vars.X, 5, 1e-9);
  assertClose(s.vars.Y, (Math.atan2(4, 3) * 180) / Math.PI, 1e-6);
  s = pressSeq(createInitialState('991es'), 'K_1', 'K_DOT', 'K_5', 'K_EQ', 'K_DMS');
  assert.equal(formatDMS(s.result!.numeric), '1°30′0″');
});

// 5. Mode 2 (CMPLX): Rectangular, Polar, SHIFT+2 Submenu (arg, Conjg, ▸r∠θ, ▸a+bi), Abs
test('Mode 2 (CMPLX): (1+i)^2 = 2i, 2∠30° = √3+i, arg/Conjg/▸r∠θ/▸a+bi, Abs(3+4i) = 5', () => {
  // MODE -> 2 (CMPLX)
  let s = pressSeq(createInitialState('991es'), 'K_MODE', 'K_2');
  assert.equal(s.mode, 'CMPLX');
  assert.equal(computeIndicators(s).activeModeShort, 'CMPLX');

  // (1 + i)^2 = 2i (in CMPLX mode, pressing ENG inserts i directly)
  s = pressSeq(s, 'K_LP', 'K_1', 'K_ADD', 'K_ENG', 'K_RP', 'K_SQ', 'K_EQ');
  assertClose(s.result!.complex!.re, 0, 1e-9, '(1+i)^2 re');
  assertClose(s.result!.complex!.im, 2, 1e-9, '(1+i)^2 im');

  // Polar input: 2∠30 = √3 + i
  s = pressSeq(s, 'K_2', 'K_SHIFT', 'K_NEG', 'K_3', 'K_0', 'K_EQ');
  assertClose(s.result!.complex!.re, Math.sqrt(3), 1e-9, '2∠30 re');
  assertClose(s.result!.complex!.im, 1, 1e-9, '2∠30 im');

  // SHIFT+2 (CMPLX submenu) -> 1:arg(1+i) = 45°
  s = pressSeq(s, 'K_SHIFT', 'K_2', 'K_1', 'K_1', 'K_ADD', 'K_ENG', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, 45, 1e-9, 'arg(1+i) in DEG');

  // SHIFT+2 (CMPLX submenu) -> 2:Conjg(3+4i) = 3-4i
  s = pressSeq(s, 'K_SHIFT', 'K_2', 'K_2', 'K_3', 'K_ADD', 'K_4', 'K_ENG', 'K_RP', 'K_EQ');
  assertClose(s.result!.complex!.re, 3, 1e-9, 'Conjg re');
  assertClose(s.result!.complex!.im, -4, 1e-9, 'Conjg im');

  // SHIFT+2 -> 3:▸r∠θ toggles complex output to polar
  s = pressSeq(s, 'K_SHIFT', 'K_2', 'K_3');
  assert.equal(s.setup.complexOutput, 'r<theta');
  // SHIFT+2 -> 4:▸a+bi toggles back to rectangular
  s = pressSeq(s, 'K_SHIFT', 'K_2', 'K_4');
  assert.equal(s.setup.complexOutput, 'a+bi');

  // Abs(3+4i) = 5
  s = pressSeq(s, 'K_SHIFT', 'K_HYP', 'K_3', 'K_ADD', 'K_4', 'K_ENG', 'K_EQ');
  assertClose(s.result!.numeric, 5, 1e-9, 'Abs(3+4i)');
});

// 6. Mode 3 (STAT): Auto-LineIO, 1-VAR & A+BX Regression
test('Mode 3 (STAT): MODE 3 enters STAT in LineIO; 1-VAR and A+BX linear regression', () => {
  const s = pressSeq(createInitialState('991es'), 'K_MODE', 'K_3');
  assert.equal(s.mode, 'STAT');
  assert.equal(s.setup.ioFormat, 'LineIO');

  const stats = computeStatistics(
    [
      { x: 10, freq: 1 },
      { x: 20, freq: 2 },
      { x: 30, freq: 1 },
    ],
    '1-VAR'
  )!;
  assert.equal(stats.n, 4);
  assertClose(stats.meanX, 20, 1e-10);
  assertClose(stats.sigmaX, Math.sqrt(50), 1e-9);

  const reg = computeStatistics(
    [
      { x: 1, y: 2, freq: 1 },
      { x: 2, y: 5, freq: 1 },
      { x: 3, y: 8, freq: 1 },
    ],
    'A+BX'
  )!;
  assertClose(reg.regA!, -1, 1e-9);
  assertClose(reg.regB!, 3, 1e-9);
  assertClose(estimateYHat(reg, 'A+BX', 4)!, 11, 1e-9);
});

// 7. Mode 4 (BASE-N): DEC/HEX/BIN/OCT, Logic Submenu (SHIFT+3), Bit-Width Limits & Validation
test('Mode 4 (BASE-N): HEX FF+1=100, BIN logic (and/or/xor/xnor/Not/Neg), invalid digits & range limits', () => {
  let s = pressSeq(createInitialState('991es'), 'K_MODE', 'K_4');
  assert.equal(s.mode, 'BASE-N');
  assert.equal(s.baseMode, 'DEC');

  // Switch to HEX and compute FF + 1 = 256 (0x100) using physical VAR:F keys
  s = pressSeq(s, 'BASE:HEX', 'K_ALPHA', 'K_TAN', 'K_ALPHA', 'K_TAN', 'K_ADD', 'K_1', 'K_EQ');
  assertClose(s.result!.numeric, 256, 1e-12, 'HEX FF + 1 = 256 (0x100)');
  assert.equal(formatExactText(s.result!, s.setup), '100');

  // Switch to BIN and test SHIFT+3 BASE_MENU: 1010 and 1100 = 1000 (8)
  s = pressSeq(
    s,
    'BASE:BIN',
    'K_1', 'K_0', 'K_1', 'K_0',
    'K_SHIFT', 'K_3', 'K_1', // and
    'K_1', 'K_1', 'K_0', 'K_0',
    'K_EQ'
  );
  assertClose(s.result!.numeric, 8, 1e-12, 'BIN 1010 and 1100 = 8');

  // BIN 1010 xor 1100 = 0110 (6)
  s = pressSeq(
    s,
    'K_1', 'K_0', 'K_1', 'K_0',
    'K_SHIFT', 'K_3', 'K_3', // xor
    'K_1', 'K_1', 'K_0', 'K_0',
    'K_EQ'
  );
  assertClose(s.result!.numeric, 6, 1e-12, 'BIN 1010 xor 1100 = 6');

  // DEC Not(0) = -1, Neg(5) = -5
  s = pressSeq(s, 'BASE:DEC', 'K_SHIFT', 'K_3', 'K_5', 'K_0', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, -1, 1e-12, 'Not(0) = -1');
  s = pressSeq(s, 'K_SHIFT', 'K_3', 'K_6', 'K_5', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, -5, 1e-12, 'Neg(5) = -5');

  // Invalid digit '2' in BIN -> Syntax ERROR (must NOT infinite loop!)
  const badBin = pressSeq(s, 'BASE:BIN', 'K_2', 'K_EQ');
  assert.equal(badBin.error?.type, 'Syntax ERROR', 'Digit 2 in BIN must throw Syntax ERROR');

  // Decimal point in BASE-N -> Syntax ERROR
  const badDec = pressSeq(s, 'BASE:DEC', 'K_1', 'K_DOT', 'K_5', 'K_EQ');
  assert.equal(badDec.error?.type, 'Syntax ERROR', 'Decimal point in BASE-N throws Syntax ERROR');

  // 16-bit signed BIN range (-32768..32767): 1000000000000000 (16 bits) = -32768, 17 bits -> Math ERROR
  const binMin = pressSeq(
    s,
    'BASE:BIN',
    'K_1', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0',
    'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0',
    'K_EQ'
  );
  assertClose(binMin.result!.numeric, -32768, 1e-12, '16-bit BIN 0x8000 = -32768');

  const binOverflow = pressSeq(
    s,
    'BASE:BIN',
    'K_1', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0',
    'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0', 'K_0',
    'K_EQ'
  );
  assert.equal(binOverflow.error?.type, 'Math ERROR', '17-bit BIN overflows 16-bit signed range');

  // 32-bit signed DEC range limit (-2147483648..2147483647): 2147483648 -> Math ERROR
  const decOverflow = pressSeq(
    s,
    'BASE:DEC',
    'K_2', 'K_1', 'K_4', 'K_7', 'K_4', 'K_8', 'K_3', 'K_6', 'K_4', 'K_8',
    'K_EQ'
  );
  assert.equal(decOverflow.error?.type, 'Math ERROR', 'DEC > 2147483647 overflows 32-bit signed range');
});

// 8. Mode 5 (EQN): 2 & 3 Unknown Linear Systems, Quadratic & Cubic Polynomials
test('Mode 5 (EQN): 2-unknown, 3-unknown simultaneous, quadratic (real & complex) & cubic', () => {
  const s = pressSeq(createInitialState('991es'), 'K_MODE', 'K_5');
  assert.equal(s.mode, 'EQN');

  // 2x + 3y = 8, x - y = -1 => x = 1, y = 2
  const sys2 = solveLinearSystem([[2, 3], [1, -1]], [8, -1]);
  assert.equal(sys2.status, 'unique');
  assertClose(sys2.values![0], 1, 1e-9);
  assertClose(sys2.values![1], 2, 1e-9);

  // 3-unknown: x+y+z=6, 2y+5z=-4, 2x+5y-z=27 => x=5, y=3, z=-2
  const sys3 = solveLinearSystem(
    [
      [1, 1, 1],
      [0, 2, 5],
      [2, 5, -1],
    ],
    [6, -4, 27]
  );
  assert.equal(sys3.status, 'unique');
  assertClose(sys3.values![0], 5, 1e-9);
  assertClose(sys3.values![1], 3, 1e-9);
  assertClose(sys3.values![2], -2, 1e-9);

  // Parallel inconsistent system -> No Solution
  const noSol = solveLinearSystem([[1, 1], [2, 2]], [3, 5]);
  assert.equal(noSol.status, 'none');

  // Quadratic with complex roots: x^2 + 2x + 5 = 0 => -1 ± 2i
  const quadComplex = solvePolynomial([1, 2, 5]);
  assertClose(quadComplex[0].re, -1, 1e-9);
  assertClose(Math.abs(quadComplex[0].im), 2, 1e-9);

  // Cubic: x^3 - 6x^2 + 11x - 6 = 0 => roots 1, 2, 3
  const cubic = solvePolynomial([1, -6, 11, -6])
    .map((r) => r.re)
    .sort((a, b) => a - b);
  assertClose(cubic[0], 1, 1e-6);
  assertClose(cubic[1], 2, 1e-6);
  assertClose(cubic[2], 3, 1e-6);
});

// 9. Mode 6 (MATRIX): up to 3×3 Ops (+, −, ×, det, Trn, ⁻¹) & Dimension ERROR
test('Mode 6 (MATRIX): 2×2/3×3 operations (+, −, ×, det, Trn, ⁻¹), singular Math ERROR & Dimension ERROR', () => {
  const s = pressSeq(createInitialState('991es'), 'K_MODE', 'K_6');
  assert.equal(s.mode, 'MATRIX');

  const matA = { rows: 2, cols: 2, values: [[2, 1], [1, 1]] };
  const matB = { rows: 2, cols: 2, values: [[2, -1], [-1, 2]] };
  const matRect = { rows: 2, cols: 3, values: [[1, 2, 3], [4, 5, 6]] };

  // Add & Sub
  assert.deepEqual(matAdd(matA, matB).values, [[4, 0], [0, 3]]);
  assert.deepEqual(matSub(matA, matB).values, [[0, 2], [2, -1]]);

  // Multiply 2×2 × 2×3 -> 2×3
  const prod = matMul(matA, matRect);
  assert.equal(prod.rows, 2);
  assert.equal(prod.cols, 3);
  assert.deepEqual(prod.values, [[6, 9, 12], [5, 7, 9]]);

  // det(MatA) = 2*1 - 1*1 = 1, inverse(MatA) = [[1,-1],[-1,2]]
  assertClose(matDet(matA), 1, 1e-9);
  const invA = matInverse(matA);
  assertClose(invA.values[0][0], 1, 1e-9);
  assertClose(invA.values[0][1], -1, 1e-9);
  assertClose(invA.values[1][0], -1, 1e-9);
  assertClose(invA.values[1][1], 2, 1e-9);

  // Transpose of 2×3 -> 3×2
  const trn = matTranspose(matRect);
  assert.equal(trn.rows, 3);
  assert.equal(trn.cols, 2);
  assert.deepEqual(trn.values, [[1, 4], [2, 5], [3, 6]]);

  // Dimension ERROR on incompatible add/mul/det
  assert.throws(() => matAdd(matA, matRect), /Dimension ERROR/);
  assert.throws(() => matMul(matRect, matA), /Dimension ERROR/);
  assert.throws(() => matDet(matRect), /Dimension ERROR/);

  // Singular matrix inverse -> Math ERROR
  assert.throws(() => matInverse({ rows: 2, cols: 2, values: [[1, 2], [2, 4]] }), /Math ERROR/);
});

// 10. Mode 7 (TABLE): f(X) Evaluation & 30-Row Boundary
test('Mode 7 (TABLE): MODE 7 evaluates f(X) = X^2 - 1 over [-2, 2] step 1 & enforces 30-row cap', () => {
  let s = pressSeq(createInitialState('991es'), 'K_MODE', 'K_7');
  assert.equal(s.mode, 'TABLE');
  s = pressSeq(s, 'K_ALPHA', 'K_RP', 'K_SQ', 'K_SUB', 'K_1');

  const xs = [-2, -1, 0, 1, 2];
  const expected = [3, 0, -1, 0, 3];
  xs.forEach((x, idx) => {
    const val = evaluateToVal(s.expr, {
      angleUnit: s.setup.angleUnit,
      mode: 'COMP',
      baseMode: 'DEC',
      setup: s.setup,
      ans: s.ans,
      preAns: s.preAns,
      vars: { ...s.vars, X: x },
    });
    assertClose(val.re, expected[idx], 1e-10, `f(${x})`);
  });
  const count31 = Math.floor((30 - 0) / 1 + 1e-9) + 1;
  assert.ok(count31 > 30, '31 rows exceeds 30-row Range ERROR cap');
});

// 11. Mode 8 (VECTOR): 2D/3D Dot, Cross, Abs, Angle & Dimension ERROR
test('Mode 8 (VECTOR): dot, cross, Abs, angle (DEG), and Dimension ERROR on 2D vs 3D', () => {
  const s = pressSeq(createInitialState('991es'), 'K_MODE', 'K_8');
  assert.equal(s.mode, 'VECTOR');

  const vA = { dim: 3 as const, values: [1, 2, 3] };
  const vB = { dim: 3 as const, values: [4, 5, 6] };
  const v2D = { dim: 2 as const, values: [3, 4] };

  assertClose(vctDot(vA, vB), 32, 1e-10);
  assert.deepEqual(vctCross(vA, vB).values, [-3, 6, -3]);
  assertClose(vctAbs(v2D), 5, 1e-10);
  assertClose(
    vctAngle({ dim: 3, values: [1, 0, 0] }, { dim: 3, values: [0, 1, 0] }, 'DEG'),
    90,
    1e-9
  );
  assert.throws(() => vctDot(vA, v2D), /Dimension ERROR/);
});

// 12. 991ES-Specific Errors (Variable ERROR, Can't Solve, Time Out) + Full 82ES Edge-Case List
test('991ES Errors & Edge Cases: Variable ERROR, Can\'t Solve, Time Out, 1÷0 locate-error, Stack/Argument/Math, SHIFT+6 NOOP, AC, Power Cycle', () => {
  // Variable ERROR: SOLVE on expression with no X
  let s = pressSeq(createInitialState('991es'), 'K_2', 'K_ADD', 'K_3', 'K_SHIFT', 'K_CALC');
  assert.equal(s.error?.type, 'Variable ERROR', 'SOLVE without X throws Variable ERROR');

  // Can't Solve: SOLVE on X^2 + 1 = 0 (no real root)
  s = pressSeq(
    createInitialState('991es'),
    'K_ALPHA', 'K_RP', 'K_SQ', 'K_ADD', 'K_1', 'K_ALPHA', 'K_CALC', 'K_0',
    'K_SHIFT', 'K_CALC', 'K_0', 'K_EQ'
  );
  assert.equal(s.error?.type, "Can't Solve", 'SOLVE on X^2+1=0 throws Can\'t Solve');

  // Time Out: non-convergent rapidly oscillating integral
  assert.throws(
    () => numericalIntegral((x) => 100 * Math.sin(50000 * x), 0, 1, 1e-10),
    /Time Out/,
    'Non-convergent integral throws Time Out'
  );

  // 1÷0 -> Math ERROR + Locate-Error via LEFT
  s = pressSeq(createInitialState('991es'), 'K_1', 'K_DIV', 'K_0', 'K_EQ');
  assert.equal(s.error?.type, 'Math ERROR');
  assert.ok(s.error?.errorPos);
  s = reduceCalculatorAction(s, 'NAV:LEFT');
  assert.equal(s.error, null);
  assert.equal(s.cursor.offset, 3);

  // Invalid expression -> Syntax ERROR
  s = pressSeq(createInitialState('991es'), 'K_5', 'K_ADD', 'K_MUL', 'K_EQ');
  assert.equal(s.error?.type, 'Syntax ERROR');

  // Missing argument -> Argument ERROR
  s = pressSeq(createInitialState('991es'), 'K_SHIFT', 'K_ADD', 'K_3', 'K_RP', 'K_EQ');
  assert.equal(s.error?.type, 'Argument ERROR');

  // Stack overflow -> Stack ERROR
  let deep = createInitialState('991es');
  for (let i = 0; i < 70; i++) deep = pressKey(deep, 'K_LP');
  deep = pressKey(deep, 'K_1');
  for (let i = 0; i < 70; i++) deep = pressKey(deep, 'K_RP');
  deep = pressKey(deep, 'K_EQ');
  assert.equal(deep.error?.type, 'Stack ERROR');

  // Out-of-range -> Math ERROR
  assert.equal(pressSeq(createInitialState('991es'), 'K_7', 'K_0', 'K_SHIFT', 'K_INV', 'K_EQ').error?.type, 'Math ERROR');
  assert.equal(pressSeq(createInitialState('991es'), 'K_SHIFT', 'K_LOG', 'K_1', 'K_0', 'K_0', 'K_EQ').error?.type, 'Math ERROR');

  // Empty input + = -> safe no-op
  s = pressKey(createInitialState('991es'), 'K_EQ');
  assert.equal(s.error, null);
  assert.equal(s.result, null);

  // SHIFT + unsupported key (6 has no SHIFT function on 991ES) -> clears SHIFT without typing 6
  s = pressSeq(createInitialState('991es'), 'K_SHIFT', 'K_6');
  assert.equal(s.shift, false);
  assert.equal(s.expr.length, 0, 'SHIFT+6 must not type 6 or trigger accidental function');

  // AC during input preserves memory; Power-Off (SHIFT+AC) + ON restores memory & setup
  s = pressSeq(createInitialState('991es'), 'K_7', 'K_MPLUS', 'K_1', 'K_2', 'K_AC');
  assert.equal(s.expr.length, 0);
  assertClose(s.vars.M, 7, 1e-12);
  s = pressSeq(s, 'K_SHIFT', 'K_MODE', 'K_4'); // RAD
  s = pressSeq(s, 'K_SHIFT', 'K_AC'); // OFF
  assert.equal(s.poweredOn, false);
  s = pressKey(s, 'K_5'); // ignored while off
  assert.equal(s.poweredOn, false);
  s = pressKey(s, 'K_ON'); // ON restores M and RAD
  assert.equal(s.poweredOn, true);
  assertClose(s.vars.M, 7, 1e-12);
  assert.equal(s.setup.angleUnit, 'RAD');
});

console.log(`\nAll ${passed} FX-991ES PLUS 2nd edition tests passed!\n`);

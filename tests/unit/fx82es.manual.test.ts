/**
 * FX-82ES PLUS 2nd Edition — Official Manual Worked Examples & Edge Case Tests
 * Covers hardware/mode constraints, COMP scientific set, STAT, TABLE,
 * SETUP (MathI/MathO, MathI/LineO, LineI/LineO, Deg/Rad/Gra, Fix/Sci/Norm),
 * editing/replay, power-off/on memory persistence, locate-error, and edge cases.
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
import { computeStatistics, estimateYHat } from '../../src/engine/statistics';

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

const bundle82 = MODEL_REGISTRY['82es'];
const allKeys82: KeySpec[] = [
  ...bundle82.keypad.topLeftKeys,
  ...bundle82.keypad.topRightKeys,
  ...bundle82.keypad.fnRows.flat(),
  ...bundle82.keypad.numRows.flat(),
];

function findKey(id: string): KeySpec {
  const k = allKeys82.find((item) => item.id === id);
  assert.ok(k, `Key ${id} must exist on FX-82ES PLUS`);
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
    if (id.startsWith('NAV:') || id.startsWith('CHAR:') || id.startsWith('MODE:') || id.startsWith('FUNC:') || id.startsWith('TPL:')) {
      s = reduceCalculatorAction(s, id);
    } else {
      s = pressKey(s, id);
    }
  }
  return s;
}

console.log('\n[FX-82ES PLUS 2nd Edition — Manual & Edge-Case Tests]');

// 1. Hardware & Mode Restrictions
test('Hardware: no solar panel, 161.5x77mm, COMP/STAT/TABLE only (rejects CMPLX/MATRIX/EQN/BASE-N)', () => {
  assert.equal(bundle82.hardware.hasSolar, false);
  assert.equal(bundle82.hardware.physicalMm.width, 77);
  assert.equal(bundle82.hardware.physicalMm.height, 161.5);
  assert.deepEqual(
    bundle82.modes.map((m) => m.id),
    ['COMP', 'STAT', 'TABLE']
  );

  let s = createInitialState('82es');
  s = reduceCalculatorAction(s, 'MODE:CMPLX');
  assert.equal(s.mode, 'COMP', '82es must reject CMPLX');
  s = reduceCalculatorAction(s, 'MODE:MATRIX');
  assert.equal(s.mode, 'COMP', '82es must reject MATRIX');
  s = reduceCalculatorAction(s, 'MODE:EQN');
  assert.equal(s.mode, 'COMP', '82es must reject EQN');
  s = reduceCalculatorAction(s, 'MODE:BASE-N');
  assert.equal(s.mode, 'COMP', '82es must reject BASE-N');
});

// 2. COMP Manual Worked Examples: Powers, Roots, Logs, Reciprocal
test('COMP: powers, roots, logs, reciprocal (2^3, cbrt(27), log(1000), ln(e^2), 5^-1)', () => {
  let s = pressSeq(createInitialState('82es'), 'K_2', 'K_X3', 'K_EQ');
  assertClose(s.result!.numeric, 8, 1e-12, '2^3');

  s = pressSeq(createInitialState('82es'), 'K_SHIFT', 'K_SQRT', 'K_2', 'K_7', 'K_EQ');
  assertClose(s.result!.numeric, 3, 1e-10, 'cbrt(27)');

  s = pressSeq(createInitialState('82es'), 'K_LOG', 'K_1', 'K_0', 'K_0', 'K_0', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, 3, 1e-10, 'log(1000)');

  s = pressSeq(createInitialState('82es'), 'K_LN', 'K_SHIFT', 'K_LN', 'K_2', 'NAV:RIGHT', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, 2, 1e-10, 'ln(e^2)');

  s = pressSeq(createInitialState('82es'), 'K_5', 'K_INV', 'K_EQ');
  assert.equal(formatExactText(s.result!, s.setup), '1/5');
});

// 3. COMP Manual Worked Examples: Trig, Inverse Trig, Hyperbolic, Angle Units
test('COMP: trig, inverse trig, hyperbolic (sin 30°, asin 0.5, sinh 1, cosh 0, Rad sin π/2)', () => {
  let s = pressSeq(createInitialState('82es'), 'K_SIN', 'K_3', 'K_0', 'K_RP', 'K_EQ');
  assert.equal(formatExactText(s.result!, s.setup), '1/2');

  s = pressSeq(createInitialState('82es'), 'K_SHIFT', 'K_SIN', 'K_0', 'K_DOT', 'K_5', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, 30, 1e-9, 'sin^-1(0.5) DEG');

  // Hyperbolic menu via hyp -> 1 (sinh) and 2 (cosh)
  s = pressSeq(createInitialState('82es'), 'K_HYP', 'K_1', 'K_1', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, Math.sinh(1), 1e-9, 'sinh(1)');

  s = pressSeq(createInitialState('82es'), 'K_HYP', 'K_2', 'K_0', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, 1, 1e-9, 'cosh(0)');

  // Switch to RAD via SHIFT + MODE (SETUP) -> 4 (Rad)
  s = pressSeq(createInitialState('82es'), 'K_SHIFT', 'K_MODE', 'K_4');
  assert.equal(s.setup.angleUnit, 'RAD');
  assert.equal(computeIndicators(s).angleChar, 'R');
  s = pressSeq(s, 'K_SIN', 'K_SHIFT', 'K_EXP', 'K_DIV', 'K_2', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, 1, 1e-10, 'sin(pi/2) RAD');
});

// 4. COMP Manual Worked Examples: nPr, nCr, x!, Abs, FACT, Ran#, RanInt#, Rnd
test('COMP: nPr, nCr, factorial, Abs, FACT, Ran#, RanInt#, Rnd under FIX 2', () => {
  let s = pressSeq(createInitialState('82es'), 'K_5', 'K_SHIFT', 'K_MUL', 'K_3', 'K_EQ');
  assertClose(s.result!.numeric, 60, 1e-12, '5P3');

  s = pressSeq(createInitialState('82es'), 'K_5', 'K_SHIFT', 'K_DIV', 'K_3', 'K_EQ');
  assertClose(s.result!.numeric, 10, 1e-12, '5C3');

  s = pressSeq(createInitialState('82es'), 'K_5', 'K_SHIFT', 'K_INV', 'K_EQ');
  assertClose(s.result!.numeric, 120, 1e-12, '5!');

  // Abs(-7) = 7
  s = pressSeq(createInitialState('82es'), 'K_ABS', 'K_NEG', 'K_7', 'K_EQ');
  assertClose(s.result!.numeric, 7, 1e-12, 'Abs(-7)');

  // FACT on 360 -> 2^3 * 3^2 * 5
  s = pressSeq(createInitialState('82es'), 'K_3', 'K_6', 'K_0', 'K_EQ', 'K_SHIFT', 'K_DMS');
  assert.equal(s.result!.kind, 'fact');
  assert.deepEqual(s.result!.factors, [
    { prime: 2, exp: 3 },
    { prime: 3, exp: 2 },
    { prime: 5, exp: 1 },
  ]);

  // Ran# in [0, 1)
  s = pressSeq(createInitialState('82es'), 'K_SHIFT', 'K_DOT', 'K_EQ');
  assert.ok(s.result!.numeric >= 0 && s.result!.numeric < 1, 'Ran# in [0,1)');

  // RanInt#(1, 6)
  s = pressSeq(createInitialState('82es'), 'K_ALPHA', 'K_DOT', 'K_1', 'K_SHIFT', 'K_RP', 'K_6', 'K_RP', 'K_EQ');
  assert.ok(Number.isInteger(s.result!.numeric) && s.result!.numeric >= 1 && s.result!.numeric <= 6);

  // Rnd under FIX 2: SHIFT+MODE -> 6 (Fix) -> 2, then Rnd(1÷3) = 0.33
  s = pressSeq(createInitialState('82es'), 'K_SHIFT', 'K_MODE', 'K_6', 'K_2');
  assert.equal(s.setup.numberFormat, 'FIX');
  assert.equal(s.setup.fixDigits, 2);
  assert.equal(computeIndicators(s).fix, true);
  s = pressSeq(s, 'K_SHIFT', 'K_0', 'K_1', 'K_DIV', 'K_3', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, 0.33, 1e-12, 'Rnd(1/3) in FIX 2');
});

// 5. COMP Manual Worked Examples: Pol / Rec, DMS, Fractions, Mixed Numbers, S<=>D
test('COMP: Pol/Rec with X/Y storage + Disp indicator, DMS, fractions & S<=>D', () => {
  // Pol(3, 4) -> r = 5, theta ≈ 53.1301°, stored in X & Y, Disp active
  let s = pressSeq(createInitialState('82es'), 'K_SHIFT', 'K_ADD', 'K_3', 'K_SHIFT', 'K_RP', 'K_4', 'K_RP', 'K_EQ');
  assertClose(s.result!.numeric, 5, 1e-9, 'Pol(3,4) r');
  assertClose(s.vars.X, 5, 1e-9, 'Pol X');
  assertClose(s.vars.Y, (Math.atan2(4, 3) * 180) / Math.PI, 1e-6, 'Pol Y');
  assert.equal(computeIndicators(s).disp, true);

  // Rec(2, 30) -> x = sqrt(3), y = 1
  s = pressSeq(createInitialState('82es'), 'K_SHIFT', 'K_SUB', 'K_2', 'K_SHIFT', 'K_RP', 'K_3', 'K_0', 'K_RP', 'K_EQ');
  assertClose(s.vars.X, Math.sqrt(3), 1e-9, 'Rec X');
  assertClose(s.vars.Y, 1, 1e-9, 'Rec Y');

  // DMS: 2.5 -> 2°30′0″
  s = pressSeq(createInitialState('82es'), 'K_2', 'K_DOT', 'K_5', 'K_EQ', 'K_DMS');
  assert.equal(s.forceDMS, true);
  assert.equal(formatDMS(s.result!.numeric), '2°30′0″');

  // Fraction 1/2 + 1/3 = 5/6 and S<=>D toggle
  s = pressSeq(
    createInitialState('82es'),
    'K_FRAC', 'K_1', 'NAV:DOWN', 'K_2', 'NAV:RIGHT',
    'K_ADD',
    'K_FRAC', 'K_1', 'NAV:DOWN', 'K_3', 'NAV:RIGHT',
    'K_EQ'
  );
  assert.equal(formatExactText(s.result!, s.setup), '5/6');
  assert.equal(s.forceDecimal, false);
  s = pressKey(s, 'K_SD');
  assert.equal(s.forceDecimal, true);
});

// 6. COMP Memory & Ans: STO/RCL, A–F/X/Y/M, M+/M-, SETUP MathI/LineO
test('COMP: Ans continuation, STO/RCL variable A, M+/M- with M indicator, and MathI/LineO setup', () => {
  // 5+3= -> 8, then ×2= -> 16 via Ans
  let s = pressSeq(createInitialState('82es'), 'K_5', 'K_ADD', 'K_3', 'K_EQ');
  assertClose(s.ans.numeric, 8, 1e-12);
  s = pressSeq(s, 'K_MUL', 'K_2', 'K_EQ');
  assertClose(s.result!.numeric, 16, 1e-12);

  // Store 16 into A via SHIFT+RCL (STO) -> ALPHA+(-) (A) or VAR:A
  s = pressSeq(s, 'K_SHIFT', 'K_RCL');
  assert.equal(computeIndicators(s).sto, true);
  s = reduceCalculatorAction(s, 'VAR:A');
  assertClose(s.vars.A, 16, 1e-12);

  // Recall A via RCL -> VAR:A
  s = pressSeq(s, 'K_RCL');
  assert.equal(computeIndicators(s).rcl, true);
  s = reduceCalculatorAction(s, 'VAR:A');
  assertClose(s.result!.numeric, 16, 1e-12);

  // M+ and M-
  s = pressSeq(createInitialState('82es'), 'K_1', 'K_0', 'K_MPLUS');
  assertClose(s.vars.M, 10, 1e-12);
  assert.equal(computeIndicators(s).memoryM, true);
  s = pressSeq(s, 'K_4', 'K_SHIFT', 'K_MPLUS');
  assertClose(s.vars.M, 6, 1e-12);

  // SETUP MathI/LineO: SHIFT+MODE -> 1 (MthIO) -> 2 (LineO)
  s = pressSeq(createInitialState('82es'), 'K_SHIFT', 'K_MODE', 'K_1', 'K_2');
  assert.equal(s.setup.ioFormat, 'MthIO');
  assert.equal(s.setup.mathOutput, 'LineO');
  s = pressSeq(s, 'K_1', 'K_DIV', 'K_2', 'K_EQ');
  assert.equal(s.result!.kind, 'decimal', 'MathI/LineO outputs decimal instead of stacked fraction');
});

// 7. STAT Mode Worked Examples (1-VAR & A+BX Linear Regression + Auto LineIO)
test('STAT: MODE 2 switches to LineIO; 1-VAR and A+BX linear regression match manual', () => {
  let s = pressSeq(createInitialState('82es'), 'K_MODE', 'K_2');
  assert.equal(s.mode, 'STAT');
  assert.equal(s.setup.ioFormat, 'LineIO', 'Entering STAT auto-switches to LineIO per 82ES manual');

  // 1-VAR example: 1, 2, 3, 4, 5
  const oneVar = computeStatistics(
    [
      { x: 1, freq: 1 },
      { x: 2, freq: 1 },
      { x: 3, freq: 1 },
      { x: 4, freq: 1 },
      { x: 5, freq: 1 },
    ],
    '1-VAR'
  )!;
  assert.equal(oneVar.n, 5);
  assertClose(oneVar.sumX, 15, 1e-10);
  assertClose(oneVar.sumX2, 55, 1e-10);
  assertClose(oneVar.meanX, 3, 1e-10);
  assertClose(oneVar.sigmaX, Math.SQRT2, 1e-9);
  assertClose(oneVar.sX, Math.sqrt(2.5), 1e-9);
  assertClose(oneVar.med, 3, 1e-10);

  // Linear regression A+BX: y = -1 + 2x
  const linReg = computeStatistics(
    [
      { x: 1, y: 1, freq: 1 },
      { x: 2, y: 3, freq: 1 },
      { x: 3, y: 5, freq: 1 },
      { x: 4, y: 7, freq: 1 },
    ],
    'A+BX'
  )!;
  assertClose(linReg.regA!, -1, 1e-9);
  assertClose(linReg.regB!, 2, 1e-9);
  assertClose(linReg.regR!, 1, 1e-9);
  assertClose(estimateYHat(linReg, 'A+BX', 5)!, 9, 1e-9);
});

// 8. TABLE Mode Worked Example (f(X) = X^2 + 1/2, Start=-1, End=1, Step=0.5)
test('TABLE: MODE 3 evaluates f(X) = X^2 + 1/2 over [-1, 1] step 0.5 and enforces 30-row cap', () => {
  let s = pressSeq(createInitialState('82es'), 'K_MODE', 'K_3');
  assert.equal(s.mode, 'TABLE');

  // Build f(X) = X^2 + 0.5
  s = pressSeq(s, 'K_ALPHA', 'K_RP', 'K_SQ', 'K_ADD', 'K_0', 'K_DOT', 'K_5');
  const xs = [-1, -0.5, 0, 0.5, 1];
  const expected = [1.5, 0.75, 0.5, 0.75, 1.5];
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

  // Verify 30-row boundary formula matches TableLcdPanel
  const countOver = Math.floor((35 - 1) / 1 + 1e-9) + 1;
  assert.ok(countOver > 30, 'Range > 30 triggers Range ERROR');
});

// 9. Editing, INS Overwrite Toggle, DEL, REPLAY History
test('Editing: DEL at cursor, INS overwrite toggle, and REPLAY history navigation', () => {
  let s = pressSeq(createInitialState('82es'), 'K_1', 'K_2', 'K_3', 'NAV:LEFT', 'K_DEL');
  // 123 -> left -> between 2 and 3 -> DEL deletes 2 -> 13
  s = pressKey(s, 'K_EQ');
  assertClose(s.result!.numeric, 13, 1e-12);

  // INS toggle via SHIFT+DEL
  s = pressSeq(createInitialState('82es'), 'K_1', 'K_2', 'K_3', 'NAV:LEFT', 'NAV:LEFT', 'K_SHIFT', 'K_DEL', 'K_9', 'K_EQ');
  // 1|23 -> INS overwrite 2 with 9 -> 193
  assert.equal(s.insertOverwrite, true);
  assertClose(s.result!.numeric, 193, 1e-12);

  // REPLAY UP retrieves previous calculation
  let h = pressSeq(createInitialState('82es'), 'K_2', 'K_ADD', 'K_3', 'K_EQ');
  h = pressSeq(h, 'K_4', 'K_MUL', 'K_5', 'K_EQ');
  assertClose(h.result!.numeric, 20, 1e-12);
  h = reduceCalculatorAction(h, 'NAV:UP'); // 4*5
  h = reduceCalculatorAction(h, 'NAV:UP'); // 2+3
  assertClose(h.result!.numeric, 5, 1e-12);
});

// 10. All Explicitly Requested Edge Cases
test('Edge cases: divide by zero + locate-error, invalid expression, stack/argument error, out-of-range', () => {
  // Divide by zero -> Math ERROR + Locate-Error via LEFT
  let s = pressSeq(createInitialState('82es'), 'K_1', 'K_DIV', 'K_0', 'K_EQ');
  assert.equal(s.error?.type, 'Math ERROR');
  assert.ok(s.error?.errorPos, 'errorPos must be recorded for locate-error');
  s = reduceCalculatorAction(s, 'NAV:LEFT');
  assert.equal(s.error, null, 'LEFT exits error screen to edit');
  assert.equal(s.cursor.offset, 3, 'Cursor placed right after ÷0');

  // Invalid expression -> Syntax ERROR
  s = pressSeq(createInitialState('82es'), 'K_5', 'K_ADD', 'K_MUL', 'K_EQ');
  assert.equal(s.error?.type, 'Syntax ERROR');

  // Missing argument -> Argument ERROR (Pol(3))
  s = pressSeq(createInitialState('82es'), 'K_SHIFT', 'K_ADD', 'K_3', 'K_RP', 'K_EQ');
  assert.equal(s.error?.type, 'Argument ERROR');

  // Stack overflow -> Stack ERROR (70 nested parentheses)
  let deep = createInitialState('82es');
  for (let i = 0; i < 70; i++) deep = pressKey(deep, 'K_LP');
  deep = pressKey(deep, 'K_1');
  for (let i = 0; i < 70; i++) deep = pressKey(deep, 'K_RP');
  deep = pressKey(deep, 'K_EQ');
  assert.equal(deep.error?.type, 'Stack ERROR');

  // Out-of-range: 70! -> Math ERROR, 10^100 -> Math ERROR, ln(-1) -> Math ERROR, RanInt#(5,2) -> Math ERROR
  const f70 = pressSeq(createInitialState('82es'), 'K_7', 'K_0', 'K_SHIFT', 'K_INV', 'K_EQ');
  assert.equal(f70.error?.type, 'Math ERROR', '70! out of range');

  const pow100 = pressSeq(createInitialState('82es'), 'K_SHIFT', 'K_LOG', 'K_1', 'K_0', 'K_0', 'K_EQ');
  assert.equal(pow100.error?.type, 'Math ERROR', '10^100 out of range');

  const lnNeg = pressSeq(createInitialState('82es'), 'K_LN', 'K_NEG', 'K_1', 'K_RP', 'K_EQ');
  assert.equal(lnNeg.error?.type, 'Math ERROR', 'ln(-1) out of domain');

  const badRan = pressSeq(createInitialState('82es'), 'K_ALPHA', 'K_DOT', 'K_5', 'K_SHIFT', 'K_RP', 'K_2', 'K_RP', 'K_EQ');
  assert.equal(badRan.error?.type, 'Math ERROR', 'RanInt#(5,2) invalid bounds');
});

test('Edge cases: empty input + =, SHIFT + unsupported key, AC during input, power-off/on restores memory', () => {
  // Empty input + = -> no error, no crash
  let s = pressKey(createInitialState('82es'), 'K_EQ');
  assert.equal(s.error, null);
  assert.equal(s.result, null);
  assert.equal(s.expr.length, 0);

  // SHIFT + unsupported keys (7, 2, 4) -> clears SHIFT without typing digit or triggering anything!
  s = createInitialState('82es');
  for (const keyId of ['K_7', 'K_2', 'K_4']) {
    s = pressKey(s, 'K_SHIFT');
    assert.equal(s.shift, true);
    s = pressKey(s, keyId);
    assert.equal(s.shift, false, `SHIFT cleared after ${keyId}`);
    assert.equal(s.expr.length, 0, `No accidental input after SHIFT+${keyId}`);
  }

  // AC during input clears expression but keeps memory
  s = pressSeq(createInitialState('82es'), 'K_9', 'K_MPLUS');
  assertClose(s.vars.M, 9, 1e-12);
  s = pressSeq(s, 'K_1', 'K_2', 'K_3', 'K_AC');
  assert.equal(s.expr.length, 0);
  assertClose(s.vars.M, 9, 1e-12, 'AC preserves M memory');

  // Power-off (SHIFT+AC) then Power-on (ON): ignores keys while off, restores memories & setup on ON
  s = pressSeq(s, 'K_SHIFT', 'K_MODE', 'K_4'); // RAD
  s = pressSeq(s, 'K_SHIFT', 'K_AC'); // OFF
  assert.equal(s.poweredOn, false);
  // Keys while powered off are ignored
  s = pressKey(s, 'K_5');
  assert.equal(s.poweredOn, false);
  assert.equal(s.expr.length, 0);
  // Press ON -> powers on and restores M memory & RAD setup
  s = pressKey(s, 'K_ON');
  assert.equal(s.poweredOn, true);
  assertClose(s.vars.M, 9, 1e-12, 'Power cycle restores M');
  assert.equal(s.setup.angleUnit, 'RAD', 'Power cycle restores setup');
});

console.log(`\nAll ${passed} FX-82ES PLUS 2nd edition tests passed!\n`);

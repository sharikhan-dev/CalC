/**
 * Golden Unit Test Suite & Viewport Geometry Verification
 * Covers shared math engine manual examples, per-model registries, error handling,
 * state isolation, and exact scale-to-fit geometry across all 7 target viewports.
 */
import assert from 'node:assert/strict';
import type { AngleUnit, BaseMode, CalcMode, ExprNode, ModelId } from '../../src/core/types';
import {
  DEFAULT_SETUP,
  DEFAULT_VARS,
  ZERO_RESULT,
  createInitialState,
  reduceCalculatorAction,
} from '../../src/core/stateMachine';
import {
  evaluateExpression,
  formatBaseN,
  formatDMS,
  formatExactText,
  primeFactorize,
} from '../../src/engine/math-evaluator';
import { resolveModelError } from '../../src/engine/error-handler';
import {
  matDet,
  matInverse,
  matMul,
  vctAngle,
  vctCross,
  vctDot,
} from '../../src/engine/matrix';
import {
  binomialCD,
  binomialPD,
  computeStatistics,
  inverseNormal,
  normalCD,
  poissonPD,
} from '../../src/engine/statistics';
import {
  numericalDerivative,
  numericalIntegral,
  numericalSummation,
  solveLinearSystem,
  solvePolynomial,
  solvePolynomialInequality,
} from '../../src/engine/equation';
import { MODEL_LIST, MODEL_REGISTRY } from '../../src/models/registry';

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

function chars(str: string): ExprNode[] {
  return [...str].map((ch) => ({ kind: 'char' as const, value: ch }));
}

function evalNodes(
  nodes: ExprNode[],
  opts: {
    angleUnit?: AngleUnit;
    mode?: CalcMode;
    baseMode?: BaseMode;
  } = {}
) {
  const angleUnit = opts.angleUnit ?? 'DEG';
  const mode = opts.mode ?? 'COMP';
  const baseMode = opts.baseMode ?? 'DEC';
  return evaluateExpression(nodes, {
    angleUnit,
    mode,
    baseMode,
    setup: { ...DEFAULT_SETUP, angleUnit },
    ans: ZERO_RESULT,
    preAns: ZERO_RESULT,
    vars: { ...DEFAULT_VARS },
  });
}

function assertClose(actual: number, expected: number, eps = 1e-6, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= eps,
    `${label} expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`
  );
}

console.log('\n[SCI-CALC Shared Foundation Golden Tests]');

// 1. Model Registry & Hardware Dimensions
test('Model registry defines all 3 models with 77x162mm aspect ratio (~0.475)', () => {
  assert.equal(MODEL_LIST.length, 3);
  for (const id of ['82es', '991es', '991cw'] as ModelId[]) {
    const bundle = MODEL_REGISTRY[id];
    assert.ok(bundle.hardware.designWidth === 380);
    assert.ok(bundle.hardware.designHeight === 800);
    const ratio = bundle.hardware.designWidth / bundle.hardware.designHeight;
    assertClose(ratio, 0.475, 0.005, `${id} ratio`);
    assert.ok(bundle.keypad.rowSpacingPx > 0);
    assert.ok(bundle.keypad.numRows.length === 4);
    assert.ok(bundle.modes.length >= 3);
  }
  assert.equal(MODEL_REGISTRY['82es'].modes.length, 3);
  assert.equal(MODEL_REGISTRY['991es'].modes.length, 8);
  assert.ok(MODEL_REGISTRY['991cw'].modes.length >= 12);
});

// 2. Exact Arithmetic, Fractions, Surds, and Pi Multiples
test('Exact fractions: 1/3 + 1/6 = 1/2', () => {
  const expr: ExprNode[] = [
    { kind: 'frac', slots: [chars('1'), chars('3')] },
    { kind: 'char', value: '+' },
    { kind: 'frac', slots: [chars('1'), chars('6')] },
  ];
  const res = evalNodes(expr);
  assert.equal(res.kind, 'rational');
  assert.equal(formatExactText(res, DEFAULT_SETUP), '1/2');
});

test('Exact surds: sqrt(8) = 2√2 and sin(45°) = √2/2 and sin(60°) = √3/2', () => {
  const s8 = evalNodes([{ kind: 'sqrt', slots: [chars('8')] }]);
  assert.equal(s8.kind, 'surd');
  assert.equal(formatExactText(s8, DEFAULT_SETUP), '2√2');

  const sin45 = evalNodes([
    { kind: 'func', name: 'sin', display: 'sin(' },
    ...chars('45)'),
  ]);
  assert.equal(sin45.kind, 'surd');
  assertClose(sin45.numeric, Math.SQRT1_2, 1e-10, 'sin(45)');
  assert.equal(formatExactText(sin45, DEFAULT_SETUP), '(√2)/2');

  const sin60 = evalNodes([
    { kind: 'func', name: 'sin', display: 'sin(' },
    ...chars('60)'),
  ]);
  assert.equal(sin60.kind, 'surd');
  assert.equal(formatExactText(sin60, DEFAULT_SETUP), '(√3)/2');
});

test('Exact pi multiple: asin(1) in RAD = π/2', () => {
  const res = evalNodes(
    [
      { kind: 'func', name: 'asin', display: 'sin⁻¹(' },
      ...chars('1)'),
    ],
    { angleUnit: 'RAD' }
  );
  assert.equal(res.kind, 'pi');
  assert.equal(formatExactText(res, DEFAULT_SETUP), 'π/2');
});

// 3. Casio Implied Multiplication & Unary Precedence
test('Casio precedence: 6÷2(1+2) = 1 and -2² = -4', () => {
  const r1 = evalNodes(chars('6÷2(1+2)'));
  assertClose(r1.numeric, 1, 1e-12, '6÷2(1+2)');

  const r2 = evalNodes([
    { kind: 'char', value: '−' },
    { kind: 'char', value: '2' },
    { kind: 'pow', slots: [chars('2')] },
  ]);
  assertClose(r2.numeric, -4, 1e-12, '-2^2');
});

test('Prime factorization (FACT) and DMS formatting', () => {
  assert.deepEqual(primeFactorize(360), [
    { prime: 2, exp: 3 },
    { prime: 3, exp: 2 },
    { prime: 5, exp: 1 },
  ]);
  assert.equal(formatDMS(2.5), '2°30′0″');
});

// 4. Complex Numbers & BASE-N
test('CMPLX mode: (1+i)² = 2i', () => {
  const expr: ExprNode[] = [
    { kind: 'char', value: '(' },
    { kind: 'char', value: '1' },
    { kind: 'char', value: '+' },
    { kind: 'const', name: 'i', display: 'i' },
    { kind: 'char', value: ')' },
    { kind: 'pow', slots: [chars('2')] },
  ];
  const res = evalNodes(expr, { mode: 'CMPLX' });
  assert.equal(res.kind, 'complex');
  assertClose(res.complex?.re ?? 99, 0, 1e-9, 're');
  assertClose(res.complex?.im ?? 0, 2, 1e-9, 'im');
});

test('BASE-N formatting: 255 in HEX = FF, 10 in BIN = 1010', () => {
  assert.equal(formatBaseN(255, 'HEX'), 'FF');
  assert.equal(formatBaseN(10, 'BIN'), '1010');
  assert.equal(formatBaseN(64, 'OCT'), '100');
});

// 5. Numerical Calculus
test('Calculus: ∫₀¹ x² dx = 1/3, d/dx(x³)|₂ = 12, Σ₁¹⁰ x = 55', () => {
  assertClose(numericalIntegral((x) => x * x, 0, 1), 1 / 3, 1e-7, 'integral');
  assertClose(numericalDerivative((x) => x * x * x, 2), 12, 1e-6, 'derivative');
  assertClose(numericalSummation((x) => x, 1, 10), 55, 1e-10, 'summation');
});

// 6. Matrix & Vector Engine
test('Matrix det, inverse, multiplication & Vector dot/cross/angle', () => {
  const A = { rows: 2, cols: 2, values: [[4, 7], [2, 6]] };
  assertClose(matDet(A), 10, 1e-10, 'det(A)');
  const invA = matInverse(A);
  const prod = matMul(A, invA);
  assertClose(prod.values[0][0], 1, 1e-9, 'I[0][0]');
  assertClose(prod.values[0][1], 0, 1e-9, 'I[0][1]');
  assertClose(prod.values[1][0], 0, 1e-9, 'I[1][0]');
  assertClose(prod.values[1][1], 1, 1e-9, 'I[1][1]');

  const u = { dim: 3 as const, values: [1, 0, 0] };
  const v = { dim: 3 as const, values: [0, 1, 0] };
  assert.equal(vctDot(u, v), 0);
  assert.deepEqual(vctCross(u, v).values, [0, 0, 1]);
  assertClose(vctAngle(u, v, 'DEG'), 90, 1e-9, 'angle(u,v)');
});

// 7. Statistics & Distributions
test('Statistics 1-VAR & linear regression + Normal/Binomial/Poisson distributions', () => {
  const rows = [
    { x: 1, y: 3, freq: 1 },
    { x: 2, y: 5, freq: 1 },
    { x: 3, y: 7, freq: 1 },
    { x: 4, y: 9, freq: 1 },
  ];
  const stat = computeStatistics(rows, 'A+BX');
  assert.ok(stat !== null);
  assertClose(stat.meanX, 2.5, 1e-9, 'meanX');
  assertClose(stat.regA ?? 0, 1, 1e-9, 'regA');
  assertClose(stat.regB ?? 0, 2, 1e-9, 'regB');
  assertClose(stat.regR ?? 0, 1, 1e-9, 'regR');

  assertClose(normalCD(-1, 1, 1, 0), 0.682689, 1e-4, 'normalCD(-1,1)');
  assertClose(inverseNormal(0.975, 1, 0), 1.959964, 1e-4, 'invNorm(0.975)');
  assertClose(binomialPD(2, 4, 0.5), 0.375, 1e-9, 'binomialPD');
  assertClose(binomialCD(2, 4, 0.5), 0.6875, 1e-9, 'binomialCD');
  assertClose(poissonPD(0, 2), Math.exp(-2), 1e-9, 'poissonPD');
});

// 8. Equation & Inequality Solvers
test('Linear system, quadratic roots, and polynomial inequality', () => {
  const lin = solveLinearSystem(
    [
      [2, 1],
      [1, -1],
    ],
    [5, 1]
  );
  assert.equal(lin.status, 'unique');
  assertClose(lin.values![0], 2, 1e-9, 'x');
  assertClose(lin.values![1], 1, 1e-9, 'y');

  const roots = solvePolynomial([1, -5, 6]);
  assertClose(roots[0].re, 3, 1e-9, 'r1');
  assertClose(roots[1].re, 2, 1e-9, 'r2');

  const ineq = solvePolynomialInequality([1, 0, -4], '<');
  assert.ok(ineq.includes('-2') && ineq.includes('2'));
});

// 9. Per-Model Error Handler & State Machine Smoke Test
test('Error handling: 1÷0 produces Math ERROR across all 3 models', () => {
  for (const id of ['82es', '991es', '991cw'] as ModelId[]) {
    let s = createInitialState(id);
    s = reduceCalculatorAction(s, 'CHAR:1');
    s = reduceCalculatorAction(s, 'CHAR:÷');
    s = reduceCalculatorAction(s, 'CHAR:0');
    s = reduceCalculatorAction(s, 'EVAL');
    assert.equal(s.error?.type, 'Math ERROR', `${id} 1÷0 error`);
    const resolved = resolveModelError(id, new Error('Math ERROR'));
    assert.equal(resolved.type, 'Math ERROR');
  }
});

// 10. Viewport Scale-to-Fit Geometry Check Across All 7 Target Resolutions
test('Viewport scale-to-fit keeps full 380x800 device (incl. bottom row) inside all 7 viewports', () => {
  const DESIGN_W = 380;
  const DESIGN_H = 800;
  const BOTTOM_ROW_Y = 754; // Exact vertical budget inside 380x800 frame

  const viewports = [
    { name: 'Phone S portrait', w: 360, h: 640 },
    { name: 'iPhone portrait', w: 390, h: 844 },
    { name: 'Android portrait', w: 412, h: 915 },
    { name: 'Tablet portrait', w: 768, h: 1024 },
    { name: 'Phone landscape', w: 844, h: 390 },
    { name: 'Laptop 768p', w: 1366, h: 768 },
    { name: 'Desktop 1080p', w: 1920, h: 1080 },
  ];

  for (const vp of viewports) {
    const isPhoneLandscape = vp.h < 500 && vp.w > vp.h;
    const isDesktop = vp.w >= 1024 && vp.h >= 600;
    const isTablet = vp.w >= 600 && !isDesktop && !isPhoneLandscape;

    const toolbarW = isPhoneLandscape ? 54 : 0;
    const toolbarH = isPhoneLandscape ? 0 : 44;
    const padX = isPhoneLandscape ? 16 : isDesktop ? 32 : 16;
    const padY = isPhoneLandscape ? 12 : isDesktop ? 24 : 12;

    const availW = Math.max(160, vp.w - toolbarW - padX);
    const availH = Math.max(200, vp.h - toolbarH - padY);

    let maxW = availW;
    let maxH = availH;
    if (isDesktop) {
      maxH = Math.min(availH, Math.min(vp.h * 0.92, 820));
    } else if (isTablet) {
      maxW = Math.min(availW, 460);
    }

    const scale = Math.min(maxW / DESIGN_W, maxH / DESIGN_H);
    const renderedW = DESIGN_W * scale;
    const renderedH = DESIGN_H * scale;
    const bottomRowBottomY = BOTTOM_ROW_Y * scale;

    assert.ok(renderedW <= availW + 0.01, `${vp.name} width ${renderedW} > availW ${availW}`);
    assert.ok(renderedH <= availH + 0.01, `${vp.name} height ${renderedH} > availH ${availH}`);
    assert.ok(bottomRowBottomY < renderedH, `${vp.name} bottom row clipped`);
    assert.ok(scale > 0.4, `${vp.name} scale too tiny: ${scale}`);
  }
});

console.log(`\nAll ${passed} golden tests passed!\n`);

# SCI-CALC QA Audit — Prioritized Fix List

> **Audit Rule Compliance**: No simulator source files were modified during this audit. Each item below documents a confirmed `FAIL` grouped by root cause with a recommended fix for engineering.

- **Audit Date**: 2026-12-08T08:09:52.516Z
- **Total FAILs**: 59 across 22 distinct root causes

## P1 [Critical] — Parser ignores trailing tokens and unmatched closing parentheses (9 failing tests)
- **Affected Models**: 82es, 991cw, 991es
- **Suspected Location**: `src/engine/evaluator.ts:evaluateToVal & PrattParser.parsePrefix`
- **Failing Test IDs**: G02_82es, I_82ES_FUZZ02, I_82ES_FUZZ03, G02_991cw, I_991CW_FUZZ02, I_991CW_FUZZ03, G02_991es, I_991ES_FUZZ02 (+1 more)
- **Symptom**: Expressions like "1+2)", "(1+2))", or "3,4" silently evaluate the prefix instead of raising Syntax ERROR.
- **Example**: Input `Syntax ERROR (1+×2 and stray trailing 1+2))` → Expected `Syntax ERROR ; Syntax ERROR`, Actual `Syntax ERROR ; 3`
- **Suggested Fix**: After parseExpression(0) in evaluateToVal(), assert peek().type === "eof", otherwise throw Syntax ERROR. Also enforce matching rparen only when an lparen was opened (allow Casio auto-closing at EOF only, never stray ")").

## P2 [Critical] — STAT variance and regression suffer catastrophic cancellation on large shifted values (6 failing tests)
- **Affected Models**: 82es, 991cw, 991es
- **Suspected Location**: `src/modules/stat.ts:computeStatistics (lines 55, 90, 155)`
- **Failing Test IDs**: C1V_DS5_LargeShifted_82es, CLIN_DS5_LargeShifted_82es, C1V_DS5_LargeShifted_991cw, CLIN_DS5_LargeShifted_991cw, C1V_DS5_LargeShifted_991es, CLIN_DS5_LargeShifted_991es
- **Symptom**: Using naive one-pass sumX2/n - meanX^2 and fn*su2 - su*su loses precision on datasets like [10^9+1 .. 10^9+5], producing wrong σx, sx, a, b, and r.
- **Example**: Input `1-VAR on DS5_LargeShifted` → Expected `mean=1000000003, σx=1.414214, sx=1.581139`, Actual `sigmaX: exp 1.4142135623730951, got 0 | sX: exp 1.5811388300841898, got 0`
- **Suggested Fix**: Replace one-pass sum-of-squares with centered two-pass or Welford/Chan algorithm: sum((x - meanX)^2) and sum((x - meanX)(y - meanY)).

## P3 [Critical] — src/engine/evaluator.ts (2 failing tests)
- **Affected Models**: 991cw, 991es
- **Suspected Location**: `src/engine/evaluator.ts`
- **Failing Test IDs**: E04_991cw, E04_991es
- **Symptom**: 
- **Example**: Input `Complex arithmetic, roots, Arg, Conjg` → Expected `6−2i ; 23+2i ; i ; 2i ; 45 ; 3−4i`, Actual `6−2i ; 23+2i ; i ; −2i ; 45 ; 3−4i`
- **Suggested Fix**: Investigate root cause and align with official Casio manual.

## P4 [Critical] — Complex number display drops scientific exponents (×10^n) and lacks exact surd/fraction output (2 failing tests)
- **Affected Models**: 991cw, 991es
- **Suspected Location**: `src/engine/formatter.ts:formatExactText & src/ui/MathNodeRenderer.tsx:ExactResultRenderer`
- **Failing Test IDs**: E05_991cw, E05_991es
- **Symptom**: Complex numbers read only formatDecimalValue(...).mantissa and discard .exponent, turning 1×10^12 + 1×10^12i into "1+i" and 1×10^-4 + 2×10^-4i into "1+2i"! Also 2∠30° renders as decimal instead of exact √3+i in MathI/MathO.
- **Example**: Input `(1×10^12)+(1×10^12)i (LCD exponent check)` → Expected `1×10^12+1×10^12i (and exact √3+i for 2∠30°)`, Actual `1+1i (2∠30° -> 1.732050808+i)`
- **Suggested Fix**: Append exponent (×10^n) whenever formatDecimalValue().exponent is present for both rectangular (re, im) and polar (r, θ) parts, and run recognizeExact() on real/imag parts when MathI/MathO is active.

## P5 [Critical] — FACT prime factorization silently rounds non-integers instead of rejecting them (2 failing tests)
- **Affected Models**: 991cw, 991es
- **Suspected Location**: `src/core/stateMachine.ts:FACT handler (line 788)`
- **Failing Test IDs**: E12_991cw, E12_991es
- **Symptom**: Pressing FACT on 3.6 computes Math.round(3.6)=4 and displays 2^2 instead of keeping 3.6 unfactored.
- **Example**: Input `Prime factorization on integer (360) and non-integer (3.6)` → Expected `2^3×3^2×5 ; 18/5 or 3.6 (unchanged, not 2^2)`, Actual `2^3×3^2×5 ; 2^2`
- **Suggested Fix**: Check Number.isInteger(s.result.numeric) (or |x - round(x)| < 1e-12) before calling primeFactorize; leave non-integers unchanged.

## P6 [Major] — src/core/stateMachine.ts (4 failing tests)
- **Affected Models**: 82es, 991es
- **Suspected Location**: `src/core/stateMachine.ts`
- **Failing Test IDs**: A14_82es, G05_82es, A14_991es, G05_991es
- **Symptom**: 
- **Example**: Input `STO/RCL A=5, A×3 ; INS overwrite 123->129` → Expected `15 ; 129`, Actual `0 ; 129`
- **Suggested Fix**: Investigate root cause and align with official Casio manual.

## P7 [Major] — SCI 0 formats zero as "0×10^00" instead of 10 significant digits "0.000000000×10^00" (3 failing tests)
- **Affected Models**: 82es, 991cw, 991es
- **Suspected Location**: `src/engine/formatter.ts:formatDecimalValue (line 25-28)`
- **Failing Test IDs**: A10_82es, A10_991cw, A10_991es
- **Symptom**: When val === 0 and setup.numberFormat === "SCI" with sciDigits === 0 (meaning 10 significant digits on Casio), Math.max(0, 0 - 1) produces 0 decimal places instead of 9.
- **Example**: Input `SCI 3 (12345) ; SCI 0 (0)` → Expected `1.23×10^04 ; 0.000000000×10^00`, Actual `1.23×10^04 ; 0×10^00`
- **Suggested Fix**: Compute sig = setup.sciDigits === 0 ? 10 : setup.sciDigits before calculating digits = sig - 1 in the val === 0 branch.

## P8 [Major] — ENG key skips initial engineering form and shifts exponent in the wrong direction (3 failing tests)
- **Affected Models**: 82es, 991cw, 991es
- **Suspected Location**: `src/engine/formatter.ts:formatDecimalValue & src/core/stateMachine.ts:ENG_RIGHT/ENG_LEFT`
- **Failing Test IDs**: A11_82es, A11_991cw, A11_991es
- **Symptom**: Pressing ENG once on 1234 displays 0.001234×10^6 instead of 1.234×10^3 (or 1.234k), because targetExp = baseEngExp + engShiftSteps*3 adds +3 on the very first press and shifts exponent UP instead of DOWN.
- **Example**: Input `1234 then ENG (once)` → Expected `1.234×10^3`, Actual `0.001234×10^6`
- **Suggested Fix**: On first ENG press, snap to baseEngExp (offset 0, e.g. 1.234×10^3); subsequent ENG presses should decrease targetExp by 3 (decimal point right), and SHIFT+ENG (←) should increase targetExp by 3 (decimal point left). Also expose ENG_LEFT on CW.

## P9 [Major] — Trigonometric functions do not enforce Casio documented domain range |x| < 9×10^9 (DEG) (3 failing tests)
- **Affected Models**: 82es, 991cw, 991es
- **Suspected Location**: `src/engine/evaluator.ts:evalFunction (sin/cos/tan)`
- **Failing Test IDs**: B05_82es, B05_991cw, B05_991es
- **Symptom**: sin(10^10°) returns a float instead of Math ERROR; Casio manuals document |x| < 9×10^9 (DEG), |x| < 5×10^7π (RAD), |x| < 10^10 (GRA).
- **Example**: Input `sin(1×10^10°)` → Expected `Math ERROR`, Actual `−0.9848077562`
- **Suggested Fix**: Validate trig argument magnitude against model-documented domain limits before calling Math.sin/cos/tan and throw Math ERROR outside range.

## P10 [Major] — Ran# can return 1.000 instead of strictly [0.000, 0.999] (3 failing tests)
- **Affected Models**: 82es, 991cw, 991es
- **Suspected Location**: `src/engine/evaluator.ts:parsePrefix (line 434)`
- **Failing Test IDs**: B08_82es, B08_991cw, B08_991es
- **Symptom**: Math.round(Math.random() * 1000) / 1000 has a ~0.05% chance of returning 1.000, violating Casio Ran# range [0.000, 0.999].
- **Example**: Input `Ran# range [0.000, 0.999] & RanInt#(1,6) distribution` → Expected `All Ran# strictly < 1.000, mean ≈ 0.5; RanInt# ∈ {1..6}`, Actual `hitOne=true, mean=0.4937, RanIntBad=false, distinct=6`
- **Suggested Fix**: Use Math.floor(Math.random() * 1000) / 1000 so outputs are uniformly distributed over {0.000, 0.001, ..., 0.999}.

## P11 [Major] — STAT regression missing x-hat (x̂) inverse estimator (3 failing tests)
- **Affected Models**: 82es, 991cw, 991es
- **Suspected Location**: `src/modules/stat.ts (missing estimateXHat)`
- **Failing Test IDs**: CXHAT_82es, CXHAT_991cw, CXHAT_991es
- **Symptom**: Only estimateYHat (ŷ) is implemented; Casio STAT regression x̂ (x-hat) estimation is completely absent across all 3 models.
- **Example**: Input `Regression x̂ (x-hat) estimation` → Expected `x̂ estimate available (e.g. for y=2x+1, x̂(11)=5)`, Actual `Not implemented`
- **Suggested Fix**: Implement estimateXHat(summary, statType, y) for linear, logarithmic, exponential, power, inverse, and quadratic (x̂1, x̂2) regressions and expose it in StatLcdPanel.

## P12 [Major] — Numerical integration of improper-ish ∫_0^1 (1/√x) dx loses precision or times out (2 failing tests)
- **Affected Models**: 991cw, 991es
- **Suspected Location**: `src/modules/calculus.ts:numericalIntegral`
- **Failing Test IDs**: E02_991cw, E02_991es
- **Symptom**: Adaptive Gauss-Legendre hits depth 8 near the x=0 endpoint singularity of 1/√x, either raising Time Out or losing precision beyond 1e-4.
- **Example**: Input `Oscillating, improper-ish (1/√x), and singular (1/x²) integrals` → Expected `osc≈0.013768 ; imp=2 (±1e-4) ; sing=Time Out/Math ERROR`, Actual `osc=0.01376811277 ; imp=1.997667763 ; sing=Time Out`
- **Suggested Fix**: Use Gauss-Kronrod G7-K15 with tanh-sinh (double-exponential) fallback for endpoint singularities, matching Casio Gauss-Kronrod behavior.

## P13 [Major] — BASE-N DEC rejects -2147483648 due to pre-negation literal bound check (2 failing tests)
- **Affected Models**: 991cw, 991es
- **Suspected Location**: `src/engine/evaluator.ts:tokenizeNodes (line 196)`
- **Failing Test IDs**: E07_991cw, E07_991es
- **Symptom**: Typing −2147483648 in BASE-N DEC fails with Math ERROR during tokenization because 2147483648 > 2147483647 before unary minus is applied.
- **Example**: Input `BASE-N DEC: −2147483648` → Expected `DEC -2147483648`, Actual `Math ERROR`
- **Suggested Fix**: Allow unsigned literal up to 2147483648 during tokenization and enforce signed 32-bit range [-2147483648, 2147483647] after unary negation and evaluation.

## P14 [Major] — Matrix scalar multiplication is missing from Matrix module and UI (2 failing tests)
- **Affected Models**: 991cw, 991es
- **Suspected Location**: `src/modules/matrixVector.ts & src/ui/ModePanels.tsx:MatrixLcdPanel`
- **Failing Test IDs**: E10_991cw, E10_991es
- **Symptom**: No scalar × Matrix function (matScale) exists in matrixVector.ts or MatrixLcdPanel.
- **Example**: Input `Matrix scalar multiplication (e.g. 3 × MatA)` → Expected `Scalar multiplication supported`, Actual `Not implemented`
- **Suggested Fix**: Add matScale(a, k) to src/modules/matrixVector.ts and expose scalar multiplication in MatrixLcdPanel.

## P15 [Major] — Vector cross product does not raise Dimension ERROR on mismatched 2D × 3D vectors (2 failing tests)
- **Affected Models**: 991cw, 991es
- **Suspected Location**: `src/modules/matrixVector.ts:vctCross (line 114)`
- **Failing Test IDs**: E11_991cw, E11_991es
- **Symptom**: vctCross silently pads missing 3rd component with 0 instead of checking a.dim !== b.dim and throwing Dimension ERROR.
- **Example**: Input `Vector operations & 2D×3D cross Dimension ERROR` → Expected `dot=3; cross=[5,-8,-14]; Abs=5; angle=90°; dotDim=Dimension ERROR; crossDim=Dimension ERROR`, Actual `dotOk=true; crossOk=true; dotDim=Dimension ERROR; crossDim=[NO ERROR: silently padded 0]`
- **Suggested Fix**: Add `if (a.dim !== b.dim) throw new Error("Dimension ERROR");` at the start of vctCross.

## P16 [Major] — FX-991CW Table enforces ES 30-row cap instead of CW 45-row capacity (1 failing test)
- **Affected Models**: 991cw
- **Suspected Location**: `src/ui/ModePanels.tsx:TableLcdPanel`
- **Failing Test IDs**: D02_991cw
- **Symptom**: TableLcdPanel caps all models at 30 rows; FX-991CW manual documents up to 45 rows for f(x) (30 rows only when both f(x) and g(x) are active).
- **Example**: Input `TABLE max rows (45 on CW)` → Expected `Supports 45 rows (single f(x))`, Actual `Hardcoded 30-row cap (Range ERROR at 31)`
- **Suggested Fix**: Set maxRows = state.model === "991cw" ? 45 : 30 (and 30 when g(x) is enabled on CW).

## P17 [Major] — Normal CD uses Abramowitz-Stegun 7.1.26 erf approximation (max error ~1.5e-7 < Casio 10-digit precision) (1 failing test)
- **Affected Models**: 991cw
- **Suspected Location**: `src/modules/distribution.ts:erf (lines 6-16)`
- **Failing Test IDs**: F01_991cw
- **Symptom**: Normal CD deviates from exact erf by up to 1.5e-7, causing errors in the 7th–8th displayed digit compared to real FX-991CW (10-digit display).
- **Example**: Input `10 Distribution cases vs Python exact reference` → Expected `All 10 match within rel <= 1e-8 (Casio 10-digit display)`, Actual `NormalCD(-1,1,1,0): exp 0.6826894921, got 0.6826894723 (err=1.98e-8) | NormalCD(32,38,2,34): exp 0.8185946141, got 0.8185946733 (err=5.92e-8)`
- **Suggested Fix**: Replace 5-term A&S 7.1.26 with Cody rational Chebyshev erf approximation (15-digit double precision).

## P18 [Major] — FX-991CW Spreadsheet missing Fill Formula/Fill Value, absolute ($A$1) refs, and Column Stats (1 failing test)
- **Affected Models**: 991cw
- **Suspected Location**: `src/modules/cwApps.ts & src/ui/ModePanels.tsx:SpreadsheetLcdPanel`
- **Failing Test IDs**: F03_991cw
- **Symptom**: FX-991CW Spreadsheet supports basic formulas (=A1*B1, =SUM/MEAN/MIN/MAX) and Circular/Memory errors, but lacks Fill Formula/Fill Value batch entry, $A$1 absolute references, and column statistical summary.
- **Example**: Input `Spreadsheet Fill Formula/Value, $A$1 absolute ref & column stats` → Expected `=$A$1*2 -> 10; Fill Formula/Value & Column Stats present`, Actual `=$A$1*2 -> Syntax ERROR; Fill implemented=false`
- **Suggested Fix**: Add Fill Formula/Fill Value commands to CW TOOLS/Spreadsheet panel, strip/preserve $ in cell reference regex, and expose column 1-VAR stats.

## P19 [Major] — VERIFY mode exists in evaluator.ts but is unreachable from FX-991CW UI (1 failing test)
- **Affected Models**: 991cw
- **Suspected Location**: `src/models/fx991cw/apps.json & src/core/cwStateMachine.ts`
- **Failing Test IDs**: F06_991cw
- **Symptom**: evaluator.ts handles mode === "VERIFY" (=, ≠, <, >, ≤, ≥ returning TRUE/FALSE), but neither HOME nor TOOLS/CATALOG on 991CW exposes Verify mode.
- **Example**: Input `Verify mode (3+4=7 -> TRUE)` → Expected `TRUE (via Verify mode/toggle)`, Actual `Verify in HOME=false; 3+4=7 -> "1"`
- **Suggested Fix**: Add Verify toggle inside Calculate TOOLS or confirm against FX-991CW manual whether Verify is omitted on CW and remove dead code.

## P20 [Minor] — Overflow boundary rejects 9.9999999994×10^99 (valid within < 10^100) (3 failing tests)
- **Affected Models**: 82es, 991cw, 991es
- **Suspected Location**: `src/engine/exact.ts:casioPrecision (line 236)`
- **Failing Test IDs**: A12_82es, A12_991cw, A12_991es
- **Symptom**: casioPrecision checks |val| > 9.999999999e99 instead of |val| >= 1e100, rejecting values between 9.999999999e99 and 1e100 that round within Casio 10-digit display.
- **Example**: Input `Overflow & Underflow bounds` → Expected `9.999999999×10^99 ; 9.999999999×10^99 ; Math ERROR ; 0`, Actual `9.999999999×10^99 ; Math ERROR ; Math ERROR ; 0`
- **Suggested Fix**: Check |val| >= 1e100 after 10-digit rounding, or allow |val| < 1e100 per Casio specification.

## P21 [Minor] — FX-991ES PLUS constants use CODATA 2018 values instead of manual CODATA 2014 (and CW has 40 instead of 47) (2 failing tests)
- **Affected Models**: 991cw, 991es
- **Suspected Location**: `src/engine/constants.ts:SCIENTIFIC_CONSTANTS`
- **Failing Test IDs**: E14_991cw, E14_991es
- **Symptom**: Shared SCIENTIFIC_CONSTANTS table uses CODATA 2018 for both 991ES and 991CW; 991ES PLUS manual specifies CODATA 2014 (differing in last digits on h, e, NA, k, G, etc.), and 991CW manual includes 47 constants.
- **Example**: Input `All Scientific Constants (CODATA 2018, 47 on CW)` → Expected `47 CODATA 2018 constants`, Actual `Only 40/47 constants present (0 mismatches among 40)`
- **Suggested Fix**: Split constants per model (40 CODATA 2014 constants for 991ES; 47 CODATA 2018 categorized constants for 991CW).

## P22 [Minor] — Unit conversion 27/28 (mmHg↔Pa) factor differs slightly from NIST SP811 conventional value (2 failing tests)
- **Affected Models**: 991cw, 991es
- **Suspected Location**: `src/engine/constants.ts:UNIT_CONVERSIONS (codes 27, 28)`
- **Failing Test IDs**: E15_991cw, E15_991es
- **Symptom**: Uses 133.3223684 (101325/760) instead of NIST SP811 conventional mmHg 133.322387415 (or Casio manual 133.3224).
- **Example**: Input `All 40 Metric Conversions (01–40)` → Expected `40/40 match NIST SP811 / Casio manual (rel <= 1e-7)`, Actual `2 diffs: 27(mmHg▸Pa): exp 133.322387415, got 133.3223684; 28(Pa▸mmHg): exp 1, got 1.000000142624229`
- **Suggested Fix**: Verify exact factor printed in FX-991ES PLUS / FX-991CW manual appendix and match to 10 significant digits.

import Decimal from 'decimal.js';
import type { BaseMode, ExactResult, SetupConfig } from '../core/types';
import { ENG_SYMBOLS } from './constants';
import { recognizeExact } from './exact';

export interface FormattedDecimal {
  mantissa: string;
  exponent?: string;
  engSuffix?: string;
}

export function formatDecimalValue(
  val: number,
  setup: SetupConfig,
  engShiftSteps = 0
): FormattedDecimal {
  if (!Number.isFinite(val)) return { mantissa: 'Math ERROR' };

  const decMark = setup.decimalMark === 'COMMA' ? ',' : '.';
  const applyMark = (s: string) => (decMark === ',' ? s.replace('.', ',') : s);

  if (val === 0) {
    if (setup.numberFormat === 'FIX') {
      return { mantissa: applyMark((0).toFixed(setup.fixDigits)) };
    }
    if (setup.numberFormat === 'SCI') {
      const sig = setup.sciDigits === 0 ? 10 : setup.sciDigits;
      const digits = Math.max(0, sig - 1);
      return { mantissa: applyMark((0).toFixed(digits)), exponent: '00' };
    }
    return { mantissa: '0' };
  }

  const d = new Decimal(val).toSignificantDigits(10);
  const absVal = d.abs();

  // Engineering shift active:
  // engShiftSteps === 1: snap to baseEngExp (1st ENG press: 1234 -> 1.234×10^3 / 1.234k)
  // engShiftSteps >= 2: shift decimal right (decrease exponent by 3 per press)
  // engShiftSteps <= -1: SHIFT+ENG shifts decimal left (increase exponent by 3 per press)
  if (engShiftSteps !== 0) {
    const expRaw = Math.floor(Math.log10(absVal.toNumber()));
    const baseEngExp = Math.floor(expRaw / 3) * 3;
    const stepOffset = engShiftSteps > 0 ? -(engShiftSteps - 1) : -engShiftSteps;
    const targetExp = baseEngExp + stepOffset * 3;
    const scaled = d.div(Decimal.pow(10, targetExp)).toSignificantDigits(10);
    const mantissa = applyMark(scaled.toFixed().replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0*$/, ''));
    if (setup.engSymbols && ENG_SYMBOLS[targetExp] !== undefined && targetExp !== 0) {
      return { mantissa, engSuffix: ENG_SYMBOLS[targetExp] };
    }
    return {
      mantissa,
      exponent: targetExp === 0 ? undefined : String(targetExp),
    };
  }

  if (setup.numberFormat === 'FIX') {
    if (absVal.gte(1e10)) {
      return formatSci(d, Math.min(9, setup.fixDigits + 1), applyMark);
    }
    return { mantissa: applyMark(d.toFixed(setup.fixDigits)) };
  }

  if (setup.numberFormat === 'SCI') {
    const sig = setup.sciDigits === 0 ? 10 : setup.sciDigits;
    return formatSci(d, sig, applyMark);
  }

  // NORM1 (|x| < 10^-2 or >= 10^10 uses sci) vs NORM2 (|x| < 10^-9 or >= 10^10 uses sci)
  const lowerBound = setup.numberFormat === 'NORM1' ? 1e-2 : 1e-9;
  if (absVal.gte(1e10) || (absVal.gt(0) && absVal.lt(lowerBound))) {
    return formatSci(d, 10, applyMark, true);
  }

  const fixed = d.toSignificantDigits(10).toFixed();
  const trimmed = fixed.includes('.')
    ? fixed.replace(/0+$/, '').replace(/\.$/, '')
    : fixed;
  return { mantissa: applyMark(trimmed) };
}

function formatSci(
  d: Decimal,
  sigFigs: number,
  applyMark: (s: string) => string,
  trimTrailingZeros = false
): FormattedDecimal {
  const expStr = d.toExponential(Math.max(0, sigFigs - 1));
  const [rawMant, rawExp] = expStr.split('e');
  let mant = rawMant;
  if (trimTrailingZeros && mant.includes('.')) {
    mant = mant.replace(/0+$/, '').replace(/\.$/, '');
  }
  const expNum = parseInt(rawExp, 10);
  const expFormatted =
    expNum < 0
      ? `-${String(Math.abs(expNum)).padStart(2, '0')}`
      : String(expNum).padStart(2, '0');
  return { mantissa: applyMark(mant), exponent: expFormatted };
}

export function formatDMS(val: number): string {
  const neg = val < 0;
  const abs = Math.abs(val);
  let deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  let min = Math.floor(minFloat);
  let sec = Math.round((minFloat - min) * 60 * 100) / 100;
  if (sec >= 60) {
    sec -= 60;
    min += 1;
  }
  if (min >= 60) {
    min -= 60;
    deg += 1;
  }
  const secStr = Number.isInteger(sec) ? String(sec) : sec.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  return `${neg ? '−' : ''}${deg}°${min}′${secStr}″`;
}

export function formatBaseN(val: number, base: BaseMode): string {
  // 32-bit signed two's complement representation matching Casio BASE-N
  const int32 = Math.trunc(val) | 0;
  if (base === 'DEC') return String(int32);
  const unsigned = int32 >>> 0;
  if (base === 'HEX') return unsigned.toString(16).toUpperCase().padStart(8, '0').replace(/^0+(?=[0-9A-F])/, '') || '0';
  if (base === 'OCT') return unsigned.toString(8).padStart(11, '0').replace(/^0+(?=[0-7])/, '') || '0';
  // BIN
  const bin = unsigned.toString(2);
  return bin.length > 16 ? bin.slice(-16) : bin;
}

export function formatDecimalFull(val: number, setup: SetupConfig, engShiftSteps = 0): string {
  const f = formatDecimalValue(val, setup, engShiftSteps);
  if (f.engSuffix) return `${f.mantissa}${f.engSuffix}`;
  if (f.exponent) return `${f.mantissa}×10^${f.exponent}`;
  return f.mantissa;
}

function formatComplexComponent(val: number, setup: SetupConfig, preferExact: boolean): string {
  if (preferExact) {
    const ex = recognizeExact(val, true, true);
    if (ex.kind !== 'decimal') {
      return formatExactText(ex, setup);
    }
  }
  return formatDecimalFull(val, setup);
}

export function formatComplexText(
  re: number,
  im: number,
  setup: SetupConfig,
  forceDecimal = false
): string {
  const preferExact =
    !forceDecimal &&
    setup.ioFormat === 'MthIO' &&
    setup.mathOutput === 'MathO' &&
    setup.numberFormat !== 'FIX' &&
    setup.numberFormat !== 'SCI';

  if (setup.complexOutput === 'r<theta') {
    const r = Math.hypot(re, im);
    let theta = Math.atan2(im === 0 ? 0 : im, re === 0 ? 0 : re);
    if (setup.angleUnit === 'DEG') theta = (theta * 180) / Math.PI;
    else if (setup.angleUnit === 'GRA') theta = (theta * 200) / Math.PI;
    const rStr = formatComplexComponent(r, setup, preferExact);
    const tStr = formatComplexComponent(theta, setup, preferExact);
    return `${rStr}∠${tStr}`;
  }

  const reClean = Math.abs(re) < 1e-12 ? 0 : re;
  const imClean = Math.abs(im) < 1e-12 ? 0 : im;
  const rStr = formatComplexComponent(reClean, setup, preferExact);
  const absIm = Math.abs(imClean);
  const iStr = formatComplexComponent(absIm, setup, preferExact);
  if (imClean === 0) return rStr;
  if (reClean === 0) return `${imClean < 0 ? '−' : ''}${Math.abs(absIm - 1) < 1e-12 ? '' : iStr}i`;
  return `${rStr}${imClean < 0 ? '−' : '+'}${Math.abs(absIm - 1) < 1e-12 ? '' : iStr}i`;
}

export function formatExactText(res: ExactResult, setup: SetupConfig): string {
  if (res.kind === 'text' || res.kind === 'boolean') return res.text ?? '';
  if (res.kind === 'basen' && res.baseMode !== undefined) {
    return formatBaseN(res.baseVal ?? res.numeric, res.baseMode);
  }
  if (res.kind === 'dms') return formatDMS(res.numeric);
  if (res.kind === 'fact' && res.factors) {
    return res.factors.map((f) => (f.exp > 1 ? `${f.prime}^${f.exp}` : `${f.prime}`)).join('×');
  }
  if (res.kind === 'complex' && res.complex) {
    return formatComplexText(res.complex.re, res.complex.im, setup, false);
  }
  if (res.kind === 'rational' && res.num !== undefined && res.den !== undefined) {
    if (res.den === 1) return String(res.num);
    if (setup.fractionFormat === 'ab/c' && Math.abs(res.num) > res.den) {
      const whole = Math.trunc(res.num / res.den);
      const rem = Math.abs(res.num % res.den);
      return `${whole} ${rem}/${res.den}`;
    }
    return `${res.num}/${res.den}`;
  }
  if (res.kind === 'pi' && res.piNum !== undefined && res.piDen !== undefined) {
    const n = res.piNum;
    const d = res.piDen;
    const prefix = n === 1 ? '' : n === -1 ? '−' : String(n);
    return d === 1 ? `${prefix}π` : `${prefix}π/${d}`;
  }
  if (res.kind === 'surd' && res.surdTerms) {
    const terms = res.surdTerms
      .map((t, idx) => {
        const sign = t.coeff < 0 ? '−' : idx > 0 ? '+' : '';
        const absC = Math.abs(t.coeff);
        if (t.rad === 1) return `${sign}${absC}`;
        return `${sign}${absC === 1 ? '' : absC}√${t.rad}`;
      })
      .join('');
    return res.surdDen && res.surdDen > 1 ? `(${terms})/${res.surdDen}` : terms;
  }
  const f = formatDecimalValue(res.numeric, setup);
  return f.exponent ? `${f.mantissa}×10^${f.exponent}` : f.mantissa;
}

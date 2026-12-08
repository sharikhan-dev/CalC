import type {
  AngleUnit,
  BaseMode,
  CalcMode,
  ComplexVal,
  ExactResult,
  ExprNode,
  SetupConfig,
  VariableName,
} from '../core/types';
import { casioPrecision, gcd, lcm, recognizeExact } from './exact';
import { numericalDerivative, numericalIntegral, numericalSummation } from '../modules/calculus';

export interface EvalContext {
  angleUnit: AngleUnit;
  mode: CalcMode;
  baseMode: BaseMode;
  setup: SetupConfig;
  ans: ExactResult;
  preAns: ExactResult;
  vars: Record<VariableName, number>;
  onStoreVar?: (name: VariableName, val: number) => void;
  onSecondary?: (label: string, val: number) => void;
}

type Val = { re: number; im: number };

const mkReal = (re: number): Val => ({ re, im: 0 });
const isReal = (v: Val) => Math.abs(v.im) < 1e-12;

function cAdd(a: Val, b: Val): Val {
  return { re: a.re + b.re, im: a.im + b.im };
}
function cSub(a: Val, b: Val): Val {
  return { re: a.re - b.re, im: a.im - b.im };
}
function cMul(a: Val, b: Val): Val {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}
function cDiv(a: Val, b: Val): Val {
  const d = b.re * b.re + b.im * b.im;
  if (d === 0) throw new Error('Math ERROR');
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}
function cAbs(a: Val): number {
  return Math.hypot(a.re, a.im);
}
const cleanZero = (n: number): number => (n === 0 ? 0 : n);

function cArg(a: Val): number {
  return Math.atan2(cleanZero(a.im), cleanZero(a.re));
}
function cPow(base: Val, exp: Val, allowComplex: boolean): Val {
  if (isReal(base) && isReal(exp)) {
    if (base.re === 0 && exp.re <= 0) throw new Error('Math ERROR');
    if (base.re < 0 && !Number.isInteger(exp.re)) {
      if (!allowComplex) throw new Error('Math ERROR');
      if (Math.abs(exp.re - 0.5) < 1e-14) {
        return { re: 0, im: Math.sqrt(-base.re) };
      }
    } else {
      const r = Math.pow(base.re, exp.re);
      if (!Number.isFinite(r)) throw new Error('Math ERROR');
      return mkReal(r);
    }
  }
  const r = cAbs(base);
  if (r === 0) {
    if (exp.re <= 0) throw new Error('Math ERROR');
    return mkReal(0);
  }
  const theta = cArg(base);
  const lnR = Math.log(r);
  const mag = Math.exp(exp.re * lnR - exp.im * theta);
  const ang = exp.im * lnR + exp.re * theta;
  return { re: mag * Math.cos(ang), im: mag * Math.sin(ang) };
}

function checkTrigDomain(x: number, unit: AngleUnit): void {
  const ax = Math.abs(x);
  if (unit === 'DEG' && ax >= 9e9) throw new Error('Math ERROR');
  if (unit === 'RAD' && ax >= 5e7 * Math.PI) throw new Error('Math ERROR');
  if (unit === 'GRA' && ax >= 1e10) throw new Error('Math ERROR');
}

function toRadians(x: number, unit: AngleUnit): number {
  if (unit === 'DEG') return (x * Math.PI) / 180;
  if (unit === 'GRA') return (x * Math.PI) / 200;
  return x;
}
function fromRadians(x: number, unit: AngleUnit): number {
  if (unit === 'DEG') return (x * 180) / Math.PI;
  if (unit === 'GRA') return (x * 200) / Math.PI;
  return x;
}

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n) || n > 69) {
    throw new Error('Math ERROR');
  }
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function nPr(n: number, r: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
    throw new Error('Math ERROR');
  }
  let res = 1;
  for (let i = 0; i < r; i++) res *= n - i;
  if (!Number.isFinite(res)) throw new Error('Math ERROR');
  return res;
}

function nCr(n: number, r: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
    throw new Error('Math ERROR');
  }
  const k = Math.min(r, n - r);
  let res = 1;
  for (let i = 1; i <= k; i++) {
    res = (res * (n - k + i)) / i;
  }
  if (!Number.isFinite(res)) throw new Error('Math ERROR');
  return Math.round(res);
}

// Token stream for Pratt parser
type PToken =
  | { type: 'num'; val: number }
  | { type: 'const'; name: string; val?: number }
  | { type: 'op'; op: string }
  | { type: 'func'; name: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' }
  | { type: 'template'; node: ExprNode }
  | { type: 'eof' };

function tokenizeNodes(nodes: ExprNode[], baseMode: BaseMode, mode: CalcMode): PToken[] {
  const out: PToken[] = [];
  let i = 0;
  const isBaseN = mode === 'BASE-N';

  while (i < nodes.length) {
    const n = nodes[i];
    if (n.kind === 'char') {
      const ch = n.value;
      // Number literal (in BASE-N allow A-F hex digits when in HEX, reject invalid base digits)
      const isDigit = isBaseN
        ? /^[0-9A-Fa-f.]$/.test(ch)
        : /^[0-9.]$/.test(ch);

      if (isDigit) {
        if (isBaseN && ch === '.') throw new Error('Syntax ERROR');
        let str = '';
        let dotCount = 0;
        while (i < nodes.length) {
          const cur = nodes[i];
          if (cur.kind !== 'char') break;
          const c = cur.value;
          if (isBaseN) {
            if (c === '.') throw new Error('Syntax ERROR');
            if (!/^[0-9A-Fa-f]$/.test(c)) break;
            const valid =
              baseMode === 'HEX'
                ? /^[0-9A-Fa-f]$/.test(c)
                : baseMode === 'OCT'
                ? /^[0-7]$/.test(c)
                : baseMode === 'BIN'
                ? /^[01]$/.test(c)
                : /^[0-9]$/.test(c);
            if (!valid) throw new Error('Syntax ERROR');
            str += c;
            i++;
          } else {
            if (/^[0-9]$/.test(c)) {
              str += c;
              i++;
            } else if (c === '.') {
              dotCount++;
              if (dotCount > 1) throw new Error('Syntax ERROR');
              str += c;
              i++;
            } else {
              break;
            }
          }
        }
        if (str === '' || str === '.') throw new Error('Syntax ERROR');
        let val: number;
        if (isBaseN) {
          const radix = baseMode === 'HEX' ? 16 : baseMode === 'OCT' ? 8 : baseMode === 'BIN' ? 2 : 10;
          const parsed = parseInt(str, radix);
          if (!Number.isFinite(parsed)) throw new Error('Math ERROR');
          if (baseMode === 'BIN') {
            if (str.length > 16) throw new Error('Math ERROR');
            // 16-bit two's complement sign extension
            val = (parsed << 16) >> 16;
          } else if (baseMode === 'HEX') {
            if (str.length > 8) throw new Error('Math ERROR');
            val = parsed | 0;
          } else if (baseMode === 'OCT') {
            if (parsed > 0xffffffff) throw new Error('Math ERROR');
            val = parsed | 0;
          } else {
            // Allow 2147483648 in literal so unary -2147483648 parses; post-eval check enforces [-2147483648, 2147483647]
            if (parsed > 2147483648) throw new Error('Math ERROR');
            val = parsed;
          }
        } else {
          // Handle ×10^ scientific entry token (E)
          val = parseFloat(str);
        }
        out.push({ type: 'num', val });
        continue;
      }

      if (ch === '(') out.push({ type: 'lparen' });
      else if (ch === ')') out.push({ type: 'rparen' });
      else if (ch === ',') out.push({ type: 'comma' });
      else if (ch === '×' || ch === '*') out.push({ type: 'op', op: '*' });
      else if (ch === '÷' || ch === '/') out.push({ type: 'op', op: '/' });
      else if (ch === '−' || ch === '-') out.push({ type: 'op', op: '-' });
      else if (ch === '+') out.push({ type: 'op', op: '+' });
      else if (ch === '^') out.push({ type: 'op', op: '^' });
      else if (ch === '!') out.push({ type: 'op', op: '!' });
      else if (ch === '%') out.push({ type: 'op', op: '%' });
      else if (ch === '°') out.push({ type: 'op', op: '°' });
      else if (ch === 'ʳ') out.push({ type: 'op', op: 'rad_mark' });
      else if (ch === 'ᵍ') out.push({ type: 'op', op: 'gra_mark' });
      else if (ch === '∠') out.push({ type: 'op', op: '∠' });
      else if (ch === 'P') out.push({ type: 'op', op: 'nPr' });
      else if (ch === 'C') out.push({ type: 'op', op: 'nCr' });
      else if (ch === 'E') out.push({ type: 'op', op: 'EXP10' });
      else if (ch === ':') out.push({ type: 'op', op: ':' });
      else if (ch === '=' || ch === '≠' || ch === '<' || ch === '>' || ch === '≤' || ch === '≥') {
        out.push({ type: 'op', op: ch });
      } else if (ch === '²') out.push({ type: 'op', op: 'sq' });
      else if (ch === '³') out.push({ type: 'op', op: 'cb' });
      else if (ch === '⁻¹') out.push({ type: 'op', op: 'inv' });
      else if (ch === 'and' || ch === 'or' || ch === 'xor' || ch === 'xnor') {
        out.push({ type: 'op', op: ch });
      } else if (ch === '÷R') {
        out.push({ type: 'op', op: 'divR' });
      } else if (ch === ' ') {
        // ignore spaces
      } else {
        out.push({ type: 'op', op: ch });
      }
      i++;
    } else if (n.kind === 'const') {
      out.push({ type: 'const', name: n.name, val: n.value });
      i++;
    } else if (n.kind === 'func') {
      out.push({ type: 'func', name: n.name });
      i++;
    } else {
      out.push({ type: 'template', node: n });
      i++;
    }
  }
  out.push({ type: 'eof' });
  return out;
}

class PrattParser {
  private pos = 0;
  private depth = 0;

  constructor(private tokens: PToken[], private ctx: EvalContext) {}

  private peek(offset = 0): PToken {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }
  private consume(): PToken {
    const t = this.peek();
    if (this.pos < this.tokens.length - 1) this.pos++;
    return t;
  }

  public isAtEnd(): boolean {
    return this.peek().type === 'eof';
  }

  public parseExpression(minBp = 0): Val {
    if (++this.depth > 64) throw new Error('Stack ERROR');
    try {
      let left = this.parsePrefix();

      while (true) {
        const next = this.peek();
        if (next.type === 'eof' || next.type === 'rparen' || next.type === 'comma') break;

        // Postfix operators
        if (next.type === 'op' && ['!', '%', 'sq', 'cb', 'inv', 'rad_mark', 'gra_mark'].includes(next.op)) {
          const lbp = 85;
          if (lbp < minBp) break;
          this.consume();
          left = this.applyPostfix(left, next.op);
          continue;
        }

        // Sexagesimal ° ′ ″ chaining: e.g. 12°30°45°
        if (next.type === 'op' && next.op === '°') {
          const lbp = 85;
          if (lbp < minBp) break;
          this.consume();
          // Check if followed by minutes
          let deg = left.re;
          const sign = deg < 0 ? -1 : 1;
          let absDeg = Math.abs(deg);
          if (this.peek().type === 'num') {
            const minTok = this.consume() as { type: 'num'; val: number };
            absDeg += minTok.val / 60;
            if (this.peek().type === 'op' && (this.peek() as { type: 'op'; op: string }).op === '°') {
              this.consume();
              if (this.peek().type === 'num') {
                const secTok = this.consume() as { type: 'num'; val: number };
                absDeg += secTok.val / 3600;
                if (this.peek().type === 'op' && (this.peek() as { type: 'op'; op: string }).op === '°') {
                  this.consume();
                }
              }
            }
          }
          // If inside RAD/GRA mode and a single ° angle override was used, convert to active unit
          if (this.ctx.angleUnit === 'RAD') {
            left = mkReal((sign * absDeg * Math.PI) / 180);
          } else if (this.ctx.angleUnit === 'GRA') {
            left = mkReal((sign * absDeg * 200) / 180);
          } else {
            left = mkReal(sign * absDeg);
          }
          continue;
        }

        // Superscript power template attached immediately to atom: x^[expr]
        if (next.type === 'template' && next.node.kind === 'pow') {
          const lbp = 78;
          if (lbp < minBp) break;
          this.consume();
          const expVal = evaluateToVal(next.node.slots[0], this.ctx);
          left = cPow(left, expVal, this.ctx.mode === 'CMPLX');
          continue;
        }

        // Implied multiplication: e.g. 2π, 2(3), (1+2)(3+4), 2sin(30), 2√3
        // Precedence 55 > explicit * / (40), matching Casio FX-82ES / FX-991ES rules (1÷2π = 1/(2π))
        const startsImplied =
          next.type === 'const' ||
          next.type === 'lparen' ||
          next.type === 'func' ||
          (next.type === 'template' && next.node.kind !== 'pow');

        if (startsImplied) {
          const lbp = 55;
          if (lbp < minBp) break;
          const right = this.parseExpression(56);
          left = cMul(left, right);
          continue;
        }

        // Explicit infix operators
        if (next.type === 'op') {
          const bp = this.getInfixBp(next.op);
          if (!bp || bp[0] < minBp) break;
          this.consume();
          const right = this.parseExpression(bp[1]);
          left = this.applyInfix(left, next.op, right);
          continue;
        }

        break;
      }

      return left;
    } finally {
      this.depth--;
    }
  }

  private getInfixBp(op: string): [number, number] | null {
    switch (op) {
      case ':':
        return [5, 6];
      case '=':
      case '≠':
      case '<':
      case '>':
      case '≤':
      case '≥':
        return [10, 11];
      case 'or':
        return [15, 16];
      case 'xor':
      case 'xnor':
        return [18, 19];
      case 'and':
        return [22, 23];
      case '+':
      case '-':
        return [30, 31];
      case '*':
      case '/':
      case 'divR':
        return [40, 41];
      case 'nPr':
      case 'nCr':
        return [50, 51];
      case '∠':
        return [60, 61];
      case 'EXP10':
        return [70, 71];
      case '^':
        return [78, 77]; // right-associative
      default:
        return null;
    }
  }

  private parsePrefix(): Val {
    const tok = this.consume();

    if (tok.type === 'num') {
      return mkReal(tok.val);
    }

    if (tok.type === 'const') {
      if (tok.val !== undefined) return mkReal(tok.val);
      switch (tok.name) {
        case 'pi':
          return mkReal(Math.PI);
        case 'e':
          return mkReal(Math.E);
        case 'i':
          if (this.ctx.mode !== 'CMPLX') throw new Error('Syntax ERROR');
          return { re: 0, im: 1 };
        case 'Ans':
          if (this.ctx.ans.kind === 'complex' && this.ctx.ans.complex) {
            return { ...this.ctx.ans.complex };
          }
          return mkReal(this.ctx.ans.numeric);
        case 'PreAns':
          if (this.ctx.preAns.kind === 'complex' && this.ctx.preAns.complex) {
            return { ...this.ctx.preAns.complex };
          }
          return mkReal(this.ctx.preAns.numeric);
        case 'Ran#':
          return mkReal(Math.floor(Math.random() * 1000) / 1000);
        default: {
          const v = this.ctx.vars[tok.name as VariableName];
          if (v !== undefined) return mkReal(v);
          throw new Error('Syntax ERROR');
        }
      }
    }

    if (tok.type === 'lparen') {
      const inner = this.parseExpression(0);
      if (this.peek().type === 'rparen') this.consume();
      return inner;
    }

    if (tok.type === 'op' && (tok.op === '-' || tok.op === '+')) {
      // Unary minus has precedence below power (^ is 78, so -2^2 = -4!) and above * / (40)
      const val = this.parseExpression(65);
      return tok.op === '-' ? { re: cleanZero(-val.re), im: cleanZero(-val.im) } : val;
    }

    if (tok.type === 'func') {
      return this.evalFunction(tok.name);
    }

    if (tok.type === 'template') {
      return this.evalTemplate(tok.node);
    }

    throw new Error('Syntax ERROR');
  }

  private parseArgList(): Val[] {
    const args: Val[] = [];
    if (this.peek().type === 'rparen' || this.peek().type === 'eof') {
      if (this.peek().type === 'rparen') this.consume();
      return args;
    }
    args.push(this.parseExpression(0));
    while (this.peek().type === 'comma') {
      this.consume();
      args.push(this.parseExpression(0));
    }
    if (this.peek().type === 'rparen') this.consume();
    return args;
  }

  private evalFunction(name: string): Val {
    const args = this.parseArgList();
    if (args.length === 0) throw new Error('Syntax ERROR');
    const x = args[0];
    const u = this.ctx.angleUnit;

    switch (name) {
      case 'sin': {
        if (!isReal(x)) {
          return {
            re: Math.sin(x.re) * Math.cosh(x.im),
            im: Math.cos(x.re) * Math.sinh(x.im),
          };
        }
        checkTrigDomain(x.re, u);
        const rad = toRadians(x.re, u);
        const s = Math.sin(rad);
        return mkReal(Math.abs(s) < 1e-14 ? 0 : s);
      }
      case 'cos': {
        if (!isReal(x)) {
          return {
            re: Math.cos(x.re) * Math.cosh(x.im),
            im: -Math.sin(x.re) * Math.sinh(x.im),
          };
        }
        checkTrigDomain(x.re, u);
        const rad = toRadians(x.re, u);
        const c = Math.cos(rad);
        return mkReal(Math.abs(c) < 1e-14 ? 0 : c);
      }
      case 'tan': {
        if (!isReal(x)) throw new Error('Math ERROR');
        checkTrigDomain(x.re, u);
        const rad = toRadians(x.re, u);
        const c = Math.cos(rad);
        if (Math.abs(c) < 1e-14) throw new Error('Math ERROR');
        const t = Math.tan(rad);
        return mkReal(Math.abs(t) < 1e-14 ? 0 : t);
      }
      case 'asin': {
        if (!isReal(x) || x.re < -1 || x.re > 1) throw new Error('Math ERROR');
        return mkReal(fromRadians(Math.asin(x.re), u));
      }
      case 'acos': {
        if (!isReal(x) || x.re < -1 || x.re > 1) throw new Error('Math ERROR');
        return mkReal(fromRadians(Math.acos(x.re), u));
      }
      case 'atan': {
        if (!isReal(x)) throw new Error('Math ERROR');
        return mkReal(fromRadians(Math.atan(x.re), u));
      }
      case 'sinh':
        return mkReal(Math.sinh(x.re));
      case 'cosh':
        return mkReal(Math.cosh(x.re));
      case 'tanh':
        return mkReal(Math.tanh(x.re));
      case 'asinh':
        return mkReal(Math.asinh(x.re));
      case 'acosh':
        if (x.re < 1) throw new Error('Math ERROR');
        return mkReal(Math.acosh(x.re));
      case 'atanh':
        if (x.re <= -1 || x.re >= 1) throw new Error('Math ERROR');
        return mkReal(Math.atanh(x.re));
      case 'log': {
        if (x.re <= 0 || !isReal(x)) throw new Error('Math ERROR');
        return mkReal(Math.log10(x.re));
      }
      case 'ln': {
        if (!isReal(x)) {
          return { re: Math.log(cAbs(x)), im: cArg(x) };
        }
        if (x.re <= 0) throw new Error('Math ERROR');
        return mkReal(Math.log(x.re));
      }
      case 'exp':
        if (!isReal(x)) {
          const er = Math.exp(x.re);
          return { re: er * Math.cos(x.im), im: er * Math.sin(x.im) };
        }
        return mkReal(Math.exp(x.re));
      case 'pow10':
        return cPow(mkReal(10), x, this.ctx.mode === 'CMPLX');
      case 'sqrt':
        return cPow(x, mkReal(0.5), this.ctx.mode === 'CMPLX');
      case 'cbrt':
        return mkReal(Math.cbrt(x.re));
      case 'Abs':
        return mkReal(cAbs(x));
      case 'Arg':
        return mkReal(fromRadians(cArg(x), u));
      case 'Conjg':
        return { re: x.re, im: -x.im };
      case 'Rnd': {
        const { numberFormat, fixDigits, sciDigits } = this.ctx.setup;
        if (numberFormat === 'FIX') {
          return mkReal(Number(x.re.toFixed(Math.max(0, Math.min(9, fixDigits)))));
        }
        if (numberFormat === 'SCI') {
          const sig = sciDigits === 0 ? 10 : Math.max(1, Math.min(10, sciDigits));
          return mkReal(Number(x.re.toPrecision(sig)));
        }
        return mkReal(Number(x.re.toPrecision(10)));
      }
      case 'Not':
        return mkReal(~(Math.trunc(x.re) | 0));
      case 'Neg':
        return mkReal(-(Math.trunc(x.re) | 0));
      case 'Pol': {
        if (args.length < 2) throw new Error('Argument ERROR');
        const r = Math.hypot(args[0].re, args[1].re);
        const theta = fromRadians(Math.atan2(args[1].re, args[0].re), u);
        this.ctx.onStoreVar?.('X', r);
        this.ctx.onStoreVar?.('Y', theta);
        this.ctx.onSecondary?.('θ', theta);
        return mkReal(r);
      }
      case 'Rec': {
        if (args.length < 2) throw new Error('Argument ERROR');
        const r = args[0].re;
        const rad = toRadians(args[1].re, u);
        const rx = r * Math.cos(rad);
        const ry = r * Math.sin(rad);
        this.ctx.onStoreVar?.('X', rx);
        this.ctx.onStoreVar?.('Y', ry);
        this.ctx.onSecondary?.('Y', ry);
        return mkReal(rx);
      }
      case 'RanInt': {
        if (args.length < 2) throw new Error('Argument ERROR');
        const a = args[0].re;
        const b = args[1].re;
        if (!Number.isInteger(a) || !Number.isInteger(b) || a > b || Math.abs(a) >= 1e10 || Math.abs(b) >= 1e10) {
          throw new Error('Math ERROR');
        }
        return mkReal(Math.floor(Math.random() * (b - a + 1)) + a);
      }
      case 'GCD': {
        if (args.length < 2) throw new Error('Argument ERROR');
        return mkReal(gcd(args[0].re, args[1].re));
      }
      case 'LCM': {
        if (args.length < 2) throw new Error('Argument ERROR');
        return mkReal(lcm(args[0].re, args[1].re));
      }
      default:
        throw new Error('Syntax ERROR');
    }
  }

  private evalTemplate(node: ExprNode): Val {
    switch (node.kind) {
      case 'frac': {
        if (node.slots[0].length === 0 || node.slots[1].length === 0) throw new Error('Syntax ERROR');
        const num = evaluateToVal(node.slots[0], this.ctx);
        const den = evaluateToVal(node.slots[1], this.ctx);
        return cDiv(num, den);
      }
      case 'mixed_frac': {
        if (node.slots.some((s) => s.length === 0)) throw new Error('Syntax ERROR');
        const w = evaluateToVal(node.slots[0], this.ctx);
        const num = evaluateToVal(node.slots[1], this.ctx);
        const den = evaluateToVal(node.slots[2], this.ctx);
        const frac = cDiv(num, den);
        return w.re < 0 ? cSub(w, frac) : cAdd(w, frac);
      }
      case 'sqrt': {
        if (node.slots[0].length === 0) throw new Error('Syntax ERROR');
        const v = evaluateToVal(node.slots[0], this.ctx);
        return cPow(v, mkReal(0.5), this.ctx.mode === 'CMPLX');
      }
      case 'cbrt': {
        if (node.slots[0].length === 0) throw new Error('Syntax ERROR');
        const v = evaluateToVal(node.slots[0], this.ctx);
        return mkReal(Math.cbrt(v.re));
      }
      case 'nroot': {
        if (node.slots[0].length === 0 || node.slots[1].length === 0) throw new Error('Syntax ERROR');
        const idx = evaluateToVal(node.slots[0], this.ctx);
        const rad = evaluateToVal(node.slots[1], this.ctx);
        if (idx.re === 0) throw new Error('Math ERROR');
        if (rad.re < 0 && Number.isInteger(idx.re) && idx.re % 2 !== 0) {
          return mkReal(-Math.pow(-rad.re, 1 / idx.re));
        }
        return cPow(rad, mkReal(1 / idx.re), this.ctx.mode === 'CMPLX');
      }
      case 'pow10': {
        if (node.slots[0].length === 0) throw new Error('Syntax ERROR');
        const exp = evaluateToVal(node.slots[0], this.ctx);
        return cPow(mkReal(10), exp, this.ctx.mode === 'CMPLX');
      }
      case 'powe': {
        if (node.slots[0].length === 0) throw new Error('Syntax ERROR');
        const exp = evaluateToVal(node.slots[0], this.ctx);
        if (!isReal(exp)) {
          const er = Math.exp(exp.re);
          return { re: er * Math.cos(exp.im), im: er * Math.sin(exp.im) };
        }
        return mkReal(Math.exp(exp.re));
      }
      case 'logbase': {
        if (node.slots[0].length === 0 || node.slots[1].length === 0) throw new Error('Syntax ERROR');
        const b = evaluateToVal(node.slots[0], this.ctx);
        const a = evaluateToVal(node.slots[1], this.ctx);
        if (b.re <= 0 || b.re === 1 || a.re <= 0) throw new Error('Math ERROR');
        return mkReal(Math.log(a.re) / Math.log(b.re));
      }
      case 'abs': {
        if (node.slots[0].length === 0) throw new Error('Syntax ERROR');
        const v = evaluateToVal(node.slots[0], this.ctx);
        return mkReal(cAbs(v));
      }
      case 'integral': {
        if (node.slots.some((s) => s.length === 0)) throw new Error('Syntax ERROR');
        const lo = evaluateToVal(node.slots[1], this.ctx).re;
        const hi = evaluateToVal(node.slots[2], this.ctx).re;
        const f = (x: number) =>
          evaluateToVal(node.slots[0], {
            ...this.ctx,
            vars: { ...this.ctx.vars, X: x },
          }).re;
        return mkReal(numericalIntegral(f, lo, hi));
      }
      case 'deriv': {
        if (node.slots.some((s) => s.length === 0)) throw new Error('Syntax ERROR');
        const x0 = evaluateToVal(node.slots[1], this.ctx).re;
        const f = (x: number) =>
          evaluateToVal(node.slots[0], {
            ...this.ctx,
            vars: { ...this.ctx.vars, X: x },
          }).re;
        return mkReal(numericalDerivative(f, x0));
      }
      case 'sum': {
        if (node.slots.some((s) => s.length === 0)) throw new Error('Syntax ERROR');
        const start = evaluateToVal(node.slots[1], this.ctx).re;
        const end = evaluateToVal(node.slots[2], this.ctx).re;
        const f = (x: number) =>
          evaluateToVal(node.slots[0], {
            ...this.ctx,
            vars: { ...this.ctx.vars, X: x },
          }).re;
        return mkReal(numericalSummation(f, start, end));
      }
      default:
        throw new Error('Syntax ERROR');
    }
  }

  private applyPostfix(v: Val, op: string): Val {
    switch (op) {
      case '!':
        if (!isReal(v)) throw new Error('Math ERROR');
        return mkReal(factorial(v.re));
      case '%':
        return { re: v.re / 100, im: v.im / 100 };
      case 'sq':
        return cMul(v, v);
      case 'cb':
        return cMul(cMul(v, v), v);
      case 'inv':
        return cDiv(mkReal(1), v);
      case 'rad_mark':
        return mkReal(fromRadians(v.re, this.ctx.angleUnit));
      case 'gra_mark':
        return mkReal(fromRadians((v.re * Math.PI) / 200, this.ctx.angleUnit));
      default:
        throw new Error('Syntax ERROR');
    }
  }

  private applyInfix(a: Val, op: string, b: Val): Val {
    switch (op) {
      case ':':
        return b;
      case '+':
        return cAdd(a, b);
      case '-':
        return cSub(a, b);
      case '*':
        return cMul(a, b);
      case '/':
        return cDiv(a, b);
      case '^':
        return cPow(a, b, this.ctx.mode === 'CMPLX');
      case 'EXP10':
        return cMul(a, cPow(mkReal(10), b, false));
      case 'nPr':
        return mkReal(nPr(a.re, b.re));
      case 'nCr':
        return mkReal(nCr(a.re, b.re));
      case '∠': {
        if (this.ctx.mode !== 'CMPLX') throw new Error('Syntax ERROR');
        const rad = toRadians(b.re, this.ctx.angleUnit);
        return { re: a.re * Math.cos(rad), im: a.re * Math.sin(rad) };
      }
      case 'divR': {
        if (!Number.isInteger(a.re) || !Number.isInteger(b.re) || b.re === 0) {
          throw new Error('Math ERROR');
        }
        const q = Math.trunc(a.re / b.re);
        const r = a.re - q * b.re;
        this.ctx.onSecondary?.('R', r);
        return mkReal(q);
      }
      case 'and':
        return mkReal((Math.trunc(a.re) | 0) & (Math.trunc(b.re) | 0));
      case 'or':
        return mkReal((Math.trunc(a.re) | 0) | (Math.trunc(b.re) | 0));
      case 'xor':
        return mkReal((Math.trunc(a.re) | 0) ^ (Math.trunc(b.re) | 0));
      case 'xnor':
        return mkReal(~((Math.trunc(a.re) | 0) ^ (Math.trunc(b.re) | 0)));
      case '=':
        return mkReal(Math.abs(a.re - b.re) < 1e-10 && Math.abs(a.im - b.im) < 1e-10 ? 1 : 0);
      case '≠':
        return mkReal(Math.abs(a.re - b.re) >= 1e-10 || Math.abs(a.im - b.im) >= 1e-10 ? 1 : 0);
      case '<':
        return mkReal(a.re < b.re - 1e-11 ? 1 : 0);
      case '>':
        return mkReal(a.re > b.re + 1e-11 ? 1 : 0);
      case '≤':
        return mkReal(a.re <= b.re + 1e-11 ? 1 : 0);
      case '≥':
        return mkReal(a.re >= b.re - 1e-11 ? 1 : 0);
      default:
        throw new Error('Syntax ERROR');
    }
  }
}

export function evaluateToVal(nodes: ExprNode[], ctx: EvalContext): Val {
  const tokens = tokenizeNodes(nodes, ctx.baseMode, ctx.mode);
  if (tokens.length <= 1) throw new Error('Syntax ERROR');
  const parser = new PrattParser(tokens, ctx);
  const val = parser.parseExpression(0);
  if (!parser.isAtEnd()) {
    throw new Error('Syntax ERROR');
  }
  if (
    !Number.isFinite(val.re) ||
    !Number.isFinite(val.im) ||
    Math.abs(val.re) >= 1e100 ||
    Math.abs(val.im) >= 1e100
  ) {
    throw new Error('Math ERROR');
  }
  return val;
}

const COMPARE_OPS = new Set(['=', '≠', '<', '>', '≤', '≥']);

export function evaluateExpression(nodes: ExprNode[], ctx: EvalContext): ExactResult {
  let secondary: { label: string; value: number } | undefined;
  const wrappedCtx: EvalContext = {
    ...ctx,
    onSecondary: (label, value) => {
      secondary = { label, value: casioPrecision(value) };
    },
  };

  const val = evaluateToVal(nodes, wrappedCtx);

  const hasComparison = nodes.some((n) => n.kind === 'char' && COMPARE_OPS.has(n.value));
  if (ctx.mode === 'VERIFY' || (ctx.mode === 'COMP' && hasComparison)) {
    const isTrue = Math.abs(val.re) > 0.5;
    return {
      kind: 'boolean',
      numeric: isTrue ? 1 : 0,
      text: isTrue ? 'TRUE' : 'FALSE',
    };
  }

  if (ctx.mode === 'BASE-N') {
    const truncVal = Math.trunc(val.re);
    if (ctx.baseMode === 'BIN') {
      if (truncVal < -32768 || truncVal > 32767) throw new Error('Math ERROR');
    } else if (truncVal < -2147483648 || truncVal > 2147483647) {
      throw new Error('Math ERROR');
    }
    const intVal = truncVal | 0;
    return {
      kind: 'basen',
      numeric: intVal,
      baseVal: intVal,
      baseMode: ctx.baseMode,
    };
  }

  const re = casioPrecision(val.re);
  const im = casioPrecision(val.im);

  if (ctx.mode === 'CMPLX' && Math.abs(im) >= 1e-12) {
    const c: ComplexVal = { re, im };
    return {
      kind: 'complex',
      numeric: Math.hypot(re, im),
      complex: c,
      secondary,
    };
  }

  const isMathO = ctx.setup.ioFormat === 'MthIO' && ctx.setup.mathOutput === 'MathO';
  const isLineO = ctx.setup.ioFormat === 'LineIO' && ctx.setup.mathOutput === 'LineO';
  const allowExact =
    (isMathO || isLineO) &&
    ctx.setup.numberFormat !== 'FIX' &&
    ctx.setup.numberFormat !== 'SCI';

  const exact = recognizeExact(re, allowExact, isMathO);
  if (secondary) exact.secondary = secondary;
  return exact;
}

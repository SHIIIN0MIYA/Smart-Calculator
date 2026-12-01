/**
 * BigDec - Arbitrary-Precision Decimal Math Engine (Zero Dependencies)
 * Represents numbers as m * 10^e where m is BigInt and e is JS integer.
 * Default working precision: 76 significant digits (displays cleanly up to 50-60 digits).
 */
(function (root) {
  'use strict';

  const DEFAULT_PREC = 76;
  const POW10_CACHE = new Map();
  const CONST_CACHE = { pi: new Map(), e: new Map(), ln2: new Map(), ln10: new Map() };
  const MAX_CONST_CACHE_ENTRIES = 8;

  function cacheConst(map, key, val) {
    if (map.size >= MAX_CONST_CACHE_ENTRIES) {
      const oldest = map.keys().next().value;
      map.delete(oldest);
    }
    map.set(key, val);
    return val;
  }

  function pow10(n) {
    if (n <= 0) return 1n;
    let cached = POW10_CACHE.get(n);
    if (cached !== undefined) return cached;
    cached = 10n ** BigInt(n);
    if (n <= 240 && POW10_CACHE.size < 180) POW10_CACHE.set(n, cached);
    return cached;
  }

  function bigAbs(n) {
    return n < 0n ? -n : n;
  }

  function digitCount(n) {
    const a = bigAbs(n);
    if (a === 0n) return 1;
    return a.toString().length;
  }

  // Round BigInt n divided by 10^shift (half away from zero)
  function roundShift(n, shift) {
    if (shift <= 0) return n * pow10(-shift);
    const neg = n < 0n;
    const a = neg ? -n : n;
    const d = pow10(shift);
    const half = d >> 1n;
    const q = (a + half) / d;
    return neg ? -q : q;
  }

  // Strip trailing decimal zeros from mantissa to keep representation compact
  function trimTrailingZeros(m, e) {
    if (m === 0n) return { m: 0n, e: 0 };
    // Fast chunk stripping
    while (m % 100000000n === 0n) { m /= 100000000n; e += 8; }
    while (m % 10000n === 0n) { m /= 10000n; e += 4; }
    while (m % 10n === 0n) { m /= 10n; e += 1; }
    return { m, e };
  }

  class BigDec {
    constructor(m, e) {
      if (m === 0n) {
        this.m = 0n;
        this.e = 0;
      } else {
        this.m = m;
        this.e = e;
      }
    }

    static from(val) {
      if (val instanceof BigDec) return val;
      if (typeof val === 'bigint') return new BigDec(val, 0);
      if (typeof val === 'number') {
        if (!Number.isFinite(val)) throw new Error('数值溢出或无定义');
        if (val === 0) return BigDec.ZERO;
        return BigDec.parse(val.toString());
      }
      if (typeof val === 'string') return BigDec.parse(val);
      throw new Error('无法解析数值: ' + String(val));
    }

    static parse(str) {
      let s = String(str).trim().replace(/,/g, '');
      if (!s) throw new Error('空数值');
      let neg = false;
      if (s[0] === '-') { neg = true; s = s.slice(1); }
      else if (s[0] === '+') { s = s.slice(1); }

      let exp = 0;
      const eIdx = s.search(/[eE]/);
      if (eIdx !== -1) {
        exp = parseInt(s.slice(eIdx + 1), 10);
        if (Number.isNaN(exp)) throw new Error('无效的科学计数法: ' + str);
        s = s.slice(0, eIdx);
      }

      const dotIdx = s.indexOf('.');
      let digits;
      if (dotIdx !== -1) {
        const fracLen = s.length - dotIdx - 1;
        exp -= fracLen;
        digits = s.slice(0, dotIdx) + s.slice(dotIdx + 1);
      } else {
        digits = s;
      }

      if (!/^\d+$/.test(digits)) throw new Error('无效数字: ' + str);
      let m = BigInt(digits);
      if (m === 0n) return BigDec.ZERO;
      if (neg) m = -m;
      const t = trimTrailingZeros(m, exp);
      return new BigDec(t.m, t.e);
    }

    isZero() { return this.m === 0n; }
    isNeg() { return this.m < 0n; }
    isPos() { return this.m > 0n; }
    sign() { return this.m === 0n ? 0 : (this.m < 0n ? -1 : 1); }

    neg() { return this.m === 0n ? BigDec.ZERO : new BigDec(-this.m, this.e); }
    abs() { return this.m < 0n ? new BigDec(-this.m, this.e) : this; }

    roundPrec(prec = DEFAULT_PREC) {
      if (this.m === 0n) return BigDec.ZERO;
      const len = digitCount(this.m);
      if (len <= prec) {
        const t = trimTrailingZeros(this.m, this.e);
        return new BigDec(t.m, t.e);
      }
      const shift = len - prec;
      const rm = roundShift(this.m, shift);
      const t = trimTrailingZeros(rm, this.e + shift);
      return new BigDec(t.m, t.e);
    }

    // Order of magnitude: floor(log10(|this|))
    mag() {
      if (this.m === 0n) return -Infinity;
      return digitCount(this.m) + this.e - 1;
    }

    cmp(other) {
      const b = BigDec.from(other);
      if (this.m === 0n && b.m === 0n) return 0;
      if (this.m <= 0n && b.m > 0n) return -1;
      if (this.m >= 0n && b.m < 0n) return 1;
      if (this.m < 0n && b.m === 0n) return -1;
      if (this.m > 0n && b.m === 0n) return 1;

      const ma = this.mag();
      const mb = b.mag();
      const s = this.m > 0n ? 1 : -1;
      if (ma !== mb) return ma > mb ? s : -s;

      if (this.e === b.e) return this.m > b.m ? 1 : (this.m < b.m ? -1 : 0);
      if (this.e > b.e) {
        const am = this.m * pow10(this.e - b.e);
        return am > b.m ? 1 : (am < b.m ? -1 : 0);
      } else {
        const bm = b.m * pow10(b.e - this.e);
        return this.m > bm ? 1 : (this.m < bm ? -1 : 0);
      }
    }

    eq(other) { return this.cmp(other) === 0; }
    lt(other) { return this.cmp(other) < 0; }
    lte(other) { return this.cmp(other) <= 0; }
    gt(other) { return this.cmp(other) > 0; }
    gte(other) { return this.cmp(other) >= 0; }

    add(other, prec = DEFAULT_PREC) {
      const b = BigDec.from(other);
      if (this.m === 0n) return b;
      if (b.m === 0n) return this;

      const ma = this.mag();
      const mb = b.mag();
      if (ma - mb > prec + 12) return this.roundPrec(prec);
      if (mb - ma > prec + 12) return b.roundPrec(prec);

      let m, e;
      if (this.e >= b.e) {
        m = this.m * pow10(this.e - b.e) + b.m;
        e = b.e;
      } else {
        m = this.m + b.m * pow10(b.e - this.e);
        e = this.e;
      }
      if (m === 0n) return BigDec.ZERO;
      return new BigDec(m, e).roundPrec(prec + 4);
    }

    sub(other, prec = DEFAULT_PREC) {
      return this.add(BigDec.from(other).neg(), prec);
    }

    mul(other, prec = DEFAULT_PREC) {
      const b = BigDec.from(other);
      if (this.m === 0n || b.m === 0n) return BigDec.ZERO;
      const m = this.m * b.m;
      const e = this.e + b.e;
      return new BigDec(m, e).roundPrec(prec);
    }

    div(other, prec = DEFAULT_PREC) {
      const b = BigDec.from(other);
      if (b.m === 0n) throw new Error('除数不能为零');
      if (this.m === 0n) return BigDec.ZERO;

      const neg = (this.m < 0n) !== (b.m < 0n);
      const am = bigAbs(this.m);
      const bm = bigAbs(b.m);
      const la = digitCount(am);
      const lb = digitCount(bm);

      // Ensure quotient has at least prec + 2 digits
      const shift = Math.max(0, prec + 2 - (la - lb));
      const scaled = am * pow10(shift);
      const q = scaled / bm;
      const rem = scaled % bm;
      // Round half away from zero
      const rq = (rem * 2n >= bm) ? q + 1n : q;
      const finalM = neg ? -rq : rq;
      const finalE = this.e - b.e - shift;
      return new BigDec(finalM, finalE).roundPrec(prec);
    }

    isInt() {
      if (this.m === 0n) return true;
      const t = trimTrailingZeros(this.m, this.e);
      return t.e >= 0;
    }

    toBigInt() {
      const t = trimTrailingZeros(this.m, this.e);
      if (t.e >= 0) return t.m * pow10(t.e);
      return t.m / pow10(-t.e);
    }

    floor() {
      if (this.m === 0n) return BigDec.ZERO;
      const t = trimTrailingZeros(this.m, this.e);
      if (t.e >= 0) return new BigDec(t.m, t.e);
      const d = pow10(-t.e);
      let q = t.m / d;
      const r = t.m % d;
      if (r < 0n) q -= 1n;
      return new BigDec(q, 0);
    }

    ceil() {
      return this.neg().floor().neg();
    }

    roundToInt() {
      if (this.m === 0n) return BigDec.ZERO;
      const t = trimTrailingZeros(this.m, this.e);
      if (t.e >= 0) return new BigDec(t.m, t.e);
      return new BigDec(roundShift(t.m, -t.e), 0);
    }

    mod(other, prec = DEFAULT_PREC) {
      const b = BigDec.from(other);
      if (b.m === 0n) throw new Error('取模除数不能为零');
      const q = this.div(b, prec + 8).floor();
      return this.sub(q.mul(b, prec + 8), prec);
    }

    toNumber() {
      if (this.m === 0n) return 0;
      const r = this.roundPrec(17);
      return Number(r.m.toString() + 'e' + r.e);
    }

    powInt(n, prec = DEFAULT_PREC) {
      let exp = typeof n === 'bigint' ? n : BigInt(n);
      if (exp === 0n) return BigDec.ONE;
      if (this.m === 0n) {
        if (exp < 0n) throw new Error('0 的负次幂无定义');
        return BigDec.ZERO;
      }
      let negExp = false;
      if (exp < 0n) { negExp = true; exp = -exp; }

      // Exact integer power optimization for reasonable size
      if (this.isInt() && !negExp && exp <= 500n) {
        const baseInt = this.toBigInt();
        const estDigits = Number(exp) * digitCount(baseInt);
        if (estDigits <= Math.max(prec, 200)) {
          return new BigDec(baseInt ** exp, 0);
        }
      }

      const workP = prec + 12;
      let result = BigDec.ONE;
      let base = this.roundPrec(workP);
      let e = exp;
      while (e > 0n) {
        if (e & 1n) result = result.mul(base, workP);
        e >>= 1n;
        if (e > 0n) base = base.mul(base, workP);
      }
      if (negExp) result = BigDec.ONE.div(result, workP);
      return result.roundPrec(prec);
    }

    sqrt(prec = DEFAULT_PREC) {
      if (this.m === 0n) return BigDec.ZERO;
      if (this.m < 0n) throw new Error('负数不能在实数范围内开平方根');
      const workP = prec + 10;

      // Initial guess via magnitude
      const mag = this.mag();
      const halfMag = Math.floor(mag / 2);
      const scaled = new BigDec(this.m, this.e - 2 * halfMag).toNumber();
      let y = BigDec.from(Math.sqrt(scaled));
      y = new BigDec(y.m, y.e + halfMag);

      let curP = 16;
      while (curP < workP) {
        curP = Math.min(workP, curP * 2);
        const yNext = y.add(this.div(y, curP + 4), curP + 4).mul(BigDec.HALF, curP + 4);
        y = yNext;
      }
      // One final polish step
      y = y.add(this.div(y, workP + 4), workP + 4).mul(BigDec.HALF, workP + 4);
      return y.roundPrec(prec);
    }

    nthRoot(nVal, prec = DEFAULT_PREC) {
      const nDec = BigDec.from(nVal);
      if (!nDec.isInt() || nDec.lte(BigDec.ZERO)) {
        return this.pow(BigDec.ONE.div(nDec, prec + 10), prec);
      }
      const n = nDec.toBigInt();
      if (n === 1n) return this.roundPrec(prec);
      if (n === 2n) return this.sqrt(prec);
      if (this.m === 0n) return BigDec.ZERO;

      const isOdd = (n % 2n) !== 0n;
      if (this.m < 0n) {
        if (!isOdd) throw new Error('负数不能开偶次实数根');
        return this.neg().nthRoot(n, prec).neg();
      }

      const workP = prec + 12;
      const nNum = Number(n);
      const mag = this.mag();
      const rootMag = Math.floor(mag / nNum);
      const scaled = new BigDec(this.m, this.e - rootMag * nNum).toNumber();
      let y = BigDec.from(Math.pow(scaled, 1 / nNum));
      y = new BigDec(y.m, y.e + rootMag);

      const nMinus1 = new BigDec(n - 1n, 0);
      const nBig = new BigDec(n, 0);
      let curP = 15;
      while (curP < workP) {
        curP = Math.min(workP, curP * 2);
        const p = curP + 4;
        const yp = y.powInt(n - 1n, p);
        y = nMinus1.mul(y, p).add(this.div(yp, p), p).div(nBig, p);
      }
      const yp = y.powInt(n - 1n, workP + 4);
      y = nMinus1.mul(y, workP + 4).add(this.div(yp, workP + 4), workP + 4).div(nBig, workP + 4);
      return y.roundPrec(prec);
    }

    // Machin-like formula for PI: pi/4 = 4*atan(1/5) - atan(1/239)
    static PI(prec = DEFAULT_PREC) {
      const cached = CONST_CACHE.pi.get(prec);
      if (cached) return cached;
      const extra = 12;
      const scale = pow10(prec + extra);

      function atanInv(kBig) {
        const k2 = kBig * kBig;
        let term = scale / kBig;
        let sum = term;
        let i = 1n;
        while (term !== 0n) {
          term = term / k2;
          const contrib = term / (2n * i + 1n);
          if (contrib === 0n) break;
          sum = (i & 1n) ? (sum - contrib) : (sum + contrib);
          i += 1n;
        }
        return sum;
      }

      const piInt = 4n * (4n * atanInv(5n) - atanInv(239n));
      const res = new BigDec(piInt, -(prec + extra)).roundPrec(prec);
      return cacheConst(CONST_CACHE.pi, prec, res);
    }

    static E(prec = DEFAULT_PREC) {
      const cached = CONST_CACHE.e.get(prec);
      if (cached) return cached;
      const extra = 10;
      const scale = pow10(prec + extra);
      let sum = scale;
      let term = scale;
      let i = 1n;
      while (term !== 0n) {
        term = term / i;
        sum += term;
        i += 1n;
      }
      const res = new BigDec(sum, -(prec + extra)).roundPrec(prec);
      return cacheConst(CONST_CACHE.e, prec, res);
    }

    // Fast ln(small integer) using atanh series
    static _lnInt(k, prec) {
      const extra = 12;
      const scale = pow10(prec + extra);
      // ln(1 + 1/m) = 2 * sum( 1 / ((2i+1) * (2m+1)^(2i+1)) )
      function lnRatio(num, den) {
        // ln(num/den), z = (num-den)/(num+den)
        const a = BigInt(num - den);
        const b = BigInt(num + den);
        const a2 = a * a;
        const b2 = b * b;
        let term = (scale * a) / b;
        let sum = term;
        let i = 1n;
        while (term !== 0n) {
          term = (term * a2) / b2;
          const contrib = term / (2n * i + 1n);
          if (contrib === 0n) break;
          sum += contrib;
          i += 1n;
        }
        return 2n * sum;
      }
      if (k === 2) {
        // ln(2) = 2*ln(4/3) + ln(9/8)
        const val = 2n * lnRatio(4, 3) + lnRatio(9, 8);
        return new BigDec(val, -(prec + extra)).roundPrec(prec);
      }
      if (k === 10) {
        // ln(10) = 3*ln(2) + ln(10/8) = 3*ln(2) + ln(5/4)
        const ln2 = BigDec.LN2(prec + 4);
        const ln54 = new BigDec(lnRatio(5, 4), -(prec + extra)).roundPrec(prec + 4);
        return ln2.mul(BigDec.from(3), prec + 4).add(ln54, prec + 4).roundPrec(prec);
      }
      throw new Error('unsupported');
    }

    static LN2(prec = DEFAULT_PREC) {
      const cached = CONST_CACHE.ln2.get(prec);
      if (cached) return cached;
      const res = BigDec._lnInt(2, prec);
      return cacheConst(CONST_CACHE.ln2, prec, res);
    }

    static LN10(prec = DEFAULT_PREC) {
      const cached = CONST_CACHE.ln10.get(prec);
      if (cached) return cached;
      const res = BigDec._lnInt(10, prec);
      return cacheConst(CONST_CACHE.ln10, prec, res);
    }

    static exp(xVal, prec = DEFAULT_PREC) {
      const x = BigDec.from(xVal);
      if (x.isZero()) return BigDec.ONE;
      if (x.abs().gt(BigDec.from(100000))) throw new Error('指数结果超出计算范围');

      const workP = prec + 14;
      const ln2 = BigDec.LN2(workP);
      // x = k * ln(2) + r, |r| <= ln(2)/2
      const kDec = x.div(ln2, 20).roundToInt();
      const k = Number(kDec.toBigInt());
      let r = x.sub(kDec.mul(ln2, workP), workP);

      // Halve r s times so |r| < 1e-4
      const s = 12;
      const divPow = BigDec.from(1 << s);
      r = r.div(divPow, workP);

      // Taylor series: 1 + r + r^2/2! + ...
      let sum = BigDec.ONE;
      let term = BigDec.ONE;
      const epsMag = -(workP + 2);
      for (let i = 1; i < 400; i++) {
        term = term.mul(r, workP).div(BigDec.from(i), workP);
        if (term.isZero() || term.mag() < epsMag) break;
        sum = sum.add(term, workP);
      }

      // Square s times
      for (let j = 0; j < s; j++) {
        sum = sum.mul(sum, workP);
      }

      // Multiply by 2^k
      if (k !== 0) {
        const twoK = BigDec.TWO.powInt(k, workP);
        sum = sum.mul(twoK, workP);
      }
      return sum.roundPrec(prec);
    }

    static ln(xVal, prec = DEFAULT_PREC) {
      const x = BigDec.from(xVal);
      if (x.lte(BigDec.ZERO)) throw new Error('对数的真数必须大于 0');
      if (x.eq(BigDec.ONE)) return BigDec.ZERO;

      const workP = prec + 14;
      // Normalize x = u * 10^k with u in [1, 10)
      const k = x.mag();
      let u = new BigDec(x.m, x.e - k).roundPrec(workP);

      // Repeated sqrt s times so u is very close to 1
      const s = 10;
      for (let j = 0; j < s; j++) {
        u = u.sqrt(workP);
      }

      // z = (u - 1) / (u + 1)
      const z = u.sub(BigDec.ONE, workP).div(u.add(BigDec.ONE, workP), workP);
      const z2 = z.mul(z, workP);
      let term = z;
      let sum = z;
      const epsMag = -(workP + 2);
      for (let i = 1; i < 500; i++) {
        term = term.mul(z2, workP);
        const contrib = term.div(BigDec.from(2 * i + 1), workP);
        if (contrib.isZero() || contrib.mag() < epsMag) break;
        sum = sum.add(contrib, workP);
      }

      let res = sum.mul(BigDec.from(2 * (1 << s)), workP);
      if (k !== 0) {
        res = res.add(BigDec.from(k).mul(BigDec.LN10(workP), workP), workP);
      }
      return res.roundPrec(prec);
    }

    static log10(xVal, prec = DEFAULT_PREC) {
      const x = BigDec.from(xVal);
      if (x.lte(BigDec.ZERO)) throw new Error('对数的真数必须大于 0');
      // Exact power of 10 check
      const t = trimTrailingZeros(x.m, x.e);
      if (t.m === 1n) return BigDec.from(t.e);
      const workP = prec + 10;
      return BigDec.ln(x, workP).div(BigDec.LN10(workP), workP).roundPrec(prec);
    }

    static logBase(baseVal, xVal, prec = DEFAULT_PREC) {
      const b = BigDec.from(baseVal);
      const x = BigDec.from(xVal);
      if (b.lte(BigDec.ZERO) || b.eq(BigDec.ONE)) throw new Error('对数的底数必须大于 0 且不等于 1');
      if (x.lte(BigDec.ZERO)) throw new Error('对数的真数必须大于 0');
      if (x.eq(BigDec.ONE)) return BigDec.ZERO;
      if (x.eq(b)) return BigDec.ONE;
      const workP = prec + 10;
      return BigDec.ln(x, workP).div(BigDec.ln(b, workP), workP).roundPrec(prec);
    }

    pow(yVal, prec = DEFAULT_PREC) {
      const y = BigDec.from(yVal);
      if (y.isZero()) return BigDec.ONE;
      if (this.isZero()) {
        if (y.isNeg()) throw new Error('0 的负次幂无定义');
        return BigDec.ZERO;
      }
      if (y.isInt()) {
        const yBig = y.toBigInt();
        if (yBig >= -100000n && yBig <= 100000n) {
          return this.powInt(yBig, prec);
        }
      }
      if (this.isNeg()) {
        // Check if y is a simple fraction p/q with odd q
        const r = BigDec.trySmallFraction(y);
        if (r && r.q % 2n === 1n) {
          const root = this.nthRoot(r.q, prec + 10);
          return root.powInt(r.p, prec);
        }
        throw new Error('负数的非整数次幂在实数范围内无定义');
      }
      const workP = prec + 12;
      return BigDec.exp(y.mul(BigDec.ln(this, workP), workP), workP).roundPrec(prec);
    }

    static trySmallFraction(dec) {
      // Check if dec is close to p/q for small odd q <= 25
      for (const q of [3, 5, 7, 9, 11, 13, 15]) {
        const prod = dec.mul(BigDec.from(q), 30);
        const rounded = prod.roundToInt();
        if (prod.sub(rounded, 30).abs().mag() < -20) {
          return { p: rounded.toBigInt(), q: BigInt(q) };
        }
      }
      return null;
    }

    // Core sin/cos in radians with full argument reduction
    static _sinCosRad(xVal, prec = DEFAULT_PREC) {
      const x = BigDec.from(xVal);
      if (x.isZero()) return { sin: BigDec.ZERO, cos: BigDec.ONE };

      const extraDigits = Math.max(0, x.mag() + 4);
      const workP = prec + 16 + extraDigits;
      const pi = BigDec.PI(workP);
      const halfPi = pi.mul(BigDec.HALF, workP);
      const twoPi = pi.mul(BigDec.TWO, workP);

      // Reduce to [-pi, pi]
      const k2 = x.div(twoPi, workP).roundToInt();
      let r = x.sub(k2.mul(twoPi, workP), workP);

      // Quadrant reduction via quarter turns q = round(r / (pi/2))
      const qDec = r.div(halfPi, 20).roundToInt();
      const q = ((Number(qDec.toBigInt()) % 4) + 4) % 4;
      const t = r.sub(qDec.mul(halfPi, workP), workP); // |t| <= pi/4

      const calcP = prec + 14;
      const tShort = t.roundPrec(calcP);
      const t2 = tShort.mul(tShort, calcP);
      const epsMag = -(calcP + 2);

      // sin(t) = t - t^3/3! + t^5/5! - ...
      let sinSum = tShort;
      let sinTerm = tShort;
      for (let i = 1; i < 400; i++) {
        sinTerm = sinTerm.mul(t2, calcP).div(BigDec.from((2 * i) * (2 * i + 1)), calcP).neg();
        if (sinTerm.isZero() || sinTerm.mag() < epsMag) break;
        sinSum = sinSum.add(sinTerm, calcP);
      }

      // cos(t) = 1 - t^2/2! + t^4/4! - ...
      let cosSum = BigDec.ONE;
      let cosTerm = BigDec.ONE;
      for (let i = 1; i < 400; i++) {
        cosTerm = cosTerm.mul(t2, calcP).div(BigDec.from((2 * i - 1) * (2 * i)), calcP).neg();
        if (cosTerm.isZero() || cosTerm.mag() < epsMag) break;
        cosSum = cosSum.add(cosTerm, calcP);
      }

      let s, c;
      if (q === 0) { s = sinSum; c = cosSum; }
      else if (q === 1) { s = cosSum; c = sinSum.neg(); }
      else if (q === 2) { s = sinSum.neg(); c = cosSum.neg(); }
      else { s = cosSum.neg(); c = sinSum; }

      // Snap near-zero values from exact multiples of pi/2 (only when argument reduction occurred,
      // so genuinely tiny angles like sin(1e-100) are never rounded to zero)
      const wasReduced = !k2.isZero() || !qDec.isZero();
      const snapMag = -(prec - 6);
      if (wasReduced) {
        if (!s.isZero() && s.mag() < snapMag) s = BigDec.ZERO;
        if (!c.isZero() && c.mag() < snapMag) c = BigDec.ZERO;
      }

      return { sin: s.roundPrec(prec), cos: c.roundPrec(prec) };
    }

    static sin(x, prec = DEFAULT_PREC) { return BigDec._sinCosRad(x, prec).sin; }
    static cos(x, prec = DEFAULT_PREC) { return BigDec._sinCosRad(x, prec).cos; }
    static tan(x, prec = DEFAULT_PREC) {
      const { sin, cos } = BigDec._sinCosRad(x, prec + 8);
      if (cos.isZero()) throw new Error('正切函数在此处无定义');
      return sin.div(cos, prec);
    }
    static cot(x, prec = DEFAULT_PREC) {
      const { sin, cos } = BigDec._sinCosRad(x, prec + 8);
      if (sin.isZero()) throw new Error('余切函数在此处无定义');
      return cos.div(sin, prec);
    }

    // Exact degree trig functions (guarantees sin(30°)=0.5, cos(90°)=0, tan(45°)=1 exactly!)
    static _normalizeDeg(degVal) {
      const d = BigDec.from(degVal);
      let r = d.mod(BigDec.from(360), DEFAULT_PREC + 8);
      if (r.isNeg()) r = r.add(BigDec.from(360), DEFAULT_PREC + 8);
      if (r.eq(BigDec.from(360))) r = BigDec.ZERO;
      return r;
    }

    static sinDeg(degVal, prec = DEFAULT_PREC) {
      const d = BigDec._normalizeDeg(degVal);
      if (d.eq(0) || d.eq(180)) return BigDec.ZERO;
      if (d.eq(90)) return BigDec.ONE;
      if (d.eq(270)) return BigDec.NEG_ONE;
      if (d.eq(30) || d.eq(150)) return BigDec.HALF;
      if (d.eq(210) || d.eq(330)) return BigDec.HALF.neg();
      const rad = d.mul(BigDec.PI(prec + 12), prec + 12).div(BigDec.from(180), prec + 12);
      return BigDec.sin(rad, prec);
    }

    static cosDeg(degVal, prec = DEFAULT_PREC) {
      const d = BigDec._normalizeDeg(degVal);
      if (d.eq(90) || d.eq(270)) return BigDec.ZERO;
      if (d.eq(0)) return BigDec.ONE;
      if (d.eq(180)) return BigDec.NEG_ONE;
      if (d.eq(60) || d.eq(300)) return BigDec.HALF;
      if (d.eq(120) || d.eq(240)) return BigDec.HALF.neg();
      const rad = d.mul(BigDec.PI(prec + 12), prec + 12).div(BigDec.from(180), prec + 12);
      return BigDec.cos(rad, prec);
    }

    static tanDeg(degVal, prec = DEFAULT_PREC) {
      const d = BigDec._normalizeDeg(degVal);
      if (d.eq(90) || d.eq(270)) throw new Error('tan(' + degVal.toString() + '°) 无定义');
      if (d.eq(0) || d.eq(180)) return BigDec.ZERO;
      if (d.eq(45) || d.eq(225)) return BigDec.ONE;
      if (d.eq(135) || d.eq(315)) return BigDec.NEG_ONE;
      const s = BigDec.sinDeg(d, prec + 10);
      const c = BigDec.cosDeg(d, prec + 10);
      return s.div(c, prec);
    }

    static cotDeg(degVal, prec = DEFAULT_PREC) {
      const d = BigDec._normalizeDeg(degVal);
      if (d.eq(0) || d.eq(180)) throw new Error('cot(' + degVal.toString() + '°) 无定义');
      if (d.eq(90) || d.eq(270)) return BigDec.ZERO;
      if (d.eq(45) || d.eq(225)) return BigDec.ONE;
      if (d.eq(135) || d.eq(315)) return BigDec.NEG_ONE;
      const s = BigDec.sinDeg(d, prec + 10);
      const c = BigDec.cosDeg(d, prec + 10);
      return c.div(s, prec);
    }

    // Inverse trig (returns radians)
    static atan(xVal, prec = DEFAULT_PREC) {
      let x = BigDec.from(xVal);
      if (x.isZero()) return BigDec.ZERO;
      const neg = x.isNeg();
      if (neg) x = x.neg();

      const workP = prec + 14;
      let inv = false;
      if (x.gt(BigDec.ONE)) {
        x = BigDec.ONE.div(x, workP);
        inv = true;
      }

      // Half-angle reduction 5 times: atan(x) = 2 * atan(x / (1 + sqrt(1 + x^2)))
      let halvings = 0;
      for (let j = 0; j < 6; j++) {
        if (x.lt(BigDec.from('0.03'))) break;
        const denom = BigDec.ONE.add(BigDec.ONE.add(x.mul(x, workP), workP).sqrt(workP), workP);
        x = x.div(denom, workP);
        halvings++;
      }

      const x2 = x.mul(x, workP);
      let term = x;
      let sum = x;
      const epsMag = -(workP + 2);
      for (let i = 1; i < 400; i++) {
        term = term.mul(x2, workP).neg();
        const contrib = term.div(BigDec.from(2 * i + 1), workP);
        if (contrib.isZero() || contrib.mag() < epsMag) break;
        sum = sum.add(contrib, workP);
      }

      if (halvings > 0) sum = sum.mul(BigDec.from(1 << halvings), workP);
      if (inv) sum = BigDec.PI(workP).mul(BigDec.HALF, workP).sub(sum, workP);
      if (neg) sum = sum.neg();
      return sum.roundPrec(prec);
    }

    static asin(xVal, prec = DEFAULT_PREC) {
      const x = BigDec.from(xVal);
      if (x.abs().gt(BigDec.ONE)) throw new Error('arcsin 的输入必须在 [-1, 1] 范围内');
      if (x.isZero()) return BigDec.ZERO;
      const workP = prec + 12;
      if (x.eq(BigDec.ONE)) return BigDec.PI(workP).mul(BigDec.HALF, workP).roundPrec(prec);
      if (x.eq(BigDec.NEG_ONE)) return BigDec.PI(workP).mul(BigDec.HALF, workP).neg().roundPrec(prec);
      const denom = BigDec.ONE.sub(x.mul(x, workP), workP).sqrt(workP);
      return BigDec.atan(x.div(denom, workP), prec);
    }

    static acos(xVal, prec = DEFAULT_PREC) {
      const x = BigDec.from(xVal);
      if (x.abs().gt(BigDec.ONE)) throw new Error('arccos 的输入必须在 [-1, 1] 范围内');
      const workP = prec + 12;
      if (x.eq(BigDec.ONE)) return BigDec.ZERO;
      if (x.eq(BigDec.NEG_ONE)) return BigDec.PI(workP).roundPrec(prec);
      if (x.isZero()) return BigDec.PI(workP).mul(BigDec.HALF, workP).roundPrec(prec);
      return BigDec.PI(workP).mul(BigDec.HALF, workP).sub(BigDec.asin(x, workP), workP).roundPrec(prec);
    }

    static acot(xVal, prec = DEFAULT_PREC) {
      // Standard principal range (0, pi)
      const x = BigDec.from(xVal);
      const workP = prec + 12;
      const halfPi = BigDec.PI(workP).mul(BigDec.HALF, workP);
      return halfPi.sub(BigDec.atan(x, workP), workP).roundPrec(prec);
    }

    static sinh(xVal, prec = DEFAULT_PREC) {
      const workP = prec + 10;
      const ep = BigDec.exp(xVal, workP);
      const em = BigDec.ONE.div(ep, workP);
      return ep.sub(em, workP).mul(BigDec.HALF, workP).roundPrec(prec);
    }

    static cosh(xVal, prec = DEFAULT_PREC) {
      const workP = prec + 10;
      const ep = BigDec.exp(xVal, workP);
      const em = BigDec.ONE.div(ep, workP);
      return ep.add(em, workP).mul(BigDec.HALF, workP).roundPrec(prec);
    }

    static tanh(xVal, prec = DEFAULT_PREC) {
      const workP = prec + 10;
      const ep = BigDec.exp(xVal, workP);
      const em = BigDec.ONE.div(ep, workP);
      return ep.sub(em, workP).div(ep.add(em, workP), workP).roundPrec(prec);
    }

    static factorial(nVal) {
      const d = BigDec.from(nVal);
      if (!d.isInt() || d.isNeg()) throw new Error('阶乘仅支持非负整数');
      const n = d.toBigInt();
      if (n > 2000n) throw new Error('阶乘数值过大（上限 2000!）');
      let res = 1n;
      for (let i = 2n; i <= n; i++) res *= i;
      return new BigDec(res, 0);
    }

    static gcdBigInt(a, b) {
      a = bigAbs(a);
      b = bigAbs(b);
      while (b !== 0n) { const t = a % b; a = b; b = t; }
      return a;
    }

    static nCr(nVal, rVal) {
      const dn = BigDec.from(nVal), dr = BigDec.from(rVal);
      if (!dn.isInt() || !dr.isInt() || dn.isNeg() || dr.isNeg()) throw new Error('组合数需要非负整数');
      const n = dn.toBigInt(), r = dr.toBigInt();
      if (r > n) return BigDec.ZERO;
      if (n > 5000n) throw new Error('组合数参数过大');
      const k = r < n - r ? r : n - r;
      let res = 1n;
      for (let i = 1n; i <= k; i++) {
        res = (res * (n - k + i)) / i;
      }
      return new BigDec(res, 0);
    }

    static nPr(nVal, rVal) {
      const dn = BigDec.from(nVal), dr = BigDec.from(rVal);
      if (!dn.isInt() || !dr.isInt() || dn.isNeg() || dr.isNeg()) throw new Error('排列数需要非负整数');
      const n = dn.toBigInt(), r = dr.toBigInt();
      if (r > n) return BigDec.ZERO;
      if (n > 2000n) throw new Error('排列数参数过大');
      let res = 1n;
      for (let i = 0n; i < r; i++) res *= (n - i);
      return new BigDec(res, 0);
    }

    // Format nicely for display up to displayDigits significant digits
    format(displayDigits = 50, options = {}) {
      if (this.m === 0n) return '0';
      const { maxFixedExp = 18, minFixedExp = -8 } = options;

      // Round to displayDigits
      const r = this.roundPrec(displayDigits);
      if (r.m === 0n) return '0';

      const neg = r.m < 0n;
      const digits = bigAbs(r.m).toString();
      const len = digits.length;
      const exp = r.e;
      const mag = len + exp - 1; // position of leading digit

      // Clean exact integer without scientific notation up to 60 digits if exact!
      if (exp >= 0 && mag < Math.max(maxFixedExp, 36) && len + exp <= 60) {
        return (neg ? '-' : '') + digits + '0'.repeat(exp);
      }

      // Fixed notation for moderate magnitudes
      if (mag >= minFixedExp && mag < maxFixedExp) {
        let str;
        if (exp >= 0) {
          str = digits + '0'.repeat(exp);
        } else {
          const split = len + exp;
          if (split > 0) {
            str = digits.slice(0, split) + '.' + digits.slice(split);
          } else {
            str = '0.' + '0'.repeat(-split) + digits;
          }
          // Trim trailing zeros after decimal point
          str = str.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
        }
        return (neg ? '-' : '') + str;
      }

      // Scientific notation
      let mantissa = digits[0] + (len > 1 ? '.' + digits.slice(1) : '');
      mantissa = mantissa.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
      return (neg ? '-' : '') + mantissa + ' × 10^' + mag;
    }

    formatScientific(displayDigits = 50) {
      if (this.m === 0n) return '0 × 10^0';
      const r = this.roundPrec(displayDigits);
      if (r.m === 0n) return '0 × 10^0';
      const neg = r.m < 0n;
      const digits = bigAbs(r.m).toString();
      const len = digits.length;
      const mag = len + r.e - 1;
      let mantissa = digits[0] + (len > 1 ? '.' + digits.slice(1) : '');
      mantissa = mantissa.replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
      return (neg ? '-' : '') + mantissa + ' × 10^' + mag;
    }

    toString() {
      return this.format(50);
    }
  }

  BigDec.ZERO = new BigDec(0n, 0);
  BigDec.ONE = new BigDec(1n, 0);
  BigDec.NEG_ONE = new BigDec(-1n, 0);
  BigDec.TWO = new BigDec(2n, 0);
  BigDec.HALF = new BigDec(5n, -1);
  BigDec.DEFAULT_PREC = DEFAULT_PREC;

  root.BigDec = BigDec;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BigDec;
  }
})(typeof window !== 'undefined' ? window : globalThis);

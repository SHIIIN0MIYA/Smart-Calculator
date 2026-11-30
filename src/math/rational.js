/**
 * Rational - Exact BigInt Rational Arithmetic & Radical Simplifier
 */
(function (root) {
  'use strict';

  const BigDec = root.BigDec || (typeof require !== 'undefined' ? require('./bigdec') : null);

  function bigAbs(n) { return n < 0n ? -n : n; }
  function gcd(a, b) {
    a = bigAbs(a);
    b = bigAbs(b);
    while (b !== 0n) { const t = a % b; a = b; b = t; }
    return a === 0n ? 1n : a;
  }

  class Rational {
    constructor(n, d = 1n) {
      n = BigInt(n);
      d = BigInt(d);
      if (d === 0n) throw new Error('分母不能为零');
      if (d < 0n) { n = -n; d = -d; }
      if (n === 0n) {
        this.n = 0n;
        this.d = 1n;
      } else {
        const g = gcd(n, d);
        this.n = n / g;
        this.d = d / g;
      }
    }

    static from(val) {
      if (val instanceof Rational) return val;
      if (typeof val === 'bigint') return new Rational(val, 1n);
      if (typeof val === 'number') {
        if (!Number.isFinite(val)) return null;
        return Rational.fromString(val.toString());
      }
      if (typeof val === 'string') return Rational.fromString(val);
      if (BigDec && val instanceof BigDec) {
        if (val.isZero()) return Rational.ZERO;
        if (val.e >= 0) {
          if (val.e > 200) return null;
          return new Rational(val.m * (10n ** BigInt(val.e)), 1n);
        } else {
          if (-val.e > 60) return null;
          return new Rational(val.m, 10n ** BigInt(-val.e));
        }
      }
      return null;
    }

    static fromString(str) {
      const s = String(str).trim();
      if (s.includes('/')) {
        const parts = s.split('/');
        if (parts.length !== 2) return null;
        return new Rational(BigInt(parts[0].trim()), BigInt(parts[1].trim()));
      }
      const m = s.match(/^([+-]?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/);
      if (!m) return null;
      const sign = m[1] === '-' ? -1n : 1n;
      const intPart = m[2];
      const fracPart = m[3] || '';
      const exp = m[4] ? parseInt(m[4], 10) : 0;
      const digits = BigInt(intPart + fracPart);
      const totalExp = exp - fracPart.length;
      if (Math.abs(totalExp) > 100) return null;
      if (totalExp >= 0) {
        return new Rational(sign * digits * (10n ** BigInt(totalExp)), 1n);
      } else {
        return new Rational(sign * digits, 10n ** BigInt(-totalExp));
      }
    }

    isZero() { return this.n === 0n; }
    isOne() { return this.n === 1n && this.d === 1n; }
    isInt() { return this.d === 1n; }
    isNeg() { return this.n < 0n; }
    isPos() { return this.n > 0n; }
    sign() { return this.n === 0n ? 0 : (this.n < 0n ? -1 : 1); }

    neg() { return new Rational(-this.n, this.d); }
    abs() { return new Rational(bigAbs(this.n), this.d); }
    inv() {
      if (this.n === 0n) throw new Error('零没有倒数');
      return new Rational(this.d, this.n);
    }

    add(b) { b = Rational.from(b); return new Rational(this.n * b.d + b.n * this.d, this.d * b.d); }
    sub(b) { b = Rational.from(b); return new Rational(this.n * b.d - b.n * this.d, this.d * b.d); }
    mul(b) { b = Rational.from(b); return new Rational(this.n * b.n, this.d * b.d); }
    div(b) {
      b = Rational.from(b);
      if (b.n === 0n) throw new Error('除数不能为零');
      return new Rational(this.n * b.d, this.d * b.n);
    }

    cmp(b) {
      b = Rational.from(b);
      const diff = this.n * b.d - b.n * this.d;
      return diff === 0n ? 0 : (diff > 0n ? 1 : -1);
    }

    eq(b) { return this.cmp(b) === 0; }
    lt(b) { return this.cmp(b) < 0; }
    gt(b) { return this.cmp(b) > 0; }

    powInt(k) {
      let e = BigInt(k);
      if (e === 0n) return Rational.ONE;
      if (e < 0n) return this.inv().powInt(-e);
      if (e > 200n) return null;
      return new Rational(this.n ** e, this.d ** e);
    }

    toBigDec(prec = 76) {
      return new BigDec(this.n, 0).div(new BigDec(this.d, 0), prec);
    }

    toString() {
      if (this.d === 1n) return this.n.toString();
      return `${this.n.toString()}/${this.d.toString()}`;
    }

    toHtml() {
      if (this.d === 1n) return this.n.toString();
      const neg = this.n < 0n;
      const num = bigAbs(this.n).toString();
      const den = this.d.toString();
      return `${neg ? '−' : ''}<span class="m-frac"><span class="m-num">${num}</span><span class="m-den">${den}</span></span>`;
    }

    // Simplify sqrt(n) for positive integer n -> { out: BigInt, rad: BigInt } where n = out^2 * rad
    static simplifyIntSqrt(n) {
      n = BigInt(n);
      if (n < 0n) return null;
      if (n === 0n) return { out: 0n, rad: 1n };
      if (n === 1n) return { out: 1n, rad: 1n };
      // Check perfect square first using BigInt integer sqrt
      const isqrt = (v) => {
        if (v < 2n) return v;
        let x0 = v >> 1n;
        let x1 = (x0 + v / x0) >> 1n;
        while (x1 < x0) { x0 = x1; x1 = (x0 + v / x0) >> 1n; }
        return x0;
      };
      const s = isqrt(n);
      if (s * s === n) return { out: s, rad: 1n };

      // Trial factor up to reasonable bound (10^6)
      if (n > 10n ** 12n) return { out: 1n, rad: n };
      let out = 1n;
      let rem = n;
      while (rem % 4n === 0n) { out *= 2n; rem /= 4n; }
      let f = 3n;
      while (f * f <= rem && f <= 100000n) {
        const f2 = f * f;
        while (rem % f2 === 0n) { out *= f; rem /= f2; }
        f += 2n;
      }
      return { out, rad: rem };
    }

    // Simplify sqrt(p/q) -> exact string & html if nice
    static simplifyRationalSqrt(r) {
      r = Rational.from(r);
      if (!r || r.isNeg()) return null;
      if (r.isZero()) return { text: '0', html: '0', exact: true, rational: Rational.ZERO };
      // sqrt(p/q) = sqrt(p*q) / q
      const pq = r.n * r.d;
      const s = Rational.simplifyIntSqrt(pq);
      if (!s) return null;
      const coeff = new Rational(s.out, r.d);
      if (s.rad === 1n) {
        return { text: coeff.toString(), html: coeff.toHtml(), exact: true, rational: coeff };
      }
      const numCoeff = coeff.n;
      const denCoeff = coeff.d;
      const radStr = `√${s.rad}`;
      const radHtml = `<span class="m-sqrt"><span class="m-rad-sign">√</span><span class="m-rad-body">${s.rad}</span></span>`;
      const numText = numCoeff === 1n ? radStr : `${numCoeff}${radStr}`;
      const numHtml = numCoeff === 1n ? radHtml : `${numCoeff}${radHtml}`;
      if (denCoeff === 1n) {
        return { text: numText, html: numHtml, exact: true, rational: null };
      }
      return {
        text: `${numText}/${denCoeff}`,
        html: `<span class="m-frac"><span class="m-num">${numHtml}</span><span class="m-den">${denCoeff}</span></span>`,
        exact: true,
        rational: null
      };
    }

    // Exact special-angle table for sin, cos, tan, cot (degrees)
    static exactTrigDeg(fn, degNum) {
      // degNum is Rational or number
      const r = Rational.from(degNum);
      if (!r || !r.isInt()) return null;
      let d = Number(((r.n % 360n) + 360n) % 360n);
      const htmlFrac = (n, dn) => `<span class="m-frac"><span class="m-num">${n}</span><span class="m-den">${dn}</span></span>`;
      const sq = (k) => `<span class="m-sqrt"><span class="m-rad-sign">√</span><span class="m-rad-body">${k}</span></span>`;

      const table = {
        sin: {
          0: ['0', '0'],
          30: ['1/2', htmlFrac('1', '2')],
          45: ['√2/2', htmlFrac(sq(2), '2')],
          60: ['√3/2', htmlFrac(sq(3), '2')],
          90: ['1', '1'],
          120: ['√3/2', htmlFrac(sq(3), '2')],
          135: ['√2/2', htmlFrac(sq(2), '2')],
          150: ['1/2', htmlFrac('1', '2')],
          180: ['0', '0'],
          210: ['-1/2', '−' + htmlFrac('1', '2')],
          225: ['-√2/2', '−' + htmlFrac(sq(2), '2')],
          240: ['-√3/2', '−' + htmlFrac(sq(3), '2')],
          270: ['-1', '−1'],
          300: ['-√3/2', '−' + htmlFrac(sq(3), '2')],
          315: ['-√2/2', '−' + htmlFrac(sq(2), '2')],
          330: ['-1/2', '−' + htmlFrac('1', '2')]
        },
        cos: {
          0: ['1', '1'],
          30: ['√3/2', htmlFrac(sq(3), '2')],
          45: ['√2/2', htmlFrac(sq(2), '2')],
          60: ['1/2', htmlFrac('1', '2')],
          90: ['0', '0'],
          120: ['-1/2', '−' + htmlFrac('1', '2')],
          135: ['-√2/2', '−' + htmlFrac(sq(2), '2')],
          150: ['-√3/2', '−' + htmlFrac(sq(3), '2')],
          180: ['-1', '−1'],
          210: ['-√3/2', '−' + htmlFrac(sq(3), '2')],
          225: ['-√2/2', '−' + htmlFrac(sq(2), '2')],
          240: ['-1/2', '−' + htmlFrac('1', '2')],
          270: ['0', '0'],
          300: ['1/2', htmlFrac('1', '2')],
          315: ['√2/2', htmlFrac(sq(2), '2')],
          330: ['√3/2', htmlFrac(sq(3), '2')]
        },
        tan: {
          0: ['0', '0'],
          30: ['√3/3', htmlFrac(sq(3), '3')],
          45: ['1', '1'],
          60: ['√3', sq(3)],
          120: ['-√3', '−' + sq(3)],
          135: ['-1', '−1'],
          150: ['-√3/3', '−' + htmlFrac(sq(3), '3')],
          180: ['0', '0'],
          210: ['√3/3', htmlFrac(sq(3), '3')],
          225: ['1', '1'],
          240: ['√3', sq(3)],
          300: ['-√3', '−' + sq(3)],
          315: ['-1', '−1'],
          330: ['-√3/3', '−' + htmlFrac(sq(3), '3')]
        },
        cot: {
          30: ['√3', sq(3)],
          45: ['1', '1'],
          60: ['√3/3', htmlFrac(sq(3), '3')],
          90: ['0', '0'],
          120: ['-√3/3', '−' + htmlFrac(sq(3), '3')],
          135: ['-1', '−1'],
          150: ['-√3', '−' + sq(3)],
          210: ['√3', sq(3)],
          225: ['1', '1'],
          240: ['√3/3', htmlFrac(sq(3), '3')],
          270: ['0', '0'],
          300: ['-√3/3', '−' + htmlFrac(sq(3), '3')],
          315: ['-1', '−1'],
          330: ['-√3', '−' + sq(3)]
        }
      };

      const entry = table[fn] && table[fn][d];
      return entry ? { text: entry[0], html: entry[1] } : null;
    }
  }

  Rational.ZERO = new Rational(0n, 1n);
  Rational.ONE = new Rational(1n, 1n);
  Rational.NEG_ONE = new Rational(-1n, 1n);

  root.Rational = Rational;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Rational;
  }
})(typeof window !== 'undefined' ? window : globalThis);

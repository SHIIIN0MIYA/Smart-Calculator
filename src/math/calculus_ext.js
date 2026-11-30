/**
 * CalculusExt - Symbolic Laplace Transform, Inverse Laplace Transform (with Partial Fractions),
 * and 1st/2nd-Order Ordinary Differential Equation (ODE + Initial Value Problem) Solver.
 */
(function (root) {
  'use strict';

  const BigDec = root.BigDec || (typeof require !== 'undefined' ? require('./bigdec') : null);
  const Rational = root.Rational || (typeof require !== 'undefined' ? require('./rational') : null);
  const CAS = root.CAS || (typeof require !== 'undefined' ? require('./cas') : null);

  // =========================================================================
  // Shared Helpers (Rational Polynomials, Gauss-Jordan, Formatting)
  // =========================================================================
  const R0 = Rational.ZERO;
  const R1 = Rational.ONE;
  const RNeg1 = Rational.NEG_ONE;
  const R = (n, d = 1n) => new Rational(BigInt(n), BigInt(d));

  function factBigInt(n) {
    let r = 1n;
    for (let i = 2n; i <= BigInt(n); i++) r *= i;
    return r;
  }

  function polyTrim(p) {
    const out = p.slice();
    while (out.length > 1 && out[out.length - 1].isZero()) out.pop();
    return out;
  }
  function polyAdd(a, b) {
    const n = Math.max(a.length, b.length);
    const out = [];
    for (let i = 0; i < n; i++) out.push((a[i] || R0).add(b[i] || R0));
    return polyTrim(out);
  }
  function polySub(a, b) {
    const n = Math.max(a.length, b.length);
    const out = [];
    for (let i = 0; i < n; i++) out.push((a[i] || R0).sub(b[i] || R0));
    return polyTrim(out);
  }
  function polyMul(a, b) {
    const out = Array(a.length + b.length - 1).fill(R0);
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < b.length; j++) out[i + j] = out[i + j].add(a[i].mul(b[j]));
    }
    return polyTrim(out);
  }
  function polyScale(a, c) {
    if (c.isZero()) return [R0];
    return polyTrim(a.map(x => x.mul(c)));
  }
  function polyPow(p, k) {
    let res = [R1];
    for (let i = 0; i < k; i++) res = polyMul(res, p);
    return res;
  }
  function polyEval(p, r) {
    let acc = R0;
    for (let i = p.length - 1; i >= 0; i--) acc = acc.mul(r).add(p[i]);
    return acc;
  }
  // Exact polynomial division: returns { q, rem }
  function polyDivMod(a, b) {
    let rem = polyTrim(a);
    b = polyTrim(b);
    const db = b.length - 1;
    if (db === 0 && b[0].isZero()) throw new Error('多项式除数不能为零');
    if (rem.length - 1 < db) return { q: [R0], rem };
    const q = Array(rem.length - db).fill(R0);
    const leadB = b[db];
    for (let i = rem.length - 1; i >= db; i--) {
      if (rem[i].isZero()) continue;
      const coeff = rem[i].div(leadB);
      q[i - db] = coeff;
      for (let j = 0; j <= db; j++) {
        rem[i - db + j] = rem[i - db + j].sub(coeff.mul(b[j]));
      }
    }
    return { q: polyTrim(q), rem: polyTrim(rem) };
  }

  // Solve n x n linear system A*x = b over Rational
  function solveRationalMatrix(A, b) {
    const n = b.length;
    const mat = A.map((row, i) => [...row, b[i]]);
    for (let col = 0; col < n; col++) {
      let piv = -1;
      for (let r = col; r < n; r++) {
        if (!mat[r][col].isZero()) { piv = r; break; }
      }
      if (piv === -1) return null;
      if (piv !== col) { const t = mat[piv]; mat[piv] = mat[col]; mat[col] = t; }
      const pv = mat[col][col];
      for (let c = col; c <= n; c++) mat[col][c] = mat[col][c].div(pv);
      for (let r = 0; r < n; r++) {
        if (r !== col && !mat[r][col].isZero()) {
          const f = mat[r][col];
          for (let c = col; c <= n; c++) mat[r][c] = mat[r][c].sub(f.mul(mat[col][c]));
        }
      }
    }
    return mat.map(row => row[n]);
  }

  // Extract rational function N(v) / D(v) from AST (exact Rational polynomials)
  function extractRationalFunc(node, v) {
    switch (node.type) {
      case 'num': {
        const r = Rational.from(node.value);
        return r ? { num: [r], den: [R1] } : null;
      }
      case 'var':
        return node.name === v ? { num: [R0, R1], den: [R1] } : null;
      case 'neg': {
        const inner = extractRationalFunc(node.arg, v);
        return inner ? { num: polyScale(inner.num, RNeg1), den: inner.den } : null;
      }
      case 'bin': {
        const l = extractRationalFunc(node.left, v);
        const r = extractRationalFunc(node.right, v);
        if (!l || !r) return null;
        if (node.op === '+') {
          return { num: polyAdd(polyMul(l.num, r.den), polyMul(r.num, l.den)), den: polyMul(l.den, r.den) };
        }
        if (node.op === '-') {
          return { num: polySub(polyMul(l.num, r.den), polyMul(r.num, l.den)), den: polyMul(l.den, r.den) };
        }
        if (node.op === '*') {
          return { num: polyMul(l.num, r.num), den: polyMul(l.den, r.den) };
        }
        if (node.op === '/') {
          if (r.num.length === 1 && r.num[0].isZero()) throw new Error('分母不能为零');
          return { num: polyMul(l.num, r.den), den: polyMul(l.den, r.num) };
        }
        if (node.op === '^') {
          if (r.den.length === 1 && r.den[0].isOne() && r.num.length === 1 && r.num[0].isInt()) {
            const k = Number(r.num[0].n);
            if (Math.abs(k) > 10) return null;
            if (k >= 0) return { num: polyPow(l.num, k), den: polyPow(l.den, k) };
            return { num: polyPow(l.den, -k), den: polyPow(l.num, -k) };
          }
          return null;
        }
        return null;
      }
      default:
        return null;
    }
  }

  // Format Rational nicely (with optional sign/coeff omission)
  function fmtRatText(r) { return r.toString(); }
  function fmtRatHtml(r) { return r.toHtml(); }

  function fmtNumVal(v) {
    if (v instanceof Rational) return { text: v.toString(), html: v.toHtml(), isNeg: v.isNeg(), isOne: v.isOne(), isNegOne: v.eq(RNeg1), isZero: v.isZero(), abs: () => fmtNumVal(v.abs()) };
    const d = BigDec.from(v);
    const s = d.format(8);
    return { text: s, html: s.replace('-', '−'), isNeg: d.isNeg(), isOne: d.eq(BigDec.ONE), isNegOne: d.eq(BigDec.NEG_ONE), isZero: d.isZero(), abs: () => fmtNumVal(d.abs()) };
  }

  function joinSignedTerms(terms) {
    // terms: array of { neg: boolean, text: string, html: string }
    const valid = terms.filter(Boolean);
    if (valid.length === 0) return { text: '0', html: '0' };
    let t = '', h = '';
    valid.forEach((item, i) => {
      if (i === 0) {
        t += (item.neg ? '-' : '') + item.text;
        h += (item.neg ? '−' : '') + item.html;
      } else {
        t += (item.neg ? ' - ' : ' + ') + item.text;
        h += (item.neg ? ' − ' : ' + ') + item.html;
      }
    });
    return { text: t, html: h };
  }

  function fmtLinearShift(vName, shiftRat) {
    // Format (s - a) nicely when a = shiftRat
    if (shiftRat.isZero()) return { text: vName, html: `<i>${vName}</i>`, compound: false };
    const neg = shiftRat.isPos(); // s - a has '-' when a > 0
    const absA = shiftRat.abs();
    return {
      text: `${vName} ${neg ? '-' : '+'} ${absA.toString()}`,
      html: `<i>${vName}</i> ${neg ? '−' : '+'} ${absA.toHtml()}`,
      compound: true
    };
  }

  function fmtExpFactor(rateRat, vName) {
    // Format e^(rate * v)
    if (rateRat.isZero()) return { text: '', html: '' };
    if (rateRat.isOne()) return { text: `e^${vName}`, html: `<i>e</i><sup class="m-sup"><i>${vName}</i></sup>` };
    if (rateRat.eq(RNeg1)) return { text: `e^(-${vName})`, html: `<i>e</i><sup class="m-sup">−<i>${vName}</i></sup>` };
    const rt = rateRat.isInt() ? `${rateRat.toString()}${vName}` : `(${rateRat.toString()})${vName}`;
    const rh = `${rateRat.toHtml()}<i>${vName}</i>`;
    return { text: `e^(${rt})`, html: `<i>e</i><sup class="m-sup">${rh}</sup>` };
  }

  function fmtArgMul(omega, vName) {
    // Format ω*t cleanly
    if (omega instanceof Rational) {
      if (omega.isOne()) return { text: vName, html: `<i>${vName}</i>` };
      if (omega.isInt()) return { text: `${omega.toString()}${vName}`, html: `${omega.toString()}<i>${vName}</i>` };
      return { text: `(${omega.toString()})${vName}`, html: `${omega.toHtml()}<i>${vName}</i>` };
    }
    // Radical object { text, html }
    return { text: `${omega.text}${vName}`, html: `${omega.html}<i>${vName}</i>` };
  }

  function fmtCoeffPrefix(rAbs, hasBody) {
    if (!hasBody) return { text: rAbs.toString(), html: rAbs.toHtml() };
    if (rAbs.isOne()) return { text: '', html: '' };
    if (rAbs.isInt()) return { text: rAbs.toString(), html: rAbs.toString() };
    return { text: `(${rAbs.toString()})·`, html: `${rAbs.toHtml()}·` };
  }

  // Split AST into additive signed terms: [{ sign: +1|-1, node }]
  function splitAdditiveTerms(node, sign = 1, out = []) {
    if (node.type === 'neg') {
      splitAdditiveTerms(node.arg, -sign, out);
    } else if (node.type === 'bin' && node.op === '+') {
      splitAdditiveTerms(node.left, sign, out);
      splitAdditiveTerms(node.right, sign, out);
    } else if (node.type === 'bin' && node.op === '-') {
      splitAdditiveTerms(node.left, sign, out);
      splitAdditiveTerms(node.right, -sign, out);
    } else {
      out.push({ sign, node });
    }
    return out;
  }

  // Split multiplicative product into flat factors
  function splitMulFactors(node, out = []) {
    if (node.type === 'neg') {
      out.push({ type: 'num', value: '-1' });
      splitMulFactors(node.arg, out);
    } else if (node.type === 'bin' && node.op === '*') {
      splitMulFactors(node.left, out);
      splitMulFactors(node.right, out);
    } else if (node.type === 'bin' && node.op === '/' && !hasVar(node.right)) {
      splitMulFactors(node.left, out);
      out.push({ type: 'bin', op: '/', left: { type: 'num', value: '1' }, right: node.right });
    } else {
      out.push(node);
    }
    return out;
  }

  function collectVars(node, set = new Set()) {
    if (!node) return set;
    if (node.type === 'var') set.add(node.name);
    if (node.left) collectVars(node.left, set);
    if (node.right) collectVars(node.right, set);
    if (node.arg) collectVars(node.arg, set);
    if (node.args) node.args.forEach(a => collectVars(a, set));
    return set;
  }
  function hasVar(node, v = null) {
    const s = collectVars(node);
    return v ? s.has(v) : s.size > 0;
  }

  // Extract linear expression a*v + b -> { a: Rational, b: Rational } or null
  function extractLinearOf(node, v) {
    const rf = extractRationalFunc(node, v);
    if (!rf) return null;
    if (rf.den.length !== 1) return null;
    const d0 = rf.den[0];
    if (rf.num.length > 2) return null;
    const b = (rf.num[0] || R0).div(d0);
    const a = (rf.num[1] || R0).div(d0);
    return { a, b };
  }

  // =========================================================================
  // 1. FORWARD LAPLACE TRANSFORM: L{f(t)} -> F(s)
  // =========================================================================
  function laplaceSingleTerm(node, v, steps) {
    // First try pure polynomial in v: c0 + c1*v + ... + cn*v^n
    const rf = extractRationalFunc(node, v);
    if (rf && rf.den.length === 1) {
      const d0 = rf.den[0];
      const pieces = [];
      for (let n = 0; n < rf.num.length; n++) {
        const c = rf.num[n].div(d0);
        if (c.isZero()) continue;
        // L{c * t^n} = c * n! / s^(n+1)
        const numR = c.mul(new Rational(factBigInt(n), 1n));
        const pow = n + 1;
        const neg = numR.isNeg();
        const absN = numR.abs();
        const denT = pow === 1 ? 's' : `s^${pow}`;
        const denH = pow === 1 ? '<i>s</i>' : `<i>s</i><sup class="m-sup">${pow}</sup>`;
        const numT = absN.n.toString();
        const fullDenT = absN.d === 1n ? denT : `${absN.d}${denT}`;
        const fullDenH = absN.d === 1n ? denH : `${absN.d}${denH}`;
        pieces.push({
          neg,
          text: `${numT}/${fullDenT}`,
          html: `<span class="m-frac"><span class="m-num">${numT}</span><span class="m-den">${fullDenH}</span></span>`,
          ast: {
            type: 'bin', op: '/',
            left: { type: 'num', value: numR.n.toString() },
            right: absN.d === 1n
              ? (pow === 1 ? { type: 'var', name: 's' } : { type: 'bin', op: '^', left: { type: 'var', name: 's' }, right: { type: 'num', value: String(pow) } })
              : { type: 'bin', op: '*', left: { type: 'num', value: absN.d.toString() }, right: pow === 1 ? { type: 'var', name: 's' } : { type: 'bin', op: '^', left: { type: 'var', name: 's' }, right: { type: 'num', value: String(pow) } } }
          }
        });
      }
      if (pieces.length > 0) {
        steps.push(`利用幂函数公式 ℒ{${v}ⁿ} = n! / sⁿ⁺¹`);
        return pieces;
      }
    }

    // Factor product into: scalar C * v^n * e^(a*v) * core(v)
    const factors = splitMulFactors(node);
    let coeff = R1;
    let tPow = 0;
    let expRate = R0;
    let expConstFactor = R1;
    const cores = [];

    for (const f of factors) {
      if (!hasVar(f, v)) {
        const rat = CAS.evalExactRational(f);
        if (!rat) throw new Error(`暂不支持含无理常数的符号系数：${CAS.astToText(f)}`);
        coeff = coeff.mul(rat);
        continue;
      }
      // v or v^k
      if (f.type === 'var' && f.name === v) {
        tPow += 1;
        continue;
      }
      if (f.type === 'bin' && f.op === '^' && f.left.type === 'var' && f.left.name === v) {
        const kRat = CAS.evalExactRational(f.right);
        if (kRat && kRat.isInt() && kRat.n >= 0n) {
          tPow += Number(kRat.n);
          continue;
        }
      }
      // e^(a*v + b) or exp(a*v + b)
      if ((f.type === 'bin' && f.op === '^' && f.left.type === 'const' && f.left.name === 'e') ||
          (f.type === 'call' && f.name === 'exp')) {
        const arg = f.type === 'call' ? f.args[0] : f.right;
        const lin = extractLinearOf(arg, v);
        if (lin && lin.b.isZero()) {
          expRate = expRate.add(lin.a);
          continue;
        }
      }
      cores.push(f);
    }

    if (coeff.isZero()) return [];

    // Case A: Pure C * t^n * e^(a*t)
    if (cores.length === 0) {
      const nFact = new Rational(factBigInt(tPow), 1n);
      const totalC = coeff.mul(nFact);
      const neg = totalC.isNeg();
      const absC = totalC.abs();
      const pow = tPow + 1;
      const shift = fmtLinearShift('s', expRate);
      const baseT = shift.compound ? `(${shift.text})` : shift.text;
      const baseH = shift.compound && (pow > 1 || absC.d !== 1n) ? `(${shift.html})` : shift.html;
      const denT = (absC.d === 1n ? '' : absC.d.toString()) + (pow === 1 ? baseT : `${baseT}^${pow}`);
      const denH = (absC.d === 1n ? '' : absC.d.toString()) + (pow === 1 ? baseH : `${baseH}<sup class="m-sup">${pow}</sup>`);
      steps.push(expRate.isZero()
        ? `利用公式 ℒ{${v}^${tPow}} = ${tPow}! / s^${pow}`
        : `利用频移定理 ℒ{${v}^${tPow}·e^(${expRate}${v})} = ${tPow}! / (s - ${expRate})^${pow}`);
      return [{
        neg,
        text: `${absC.n}/${denT}`,
        html: `<span class="m-frac"><span class="m-num">${absC.n}</span><span class="m-den">${denH}</span></span>`
      }];
    }

    // Case B: Single elementary core (sin, cos, sinh, cosh) with optional e^(a*t) & t^n
    if (cores.length === 1 && cores[0].type === 'call') {
      const fn = cores[0].name;
      const argLin = extractLinearOf(cores[0].args[0], v);
      if (argLin && argLin.b.isZero() && ['sin', 'cos', 'sinh', 'cosh'].includes(fn)) {
        let w = argLin.a;
        let extraSign = R1;
        if (w.isNeg()) {
          w = w.neg();
          if (fn === 'sin' || fn === 'sinh') extraSign = RNeg1;
        }
        const totalC = coeff.mul(extraSign);
        const w2 = w.mul(w);
        const isHyp = fn === 'sinh' || fn === 'cosh';
        const opSign = isHyp ? '-' : '+';

        // Build base AST F(s) for L{core(w*t)} with frequency shift s -> (s - a)
        const sNode = expRate.isZero()
          ? { type: 'var', name: 's' }
          : (expRate.isPos()
            ? { type: 'bin', op: '-', left: { type: 'var', name: 's' }, right: { type: 'num', value: expRate.toString() } }
            : { type: 'bin', op: '+', left: { type: 'var', name: 's' }, right: { type: 'num', value: expRate.abs().toString() } });

        // If tPow === 0, format cleanly without needing differentiation!
        if (tPow === 0) {
          const shift = fmtLinearShift('s', expRate);
          const sSqT = shift.compound ? `(${shift.text})²` : 's²';
          const sSqH = shift.compound ? `(${shift.html})<sup class="m-sup">2</sup>` : `<i>s</i><sup class="m-sup">2</sup>`;
          const denT = `${sSqT} ${opSign} ${w2.toString()}`;
          const denH = `${sSqH} ${opSign === '-' ? '−' : '+'} ${w2.toHtml()}`;

          if (fn === 'sin' || fn === 'sinh') {
            const numR = totalC.mul(w);
            const neg = numR.isNeg();
            const absN = numR.abs();
            const finalDenT = absN.d === 1n ? denT : `${absN.d}(${denT})`;
            const finalDenH = absN.d === 1n ? denH : `${absN.d}(${denH})`;
            steps.push(expRate.isZero()
              ? `利用公式 ℒ{${fn}(${w}${v})} = ${w} / (s² ${opSign} ${w2})`
              : `结合频移定理将 s 替换为 (${shift.text})`);
            return [{
              neg,
              text: `${absN.n}/(${finalDenT})`,
              html: `<span class="m-frac"><span class="m-num">${absN.n}</span><span class="m-den">${finalDenH}</span></span>`
            }];
          } else {
            // cos / cosh -> totalC * (s - a) / ((s - a)^2 ± w^2)
            const neg = totalC.isNeg();
            const absC = totalC.abs();
            const numT = absC.n === 1n ? shift.text : (shift.compound ? `${absC.n}(${shift.text})` : `${absC.n}${shift.text}`);
            const numH = absC.n === 1n ? shift.html : (shift.compound ? `${absC.n}(${shift.html})` : `${absC.n}${shift.html}`);
            const finalDenT = absC.d === 1n ? denT : `${absC.d}(${denT})`;
            const finalDenH = absC.d === 1n ? denH : `${absC.d}(${denH})`;
            steps.push(expRate.isZero()
              ? `利用公式 ℒ{${fn}(${w}${v})} = s / (s² ${opSign} ${w2})`
              : `结合频移定理将 s 替换为 (${shift.text})`);
            return [{
              neg,
              text: `${shift.compound && absC.n === 1n ? `(${numT})` : numT}/(${finalDenT})`,
              html: `<span class="m-frac"><span class="m-num">${numH}</span><span class="m-den">${finalDenH}</span></span>`
            }];
          }
        }

        // tPow > 0: Apply frequency differentiation theorem L{t^n f(t)} = (-1)^n d^n/ds^n F(s)
        const numAst = (fn === 'sin' || fn === 'sinh')
          ? { type: 'num', value: w.toString() }
          : sNode;
        const denAst = {
          type: 'bin', op: opSign,
          left: { type: 'bin', op: '^', left: sNode, right: { type: 'num', value: '2' } },
          right: { type: 'num', value: w2.toString() }
        };
        let F = { type: 'bin', op: '/', left: numAst, right: denAst };
        for (let k = 0; k < tPow; k++) {
          F = CAS.simplifyAST({ type: 'neg', arg: CAS.differentiate(F, 's') });
        }
        if (!totalC.isOne()) {
          F = CAS.simplifyAST({ type: 'bin', op: '*', left: { type: 'num', value: totalC.toString() }, right: F });
        }
        steps.push(`应用频域微分定理 ℒ{${v}^${tPow}·f(${v})} = (-1)^${tPow} · d^${tPow}/ds^${tPow} F(s)`);
        return [{
          neg: false,
          text: CAS.astToText(F),
          html: CAS.astToHtml(F)
        }];
      }
    }

    // Case C: Polynomial * e^(a*t) e.g. (t+1)^2 * e^(-2t)
    if (cores.length === 1) {
      const polyRf = extractRationalFunc(cores[0], v);
      if (polyRf && polyRf.den.length === 1) {
        const d0 = polyRf.den[0];
        const out = [];
        for (let n = 0; n < polyRf.num.length; n++) {
          const c = polyRf.num[n].div(d0).mul(coeff);
          if (c.isZero()) continue;
          const subTerm = {
            type: 'bin', op: '*',
            left: { type: 'num', value: c.toString() },
            right: {
              type: 'bin', op: '*',
              left: { type: 'bin', op: '^', left: { type: 'var', name: v }, right: { type: 'num', value: String(n + tPow) } },
              right: { type: 'call', name: 'exp', args: [{ type: 'bin', op: '*', left: { type: 'num', value: expRate.toString() }, right: { type: 'var', name: v } }] }
            }
          };
          out.push(...laplaceSingleTerm(subTerm, v, steps));
        }
        if (out.length > 0) return out;
      }
    }

    throw new Error(`暂不支持对该子项做符号拉普拉斯变换：${CAS.astToText(node)}`);
  }

  function solveLaplace(argNode) {
    const vars = [...collectVars(argNode)];
    const v = vars.includes('t') ? 't' : (vars.includes('x') ? 'x' : (vars[0] || 't'));
    const terms = splitAdditiveTerms(argNode);
    const steps = [`识别为拉普拉斯正变换 ℒ{f(${v})} → F(s)`];
    const allPieces = [];

    for (const { sign, node } of terms) {
      const pieces = laplaceSingleTerm(node, v, steps);
      for (const p of pieces) {
        allPieces.push({
          neg: sign < 0 ? !p.neg : p.neg,
          text: p.text,
          html: p.html
        });
      }
    }

    const joined = joinSignedTerms(allPieces);
    const uniqSteps = [...new Set(steps)];
    return {
      kind: 'laplace',
      exactText: `F(s) = ${joined.text}`,
      exactHtml: `<i>F</i>(<i>s</i>) = ${joined.html}`,
      decimalText: `时域变量 ${v} → 复频域变量 s`,
      steps: uniqSteps
    };
  }

  // =========================================================================
  // 2. INVERSE LAPLACE TRANSFORM: L⁻¹{F(s)} -> f(t) via Exact Partial Fractions
  // =========================================================================
  function intDivisors(n) {
    n = n < 0n ? -n : n;
    if (n === 0n) return [1n];
    const small = [], large = [];
    const limit = n > 1000000n ? 1000n : n;
    for (let i = 1n; i * i <= n && i <= limit; i++) {
      if (n % i === 0n) {
        small.push(i);
        if (i * i !== n) large.push(n / i);
      }
    }
    return [...small, ...large.reverse()];
  }

  // Factor Rational polynomial D(s) into monic lead coeff + list of factors:
  // { type: 'real', root: Rational, mult: int } OR { type: 'quad', alpha: Rational, wSq: Rational, mult: int }
  function factorDenominator(denPoly) {
    let p = polyTrim(denPoly);
    const deg = p.length - 1;
    const lead = p[deg];
    p = polyScale(p, lead.inv()); // make monic

    const factors = [];

    // 1. Factor out s^k
    let zeroMult = 0;
    while (p.length > 1 && p[0].isZero()) {
      p.shift();
      zeroMult++;
    }
    if (zeroMult > 0) factors.push({ type: 'real', root: R0, mult: zeroMult });

    // 2. Rational Root Theorem for remaining polynomial
    const findRationalRoot = (poly) => {
      // Clear denominators to integer poly
      let lcmD = 1n;
      for (const c of poly) {
        const g = BigDec.gcdBigInt(lcmD, c.d);
        lcmD = (lcmD / g) * c.d;
      }
      const intCoeffs = poly.map(c => c.n * (lcmD / c.d));
      const a0 = intCoeffs[0];
      const an = intCoeffs[intCoeffs.length - 1];
      const ps = intDivisors(a0);
      const qs = intDivisors(an);
      for (const pv of ps) {
        for (const qv of qs) {
          for (const sgn of [1n, -1n]) {
            const cand = new Rational(sgn * pv, qv);
            if (polyEval(poly, cand).isZero()) return cand;
          }
        }
      }
      return null;
    };

    const realMap = new Map(); // root.toString() -> { root, mult }
    while (p.length - 1 >= 1) {
      const r = findRationalRoot(p);
      if (!r) break;
      const key = r.toString();
      if (!realMap.has(key)) realMap.set(key, { type: 'real', root: r, mult: 0 });
      realMap.get(key).mult++;
      // Divide p by (s - r)
      p = polyDivMod(p, [r.neg(), R1]).q;
    }
    for (const entry of realMap.values()) factors.push(entry);

    // 3. Remaining polynomial: degree 0 (done), degree 2 (irreducible or irrational quad), or biquadratic
    const remDeg = p.length - 1;
    if (remDeg === 0) return { lead, factors };

    if (remDeg === 2) {
      // s^2 + b*s + c = (s - alpha)^2 + wSq, where alpha = -b/2, wSq = c - b^2/4
      const b = p[1], c = p[0];
      const alpha = b.neg().div(R(2));
      const wSq = c.sub(alpha.mul(alpha));
      if (wSq.isPos()) {
        factors.push({ type: 'quad', alpha, wSq, mult: 1 });
        return { lead, factors };
      }
      // Irrational real roots: handled as hyperbolic/real roots!
      factors.push({ type: 'realQuad', alpha, negWSq: wSq.neg(), mult: 1 });
      return { lead, factors };
    }

    // Repeated irreducible quadratic: (s^2 + b*s + c)^2
    if (remDeg === 4) {
      // Check if p(s) = (s^2 + b*s + c)^2: b = p[3]/2, c = (p[2] - b^2)/2
      const b = p[3].div(R(2));
      const c = p[2].sub(b.mul(b)).div(R(2));
      const q = [c, b, R1];
      const q2 = polyMul(q, q);
      if (polySub(p, q2).every(x => x.isZero())) {
        const alpha = b.neg().div(R(2));
        const wSq = c.sub(alpha.mul(alpha));
        if (wSq.isPos()) {
          factors.push({ type: 'quad', alpha, wSq, mult: 2 });
          return { lead, factors };
        }
      }
    }

    throw new Error('分母包含高次不可约多项式，暂支持有理极点与二次/重二次极点的精确逆拉普拉斯变换');
  }

  function formatSqrtNice(ratPos) {
    const sr = Rational.simplifyRationalSqrt(ratPos);
    if (sr && sr.rational) return { rat: sr.rational, text: sr.text, html: sr.html };
    return { rat: null, text: sr ? sr.text : `√(${ratPos})`, html: sr ? sr.html : `√(${ratPos.toHtml()})` };
  }

  function solveInverseLaplace(argNode) {
    const rf = extractRationalFunc(argNode, 's');
    if (!rf) throw new Error('逆拉普拉斯变换目前支持关于 s 的有理分式 F(s)（例如 1/(s^2+4)、(2s+3)/(s^2+4s+13)）');

    const steps = ['识别为拉普拉斯逆变换 ℒ⁻¹{F(s)} → f(t)'];
    let num = polyTrim(rf.num);
    const den = polyTrim(rf.den);

    if (den.length === 1 && den[0].isZero()) throw new Error('分母不能为零');
    const resultTerms = [];

    // Handle improper rational function if deg(N) >= deg(D)
    if (num.length >= den.length) {
      const dm = polyDivMod(num, den);
      if (dm.q.length > 1) throw new Error('分子次数高于分母，请确保 F(s) 为真分式或同次分式');
      const imp = dm.q[0];
      if (!imp.isZero()) {
        const neg = imp.isNeg();
        const pref = fmtCoeffPrefix(imp.abs(), true);
        resultTerms.push({ neg, text: `${pref.text}δ(t)`, html: `${pref.html}δ(<i>t</i>)` });
        steps.push(`提取同次常数项：${imp.toString()} → ${imp.toString()}δ(t)`);
      }
      num = dm.rem;
      if (num.length === 1 && num[0].isZero()) {
        const j = joinSignedTerms(resultTerms);
        return { kind: 'ilaplace', exactText: `f(t) = ${j.text}`, exactHtml: `<i>f</i>(<i>t</i>) = ${j.html}`, decimalText: '冲激函数逆变换', steps };
      }
    }

    const { lead, factors } = factorDenominator(den);
    // Divide numerator by lead so denominator is monic
    num = polyScale(num, lead.inv());
    const totalDeg = den.length - 1;

    // Build basis polynomials for partial fraction expansion!
    // Monic denominator D_monic = product of all factors
    const factorPolys = factors.map(f => {
      if (f.type === 'real') return { f, base: [f.root.neg(), R1], full: polyPow([f.root.neg(), R1], f.mult) };
      if (f.type === 'quad') {
        const q = [f.alpha.mul(f.alpha).add(f.wSq), f.alpha.mul(R(-2)), R1];
        return { f, base: q, full: polyPow(q, f.mult) };
      }
      // realQuad: (s - alpha)^2 - negWSq
      const q = [f.alpha.mul(f.alpha).sub(f.negWSq), f.alpha.mul(R(-2)), R1];
      return { f, base: q, full: polyPow(q, f.mult) };
    });

    const basisEntries = []; // each corresponds to one unknown coefficient
    for (let fi = 0; fi < factorPolys.length; fi++) {
      // Product of all OTHER factors
      let others = [R1];
      for (let j = 0; j < factorPolys.length; j++) {
        if (j !== fi) others = polyMul(others, factorPolys[j].full);
      }
      const { f, base } = factorPolys[fi];
      if (f.type === 'real') {
        for (let k = 1; k <= f.mult; k++) {
          const polyContrib = polyMul(others, polyPow(base, f.mult - k));
          basisEntries.push({ kind: 'real', root: f.root, pow: k, poly: polyContrib });
        }
      } else if (f.type === 'quad' || f.type === 'realQuad') {
        for (let k = 1; k <= f.mult; k++) {
          const multRest = polyMul(others, polyPow(base, f.mult - k));
          // Basis 1: (s - alpha) / Q^k
          const pCos = polyMul(multRest, [f.alpha.neg(), R1]);
          // Basis 2: 1 / Q^k
          const pSin = multRest;
          basisEntries.push({ kind: f.type + '_cos', f, pow: k, poly: pCos });
          basisEntries.push({ kind: f.type + '_sin', f, pow: k, poly: pSin });
        }
      }
    }

    // Build totalDeg x totalDeg matrix where col j is coeffs of basisEntries[j].poly
    const A = Array.from({ length: totalDeg }, (_, row) =>
      basisEntries.map(entry => entry.poly[row] || R0)
    );
    const bVec = Array.from({ length: totalDeg }, (_, row) => num[row] || R0);
    const coeffs = solveRationalMatrix(A, bVec);
    if (!coeffs) throw new Error('部分分式展开求解失败');

    const pfeParts = [];
    for (let i = 0; i < basisEntries.length; i++) {
      const c = coeffs[i];
      if (c.isZero()) continue;
      const e = basisEntries[i];

      if (e.kind === 'real') {
        // c / (s - r)^k -> (c / (k-1)!) * t^(k-1) * e^(r*t)
        const sh = fmtLinearShift('s', e.root);
        pfeParts.push(`${c}/${e.pow === 1 ? `(${sh.text})` : `(${sh.text})^${e.pow}`}`);

        const scale = c.div(new Rational(factBigInt(e.pow - 1), 1n));
        const neg = scale.isNeg();
        const absS = scale.abs();
        const tPartT = e.pow === 1 ? '' : (e.pow === 2 ? 't' : `t^${e.pow - 1}`);
        const tPartH = e.pow === 1 ? '' : (e.pow === 2 ? '<i>t</i>' : `<i>t</i><sup class="m-sup">${e.pow - 1}</sup>`);
        const expP = fmtExpFactor(e.root, 't');
        const bodyT = [tPartT, expP.text].filter(Boolean).join('·');
        const bodyH = [tPartH, expP.html].filter(Boolean).join('');
        const pref = fmtCoeffPrefix(absS, bodyT.length > 0);
        resultTerms.push({ neg, text: pref.text + bodyT, html: pref.html + bodyH });
      } else if (e.kind === 'quad_cos') {
        // c * (s - alpha) / ((s - alpha)^2 + w^2)^k
        const wInfo = formatSqrtNice(e.f.wSq);
        const expP = fmtExpFactor(e.f.alpha, 't');
        const arg = fmtArgMul(wInfo.rat || wInfo, 't');
        if (e.pow === 1) {
          const neg = c.isNeg();
          const pref = fmtCoeffPrefix(c.abs(), true);
          const bodyT = `${expP.text ? expP.text + '·' : ''}cos(${arg.text})`;
          const bodyH = `${expP.html}<span class="m-fn">cos</span>(${arg.html})`;
          resultTerms.push({ neg, text: pref.text + bodyT, html: pref.html + bodyH });
        } else if (e.pow === 2) {
          // L^-1{ (s-a)/((s-a)^2+w^2)^2 } = (t / (2w)) * e^(at) * sin(wt)
          const neg = c.isNeg();
          const absC = c.abs();
          if (wInfo.rat) {
            const kCoeff = absC.div(wInfo.rat.mul(R(2)));
            const pref = fmtCoeffPrefix(kCoeff, true);
            const bodyT = `t·${expP.text ? expP.text + '·' : ''}sin(${arg.text})`;
            const bodyH = `<i>t</i>${expP.html}<span class="m-fn">sin</span>(${arg.html})`;
            resultTerms.push({ neg, text: pref.text + bodyT, html: pref.html + bodyH });
          } else {
            const bodyT = `(${absC}/(2${wInfo.text}))·t·${expP.text ? expP.text + '·' : ''}sin(${arg.text})`;
            const bodyH = `<span class="m-frac"><span class="m-num">${absC.toHtml()}</span><span class="m-den">2${wInfo.html}</span></span><i>t</i>${expP.html}<span class="m-fn">sin</span>(${arg.html})`;
            resultTerms.push({ neg, text: bodyT, html: bodyH });
          }
        }
      } else if (e.kind === 'quad_sin') {
        // c / ((s - alpha)^2 + w^2)^k
        const wInfo = formatSqrtNice(e.f.wSq);
        const expP = fmtExpFactor(e.f.alpha, 't');
        const arg = fmtArgMul(wInfo.rat || wInfo, 't');
        if (e.pow === 1) {
          // (c / w) * e^(at) * sin(wt)
          const neg = c.isNeg();
          const absC = c.abs();
          if (wInfo.rat) {
            const kCoeff = absC.div(wInfo.rat);
            const pref = fmtCoeffPrefix(kCoeff, true);
            const bodyT = `${expP.text ? expP.text + '·' : ''}sin(${arg.text})`;
            const bodyH = `${expP.html}<span class="m-fn">sin</span>(${arg.html})`;
            resultTerms.push({ neg, text: pref.text + bodyT, html: pref.html + bodyH });
          } else {
            const bodyT = `(${absC}/${wInfo.text})·${expP.text ? expP.text + '·' : ''}sin(${arg.text})`;
            const bodyH = `<span class="m-frac"><span class="m-num">${absC.toHtml()}</span><span class="m-den">${wInfo.html}</span></span>${expP.html}<span class="m-fn">sin</span>(${arg.html})`;
            resultTerms.push({ neg, text: bodyT, html: bodyH });
          }
        } else if (e.pow === 2) {
          // L^-1{ 1 / ((s-a)^2+w^2)^2 } = (1/(2w^3)) * e^(at) * (sin(wt) - wt*cos(wt))
          const neg = c.isNeg();
          const absC = c.abs();
          const wVal = wInfo.rat ? wInfo.rat.mul(e.f.wSq).mul(R(2)) : null;
          if (wVal) {
            const kCoeff = absC.div(wVal);
            const pref = fmtCoeffPrefix(kCoeff, true);
            const bodyT = `${expP.text ? expP.text + '·' : ''}(sin(${arg.text}) - ${arg.text}·cos(${arg.text}))`;
            const bodyH = `${expP.html}(<span class="m-fn">sin</span>(${arg.html}) − ${arg.html}<span class="m-fn">cos</span>(${arg.html}))`;
            resultTerms.push({ neg, text: pref.text + bodyT, html: pref.html + bodyH });
          }
        }
      } else if (e.kind === 'realQuad_cos' || e.kind === 'realQuad_sin') {
        // Hyperbolic form for irrational real roots: (s - alpha)^2 - k^2
        const kInfo = formatSqrtNice(e.f.negWSq);
        const expP = fmtExpFactor(e.f.alpha, 't');
        const arg = fmtArgMul(kInfo.rat || kInfo, 't');
        const neg = c.isNeg();
        const absC = c.abs();
        if (e.kind === 'realQuad_cos') {
          const pref = fmtCoeffPrefix(absC, true);
          resultTerms.push({
            neg,
            text: `${pref.text}${expP.text ? expP.text + '·' : ''}cosh(${arg.text})`,
            html: `${pref.html}${expP.html}<span class="m-fn">cosh</span>(${arg.html})`
          });
        } else {
          const bodyT = `(${absC}/${kInfo.text})·${expP.text ? expP.text + '·' : ''}sinh(${arg.text})`;
          const bodyH = `<span class="m-frac"><span class="m-num">${absC.toHtml()}</span><span class="m-den">${kInfo.html}</span></span>${expP.html}<span class="m-fn">sinh</span>(${arg.html})`;
          resultTerms.push({ neg, text: bodyT, html: bodyH });
        }
      }
    }

    if (pfeParts.length > 0) steps.push(`部分分式展开：${pfeParts.join(' + ')}`);
    steps.push('逐项查表逆变换得到时域解 f(t)（t ≥ 0）');

    const joined = joinSignedTerms(resultTerms);
    return {
      kind: 'ilaplace',
      exactText: `f(t) = ${joined.text}`,
      exactHtml: `<i>f</i>(<i>t</i>) = ${joined.html}`,
      decimalText: '复频域变量 s → 时域变量 t（u(t) 因果信号）',
      steps
    };
  }

  // =========================================================================
  // 3. ORDINARY DIFFERENTIAL EQUATION (1st / 2nd ORDER ODE + IVP) SOLVER
  // =========================================================================
  function isODELine(line) {
    const s = String(line).replace(/″/g, "''").replace(/′/g, "'");
    return /=/.test(s) && /y\s*'+/.test(s);
  }

  // Replace y'' -> Y, y' -> D, y -> U in ODE string before CAS parsing (handles 2y, 3y', 4y''!)
  function preprocessODE(str) {
    return String(str)
      .replace(/″/g, "''")
      .replace(/′/g, "'")
      .replace(/(?<![a-zA-Z])y\s*''/g, 'Y')  // Y = y''
      .replace(/(?<![a-zA-Z])y\s*'/g, 'D')   // D = y'
      .replace(/(?<![a-zA-Z])y(?![a-zA-Z])/g, 'U'); // U = y
  }

  // Extract linear combination of Y (y''), D (y'), U (y) plus forcing f(x):
  // returns { a, b, c, forcingNode } where a*y'' + b*y' + c*y = forcingNode
  function parseLinearConstODE(lhsStr, rhsStr) {
    const lNode = CAS.parseExpression(preprocessODE(lhsStr));
    const rNode = CAS.parseExpression(preprocessODE(rhsStr));
    const diffNode = { type: 'bin', op: '-', left: lNode, right: rNode };

    const terms = splitAdditiveTerms(diffNode);
    let a = R0, b = R0, c = R0;
    const forcingTerms = []; // moved to RHS (so negate sign!)

    for (const { sign, node } of terms) {
      const vars = collectVars(node);
      const hasY = vars.has('Y'), hasD = vars.has('D'), hasU = vars.has('U');
      const countDep = (hasY ? 1 : 0) + (hasD ? 1 : 0) + (hasU ? 1 : 0);

      if (countDep === 0) {
        // Pure forcing term -> move to RHS with opposite sign
        forcingTerms.push({ sign: -sign, node });
        continue;
      }
      if (countDep > 1) throw new Error('暂仅支持线性常系数微分方程（不支持 y·y\' 等非线性乘积项）');

      const depName = hasY ? 'Y' : (hasD ? 'D' : 'U');
      const lin = extractLinearOf(node, depName);
      if (!lin || !lin.b.isZero()) {
        throw new Error('暂仅支持常系数线性微分方程（例如 y\'\' + 2y\' + 5y = sin(x)）');
      }
      const coeff = sign < 0 ? lin.a.neg() : lin.a;
      if (depName === 'Y') a = a.add(coeff);
      else if (depName === 'D') b = b.add(coeff);
      else c = c.add(coeff);
    }

    // Reconstruct forcing AST on RHS
    let forcingNode = null;
    for (const { sign, node } of forcingTerms) {
      const signed = sign < 0 ? { type: 'neg', arg: node } : node;
      forcingNode = forcingNode ? { type: 'bin', op: '+', left: forcingNode, right: signed } : signed;
    }

    // Detect independent variable (t or x, default x)
    const fVars = forcingNode ? [...collectVars(forcingNode)] : [];
    const indep = fVars.includes('t') ? 't' : (fVars.includes('x') ? 'x' : (fVars[0] || 'x'));

    return { a, b, c, forcingNode, indep };
  }

  // Compute particular solution y_p for a*y'' + b*y' + c*y = g(v)
  // Returns { ast, text, html, evalAt(v0), derivAt(v0) } (numeric eval in BigDec for IVP!)
  function findParticularSolution(a, b, c, forcingNode, v, steps) {
    if (!forcingNode) return null;
    const terms = splitAdditiveTerms(forcingNode);
    const ypPieces = []; // array of { ast, text, html }

    // Helper: evaluate characteristic poly P(r) = a*r^2 + b*r + c and its derivative P'(r) = 2a*r + b
    const charP = (r) => a.mul(r).mul(r).add(b.mul(r)).add(c);
    const charP1 = (r) => a.mul(R(2)).mul(r).add(b);

    // Group pure polynomial terms together
    let polyForcing = [R0];
    const nonPolyTerms = [];

    for (const { sign, node } of terms) {
      const rf = extractRationalFunc(node, v);
      if (rf && rf.den.length === 1) {
        const scaled = polyScale(rf.num, (sign < 0 ? RNeg1 : R1).div(rf.den[0]));
        polyForcing = polyAdd(polyForcing, scaled);
      } else {
        nonPolyTerms.push({ sign, node });
      }
    }

    // 1. Particular solution for polynomial forcing P(v)
    if (!(polyForcing.length === 1 && polyForcing[0].isZero())) {
      const d = polyForcing.length - 1;
      // Resonance shift s: if c=0 and b!=0 -> s=1; if c=0 and b=0 -> s=2
      const shift = !c.isZero() ? 0 : (!b.isZero() ? 1 : 2);
      // Trial y_p = sum_{k=0..d} u_k * v^(k + shift)
      const n = d + 1;
      const mat = Array.from({ length: n }, () => Array(n).fill(R0));
      for (let k = 0; k < n; k++) {
        const p = k + shift;
        // c * v^p -> row p - shift = k
        if (!c.isZero()) mat[k][k] = mat[k][k].add(c);
        // b * p * v^(p-1) -> row (p-1) - shift = k - 1 (if p-1 >= 0 and <= d)
        if (!b.isZero() && p >= 1 && p - 1 <= d) mat[p - 1][k] = mat[p - 1][k].add(b.mul(R(p)));
        // a * p*(p-1) * v^(p-2) -> row p - 2 (if p-2 >= 0 and <= d)
        if (!a.isZero() && p >= 2 && p - 2 <= d) mat[p - 2][k] = mat[p - 2][k].add(a.mul(R(p * (p - 1))));
      }
      const rhsVec = Array.from({ length: n }, (_, i) => polyForcing[i] || R0);
      const u = solveRationalMatrix(mat, rhsVec);
      if (!u) throw new Error('多项式强迫项特解求解失败');

      for (let k = n - 1; k >= 0; k--) {
        if (u[k].isZero()) continue;
        const p = k + shift;
        const neg = u[k].isNeg();
        const absU = u[k].abs();
        const vT = p === 0 ? '' : (p === 1 ? v : `${v}^${p}`);
        const vH = p === 0 ? '' : (p === 1 ? `<i>${v}</i>` : `<i>${v}</i><sup class="m-sup">${p}</sup>`);
        const pref = fmtCoeffPrefix(absU, p > 0);
        ypPieces.push({
          neg,
          text: pref.text + vT,
          html: pref.html + vH,
          ast: CAS.parseExpression(`${u[k].toString()}${p === 0 ? '' : `*${v}^${p}`}`)
        });
      }
      steps.push('使用待定系数法求得多项式强迫项特解');
    }

    // 2. Particular solutions for exponential & sinusoidal forcing terms
    for (const { sign, node } of nonPolyTerms) {
      const factors = splitMulFactors(node);
      let coeff = sign < 0 ? RNeg1 : R1;
      let expRate = R0;
      const cores = [];
      for (const f of factors) {
        if (!hasVar(f, v)) {
          const rat = CAS.evalExactRational(f);
          if (!rat) throw new Error(`暂不支持含无理系数的强迫项：${CAS.astToText(f)}`);
          coeff = coeff.mul(rat);
        } else if ((f.type === 'bin' && f.op === '^' && f.left.type === 'const' && f.left.name === 'e') ||
                   (f.type === 'call' && f.name === 'exp')) {
          const arg = f.type === 'call' ? f.args[0] : f.right;
          const lin = extractLinearOf(arg, v);
          if (!lin || !lin.b.isZero()) throw new Error('暂仅支持线性指数强迫项 e^(kx)');
          expRate = expRate.add(lin.a);
        } else {
          cores.push(f);
        }
      }

      // Case 2a: Exponential A * e^(k*v)
      if (cores.length === 0) {
        const valP = charP(expRate);
        const expF = fmtExpFactor(expRate, v);
        if (!valP.isZero()) {
          const B = coeff.div(valP);
          const pref = fmtCoeffPrefix(B.abs(), true);
          ypPieces.push({
            neg: B.isNeg(),
            text: pref.text + expF.text,
            html: pref.html + expF.html,
            ast: CAS.parseExpression(`(${B})*exp((${expRate})*${v})`)
          });
        } else {
          // Simple resonance vs double resonance
          const valP1 = charP1(expRate);
          if (!valP1.isZero()) {
            const B = coeff.div(valP1);
            const pref = fmtCoeffPrefix(B.abs(), true);
            ypPieces.push({
              neg: B.isNeg(),
              text: `${pref.text}${v}·${expF.text}`,
              html: `${pref.html}<i>${v}</i>${expF.html}`,
              ast: CAS.parseExpression(`(${B})*${v}*exp((${expRate})*${v})`)
            });
            steps.push(`检测到单重共振（λ = ${expRate} 为特征根），特解乘以 ${v}`);
          } else {
            const B = coeff.div(a.mul(R(2)));
            const pref = fmtCoeffPrefix(B.abs(), true);
            ypPieces.push({
              neg: B.isNeg(),
              text: `${pref.text}${v}^2·${expF.text}`,
              html: `${pref.html}<i>${v}</i><sup class="m-sup">2</sup>${expF.html}`,
              ast: CAS.parseExpression(`(${B})*${v}^2*exp((${expRate})*${v})`)
            });
            steps.push(`检测到二重共振（λ = ${expRate} 为二重特征根），特解乘以 ${v}²`);
          }
        }
        continue;
      }

      // Case 2b: Sinusoidal A * sin(ωv) or A * cos(ωv) (with optional expRate = 0)
      if (cores.length === 1 && cores[0].type === 'call' && (cores[0].name === 'sin' || cores[0].name === 'cos') && expRate.isZero()) {
        const fn = cores[0].name;
        const lin = extractLinearOf(cores[0].args[0], v);
        if (!lin || !lin.b.isZero()) throw new Error('暂仅支持 sin(ωx) / cos(ωx) 形式强迫项');
        let w = lin.a;
        if (w.isNeg()) { w = w.neg(); if (fn === 'sin') coeff = coeff.neg(); }
        const w2 = w.mul(w);
        const arg = fmtArgMul(w, v);

        // Plug P*cos(wv) + Q*sin(wv) into a*y'' + b*y' + c*y:
        // cos coeff: (c - a*w^2)*P + (b*w)*Q = (fn==='cos' ? coeff : 0)
        // sin coeff: (-b*w)*P + (c - a*w^2)*Q = (fn==='sin' ? coeff : 0)
        const m1 = c.sub(a.mul(w2));
        const m2 = b.mul(w);
        const det = m1.mul(m1).add(m2.mul(m2));

        if (!det.isZero()) {
          const rhsC = fn === 'cos' ? coeff : R0;
          const rhsS = fn === 'sin' ? coeff : R0;
          const P = m1.mul(rhsC).sub(m2.mul(rhsS)).div(det);
          const Q = m2.mul(rhsC).add(m1.mul(rhsS)).div(det);
          if (!P.isZero()) {
            const pref = fmtCoeffPrefix(P.abs(), true);
            ypPieces.push({
              neg: P.isNeg(),
              text: `${pref.text}cos(${arg.text})`,
              html: `${pref.html}<span class="m-fn">cos</span>(${arg.html})`,
              ast: CAS.parseExpression(`(${P})*cos((${w})*${v})`)
            });
          }
          if (!Q.isZero()) {
            const pref = fmtCoeffPrefix(Q.abs(), true);
            ypPieces.push({
              neg: Q.isNeg(),
              text: `${pref.text}sin(${arg.text})`,
              html: `${pref.html}<span class="m-fn">sin</span>(${arg.html})`,
              ast: CAS.parseExpression(`(${Q})*sin((${w})*${v})`)
            });
          }
          steps.push('利用待定系数法求得正余弦强迫项特解');
        } else {
          // Pure sinusoidal resonance (b = 0, c = a*w^2):
          // y_p = v * (P*cos(wv) + Q*sin(wv)) -> a*y'' + c*y = 2*a*w*(-P*sin + Q*cos)
          const denom = a.mul(w).mul(R(2));
          if (fn === 'sin') {
            const P = coeff.neg().div(denom);
            const pref = fmtCoeffPrefix(P.abs(), true);
            ypPieces.push({
              neg: P.isNeg(),
              text: `${pref.text}${v}·cos(${arg.text})`,
              html: `${pref.html}<i>${v}</i><span class="m-fn">cos</span>(${arg.html})`,
              ast: CAS.parseExpression(`(${P})*${v}*cos((${w})*${v})`)
            });
          } else {
            const Q = coeff.div(denom);
            const pref = fmtCoeffPrefix(Q.abs(), true);
            ypPieces.push({
              neg: Q.isNeg(),
              text: `${pref.text}${v}·sin(${arg.text})`,
              html: `${pref.html}<i>${v}</i><span class="m-fn">sin</span>(${arg.html})`,
              ast: CAS.parseExpression(`(${Q})*${v}*sin((${w})*${v})`)
            });
          }
          steps.push(`检测到简谐共振（±${w}i 为特征根），特解乘以 ${v}`);
        }
        continue;
      }

      throw new Error(`暂不支持该非齐次强迫项：${CAS.astToText(node)}`);
    }

    if (ypPieces.length === 0) return null;
    let combinedAst = ypPieces[0].ast;
    for (let i = 1; i < ypPieces.length; i++) {
      combinedAst = { type: 'bin', op: '+', left: combinedAst, right: ypPieces[i].ast };
    }
    return { pieces: ypPieces, ast: combinedAst };
  }

  function parseInitialCondition(line) {
    const s = String(line).replace(/′/g, "'").replace(/\s+/g, '');
    const m = s.match(/^y('?)\(([^)]+)\)=(.+)$/);
    if (!m) return null;
    const order = m[1].length; // 0 for y(x0)=val, 1 for y'(x0)=val
    const x0 = CAS.evalBigDec(CAS.parseExpression(m[2]), {}, { angleMode: 'RAD' });
    const val = CAS.evalBigDec(CAS.parseExpression(m[3]), {}, { angleMode: 'RAD' });
    return { order, x0, val };
  }

  function formatDecClean(dec) {
    // Snap near-rational values nicely (e.g. 0.5 -> 1/2, 2.00000000 -> 2)
    if (dec.isZero() || dec.mag() < -40) return { rat: R0, text: '0', html: '0', neg: false, zero: true };
    const neg = dec.isNeg();
    const absD = dec.abs();
    // Try simple denominator <= 100
    for (let q = 1; q <= 100; q++) {
      const prod = absD.mul(BigDec.from(q), 50);
      const rnd = prod.roundToInt();
      if (prod.sub(rnd, 50).abs().mag() < -25) {
        const rat = new Rational(neg ? -rnd.toBigInt() : rnd.toBigInt(), BigInt(q));
        return { rat, text: rat.abs().toString(), html: rat.abs().toHtml(), neg: rat.isNeg(), zero: rat.isZero() };
      }
    }
    const str = absD.format(12);
    return { rat: null, text: str, html: str, neg, zero: false };
  }

  function solveODE(lines, opts = {}) {
    const odeLine = lines[0];
    const eqIdx = odeLine.indexOf('=');
    const lhs = odeLine.slice(0, eqIdx);
    const rhs = odeLine.slice(eqIdx + 1);
    const { a, b, c, forcingNode, indep: v } = parseLinearConstODE(lhs, rhs);

    const ics = [];
    for (let i = 1; i < lines.length; i++) {
      const ic = parseInitialCondition(lines[i]);
      if (!ic) throw new Error(`无法识别初值条件（示例：y(0)=1 或 y'(0)=0）：${lines[i]}`);
      ics.push(ic);
    }

    const steps = [];
    if (a.isZero() && b.isZero()) throw new Error('微分方程中未包含导数项 y\' 或 y\'\'');

    const yp = findParticularSolution(a, b, c, forcingNode, v, steps);

    // Build basis functions for homogeneous solution: each basis has { text, html, ast, label }
    const basis = [];

    if (a.isZero()) {
      // 1st-order ODE: b*y' + c*y = f(v) -> r = -c/b
      const r = c.neg().div(b);
      steps.unshift(`整理为一阶线性常系数微分方程：${b}y' + ${c}y = ${forcingNode ? CAS.astToText(forcingNode) : '0'}`);
      steps.push(`特征根 λ = ${r.toString()}`);
      const expF = fmtExpFactor(r, v);
      basis.push({
        text: expF.text || '1',
        html: expF.html || '1',
        hasBody: !!expF.text,
        ast: r.isZero() ? { type: 'num', value: '1' } : CAS.parseExpression(`exp((${r})*${v})`)
      });
    } else {
      // 2nd-order ODE: a*y'' + b*y' + c*y = f(v)
      steps.unshift(`整理为二阶常系数线性微分方程：${a}y'' + ${b}y' + ${c}y = ${forcingNode ? CAS.astToText(forcingNode) : '0'}`);
      const disc = b.mul(b).sub(a.mul(c).mul(R(4)));
      const twoA = a.mul(R(2));
      const alpha = b.neg().div(twoA);
      steps.push(`特征方程 ${a}r² + ${b}r + ${c} = 0，判别式 Δ = ${disc.toString()}`);

      if (disc.isZero()) {
        // Repeated root r = alpha
        steps.push(`Δ = 0，存在二重实根 r₁ = r₂ = ${alpha.toString()}`);
        const expF = fmtExpFactor(alpha, v);
        basis.push({
          text: expF.text || '1',
          html: expF.html || '1',
          hasBody: !!expF.text,
          ast: alpha.isZero() ? { type: 'num', value: '1' } : CAS.parseExpression(`exp((${alpha})*${v})`)
        });
        basis.push({
          text: expF.text ? `${v}·${expF.text}` : v,
          html: expF.html ? `<i>${v}</i>${expF.html}` : `<i>${v}</i>`,
          hasBody: true,
          ast: alpha.isZero() ? { type: 'var', name: v } : CAS.parseExpression(`${v}*exp((${alpha})*${v})`)
        });
      } else if (disc.isPos()) {
        const sr = Rational.simplifyRationalSqrt(disc);
        if (sr && sr.rational) {
          const r1 = b.neg().sub(sr.rational).div(twoA);
          const r2 = b.neg().add(sr.rational).div(twoA);
          steps.push(`Δ > 0，求得两个不等实根 r₁ = ${r1}，r₂ = ${r2}`);
          for (const r of [r1, r2]) {
            const ef = fmtExpFactor(r, v);
            basis.push({
              text: ef.text || '1',
              html: ef.html || '1',
              hasBody: !!ef.text,
              ast: r.isZero() ? { type: 'num', value: '1' } : CAS.parseExpression(`exp((${r})*${v})`)
            });
          }
        } else {
          // Irrational real roots: alpha ± sqrt(disc)/(2a)
          const wSq = disc.div(twoA.mul(twoA));
          const wInfo = formatSqrtNice(wSq);
          const dVal = disc.toBigDec().sqrt().div(twoA.abs().toBigDec());
          const aVal = alpha.toBigDec();
          const r1Dec = aVal.sub(dVal), r2Dec = aVal.add(dVal);
          steps.push(`Δ > 0，求得无理实根 r = ${alpha} ± ${wInfo.text}`);
          const r1T = alpha.isZero() ? `-${wInfo.text}` : `${alpha}-${wInfo.text}`;
          const r2T = alpha.isZero() ? `${wInfo.text}` : `${alpha}+${wInfo.text}`;
          const r1H = alpha.isZero() ? `−${wInfo.html}` : `${alpha.toHtml()}−${wInfo.html}`;
          const r2H = alpha.isZero() ? `${wInfo.html}` : `${alpha.toHtml()}+${wInfo.html}`;
          basis.push({
            text: `e^((${r1T})${v})`,
            html: `<i>e</i><sup class="m-sup">(${r1H})<i>${v}</i></sup>`,
            hasBody: true,
            ast: CAS.parseExpression(`exp((${r1Dec.format(40)})*${v})`)
          });
          basis.push({
            text: `e^((${r2T})${v})`,
            html: `<i>e</i><sup class="m-sup">(${r2H})<i>${v}</i></sup>`,
            hasBody: true,
            ast: CAS.parseExpression(`exp((${r2Dec.format(40)})*${v})`)
          });
        }
      } else {
        // Complex conjugate roots: alpha ± i*omega
        const wSq = disc.neg().div(twoA.mul(twoA));
        const wInfo = formatSqrtNice(wSq);
        const wDec = wSq.toBigDec().sqrt();
        steps.push(`Δ < 0，共轭复根 r = ${alpha.isZero() ? '' : alpha + ' '}± ${wInfo.text}i`);
        const expF = fmtExpFactor(alpha, v);
        const arg = fmtArgMul(wInfo.rat || wInfo, v);
        const wAstStr = wInfo.rat ? `(${wInfo.rat})` : `(${wDec.format(40)})`;
        const expAstStr = alpha.isZero() ? '' : `exp((${alpha})*${v})*`;
        basis.push({
          text: `${expF.text ? expF.text + '·' : ''}cos(${arg.text})`,
          html: `${expF.html}<span class="m-fn">cos</span>(${arg.html})`,
          hasBody: true,
          ast: CAS.parseExpression(`${expAstStr}cos(${wAstStr}*${v})`)
        });
        basis.push({
          text: `${expF.text ? expF.text + '·' : ''}sin(${arg.text})`,
          html: `${expF.html}<span class="m-fn">sin</span>(${arg.html})`,
          hasBody: true,
          ast: CAS.parseExpression(`${expAstStr}sin(${wAstStr}*${v})`)
        });
      }
    }

    // Solve Initial Value Problem if enough initial conditions are provided!
    if (ics.length === basis.length) {
      const k = basis.length;
      const evalOpts = { prec: 64, angleMode: 'RAD' };
      const basisDerivAsts = basis.map(bItem => CAS.differentiate(bItem.ast, v));
      const ypDerivAst = yp ? CAS.differentiate(yp.ast, v) : null;

      // Build k x k system in BigDec
      const M = [];
      const rhs = [];
      for (let i = 0; i < k; i++) {
        const ic = ics[i];
        const env = { [v]: ic.x0 };
        const row = [];
        for (let j = 0; j < k; j++) {
          const fnAst = ic.order === 0 ? basis[j].ast : basisDerivAsts[j];
          row.push(CAS.evalBigDec(fnAst, env, evalOpts));
        }
        let target = ic.val;
        if (yp) {
          const ypVal = CAS.evalBigDec(ic.order === 0 ? yp.ast : ypDerivAst, env, evalOpts);
          target = target.sub(ypVal);
        }
        M.push(row);
        rhs.push(target);
      }

      // Solve 1x1 or 2x2 BigDec system
      let cVals = null;
      if (k === 1) {
        if (!M[0][0].isZero()) cVals = [rhs[0].div(M[0][0])];
      } else if (k === 2) {
        const det = M[0][0].mul(M[1][1]).sub(M[0][1].mul(M[1][0]));
        if (!det.isZero() && det.mag() > -30) {
          const c1 = rhs[0].mul(M[1][1]).sub(M[0][1].mul(rhs[1])).div(det);
          const c2 = M[0][0].mul(rhs[1]).sub(rhs[0].mul(M[1][0])).div(det);
          cVals = [c1, c2];
        }
      }

      if (!cVals) throw new Error('给定的初值条件无法唯一确定待定常数');

      const finalTerms = [];
      const cSummary = [];
      for (let j = 0; j < k; j++) {
        const fm = formatDecClean(cVals[j]);
        cSummary.push(`C${j + 1} = ${fm.neg ? '-' : ''}${fm.text}`);
        if (fm.zero) continue;
        const bItem = basis[j];
        if (!bItem.hasBody) {
          finalTerms.push({ neg: fm.neg, text: fm.text, html: fm.html });
        } else {
          const isOne = fm.rat ? fm.rat.abs().isOne() : fm.text === '1';
          const prefT = isOne ? '' : (fm.rat && !fm.rat.isInt() ? `(${fm.text})·` : `${fm.text}`);
          const prefH = isOne ? '' : (fm.rat && !fm.rat.isInt() ? `${fm.html}·` : `${fm.html}`);
          finalTerms.push({ neg: fm.neg, text: prefT + bItem.text, html: prefH + bItem.html });
        }
      }
      if (yp) finalTerms.push(...yp.pieces);

      steps.push(`代入初值条件解得：${cSummary.join('，')}`);
      const joined = joinSignedTerms(finalTerms);
      return {
        kind: 'ode',
        exactText: `y(${v}) = ${joined.text}`,
        exactHtml: `<i>y</i>(<i>${v}</i>) = ${joined.html}`,
        decimalText: `初值问题特解（${cSummary.join(', ')}）`,
        steps
      };
    }

    // General solution with C1 (, C2)
    const genTerms = basis.map((bItem, i) => {
      const cT = `C${i + 1}`;
      const cH = `<i>C</i><sub>${i + 1}</sub>`;
      return {
        neg: false,
        text: bItem.hasBody ? `${cT}·${bItem.text}` : cT,
        html: bItem.hasBody ? `${cH}${bItem.html}` : cH
      };
    });
    if (yp) genTerms.push(...yp.pieces);

    const joined = joinSignedTerms(genTerms);
    return {
      kind: 'ode',
      exactText: `y(${v}) = ${joined.text}`,
      exactHtml: `<i>y</i>(<i>${v}</i>) = ${joined.html}`,
      decimalText: `通解（其中 ${basis.map((_, i) => `C${i + 1}`).join('、')} 为任意常数；可通过「换行」附加 y(0)=... 求特解）`,
      steps
    };
  }

  // =========================================================================
  // 4. INTERCEPTOR FOR CAS.calculate
  // =========================================================================
  function trySolveExtension(rawInput, opts = {}) {
    const lines = String(rawInput)
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return null;

    // 1. Check Laplace / Inverse Laplace (single line)
    if (lines.length === 1) {
      const s = lines[0]
        .replace(/ℒ⁻¹\s*\(/g, 'ilaplace(')
        .replace(/ℒ\^-1\s*\(/g, 'ilaplace(')
        .replace(/ℒ\s*\(/g, 'laplace(');

      const mLap = s.match(/^(ilaplace|laplace)\((.*)\)$/);
      if (mLap) {
        const fn = mLap[1];
        const inner = mLap[2].trim();
        if (!inner) throw new Error(fn === 'laplace' ? '请输入需要做拉普拉斯变换的函数 f(t)' : '请输入需要做逆变换的象函数 F(s)');
        const ast = CAS.parseExpression(inner);
        return fn === 'laplace' ? solveLaplace(ast) : solveInverseLaplace(ast);
      }
    }

    // 2. Check ODE (single line or multi-line with initial conditions)
    if (isODELine(lines[0])) {
      return solveODE(lines, opts);
    }

    return null;
  }

  // Patch CAS.calculate transparently so all existing code & UI automatically gain Laplace + ODE!
  if (CAS && !CAS._extPatched) {
    const origCalc = CAS.calculate;
    CAS.calculate = function (rawInput, opts = {}) {
      const extRes = trySolveExtension(rawInput, opts);
      if (extRes) return extRes;
      return origCalc(rawInput, opts);
    };
    CAS._extPatched = true;
  }

  const CalculusExt = {
    solveLaplace,
    solveInverseLaplace,
    solveODE,
    trySolveExtension
  };

  root.CalculusExt = CalculusExt;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CalculusExt;
  }
})(typeof window !== 'undefined' ? window : globalThis);

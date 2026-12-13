/**
 * CAS Engine - Tokenizer, Parser, Arbitrary-Precision Evaluator,
 * Symbolic Simplifier & Differentiator, Equation / System / Inequality Solver.
 */
(function (root) {
  'use strict';

  const BigDec = root.BigDec || (typeof require !== 'undefined' ? require('./bigdec') : null);
  const Rational = root.Rational || (typeof require !== 'undefined' ? require('./rational') : null);

  // =========================================================================
  // 1. TOKENIZER
  // =========================================================================
  const FUNCTIONS = new Set([
    'sin', 'cos', 'tan', 'cot',
    'arcsin', 'arccos', 'arctan', 'arccot',
    'sinh', 'cosh', 'tanh',
    'ln', 'lg', 'log', 'exp',
    'sqrt', 'cbrt', 'nthroot', 'abs',
    'floor', 'ceil', 'round',
    'mod', 'gcd', 'lcm', 'nCr', 'nPr', 'C', 'P', 'diff'
  ]);

  const CONSTANTS = new Set(['π', 'pi', 'e', 'φ', 'phi']);

  function normalizeInput(raw) {
    return String(raw)
      .replace(/×/g, '*')
      .replace(/·/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/–/g, '-')
      .replace(/（/g, '(')
      .replace(/）/g, ')')
      .replace(/【/g, '[')
      .replace(/】/g, ']')
      .replace(/，/g, ',')
      .replace(/≥/g, '>=')
      .replace(/≤/g, '<=')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .replace(/⁴/g, '^4')
      .replace(/∞/g, 'Infinity');
  }

  function tokenize(expr) {
    const s = normalizeInput(expr);
    const tokens = [];
    let i = 0;

    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }

      // Number literal (integer or decimal)
      if (/\d/.test(ch) || (ch === '.' && i + 1 < s.length && /\d/.test(s[i + 1]))) {
        let j = i;
        let hasDot = false;
        while (j < s.length && (/\d/.test(s[j]) || (s[j] === '.' && !hasDot))) {
          if (s[j] === '.') hasDot = true;
          j++;
        }
        // Scientific notation e.g. 1.5e-3 (only if followed by +/-digit or digit, not variable e)
        if (j < s.length && (s[j] === 'E') && j + 1 < s.length && /[+-]?\d/.test(s.slice(j + 1, j + 3))) {
          j++;
          if (s[j] === '+' || s[j] === '-') j++;
          while (j < s.length && /\d/.test(s[j])) j++;
        }
        tokens.push({ type: 'NUM', value: s.slice(i, j) });
        i = j;
        continue;
      }

      // Square root symbol √
      if (ch === '√') {
        tokens.push({ type: 'FUNC', value: 'sqrt' });
        i++;
        continue;
      }

      // Constants π, φ
      if (ch === 'π' || ch === 'φ') {
        tokens.push({ type: 'CONST', value: ch });
        i++;
        continue;
      }

      // Multi-char operators >=, <=
      if ((ch === '>' || ch === '<') && s[i + 1] === '=') {
        tokens.push({ type: 'REL', value: ch + '=' });
        i += 2;
        continue;
      }
      if (ch === '=' || ch === '>' || ch === '<') {
        tokens.push({ type: 'REL', value: ch });
        i++;
        continue;
      }

      // Operators & punctuation
      if ('+-*/^,'.includes(ch)) {
        tokens.push({ type: ch === ',' ? 'COMMA' : 'OP', value: ch });
        i++;
        continue;
      }
      if (ch === '°' || ch === '%' || ch === '!' || ch === "'") {
        tokens.push({ type: 'POSTFIX', value: ch });
        i++;
        continue;
      }
      if ('([{'.includes(ch)) {
        tokens.push({ type: 'LPAREN', value: ch });
        i++;
        continue;
      }
      if (')]}'.includes(ch)) {
        tokens.push({ type: 'RPAREN', value: ch });
        i++;
        continue;
      }
      if (ch === '|') {
        tokens.push({ type: 'BAR', value: '|' });
        i++;
        continue;
      }

      // Identifiers (functions, constants, or single-letter variables)
      if (/[a-zA-Z]/.test(ch)) {
        let j = i;
        while (j < s.length && /[a-zA-Z]/.test(s[j])) j++;
        const word = s.slice(i, j);
        // Check if whole word is a known function or constant
        if (FUNCTIONS.has(word)) {
          tokens.push({ type: 'FUNC', value: word });
          i = j;
          continue;
        }
        if (word === 'pi' || word === 'phi') {
          tokens.push({ type: 'CONST', value: word === 'pi' ? 'π' : 'φ' });
          i = j;
          continue;
        }
        // Check if word starts with a known function name (e.g., "sinx" -> "sin", "x")
        let matchedPrefix = null;
        const sortedFns = ['arcsin', 'arccos', 'arctan', 'arccot', 'nthroot', 'floor', 'sqrt', 'cbrt', 'sinh', 'cosh', 'tanh', 'ceil', 'diff', 'sin', 'cos', 'tan', 'cot', 'abs', 'exp', 'log', 'mod', 'gcd', 'lcm', 'nCr', 'nPr', 'ln', 'lg'];
        for (const fn of sortedFns) {
          if (word.startsWith(fn) && word.length > fn.length) {
            matchedPrefix = fn;
            break;
          }
        }
        if (matchedPrefix) {
          tokens.push({ type: 'FUNC', value: matchedPrefix });
          i += matchedPrefix.length;
          continue;
        }
        // Otherwise split into individual variable/constant letters (e.g. "2xy" -> 2 * x * y)
        for (let k = 0; k < word.length; k++) {
          const c = word[k];
          if (c === 'e') tokens.push({ type: 'CONST', value: 'e' });
          else tokens.push({ type: 'VAR', value: c });
        }
        i = j;
        continue;
      }

      throw new Error(`无法识别的字符: "${ch}"`);
    }

    return insertImplicitMul(tokens);
  }

  function insertImplicitMul(raw) {
    const out = [];
    let barDepth = 0;
    for (let i = 0; i < raw.length; i++) {
      const cur = raw[i];
      const prev = out[out.length - 1];

      if (prev) {
        const prevIsVal = (
          prev.type === 'NUM' ||
          prev.type === 'VAR' ||
          prev.type === 'CONST' ||
          prev.type === 'RPAREN' ||
          prev.type === 'RBAR' ||
          prev.type === 'POSTFIX'
        );
        const curStartsVal = (
          cur.type === 'NUM' ||
          cur.type === 'VAR' ||
          cur.type === 'CONST' ||
          cur.type === 'FUNC' ||
          cur.type === 'LPAREN'
        );

        // Handle '|' disambiguation: opening bar vs closing bar
        if (cur.type === 'BAR') {
          if (barDepth > 0 && prevIsVal) {
            cur.type = 'RBAR';
            barDepth--;
            out.push(cur);
            continue;
          } else {
            if (prevIsVal) out.push({ type: 'OP', value: '*' });
            cur.type = 'LBAR';
            barDepth++;
            out.push(cur);
            continue;
          }
        }

        if (prevIsVal && curStartsVal) {
          // Don't insert * between NUM and NUM (shouldn't happen)
          if (!(prev.type === 'NUM' && cur.type === 'NUM')) {
            out.push({ type: 'OP', value: '*' });
          }
        }
      } else if (cur.type === 'BAR') {
        cur.type = 'LBAR';
        barDepth++;
      }

      out.push(cur);
    }
    return out;
  }

  // =========================================================================
  // 2. RECURSIVE DESCENT PARSER -> AST
  // =========================================================================
  function parseExpression(str) {
    const tokens = tokenize(str);
    if (tokens.length === 0) throw new Error('请输入数学公式');
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseAddSub() {
      let left = parseMulDiv();
      while (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMulDiv();
        left = { type: 'bin', op, left, right };
      }
      return left;
    }

    function parseMulDiv() {
      let left = parseUnary();
      while (peek() && peek().type === 'OP' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parseUnary();
        left = { type: 'bin', op, left, right };
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const arg = parseUnary();
        if (op === '+') return arg;
        return { type: 'neg', arg };
      }
      return parsePower();
    }

    function parsePower() {
      let base = parsePostfix();
      if (peek() && peek().type === 'OP' && peek().value === '^') {
        consume();
        const exp = parseUnary(); // right-associative, supports 2^-3
        return { type: 'bin', op: '^', left: base, right: exp };
      }
      return base;
    }

    function parsePostfix() {
      let node = parsePrimary();
      while (peek() && peek().type === 'POSTFIX') {
        const p = consume().value;
        if (p === '°') node = { type: 'deg', arg: node };
        else if (p === '%') node = { type: 'bin', op: '/', left: node, right: { type: 'num', value: '100' } };
        else if (p === '!') node = { type: 'call', name: 'factorial', args: [node] };
        else if (p === "'") node = { type: 'deriv', arg: node };
      }
      return node;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error('公式不完整，缺少运算数');

      if (tok.type === 'NUM') {
        consume();
        return { type: 'num', value: tok.value };
      }
      if (tok.type === 'CONST') {
        consume();
        return { type: 'const', name: tok.value };
      }
      if (tok.type === 'VAR') {
        consume();
        return { type: 'var', name: tok.value };
      }
      if (tok.type === 'FUNC') {
        const fn = consume().value;
        // Support sin^2(x)
        let fnPow = null;
        if (peek() && peek().type === 'OP' && peek().value === '^') {
          consume();
          fnPow = parsePrimary();
        }
        let args = [];
        if (peek() && peek().type === 'LPAREN') {
          consume();
          if (peek() && peek().type !== 'RPAREN') {
            args.push(parseAddSub());
            while (peek() && peek().type === 'COMMA') {
              consume();
              args.push(parseAddSub());
            }
          }
          if (!peek() || peek().type !== 'RPAREN') throw new Error(`函数 ${fn} 缺少右括号`);
          consume();
        } else {
          // Unary function without parentheses e.g. sin 30°, √2, lg 100
          args.push(parseUnary());
        }
        let callNode = { type: 'call', name: fn, args };
        if (fnPow) callNode = { type: 'bin', op: '^', left: callNode, right: fnPow };
        return callNode;
      }
      if (tok.type === 'LPAREN') {
        const open = consume().value;
        const inner = parseAddSub();
        const closeMap = { '(': ')', '[': ']', '{': '}' };
        if (!peek() || peek().type !== 'RPAREN') {
          throw new Error(`缺少匹配的闭合括号 "${closeMap[open]}"`);
        }
        consume();
        return inner;
      }
      if (tok.type === 'LBAR') {
        consume();
        const inner = parseAddSub();
        if (!peek() || peek().type !== 'RBAR') throw new Error('缺少闭合绝对值符号 "|"');
        consume();
        return { type: 'call', name: 'abs', args: [inner] };
      }

      throw new Error(`语法错误，意外符号: "${tok.value}"`);
    }

    const ast = parseAddSub();
    if (pos < tokens.length) {
      throw new Error(`语法错误，多余的符号: "${tokens[pos].value}"`);
    }
    return ast;
  }

  // Collect free variable names in AST
  function getVars(node, set = new Set()) {
    if (!node) return set;
    if (node.type === 'var') set.add(node.name);
    if (node.left) getVars(node.left, set);
    if (node.right) getVars(node.right, set);
    if (node.arg) getVars(node.arg, set);
    if (node.args) node.args.forEach(a => getVars(a, set));
    return set;
  }

  function hasDeriv(node) {
    if (!node) return false;
    if (node.type === 'deriv' || (node.type === 'call' && node.name === 'diff')) return true;
    if (node.left && hasDeriv(node.left)) return true;
    if (node.right && hasDeriv(node.right)) return true;
    if (node.arg && hasDeriv(node.arg)) return true;
    if (node.args && node.args.some(hasDeriv)) return true;
    return false;
  }

  // =========================================================================
  // 3. SYMBOLIC DIFFERENTIATION & SIMPLIFICATION
  // =========================================================================
  const N = (v) => ({ type: 'num', value: String(v) });
  const Bin = (op, left, right) => ({ type: 'bin', op, left, right });
  const Neg = (arg) => ({ type: 'neg', arg });
  const Call = (name, args) => ({ type: 'call', name, args });

  function isZeroNode(n) { return n.type === 'num' && BigDec.from(n.value).isZero(); }
  function isOneNode(n) { return n.type === 'num' && BigDec.from(n.value).eq(BigDec.ONE); }
  function isNumNode(n) { return n.type === 'num'; }

  function differentiate(node, v) {
    switch (node.type) {
      case 'num':
      case 'const':
        return N(0);
      case 'var':
        return node.name === v ? N(1) : N(0);
      case 'neg':
        return simplifyAST(Neg(differentiate(node.arg, v)));
      case 'deg':
        // d/dx (u°) = (π/180) * u'
        return simplifyAST(Bin('*', Bin('/', { type: 'const', name: 'π' }, N(180)), differentiate(node.arg, v)));
      case 'deriv': {
        const inner = expandDerivs(node.arg, v);
        return differentiate(inner, v);
      }
      case 'bin': {
        const u = node.left, w = node.right;
        const du = differentiate(u, v), dw = differentiate(w, v);
        if (node.op === '+' || node.op === '-') {
          return simplifyAST(Bin(node.op, du, dw));
        }
        if (node.op === '*') {
          return simplifyAST(Bin('+', Bin('*', du, w), Bin('*', u, dw)));
        }
        if (node.op === '/') {
          return simplifyAST(Bin('/', Bin('-', Bin('*', du, w), Bin('*', u, dw)), Bin('^', w, N(2))));
        }
        if (node.op === '^') {
          const uHasV = getVars(u).has(v);
          const wHasV = getVars(w).has(v);
          if (!uHasV && !wHasV) return N(0);
          if (uHasV && !wHasV) {
            // w * u^(w-1) * du
            return simplifyAST(Bin('*', Bin('*', w, Bin('^', u, Bin('-', w, N(1)))), du));
          }
          if (!uHasV && wHasV) {
            // u^w * ln(u) * dw
            if (u.type === 'const' && u.name === 'e') {
              return simplifyAST(Bin('*', node, dw));
            }
            return simplifyAST(Bin('*', Bin('*', node, Call('ln', [u])), dw));
          }
          // General u^w: u^w * (dw * ln(u) + w * du / u)
          return simplifyAST(Bin('*', node, Bin('+', Bin('*', dw, Call('ln', [u])), Bin('/', Bin('*', w, du), u))));
        }
        throw new Error('不支持对该运算符求导');
      }
      case 'call': {
        const fn = node.name;
        if (fn === 'diff') {
          const targetVar = node.args[1] && node.args[1].type === 'var' ? node.args[1].name : v;
          return differentiate(differentiate(node.args[0], targetVar), v);
        }
        const u = node.args[0];
        const du = differentiate(u, v);
        if (isZeroNode(du) && node.args.length === 1) return N(0);

        let outer;
        switch (fn) {
          case 'sin': outer = Call('cos', [u]); break;
          case 'cos': outer = Neg(Call('sin', [u])); break;
          case 'tan': outer = Bin('/', N(1), Bin('^', Call('cos', [u]), N(2))); break;
          case 'cot': outer = Neg(Bin('/', N(1), Bin('^', Call('sin', [u]), N(2)))); break;
          case 'arcsin': outer = Bin('/', N(1), Call('sqrt', [Bin('-', N(1), Bin('^', u, N(2)))])); break;
          case 'arccos': outer = Neg(Bin('/', N(1), Call('sqrt', [Bin('-', N(1), Bin('^', u, N(2)))]))); break;
          case 'arctan': outer = Bin('/', N(1), Bin('+', N(1), Bin('^', u, N(2)))); break;
          case 'arccot': outer = Neg(Bin('/', N(1), Bin('+', N(1), Bin('^', u, N(2))))); break;
          case 'sinh': outer = Call('cosh', [u]); break;
          case 'cosh': outer = Call('sinh', [u]); break;
          case 'tanh': outer = Bin('/', N(1), Bin('^', Call('cosh', [u]), N(2))); break;
          case 'exp': outer = Call('exp', [u]); break;
          case 'ln': outer = Bin('/', N(1), u); break;
          case 'lg': outer = Bin('/', N(1), Bin('*', u, Call('ln', [N(10)]))); break;
          case 'log': {
            if (node.args.length === 2) {
              const b = node.args[0], xArg = node.args[1];
              return differentiate(Bin('/', Call('ln', [xArg]), Call('ln', [b])), v);
            }
            outer = Bin('/', N(1), Bin('*', u, Call('ln', [N(10)])));
            break;
          }
          case 'sqrt': outer = Bin('/', N(1), Bin('*', N(2), Call('sqrt', [u]))); break;
          case 'abs': outer = Bin('/', u, Call('abs', [u])); break;
          default: throw new Error(`暂不支持对函数 ${fn} 符号求导`);
        }
        return simplifyAST(Bin('*', outer, du));
      }
      default:
        throw new Error('无法求导的表达式');
    }
  }

  function expandDerivs(node, defaultVar = 'x') {
    if (!node) return node;
    if (node.type === 'deriv') {
      const inner = expandDerivs(node.arg, defaultVar);
      const vars = [...getVars(inner)];
      const v = vars.includes('x') ? 'x' : (vars[0] || defaultVar);
      return simplifyAST(differentiate(inner, v));
    }
    if (node.type === 'call' && node.name === 'diff') {
      const inner = expandDerivs(node.args[0], defaultVar);
      const v = (node.args[1] && node.args[1].type === 'var') ? node.args[1].name : (getVars(inner).has('x') ? 'x' : ([...getVars(inner)][0] || defaultVar));
      return simplifyAST(differentiate(inner, v));
    }
    if (node.type === 'neg') return { type: 'neg', arg: expandDerivs(node.arg, defaultVar) };
    if (node.type === 'deg') return { type: 'deg', arg: expandDerivs(node.arg, defaultVar) };
    if (node.type === 'bin') return { type: 'bin', op: node.op, left: expandDerivs(node.left, defaultVar), right: expandDerivs(node.right, defaultVar) };
    if (node.type === 'call') return { type: 'call', name: node.name, args: node.args.map(a => expandDerivs(a, defaultVar)) };
    return node;
  }

  function simplifyAST(node) {
    if (!node) return node;
    if (node.type === 'neg') {
      const a = simplifyAST(node.arg);
      if (isZeroNode(a)) return N(0);
      if (a.type === 'neg') return a.arg;
      if (isNumNode(a)) {
        const d = BigDec.from(a.value).neg();
        return N(d.format(50));
      }
      return { type: 'neg', arg: a };
    }
    if (node.type === 'deg') return { type: 'deg', arg: simplifyAST(node.arg) };
    if (node.type === 'call') {
      return { type: 'call', name: node.name, args: node.args.map(simplifyAST) };
    }
    if (node.type !== 'bin') return node;

    const l = simplifyAST(node.left);
    const r = simplifyAST(node.right);
    const op = node.op;

    if (isNumNode(l) && isNumNode(r)) {
      const a = Rational.from(l.value), b = Rational.from(r.value);
      if (a && b) {
        if (op === '+') { const c = a.add(b); if (c.isInt()) return N(c.toString()); }
        if (op === '-') { const c = a.sub(b); if (c.isInt()) return N(c.toString()); }
        if (op === '*') { const c = a.mul(b); if (c.isInt()) return N(c.toString()); }
        if (op === '/' && !b.isZero()) { const c = a.div(b); if (c.isInt()) return N(c.toString()); }
        if (op === '^' && b.isInt() && b.n >= 0n && b.n <= 20n) {
          const c = a.powInt(b.n);
          if (c && c.isInt()) return N(c.toString());
        }
      }
    }

    if (op === '+') {
      if (isZeroNode(l)) return r;
      if (isZeroNode(r)) return l;
      if (r.type === 'neg') return simplifyAST(Bin('-', l, r.arg));
    }
    if (op === '-') {
      if (isZeroNode(r)) return l;
      if (isZeroNode(l)) return simplifyAST(Neg(r));
      if (r.type === 'neg') return simplifyAST(Bin('+', l, r.arg));
    }
    if (op === '*') {
      if (isZeroNode(l) || isZeroNode(r)) return N(0);
      if (isOneNode(l)) return r;
      if (isOneNode(r)) return l;
      if (isNumNode(l) && BigDec.from(l.value).eq(BigDec.NEG_ONE)) return simplifyAST(Neg(r));
      if (isNumNode(r) && BigDec.from(r.value).eq(BigDec.NEG_ONE)) return simplifyAST(Neg(l));
      // Put numbers on the left: x * 2 -> 2 * x
      if (!isNumNode(l) && isNumNode(r)) return simplifyAST(Bin('*', r, l));
      // Combine numeric factors: 2 * (3 * x) -> 6 * x
      if (isNumNode(l) && r.type === 'bin' && r.op === '*' && isNumNode(r.left)) {
        return simplifyAST(Bin('*', simplifyAST(Bin('*', l, r.left)), r.right));
      }
      // Pull negation out
      if (l.type === 'neg' && r.type === 'neg') return simplifyAST(Bin('*', l.arg, r.arg));
      if (l.type === 'neg') return simplifyAST(Neg(Bin('*', l.arg, r)));
      if (r.type === 'neg') return simplifyAST(Neg(Bin('*', l, r.arg)));
      // Move factor into fraction numerator: (1/u) * v -> v / u
      if (l.type === 'bin' && l.op === '/' && isOneNode(l.left)) {
        return simplifyAST(Bin('/', r, l.right));
      }
      if (r.type === 'bin' && r.op === '/' && isOneNode(r.left)) {
        return simplifyAST(Bin('/', l, r.right));
      }
    }
    if (op === '/') {
      if (isZeroNode(l)) return N(0);
      if (isOneNode(r)) return l;
      if (astToText(l) === astToText(r) && !isZeroNode(r)) return N(1);
      if (l.type === 'neg' && r.type === 'neg') return simplifyAST(Bin('/', l.arg, r.arg));
      if (l.type === 'neg') return simplifyAST(Neg(Bin('/', l.arg, r)));
      if (r.type === 'neg') return simplifyAST(Neg(Bin('/', l, r.arg)));
    }
    if (op === '^') {
      if (isZeroNode(r)) return N(1);
      if (isOneNode(r)) return l;
      if (isZeroNode(l)) return N(0);
      if (isOneNode(l)) return N(1);
    }
    return Bin(op, l, r);
  }

  // Format AST to clean readable math text & HTML
  function astPrecedence(node) {
    if (!node) return 10;
    if (node.type === 'bin') {
      if (node.op === '+' || node.op === '-') return 1;
      if (node.op === '*' || node.op === '/') return 2;
      if (node.op === '^') return 4;
    }
    if (node.type === 'neg') return 3;
    return 10;
  }

  function astToText(node, parentPrec = 0) {
    if (!node) return '';
    const p = astPrecedence(node);
    let s;
    switch (node.type) {
      case 'num': s = node.value; break;
      case 'var': s = node.name; break;
      case 'const': s = node.name; break;
      case 'deg': s = astToText(node.arg, 5) + '°'; break;
      case 'deriv': s = `(${astToText(node.arg, 0)})'`; break;
      case 'neg': {
        const inner = astToText(node.arg, 3);
        s = '-' + (astPrecedence(node.arg) < 3 ? `(${inner})` : inner);
        break;
      }
      case 'call': {
        if (node.name === 'abs') s = `|${astToText(node.args[0], 0)}|`;
        else if (node.name === 'sqrt') s = `√(${astToText(node.args[0], 0)})`;
        else if (node.name === 'factorial') s = `${astToText(node.args[0], 5)}!`;
        else s = `${node.name}(${node.args.map(a => astToText(a, 0)).join(', ')})`;
        break;
      }
      case 'bin': {
        if (node.op === '*') {
          const lt = astToText(node.left, 2);
          const rt = astToText(node.right, 2);
          const omitStar = (node.left.type === 'num') && (node.right.type !== 'num') && !(node.right.type === 'bin' && node.right.op === '/');
          s = omitStar ? `${lt}${rt}` : `${lt}·${rt}`;
        } else if (node.op === '^') {
          const lt = astToText(node.left, 5);
          const rt = astToText(node.right, 4);
          s = `${lt}^${rt}`;
        } else {
          const lt = astToText(node.left, p);
          const rt = astToText(node.right, node.op === '-' || node.op === '/' ? p + 1 : p);
          s = node.op === '/' ? `${lt}/${rt}` : `${lt} ${node.op} ${rt}`;
        }
        break;
      }
      default: s = '';
    }
    return p < parentPrec ? `(${s})` : s;
  }

  function astToHtml(node, parentPrec = 0) {
    if (!node) return '';
    const p = astPrecedence(node);
    let h;
    switch (node.type) {
      case 'num': h = node.value; break;
      case 'var': h = `<i>${node.name}</i>`; break;
      case 'const': h = node.name === 'e' ? '<i>e</i>' : node.name; break;
      case 'deg': h = astToHtml(node.arg, 5) + '°'; break;
      case 'deriv': h = `(${astToHtml(node.arg, 0)})′`; break;
      case 'neg': {
        const inner = astToHtml(node.arg, 3);
        h = '−' + (astPrecedence(node.arg) < 3 ? `(${inner})` : inner);
        break;
      }
      case 'call': {
        if (node.name === 'abs') h = `|${astToHtml(node.args[0], 0)}|`;
        else if (node.name === 'sqrt') h = `<span class="m-sqrt"><span class="m-rad-sign">√</span><span class="m-rad-body">${astToHtml(node.args[0], 0)}</span></span>`;
        else if (node.name === 'factorial') h = `${astToHtml(node.args[0], 5)}!`;
        else h = `<span class="m-fn">${node.name}</span>(${node.args.map(a => astToHtml(a, 0)).join(', ')})`;
        break;
      }
      case 'bin': {
        if (node.op === '/') {
          return `<span class="m-frac"><span class="m-num">${astToHtml(node.left, 0)}</span><span class="m-den">${astToHtml(node.right, 0)}</span></span>`;
        } else if (node.op === '^') {
          const baseNeedsParen = node.left.type === 'bin' || node.left.type === 'neg';
          const lb = baseNeedsParen ? `(${astToHtml(node.left, 0)})` : astToHtml(node.left, 5);
          h = `${lb}<sup class="m-sup">${astToHtml(node.right, 0)}</sup>`;
        } else if (node.op === '*') {
          const lh = astToHtml(node.left, 2);
          const rh = astToHtml(node.right, 2);
          const omit = (node.left.type === 'num') && (node.right.type !== 'num');
          h = omit ? `${lh}${rh}` : `${lh}·${rh}`;
        } else {
          const lh = astToHtml(node.left, p);
          const rh = astToHtml(node.right, node.op === '-' ? p + 1 : p);
          const sym = node.op === '-' ? ' − ' : ' + ';
          h = `${lh}${sym}${rh}`;
        }
        break;
      }
      default: h = '';
    }
    return p < parentPrec ? `(${h})` : h;
  }

  // =========================================================================
  // 4. HIGH-PRECISION NUMERIC & EXACT EVALUATOR
  // =========================================================================
  const TRIG_FNS = new Set(['sin', 'cos', 'tan', 'cot']);

  // Check whether an angle expression contains any explicit degree node (°)
  function hasExplicitDeg(node) {
    if (!node) return false;
    if (node.type === 'deg') return true;
    if (node.type === 'neg') return hasExplicitDeg(node.arg);
    if (node.type === 'bin') return hasExplicitDeg(node.left) || hasExplicitDeg(node.right);
    if (node.type === 'call') {
      if (TRIG_FNS.has(node.name)) return false;
      return node.args.some(hasExplicitDeg);
    }
    return false;
  }

  // Extract a pure degree numeric AST if the expression is built from ° quantities
  // (e.g., 30° + 30° -> 30 + 30, 2 * 30° -> 2 * 30, -45° -> -45)
  function extractPureDegNode(node) {
    if (!node) return null;
    if (node.type === 'deg') {
      return hasExplicitDeg(node.arg) ? null : node.arg;
    }
    if (node.type === 'neg') {
      const inner = extractPureDegNode(node.arg);
      return inner ? { type: 'neg', arg: inner } : null;
    }
    if (node.type === 'bin') {
      if (node.op === '+' || node.op === '-') {
        const l = extractPureDegNode(node.left);
        const r = extractPureDegNode(node.right);
        return (l && r) ? { type: 'bin', op: node.op, left: l, right: r } : null;
      }
      if (node.op === '*') {
        const l = extractPureDegNode(node.left);
        if (l && !hasExplicitDeg(node.right)) return { type: 'bin', op: '*', left: l, right: node.right };
        const r = extractPureDegNode(node.right);
        if (r && !hasExplicitDeg(node.left)) return { type: 'bin', op: '*', left: node.left, right: r };
        return null;
      }
      if (node.op === '/') {
        const l = extractPureDegNode(node.left);
        if (l && !hasExplicitDeg(node.right)) return { type: 'bin', op: '/', left: l, right: node.right };
        return null;
      }
    }
    return null;
  }

  // Extract exact rational multiple of π (e.g. π/6 -> Rational(1, 6), 2π/3 -> Rational(2, 3), 0 -> 0)
  function extractPiMultiple(node, opts = {}) {
    if (!node) return null;
    if (node.type === 'const' && node.name === 'π') return Rational.ONE;
    if (node.type === 'num') {
      const r = Rational.from(node.value);
      return (r && r.isZero()) ? Rational.ZERO : null;
    }
    if (node.type === 'neg') {
      const m = extractPiMultiple(node.arg, opts);
      return m ? m.neg() : null;
    }
    if (node.type === 'bin') {
      if (node.op === '+' || node.op === '-') {
        const l = extractPiMultiple(node.left, opts);
        const r = extractPiMultiple(node.right, opts);
        if (!l || !r) return null;
        return node.op === '+' ? l.add(r) : l.sub(r);
      }
      if (node.op === '*') {
        const lp = extractPiMultiple(node.left, opts);
        if (lp) {
          const rr = evalExactRational(node.right, opts);
          return rr ? lp.mul(rr) : null;
        }
        const rp = extractPiMultiple(node.right, opts);
        if (rp) {
          const lr = evalExactRational(node.left, opts);
          return lr ? rp.mul(lr) : null;
        }
        return null;
      }
      if (node.op === '/') {
        const lp = extractPiMultiple(node.left, opts);
        if (lp) {
          const rr = evalExactRational(node.right, opts);
          return (rr && !rr.isZero()) ? lp.div(rr) : null;
        }
        return null;
      }
    }
    return null;
  }

  function evalBigDec(node, env = {}, opts = {}) {
    const prec = opts.prec || BigDec.DEFAULT_PREC;
    const angleMode = opts.angleMode || 'DEG';

    switch (node.type) {
      case 'num':
        return BigDec.from(node.value);
      case 'const':
        if (node.name === 'π') return BigDec.PI(prec + 10);
        if (node.name === 'e') return BigDec.E(prec + 8);
        if (node.name === 'φ') return BigDec.ONE.add(BigDec.from(5).sqrt(prec + 8), prec + 8).mul(BigDec.HALF, prec);
        throw new Error('未知常数: ' + node.name);
      case 'var':
        if (env[node.name] !== undefined) return BigDec.from(env[node.name]);
        throw new Error(`未定义变量: ${node.name}`);
      case 'neg':
        return evalBigDec(node.arg, env, opts).neg();
      case 'deg': {
        // Converts x° to radians (x * pi / 180)
        const v = evalBigDec(node.arg, env, opts);
        return v.mul(BigDec.PI(prec + 10), prec + 10).div(BigDec.from(180), prec);
      }
      case 'deriv': {
        const expanded = expandDerivs(node);
        return evalBigDec(expanded, env, opts);
      }
      case 'bin': {
        const l = evalBigDec(node.left, env, opts);
        const r = evalBigDec(node.right, env, opts);
        if (node.op === '+') return l.add(r, prec);
        if (node.op === '-') return l.sub(r, prec);
        if (node.op === '*') return l.mul(r, prec);
        if (node.op === '/') return l.div(r, prec);
        if (node.op === '^') return l.pow(r, prec);
        throw new Error('未知运算符: ' + node.op);
      }
      case 'call': {
        const fn = node.name;
        if (TRIG_FNS.has(fn)) {
          const argNode = node.args[0];
          const pureDeg = extractPureDegNode(argNode);
          if (pureDeg) {
            const degVal = evalBigDec(pureDeg, env, opts);
            return BigDec[fn + 'Deg'](degVal, prec);
          }
          // If arg contains mixed explicit ° (e.g. 30° + π/6), deg nodes already converted to radians
          if (hasExplicitDeg(argNode)) {
            const radVal = evalBigDec(argNode, env, opts);
            return BigDec[fn](radVal, prec);
          }
          const v = evalBigDec(argNode, env, opts);
          if (angleMode === 'DEG') return BigDec[fn + 'Deg'](v, prec);
          return BigDec[fn](v, prec);
        }
        if (fn === 'arcsin' || fn === 'arccos' || fn === 'arctan' || fn === 'arccot') {
          const v = evalBigDec(node.args[0], env, opts);
          const map = { arcsin: 'asin', arccos: 'acos', arctan: 'atan', arccot: 'acot' };
          let rad = BigDec[map[fn]](v, prec + 8);
          if (angleMode === 'DEG') {
            rad = rad.mul(BigDec.from(180), prec + 8).div(BigDec.PI(prec + 8), prec);
          }
          return rad.roundPrec(prec);
        }
        const a0 = evalBigDec(node.args[0], env, opts);
        switch (fn) {
          case 'sinh': return BigDec.sinh(a0, prec);
          case 'cosh': return BigDec.cosh(a0, prec);
          case 'tanh': return BigDec.tanh(a0, prec);
          case 'sqrt': return a0.sqrt(prec);
          case 'cbrt': return a0.nthRoot(3, prec);
          case 'nthroot': {
            if (node.args.length !== 2) throw new Error('nthroot 需要两个参数: nthroot(次, 被开方数)');
            const a1 = evalBigDec(node.args[1], env, opts);
            return a1.nthRoot(a0, prec);
          }
          case 'abs': return a0.abs();
          case 'exp': return BigDec.exp(a0, prec);
          case 'ln': return BigDec.ln(a0, prec);
          case 'lg': return BigDec.log10(a0, prec);
          case 'log': {
            if (node.args.length === 2) {
              const a1 = evalBigDec(node.args[1], env, opts);
              return BigDec.logBase(a0, a1, prec);
            }
            return BigDec.log10(a0, prec);
          }
          case 'floor': return a0.floor();
          case 'ceil': return a0.ceil();
          case 'round': return a0.roundToInt();
          case 'factorial': return BigDec.factorial(a0);
          case 'mod': return a0.mod(evalBigDec(node.args[1], env, opts), prec);
          case 'gcd': {
            const a1 = evalBigDec(node.args[1], env, opts);
            if (!a0.isInt() || !a1.isInt()) throw new Error('gcd 需要整数参数');
            return new BigDec(BigDec.gcdBigInt(a0.toBigInt(), a1.toBigInt()), 0);
          }
          case 'lcm': {
            const a1 = evalBigDec(node.args[1], env, opts);
            if (!a0.isInt() || !a1.isInt()) throw new Error('lcm 需要整数参数');
            const ba = a0.toBigInt(), bb = a1.toBigInt();
            const g = BigDec.gcdBigInt(ba, bb);
            return new BigDec((ba < 0n ? -ba : ba) / g * (bb < 0n ? -bb : bb), 0);
          }
          case 'nCr': case 'C': return BigDec.nCr(a0, evalBigDec(node.args[1], env, opts));
          case 'nPr': case 'P': return BigDec.nPr(a0, evalBigDec(node.args[1], env, opts));
          default: throw new Error('未知函数: ' + fn);
        }
      }
      default:
        throw new Error('无法求值的节点类型');
    }
  }

  // Exact rational evaluation (returns Rational or null if irrational/transcendental)
  function evalExactRational(node, opts = {}) {
    try {
      switch (node.type) {
        case 'num': return Rational.from(node.value);
        case 'neg': { const v = evalExactRational(node.arg, opts); return v ? v.neg() : null; }
        case 'bin': {
          const l = evalExactRational(node.left, opts);
          const r = evalExactRational(node.right, opts);
          if (!l || !r) return null;
          if (node.op === '+') return l.add(r);
          if (node.op === '-') return l.sub(r);
          if (node.op === '*') return l.mul(r);
          if (node.op === '/') return r.isZero() ? null : l.div(r);
          if (node.op === '^') return r.isInt() ? l.powInt(r.n) : null;
          return null;
        }
        case 'call': {
          if (node.name === 'abs') { const v = evalExactRational(node.args[0], opts); return v ? v.abs() : null; }
          if (node.name === 'sqrt') {
            const v = evalExactRational(node.args[0], opts);
            if (!v || v.isNeg()) return null;
            const sr = Rational.simplifyRationalSqrt(v);
            return sr && sr.rational ? sr.rational : null;
          }
          if (node.name === 'factorial') {
            const v = evalExactRational(node.args[0], opts);
            if (!v || !v.isInt() || v.isNeg() || v.n > 100n) return null;
            return new Rational(BigDec.factorial(v.n).toBigInt(), 1n);
          }
          if (TRIG_FNS.has(node.name)) {
            const argNode = node.args[0];
            const pureDeg = extractPureDegNode(argNode);
            let degVal = null;
            if (pureDeg) {
              degVal = evalExactRational(pureDeg, opts);
            } else if (!hasExplicitDeg(argNode)) {
              if (opts.angleMode === 'DEG') {
                degVal = evalExactRational(argNode, opts);
              } else {
                const piMult = extractPiMultiple(argNode, opts);
                if (piMult) degVal = piMult.mul(new Rational(180n));
              }
            }
            if (!degVal || !degVal.isInt()) return null;
            const ex = Rational.exactTrigDeg(node.name, degVal);
            if (ex && !ex.text.includes('√')) return Rational.from(ex.text);
          }
          return null;
        }
        default: return null;
      }
    } catch (_) {
      return null;
    }
  }

  // Try to get a nice exact symbolic form for single trig or sqrt expressions
  function tryExactSymbolicForm(node, opts = {}) {
    // 1. Exact rational (skip integers and overly huge numerator/denominator fractions like 10^-100)
    const rat = evalExactRational(node, opts);
    if (rat) {
      if (rat.isInt()) return null; // integer already exact in decimal
      const nDigits = (rat.n < 0n ? -rat.n : rat.n).toString().length;
      const dDigits = rat.d.toString().length;
      if (nDigits > 12 || dDigits > 12) return null;
      return { text: rat.toString(), html: rat.toHtml() };
    }
    // 2. Exact sqrt of rational
    if (node.type === 'call' && node.name === 'sqrt') {
      const innerRat = evalExactRational(node.args[0], opts);
      if (innerRat && !innerRat.isNeg()) {
        const sr = Rational.simplifyRationalSqrt(innerRat);
        if (sr) return { text: sr.text, html: sr.html };
      }
    }
    // 3. Exact special angle trig (supports pure degree expressions like 30°+30° and radian π multiples like π/3)
    if (node.type === 'call' && TRIG_FNS.has(node.name)) {
      const argNode = node.args[0];
      const pureDeg = extractPureDegNode(argNode);
      let degVal = null;
      if (pureDeg) {
        degVal = evalExactRational(pureDeg, opts);
      } else if (!hasExplicitDeg(argNode)) {
        if (opts.angleMode === 'DEG') {
          degVal = evalExactRational(argNode, opts);
        } else {
          const piMult = extractPiMultiple(argNode, opts);
          if (piMult) degVal = piMult.mul(new Rational(180n));
        }
      }
      if (degVal && degVal.isInt()) {
        const ex = Rational.exactTrigDeg(node.name, degVal);
        if (ex) return ex;
      }
    }
    return null;
  }

  // =========================================================================
  // 5. POLYNOMIAL EXTRACTION (EXACT RATIONAL)
  // =========================================================================
  // Univariate polynomial: array of Rational coefficients [c0, c1, c2, ...]
  function polyTrim(p) {
    while (p.length > 1 && p[p.length - 1].isZero()) p.pop();
    return p;
  }
  function polyAdd(a, b) {
    const n = Math.max(a.length, b.length);
    const out = [];
    for (let i = 0; i < n; i++) out.push((a[i] || Rational.ZERO).add(b[i] || Rational.ZERO));
    return polyTrim(out);
  }
  function polySub(a, b) {
    const n = Math.max(a.length, b.length);
    const out = [];
    for (let i = 0; i < n; i++) out.push((a[i] || Rational.ZERO).sub(b[i] || Rational.ZERO));
    return polyTrim(out);
  }
  function polyMul(a, b) {
    const out = Array(a.length + b.length - 1).fill(Rational.ZERO);
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < b.length; j++) {
        out[i + j] = out[i + j].add(a[i].mul(b[j]));
      }
    }
    return polyTrim(out);
  }

  function extractPoly(node, v, opts = {}) {
    switch (node.type) {
      case 'num': {
        const r = Rational.from(node.value);
        return r ? [r] : null;
      }
      case 'var':
        return node.name === v ? [Rational.ZERO, Rational.ONE] : null;
      case 'neg': {
        const p = extractPoly(node.arg, v, opts);
        return p ? p.map(c => c.neg()) : null;
      }
      case 'bin': {
        const l = extractPoly(node.left, v, opts);
        const r = extractPoly(node.right, v, opts);
        if (!l || !r) return null;
        if (node.op === '+') return polyAdd(l, r);
        if (node.op === '-') return polySub(l, r);
        if (node.op === '*') return polyMul(l, r);
        if (node.op === '/') {
          if (r.length === 1 && !r[0].isZero()) return l.map(c => c.div(r[0]));
          return null;
        }
        if (node.op === '^') {
          if (r.length === 1 && r[0].isInt() && r[0].n >= 0n && r[0].n <= 12n) {
            let res = [Rational.ONE];
            const exp = Number(r[0].n);
            for (let i = 0; i < exp; i++) res = polyMul(res, l);
            return res;
          }
          return null;
        }
        return null;
      }
      default: {
        // Constant rational subexpression
        const rat = evalExactRational(node, opts);
        return rat ? [rat] : null;
      }
    }
  }

  function polyToDisplay(poly, v) {
    const termsText = [];
    const termsHtml = [];
    for (let deg = poly.length - 1; deg >= 0; deg--) {
      const c = poly[deg];
      if (c.isZero()) continue;
      const isFirst = termsText.length === 0;
      const neg = c.isNeg();
      const absC = c.abs();
      const signT = isFirst ? (neg ? '-' : '') : (neg ? ' - ' : ' + ');
      const signH = isFirst ? (neg ? '−' : '') : (neg ? ' − ' : ' + ');

      let varT = '', varH = '';
      if (deg === 1) { varT = v; varH = `<i>${v}</i>`; }
      else if (deg > 1) { varT = `${v}^${deg}`; varH = `<i>${v}</i><sup class="m-sup">${deg}</sup>`; }

      const showCoeff = deg === 0 || !absC.isOne();
      const cT = showCoeff ? absC.toString() : '';
      const cH = showCoeff ? absC.toHtml() : '';
      termsText.push(signT + cT + varT);
      termsHtml.push(signH + cH + varH);
    }
    if (termsText.length === 0) return { text: '0', html: '0' };
    return { text: termsText.join(''), html: termsHtml.join('') };
  }

  // Extract linear form: c0 + sum(c_v * v) -> { const: Rational, coeffs: Map<var, Rational> }
  function extractLinear(node, opts = {}) {
    const zero = () => ({ c: Rational.ZERO, m: new Map() });
    function addLin(a, b, sign = 1) {
      const res = { c: sign > 0 ? a.c.add(b.c) : a.c.sub(b.c), m: new Map(a.m) };
      for (const [k, val] of b.m.entries()) {
        const cur = res.m.get(k) || Rational.ZERO;
        const next = sign > 0 ? cur.add(val) : cur.sub(val);
        if (next.isZero()) res.m.delete(k);
        else res.m.set(k, next);
      }
      return res;
    }
    function scaleLin(a, s) {
      const res = { c: a.c.mul(s), m: new Map() };
      for (const [k, val] of a.m.entries()) {
        const nv = val.mul(s);
        if (!nv.isZero()) res.m.set(k, nv);
      }
      return res;
    }

    switch (node.type) {
      case 'num': {
        const r = Rational.from(node.value);
        return r ? { c: r, m: new Map() } : null;
      }
      case 'var': {
        const m = new Map();
        m.set(node.name, Rational.ONE);
        return { c: Rational.ZERO, m };
      }
      case 'neg': {
        const a = extractLinear(node.arg, opts);
        return a ? scaleLin(a, Rational.NEG_ONE) : null;
      }
      case 'bin': {
        const l = extractLinear(node.left, opts);
        const r = extractLinear(node.right, opts);
        if (!l || !r) return null;
        if (node.op === '+') return addLin(l, r, 1);
        if (node.op === '-') return addLin(l, r, -1);
        if (node.op === '*') {
          if (l.m.size === 0) return scaleLin(r, l.c);
          if (r.m.size === 0) return scaleLin(l, r.c);
          return null;
        }
        if (node.op === '/') {
          if (r.m.size === 0 && !r.c.isZero()) return scaleLin(l, r.c.inv());
          return null;
        }
        if (node.op === '^') {
          if (l.m.size === 0 && r.m.size === 0 && r.c.isInt()) {
            const p = l.c.powInt(r.c.n);
            return p ? { c: p, m: new Map() } : null;
          }
          if (r.m.size === 0 && r.c.isOne()) return l;
          return null;
        }
        return null;
      }
      default: {
        const rat = evalExactRational(node, opts);
        return rat ? { c: rat, m: new Map() } : null;
      }
    }
  }

  // =========================================================================
  // 6. EQUATION SOLVER (LINEAR, QUADRATIC, POLY, TRANSCENDENTAL)
  // =========================================================================
  function solveQuadraticExact(a, b, c, v, dispDigits) {
    // a*x^2 + b*x + c = 0 (Rational a, b, c)
    const steps = [];
    const disc = b.mul(b).sub(a.mul(c).mul(new Rational(4n)));
    steps.push(`整理为一元二次方程：${polyToDisplay([c, b, a], v).text} = 0`);
    steps.push(`判别式 Δ = b² - 4ac = ${disc.toString()}`);

    const twoA = a.mul(new Rational(2n));
    const negB = b.neg();

    if (disc.isZero()) {
      const x = negB.div(twoA);
      const dec = x.toBigDec().format(dispDigits);
      steps.push(`Δ = 0，方程有两个相等实根`);
      return {
        kind: 'equation',
        exactText: `${v} = ${x.toString()}`,
        exactHtml: `<i>${v}</i> = ${x.toHtml()}`,
        decimalText: `${v} = ${dec}`,
        roots: [{ exact: x.toString(), decimal: dec, real: x.toBigDec() }],
        steps
      };
    }

    if (disc.isPos()) {
      const sr = Rational.simplifyRationalSqrt(disc);
      if (sr && sr.rational) {
        const r1 = negB.sub(sr.rational).div(twoA);
        const r2 = negB.add(sr.rational).div(twoA);
        const [lo, hi] = r1.lt(r2) ? [r1, r2] : [r2, r1];
        const d1 = lo.toBigDec().format(dispDigits);
        const d2 = hi.toBigDec().format(dispDigits);
        steps.push(`Δ > 0 且为完全平方，求得两个有理实根`);
        return {
          kind: 'equation',
          exactText: `${v}₁ = ${lo.toString()},  ${v}₂ = ${hi.toString()}`,
          exactHtml: `<i>${v}</i><sub>1</sub> = ${lo.toHtml()} , &nbsp; <i>${v}</i><sub>2</sub> = ${hi.toHtml()}`,
          decimalText: `${v}₁ = ${d1}\n${v}₂ = ${d2}`,
          roots: [
            { exact: lo.toString(), decimal: d1, real: lo.toBigDec() },
            { exact: hi.toString(), decimal: d2, real: hi.toBigDec() }
          ],
          steps
        };
      }
      // Irrational real roots: (-b ± sqrt(disc)) / (2a)
      const discDec = disc.toBigDec(BigDec.DEFAULT_PREC + 10);
      const sqrtD = discDec.sqrt(BigDec.DEFAULT_PREC);
      const twoADec = twoA.toBigDec(BigDec.DEFAULT_PREC);
      const negBDec = negB.toBigDec(BigDec.DEFAULT_PREC);
      const x1Dec = negBDec.sub(sqrtD).div(twoADec);
      const x2Dec = negBDec.add(sqrtD).div(twoADec);
      const [loDec, hiDec] = x1Dec.lt(x2Dec) ? [x1Dec, x2Dec] : [x2Dec, x1Dec];

      // Build clean exact radical form: (-b ± sqrt(disc)) / (2a)
      const scale = a.d * b.d * c.d; // make integer coeffs
      const ai = a.mul(new Rational(scale)).n;
      const bi = b.mul(new Rational(scale)).n;
      const ci = c.mul(new Rational(scale)).n;
      const dInt = bi * bi - 4n * ai * ci;
      const simp = Rational.simplifyIntSqrt(dInt);
      const denom2a = 2n * ai;
      const g = BigDec.gcdBigInt(BigDec.gcdBigInt(bi, simp.out), denom2a);
      let nb = -bi / g;
      let kOut = simp.out / g;
      let den = denom2a / g;
      if (den < 0n) { nb = -nb; den = -den; }
      const kStr = kOut === 1n ? '' : kOut.toString();
      const radT = `${kStr}√${simp.rad}`;
      const radH = `${kStr}<span class="m-sqrt"><span class="m-rad-sign">√</span><span class="m-rad-body">${simp.rad}</span></span>`;

      let exactText, exactHtml;
      if (den === 1n) {
        exactText = nb === 0n ? `${v} = ±${radT}` : `${v} = ${nb} ± ${radT}`;
        exactHtml = nb === 0n ? `<i>${v}</i> = ±${radH}` : `<i>${v}</i> = ${nb} ± ${radH}`;
      } else {
        const numT = nb === 0n ? `±${radT}` : `${nb} ± ${radT}`;
        const numH = nb === 0n ? `±${radH}` : `${nb} ± ${radH}`;
        exactText = `${v} = (${numT}) / ${den}`;
        exactHtml = `<i>${v}</i> = <span class="m-frac"><span class="m-num">${numH}</span><span class="m-den">${den}</span></span>`;
      }
      steps.push(`Δ > 0，使用求根公式 x = (-b ± √Δ) / (2a)`);
      return {
        kind: 'equation',
        exactText,
        exactHtml,
        decimalText: `${v}₁ ≈ ${loDec.format(dispDigits)}\n${v}₂ ≈ ${hiDec.format(dispDigits)}`,
        roots: [
          { exact: exactText, decimal: loDec.format(dispDigits), real: loDec },
          { exact: exactText, decimal: hiDec.format(dispDigits), real: hiDec }
        ],
        steps
      };
    }

    // Complex conjugate roots (disc < 0)
    const absDisc = disc.neg();
    const realPart = negB.div(twoA);
    const imagDec = absDisc.toBigDec().sqrt().div(twoA.abs().toBigDec());
    const imagSr = Rational.simplifyRationalSqrt(absDisc);
    const realT = realPart.isZero() ? '' : `${realPart.toString()} `;
    const realH = realPart.isZero() ? '' : `${realPart.toHtml()} `;
    const imagSimple = imagSr && imagSr.rational ? imagSr.rational.div(twoA.abs()) : null;
    const imagT = imagSimple ? (imagSimple.isOne() ? 'i' : `${imagSimple.toString()}i`) : `${imagDec.format(12)}i`;
    const imagH = imagSimple ? (imagSimple.isOne() ? '<i>i</i>' : `${imagSimple.toHtml()}<i>i</i>`) : `${imagDec.format(12)}<i>i</i>`;
    steps.push(`Δ < 0，方程在实数范围内无解，存在共轭复数根`);
    return {
      kind: 'equation',
      exactText: `${v} = ${realT}± ${imagT}`.trim(),
      exactHtml: `<i>${v}</i> = ${realH}± ${imagH}`,
      decimalText: `${v} = ${realPart.toBigDec().format(dispDigits)} ± ${imagDec.format(dispDigits)}i`,
      roots: [],
      steps
    };
  }

  // Numerical high-precision root finder (multi-interval scan + Brent/Secant/Newton)
  function findNumericalRoots(fNode, v, opts = {}) {
    const evalNum = (xNum) => {
      try {
        const res = evalBigDec(fNode, { [v]: BigDec.from(xNum) }, { ...opts, prec: 24 });
        return res.toNumber();
      } catch (_) {
        return NaN;
      }
    };
    const evalHigh = (xDec) => evalBigDec(fNode, { [v]: xDec }, { ...opts, prec: BigDec.DEFAULT_PREC });

    // Generate dense sample points covering [-1000, 1000]
    const samples = [];
    for (let x = -10; x <= 10; x += 0.25) samples.push(x);
    for (let x = 11; x <= 100; x += 2) { samples.push(x); samples.push(-x); }
    for (let x = 120; x <= 1000; x += 40) { samples.push(x); samples.push(-x); }
    samples.sort((a, b) => a - b);

    const brackets = [];
    let prevX = samples[0], prevY = evalNum(prevX);
    for (let i = 1; i < samples.length; i++) {
      const curX = samples[i], curY = evalNum(curX);
      if (Number.isFinite(curY) && Math.abs(curY) < 1e-12) {
        brackets.push([curX - 1e-4, curX + 1e-4]);
      } else if (Number.isFinite(prevY) && Number.isFinite(curY) && prevY * curY < 0) {
        brackets.push([prevX, curX]);
      }
      prevX = curX;
      prevY = curY;
    }

    const roots = [];
    const targetPrec = BigDec.DEFAULT_PREC - 12;

    for (const [lo0, hi0] of brackets) {
      try {
        // First refine with fast float64 bisection
        let a = lo0, b = hi0;
        let fa = evalNum(a), fb = evalNum(b);
        if (!Number.isFinite(fa) || !Number.isFinite(fb)) continue;
        if (fa * fb > 0) {
          // Check midpoint
          const mid = (a + b) / 2;
          const fm = evalNum(mid);
          if (Math.abs(fm) < 1e-9) { a = mid - 1e-6; b = mid + 1e-6; }
          else continue;
        }
        for (let iter = 0; iter < 50; iter++) {
          const m = (a + b) / 2;
          const fm = evalNum(m);
          if (!Number.isFinite(fm)) break;
          if (Math.abs(fm) < 1e-14) { a = b = m; break; }
          if (fa * fm <= 0) { b = m; fb = fm; } else { a = m; fa = fm; }
        }
        // High-precision Secant / Bisection hybrid in BigDec
        let x0 = BigDec.from(a);
        let x1 = BigDec.from(b === a ? a + 1e-12 : b);
        let f0 = evalHigh(x0);
        let f1 = evalHigh(x1);
        for (let iter = 0; iter < 40; iter++) {
          if (f1.isZero() || f1.mag() < -targetPrec) break;
          const denom = f1.sub(f0);
          if (denom.isZero()) break;
          const step = f1.mul(x1.sub(x0)).div(denom);
          const x2 = x1.sub(step);
          x0 = x1; f0 = f1;
          x1 = x2; f1 = evalHigh(x1);
          if (step.isZero() || step.mag() < -targetPrec) break;
        }
        // Verify residual
        if (f1.isZero() || f1.mag() < -25) {
          // Deduplicate
          const dup = roots.some(r => r.sub(x1).abs().mag() < -15);
          if (!dup) roots.push(x1);
        }
      } catch (_) {
        // ignore invalid bracket
      }
    }
    roots.sort((a, b) => a.cmp(b));
    return roots;
  }

  // =========================================================================
  // 6b. HIGHER-DEGREE POLYNOMIAL SOLVER (ALL REAL + COMPLEX ROOTS, BIGDEC POLISH)
  // =========================================================================
  function polyEvalRat(poly, r) {
    let acc = Rational.ZERO;
    for (let i = poly.length - 1; i >= 0; i--) acc = acc.mul(r).add(poly[i]);
    return acc;
  }

  function polyDivLinearRat(poly, r) {
    // Divide poly by (x - r) using exact Horner synthetic division
    const n = poly.length - 1;
    const q = Array(n).fill(Rational.ZERO);
    let carry = poly[n];
    q[n - 1] = carry;
    for (let i = n - 1; i >= 1; i--) {
      carry = poly[i].add(carry.mul(r));
      if (i >= 1) q[i - 1] = carry;
    }
    return polyTrim(q);
  }

  function bigIntDivisors(n) {
    n = n < 0n ? -n : n;
    if (n === 0n) return [1n];
    const small = [], large = [];
    const cap = n > 1000000n ? 1000n : n;
    for (let i = 1n; i * i <= n && i <= cap; i++) {
      if (n % i === 0n) {
        small.push(i);
        if (i * i !== n) large.push(n / i);
      }
    }
    return [...small, ...large.reverse()];
  }

  function findOneRationalRoot(poly) {
    if (poly[0].isZero()) return Rational.ZERO;
    let lcmD = 1n;
    for (const c of poly) {
      const g = BigDec.gcdBigInt(lcmD, c.d);
      lcmD = (lcmD / g) * c.d;
    }
    const ints = poly.map(c => c.n * (lcmD / c.d));
    const a0 = ints[0];
    const an = ints[ints.length - 1];
    const ps = bigIntDivisors(a0);
    const qs = bigIntDivisors(an);
    for (const p of ps) {
      for (const q of qs) {
        for (const sgn of [1n, -1n]) {
          const cand = new Rational(sgn * p, q);
          if (polyEvalRat(poly, cand).isZero()) return cand;
        }
      }
    }
    return null;
  }

  // Aberth-Ehrlich simultaneous complex root finder in float64
  function aberthEhrlich(monicCoeffs) {
    const d = monicCoeffs.length - 1; // monicCoeffs[d] === 1
    // Cauchy root radius estimate
    let maxC = 0;
    for (let i = 0; i < d; i++) maxC = Math.max(maxC, Math.abs(monicCoeffs[i]));
    const R = Math.max(0.5, 1 + maxC);
    const geom = Math.abs(monicCoeffs[0]) > 0 ? Math.pow(Math.abs(monicCoeffs[0]), 1 / d) : R * 0.5;
    const rad0 = Math.min(R, Math.max(0.4, geom * 1.15));

    // Asymmetric circle starting points
    const roots = [];
    for (let k = 0; k < d; k++) {
      const theta = (2 * Math.PI * k) / d + 0.1234567;
      roots.push({ re: rad0 * Math.cos(theta), im: rad0 * Math.sin(theta) });
    }

    for (let iter = 0; iter < 400; iter++) {
      let maxStep = 0;
      for (let k = 0; k < d; k++) {
        const zr = roots[k].re, zi = roots[k].im;
        // Evaluate P(z) and P'(z) via Horner
        let pr = monicCoeffs[d], pi = 0;
        let dr = 0, di = 0;
        for (let i = d - 1; i >= 0; i--) {
          const ndr = dr * zr - di * zi + pr;
          const ndi = dr * zi + di * zr + pi;
          dr = ndr; di = ndi;
          const npr = pr * zr - pi * zi + monicCoeffs[i];
          const npi = pr * zi + pi * zr;
          pr = npr; pi = npi;
        }
        const dAbs2 = dr * dr + di * di;
        if (dAbs2 < 1e-300) continue;
        // t = P(z) / P'(z)
        const tr = (pr * dr + pi * di) / dAbs2;
        const ti = (pi * dr - pr * di) / dAbs2;

        // s = sum_{j != k} 1 / (z_k - z_j)
        let sr = 0, si = 0;
        for (let j = 0; j < d; j++) {
          if (j === k) continue;
          const xr = zr - roots[j].re;
          const xi = zi - roots[j].im;
          const x2 = xr * xr + xi * xi;
          if (x2 < 1e-300) continue;
          sr += xr / x2;
          si -= xi / x2;
        }

        // denom = 1 - t * s
        const denR = 1 - (tr * sr - ti * si);
        const denI = -(tr * si + ti * sr);
        const den2 = denR * denR + denI * denI;
        if (den2 < 1e-300) continue;

        // w = t / denom
        const wr = (tr * denR + ti * denI) / den2;
        const wi = (ti * denR - tr * denI) / den2;
        roots[k].re -= wr;
        roots[k].im -= wi;
        const step = Math.hypot(wr, wi);
        if (step > maxStep) maxStep = step;
      }
      if (maxStep < 1e-14) break;
    }
    return roots;
  }

  // Polish a single complex root (re, im) to high BigDec precision using complex Newton-Raphson
  function polishComplexRootBigDec(coeffsDec, initRe, initIm, prec) {
    const workP = prec + 14;
    const d = coeffsDec.length - 1;
    let zr = BigDec.from(initRe);
    let zi = Math.abs(initIm) < 1e-8 ? BigDec.ZERO : BigDec.from(initIm);
    const targetMag = -(prec + 4);

    for (let iter = 0; iter < 18; iter++) {
      // Horner for P(z) and P'(z) in complex BigDec
      let pr = coeffsDec[d], pi = BigDec.ZERO;
      let dr = BigDec.ZERO, di = BigDec.ZERO;
      for (let i = d - 1; i >= 0; i--) {
        const ndr = dr.mul(zr, workP).sub(di.mul(zi, workP), workP).add(pr, workP);
        const ndi = dr.mul(zi, workP).add(di.mul(zr, workP), workP).add(pi, workP);
        dr = ndr; di = ndi;
        const npr = pr.mul(zr, workP).sub(pi.mul(zi, workP), workP).add(coeffsDec[i], workP);
        const npi = pr.mul(zi, workP).add(pi.mul(zr, workP), workP);
        pr = npr; pi = npi;
      }
      const pMag = Math.max(pr.isZero() ? -999 : pr.mag(), pi.isZero() ? -999 : pi.mag());
      if (pMag < targetMag) break;

      const dAbs2 = dr.mul(dr, workP).add(di.mul(di, workP), workP);
      if (dAbs2.isZero() || dAbs2.mag() < -workP) break;

      const wr = pr.mul(dr, workP).add(pi.mul(di, workP), workP).div(dAbs2, workP);
      const wi = pi.mul(dr, workP).sub(pr.mul(di, workP), workP).div(dAbs2, workP);
      zr = zr.sub(wr, workP);
      zi = zi.sub(wi, workP);

      const stepMag = Math.max(wr.isZero() ? -999 : wr.mag(), wi.isZero() ? -999 : wi.mag());
      if (stepMag < targetMag) break;
    }

    // Snap tiny noise near 0 cleanly
    const snapMag = -Math.min(28, Math.floor(prec * 0.55));
    if (!zr.isZero() && zr.mag() < snapMag) zr = BigDec.ZERO;
    if (!zi.isZero() && zi.mag() < snapMag) zi = BigDec.ZERO;
    return { re: zr.roundPrec(prec), im: zi.roundPrec(prec) };
  }

  function polyDivModRat(a, b) {
    let rem = polyTrim(a.slice());
    b = polyTrim(b);
    const db = b.length - 1;
    if (rem.length - 1 < db) return { q: [Rational.ZERO], rem };
    const q = Array(rem.length - db).fill(Rational.ZERO);
    const leadB = b[db];
    for (let i = rem.length - 1; i >= db; i--) {
      if (rem[i].isZero()) continue;
      const coeff = rem[i].div(leadB);
      q[i - db] = coeff;
      for (let j = 0; j <= db; j++) rem[i - db + j] = rem[i - db + j].sub(coeff.mul(b[j]));
    }
    return { q: polyTrim(q), rem: polyTrim(rem) };
  }

  function polyDerivRat(p) {
    if (p.length <= 1) return [Rational.ZERO];
    const out = [];
    for (let i = 1; i < p.length; i++) out.push(p[i].mul(new Rational(BigInt(i))));
    return polyTrim(out);
  }

  function polyGcdRat(a, b) {
    a = polyTrim(a); b = polyTrim(b);
    while (!(b.length === 1 && b[0].isZero())) {
      const r = polyDivModRat(a, b).rem;
      a = b; b = r;
    }
    const lead = a[a.length - 1];
    return lead.isZero() ? a : a.map(c => c.div(lead));
  }

  // Exact Yun-style square-free decomposition: returns [{ poly, mult }, ...] with pairwise coprime square-free factors
  function squareFreeFactorsRat(poly) {
    let p = polyTrim(poly);
    const factors = [];
    let mult = 1;
    while (p.length - 1 >= 1) {
      const g = polyGcdRat(p, polyDerivRat(p));
      if (g.length - 1 === 0) {
        factors.push({ poly: p, mult });
        break;
      }
      const sqFree = polyDivModRat(p, g).q;
      const nextG = polyGcdRat(g, polyDerivRat(g));
      const nextSqFree = nextG.length - 1 === 0 ? g : polyDivModRat(g, nextG).q;
      const exactMultFactor = polyDivModRat(sqFree, nextSqFree).q;
      if (exactMultFactor.length - 1 >= 1) factors.push({ poly: exactMultFactor, mult });
      p = g;
      mult++;
    }
    return factors;
  }

  function solveHigherDegreePoly(poly, v, dispDigits, opts = {}) {
    const workP = Math.max(BigDec.DEFAULT_PREC, dispDigits + 16);
    const origDeg = poly.length - 1;
    const steps = [`整理为 ${origDeg} 次多项式方程：${polyToDisplay(poly, v).text} = 0`];

    // 1. Deflate exact rational roots
    let rem = polyTrim(poly);
    const exactRatRoots = [];
    while (rem.length - 1 >= 1) {
      const rr = findOneRationalRoot(rem);
      if (!rr) break;
      exactRatRoots.push(rr);
      rem = polyDivLinearRat(rem, rr);
    }

    if (exactRatRoots.length > 0) {
      const uniq = [...new Set(exactRatRoots.map(r => r.toString()))];
      steps.push(`通过有理根定理提取精确有理根：${uniq.join(', ')}`);
    }

    const realEntries = [];
    const complexPairs = [];
    const inequalityRoots = [];

    // Add exact rational roots (deduplicate with multiplicity count)
    const ratCountMap = new Map();
    for (const r of exactRatRoots) {
      const k = r.toString();
      if (!ratCountMap.has(k)) ratCountMap.set(k, { rat: r, mult: 0 });
      ratCountMap.get(k).mult++;
    }
    for (const { rat, mult } of ratCountMap.values()) {
      const dec = rat.toBigDec(workP);
      realEntries.push({
        exact: true,
        re: dec,
        rat,
        mult,
        shortText: rat.toString(),
        shortHtml: rat.toHtml(),
        fullDec: dec.format(dispDigits)
      });
      inequalityRoots.push({ exact: rat.toString(), decimal: dec.format(dispDigits), real: dec });
    }

    // 2. Square-free decompose remaining polynomial so repeated irrational/complex roots solve with full precision!
    const sqFactors = rem.length - 1 >= 1 ? squareFreeFactorsRat(rem) : [];
    let usedAberth = false;

    for (const { poly: fac, mult: facMult } of sqFactors) {
      const fDeg = fac.length - 1;
      if (fDeg === 2) {
        const qRes = solveQuadraticExact(fac[2], fac[1], fac[0], v, dispDigits);
        if (qRes.roots && qRes.roots.length > 0) {
          for (const r of qRes.roots) {
            realEntries.push({
              exact: !r.exact.includes('±'),
              re: r.real,
              mult: facMult,
              shortText: r.real.format(Math.min(dispDigits, 16)),
              shortHtml: r.real.format(Math.min(dispDigits, 16)).replace(/-/g, '−'),
              fullDec: r.decimal
            });
            inequalityRoots.push(r);
          }
        } else {
          const a = fac[2], b = fac[1], c = fac[0];
          const disc = b.mul(b).sub(a.mul(c).mul(new Rational(4n)));
          const twoA = a.mul(new Rational(2n));
          const reRat = b.neg().div(twoA);
          const imDec = disc.neg().toBigDec(workP).sqrt(workP).div(twoA.abs().toBigDec(workP), workP);
          const sr = Rational.simplifyRationalSqrt(disc.neg());
          const imExactText = sr && sr.rational
            ? (sr.rational.div(twoA.abs()).isOne() ? 'i' : `${sr.rational.div(twoA.abs()).toString()}i`)
            : (sr ? `(${sr.text}/${twoA.abs().toString()})i` : null);
          const imExactHtml = sr && sr.rational
            ? (sr.rational.div(twoA.abs()).isOne() ? '<i>i</i>' : `${sr.rational.div(twoA.abs()).toHtml()}<i>i</i>`)
            : (sr ? `<span class="m-frac"><span class="m-num">${sr.html}</span><span class="m-den">${twoA.abs().toHtml()}</span></span><i>i</i>` : null);
          complexPairs.push({
            exact: !!imExactText,
            re: reRat.toBigDec(workP),
            im: imDec,
            reRat,
            mult: facMult,
            shortText: reRat.isZero()
              ? `±${imExactText || imDec.format(Math.min(dispDigits, 14)) + 'i'}`
              : `${reRat.toString()} ± ${imExactText || imDec.format(Math.min(dispDigits, 14)) + 'i'}`,
            shortHtml: reRat.isZero()
              ? `±${imExactHtml || imDec.format(Math.min(dispDigits, 14)) + '<i>i</i>'}`
              : `${reRat.toHtml()} ± ${imExactHtml || imDec.format(Math.min(dispDigits, 14)) + '<i>i</i>'}`
          });
        }
        steps.push(`二次因式 ${polyToDisplay(fac, v).text} = 0${facMult > 1 ? `（${facMult}重）` : ''} 使用求根公式精确求解`);
      } else if (fDeg >= 3) {
        usedAberth = true;
        const lead = fac[fDeg];
        const monicFloat = fac.map(c => c.div(lead).toBigDec(20).toNumber());
        const coeffsDec = fac.map(c => c.div(lead).toBigDec(workP));
        const approxRoots = aberthEhrlich(monicFloat);
        const polished = approxRoots.map(r => polishComplexRootBigDec(coeffsDec, r.re, r.im, workP));

        const used = new Array(polished.length).fill(false);
        const tolMag = -12;
        const isClose = (a, b) => {
          const diff = a.sub(b).abs();
          return diff.isZero() || diff.mag() < tolMag;
        };

        for (let i = 0; i < polished.length; i++) {
          if (used[i]) continue;
          used[i] = true;
          const z = polished[i];

          if (z.im.isZero()) {
            const shortStr = z.re.format(Math.min(dispDigits, 16));
            const fullStr = z.re.format(dispDigits);
            realEntries.push({
              exact: false,
              re: z.re,
              mult: facMult,
              shortText: shortStr,
              shortHtml: shortStr.replace(/-/g, '−'),
              fullDec: fullStr
            });
            inequalityRoots.push({ exact: shortStr, decimal: fullStr, real: z.re });
          } else {
            const absIm = z.im.abs();
            for (let j = i + 1; j < polished.length; j++) {
              if (!used[j] && !polished[j].im.isZero() && isClose(z.re, polished[j].re) && isClose(z.im.neg(), polished[j].im)) {
                used[j] = true;
                break;
              }
            }
            const shortDigits = Math.min(dispDigits, 14);
            const reS = z.re.format(shortDigits);
            const imS = absIm.format(shortDigits);
            const imDispT = imS === '1' ? 'i' : `${imS}i`;
            const imDispH = imS === '1' ? '<i>i</i>' : `${imS}<i>i</i>`;
            complexPairs.push({
              exact: false,
              re: z.re,
              im: absIm,
              mult: facMult,
              shortText: z.re.isZero() ? `±${imDispT}` : `${reS} ± ${imDispT}`,
              shortHtml: z.re.isZero() ? `±${imDispH}` : `${reS.replace(/-/g, '−')} ± ${imDispH}`
            });
          }
        }
      }
    }

    if (usedAberth) {
      steps.push(`使用复平面 Aberth-Ehrlich 全根算法 + ${workP} 位高精度复数牛顿抛光求得全部实根与虚根`);
    }

    // Sort real roots ascending, complex pairs by real part then imag part
    realEntries.sort((a, b) => a.re.cmp(b.re));
    complexPairs.sort((a, b) => a.re.cmp(b.re) || a.im.cmp(b.im));

    const toSub = (num) => String(num).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
    const exactTextLines = [];
    const exactHtmlLines = [];
    const decLines = [];
    let idx = 1;

    for (const r of realEntries) {
      const sym = r.exact ? '=' : '≈';
      const multNote = r.mult > 1 ? ` (${r.mult}重根)` : '';
      const subT = (realEntries.length === 1 && complexPairs.length === 0) ? '' : toSub(idx);
      const subH = (realEntries.length === 1 && complexPairs.length === 0) ? '' : `<sub>${idx}</sub>`;
      exactTextLines.push(`${v}${subT} ${sym} ${r.shortText}${multNote}`);
      exactHtmlLines.push(`<div><i>${v}</i>${subH} ${sym} ${r.shortHtml}${multNote}</div>`);
      decLines.push(`${v}${subT || ''} = ${r.fullDec}${multNote}`);
      idx += r.mult;
    }

    for (const cp of complexPairs) {
      const sym = cp.exact ? '=' : '≈';
      const idx1 = idx, idx2 = idx + 1;
      const multNote = cp.mult > 1 ? ` (${cp.mult}重共轭根)` : '';
      const subT = `${toSub(idx1)},${toSub(idx2)}`;
      const subH = `<sub>${idx1},${idx2}</sub>`;
      exactTextLines.push(`${v}${subT} ${sym} ${cp.shortText}${multNote}`);
      exactHtmlLines.push(`<div><i>${v}</i>${subH} ${sym} ${cp.shortHtml}${multNote}</div>`);

      const fullRe = cp.re.format(dispDigits);
      const fullIm = cp.im.format(dispDigits);
      const imFullStr = fullIm === '1' ? 'i' : `${fullIm}i`;
      decLines.push(`${v}${idx1},${idx2} = ${cp.re.isZero() ? `±${imFullStr}` : `${fullRe} ± ${imFullStr}`}${multNote}`);
      idx += 2 * cp.mult;
    }

    const realTotal = realEntries.reduce((s, e) => s + e.mult, 0);
    const complexTotal = complexPairs.reduce((s, e) => s + 2 * e.mult, 0);
    steps.push(`共求得 ${realTotal} 个实根、${complexTotal} 个虚根（计重数共 ${realTotal + complexTotal} 根）`);

    return {
      kind: 'equation',
      exactText: exactTextLines.join('\n'),
      exactHtml: exactHtmlLines.join(''),
      decimalText: decLines.join('\n'),
      roots: inequalityRoots,
      steps
    };
  }

  function solveSingleEquation(lhsNode, rhsNode, opts = {}) {
    const dispDigits = opts.displayDigits || 50;
    const diffNode = simplifyAST(Bin('-', lhsNode, rhsNode));
    const vars = [...getVars(diffNode)];

    if (vars.length === 0) {
      const lv = evalBigDec(lhsNode, {}, opts);
      const rv = evalBigDec(rhsNode, {}, opts);
      const diff = lv.sub(rv).abs();
      const equal = diff.isZero() || diff.mag() < -(BigDec.DEFAULT_PREC - 15);
      return {
        kind: 'boolean',
        exactText: equal ? '等式成立 (True)' : '等式不成立 (False)',
        exactHtml: equal ? '<span class="res-true">等式成立 (True)</span>' : '<span class="res-false">等式不成立 (False)</span>',
        decimalText: `左侧 = ${lv.format(dispDigits)}\n右侧 = ${rv.format(dispDigits)}`,
        steps: [`计算左侧得 ${lv.format(20)}，右侧得 ${rv.format(20)}`]
      };
    }

    if (vars.length > 1) {
      throw new Error(`单条方程包含多个未知数 (${vars.join(', ')})，请使用"换行"输入方程组`);
    }

    const v = vars[0];
    const poly = extractPoly(diffNode, v, opts);

    if (poly) {
      const deg = poly.length - 1;
      if (deg === 0) {
        const isZero = poly[0].isZero();
        return {
          kind: 'equation',
          exactText: isZero ? `${v} ∈ ℝ（恒成立，任意实数解）` : '方程无解',
          exactHtml: isZero ? `<i>${v}</i> ∈ ℝ（恒成立）` : '<span class="res-false">方程无解</span>',
          decimalText: isZero ? '任意实数均满足方程' : '无实数或复数解',
          roots: [],
          steps: [`移项化简得 ${poly[0].toString()} = 0`]
        };
      }
      if (deg === 1) {
        // c0 + c1 * v = 0 => v = -c0 / c1
        const root = poly[0].neg().div(poly[1]);
        const dec = root.toBigDec().format(dispDigits);
        return {
          kind: 'equation',
          exactText: `${v} = ${root.toString()}`,
          exactHtml: `<i>${v}</i> = ${root.toHtml()}`,
          decimalText: `${v} = ${dec}`,
          roots: [{ exact: root.toString(), decimal: dec, real: root.toBigDec() }],
          steps: [
            `移项整理：${polyToDisplay(poly, v).text} = 0`,
            `两边同除以系数 ${poly[1].toString()} 得 ${v} = ${root.toString()}`
          ]
        };
      }
      if (deg === 2) {
        return solveQuadraticExact(poly[2], poly[1], poly[0], v, dispDigits);
      }
      if (deg >= 3) {
        return solveHigherDegreePoly(poly, v, dispDigits, opts);
      }
    }

    // Higher-degree polynomial or transcendental equation -> high-precision numerical solver
    const roots = findNumericalRoots(diffNode, v, opts);
    if (roots.length === 0) {
      return {
        kind: 'equation',
        exactText: '在实数搜索区间内未找到实根',
        exactHtml: '<span class="res-false">未找到实数解</span>',
        decimalText: '方程可能无实根或根超出 [-1000, 1000]',
        roots: [],
        steps: ['构造 f(' + v + ') = 0 并进行高精度数值求根，未发现变号实根']
      };
    }

    const toSubscript = (num) => String(num).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
    const exactLines = roots.map((r, idx) =>
      roots.length === 1
        ? `${v} ≈ ${r.format(Math.min(dispDigits, 16))}`
        : `${v}${toSubscript(idx + 1)} ≈ ${r.format(Math.min(dispDigits, 16))}`
    );
    const htmlLines = roots.map((r, idx) =>
      roots.length === 1 ? `<i>${v}</i> ≈ ${r.format(Math.min(dispDigits, 16))}` : `<i>${v}</i><sub>${idx + 1}</sub> ≈ ${r.format(Math.min(dispDigits, 16))}`
    );
    const decLines = roots.map((r, idx) =>
      (roots.length === 1 ? `${v}` : `${v}${idx + 1}`) + ` = ${r.format(dispDigits)}`
    );

    return {
      kind: 'equation',
      exactText: exactLines.join(',  '),
      exactHtml: htmlLines.join(' , &nbsp; '),
      decimalText: decLines.join('\n'),
      roots: roots.map(r => ({ exact: r.format(16), decimal: r.format(dispDigits), real: r })),
      steps: [
        `令 f(${v}) = ${astToText(diffNode)} = 0`,
        `通过高精度数值逼近（内部 ${BigDec.DEFAULT_PREC} 位）找到 ${roots.length} 个实根`
      ]
    };
  }

  // =========================================================================
  // 7. SYSTEM OF EQUATIONS SOLVER (EXACT RATIONAL GAUSSIAN + NONLINEAR)
  // =========================================================================
  function solveLinearSystem(eqPairs, opts = {}) {
    const dispDigits = opts.displayDigits || 50;
    const varSet = new Set();
    const linForms = [];
    for (const [l, r] of eqPairs) {
      const diff = Bin('-', l, r);
      const lf = extractLinear(diff, opts);
      if (!lf) return null; // Not linear!
      for (const k of lf.m.keys()) varSet.add(k);
      linForms.push(lf);
    }

    const vars = [...varSet].sort();
    const m = linForms.length;
    const n = vars.length;
    if (n === 0) throw new Error('方程组中未检测到未知数');

    // Build augmented matrix [A | b] where A*x = b (b = -c)
    const mat = linForms.map(lf => {
      const row = vars.map(v => lf.m.get(v) || Rational.ZERO);
      row.push(lf.c.neg());
      return row;
    });

    const steps = [`识别为 ${m} 个方程、${n} 元线性方程组（未知数：${vars.join(', ')}）`];

    // Gauss-Jordan elimination over exact Rationals
    let pivotRow = 0;
    const pivotCols = [];
    for (let col = 0; col < n && pivotRow < m; col++) {
      let sel = -1;
      for (let r = pivotRow; r < m; r++) {
        if (!mat[r][col].isZero()) { sel = r; break; }
      }
      if (sel === -1) continue;
      if (sel !== pivotRow) {
        const tmp = mat[sel]; mat[sel] = mat[pivotRow]; mat[pivotRow] = tmp;
      }
      const pv = mat[pivotRow][col];
      for (let c = col; c <= n; c++) mat[pivotRow][c] = mat[pivotRow][c].div(pv);
      for (let r = 0; r < m; r++) {
        if (r !== pivotRow && !mat[r][col].isZero()) {
          const factor = mat[r][col];
          for (let c = col; c <= n; c++) {
            mat[r][c] = mat[r][c].sub(factor.mul(mat[pivotRow][c]));
          }
        }
      }
      pivotCols.push(col);
      pivotRow++;
    }

    // Check inconsistency: 0 = nonzero
    for (let r = pivotRow; r < m; r++) {
      if (!mat[r][n].isZero()) {
        steps.push('高斯消元出现矛盾方程 0 = 非零常数，方程组无解');
        return {
          kind: 'system',
          exactText: '方程组无解',
          exactHtml: '<span class="res-false">方程组无解</span>',
          decimalText: '线性方程组不相容，无解',
          steps
        };
      }
    }

    if (pivotCols.length < n) {
      steps.push(`系数矩阵秩为 ${pivotCols.length} < 未知数个数 ${n}，存在无穷多组解`);
      return {
        kind: 'system',
        exactText: '方程组有无穷多解',
        exactHtml: '<span class="res-info">方程组有无穷多解</span>',
        decimalText: `自由未知数个数：${n - pivotCols.length}`,
        steps
      };
    }

    steps.push('使用精确有理数高斯-约当消元法求得唯一精确解');
    const exactParts = [];
    const htmlParts = [];
    const decParts = [];
    for (let i = 0; i < n; i++) {
      const val = mat[i][n];
      exactParts.push(`${vars[i]} = ${val.toString()}`);
      htmlParts.push(`<i>${vars[i]}</i> = ${val.toHtml()}`);
      decParts.push(`${vars[i]} = ${val.toBigDec().format(dispDigits)}`);
    }

    return {
      kind: 'system',
      exactText: exactParts.join(',  '),
      exactHtml: htmlParts.join(' , &nbsp; '),
      decimalText: decParts.join('\n'),
      steps
    };
  }

  // =========================================================================
  // 8. INEQUALITY & SYSTEM OF INEQUALITIES SOLVER
  // =========================================================================
  // Collect denominator poles (strictly excluded) and domain boundaries (log/sqrt zeros)
  function collectDiscontinuities(node, v, opts = {}, out = []) {
    if (!node) return out;
    const addZeros = (exprNode, isPole) => {
      if (!getVars(exprNode).has(v)) return;
      try {
        const eq = solveSingleEquation(exprNode, N(0), opts);
        for (const r of (eq.roots || [])) {
          if (r.real) {
            out.push({
              dec: r.real,
              label: r.exact && !r.exact.includes('±') ? r.exact : r.decimal,
              isPole
            });
          }
        }
      } catch (_) {}
    };

    if (node.type === 'bin') {
      if (node.op === '/') addZeros(node.right, true);
      collectDiscontinuities(node.left, v, opts, out);
      collectDiscontinuities(node.right, v, opts, out);
    } else if (node.type === 'neg' || node.type === 'deg') {
      collectDiscontinuities(node.arg, v, opts, out);
    } else if (node.type === 'call') {
      if (node.name === 'ln' || node.name === 'lg' || node.name === 'log') {
        const arg = node.args[node.args.length - 1];
        addZeros(arg, true);
      } else if (node.name === 'sqrt') {
        addZeros(node.args[0], false);
      }
      for (const a of node.args) collectDiscontinuities(a, v, opts, out);
    }
    return out;
  }

  function solveSingleInequality(lhsNode, rel, rhsNode, opts = {}) {
    const dispDigits = opts.displayDigits || 50;
    const diffNode = simplifyAST(Bin('-', lhsNode, rhsNode));
    const vars = [...getVars(diffNode)];

    if (vars.length === 0) {
      const lv = evalBigDec(lhsNode, {}, opts);
      const rv = evalBigDec(rhsNode, {}, opts);
      const c = lv.cmp(rv);
      let ok = false;
      if (rel === '>') ok = c > 0;
      else if (rel === '<') ok = c < 0;
      else if (rel === '>=') ok = c >= 0;
      else if (rel === '<=') ok = c <= 0;
      const sym = rel.replace('>=', '≥').replace('<=', '≤');
      return {
        kind: 'boolean',
        ok,
        exactText: ok ? '不等式成立 (True)' : '不等式不成立 (False)',
        exactHtml: ok ? '<span class="res-true">不等式成立 (True)</span>' : '<span class="res-false">不等式不成立 (False)</span>',
        decimalText: `左侧 = ${lv.format(dispDigits)}\n右侧 = ${rv.format(dispDigits)}\n差值 = ${lv.sub(rv).format(dispDigits)}`,
        steps: [`比较两侧高精度值：${lv.format(16)} ${sym} ${rv.format(16)} → ${ok ? '成立' : '不成立'}`]
      };
    }

    if (vars.length > 1) throw new Error('不等式求解目前支持单变量不等式（或单变量不等式组）');

    const v = vars[0];
    const strict = rel === '>' || rel === '<';
    const wantPos = rel === '>' || rel === '>=';
    const eqRes = solveSingleEquation(lhsNode, rhsNode, opts);

    // Combine real roots with poles & domain boundaries
    const crits = (eqRes.roots || [])
      .filter(r => r.real)
      .map(r => ({ dec: r.real, label: r.exact && !r.exact.includes('±') ? r.exact : r.decimal, isPole: false }));
    const disconts = collectDiscontinuities(diffNode, v, opts);
    crits.push(...disconts);
    crits.sort((a, b) => a.dec.cmp(b.dec));

    // Deduplicate critical points (pole status takes priority over root)
    const uniqCrits = [];
    for (const c of crits) {
      const last = uniqCrits[uniqCrits.length - 1];
      if (!last || last.dec.sub(c.dec).abs().mag() > -10) {
        uniqCrits.push({ ...c });
      } else if (c.isPole) {
        last.isPole = true;
      }
    }

    const safeEval = (xDec) => {
      try {
        return evalBigDec(diffNode, { [v]: xDec }, opts);
      } catch (_) {
        return null;
      }
    };

    const pointSatisfies = (c) => {
      if (strict || c.isPole) return false;
      const val = safeEval(c.dec);
      if (val === null) return false;
      if (val.isZero() || val.abs().mag() < -18) return true;
      return wantPos ? val.isPos() : val.isNeg();
    };

    // Build candidate test points for each open interval (-inf, c0), (c0, c1), ..., (ck, +inf)
    const evalIntervalHolds = (idx) => {
      let candidates;
      if (uniqCrits.length === 0) {
        candidates = [BigDec.ONE, BigDec.NEG_ONE, BigDec.from(2), BigDec.ZERO];
      } else if (idx === 0) {
        const c0 = uniqCrits[0].dec;
        candidates = [c0.sub(BigDec.ONE), c0.sub(BigDec.HALF), c0.sub(BigDec.from(10))];
      } else if (idx === uniqCrits.length) {
        const cLast = uniqCrits[uniqCrits.length - 1].dec;
        candidates = [cLast.add(BigDec.ONE), cLast.add(BigDec.HALF), cLast.add(BigDec.from(10))];
      } else {
        const a = uniqCrits[idx - 1].dec;
        const b = uniqCrits[idx].dec;
        candidates = [a.add(b).mul(BigDec.HALF)];
      }
      for (const pt of candidates) {
        const val = safeEval(pt);
        if (val !== null) {
          return wantPos ? val.isPos() : val.isNeg();
        }
      }
      return false;
    };

    const intervals = []; // { lo: -Inf|Crit, hi: +Inf|Crit, loClosed, hiClosed }
    const numIntervals = uniqCrits.length + 1;
    for (let i = 0; i < numIntervals; i++) {
      if (evalIntervalHolds(i)) {
        const lo = i === 0 ? null : uniqCrits[i - 1];
        const hi = i === uniqCrits.length ? null : uniqCrits[i];
        intervals.push({
          lo,
          hi,
          loClosed: !!lo && pointSatisfies(lo),
          hiClosed: !!hi && pointSatisfies(hi)
        });
      }
    }

    // Merge touching intervals across a closed boundary point (never merge across poles!)
    if (intervals.length > 1) {
      for (let i = intervals.length - 1; i > 0; i--) {
        const prev = intervals[i - 1];
        const cur = intervals[i];
        if (prev.hi && cur.lo && prev.hi.dec.eq(cur.lo.dec) && prev.hiClosed && cur.loClosed) {
          prev.hi = cur.hi;
          prev.hiClosed = cur.hiClosed;
          intervals.splice(i, 1);
        }
      }
    }

    // Add isolated equality points for non-strict inequalities (e.g. x² <= 0 -> x = 0)
    if (!strict) {
      for (const c of uniqCrits) {
        if (!pointSatisfies(c)) continue;
        const alreadyCovered = intervals.some(iv => {
          const aboveLo = !iv.lo || (iv.loClosed ? c.dec.gte(iv.lo.dec) : c.dec.gt(iv.lo.dec));
          const belowHi = !iv.hi || (iv.hiClosed ? c.dec.lte(iv.hi.dec) : c.dec.lt(iv.hi.dec));
          return aboveLo && belowHi;
        });
        if (!alreadyCovered) {
          intervals.push({ lo: c, hi: c, loClosed: true, hiClosed: true });
        }
      }
      intervals.sort((a, b) => {
        if (!a.lo && !b.lo) return 0;
        if (!a.lo) return -1;
        if (!b.lo) return 1;
        return a.lo.dec.cmp(b.lo.dec);
      });
    }

    const extraSteps = disconts.some(d => d.isPole)
      ? [...eqRes.steps, `考虑分母/定义域限制，排除间断点：${disconts.filter(d => d.isPole).map(d => `${v} ≠ ${d.label}`).join(', ')}`]
      : eqRes.steps;

    return formatIntervalsResult(v, intervals, extraSteps);
  }

  function formatIntervalsResult(v, intervals, baseSteps = []) {
    if (intervals.length === 0) {
      return {
        kind: 'inequality',
        varName: v,
        intervals,
        exactText: '无解 (∅)',
        exactHtml: '<span class="res-false">无解 (∅)</span>',
        decimalText: '解集为空集 ∅',
        steps: [...baseSteps, '测试各区间符号，无满足条件的实数区间']
      };
    }
    if (intervals.length === 1 && !intervals[0].lo && !intervals[0].hi) {
      return {
        kind: 'inequality',
        varName: v,
        intervals,
        exactText: `${v} ∈ ℝ`,
        exactHtml: `<i>${v}</i> ∈ ℝ（全体实数）`,
        decimalText: '区间表示：(-∞, +∞)',
        steps: [...baseSteps, '不等式对全体实数恒成立']
      };
    }

    const ineqText = [];
    const ineqHtml = [];
    const intvText = [];
    for (const iv of intervals) {
      const loS = iv.lo ? iv.lo.label : '-∞';
      const hiS = iv.hi ? iv.hi.label : '+∞';

      if (iv.lo && iv.hi && iv.lo.dec.eq(iv.hi.dec) && iv.loClosed && iv.hiClosed) {
        intvText.push(`{${loS}}`);
        ineqText.push(`${v} = ${loS}`);
        ineqHtml.push(`<i>${v}</i> = ${loS}`);
        continue;
      }

      intvText.push(`${iv.loClosed ? '[' : '('}${loS}, ${hiS}${iv.hiClosed ? ']' : ')'}`);

      if (!iv.lo && iv.hi) {
        const op = iv.hiClosed ? '≤' : '<';
        ineqText.push(`${v} ${op} ${hiS}`);
        ineqHtml.push(`<i>${v}</i> ${op} ${hiS}`);
      } else if (iv.lo && !iv.hi) {
        const op = iv.loClosed ? '≥' : '>';
        ineqText.push(`${v} ${op} ${loS}`);
        ineqHtml.push(`<i>${v}</i> ${op} ${loS}`);
      } else {
        const op1 = iv.loClosed ? '≤' : '<';
        const op2 = iv.hiClosed ? '≤' : '<';
        ineqText.push(`${loS} ${op1} ${v} ${op2} ${hiS}`);
        ineqHtml.push(`${loS} ${op1} <i>${v}</i> ${op2} ${hiS}`);
      }
    }

    return {
      kind: 'inequality',
      varName: v,
      intervals,
      exactText: ineqText.join(' 或 '),
      exactHtml: ineqHtml.join(' &nbsp;或&nbsp; '),
      decimalText: `区间表示：${intvText.join(' ∪ ')}`,
      steps: [...baseSteps, `综合各区间符号得到解集：${intvText.join(' ∪ ')}`]
    };
  }

  function intersectIntervalLists(listA, listB) {
    const out = [];
    for (const a of listA) {
      for (const b of listB) {
        // max of lower bounds
        let lo, loClosed;
        if (!a.lo) { lo = b.lo; loClosed = b.loClosed; }
        else if (!b.lo) { lo = a.lo; loClosed = a.loClosed; }
        else {
          const c = a.lo.dec.cmp(b.lo.dec);
          if (c > 0) { lo = a.lo; loClosed = a.loClosed; }
          else if (c < 0) { lo = b.lo; loClosed = b.loClosed; }
          else { lo = a.lo; loClosed = a.loClosed && b.loClosed; }
        }
        // min of upper bounds
        let hi, hiClosed;
        if (!a.hi) { hi = b.hi; hiClosed = b.hiClosed; }
        else if (!b.hi) { hi = a.hi; hiClosed = a.hiClosed; }
        else {
          const c = a.hi.dec.cmp(b.hi.dec);
          if (c < 0) { hi = a.hi; hiClosed = a.hiClosed; }
          else if (c > 0) { hi = b.hi; hiClosed = b.hiClosed; }
          else { hi = a.hi; hiClosed = a.hiClosed && b.hiClosed; }
        }

        if (lo && hi) {
          const c = lo.dec.cmp(hi.dec);
          if (c > 0) continue;
          if (c === 0 && !(loClosed && hiClosed)) continue;
        }
        out.push({ lo, hi, loClosed, hiClosed });
      }
    }
    return out;
  }

  // =========================================================================
  // 9. TOP-LEVEL SOLVE / EVALUATE ENTRY POINT
  // =========================================================================
  // Find all top-level comparison operators (>=, <=, =, >, <) outside parentheses
  function splitAllRelations(line) {
    const s = normalizeInput(line);
    const ops = [];
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if ('([{'.includes(ch)) { depth++; continue; }
      if (')]}'.includes(ch)) { depth = Math.max(0, depth - 1); continue; }
      if (depth > 0) continue;
      if ((ch === '>' || ch === '<') && s[i + 1] === '=') {
        ops.push({ rel: ch + '=', start: i, end: i + 2 });
        i++;
      } else if (ch === '=' || ch === '>' || ch === '<') {
        ops.push({ rel: ch, start: i, end: i + 1 });
      }
    }
    if (ops.length === 0) return null;
    const parts = [];
    let prev = 0;
    for (const op of ops) {
      parts.push(s.slice(prev, op.start).trim());
      prev = op.end;
    }
    parts.push(s.slice(prev).trim());
    return { parts, rels: ops.map(o => o.rel) };
  }

  function splitRelation(line) {
    const all = splitAllRelations(line);
    if (!all || all.rels.length !== 1) return null;
    return { lhs: all.parts[0], rel: all.rels[0], rhs: all.parts[1] };
  }

  function calculate(rawInput, opts = {}) {
    const displayDigits = opts.displayDigits || 50;
    const angleMode = opts.angleMode || 'DEG';
    const evalOpts = { prec: Math.max(BigDec.DEFAULT_PREC, displayDigits + 18), displayDigits, angleMode };

    const lines = String(rawInput)
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);

    if (lines.length === 0) throw new Error('请输入数学公式');

    // Case A: Multi-line input (System of equations or system of inequalities)
    if (lines.length > 1) {
      const parsed = lines.map(splitRelation);
      if (parsed.every(p => p && p.rel === '=')) {
        const eqPairs = parsed.map(p => [parseExpression(p.lhs), parseExpression(p.rhs)]);
        const linSol = solveLinearSystem(eqPairs, evalOpts);
        if (linSol) return linSol;
        throw new Error('暂仅支持线性方程组精确求解（例如 2x+y=5 与 x-y=1）');
      }
      if (parsed.every(p => p && ['>', '<', '>=', '<='].includes(p.rel))) {
        const indiv = parsed.map(p => solveSingleInequality(parseExpression(p.lhs), p.rel, parseExpression(p.rhs), evalOpts));
        const varNames = new Set(indiv.map(r => r.varName).filter(Boolean));
        if (varNames.size !== 1) throw new Error('不等式组目前支持同一未知数的多个不等式');
        const v = [...varNames][0];
        let acc = indiv[0].intervals;
        const steps = indiv.map((r, i) => `不等式 ${i + 1}：${r.exactText}`);
        for (let i = 1; i < indiv.length; i++) acc = intersectIntervalLists(acc, indiv[i].intervals);
        return formatIntervalsResult(v, acc, steps);
      }
      // Multiple independent expressions: evaluate each line
      const results = lines.map(l => calculate(l, opts));
      return {
        kind: 'multi',
        exactText: results.map((r, i) => `(${i + 1}) ${r.exactText}`).join('\n'),
        exactHtml: results.map((r, i) => `<div><span class="m-idx">(${i + 1})</span> ${r.exactHtml}</div>`).join(''),
        decimalText: results.map((r, i) => `(${i + 1}) ${r.decimalText}`).join('\n'),
        steps: results.flatMap((r, i) => [`第 ${i + 1} 行：${r.exactText}`])
      };
    }

    // Case B: Single line with relation(s) (=, >, <, >=, <=, or chained inequality like 1 < x ≤ 5)
    const allRels = splitAllRelations(lines[0]);
    if (allRels) {
      if (allRels.rels.length === 1) {
        const lhsNode = expandDerivs(parseExpression(allRels.parts[0]));
        const rhsNode = expandDerivs(parseExpression(allRels.parts[1]));
        if (allRels.rels[0] === '=') {
          return solveSingleEquation(lhsNode, rhsNode, evalOpts);
        }
        return solveSingleInequality(lhsNode, allRels.rels[0], rhsNode, evalOpts);
      }
      if (allRels.rels.length === 2 && allRels.rels.every(r => ['>', '<', '>=', '<='].includes(r))) {
        const p0 = expandDerivs(parseExpression(allRels.parts[0]));
        const p1 = expandDerivs(parseExpression(allRels.parts[1]));
        const p2 = expandDerivs(parseExpression(allRels.parts[2]));
        const r1 = solveSingleInequality(p0, allRels.rels[0], p1, evalOpts);
        const r2 = solveSingleInequality(p1, allRels.rels[1], p2, evalOpts);
        const steps = [`拆分连不等式 (1)：${r1.exactText}`, `拆分连不等式 (2)：${r2.exactText}`];
        if (r1.kind === 'boolean' && r2.kind === 'boolean') {
          const ok = r1.ok && r2.ok;
          return {
            kind: 'boolean',
            exactText: ok ? '连不等式成立 (True)' : '连不等式不成立 (False)',
            exactHtml: ok ? '<span class="res-true">连不等式成立 (True)</span>' : '<span class="res-false">连不等式不成立 (False)</span>',
            decimalText: `${r1.exactText}\n${r2.exactText}`,
            steps
          };
        }
        const varNames = new Set([r1.varName, r2.varName].filter(Boolean));
        if (varNames.size !== 1) throw new Error('连不等式目前支持单变量表达式');
        const v = [...varNames][0];
        if ((r1.kind === 'boolean' && !r1.ok) || (r2.kind === 'boolean' && !r2.ok)) {
          return formatIntervalsResult(v, [], steps);
        }
        const iv1 = r1.kind === 'boolean' ? [{ lo: null, hi: null, loClosed: false, hiClosed: false }] : r1.intervals;
        const iv2 = r2.kind === 'boolean' ? [{ lo: null, hi: null, loClosed: false, hiClosed: false }] : r2.intervals;
        return formatIntervalsResult(v, intersectIntervalLists(iv1, iv2), steps);
      }
      throw new Error('暂不支持包含多个等号或超过两个比较符的表达式');
    }

    // Case C: Single expression (symbolic derivative, polynomial simplification, or high-precision numeric evaluation)
    const ast = parseExpression(lines[0]);
    const isDerivative = hasDeriv(ast);
    const expanded = isDerivative ? simplifyAST(expandDerivs(ast)) : ast;
    const vars = [...getVars(expanded)];

    if (vars.length > 0) {
      // Try exact polynomial expansion for clean presentation if 1 variable
      if (vars.length === 1) {
        const poly = extractPoly(expanded, vars[0], evalOpts);
        if (poly) {
          const disp = polyToDisplay(poly, vars[0]);
          return {
            kind: isDerivative ? 'derivative' : 'symbolic',
            exactText: disp.text,
            exactHtml: disp.html,
            decimalText: isDerivative ? `关于 ${vars[0]} 的导函数` : '多项式展开与化简结果',
            steps: [isDerivative ? `对变量 ${vars[0]} 求导并化简` : `对多项式按 ${vars[0]} 降幂合并同类项`]
          };
        }
      }
      const simp = simplifyAST(expanded);
      return {
        kind: isDerivative ? 'derivative' : 'symbolic',
        exactText: astToText(simp),
        exactHtml: astToHtml(simp),
        decimalText: isDerivative ? `符号导数结果（变量：${vars.join(', ')}）` : '符号化简结果',
        steps: [isDerivative ? '应用链式法则与基本初等函数求导公式' : '表达式已化简']
      };
    }

    // Pure numeric expression -> High-Precision BigDec + Exact Rational/Radical form
    const val = evalBigDec(expanded, {}, evalOpts);
    const decStr = val.format(displayDigits);
    const exactForm = tryExactSymbolicForm(expanded, evalOpts);

    if (exactForm && exactForm.text !== decStr) {
      return {
        kind: 'numeric',
        exactText: exactForm.text,
        exactHtml: exactForm.html,
        decimalText: decStr,
        value: val,
        steps: [`精确值：${exactForm.text}`, `高精度十进制（${displayDigits} 位有效数字）：${decStr}`]
      };
    }

    return {
      kind: 'numeric',
      exactText: decStr,
      exactHtml: decStr.replace(/-/g, '−').replace(/× 10\^(-?\d+)/g, '× 10<sup class="m-sup">$1</sup>'),
      decimalText: decStr,
      value: val,
      steps: []
    };
  }

  const CAS = {
    tokenize,
    parseExpression,
    evalBigDec,
    evalExactRational,
    differentiate,
    simplifyAST,
    astToText,
    astToHtml,
    calculate
  };

  root.CAS = CAS;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CAS;
  }
})(typeof window !== 'undefined' ? window : globalThis);

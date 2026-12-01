/**
 * ModuleRegistry - Modular Keypad Button Catalog, Presets, Custom Macros & Layout Persistence
 * The 12-key Numeric Core on Page 1 (7,8,9 / 4,5,6 / 1,2,3 / 0,.,=) is the fixed anchor;
 * EVERY button outside the numeric core (top row, left scientific columns, operator column,
 * entire "更多" page, and user-created custom pages) is 100% modular and freely adjustable!
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'adv_calc_modular_layout_v1';

  // Crisp inline SVG / HTML glyphs matching the dashed-box icons in the reference screenshots
  const ICONS = {
    pow2: `<span class="k-glyph k-pow2"><span class="k-dash-box"></span><sup>2</sup></span>`,
    pow3: `<span class="k-glyph k-pow2"><span class="k-dash-box"></span><sup>3</sup></span>`,
    powN: `<span class="k-glyph k-pow2"><span class="k-dash-box"></span><sup><span class="k-dash-box sm"></span></sup></span>`,
    powNeg1: `<span class="k-glyph k-pow2"><span class="k-dash-box"></span><sup>-1</sup></span>`,
    expE: `<span class="k-glyph"><i>e</i><sup><span class="k-dash-box sm"></span></sup></span>`,
    exp10: `<span class="k-glyph">10<sup><span class="k-dash-box sm"></span></sup></span>`,
    sqrt: `<span class="k-glyph k-sqrt"><svg viewBox="0 0 36 26" width="28" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15 L7 15 L11 22 L17 5 L33 5"/><rect x="19" y="9" width="11" height="11" rx="2" stroke-dasharray="2.5 2"/></svg></span>`,
    cbrt: `<span class="k-glyph k-sqrt"><svg viewBox="0 0 38 26" width="30" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><text x="2" y="11" font-size="9" fill="currentColor" stroke="none" font-weight="600">3</text><path d="M5 15 L9 15 L13 22 L19 5 L35 5"/><rect x="21" y="9" width="11" height="11" rx="2" stroke-dasharray="2.5 2"/></svg></span>`,
    nthroot: `<span class="k-glyph k-sqrt"><svg viewBox="0 0 38 26" width="30" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="7" height="7" rx="1.5" stroke-width="1.3" stroke-dasharray="2 1.5"/><path d="M6 15 L10 15 L14 22 L19 5 L35 5"/><rect x="21" y="9" width="11" height="11" rx="2" stroke-dasharray="2.5 2"/></svg></span>`,
    abs: `<span class="k-glyph k-abs"><span class="k-bar-l"></span><span class="k-dash-box"></span><span class="k-bar-r"></span></span>`,
    frac: `<span class="k-glyph k-frac-icon"><span class="k-dash-box sm"></span><span class="k-frac-line"></span><span class="k-dash-box sm"></span></span>`,
    mixedfrac: `<span class="k-glyph k-mfrac-icon"><span class="k-dash-box sm"></span><span class="k-frac-icon"><span class="k-dash-box xs"></span><span class="k-frac-line"></span><span class="k-dash-box xs"></span></span></span>`,
    invFrac: `<span class="k-glyph k-frac-icon"><span class="k-tiny-num">1</span><span class="k-frac-line"></span><span class="k-dash-box sm"></span></span>`,
    backspace: `<svg viewBox="0 0 28 20" width="24" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 3.5 H23 a2 2 0 0 1 2 2 v9 a2 2 0 0 1 -2 2 H9.5 L3.5 10 Z"/><path d="M14.5 7.5 L19.5 12.5 M19.5 7.5 L14.5 12.5"/></svg>`,
    deriv: `<span class="k-glyph">(&nbsp;)′</span>`,
    logBase: `<span class="k-glyph">log<sub class="k-sub-box"></sub></span>`,
    arcsin: `<span class="k-two-line"><span>arc</span><span>sin</span></span>`,
    arccos: `<span class="k-two-line"><span>arc</span><span>cos</span></span>`,
    arctan: `<span class="k-two-line"><span>arc</span><span>tan</span></span>`,
    arccot: `<span class="k-two-line"><span>arc</span><span>cot</span></span>`
  };

  // Locked numeric slots on Page 1 (indices in 30-cell 5x6 grid):
  // Row 1: 8,9,10 (7,8,9); Row 2: 14,15,16 (4,5,6); Row 3: 20,21,22 (1,2,3); Row 4: 26,27,28 (0,.,=)
  const LOCKED_NUMERIC_INDICES = new Set([8, 9, 10, 14, 15, 16, 20, 21, 22, 26, 27, 28]);

  const CATEGORIES = [
    { id: 'power_root', name: '幂与根式' },
    { id: 'trig', name: '三角与角度' },
    { id: 'inv_trig', name: '反三角/双曲' },
    { id: 'log_exp', name: '对数与指数' },
    { id: 'calculus', name: '微积分与分式' },
    { id: 'algebra', name: '字母与常数' },
    { id: 'relation', name: '括号与关系' },
    { id: 'discrete', name: '组合与数论' },
    { id: 'operator', name: '运算与快捷' },
    { id: 'custom', name: '自定义宏' }
  ];

  // Built-in catalog of all modular buttons
  const CATALOG = {
    // Locked Numeric Core (not shown in picker)
    num_7: { id: 'num_7', name: '7', html: '7', style: 'num', locked: true, action: { type: 'char', value: '7' } },
    num_8: { id: 'num_8', name: '8', html: '8', style: 'num', locked: true, action: { type: 'char', value: '8' } },
    num_9: { id: 'num_9', name: '9', html: '9', style: 'num', locked: true, action: { type: 'char', value: '9' } },
    num_4: { id: 'num_4', name: '4', html: '4', style: 'num', locked: true, action: { type: 'char', value: '4' } },
    num_5: { id: 'num_5', name: '5', html: '5', style: 'num', locked: true, action: { type: 'char', value: '5' } },
    num_6: { id: 'num_6', name: '6', html: '6', style: 'num', locked: true, action: { type: 'char', value: '6' } },
    num_1: { id: 'num_1', name: '1', html: '1', style: 'num', locked: true, action: { type: 'char', value: '1' } },
    num_2: { id: 'num_2', name: '2', html: '2', style: 'num', locked: true, action: { type: 'char', value: '2' } },
    num_3: { id: 'num_3', name: '3', html: '3', style: 'num', locked: true, action: { type: 'char', value: '3' } },
    num_0: { id: 'num_0', name: '0', html: '0', style: 'num', locked: true, action: { type: 'char', value: '0' } },
    num_dot: { id: 'num_dot', name: '.', html: '.', style: 'num', locked: true, action: { type: 'char', value: '.' } },
    num_eq: { id: 'num_eq', name: '=', html: '=', style: 'num-op', locked: true, action: { type: 'char', value: '=' } },

    // Power & Roots
    pow2: {
      id: 'pow2', name: '平方 x²', category: 'power_root', html: ICONS.pow2, style: 'white',
      action: { type: 'template', value: 'pow2' },
      variants: [
        { name: '平方', html: ICONS.pow2, action: { type: 'template', value: 'pow2' } },
        { name: '立方', html: ICONS.pow3, action: { type: 'template', value: 'pow3' } },
        { name: '任意次幂', html: ICONS.powN, action: { type: 'template', value: 'powN' } },
        { name: 'e的幂', html: ICONS.expE, action: { type: 'template', value: 'expBase', preset: { base: 'e' } } },
        { name: '10的幂', html: ICONS.exp10, action: { type: 'template', value: 'expBase', preset: { base: '10' } } },
        { name: '倒数幂', html: ICONS.powNeg1, action: { type: 'template', value: 'powNeg1' } }
      ]
    },
    powN: { id: 'powN', name: '任意次幂 xⁿ', category: 'power_root', html: ICONS.powN, style: 'white', action: { type: 'template', value: 'powN' } },
    pow3: { id: 'pow3', name: '立方 x³', category: 'power_root', html: ICONS.pow3, style: 'white', action: { type: 'template', value: 'pow3' } },
    sqrt: {
      id: 'sqrt', name: '平方根 √□', category: 'power_root', html: ICONS.sqrt, style: 'white',
      action: { type: 'template', value: 'sqrt' },
      variants: [
        { name: '平方根', html: ICONS.sqrt, action: { type: 'template', value: 'sqrt' } },
        { name: '立方根', html: ICONS.cbrt, action: { type: 'template', value: 'cbrt' } },
        { name: 'n次根', html: ICONS.nthroot, action: { type: 'template', value: 'nthroot' } }
      ]
    },
    cbrt: { id: 'cbrt', name: '立方根 ³√□', category: 'power_root', html: ICONS.cbrt, style: 'white', action: { type: 'template', value: 'cbrt' } },
    nthroot: { id: 'nthroot', name: 'n次方根 ⁿ√□', category: 'power_root', html: ICONS.nthroot, style: 'white', action: { type: 'template', value: 'nthroot' } },
    abs: { id: 'abs', name: '绝对值 |□|', category: 'power_root', html: ICONS.abs, style: 'white', action: { type: 'template', value: 'abs' } },

    // Trig & Angles
    sin: { id: 'sin', name: '正弦 sin', category: 'trig', html: 'sin', style: 'white', action: { type: 'fn', value: 'sin' } },
    cos: { id: 'cos', name: '余弦 cos', category: 'trig', html: 'cos', style: 'white', action: { type: 'fn', value: 'cos' } },
    tan: { id: 'tan', name: '正切 tan', category: 'trig', html: 'tan', style: 'white', action: { type: 'fn', value: 'tan' } },
    cot: { id: 'cot', name: '余切 cot', category: 'trig', html: 'cot', style: 'white', action: { type: 'fn', value: 'cot' } },
    deg_x: {
      id: 'deg_x', name: '角度符号 °', category: 'trig', html: 'x°', style: 'white',
      action: { type: 'char', value: '°' },
      variants: [
        { name: '°', html: '°', action: { type: 'char', value: '°' } },
        { name: '90°', html: '90°', action: { type: 'text', value: '90°' } },
        { name: '120°', html: '120°', action: { type: 'text', value: '120°' } },
        { name: '180°', html: '180°', action: { type: 'text', value: '180°' } }
      ]
    },
    deg_30: { id: 'deg_30', name: '30°', category: 'trig', html: '30°', style: 'white', action: { type: 'text', value: '30°' } },
    deg_45: { id: 'deg_45', name: '45°', category: 'trig', html: '45°', style: 'white', action: { type: 'text', value: '45°' } },
    deg_60: { id: 'deg_60', name: '60°', category: 'trig', html: '60°', style: 'white', action: { type: 'text', value: '60°' } },
    deg_90: { id: 'deg_90', name: '90°', category: 'trig', html: '90°', style: 'white', action: { type: 'text', value: '90°' } },

    // Inverse Trig & Hyperbolic
    arcsin: { id: 'arcsin', name: '反正弦 arcsin', category: 'inv_trig', html: ICONS.arcsin, style: 'white', action: { type: 'fn', value: 'arcsin' } },
    arccos: { id: 'arccos', name: '反余弦 arccos', category: 'inv_trig', html: ICONS.arccos, style: 'white', action: { type: 'fn', value: 'arccos' } },
    arctan: { id: 'arctan', name: '反正切 arctan', category: 'inv_trig', html: ICONS.arctan, style: 'white', action: { type: 'fn', value: 'arctan' } },
    arccot: { id: 'arccot', name: '反余切 arccot', category: 'inv_trig', html: ICONS.arccot, style: 'white', action: { type: 'fn', value: 'arccot' } },
    sinh: { id: 'sinh', name: '双曲正弦 sinh', category: 'inv_trig', html: 'sinh', style: 'white', action: { type: 'fn', value: 'sinh' } },
    cosh: { id: 'cosh', name: '双曲余弦 cosh', category: 'inv_trig', html: 'cosh', style: 'white', action: { type: 'fn', value: 'cosh' } },
    tanh: { id: 'tanh', name: '双曲正切 tanh', category: 'inv_trig', html: 'tanh', style: 'white', action: { type: 'fn', value: 'tanh' } },

    // Log & Exp
    log_base: { id: 'log_base', name: '任意底对数 log', category: 'log_exp', html: 'log', style: 'white', action: { type: 'template', value: 'logbase' } },
    lg: { id: 'lg', name: '常用对数 lg', category: 'log_exp', html: 'lg', style: 'white', action: { type: 'fn', value: 'lg' } },
    ln: { id: 'ln', name: '自然对数 ln', category: 'log_exp', html: 'ln', style: 'white', action: { type: 'fn', value: 'ln' } },
    exp_e: { id: 'exp_e', name: '指数 eⁿ', category: 'log_exp', html: ICONS.expE, style: 'white', action: { type: 'template', value: 'expBase', preset: { base: 'e' } } },
    exp_10: { id: 'exp_10', name: '科学计数 10ⁿ', category: 'log_exp', html: ICONS.exp10, style: 'white', action: { type: 'template', value: 'expBase', preset: { base: '10' } } },

    // Calculus, Fractions, Laplace & ODE
    deriv: { id: 'deriv', name: "求导 ()'", category: 'calculus', html: ICONS.deriv, style: 'blue-tint', action: { type: 'template', value: 'deriv' } },
    laplace: {
      id: 'laplace', name: '拉普拉斯变换 ℒ', category: 'calculus',
      html: '<span class="k-glyph" style="font-size:17px;font-weight:600">ℒ</span>', style: 'blue-tint',
      action: { type: 'fn', value: 'ℒ' }
    },
    ilaplace: {
      id: 'ilaplace', name: '拉普拉斯逆变换 ℒ⁻¹', category: 'calculus',
      html: '<span class="k-glyph" style="font-size:15px;font-weight:600">ℒ<sup>-1</sup></span>', style: 'blue-tint',
      action: { type: 'fn', value: 'ℒ⁻¹' }
    },
    ode_y1: { id: 'ode_y1', name: "一阶导 y'", category: 'calculus', html: '<span class="k-glyph"><i>y</i>′</span>', style: 'white', action: { type: 'text', value: "y'" } },
    ode_y2: { id: 'ode_y2', name: "二阶导 y''", category: 'calculus', html: '<span class="k-glyph"><i>y</i>″</span>', style: 'white', action: { type: 'text', value: "y''" } },
    frac: {
      id: 'frac', name: '分数 □/□', category: 'calculus', html: ICONS.frac, style: 'blue-tint',
      action: { type: 'template', value: 'frac' },
      variants: [
        { name: '分数', html: ICONS.frac, action: { type: 'template', value: 'frac' } },
        { name: '带分数', html: ICONS.mixedfrac, action: { type: 'template', value: 'mixedfrac' } },
        { name: '倒数 1/□', html: ICONS.invFrac, action: { type: 'template', value: 'invFrac' } }
      ]
    },
    mixedfrac: { id: 'mixedfrac', name: '带分数', category: 'calculus', html: ICONS.mixedfrac, style: 'blue-tint', action: { type: 'template', value: 'mixedfrac' } },
    inv_frac: { id: 'inv_frac', name: '倒数 1/□', category: 'calculus', html: ICONS.invFrac, style: 'white', action: { type: 'template', value: 'invFrac' } },

    // Algebra Variables & Constants
    var_a: { id: 'var_a', name: '变量 a', category: 'algebra', html: 'a', style: 'white', action: { type: 'char', value: 'a' } },
    var_b: { id: 'var_b', name: '变量 b', category: 'algebra', html: 'b', style: 'white', action: { type: 'char', value: 'b' } },
    var_c: { id: 'var_c', name: '变量 c', category: 'algebra', html: 'c', style: 'white', action: { type: 'char', value: 'c' } },
    var_x: { id: 'var_x', name: '变量 x', category: 'algebra', html: 'x', style: 'white', action: { type: 'char', value: 'x' } },
    var_y: { id: 'var_y', name: '变量 y', category: 'algebra', html: 'y', style: 'white', action: { type: 'char', value: 'y' } },
    var_z: { id: 'var_z', name: '变量 z', category: 'algebra', html: 'z', style: 'white', action: { type: 'char', value: 'z' } },
    var_m: { id: 'var_m', name: '变量 m', category: 'algebra', html: 'm', style: 'white', action: { type: 'char', value: 'm' } },
    var_n: { id: 'var_n', name: '变量 n', category: 'algebra', html: 'n', style: 'white', action: { type: 'char', value: 'n' } },
    var_t: { id: 'var_t', name: '时域变量 t', category: 'algebra', html: 't', style: 'white', action: { type: 'char', value: 't' } },
    var_s: { id: 'var_s', name: '复频域变量 s', category: 'algebra', html: 's', style: 'white', action: { type: 'char', value: 's' } },
    const_pi: { id: 'const_pi', name: '圆周率 π', category: 'algebra', html: 'π', style: 'white', action: { type: 'char', value: 'π' } },
    const_e: { id: 'const_e', name: '自然常数 e', category: 'algebra', html: 'e', style: 'white', action: { type: 'char', value: 'e' } },
    const_phi: { id: 'const_phi', name: '黄金比例 φ', category: 'algebra', html: 'φ', style: 'white', action: { type: 'char', value: 'φ' } },

    // Brackets & Relations
    lparen: { id: 'lparen', name: '左小括号 (', category: 'relation', html: '(', style: 'white', action: { type: 'char', value: '(' } },
    rparen: { id: 'rparen', name: '右小括号 )', category: 'relation', html: ')', style: 'white', action: { type: 'char', value: ')' } },
    lbrack: { id: 'lbrack', name: '左中括号 [', category: 'relation', html: '[', style: 'blue-tint', action: { type: 'char', value: '[' } },
    rbrack: { id: 'rbrack', name: '右中括号 ]', category: 'relation', html: ']', style: 'blue-tint', action: { type: 'char', value: ']' } },
    lbrace: { id: 'lbrace', name: '左大括号 {', category: 'relation', html: '{', style: 'blue-tint', action: { type: 'char', value: '{' } },
    rbrace: { id: 'rbrace', name: '右大括号 }', category: 'relation', html: '}', style: 'blue-tint', action: { type: 'char', value: '}' } },
    eq_sym: { id: 'eq_sym', name: '等号 =', category: 'relation', html: '=', style: 'blue-tint', action: { type: 'char', value: '=' } },
    gt: { id: 'gt', name: '大于 >', category: 'relation', html: '&gt;', style: 'blue-tint', action: { type: 'char', value: '>' } },
    lt: { id: 'lt', name: '小于 <', category: 'relation', html: '&lt;', style: 'blue-tint', action: { type: 'char', value: '<' } },
    gte: { id: 'gte', name: '大于等于 ≥', category: 'relation', html: '≥', style: 'blue-tint', action: { type: 'char', value: '≥' } },
    lte: { id: 'lte', name: '小于等于 ≤', category: 'relation', html: '≤', style: 'blue-tint', action: { type: 'char', value: '≤' } },
    comma: { id: 'comma', name: '参数逗号 ,', category: 'relation', html: ',', style: 'white', action: { type: 'char', value: ',' } },

    // Discrete & Number Theory
    percent: { id: 'percent', name: '百分号 %', category: 'discrete', html: '%', style: 'white', action: { type: 'char', value: '%' } },
    fact: { id: 'fact', name: '阶乘 n!', category: 'discrete', html: 'n!', style: 'white', action: { type: 'char', value: '!' } },
    ncr: { id: 'ncr', name: '组合数 nCr', category: 'discrete', html: 'nCr', style: 'white', action: { type: 'fn', value: 'nCr' } },
    npr: { id: 'npr', name: '排列数 nPr', category: 'discrete', html: 'nPr', style: 'white', action: { type: 'fn', value: 'nPr' } },
    mod: { id: 'mod', name: '取模 mod', category: 'discrete', html: 'mod', style: 'white', action: { type: 'fn', value: 'mod' } },
    gcd: { id: 'gcd', name: '最大公约 gcd', category: 'discrete', html: 'gcd', style: 'white', action: { type: 'fn', value: 'gcd' } },
    lcm: { id: 'lcm', name: '最小公倍 lcm', category: 'discrete', html: 'lcm', style: 'white', action: { type: 'fn', value: 'lcm' } },
    floor: { id: 'floor', name: '向下取整 ⌊x⌋', category: 'discrete', html: '⌊x⌋', style: 'white', action: { type: 'fn', value: 'floor' } },
    ceil: { id: 'ceil', name: '向上取整 ⌈x⌉', category: 'discrete', html: '⌈x⌉', style: 'white', action: { type: 'fn', value: 'ceil' } },

    // Operators & Actions
    div: { id: 'div', name: '除号 ÷', category: 'operator', html: '÷', style: 'op-blue', action: { type: 'char', value: '÷' } },
    mul: { id: 'mul', name: '乘号 ×', category: 'operator', html: '×', style: 'op-blue', action: { type: 'char', value: '×' } },
    sub: { id: 'sub', name: '减号 −', category: 'operator', html: '−', style: 'op-blue', action: { type: 'char', value: '-' } },
    add: { id: 'add', name: '加号 +', category: 'operator', html: '+', style: 'op-blue', action: { type: 'char', value: '+' } },
    backspace: {
      id: 'backspace', name: '退格 ⌫', category: 'operator', html: ICONS.backspace, style: 'white',
      action: { type: 'backspace' }
    },
    clear_ac: { id: 'clear_ac', name: '全部清空 AC', category: 'operator', html: '<span style="color:#ef4444;font-weight:600">AC</span>', style: 'white', action: { type: 'clear' } },
    ans: { id: 'ans', name: '上次结果 Ans', category: 'operator', html: 'Ans', style: 'blue-tint', action: { type: 'ans' } },
    empty: { id: 'empty', name: '空槽位', category: 'operator', html: '', style: 'empty', action: { type: 'noop' } }
  };

  // Exact default 2-page layout matching the 2 reference screenshots!
  function createDefaultLayout() {
    return {
      version: 1,
      activePreset: 'classic',
      customModules: {},
      pages: [
        {
          id: 'numeric',
          name: '数字',
          switchLabel: '更多',
          hasNumericCore: true,
          slots: [
            // Row 0
            'pow2', 'sqrt', 'abs', 'lparen', 'rparen', 'backspace',
            // Row 1
            'sin', 'deg_x', 'num_7', 'num_8', 'num_9', 'div',
            // Row 2
            'cos', 'deg_30', 'num_4', 'num_5', 'num_6', 'mul',
            // Row 3
            'tan', 'deg_45', 'num_1', 'num_2', 'num_3', 'sub',
            // Row 4
            'cot', 'deg_60', 'num_0', 'num_dot', 'num_eq', 'add'
          ]
        },
        {
          id: 'more',
          name: '更多',
          switchLabel: '数字',
          hasNumericCore: false,
          slots: [
            // Row 0
            'lbrack', 'rbrack', 'var_a', 'var_b', 'var_c', 'backspace',
            // Row 1
            'lbrace', 'rbrace', 'var_x', 'var_y', 'var_m', 'var_n',
            // Row 2
            'gt', 'lt', 'log_base', 'lg', 'ln', 'const_e',
            // Row 3
            'gte', 'lte', 'arcsin', 'arccos', 'arctan', 'arccot',
            // Row 4
            'deriv', 'frac', 'const_pi', 'percent', 'laplace', 'ilaplace'
          ]
        }
      ]
    };
  }

  // Preset slot templates:
  // - `classic` restores Page 0 / Page 1 to original classic layout
  // - All 5 domain presets are 30-slot PURE SYMBOL extension pages (no numeric pad; user can append after 数字/更多, or click "⊞ 填数字键盘" anytime to mix in a numpad!)
  const PRESETS = {
    classic: {
      name: '原版经典',
      isSymbolPack: false,
      preview: '恢复标准数字页 / 更多页',
      desc: '当前页恢复为标准经典布局（不删除其他页面）',
      getSlots(pageIdx) {
        const def = createDefaultLayout();
        return pageIdx === 1
          ? { slots: def.pages[1].slots, hasNumericCore: false }
          : { slots: def.pages[0].slots, hasNumericCore: true };
      }
    },
    signals: {
      name: '信号与微分',
      isSymbolPack: true,
      preview: "ℒ · ℒ⁻¹ · y'' · y' · s · t · eⁿ · sinh",
      desc: '30格纯符号专页：拉普拉斯正逆变换、一/二阶微分算子与常用信号函数',
      getSlots() {
        return {
          hasNumericCore: false,
          slots: [
            'laplace', 'ilaplace', 'ode_y2', 'ode_y1', 'deriv', 'backspace',
            'var_s', 'var_t', 'var_y', 'var_x', 'const_e', 'const_pi',
            'frac', 'pow2', 'powN', 'sqrt', 'exp_e', 'ln',
            'sin', 'cos', 'tan', 'sinh', 'cosh', 'eq_sym',
            'lparen', 'rparen', 'add', 'sub', 'mul', 'div'
          ]
        };
      }
    },
    calculus: {
      name: '高数微积分',
      isSymbolPack: true,
      preview: "()' · □/□ · ⁿ√ · ln · eⁿ · 反三角",
      desc: '30格纯符号专页：求导、幂根、对数指数、三角/反三角与双曲函数',
      getSlots() {
        return {
          hasNumericCore: false,
          slots: [
            'deriv', 'frac', 'pow2', 'pow3', 'powN', 'backspace',
            'var_x', 'var_y', 'var_t', 'var_n', 'const_e', 'const_pi',
            'sqrt', 'cbrt', 'nthroot', 'abs', 'exp_e', 'inv_frac',
            'ln', 'lg', 'log_base', 'sin', 'cos', 'tan',
            'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'eq_sym'
          ]
        };
      }
    },
    algebra: {
      name: '方程与不等式',
      isSymbolPack: true,
      preview: 'x · y · z · a · b · > · < · ≥ · ≤ · |x|',
      desc: '30格纯符号专页：多元未知数、不等号、分式、根式与多级括号',
      getSlots() {
        return {
          hasNumericCore: false,
          slots: [
            'var_x', 'var_y', 'var_z', 'var_a', 'var_b', 'backspace',
            'var_c', 'var_m', 'var_n', 'frac', 'mixedfrac', 'abs',
            'pow2', 'pow3', 'powN', 'sqrt', 'cbrt', 'nthroot',
            'eq_sym', 'gt', 'lt', 'gte', 'lte', 'percent',
            'lparen', 'rparen', 'lbrack', 'rbrack', 'add', 'sub'
          ]
        };
      }
    },
    discrete: {
      name: '概率与数论',
      isSymbolPack: true,
      preview: 'n! · nCr · nPr · mod · gcd · lcm · ⌊x⌋',
      desc: '30格纯符号专页：阶乘、排列组合、取模、公约公倍与取整函数',
      getSlots() {
        return {
          hasNumericCore: false,
          slots: [
            'fact', 'ncr', 'npr', 'mod', 'comma', 'backspace',
            'gcd', 'lcm', 'floor', 'ceil', 'abs', 'percent',
            'var_n', 'var_m', 'var_x', 'var_a', 'var_b', 'var_c',
            'pow2', 'powN', 'sqrt', 'frac', 'lg', 'ln',
            'lparen', 'rparen', 'eq_sym', 'gt', 'lt', 'ans'
          ]
        };
      }
    },
    engineering: {
      name: '工程计算',
      isSymbolPack: true,
      preview: '10ⁿ · eⁿ · 1/x · sin/sinh · lg · Ans',
      desc: '30格纯符号专页：科学计数幂、倒数、全套三角双曲与对数常量',
      getSlots() {
        return {
          hasNumericCore: false,
          slots: [
            'exp_10', 'exp_e', 'powN', 'sqrt', 'inv_frac', 'backspace',
            'sin', 'cos', 'tan', 'cot', 'deg_x', 'const_pi',
            'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
            'lg', 'ln', 'log_base', 'abs', 'const_e', 'const_phi',
            'lparen', 'rparen', 'frac', 'percent', 'ans', 'clear_ac'
          ]
        };
      }
    }
  };

  class ModuleStore {
    constructor() {
      this.layout = this.load();
    }

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.pages) && parsed.pages.length >= 2) {
            return parsed;
          }
        }
      } catch (_) {}
      return createDefaultLayout();
    }

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.layout));
      } catch (_) {}
    }

    getModule(id) {
      if (CATALOG[id]) return CATALOG[id];
      if (this.layout.customModules && this.layout.customModules[id]) {
        return this.layout.customModules[id];
      }
      return CATALOG.empty;
    }

    isSlotLocked(pageIdx, slotIdx) {
      const page = this.layout.pages[pageIdx];
      return !!(page && page.hasNumericCore && LOCKED_NUMERIC_INDICES.has(slotIdx));
    }

    setSlot(pageIdx, slotIdx, moduleId) {
      if (this.isSlotLocked(pageIdx, slotIdx)) return false;
      const page = this.layout.pages[pageIdx];
      page.slots[slotIdx] = moduleId;
      page.presetId = 'custom';
      this.layout.activePreset = 'custom';
      this.save();
      return true;
    }

    swapSlots(pageIdx, idxA, idxB) {
      if (idxA === idxB) return false;
      if (this.isSlotLocked(pageIdx, idxA) || this.isSlotLocked(pageIdx, idxB)) return false;
      const page = this.layout.pages[pageIdx];
      const slots = page.slots;
      const tmp = slots[idxA];
      slots[idxA] = slots[idxB];
      slots[idxB] = tmp;
      page.presetId = 'custom';
      this.layout.activePreset = 'custom';
      this.save();
      return true;
    }

    // Apply preset ONLY to targetPageIdx (preserves Page 0 "原版经典" and all other custom pages!)
    applyPreset(presetId, targetPageIdx = 0) {
      const preset = PRESETS[presetId];
      const page = this.layout.pages[targetPageIdx];
      if (!preset || !page) return false;
      const tpl = preset.getSlots(targetPageIdx);
      page.slots = tpl.slots.slice();
      page.hasNumericCore = !!tpl.hasNumericCore;
      page.presetId = presetId;
      // On newly added custom pages with default placeholder name ("模块页 N"), auto-label with preset name
      if (targetPageIdx >= 2 && (/^模块页\s*\d+$/.test(page.name) || Object.values(PRESETS).some(p => p.name === page.name))) {
        page.name = preset.name;
      }
      if (targetPageIdx === 0) this.layout.activePreset = presetId;
      this.save();
      return true;
    }

    resetDefault() {
      const customMods = this.layout.customModules || {};
      this.layout = createDefaultLayout();
      this.layout.customModules = customMods;
      this.save();
    }

    addCustomPage(name) {
      const id = 'page_' + Date.now();
      this.layout.pages.push({
        id,
        name: name || ('自定义 ' + (this.layout.pages.length - 1)),
        switchLabel: '数字',
        hasNumericCore: false,
        slots: Array(30).fill('empty')
      });
      this.layout.pages[this.layout.pages.length - 1].slots[5] = 'backspace';
      this.save();
      return this.layout.pages.length - 1;
    }

    // Append a pure-symbol preset directly as a new tab after 数字 / 更多
    addPresetPage(presetId) {
      const preset = PRESETS[presetId];
      if (!preset) return -1;
      const tpl = preset.getSlots(this.layout.pages.length);
      const id = 'page_' + presetId + '_' + Date.now().toString(36);
      this.layout.pages.push({
        id,
        name: preset.name,
        switchLabel: '数字',
        presetId,
        hasNumericCore: !!tpl.hasNumericCore,
        slots: tpl.slots.slice()
      });
      this.save();
      return this.layout.pages.length - 1;
    }

    findPresetPageIndex(presetId) {
      return this.layout.pages.findIndex((p, idx) => idx >= 2 && p.presetId === presetId);
    }

    removeCustomPage(pageIdx) {
      if (pageIdx < 2 || pageIdx >= this.layout.pages.length) return null;
      const [removed] = this.layout.pages.splice(pageIdx, 1);
      this.save();
      return removed;
    }

    insertCustomPageAt(pageIdx, pageData) {
      if (!pageData) return -1;
      const idx = Math.max(2, Math.min(pageIdx, this.layout.pages.length));
      this.layout.pages.splice(idx, 0, pageData);
      this.save();
      return idx;
    }

    moveCustomPage(fromIdx, toIdx) {
      if (fromIdx < 2 || toIdx < 2) return false;
      if (fromIdx >= this.layout.pages.length || toIdx >= this.layout.pages.length) return false;
      if (fromIdx === toIdx) return false;
      const [moved] = this.layout.pages.splice(fromIdx, 1);
      this.layout.pages.splice(toIdx, 0, moved);
      this.save();
      return true;
    }

    renamePage(pageIdx, newName) {
      if (pageIdx < 2 || pageIdx >= this.layout.pages.length) return false;
      const trimmed = String(newName || '').trim().slice(0, 12);
      if (!trimmed) return false;
      this.layout.pages[pageIdx].name = trimmed;
      this.save();
      return true;
    }

    // One-click fill standard 12-key numeric pad + basic operators (+, -, ×, ÷, ⌫) into any page
    // Preserves all surrounding customizable slots (top row cols 0..4, left cols 0..1)
    fillNumericAndOps(pageIdx) {
      const page = this.layout.pages[pageIdx];
      if (!page) return false;
      const numericMap = {
        5: 'backspace',
        8: 'num_7', 9: 'num_8', 10: 'num_9', 11: 'div',
        14: 'num_4', 15: 'num_5', 16: 'num_6', 17: 'mul',
        20: 'num_1', 21: 'num_2', 22: 'num_3', 23: 'sub',
        26: 'num_0', 27: 'num_dot', 28: 'num_eq', 29: 'add'
      };
      for (const [idxStr, modId] of Object.entries(numericMap)) {
        page.slots[Number(idxStr)] = modId;
      }
      page.hasNumericCore = true;
      this.layout.activePreset = 'custom';
      this.save();
      return true;
    }

    clearNumericCore(pageIdx) {
      const page = this.layout.pages[pageIdx];
      if (!page || pageIdx === 0) return false;
      for (const idx of LOCKED_NUMERIC_INDICES) {
        page.slots[idx] = 'empty';
      }
      page.hasNumericCore = false;
      this.layout.activePreset = 'custom';
      this.save();
      return true;
    }

    addCustomModule(label, exprText, style = 'blue-tint') {
      const id = 'custom_' + Date.now().toString(36);
      const mod = {
        id,
        name: label,
        category: 'custom',
        html: label.replace(/</g, '&lt;').replace(/>/g, '&gt;'),
        style,
        custom: true,
        action: { type: 'text', value: exprText }
      };
      if (!this.layout.customModules) this.layout.customModules = {};
      this.layout.customModules[id] = mod;
      this.save();
      return mod;
    }

    deleteCustomModule(id) {
      if (this.layout.customModules && this.layout.customModules[id]) {
        delete this.layout.customModules[id];
        for (const page of this.layout.pages) {
          page.slots = page.slots.map(s => s === id ? 'empty' : s);
        }
        this.save();
      }
    }

    getAllCatalogItems() {
      const items = Object.values(CATALOG).filter(m => !m.locked);
      const custom = Object.values(this.layout.customModules || {});
      return [...items, ...custom];
    }

    exportJSON() {
      return JSON.stringify(this.layout, null, 2);
    }

    importJSON(str) {
      const parsed = JSON.parse(str);
      if (!parsed || !Array.isArray(parsed.pages) || parsed.pages.length < 2) {
        throw new Error('无效的布局配置文件');
      }
      this.layout = parsed;
      this.save();
    }
  }

  root.ModuleRegistry = {
    CATALOG,
    CATEGORIES,
    PRESETS,
    LOCKED_NUMERIC_INDICES,
    ModuleStore
  };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ModuleRegistry;
  }
})(typeof window !== 'undefined' ? window : globalThis);

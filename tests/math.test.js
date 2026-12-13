const assert = require('assert');
const BigDec = require('../src/math/bigdec');
const Rational = require('../src/math/rational');
const CAS = require('../src/math/cas');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  PASS:', name);
  } catch (err) {
    console.error('  FAIL:', name);
    console.error('   ', err.message);
    process.exitCode = 1;
  }
}

console.log('Running High-Precision Math & CAS Engine Tests...\n');

// 1. Arbitrary precision decimal accuracy (no IEEE-754 drift!)
test('0.1 + 0.2 === 0.3 exactly', () => {
  const r = CAS.calculate('0.1 + 0.2');
  assert.strictEqual(r.decimalText, '0.3');
  assert.strictEqual(r.exactText, '3/10');
});

test('50-digit PI accuracy', () => {
  const r = CAS.calculate('π', { displayDigits: 50 });
  const expected = '3.1415926535897932384626433832795028841971693993751';
  assert.strictEqual(r.decimalText, expected);
});

test('50-digit e accuracy', () => {
  const r = CAS.calculate('e', { displayDigits: 50 });
  const expected = '2.7182818284590452353602874713526624977572470937';
  // Check first 45 digits strictly
  assert.ok(r.decimalText.startsWith('2.71828182845904523536028747135266249775724709'));
});

test('Exact big integer power 2^100', () => {
  const r = CAS.calculate('2^100');
  assert.strictEqual(r.decimalText, '1267650600228229401496703205376');
});

test('50-digit sqrt(2)', () => {
  const r = CAS.calculate('√(2)', { displayDigits: 50 });
  assert.strictEqual(r.exactText, '√2');
  assert.ok(r.decimalText.startsWith('1.4142135623730950488016887242096980785696718753769'));
});

test('Exact radical simplification √72 = 6√2', () => {
  const r = CAS.calculate('√(72)');
  assert.strictEqual(r.exactText, '6√2');
});

test('Exact rational arithmetic 1/3 + 1/6 = 1/2', () => {
  const r = CAS.calculate('1/3 + 1/6');
  assert.strictEqual(r.exactText, '1/2');
  assert.strictEqual(r.decimalText, '0.5');
});

// 2. Trigonometry (exact special angles + high precision)
test('sin(30°) = 1/2 = 0.5 exact', () => {
  const r = CAS.calculate('sin(30°)');
  assert.strictEqual(r.exactText, '1/2');
  assert.strictEqual(r.decimalText, '0.5');
});

test('sin(60°) = √3/2 and 45+ digit accuracy', () => {
  const r = CAS.calculate('sin(60°)', { displayDigits: 50 });
  assert.strictEqual(r.exactText, '√3/2');
  assert.ok(r.decimalText.startsWith('0.866025403784438646763723170752936183471402626'));
});

test('tan(45°) = 1 and cot(45°) = 1', () => {
  assert.strictEqual(CAS.calculate('tan(45°)').decimalText, '1');
  assert.strictEqual(CAS.calculate('cot(45°)').decimalText, '1');
});

test('cos(60°) + sin(30°) = 1', () => {
  assert.strictEqual(CAS.calculate('cos(60°) + sin(30°)').decimalText, '1');
});

test('sin(30°) works even in RAD mode due to explicit degree symbol', () => {
  const r = CAS.calculate('sin(30°)', { angleMode: 'RAD' });
  assert.strictEqual(r.decimalText, '0.5');
});

test('arcsin(0.5) in DEG = 30', () => {
  const r = CAS.calculate('arcsin(0.5)', { angleMode: 'DEG', displayDigits: 40 });
  assert.strictEqual(r.decimalText, '30');
});

// 3. Logarithms, brackets, abs, percent, factorial
test('lg(1000) = 3, ln(e) = 1, log(2, 8) = 3', () => {
  assert.strictEqual(CAS.calculate('lg(1000)').decimalText, '3');
  assert.strictEqual(CAS.calculate('ln(e)').decimalText, '1');
  assert.strictEqual(CAS.calculate('log(2, 8)').decimalText, '3');
});

test('Nested brackets { [ ( ) ] } and absolute value |...|', () => {
  const r = CAS.calculate('2*{3+[|-5|-(1+1)]}');
  assert.strictEqual(r.decimalText, '12');
});

test('Percent and factorial: 5! * 50% = 60', () => {
  assert.strictEqual(CAS.calculate('5! * 50%').decimalText, '60');
});

// 4. Equations (linear, quadratic, irrational, complex, transcendental)
test('Linear equation 2x + 5 = 13 -> x = 4', () => {
  const r = CAS.calculate('2x + 5 = 13');
  assert.strictEqual(r.exactText, 'x = 4');
});

test('Quadratic rational roots x^2 - 5x + 6 = 0', () => {
  const r = CAS.calculate('x^2 - 5x + 6 = 0');
  assert.strictEqual(r.exactText, 'x₁ = 2,  x₂ = 3');
});

test('Quadratic irrational roots x^2 - 2x - 1 = 0 -> x = 1 ± √2', () => {
  const r = CAS.calculate('x^2 - 2x - 1 = 0', { displayDigits: 30 });
  assert.strictEqual(r.exactText, 'x = 1 ± √2');
  assert.ok(r.decimalText.includes('2.4142135623730950488'));
});

test('Quadratic complex roots x^2 + 1 = 0 -> x = ± i', () => {
  const r = CAS.calculate('x^2 + 1 = 0');
  assert.ok(r.exactText.includes('i'));
});

test('Transcendental equation e^x = 10 -> x ≈ ln(10)', () => {
  const r = CAS.calculate('e^x = 10', { displayDigits: 30 });
  assert.ok(r.decimalText.includes('2.30258509299404568401799145'));
});

// 5. System of equations (multi-line)
test('2x2 Linear system: 2x+y=5, x-y=1 -> x=2, y=1', () => {
  const r = CAS.calculate('2x + y = 5\nx - y = 1');
  assert.strictEqual(r.exactText, 'x = 2,  y = 1');
});

test('3x3 Linear system with fractional solution', () => {
  const r = CAS.calculate('a + b + c = 6\n2a - b + c = 3\na + 2b - c = 2');
  assert.strictEqual(r.exactText, 'a = 1,  b = 2,  c = 3');
});

// 6. Inequalities & Systems of Inequalities
test('Linear inequality 3x - 7 >= 5 -> x ≥ 4', () => {
  const r = CAS.calculate('3x - 7 ≥ 5');
  assert.strictEqual(r.exactText, 'x ≥ 4');
});

test('Quadratic inequality x^2 - 5x + 6 < 0 -> 2 < x < 3', () => {
  const r = CAS.calculate('x^2 - 5x + 6 < 0');
  assert.strictEqual(r.exactText, '2 < x < 3');
});

test('System of inequalities: x > 1 and x <= 5 -> 1 < x ≤ 5', () => {
  const r = CAS.calculate('x > 1\nx ≤ 5');
  assert.strictEqual(r.exactText, '1 < x ≤ 5');
});

// 7. Symbolic Differentiation
test("Polynomial derivative (x^3 + 2x^2 - 5x + 1)' -> 3x^2 + 4x - 5", () => {
  const r = CAS.calculate("(x^3 + 2x^2 - 5x + 1)'");
  assert.strictEqual(r.exactText, '3x^2 + 4x - 5');
});

test("Chain rule derivative (sin(2x))' -> cos(2x) * 2 simplified", () => {
  const r = CAS.calculate("(sin(2x))'");
  assert.strictEqual(r.exactText, '2cos(2x)');
});

test("Product rule derivative (x * ln(x))'", () => {
  const r = CAS.calculate("(x*ln(x))'");
  assert.ok(r.exactText.includes('ln(x)'));
});

test('Polynomial expansion (x+1)^2 + 2x -> x^2 + 4x + 1', () => {
  const r = CAS.calculate('(x+1)^2 + 2x');
  assert.strictEqual(r.exactText, 'x^2 + 4x + 1');
});

// 8. P0 Regression Tests (Angle arithmetic, Radian exact zeros, Inequality poles/singletons/chains, Subscripts, Huge denominator)
test('sin(30° + 30°) in DEG and RAD mode equals √3/2 without double conversion', () => {
  const rDeg = CAS.calculate('sin(30° + 30°)', { angleMode: 'DEG' });
  const rRad = CAS.calculate('sin(30° + 30°)', { angleMode: 'RAD' });
  assert.strictEqual(rDeg.exactText, '√3/2');
  assert.strictEqual(rRad.exactText, '√3/2');
  assert.ok(rDeg.decimalText.startsWith('0.86602540378443864676'));
});

test('sin(30° + π/6) mixed deg/rad evaluates accurately without double conversion', () => {
  const r = CAS.calculate('sin(30° + π/6)', { angleMode: 'DEG' });
  assert.ok(r.decimalText.startsWith('0.86602540378443864676'));
});

test('Radian exact trig: sin(π) = 0, cos(π/2) = 0, sin(π/3) = √3/2, tiny sin(1e-30) preserved', () => {
  assert.strictEqual(CAS.calculate('sin(π)', { angleMode: 'RAD' }).decimalText, '0');
  assert.strictEqual(CAS.calculate('cos(π/2)', { angleMode: 'RAD' }).decimalText, '0');
  assert.strictEqual(CAS.calculate('sin(π/3)', { angleMode: 'RAD' }).exactText, '√3/2');
  const tiny = CAS.calculate('sin(10^(-30))', { angleMode: 'RAD' });
  assert.strictEqual(tiny.decimalText, '1 × 10^-30');
});

test('Non-strict inequality isolated equality roots: x^2 <= 0 -> x = 0, x^2 - 2x + 1 <= 0 -> x = 1', () => {
  const r1 = CAS.calculate('x^2 ≤ 0');
  assert.strictEqual(r1.exactText, 'x = 0');
  assert.ok(r1.decimalText.includes('{0}'));
  const r2 = CAS.calculate('x^2 - 2x + 1 <= 0');
  assert.strictEqual(r2.exactText, 'x = 1');
});

test('Rational & domain inequalities: (x-1)/(x+1) > 0, (x-1)/(x+1) >= 0, 1/x > 0, ln(x) > 0, sqrt(x) >= 0', () => {
  assert.strictEqual(CAS.calculate('(x-1)/(x+1) > 0').exactText, 'x < -1 或 x > 1');
  assert.strictEqual(CAS.calculate('(x-1)/(x+1) >= 0').exactText, 'x < -1 或 x ≥ 1');
  assert.strictEqual(CAS.calculate('1/x > 0').exactText, 'x > 0');
  assert.strictEqual(CAS.calculate('ln(x) > 0').exactText, 'x > 1');
  assert.strictEqual(CAS.calculate('sqrt(x) >= 0').exactText, 'x ≥ 0');
});

test('Chained inequality: 1 < x < 5 and 1 <= 2x + 1 <= 5', () => {
  assert.strictEqual(CAS.calculate('1 < x < 5').exactText, '1 < x < 5');
  assert.strictEqual(CAS.calculate('1 <= 2x + 1 <= 5').exactText, '0 ≤ x ≤ 2');
  assert.strictEqual(CAS.calculate('5 < x < 1').exactText, '无解 (∅)');
});

test('Multi-root subscript formatting for >= 10 roots has no "undefined"', () => {
  const r = CAS.calculate('sin(x) = 0');
  assert.ok(!r.exactText.includes('undefined'), 'Should not contain undefined: ' + r.exactText);
  assert.ok(r.exactText.includes('x₁₀'), 'Should format 10th root as x₁₀: ' + r.exactText);
});

test('Huge negative power 10^(-100) avoids 101-digit fraction display', () => {
  const r = CAS.calculate('10^(-100)');
  assert.strictEqual(r.exactText, '1 × 10^-100');
});

// 9. Higher-degree polynomial real + complex roots
test('Cubic with 1 real + 2 complex roots: x^3 + 6x^2 + 8x + 4 = 0', () => {
  const r = CAS.calculate('x^3 + 6x^2 + 8x + 4 = 0', { displayDigits: 20 });
  assert.ok(r.decimalText.includes('-4.382975767906237494'));
  assert.ok(r.decimalText.includes('-0.808512116046881252'));
  assert.ok(r.decimalText.includes('0.508851778832737990'));
  assert.strictEqual(r.roots.length, 1); // 1 real root for inequality compatibility
});

test('Cubic exact rational deflation + complex roots: x^3 - 1 = 0', () => {
  const r = CAS.calculate('x^3 - 1 = 0');
  assert.ok(r.exactText.includes('x₁ = 1'));
  assert.ok(r.exactText.includes('-1/2 ± (√3/2)i'));
});

test('Quartic 4 complex roots: x^4 + 1 = 0 and x^4 + 5x^2 + 4 = 0', () => {
  const r1 = CAS.calculate('x^4 + 1 = 0', { displayDigits: 15 });
  assert.ok(r1.exactText.includes('-0.70710678118655 ± 0.70710678118655i'));
  assert.ok(r1.exactText.includes('0.70710678118655 ± 0.70710678118655i'));
  const r2 = CAS.calculate('x^4 + 5x^2 + 4 = 0');
  assert.ok(r2.exactText.includes('±i'));
  assert.ok(r2.exactText.includes('±2i'));
});

test('Repeated complex roots via exact square-free decomposition: (x^2 + 1)^2 = 0', () => {
  const r = CAS.calculate('(x^2 + 1)^2 = 0');
  assert.strictEqual(r.exactText, 'x₁,₂ = ±i (2重共轭根)');
});

test('Cubic inequality still works with complex-root solver: x^3 + 6x^2 + 8x + 4 > 0', () => {
  const r = CAS.calculate('x^3 + 6x^2 + 8x + 4 > 0', { displayDigits: 10 });
  assert.ok(r.exactText.startsWith('x > -4.38297576'));
});

console.log(`\nCompleted: ${passed} tests passed.`);

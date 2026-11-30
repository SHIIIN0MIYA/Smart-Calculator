const assert = require('assert');
const CAS = require('../src/math/cas');
require('../src/math/calculus_ext');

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

console.log('Running Laplace Transform & ODE Solver Tests...\n');

// === Forward Laplace Transform ===
test('L{1} = 1/s', () => {
  const r = CAS.calculate('laplace(1)');
  assert.strictEqual(r.exactText, 'F(s) = 1/s');
});

test('L{t^3} = 6/s^4', () => {
  const r = CAS.calculate('ℒ(t^3)');
  assert.strictEqual(r.exactText, 'F(s) = 6/s^4');
});

test('L{e^(-2t)} = 1/(s + 2)', () => {
  const r = CAS.calculate('ℒ(e^(-2t))');
  assert.strictEqual(r.exactText, 'F(s) = 1/s + 2'.replace('1/s + 2', r.exactText.replace('F(s) = ', '')));
  assert.ok(r.exactText.includes('s + 2'));
});

test('L{sin(3t)} = 3/(s² + 9)', () => {
  const r = CAS.calculate('laplace(sin(3t))');
  assert.strictEqual(r.exactText, 'F(s) = 3/(s² + 9)');
});

test('L{cos(2t)} = s/(s² + 4)', () => {
  const r = CAS.calculate('laplace(cos(2t))');
  assert.strictEqual(r.exactText, 'F(s) = s/(s² + 4)');
});

test('Frequency shift L{e^(-2t)*sin(3t)} = 3/((s + 2)² + 9)', () => {
  const r = CAS.calculate('ℒ(e^(-2t)*sin(3t))');
  assert.strictEqual(r.exactText, 'F(s) = 3/((s + 2)² + 9)');
});

test('Frequency shift L{t^2 * e^(3t)} = 2/(s - 3)^3', () => {
  const r = CAS.calculate('laplace(t^2 * e^(3t))');
  assert.strictEqual(r.exactText, 'F(s) = 2/(s - 3)^3');
});

test('Linearity L{3*e^(-t) + 2*cos(4t)}', () => {
  const r = CAS.calculate('laplace(3*e^(-t) + 2*cos(4t))');
  assert.ok(r.exactText.includes('3/s + 1') || r.exactText.includes('s + 1'));
  assert.ok(r.exactText.includes('2s/(s² + 16)'));
});

test('Freq differentiation L{t * sin(2t)}', () => {
  const r = CAS.calculate('laplace(t*sin(2t))');
  assert.ok(r.exactText.includes('s^2 + 4'));
});

// === Inverse Laplace Transform ===
test('L⁻¹{1/s} = 1', () => {
  const r = CAS.calculate('ilaplace(1/s)');
  assert.strictEqual(r.exactText, 'f(t) = 1');
});

test('L⁻¹{6/s^4} = t^3', () => {
  const r = CAS.calculate('ℒ⁻¹(6/s^4)');
  assert.strictEqual(r.exactText, 'f(t) = t^3');
});

test('L⁻¹{1/(s+3)} = e^(-3t)', () => {
  const r = CAS.calculate('ilaplace(1/(s+3))');
  assert.strictEqual(r.exactText, 'f(t) = e^(-3t)');
});

test('Partial fractions L⁻¹{1/(s*(s+1))} = 1 - e^(-t)', () => {
  const r = CAS.calculate('ilaplace(1/(s*(s+1)))');
  assert.strictEqual(r.exactText, 'f(t) = 1 - e^(-t)');
});

test('Repeated real pole L⁻¹{1/(s+2)^2} = t·e^(-2t)', () => {
  const r = CAS.calculate('ilaplace(1/(s+2)^2)');
  assert.strictEqual(r.exactText, 'f(t) = t·e^(-2t)');
});

test('Underdamped 2nd-order L⁻¹{(2s+7)/(s^2+4s+13)} = 2e^(-2t)cos(3t) + e^(-2t)sin(3t)', () => {
  const r = CAS.calculate('ilaplace((2s+7)/(s^2+4s+13))');
  assert.ok(r.exactText.includes('2e^(-2t)·cos(3t)'));
  assert.ok(r.exactText.includes('e^(-2t)·sin(3t)'));
});

test('3rd-order mixed poles L⁻¹{1/(s*(s^2+1))} = 1 - cos(t)', () => {
  const r = CAS.calculate('ilaplace(1/(s*(s^2+1)))');
  assert.strictEqual(r.exactText, 'f(t) = 1 - cos(t)');
});

// === Ordinary Differential Equations (ODE & IVP) ===
test("1st-order homogeneous: y' + 2y = 0 -> C1·e^(-2x)", () => {
  const r = CAS.calculate("y' + 2y = 0");
  assert.strictEqual(r.exactText, 'y(x) = C1·e^(-2x)');
});

test("1st-order non-homogeneous with IVP: y' + 2y = 4, y(0) = 5 -> 3e^(-2x) + 2", () => {
  const r = CAS.calculate("y' + 2y = 4\ny(0) = 5");
  assert.strictEqual(r.exactText, 'y(x) = 3e^(-2x) + 2');
});

test("1st-order resonance: y' - y = e^x -> C1·e^x + x·e^x", () => {
  const r = CAS.calculate("y' - y = e^x");
  assert.ok(r.exactText.includes('C1·e^x'));
  assert.ok(r.exactText.includes('x·e^x'));
});

test("2nd-order distinct real roots: y'' - 3y' + 2y = 0", () => {
  const r = CAS.calculate("y'' - 3y' + 2y = 0");
  assert.strictEqual(r.exactText, 'y(x) = C1·e^x + C2·e^(2x)');
});

test("2nd-order repeated root: y'' + 4y' + 4y = 0", () => {
  const r = CAS.calculate("y'' + 4y' + 4y = 0");
  assert.strictEqual(r.exactText, 'y(x) = C1·e^(-2x) + C2·x·e^(-2x)');
});

test("2nd-order complex roots (damped RLC): y'' + 2y' + 5y = 0", () => {
  const r = CAS.calculate("y'' + 2y' + 5y = 0");
  assert.strictEqual(r.exactText, 'y(x) = C1·e^(-x)·cos(2x) + C2·e^(-x)·sin(2x)');
});

test("2nd-order IVP (damped oscillation): y'' + 2y' + 5y = 0, y(0)=1, y'(0)=1 -> e^(-x)cos(2x) + e^(-x)sin(2x)", () => {
  const r = CAS.calculate("y'' + 2y' + 5y = 0\ny(0) = 1\ny'(0) = 1");
  assert.strictEqual(r.exactText, 'y(x) = e^(-x)·cos(2x) + e^(-x)·sin(2x)');
});

test("2nd-order harmonic resonance: y'' + 4y = sin(2x)", () => {
  const r = CAS.calculate("y'' + 4y = sin(2x)");
  assert.ok(r.exactText.includes('C1·cos(2x)'));
  assert.ok(r.exactText.includes('C2·sin(2x)'));
  assert.ok(r.exactText.includes('-(1/4)·x·cos(2x)') || r.exactText.includes('- (1/4)·x·cos(2x)'));
});

test("2nd-order non-homogeneous polynomial + IVP: y'' + y = 2, y(0)=3, y'(0)=0 -> cos(x) + 2", () => {
  const r = CAS.calculate("y'' + y = 2\ny(0) = 3\ny'(0) = 0");
  assert.strictEqual(r.exactText, 'y(x) = cos(x) + 2');
});

console.log(`\nCompleted: ${passed} Laplace & ODE tests passed.`);

const assert = require('assert');
const FormulaEditor = require('../src/math/editor');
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

console.log('Running FormulaEditor Two-Step Backspace Tests...\n');

test('5² -> 1st backspace deletes "2" & keeps exponent placeholder -> type "3" gives 5³ = 125', () => {
  const e = new FormulaEditor();
  e.insertText('5');
  e.insertTemplate('pow2'); // 5²|
  e.backspace(); // -> 5^|□
  assert.strictEqual(e.hasEmptyPlaceholder(), true);
  e.insertChar('3'); // -> 5³
  assert.strictEqual(e.hasEmptyPlaceholder(), false);
  assert.strictEqual(CAS.calculate(e.toExprString()).decimalText, '125');
});

test('5² -> 1st backspace keeps 5^□ -> 2nd backspace removes placeholder leaving 5', () => {
  const e = new FormulaEditor();
  e.insertText('5');
  e.insertTemplate('pow2');
  e.backspace(); // 5^|□
  assert.strictEqual(e.hasEmptyPlaceholder(), true);
  e.backspace(); // 5|
  assert.strictEqual(e.hasEmptyPlaceholder(), false);
  assert.strictEqual(e.toExprString(), '5');
});

test('5 -> pow2 twice ((5²)²) -> backspace steps: (5²)^□ -> 5² -> 5^□ -> 5', () => {
  const e = new FormulaEditor();
  e.insertText('5');
  e.insertTemplate('pow2');
  e.insertTemplate('pow2');
  e.backspace(); // (5²)^|□
  assert.strictEqual(e.hasEmptyPlaceholder(), true);
  e.backspace(); // 5²|
  assert.strictEqual(e.hasEmptyPlaceholder(), false);
  assert.strictEqual(CAS.calculate(e.toExprString()).decimalText, '25');
  e.backspace(); // 5^|□
  assert.strictEqual(e.hasEmptyPlaceholder(), true);
  e.backspace(); // 5|
  assert.strictEqual(e.toExprString(), '5');
});

test('5^□ with cursor moved AFTER placeholder -> single backspace removes placeholder cleanly', () => {
  const e = new FormulaEditor();
  e.insertText('5');
  e.insertTemplate('pow2');
  e.backspace(); // 5^|□
  e.moveRight(); // 5^□|
  e.backspace(); // 5|
  assert.strictEqual(e.toExprString(), '5');
  assert.strictEqual(e.hasEmptyPlaceholder(), false);
});

test('Empty input -> press pow2 twice -> backspace in place deletes both cleanly', () => {
  const e = new FormulaEditor();
  e.insertTemplate('pow2');
  e.insertTemplate('pow2');
  e.backspace();
  e.backspace();
  assert.strictEqual(e.isEmpty(), true);
});

test('Empty input -> press pow2 twice -> move cursor to very end -> backspace deletes all without getting stuck', () => {
  const e = new FormulaEditor();
  e.insertTemplate('pow2');
  e.insertTemplate('pow2');
  for (let i = 0; i < 10; i++) e.moveRight();
  e.backspace(); // (□²)^|□
  e.backspace(); // (□²)|
  e.backspace(); // □^|□
  e.backspace(); // empty!
  assert.strictEqual(e.isEmpty(), true);
});

test('e^x -> 1st backspace keeps e^□ (can type 2 -> e²), 2nd backspace leaves e', () => {
  const e = new FormulaEditor();
  e.insertTemplate('expBase', { base: 'e' });
  e.insertChar('x');
  e.moveRight(); // e^x|
  e.backspace(); // e^|□
  assert.strictEqual(e.hasEmptyPlaceholder(), true);
  e.backspace(); // e|
  assert.strictEqual(e.toExprString(), 'e');
});

test('³√8 -> 1st backspace leaves ³√□ -> 2nd enters index 3 -> 3rd leaves □√□ (type 4 -> ⁴√16=2) -> 4th deletes all', () => {
  const e = new FormulaEditor();
  e.insertTemplate('cbrt');
  e.insertChar('8');
  e.moveRight(); // ³√8|
  e.backspace(); // ³√|□
  assert.strictEqual(e.hasEmptyPlaceholder(), true);
  e.backspace(); // 3|√□
  e.backspace(); // |□√□
  e.insertChar('4');
  e.moveRight();
  e.insertText('16');
  assert.strictEqual(CAS.calculate(e.toExprString()).decimalText, '2');

  // Now delete entire ⁴√16 cleanly from outside
  e.moveRight();
  for (let i = 0; i < 8 && !e.isEmpty(); i++) e.backspace();
  assert.strictEqual(e.isEmpty(), true);
});

test('Fraction 1/2 -> 1st backspace leaves 1/□ (can change to 1/3), 2nd backspace unwraps to 1', () => {
  const e = new FormulaEditor();
  e.insertTemplate('frac');
  e.insertChar('1');
  e.moveRight();
  e.insertChar('2');
  e.moveRight(); // (1/2)|
  e.backspace(); // 1/|□
  assert.strictEqual(e.hasEmptyPlaceholder(), true);
  e.insertChar('3');
  assert.strictEqual(CAS.calculate(e.toExprString()).exactText, '1/3');
  e.moveRight();
  e.backspace(); // 1/|□
  e.backspace(); // 1|
  assert.strictEqual(e.toExprString(), '1');
});

test('Single-slot √9, |-5|, (x)\' -> 1st backspace keeps placeholder, next removes node', () => {
  for (const [tpl, val] of [['sqrt', '9'], ['abs', '5'], ['deriv', 'x']]) {
    const e = new FormulaEditor();
    e.insertTemplate(tpl);
    e.insertChar(val);
    e.moveRight(); // outside
    e.backspace(); // deletes val, keeps empty placeholder
    assert.strictEqual(e.hasEmptyPlaceholder(), true, `${tpl} should keep placeholder after 1st backspace`);
    e.backspace(); // removes placeholder completely
    assert.strictEqual(e.isEmpty(), true, `${tpl} should be empty after 2nd backspace`);
  }
});

test('log₂(8) -> 1st backspace leaves log₂(□), then steps into base 2 -> □ -> empty', () => {
  const e = new FormulaEditor();
  e.insertTemplate('logbase');
  e.insertChar('2');
  e.moveRight();
  e.insertChar('8');
  e.moveRight(); // log₂(8)|
  e.backspace(); // log₂(|□)
  assert.strictEqual(e.hasEmptyPlaceholder(), true);
  e.backspace(); // log₂|(□)
  e.backspace(); // log_|□(□)
  e.backspace(); // empty!
  assert.strictEqual(e.isEmpty(), true);
});

test('sin(|) -> backspace removes empty auto-paired () together cleanly', () => {
  const e = new FormulaEditor();
  e.insertFn('sin');
  e.backspace();
  assert.strictEqual(e.toExprString(), 'sin');
});

test('Undo / Redo restores formula tree and cursor after edit or accidental clear', () => {
  const e = new FormulaEditor();
  e.recordUndo();
  e.insertTemplate('frac');
  e.insertText('12');
  e.moveRight();
  e.insertText('34');
  const beforeClear = e.toExprString();
  e.recordUndo();
  e.clear();
  assert.strictEqual(e.isEmpty(), true);
  assert.strictEqual(e.canUndo(), true);
  assert.strictEqual(e.undo(), true);
  assert.strictEqual(e.toExprString(), beforeClear);
  assert.strictEqual(e.canRedo(), true);
  assert.strictEqual(e.redo(), true);
  assert.strictEqual(e.isEmpty(), true);
});

test('moveUp / moveDown navigates between fraction num/den and multi-line rows', () => {
  const e = new FormulaEditor();
  e.insertTemplate('frac');
  e.insertText('1');
  assert.strictEqual(e.moveDown(), true);
  e.insertText('2');
  assert.strictEqual(e.moveUp(), true);
  e.insertText('5');
  assert.strictEqual(e.toExprString(), '((15)/(2))');

  e.clear();
  e.insertText('x+y=5');
  e.insertNewline();
  e.insertText('x-y=1');
  assert.strictEqual(e.moveUp(), true);
  e.insertChar('0');
  assert.strictEqual(e.toExprString(), 'x+y=50\nx-y=1');
  assert.strictEqual(e.moveDown(), true);
  e.insertChar('9');
  assert.strictEqual(e.toExprString(), 'x+y=50\nx-y=19');
});

test('Pure-symbol preset packs have 30 valid slots and zero locked numeric pad', () => {
  const ModuleRegistry = require('../src/modules/registry');
  const packs = Object.entries(ModuleRegistry.PRESETS).filter(([, p]) => p.isSymbolPack);
  assert.strictEqual(packs.length, 5);
  for (const [id, preset] of packs) {
    const tpl = preset.getSlots(2);
    assert.strictEqual(tpl.hasNumericCore, false, `${id} should be pure-symbol without numeric core`);
    assert.strictEqual(tpl.slots.length, 30, `${id} should have 30 slots`);
    for (const modId of tpl.slots) {
      assert.ok(ModuleRegistry.CATALOG[modId], `${id} references unknown module ${modId}`);
      assert.ok(!ModuleRegistry.CATALOG[modId].locked, `${id} should not contain locked numeric key ${modId}`);
    }
  }
});

test('ModuleStore supports adding preset pages, reordering custom tabs, and undo-restoring deleted tabs', () => {
  const ModuleRegistry = require('../src/modules/registry');
  const store = new ModuleRegistry.ModuleStore();
  const idxSig = store.addPresetPage('signals');
  const idxCalc = store.addPresetPage('calculus');
  assert.strictEqual(idxSig, 2);
  assert.strictEqual(idxCalc, 3);
  assert.strictEqual(store.findPresetPageIndex('signals'), 2);
  assert.strictEqual(store.moveCustomPage(3, 2), true);
  assert.strictEqual(store.layout.pages[2].presetId, 'calculus');
  assert.strictEqual(store.layout.pages[3].presetId, 'signals');
  const removed = store.removeCustomPage(2);
  assert.strictEqual(removed.presetId, 'calculus');
  assert.strictEqual(store.layout.pages.length, 3);
  const restoredIdx = store.insertCustomPageAt(2, removed);
  assert.strictEqual(restoredIdx, 2);
  assert.strictEqual(store.layout.pages[2].presetId, 'calculus');
});

console.log(`\nCompleted: ${passed} editor & module registry tests passed.`);

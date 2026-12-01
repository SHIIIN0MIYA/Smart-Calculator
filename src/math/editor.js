/**
 * FormulaEditor - Structured 2D Mathematical Formula Tree & Cursor Engine
 * Renders powers, fractions, mixed fractions, square/nth roots, absolute values,
 * logarithms with base, derivatives, and multi-line equation systems cleanly.
 */
(function (root) {
  'use strict';

  let _uid = 1;
  const nextId = () => 's' + (_uid++);

  function createSlot(parentNode = null, role = 'line') {
    return { id: nextId(), items: [], parentNode, role };
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  class FormulaEditor {
    constructor() {
      this.undoStack = [];
      this.redoStack = [];
      this.maxHistory = 50;
      this.clear();
    }

    _getCursorPath() {
      const steps = [];
      let slot = this.cursor.slot;
      while (slot && slot.parentSlot && slot.parentNode) {
        const pSlot = slot.parentSlot;
        const pNode = slot.parentNode;
        const itemIdx = pSlot.items.indexOf(pNode);
        const childIdx = pNode.slots.indexOf(slot);
        steps.unshift([itemIdx, childIdx]);
        slot = pSlot;
      }
      const lineIdx = Math.max(0, this.lines.indexOf(slot));
      return { lineIdx, steps, index: this.cursor.index };
    }

    _restoreCursorPath(path) {
      if (!path) return;
      let slot = this.lines[Math.min(path.lineIdx || 0, this.lines.length - 1)] || this.lines[0];
      for (const [itemIdx, childIdx] of (path.steps || [])) {
        const item = slot.items[itemIdx];
        if (!item || !item.slots || !item.slots[childIdx]) break;
        slot = item.slots[childIdx];
      }
      this.cursor = {
        slot,
        index: Math.max(0, Math.min(path.index || 0, slot.items.length))
      };
    }

    recordUndo() {
      const snap = {
        state: this.exportState(),
        cursor: this._getCursorPath(),
        sig: JSON.stringify(this.exportState())
      };
      const top = this.undoStack[this.undoStack.length - 1];
      if (top && top.sig === snap.sig) {
        top.cursor = snap.cursor;
        return;
      }
      this.undoStack.push(snap);
      if (this.undoStack.length > this.maxHistory) {
        this.undoStack.shift();
      }
      this.redoStack.length = 0;
    }

    canUndo() {
      return this.undoStack.length > 0;
    }

    canRedo() {
      return this.redoStack.length > 0;
    }

    undo() {
      if (this.undoStack.length === 0) return false;
      this.redoStack.push({
        state: this.exportState(),
        cursor: this._getCursorPath(),
        sig: JSON.stringify(this.exportState())
      });
      if (this.redoStack.length > this.maxHistory) {
        this.redoStack.shift();
      }
      const prev = this.undoStack.pop();
      this.importState(prev.state);
      this._restoreCursorPath(prev.cursor);
      return true;
    }

    redo() {
      if (this.redoStack.length === 0) return false;
      this.undoStack.push({
        state: this.exportState(),
        cursor: this._getCursorPath(),
        sig: JSON.stringify(this.exportState())
      });
      if (this.undoStack.length > this.maxHistory) {
        this.undoStack.shift();
      }
      const next = this.redoStack.pop();
      this.importState(next.state);
      this._restoreCursorPath(next.cursor);
      return true;
    }

    clear() {
      const firstLine = createSlot(null, 'line');
      this.lines = [firstLine];
      this.cursor = { slot: firstLine, index: 0 };
      this._rebuildIndex();
    }

    _rebuildIndex() {
      this.slotMap = new Map();
      const visitSlot = (slot) => {
        this.slotMap.set(slot.id, slot);
        for (const item of slot.items) {
          if (item.slots) {
            for (const child of item.slots) {
              child.parentSlot = slot;
              child.parentNode = item;
              visitSlot(child);
            }
          }
        }
      };
      this.lines.forEach((line, idx) => {
        line.parentSlot = null;
        line.parentNode = null;
        line.lineIndex = idx;
        visitSlot(line);
      });
    }

    isEmpty() {
      return this.lines.length === 1 && this.lines[0].items.length === 0;
    }

    hasEmptyPlaceholder() {
      const checkSlot = (slot, isTopLine) => {
        if (!isTopLine && slot.items.length === 0) return true;
        for (const item of slot.items) {
          if (item.slots && item.slots.some(cs => checkSlot(cs, false))) return true;
        }
        return false;
      };
      return this.lines.some(line => checkSlot(line, true));
    }

    setCursor(slotId, index) {
      const slot = this.slotMap.get(slotId);
      if (!slot) return;
      this.cursor = {
        slot,
        index: Math.max(0, Math.min(index, slot.items.length))
      };
    }

    insertChar(ch) {
      const { slot, index } = this.cursor;
      slot.items.splice(index, 0, { type: 'char', value: ch });
      this.cursor.index = index + 1;
    }

    insertText(str) {
      for (const ch of String(str)) {
        if (ch === '\n') this.insertNewline();
        else this.insertChar(ch);
      }
    }

    insertFn(fnName) {
      // Insert function name followed by '(' and keep cursor inside
      for (const ch of fnName) this.insertChar(ch);
      this.insertChar('(');
      // Auto-insert matching ')' and place cursor before it?
      // Actually in mobile math calculators (like the screenshot), pressing sin inserts `sin(`
      // or `sin()` with cursor inside — placing cursor inside `sin(|)` is super smooth!
      const { slot, index } = this.cursor;
      slot.items.splice(index, 0, { type: 'char', value: ')' });
      // Cursor stays right between '(' and ')'
    }

    insertNewline() {
      // Find top-level line of current cursor
      let top = this.cursor.slot;
      while (top.parentSlot) top = top.parentSlot;
      const lineIdx = this.lines.indexOf(top);
      const newLine = createSlot(null, 'line');
      // If cursor is on top-level line and not at end, move trailing items to new line
      if (this.cursor.slot === top && this.cursor.index < top.items.length) {
        newLine.items = top.items.splice(this.cursor.index);
      }
      this.lines.splice(lineIdx + 1, 0, newLine);
      this.cursor = { slot: newLine, index: 0 };
      this._rebuildIndex();
    }

    // Extract preceding atom (e.g. a number `12`, variable `x`, or `(x+1)`) when pressing x² or xⁿ
    _pullPrecedingBase(slot, index) {
      if (index === 0) return [];
      const prev = slot.items[index - 1];
      // If previous item is a structured node (like frac, sqrt, abs), pull it
      if (prev.type !== 'char') {
        return slot.items.splice(index - 1, 1);
      }
      // If previous char is ')', pull matching '(...)'
      if (prev.value === ')') {
        let depth = 0;
        let start = index - 1;
        while (start >= 0) {
          const it = slot.items[start];
          if (it.type === 'char' && it.value === ')') depth++;
          else if (it.type === 'char' && it.value === '(') {
            depth--;
            if (depth === 0) break;
          }
          start--;
        }
        if (depth === 0) {
          return slot.items.splice(start, index - start);
        }
      }
      // If previous char is a digit or dot, pull the whole number
      if (/[\d.]/.test(prev.value)) {
        let start = index - 1;
        while (start > 0 && slot.items[start - 1].type === 'char' && /[\d.]/.test(slot.items[start - 1].value)) {
          start--;
        }
        return slot.items.splice(start, index - start);
      }
      // If previous char is a letter/constant (x, π, e)
      if (/[a-zA-Zπφ]/.test(prev.value)) {
        return slot.items.splice(index - 1, 1);
      }
      return [];
    }

    insertTemplate(kind, preset = {}) {
      const { slot, index } = this.cursor;

      if (kind === 'pow2' || kind === 'pow3' || kind === 'powN' || kind === 'powNeg1') {
        const pulled = this._pullPrecedingBase(slot, index);
        const newIdx = index - pulled.length;
        const baseSlot = createSlot(null, 'base');
        const expSlot = createSlot(null, 'exp');
        baseSlot.items = pulled;
        if (kind === 'pow2') expSlot.items = [{ type: 'char', value: '2' }];
        else if (kind === 'pow3') expSlot.items = [{ type: 'char', value: '3' }];
        else if (kind === 'powNeg1') expSlot.items = [{ type: 'char', value: '-' }, { type: 'char', value: '1' }];
        const node = { type: 'pow', slots: [baseSlot, expSlot] };
        slot.items.splice(newIdx, 0, node);
        this._rebuildIndex();
        if (pulled.length === 0) {
          this.cursor = { slot: baseSlot, index: 0 };
        } else if (kind === 'powN') {
          this.cursor = { slot: expSlot, index: 0 };
        } else {
          this.cursor = { slot, index: newIdx + 1 };
        }
        return;
      }

      if (kind === 'expBase') {
        const baseSlot = createSlot(null, 'base');
        const expSlot = createSlot(null, 'exp');
        for (const ch of String(preset.base || 'e')) baseSlot.items.push({ type: 'char', value: ch });
        const node = { type: 'pow', slots: [baseSlot, expSlot] };
        slot.items.splice(index, 0, node);
        this._rebuildIndex();
        this.cursor = { slot: expSlot, index: 0 };
        return;
      }

      if (kind === 'sqrt') {
        const body = createSlot(null, 'body');
        const node = { type: 'sqrt', slots: [body] };
        slot.items.splice(index, 0, node);
        this._rebuildIndex();
        this.cursor = { slot: body, index: 0 };
        return;
      }

      if (kind === 'cbrt' || kind === 'nthroot') {
        const idxSlot = createSlot(null, 'index');
        const bodySlot = createSlot(null, 'body');
        if (kind === 'cbrt') idxSlot.items = [{ type: 'char', value: '3' }];
        const node = { type: 'nthroot', slots: [idxSlot, bodySlot] };
        slot.items.splice(index, 0, node);
        this._rebuildIndex();
        this.cursor = { slot: kind === 'cbrt' ? bodySlot : idxSlot, index: 0 };
        return;
      }

      if (kind === 'frac' || kind === 'invFrac') {
        const num = createSlot(null, 'num');
        const den = createSlot(null, 'den');
        let targetSlot = num;
        if (kind === 'invFrac') {
          num.items = [{ type: 'char', value: '1' }];
          targetSlot = den;
        }
        const node = { type: 'frac', slots: [num, den] };
        slot.items.splice(index, 0, node);
        this._rebuildIndex();
        this.cursor = { slot: targetSlot, index: 0 };
        return;
      }

      if (kind === 'mixedfrac') {
        const whole = createSlot(null, 'whole');
        const num = createSlot(null, 'num');
        const den = createSlot(null, 'den');
        const node = { type: 'mixedfrac', slots: [whole, num, den] };
        slot.items.splice(index, 0, node);
        this._rebuildIndex();
        this.cursor = { slot: whole, index: 0 };
        return;
      }

      if (kind === 'abs') {
        const body = createSlot(null, 'body');
        const node = { type: 'abs', slots: [body] };
        slot.items.splice(index, 0, node);
        this._rebuildIndex();
        this.cursor = { slot: body, index: 0 };
        return;
      }

      if (kind === 'logbase') {
        const base = createSlot(null, 'base');
        const body = createSlot(null, 'body');
        const node = { type: 'logbase', slots: [base, body] };
        slot.items.splice(index, 0, node);
        this._rebuildIndex();
        this.cursor = { slot: base, index: 0 };
        return;
      }

      if (kind === 'deriv') {
        const body = createSlot(null, 'body');
        const node = { type: 'deriv', slots: [body] };
        slot.items.splice(index, 0, node);
        this._rebuildIndex();
        this.cursor = { slot: body, index: 0 };
        return;
      }

      if (kind === 'pair') {
        const open = preset.open || '(';
        const close = preset.close || ')';
        slot.items.splice(index, 0, { type: 'char', value: open }, { type: 'char', value: close });
        this.cursor = { slot, index: index + 1 };
        return;
      }
    }

    moveLeft() {
      const { slot, index } = this.cursor;
      if (index > 0) {
        const prev = slot.items[index - 1];
        if (prev.slots && prev.slots.length > 0) {
          const lastChild = prev.slots[prev.slots.length - 1];
          this.cursor = { slot: lastChild, index: lastChild.items.length };
          return;
        }
        this.cursor.index = index - 1;
        return;
      }
      // At start of a child slot -> move to previous sibling slot or before parent node
      if (slot.parentSlot && slot.parentNode) {
        const siblings = slot.parentNode.slots;
        const sIdx = siblings.indexOf(slot);
        if (sIdx > 0) {
          const prevSib = siblings[sIdx - 1];
          this.cursor = { slot: prevSib, index: prevSib.items.length };
          return;
        }
        const pIdx = slot.parentSlot.items.indexOf(slot.parentNode);
        this.cursor = { slot: slot.parentSlot, index: pIdx };
        return;
      }
      // At start of a line -> move to end of previous line
      const lineIdx = this.lines.indexOf(slot);
      if (lineIdx > 0) {
        const prevLine = this.lines[lineIdx - 1];
        this.cursor = { slot: prevLine, index: prevLine.items.length };
      }
    }

    moveRight() {
      const { slot, index } = this.cursor;
      if (index < slot.items.length) {
        const next = slot.items[index];
        if (next.slots && next.slots.length > 0) {
          this.cursor = { slot: next.slots[0], index: 0 };
          return;
        }
        this.cursor.index = index + 1;
        return;
      }
      // At end of child slot -> move to next sibling slot or after parent node
      if (slot.parentSlot && slot.parentNode) {
        const siblings = slot.parentNode.slots;
        const sIdx = siblings.indexOf(slot);
        if (sIdx < siblings.length - 1) {
          this.cursor = { slot: siblings[sIdx + 1], index: 0 };
          return;
        }
        const pIdx = slot.parentSlot.items.indexOf(slot.parentNode);
        this.cursor = { slot: slot.parentSlot, index: pIdx + 1 };
        return;
      }
      // At end of line -> move to start of next line
      const lineIdx = this.lines.indexOf(slot);
      if (lineIdx >= 0 && lineIdx < this.lines.length - 1) {
        this.cursor = { slot: this.lines[lineIdx + 1], index: 0 };
      }
    }

    moveUp() {
      const { slot, index } = this.cursor;
      // Inside structured vertical nodes: jump upward (den -> num, base -> exp, log base -> body)
      if (slot.parentSlot && slot.parentNode) {
        const pNode = slot.parentNode;
        const sIdx = pNode.slots.indexOf(slot);
        if (pNode.type === 'frac' && sIdx === 1) {
          const target = pNode.slots[0];
          this.cursor = { slot: target, index: Math.min(index, target.items.length) };
          return true;
        }
        if (pNode.type === 'mixedfrac' && sIdx === 2) {
          const target = pNode.slots[1];
          this.cursor = { slot: target, index: Math.min(index, target.items.length) };
          return true;
        }
        if (pNode.type === 'pow' && sIdx === 0) {
          const target = pNode.slots[1];
          this.cursor = { slot: target, index: Math.min(index, target.items.length) };
          return true;
        }
        if (pNode.type === 'logbase' && sIdx === 0) {
          const target = pNode.slots[1];
          this.cursor = { slot: target, index: Math.min(index, target.items.length) };
          return true;
        }
      }
      // Otherwise jump to previous line in multi-line formulas
      let top = slot;
      while (top.parentSlot) top = top.parentSlot;
      const lineIdx = this.lines.indexOf(top);
      if (lineIdx > 0) {
        const prevLine = this.lines[lineIdx - 1];
        this.cursor = { slot: prevLine, index: Math.min(index, prevLine.items.length) };
        return true;
      }
      return false;
    }

    moveDown() {
      const { slot, index } = this.cursor;
      // Inside structured vertical nodes: jump downward (num -> den, exp -> base, log body -> base)
      if (slot.parentSlot && slot.parentNode) {
        const pNode = slot.parentNode;
        const sIdx = pNode.slots.indexOf(slot);
        if (pNode.type === 'frac' && sIdx === 0) {
          const target = pNode.slots[1];
          this.cursor = { slot: target, index: Math.min(index, target.items.length) };
          return true;
        }
        if (pNode.type === 'mixedfrac' && sIdx === 1) {
          const target = pNode.slots[2];
          this.cursor = { slot: target, index: Math.min(index, target.items.length) };
          return true;
        }
        if (pNode.type === 'pow' && sIdx === 1) {
          const target = pNode.slots[0];
          this.cursor = { slot: target, index: Math.min(index, target.items.length) };
          return true;
        }
        if (pNode.type === 'logbase' && sIdx === 1) {
          const target = pNode.slots[0];
          this.cursor = { slot: target, index: Math.min(index, target.items.length) };
          return true;
        }
      }
      // Otherwise jump to next line in multi-line formulas
      let top = slot;
      while (top.parentSlot) top = top.parentSlot;
      const lineIdx = this.lines.indexOf(top);
      if (lineIdx >= 0 && lineIdx < this.lines.length - 1) {
        const nextLine = this.lines[lineIdx + 1];
        this.cursor = { slot: nextLine, index: Math.min(index, nextLine.items.length) };
        return true;
      }
      return false;
    }

    backspace() {
      const { slot, index } = this.cursor;

      // Helper: replace a structured node in its parent slot with replacement items
      const replaceNode = (pSlot, pNode, replacementItems, cursorOffset = null) => {
        const pIdx = pSlot.items.indexOf(pNode);
        if (pIdx === -1) return;
        pSlot.items.splice(pIdx, 1, ...replacementItems);
        const targetIdx = cursorOffset !== null ? pIdx + cursorOffset : pIdx + replacementItems.length;
        this.cursor = { slot: pSlot, index: targetIdx };
        this._rebuildIndex();
      };

      // Case 1: Deleting the item immediately before the cursor in current slot
      if (index > 0) {
        const prev = slot.items[index - 1];
        if (prev.slots) {
          const allEmpty = prev.slots.every(cs => cs.items.length === 0);
          if (allEmpty) {
            replaceNode(slot, prev, [], 0);
            return;
          }

          const lastChild = prev.slots[prev.slots.length - 1];

          // Two-step rule when cursor is right AFTER any structured node:
          // Step A: If the last child slot has content, delete its last item & keep the placeholder
          //         (e.g. 5²| -> 5^□|, √9| -> √□|, 1/2| -> 1/□|, ³√8| -> ³√□|, log₂(8)| -> log₂(□)|)
          if (lastChild.items.length > 0) {
            this.cursor = { slot: lastChild, index: lastChild.items.length };
            this.backspace();
            return;
          }

          // Step B: Last child slot is ALREADY empty -> unwrap/remove placeholder cleanly (never trap cursor!)
          if (prev.type === 'pow') {
            // 5^□| -> 5| ; □^□| -> empty
            replaceNode(slot, prev, prev.slots[0].items, prev.slots[0].items.length);
            return;
          }
          if (prev.type === 'nthroot' || prev.type === 'logbase') {
            // ³√□| -> enter index/base slot and delete last char (leaving □√□| to easily change root/base!)
            const firstChild = prev.slots[0];
            if (firstChild.items.length > 0) {
              this.cursor = { slot: firstChild, index: firstChild.items.length };
              this.backspace();
              return;
            }
            replaceNode(slot, prev, [], 0);
            return;
          }
          if (prev.type === 'frac') {
            // 1/□| -> 1| ; □/□| -> empty
            replaceNode(slot, prev, prev.slots[0].items, prev.slots[0].items.length);
            return;
          }
          if (prev.type === 'mixedfrac') {
            // w n/□| -> unwrap cleanly keeping non-empty parts
            const kept = [...prev.slots[0].items, ...prev.slots[1].items];
            replaceNode(slot, prev, kept, kept.length);
            return;
          }
          // Single-slot nodes (sqrt, abs, deriv) with empty body -> delete completely
          replaceNode(slot, prev, [], 0);
          return;
        }

        // Plain character before cursor: delete it (if empty auto-pair `(|)`, remove matching `)` too)
        const nextItem = slot.items[index];
        if (prev.type === 'char' && prev.value === '(' && nextItem && nextItem.type === 'char' && nextItem.value === ')') {
          slot.items.splice(index - 1, 2);
          this.cursor.index = index - 1;
          return;
        }
        slot.items.splice(index - 1, 1);
        this.cursor.index = index - 1;
        return;
      }

      // Case 2: At index 0 of a child slot inside a structured node
      if (slot.parentSlot && slot.parentNode) {
        const pSlot = slot.parentSlot;
        const pNode = slot.parentNode;
        const sIdx = pNode.slots.indexOf(slot);

        // Power node (base ^ exp)
        if (pNode.type === 'pow') {
          const baseSlot = pNode.slots[0];
          const expSlot = pNode.slots[1];
          if (sIdx === 1) {
            // At start of exp: if empty (5^|□ or □^|□), remove exponent placeholder and keep base (or delete if base empty)
            if (expSlot.items.length === 0) {
              replaceNode(pSlot, pNode, baseSlot.items, baseSlot.items.length);
            } else {
              // Cursor before non-empty exp (5^|2): unwrap into 5|2
              replaceNode(pSlot, pNode, [...baseSlot.items, ...expSlot.items], baseSlot.items.length);
            }
            return;
          }
          // At start of base (sIdx === 0)
          if (baseSlot.items.length === 0) {
            // Empty base (|□² or |□^□): remove whole empty power placeholder
            replaceNode(pSlot, pNode, [], 0);
            return;
          }
          // Non-empty base (|5²): step outside before power node so preceding text can be deleted
          const pIdx = pSlot.items.indexOf(pNode);
          this.cursor = { slot: pSlot, index: pIdx };
          return;
        }

        // nthroot (index √ body) & logbase (log_base(body)):
        // Deleting at empty body steps into index/base so user can easily edit root/base (e.g. ³√□ -> ⁴√□)!
        if (pNode.type === 'nthroot' || pNode.type === 'logbase') {
          const firstSlot = pNode.slots[0];
          const secondSlot = pNode.slots[1];
          if (sIdx === 1) {
            if (secondSlot.items.length === 0 && firstSlot.items.length === 0) {
              replaceNode(pSlot, pNode, [], 0);
              return;
            }
            // Move into end of index/base slot so next backspace edits the root degree / log base
            this.cursor = { slot: firstSlot, index: firstSlot.items.length };
            return;
          }
          // At start of index/base (sIdx === 0)
          if (firstSlot.items.length === 0 && secondSlot.items.length === 0) {
            replaceNode(pSlot, pNode, [], 0);
            return;
          }
          if (firstSlot.items.length === 0) {
            // Empty index/base with content in body: unwrap keeping body
            replaceNode(pSlot, pNode, secondSlot.items, 0);
            return;
          }
          const pIdx = pSlot.items.indexOf(pNode);
          this.cursor = { slot: pSlot, index: pIdx };
          return;
        }

        // Fraction (num / den)
        if (pNode.type === 'frac') {
          const numSlot = pNode.slots[0];
          const denSlot = pNode.slots[1];
          if (sIdx === 1) {
            // At start of denominator: if empty (1/|□), unwrap cleanly to 1| (or delete if num also empty)
            if (denSlot.items.length === 0) {
              replaceNode(pSlot, pNode, numSlot.items, numSlot.items.length);
            } else {
              // Unwrap fraction bar: 1/|2 -> 1|2
              replaceNode(pSlot, pNode, [...numSlot.items, ...denSlot.items], numSlot.items.length);
            }
            return;
          }
          // At start of numerator (sIdx === 0)
          if (numSlot.items.length === 0 && denSlot.items.length === 0) {
            replaceNode(pSlot, pNode, [], 0);
            return;
          }
          if (numSlot.items.length === 0) {
            replaceNode(pSlot, pNode, denSlot.items, 0);
            return;
          }
          const pIdx = pSlot.items.indexOf(pNode);
          this.cursor = { slot: pSlot, index: pIdx };
          return;
        }

        // Mixed fraction (whole num/den)
        if (pNode.type === 'mixedfrac') {
          const allEmpty = pNode.slots.every(cs => cs.items.length === 0);
          if (allEmpty) {
            replaceNode(pSlot, pNode, [], 0);
            return;
          }
          if (sIdx === 2 && slot.items.length === 0) {
            const kept = [...pNode.slots[0].items, ...pNode.slots[1].items];
            replaceNode(pSlot, pNode, kept, kept.length);
            return;
          }
          if (sIdx === 1 && pNode.slots[1].items.length === 0 && pNode.slots[2].items.length === 0) {
            replaceNode(pSlot, pNode, pNode.slots[0].items, pNode.slots[0].items.length);
            return;
          }
          if (sIdx > 0) {
            const prevSib = pNode.slots[sIdx - 1];
            this.cursor = { slot: prevSib, index: prevSib.items.length };
            return;
          }
          const pIdx = pSlot.items.indexOf(pNode);
          this.cursor = { slot: pSlot, index: pIdx };
          return;
        }

        // Single-slot nodes (sqrt, abs, deriv): at start of body -> delete if empty, or unwrap keeping content
        const body = pNode.slots[0];
        if (body.items.length === 0) {
          replaceNode(pSlot, pNode, [], 0);
        } else {
          replaceNode(pSlot, pNode, body.items, 0);
        }
        return;
      }

      // Case 3: At start of line > 0 -> merge with previous line
      const lineIdx = this.lines.indexOf(slot);
      if (lineIdx > 0) {
        const prevLine = this.lines[lineIdx - 1];
        const joinIndex = prevLine.items.length;
        prevLine.items.push(...slot.items);
        this.lines.splice(lineIdx, 1);
        this.cursor = { slot: prevLine, index: joinIndex };
        this._rebuildIndex();
      }
    }

    // Serialize structured 2D tree into clean CAS math expression string
    toExprString() {
      const serializeSlot = (slot) => {
        let out = '';
        for (const item of slot.items) {
          if (item.type === 'char') {
            out += item.value;
          } else if (item.type === 'pow') {
            const b = serializeSlot(item.slots[0]);
            const e = serializeSlot(item.slots[1]);
            out += `(${b})^( ${e} )`.replace(/\( /g, '(').replace(/ \)/g, ')');
          } else if (item.type === 'sqrt') {
            out += `sqrt(${serializeSlot(item.slots[0])})`;
          } else if (item.type === 'nthroot') {
            out += `nthroot(${serializeSlot(item.slots[0])}, ${serializeSlot(item.slots[1])})`;
          } else if (item.type === 'frac') {
            out += `((${serializeSlot(item.slots[0])})/(${serializeSlot(item.slots[1])}))`;
          } else if (item.type === 'mixedfrac') {
            out += `((${serializeSlot(item.slots[0])})+((${serializeSlot(item.slots[1])})/(${serializeSlot(item.slots[2])})))`;
          } else if (item.type === 'abs') {
            out += `abs(${serializeSlot(item.slots[0])})`;
          } else if (item.type === 'logbase') {
            out += `log(${serializeSlot(item.slots[0])}, ${serializeSlot(item.slots[1])})`;
          } else if (item.type === 'deriv') {
            out += `(${serializeSlot(item.slots[0])})'`;
          }
        }
        return out;
      };
      return this.lines.map(serializeSlot).join('\n');
    }

    // Human-readable display string for History list
    toDisplayString() {
      const ser = (slot) => {
        let out = '';
        for (const item of slot.items) {
          if (item.type === 'char') out += item.value;
          else if (item.type === 'pow') out += `${ser(item.slots[0])}^${ser(item.slots[1])}`;
          else if (item.type === 'sqrt') out += `√(${ser(item.slots[0])})`;
          else if (item.type === 'nthroot') out += `${ser(item.slots[0])}√(${ser(item.slots[1])})`;
          else if (item.type === 'frac') out += `(${ser(item.slots[0])})/(${ser(item.slots[1])})`;
          else if (item.type === 'mixedfrac') out += `${ser(item.slots[0])} ${ser(item.slots[1])}/${ser(item.slots[2])}`;
          else if (item.type === 'abs') out += `|${ser(item.slots[0])}|`;
          else if (item.type === 'logbase') out += `log_${ser(item.slots[0])}(${ser(item.slots[1])})`;
          else if (item.type === 'deriv') out += `(${ser(item.slots[0])})'`;
        }
        return out;
      };
      return this.lines.map(ser).join(' ; ');
    }

    // Serialize / Deserialize tree cleanly for History restore & Examples
    exportState() {
      const exportSlot = (slot) => slot.items.map(item => {
        if (item.type === 'char') return { t: 'c', v: item.value };
        return { t: item.type, s: item.slots.map(exportSlot) };
      });
      return this.lines.map(exportSlot);
    }

    importState(data) {
      const importSlot = (arr, role = 'line') => {
        const slot = createSlot(null, role);
        for (const d of arr) {
          if (d.t === 'c') {
            slot.items.push({ type: 'char', value: d.v });
          } else {
            const childSlots = d.s.map(cs => importSlot(cs, 'child'));
            slot.items.push({ type: d.t, slots: childSlots });
          }
        }
        return slot;
      };
      this.lines = data.map(lineArr => importSlot(lineArr, 'line'));
      if (this.lines.length === 0) this.lines = [createSlot(null, 'line')];
      const lastLine = this.lines[this.lines.length - 1];
      this.cursor = { slot: lastLine, index: lastLine.items.length };
      this._rebuildIndex();
    }

    // Render full 2D interactive HTML with blinking cursor & clickable slots
    renderHtml(focused = true) {
      const curSlot = this.cursor.slot;
      const curIdx = this.cursor.index;

      const renderCaret = () => focused ? '<span class="fe-caret"></span>' : '';

      const renderSlot = (slot, isTopLine = false) => {
        const isActiveSlot = slot === curSlot;
        const isEmpty = slot.items.length === 0;
        let inner = '';

        if (isEmpty) {
          if (isActiveSlot) {
            inner = isTopLine ? renderCaret() : `<span class="fe-placeholder active">${renderCaret()}</span>`;
          } else {
            inner = isTopLine ? '<span class="fe-empty-line">&nbsp;</span>' : '<span class="fe-placeholder"></span>';
          }
        } else {
          for (let i = 0; i <= slot.items.length; i++) {
            if (isActiveSlot && i === curIdx) inner += renderCaret();
            if (i < slot.items.length) {
              inner += renderItem(slot.items[i], slot.id, i);
            }
          }
        }
        return `<span class="fe-slot ${isActiveSlot ? 'is-focused' : ''}" data-slot="${slot.id}">${inner}</span>`;
      };

      const renderItem = (item, slotId, idx) => {
        const attrs = `data-slot="${slotId}" data-idx="${idx}"`;
        if (item.type === 'char') {
          let cls = 'fe-char';
          if ('+-×÷=<>≥≤'.includes(item.value)) cls += ' fe-op';
          else if (/^[abcmnstxyz]$/.test(item.value)) {
            // Only italicize standalone algebra variables (not letters inside function names like sin/cos/exp)
            const slotObj = this.slotMap.get(slotId);
            const prev = slotObj && idx > 0 ? slotObj.items[idx - 1] : null;
            const next = slotObj && idx + 1 < slotObj.items.length ? slotObj.items[idx + 1] : null;
            const prevIsLower = prev && prev.type === 'char' && /^[a-z]$/.test(prev.value);
            const nextIsLower = next && next.type === 'char' && /^[a-z]$/.test(next.value);
            if (!prevIsLower && !nextIsLower) cls += ' fe-var';
          }
          return `<span class="${cls}" ${attrs}>${escapeHtml(item.value)}</span>`;
        }
        if (item.type === 'pow') {
          return `<span class="fe-node fe-pow" ${attrs}>${renderSlot(item.slots[0])}<sup class="fe-sup">${renderSlot(item.slots[1])}</sup></span>`;
        }
        if (item.type === 'sqrt') {
          return `<span class="fe-node fe-sqrt" ${attrs}><span class="fe-rad-sign">√</span><span class="fe-rad-body">${renderSlot(item.slots[0])}</span></span>`;
        }
        if (item.type === 'nthroot') {
          return `<span class="fe-node fe-nthroot" ${attrs}><sup class="fe-rad-idx">${renderSlot(item.slots[0])}</sup><span class="fe-rad-sign">√</span><span class="fe-rad-body">${renderSlot(item.slots[1])}</span></span>`;
        }
        if (item.type === 'frac') {
          return `<span class="fe-node fe-frac" ${attrs}><span class="fe-num">${renderSlot(item.slots[0])}</span><span class="fe-den">${renderSlot(item.slots[1])}</span></span>`;
        }
        if (item.type === 'mixedfrac') {
          return `<span class="fe-node fe-mixedfrac" ${attrs}><span class="fe-whole">${renderSlot(item.slots[0])}</span><span class="fe-frac"><span class="fe-num">${renderSlot(item.slots[1])}</span><span class="fe-den">${renderSlot(item.slots[2])}</span></span></span>`;
        }
        if (item.type === 'abs') {
          return `<span class="fe-node fe-abs" ${attrs}><span class="fe-bar">|</span>${renderSlot(item.slots[0])}<span class="fe-bar">|</span></span>`;
        }
        if (item.type === 'logbase') {
          return `<span class="fe-node fe-log" ${attrs}><span class="fe-fn">log</span><sub class="fe-sub">${renderSlot(item.slots[0])}</sub><span class="fe-paren">(</span>${renderSlot(item.slots[1])}<span class="fe-paren">)</span></span>`;
        }
        if (item.type === 'deriv') {
          return `<span class="fe-node fe-deriv" ${attrs}><span class="fe-paren">(</span>${renderSlot(item.slots[0])}<span class="fe-paren">)′</span></span>`;
        }
        return '';
      };

      if (this.lines.length === 1) {
        return `<div class="fe-single-line">${renderSlot(this.lines[0], true)}</div>`;
      }
      const rows = this.lines.map((line, i) =>
        `<div class="fe-line-row" data-line="${i}">${renderSlot(line, true)}</div>`
      ).join('');
      return `<div class="fe-system"><div class="fe-brace">{</div><div class="fe-lines">${rows}</div></div>`;
    }
  }

  root.FormulaEditor = FormulaEditor;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = FormulaEditor;
  }
})(typeof window !== 'undefined' ? window : globalThis);

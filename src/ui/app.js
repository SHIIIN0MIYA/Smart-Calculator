/**
 * App Controller - Connects FormulaEditor, CAS Engine, ModuleStore, and Animated UI.
 */
(function () {
  'use strict';

  const HISTORY_KEY = 'adv_calc_history_v1';
  const SETTINGS_KEY = 'adv_calc_settings_v1';
  const MAX_HISTORY = 30;

  // Obfuscated author signature payload (anti-tamper Easter Egg)
  const _d = (a) => String.fromCharCode(...a);
  const _SIG_K1 = [50, 48, 48, 54, 48, 53, 48, 54];
  const _SIG_K2 = [50, 48, 48, 54, 48, 52, 50, 53];
  const _SIG_NAME = [83, 104, 49, 110, 48, 109, 49, 121, 97];
  const _SIG_MAIL = [99, 114, 101, 115, 99, 101, 110, 116, 120, 64, 103, 109, 97, 105, 108, 46, 99, 111, 109];
  const _SIG_GH = [83, 72, 73, 73, 73, 78, 48, 77, 73, 89, 65];
  const _SIG_MARK = [48, 53, 183, 48, 54, 32, 215, 32, 48, 52, 183, 50, 53];

  const EXAMPLES = [
    {
      group: '拉普拉斯变换与微分方程',
      items: [
        { name: '阻尼振荡正变换', code: 'ℒ(e⁻²ᵗ·sin(3t))', build: (e) => {
          e.insertFn('ℒ'); e.insertTemplate('expBase', { base: 'e' }); e.insertText('-2t'); e.moveRight();
          e.insertChar('×'); e.insertFn('sin'); e.insertText('3t');
        }},
        { name: '二阶欠阻尼逆变换', code: 'ℒ⁻¹((2s+7)/(s²+4s+13))', build: (e) => {
          e.insertFn('ℒ⁻¹'); e.insertTemplate('frac'); e.insertText('2s+7'); e.moveRight();
          e.insertChar('s'); e.insertTemplate('pow2'); e.insertText('+4s+13');
        }},
        { name: '三阶部分分式逆变换', code: 'ℒ⁻¹(1/(s(s²+1)))', build: (e) => {
          e.insertFn('ℒ⁻¹'); e.insertTemplate('frac'); e.insertChar('1'); e.moveRight();
          e.insertText('s(s'); e.insertTemplate('pow2'); e.insertText('+1)');
        }},
        { name: '二阶阻尼振动初值问题', code: "y''+2y'+5y=0\ny(0)=1\ny'(0)=1", build: (e) => {
          e.insertText("y''+2y'+5y=0"); e.insertNewline(); e.insertText('y(0)=1'); e.insertNewline(); e.insertText("y'(0)=1");
        }},
        { name: '简谐共振微分方程', code: "y'' + 4y = sin(2x)", build: (e) => {
          e.insertText("y''+4y="); e.insertFn('sin'); e.insertText('2x');
        }},
        { name: '一阶线性初值问题', code: "y' + 2y = 4\ny(0) = 5", build: (e) => {
          e.insertText("y'+2y=4"); e.insertNewline(); e.insertText('y(0)=5');
        }}
      ]
    },
    {
      group: '高精度算术与分数',
      items: [
        { name: '消除浮点误差', code: '0.1 + 0.2', build: (e) => e.insertText('0.1+0.2') },
        { name: '大整数精确幂', code: '2^100', build: (e) => { e.insertText('2'); e.insertTemplate('powN'); e.insertText('100'); } },
        { name: '分式精确通分', code: '1/3 + 1/6', build: (e) => {
          e.insertTemplate('frac'); e.insertText('1'); e.moveRight(); e.insertText('3'); e.moveRight();
          e.insertChar('+');
          e.insertTemplate('frac'); e.insertText('1'); e.moveRight(); e.insertText('6'); e.moveRight();
        }},
        { name: '根式化简与50位精度', code: '√72', build: (e) => { e.insertTemplate('sqrt'); e.insertText('72'); } }
      ]
    },
    {
      group: '三角函数与对数',
      items: [
        { name: '特殊角精确三角值', code: 'sin(60°)', build: (e) => { e.insertFn('sin'); e.insertText('60°'); } },
        { name: '三角恒等计算', code: 'sin(30°)+cos(60°)', build: (e) => { e.insertFn('sin'); e.insertText('30°'); e.moveRight(); e.insertChar('+'); e.insertFn('cos'); e.insertText('60°'); } },
        { name: '任意底对数', code: 'log₂(8) + ln(e)', build: (e) => {
          e.insertTemplate('logbase'); e.insertText('2'); e.moveRight(); e.insertText('8'); e.moveRight();
          e.insertChar('+'); e.insertFn('ln'); e.insertChar('e');
        }},
        { name: '反三角求角', code: 'arcsin(0.5)', build: (e) => { e.insertFn('arcsin'); e.insertText('0.5'); } }
      ]
    },
    {
      group: '方程与方程组求解',
      items: [
        { name: '一元二次方程（无理根）', code: 'x² - 2x - 1 = 0', build: (e) => {
          e.insertChar('x'); e.insertTemplate('pow2'); e.insertText('-2x-1=0');
        }},
        { name: '二元一次方程组', code: '2x + y = 5\nx - y = 1', build: (e) => {
          e.insertText('2x+y=5'); e.insertNewline(); e.insertText('x-y=1');
        }},
        { name: '三元一次方程组', code: 'a+b+c=6\n2a-b+c=3\na+2b-c=2', build: (e) => {
          e.insertText('a+b+c=6'); e.insertNewline(); e.insertText('2a-b+c=3'); e.insertNewline(); e.insertText('a+2b-c=2');
        }},
        { name: '超越方程高精度求根', code: 'e^x = 10', build: (e) => {
          e.insertTemplate('expBase', { base: 'e' }); e.insertChar('x'); e.moveRight(); e.insertText('=10');
        }}
      ]
    },
    {
      group: '不等式与符号求导',
      items: [
        { name: '一元二次不等式', code: 'x² - 5x + 6 < 0', build: (e) => {
          e.insertChar('x'); e.insertTemplate('pow2'); e.insertText('-5x+6<0');
        }},
        { name: '不等式组求交集', code: '2x - 1 > 3\nx ≤ 7', build: (e) => {
          e.insertText('2x-1>3'); e.insertNewline(); e.insertText('x≤7');
        }},
        { name: '多项式求导', code: "(x³ + 2x² - 5x)'", build: (e) => {
          e.insertTemplate('deriv'); e.insertChar('x'); e.insertTemplate('pow3');
          e.insertText('+2x'); e.insertTemplate('pow2'); e.insertText('-5x');
        }},
        { name: '复合函数链式求导', code: "(sin(2x))'", build: (e) => {
          e.insertTemplate('deriv'); e.insertFn('sin'); e.insertText('2x');
        }}
      ]
    }
  ];

  const PRECISION_STEPS = [15, 30, 50, 80];

  class CalculatorApp {
    constructor() {
      this.editor = new window.FormulaEditor();
      this.store = new window.ModuleRegistry.ModuleStore();
      this.currentPage = 0;
      this.editMode = false;
      this.justCalculated = false;
      this.clearAnimTimer = null;
      this.lastResultObj = null;
      this.sciMode = false;
      this.lastAnswer = '';
      this.settings = this.loadSettings();
      this.history = this.loadHistory();
      this.activePopover = null;
      this.pickerTarget = null;
      this.pickerCategory = 'power_root';
      this.previewTimer = null;
      this.dragSourceIdx = null;

      this.cacheDOM();
      this.applyTheme();
      this.applyFXSettings();
      this.updateSettingPills();
      this.bindEvents();
      this.renderFormula();
      this.renderEditPresets();
      this.renderPageTabs();
      this.renderKeypad();
    }

    cacheDOM() {
      this.el = {
        shell: document.getElementById('calcShell'),
        formulaBox: document.getElementById('formulaBox'),
        formulaContent: document.getElementById('formulaContent'),
        formulaPlaceholder: document.getElementById('formulaPlaceholder'),
        livePreview: document.getElementById('livePreview'),
        resultArea: document.getElementById('resultArea'),
        keypadContainer: document.getElementById('keypadContainer'),
        keypadGrid: document.getElementById('keypadGrid'),
        pageTabs: document.getElementById('pageTabs'),
        editBanner: document.getElementById('editBanner'),
        tabTrashZone: document.getElementById('tabTrashZone'),
        presetStrip: document.getElementById('presetStrip'),
        btnSwitchPage: document.getElementById('btnSwitchPage'),
        btnNewline: document.getElementById('btnNewline'),
        btnLeft: document.getElementById('btnLeft'),
        btnRight: document.getElementById('btnRight'),
        btnCalc: document.getElementById('btnCalc'),
        btnSettings: document.getElementById('btnSettings'),
        btnHistory: document.getElementById('btnHistory'),
        btnExamples: document.getElementById('btnExamples'),
        btnUndo: document.getElementById('btnUndo'),
        btnClearFormula: document.getElementById('btnClearFormula'),
        btnEditMode: document.getElementById('btnEditMode'),
        btnAngle: document.getElementById('btnAngle'),
        btnPrec: document.getElementById('btnPrec'),
        btnFillNumPad: document.getElementById('btnFillNumPad'),
        btnAddPage: document.getElementById('btnAddPage'),
        btnExportLayout: document.getElementById('btnExportLayout'),
        btnImportLayout: document.getElementById('btnImportLayout'),
        btnResetLayout: document.getElementById('btnResetLayout'),
        importFileInput: document.getElementById('importFileInput'),
        modalBackdrop: document.getElementById('modalBackdrop'),
        sheetTitle: document.getElementById('sheetTitle'),
        sheetActions: document.getElementById('sheetActions'),
        sheetBody: document.getElementById('sheetBody'),
        btnCloseSheet: document.getElementById('btnCloseSheet'),
        toast: document.getElementById('toast')
      };
    }

    loadSettings() {
      const defaults = {
        angleMode: 'DEG',
        displayDigits: 50,
        theme: 'light',
        ambient: true,
        acBlocks: true,
        preferDecimal: false
      };
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) return { ...defaults, ...JSON.parse(raw) };
      } catch (_) {}
      return defaults;
    }

    saveSettings() {
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (_) {}
    }

    loadHistory() {
      try {
        const raw = localStorage.getItem(HISTORY_KEY);
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            if (arr.length > MAX_HISTORY) {
              const trimmed = arr.slice(0, MAX_HISTORY);
              try { localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed)); } catch (_) {}
              return trimmed;
            }
            return arr;
          }
        }
      } catch (_) {}
      return [];
    }

    saveHistory() {
      if (this.history.length > MAX_HISTORY) {
        this.history.length = MAX_HISTORY;
      }
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(this.history));
      } catch (_) {
        // Storage quota safeguard: trim oldest half and retry once
        this.history.length = Math.min(this.history.length, Math.floor(MAX_HISTORY / 2));
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(this.history)); } catch (__) {}
      }
    }

    showToast(msg, action = null) {
      const t = this.el.toast;
      clearTimeout(this._toastTimer);
      if (action && action.label && typeof action.onClick === 'function') {
        t.classList.add('has-action');
        t.innerHTML = `<span class="toast-msg">${this.esc(msg)}</span><button type="button" class="toast-action-btn">${this.esc(action.label)}</button>`;
        const actBtn = t.querySelector('.toast-action-btn');
        actBtn.addEventListener('click', () => {
          clearTimeout(this._toastTimer);
          t.classList.remove('show', 'has-action');
          action.onClick();
        });
        t.classList.add('show');
        this._toastTimer = setTimeout(() => t.classList.remove('show', 'has-action'), 4500);
      } else {
        t.classList.remove('has-action');
        t.textContent = msg;
        t.classList.add('show');
        this._toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
      }
    }

    // Crisp subtle haptic feedback (level 0: light key tap, level 1: confirm/pop/swap)
    haptic(level = 0) {
      if (window.AndroidBridge && typeof window.AndroidBridge.haptic === 'function') {
        try { window.AndroidBridge.haptic(level); return; } catch (_) {}
      }
      if (navigator && typeof navigator.vibrate === 'function') {
        try { navigator.vibrate(level >= 1 ? 14 : 8); } catch (_) {}
      }
    }

    applyTheme() {
      const meta = window.getThemeMeta ? window.getThemeMeta(this.settings.theme) : { id: this.settings.theme, dark: this.settings.theme === 'dark' };
      document.documentElement.setAttribute('data-theme', meta.id);
      if (window.AndroidBridge && typeof window.AndroidBridge.setDarkTheme === 'function') {
        try { window.AndroidBridge.setDarkTheme(!!meta.dark); } catch (_) {}
      }
    }

    applyFXSettings() {
      document.body.classList.toggle('fx-ambient', !!this.settings.ambient);
    }

    updateSettingPills() {
      this.el.btnAngle.textContent = this.settings.angleMode === 'DEG' ? 'DEG' : 'RAD';
      this.el.btnAngle.title = this.settings.angleMode === 'DEG' ? '当前角度制 (DEG)，点击切至弧度制' : '当前弧度制 (RAD)，点击切至角度制';
      this.el.btnPrec.textContent = `${this.settings.displayDigits}位`;
    }

    // =========================================================================
    // Event Bindings
    // =========================================================================
    bindEvents() {
      // Bottom fixed action bar (instant haptic on pointerdown for zero-latency feel)
      this.el.btnSwitchPage.addEventListener('pointerdown', () => this.haptic(0));
      this.el.btnNewline.addEventListener('pointerdown', () => this.haptic(0));
      this.el.btnLeft.addEventListener('pointerdown', () => this.haptic(0));
      this.el.btnRight.addEventListener('pointerdown', () => this.haptic(0));
      this.el.btnCalc.addEventListener('pointerdown', () => this.haptic(1));

      this.el.btnSwitchPage.addEventListener('click', (e) => {
        this.spawnRipple(e.currentTarget, e);
        this.cyclePage();
      });
      this.el.btnNewline.addEventListener('click', (e) => {
        this.spawnRipple(e.currentTarget, e);
        this.setJustCalculated(false);
        this.editor.recordUndo();
        this.editor.insertNewline();
        this.onFormulaChanged();
      });
      this.el.btnLeft.addEventListener('click', (e) => {
        this.spawnRipple(e.currentTarget, e);
        this.setJustCalculated(false);
        this.editor.moveLeft();
        this.renderFormula();
      });
      this.el.btnRight.addEventListener('click', (e) => {
        this.spawnRipple(e.currentTarget, e);
        this.setJustCalculated(false);
        this.editor.moveRight();
        this.renderFormula();
      });
      this.el.btnCalc.addEventListener('click', (e) => {
        this.spawnRipple(e.currentTarget, e);
        this.evaluateNow();
      });

      // Click anywhere in formula box to place caret (exits Smart AC -> restores ⌫)
      this.el.formulaBox.addEventListener('click', (e) => {
        this.setJustCalculated(false);
        const target = e.target.closest('[data-slot]');
        if (!target) {
          const lastLine = this.editor.lines[this.editor.lines.length - 1];
          this.editor.setCursor(lastLine.id, lastLine.items.length);
          this.renderFormula();
          return;
        }
        const slotId = target.dataset.slot;
        if (target.dataset.idx !== undefined) {
          const idx = parseInt(target.dataset.idx, 10);
          const rect = target.getBoundingClientRect();
          const after = (e.clientX - rect.left) > rect.width / 2;
          this.editor.setCursor(slotId, after ? idx + 1 : idx);
        } else {
          const slot = this.editor.slotMap.get(slotId);
          this.editor.setCursor(slotId, slot ? slot.items.length : 0);
        }
        this.renderFormula();
      });

      // Header & Pill actions
      this.el.btnSettings.addEventListener('click', () => {
        this.haptic(0);
        this.openSettingsSheet('theme');
      });

      this.el.btnAngle.addEventListener('click', () => {
        this.settings.angleMode = this.settings.angleMode === 'DEG' ? 'RAD' : 'DEG';
        this.saveSettings();
        this.updateSettingPills();
        this.schedulePreview();
        this.showToast(this.settings.angleMode === 'DEG' ? '已切换为角度制 (DEG)' : '已切换为弧度制 (RAD)');
      });

      this.el.btnPrec.addEventListener('click', () => {
        const idx = PRECISION_STEPS.indexOf(this.settings.displayDigits);
        this.settings.displayDigits = PRECISION_STEPS[(idx + 1) % PRECISION_STEPS.length];
        this.saveSettings();
        this.updateSettingPills();
        this.showToast(`高精度显示已设为 ${this.settings.displayDigits} 位有效数字`);
        if (!this.editor.isEmpty() && this.el.resultArea.children.length > 0) {
          this.evaluateNow(false);
        }
      });

      this.el.btnEditMode.addEventListener('click', () => this.toggleEditMode());
      this.el.btnHistory.addEventListener('click', () => this.openHistorySheet());
      this.el.btnExamples.addEventListener('click', () => this.openExamplesSheet());
      if (this.el.btnUndo) {
        this.el.btnUndo.addEventListener('click', () => {
          this.haptic(0);
          this.performUndo();
        });
      }
      this.el.btnClearFormula.addEventListener('click', () => {
        this.haptic(1);
        this.clearAll();
      });

      // Edit banner actions
      this.el.btnFillNumPad.addEventListener('click', () => {
        const page = this.store.layout.pages[this.currentPage];
        if (!page) return;
        if (this.currentPage > 0 && page.hasNumericCore) {
          this.store.clearNumericCore(this.currentPage);
          this.renderEditPresets();
          this.renderKeypad();
          this.updateFillNumPadBtn();
          this.showToast(`已移除「${page.name}」的数字键盘锁定`);
        } else {
          this.store.fillNumericAndOps(this.currentPage);
          this.renderEditPresets();
          this.renderKeypad();
          this.updateFillNumPadBtn();
          this.showToast(`已在「${page.name}」一键填好数字键盘与基础运算符号`);
        }
      });

      // Allow horizontal mouse wheel scrolling on preset strip
      this.el.presetStrip.addEventListener('wheel', (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          this.el.presetStrip.scrollLeft += e.deltaY;
        }
      }, { passive: false });

      this.el.btnAddPage.addEventListener('click', () => {
        this.openAddPageSheet();
      });

      this.el.btnResetLayout.addEventListener('click', () => {
        this.store.resetDefault();
        if (this.currentPage >= this.store.layout.pages.length) this.currentPage = 0;
        this.renderEditPresets();
        this.renderPageTabs();
        this.renderKeypad();
        this.updateFillNumPadBtn();
        this.showToast('已恢复默认原版按键布局');
      });

      this.el.btnExportLayout.addEventListener('click', () => {
        this.openExportSheet();
      });

      this.el.btnImportLayout.addEventListener('click', () => {
        this.openImportSheet();
      });
      this.el.importFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            this.store.importJSON(reader.result);
            this.currentPage = 0;
            this.renderEditPresets();
            this.renderPageTabs();
            this.renderKeypad();
            this.updateFillNumPadBtn();
            this.closeSheet();
            this.showToast('已成功导入自定义模块布局');
          } catch (err) {
            this.showToast('导入失败：' + err.message);
          }
        };
        reader.readAsText(file);
        e.target.value = '';
      });

      // Modal dismiss
      this.el.btnCloseSheet.addEventListener('click', () => this.closeSheet());
      this.el.modalBackdrop.addEventListener('click', (e) => {
        if (e.target === this.el.modalBackdrop) this.closeSheet();
      });

      // Dismiss floating variant popover on outside click
      document.addEventListener('pointerdown', (e) => {
        if (this.activePopover && !this.activePopover.contains(e.target)) {
          this.closeVariantPopover();
        }
      });

      // Physical keyboard & clipboard paste support
      document.addEventListener('keydown', (e) => this.handleKeyDown(e));
      document.addEventListener('paste', (e) => this.handlePaste(e));
    }

    copyText(text, fallbackLabel = '') {
      if (window.AndroidBridge && typeof window.AndroidBridge.copyToClipboard === 'function') {
        try {
          window.AndroidBridge.copyToClipboard(text);
          this.showToast('已复制到剪贴板');
          return;
        } catch (_) {}
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(() => {
          this.showToast('已复制到剪贴板');
        }).catch(() => this._fallbackExecCopy(text, fallbackLabel));
        return;
      }
      this._fallbackExecCopy(text, fallbackLabel);
    }

    _fallbackExecCopy(text, fallbackLabel = '') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        if (ok) {
          this.showToast('已复制到剪贴板');
          return;
        }
      } catch (_) {}
      this.showToast('结果：' + (fallbackLabel || text));
    }

    performUndo() {
      if (this.clearAnimTimer) this._finishClearImmediately(false);
      if (this.editor.undo()) {
        this.setJustCalculated(false);
        this.onFormulaChanged();
        this.showToast('已撤销');
      }
    }

    performRedo() {
      if (this.clearAnimTimer) this._finishClearImmediately(false);
      if (this.editor.redo()) {
        this.setJustCalculated(false);
        this.onFormulaChanged();
        this.showToast('已重做');
      }
    }

    handlePaste(e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (this.el.modalBackdrop.classList.contains('open')) return;
      const raw = (e.clipboardData || window.clipboardData)?.getData('text');
      if (!raw) return;
      const cleaned = raw
        .replace(/\r\n?/g, '\n')
        .replace(/×|\*/g, '×')
        .replace(/÷/g, '÷')
        .replace(/−|–/g, '-')
        .replace(/[^\da-zA-Z.+\-×÷/^=<>≥≤()\[\]{},!%|°πφ√′'\n\s]/g, '')
        .replace(/[ \t]+/g, '')
        .trim();
      if (!cleaned) return;
      e.preventDefault();
      this.setJustCalculated(false);
      this.editor.recordUndo();
      this.editor.insertText(cleaned);
      this.onFormulaChanged();
      this.showToast('已粘贴数学公式');
    }

    handleKeyDown(e) {
      // Don't hijack typing inside inputs or modals
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (this._eggBackdrop && this._eggBackdrop.classList.contains('open')) {
        if (e.key === 'Escape') this.closeAuthorEgg();
        return;
      }
      if (this.el.modalBackdrop.classList.contains('open')) {
        if (e.key === 'Escape') this.closeSheet();
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'z') {
          e.preventDefault();
          if (e.shiftKey) this.performRedo();
          else this.performUndo();
          return;
        }
        if (lower === 'y') {
          e.preventDefault();
          this.performRedo();
          return;
        }
        return;
      }
      if (e.altKey) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
          document.activeElement.blur();
        }
        if (e.shiftKey) {
          this.setJustCalculated(false);
          this.editor.recordUndo();
          this.editor.insertNewline();
          this.onFormulaChanged();
        } else {
          this.evaluateNow();
        }
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        this.setJustCalculated(false);
        if (!this.editor.isEmpty()) this.editor.recordUndo();
        this.editor.backspace();
        this.onFormulaChanged();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (this.editMode) this.toggleEditMode();
        else this.clearAll();
        return;
      }
      if (e.key === 'ArrowLeft') { e.preventDefault(); this.setJustCalculated(false); this.editor.moveLeft(); this.renderFormula(); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); this.setJustCalculated(false); this.editor.moveRight(); this.renderFormula(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); this.setJustCalculated(false); if (this.editor.moveUp()) this.renderFormula(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); this.setJustCalculated(false); if (this.editor.moveDown()) this.renderFormula(); return; }

      if (e.key === '^') { e.preventDefault(); this.setJustCalculated(false); this.editor.recordUndo(); this.editor.insertTemplate('powN'); this.onFormulaChanged(); return; }
      if (e.key === '/') { e.preventDefault(); this.setJustCalculated(false); this.editor.recordUndo(); this.editor.insertChar('÷'); this.onFormulaChanged(); return; }
      if (e.key === '*') { e.preventDefault(); this.setJustCalculated(false); this.editor.recordUndo(); this.editor.insertChar('×'); this.onFormulaChanged(); return; }

      if (/^[0-9a-zA-Z.+\-=()\[\]{}<>,!%|]$/.test(e.key)) {
        e.preventDefault();
        this.setJustCalculated(false);
        this.editor.recordUndo();
        this.editor.insertChar(e.key);
        this.onFormulaChanged();
      }
    }

    // =========================================================================
    // Ripple & Animation Helpers
    // =========================================================================
    spawnRipple(btn, event) {
      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const x = (event ? event.clientX - rect.left : rect.width / 2) - size / 2;
      const y = (event ? event.clientY - rect.top : rect.height / 2) - size / 2;
      const wave = document.createElement('span');
      wave.className = 'key-ripple';
      wave.style.width = wave.style.height = size + 'px';
      wave.style.left = x + 'px';
      wave.style.top = y + 'px';
      btn.appendChild(wave);
      setTimeout(() => wave.remove(), 460);
    }

    // =========================================================================
    // Formula Rendering & Calculation
    // =========================================================================
    onFormulaChanged() {
      this.renderFormula();
      this.schedulePreview();
    }

    renderFormula() {
      const empty = this.editor.isEmpty();
      this.el.formulaPlaceholder.style.display = empty ? 'block' : 'none';
      this.el.formulaContent.innerHTML = empty ? '<span class="fe-caret"></span>' : this.editor.renderHtml(true);
      const hasContent = !empty || this.el.resultArea.children.length > 0;
      this.el.btnClearFormula.classList.toggle('visible', hasContent);
      if (this.el.btnUndo) {
        this.el.btnUndo.classList.toggle('visible', this.editor.canUndo());
      }
      // Scroll caret smoothly into view
      const caret = this.el.formulaContent.querySelector('.fe-caret');
      if (caret) {
        caret.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }

    schedulePreview() {
      clearTimeout(this.previewTimer);
      if (this.editor.isEmpty()) {
        this.el.livePreview.textContent = '';
        return;
      }
      this.previewTimer = setTimeout(() => {
        try {
          const expr = this.editor.toExprString();
          if (!expr.trim() || expr.includes('\n') || /[=<>]/.test(expr)) {
            this.el.livePreview.textContent = '';
            return;
          }
          const res = window.CAS.calculate(expr, {
            displayDigits: Math.min(this.settings.displayDigits, 18),
            angleMode: this.settings.angleMode
          });
          if (res && res.exactText) {
            this.el.livePreview.textContent = '= ' + res.exactText;
          }
        } catch (_) {
          this.el.livePreview.textContent = '';
        }
      }, 90);
    }

    _finishClearImmediately(withPlaceholderReveal = false) {
      if (this.clearAnimTimer) {
        clearTimeout(this.clearAnimTimer);
        this.clearAnimTimer = null;
      }
      this.el.formulaContent.classList.remove('ac-blocks-active');

      this.justCalculated = false;
      this.lastResultObj = null;
      this.sciMode = false;
      this.editor.clear();
      this.el.resultArea.innerHTML = '';
      this.syncSmartAC(true);
      this.onFormulaChanged();

      if (withPlaceholderReveal) {
        this.el.formulaPlaceholder.classList.remove('placeholder-reveal');
        void this.el.formulaPlaceholder.offsetWidth;
        this.el.formulaPlaceholder.classList.add('placeholder-reveal');
      }
    }

    clearAll(animated = true) {
      const enabled = this.settings.acBlocks !== false;
      const hasContent = !this.editor.isEmpty() || this.el.resultArea.children.length > 0;
      if (!this.editor.isEmpty()) {
        this.editor.recordUndo();
      }
      if (!animated || !enabled || !hasContent) {
        this._finishClearImmediately(false);
        return;
      }
      if (this.clearAnimTimer) {
        this._finishClearImmediately(false);
        return;
      }

      // Immediately flip AC back to ⌫ with spring 3D animation
      this.justCalculated = false;
      this.syncSmartAC(true);

      const fEl = this.el.formulaContent;
      fEl.classList.add('ac-blocks-active');

      // Collect EVERY atomic symbol inside fractions, radicals, powers, abs, logs, systems!
      const atoms = Array.from(fEl.querySelectorAll(
        '.fe-char, .fe-rad-sign, .fe-bar, .fe-fn, .fe-paren, .fe-placeholder, .fe-brace'
      ));

      // Sort atoms left-to-right by actual visual screen X position (so numerator & denominator cascade smoothly together!)
      const measured = atoms.map((node) => ({
        node,
        x: node.getBoundingClientRect().left
      })).sort((a, b) => a.x - b.x);

      let maxDelay = 0;
      const count = measured.length;
      const step = count > 1 ? Math.min(28, 300 / count) : 0;

      measured.forEach(({ node }, idx) => {
        const delay = Math.round(idx * step);
        maxDelay = Math.max(maxDelay, delay);
        const driftX = ((idx % 3) - 1) * 5;
        const driftY = -36 - (idx % 4) * 7;
        node.style.setProperty('--blk-delay', delay + 'ms');
        node.style.setProperty('--blk-dx', driftX + 'px');
        node.style.setProperty('--blk-dy', driftY + 'px');
        node.classList.add('ac-block-chip');
      });

      // Stagger-dissolve result card inner blocks smoothly too
      const resCard = this.el.resultArea.querySelector('.result-card');
      if (resCard) {
        resCard.classList.add('ac-card-dissolving');
        const rows = resCard.querySelectorAll('.res-header, .res-exact, .res-decimal, .res-steps');
        rows.forEach((row, i) => {
          const d = 55 + i * 75;
          maxDelay = Math.max(maxDelay, d);
          row.style.setProperty('--blk-delay', d + 'ms');
          row.classList.add('ac-res-block');
        });
      }

      // Smooth, unhurried duration (~720-840ms total, instantly interruptible if user starts typing!)
      const totalDuration = Math.min(860, maxDelay + 560);
      this.clearAnimTimer = setTimeout(() => {
        this._finishClearImmediately(true);
      }, totalDuration);
    }

    setJustCalculated(flag) {
      if (this.clearAnimTimer) {
        // User started typing mid-clear animation -> finalize clear instantly so zero keystrokes are lost!
        this._finishClearImmediately(false);
      }
      if (this.justCalculated === flag) return;
      this.justCalculated = flag;
      this.syncSmartAC(true);
    }

    syncSmartAC(animateRestore = false) {
      const bsMod = this.store.getModule('backspace');
      const btns = this.el.keypadGrid.querySelectorAll('.key-btn[data-mod-id="backspace"]');
      btns.forEach(btn => {
        const wasSmartAC = btn.classList.contains('is-smart-ac');
        if (this.justCalculated && !this.editMode) {
          btn.classList.remove('ac-restore-anim');
          btn.classList.add('is-smart-ac');
          btn.title = '一键全部清空 AC（点击公式栏可切回退格 ⌫）';
          btn.innerHTML = 'AC<span class="key-edit-dot"></span>';
        } else {
          btn.classList.remove('is-smart-ac');
          btn.title = this.editMode ? `${bsMod.name}（点击替换 / 拖拽换位）` : bsMod.name;
          btn.innerHTML = (bsMod.html || '') + '<span class="key-edit-dot"></span>';
          if (animateRestore && wasSmartAC && this.settings.acBlocks !== false) {
            btn.classList.remove('ac-restore-anim');
            void btn.offsetWidth;
            btn.classList.add('ac-restore-anim');
          }
        }
      });
    }

    evaluateNow(recordHistory = true) {
      const expr = this.editor.toExprString();
      if (!expr.trim()) {
        this.showToast('请先输入数学公式');
        return;
      }
      if (this.editor.hasEmptyPlaceholder()) {
        this.renderErrorCard('公式中还有未填写的虚线占位框 □，请先填写内容或按退格删除');
        return;
      }

      try {
        const res = window.CAS.calculate(expr, {
          displayDigits: this.settings.displayDigits,
          angleMode: this.settings.angleMode
        });
        this.lastResultObj = res;
        this.sciMode = false;
        this.renderResultCard(res);
        this.setJustCalculated(true);
        this.el.btnClearFormula.classList.add('visible');
        this.lastAnswer = this._extractAnsValue(res);
        this.el.livePreview.textContent = '';

        // Check hidden author signature trigger without interfering with normal calculation
        const normalizedRaw = expr.replace(/\s+/g, '');
        if (normalizedRaw.includes(_d(_SIG_K1)) && normalizedRaw.includes(_d(_SIG_K2))) {
          this.openAuthorEgg();
        }

        if (recordHistory) {
          const entry = {
            id: Date.now(),
            display: this.editor.toDisplayString().slice(0, 200),
            expr: expr.slice(0, 400),
            state: this.editor.exportState(),
            exactText: String(res.exactText || '').slice(0, 240),
            decimalText: String(res.decimalText || '').slice(0, 240),
            kind: res.kind,
            time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
          };
          // Deduplicate consecutive identical formula, keep strictly <= MAX_HISTORY (30)
          if (this.history.length > 0 && this.history[0].expr === entry.expr) {
            this.history[0] = entry;
          } else {
            this.history.unshift(entry);
            if (this.history.length > MAX_HISTORY) {
              this.history.length = MAX_HISTORY;
            }
          }
          this.saveHistory();
        }
      } catch (err) {
        this.renderErrorCard(err.message || '公式解析或计算出错');
      }
    }

    _formatSciHtml(str) {
      return this.esc(str)
        .replace(/-/g, '−')
        .replace(/× 10\^(-?\d+)/g, '× 10<sup class="m-sup">$1</sup>');
    }

    _convertLineNumsToSci(text) {
      const digits = this.settings.displayDigits;
      return String(text).replace(/-?\d+(?:\.\d+)?(?: × 10\^-?\d+)?/g, (token) => {
        try {
          const clean = token.replace(/\s*×\s*10\^/, 'e');
          return window.BigDec.from(clean).formatScientific(digits);
        } catch (_) {
          return token;
        }
      });
    }

    _extractAnsValue(res) {
      if (!res) return '';
      if (res.kind === 'numeric' && res.decimalText) {
        return res.decimalText;
      }
      if (res.kind === 'equation' && Array.isArray(res.roots) && res.roots.length > 0 && res.roots[0].decimal) {
        return res.roots[0].decimal;
      }
      if (['laplace', 'ilaplace', 'ode'].includes(res.kind) && res.exactText) {
        return res.exactText.replace(/^[a-zA-Z]+\([a-zA-Z]+\)\s*=\s*/, '');
      }
      if (res.decimalText && !res.decimalText.includes('\n') && !res.decimalText.includes('：')) {
        return res.decimalText.replace(/^[a-zA-Z][₀-₉\d]*\s*[=≈]\s*/, '');
      }
      return res.exactText || '';
    }

    renderResultCard(res) {
      const kindLabels = {
        numeric: `高精度结果 (${this.settings.displayDigits}位)`,
        equation: '方程求解结果',
        system: '方程组精确解',
        inequality: '不等式解集',
        derivative: '符号求导结果',
        symbolic: '符号化简结果',
        laplace: '拉普拉斯变换 F(s)',
        ilaplace: '拉普拉斯逆变换 f(t)',
        ode: '微分方程解析解',
        boolean: '真值判定',
        multi: '多行计算结果'
      };
      const badge = kindLabels[res.kind] || '计算结果';

      // Determine if scientific notation toggle or S<=>D toggle applies
      const canSci = !!(res.value || (res.decimalText && /\d/.test(res.decimalText) && !['symbolic', 'derivative', 'inequality', 'laplace', 'ilaplace', 'ode'].includes(res.kind)));
      const canSD = res.kind === 'numeric' && !!res.decimalText && res.decimalText !== res.exactText;

      let displayExactText = res.exactText;
      let displayExactHtml = res.exactHtml || this.esc(res.exactText);
      let displayDecText = res.decimalText;
      let displayDecHtml = null;

      if (this.sciMode && canSci) {
        if (res.value) {
          const sciStr = res.value.formatScientific(this.settings.displayDigits);
          if (res.decimalText === res.exactText) {
            displayExactText = sciStr;
            displayExactHtml = this._formatSciHtml(sciStr);
            displayDecText = sciStr;
          } else {
            displayDecText = sciStr;
            displayDecHtml = this._formatSciHtml(sciStr);
          }
        } else if (res.decimalText) {
          displayDecText = this._convertLineNumsToSci(res.decimalText);
          displayDecHtml = this._formatSciHtml(displayDecText);
        }
      }

      // S<=>D preference: swap primary & secondary display for numeric symbolic results (e.g., 3/10 <-> 0.3)
      if (canSD && this.settings.preferDecimal) {
        const tmpText = displayExactText;
        const tmpHtml = displayExactHtml;
        displayExactText = displayDecText;
        displayExactHtml = displayDecHtml || this._formatSciHtml(displayDecText);
        displayDecText = tmpText;
        displayDecHtml = tmpHtml;
      }

      const showDec = displayDecText && displayDecText !== displayExactText;
      const stepsHtml = (res.steps && res.steps.length > 0)
        ? `<div class="res-steps">${res.steps.map(s => `<div class="res-step-item"><span class="res-step-dot">·</span><span>${this.esc(s)}</span></div>`).join('')}</div>`
        : '';

      this.el.resultArea.innerHTML = `
        <div class="result-card">
          <div class="res-header">
            <span class="res-badge">${badge}</span>
            <div class="res-actions">
              ${canSD ? `<button class="res-mini-btn ${this.settings.preferDecimal ? 'active' : ''}" id="btnSDToggle" title="切换精确符号 / 小数主显示">S⇔D</button>` : ''}
              ${canSci ? `<button class="res-mini-btn ${this.sciMode ? 'active' : ''}" id="btnSciToggle" title="切换常规显示 / 科学计数法">科学计数</button>` : ''}
              <button class="res-mini-btn" id="btnCopyRes">复制结果</button>
              <button class="res-mini-btn" id="btnUseAns">代入继续算</button>
            </div>
          </div>
          <div class="res-exact">${displayExactHtml}</div>
          ${showDec ? `<div class="res-decimal">${displayDecHtml || this.esc(displayDecText)}</div>` : ''}
          ${stepsHtml}
        </div>
      `;

      const sdBtn = document.getElementById('btnSDToggle');
      if (sdBtn) {
        sdBtn.addEventListener('click', () => {
          this.haptic(0);
          this.settings.preferDecimal = !this.settings.preferDecimal;
          this.saveSettings();
          this.renderResultCard(res);
        });
      }

      const sciBtn = document.getElementById('btnSciToggle');
      if (sciBtn) {
        sciBtn.addEventListener('click', () => {
          this.haptic(0);
          this.sciMode = !this.sciMode;
          this.renderResultCard(res);
        });
      }

      const copyBtn = document.getElementById('btnCopyRes');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          const text = showDec ? `${displayExactText}\n${displayDecText}` : displayExactText;
          this.copyText(text, displayExactText);
        });
      }
      const useBtn = document.getElementById('btnUseAns');
      if (useBtn) {
        useBtn.addEventListener('click', () => {
          this.setJustCalculated(false);
          this.editor.recordUndo();
          this.editor.clear();
          this.editor.insertText(this.lastAnswer || res.exactText);
          this.onFormulaChanged();
        });
      }
    }

    renderErrorCard(msg) {
      this.el.resultArea.innerHTML = `
        <div class="result-card is-error">
          <div class="res-header">
            <span class="res-badge">输入提示</span>
          </div>
          <div style="font-size:14px;color:var(--danger);line-height:1.5">${this.esc(msg)}</div>
        </div>
      `;
    }

    esc(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // =========================================================================
    // Keypad Rendering, Page Switching & Long-Press Variants
    // =========================================================================
    cyclePage() {
      const total = this.store.layout.pages.length;
      const next = (this.currentPage + 1) % total;
      this.switchToPage(next, next > this.currentPage ? 'left' : 'right');
    }

    switchToPage(pageIdx, dir = 'left') {
      this.closeVariantPopover();
      this.currentPage = pageIdx;
      this.renderPageTabs();
      this.renderKeypad(dir);
      this.renderEditPresets();
      this.updateFillNumPadBtn();
    }

    updateFillNumPadBtn() {
      const btn = this.el.btnFillNumPad;
      if (!btn) return;
      const page = this.store.layout.pages[this.currentPage];
      if (!page) return;
      if (this.currentPage === 0) {
        btn.textContent = '⊞ 补全运算';
        btn.title = '一键复位标准数字键盘与右侧基础运算符号(+-×÷⌫)';
      } else if (page.hasNumericCore) {
        btn.textContent = '⊘ 移除数字';
        btn.title = '移除当前页的数字键盘锁定并清空数字区';
      } else {
        btn.textContent = '⊞ 填数字键盘';
        btn.title = '一键填入数字键盘(0-9.=)与基础运算符号(+-×÷⌫)，保留周围自定义符号';
      }
    }

    renderPageTabs() {
      const pages = this.store.layout.pages;
      this.el.pageTabs.classList.add('visible');
      this.el.pageTabs.innerHTML = pages.map((p, idx) => {
        const isCustom = idx >= 2;
        const cls = `page-tab-btn${idx === this.currentPage ? ' active' : ''}${isCustom && this.editMode ? ' is-custom-editable' : ''}`;
        return `<button type="button" class="${cls}" data-pidx="${idx}"><span class="tab-label">${this.esc(p.name)}</span></button>`;
      }).join('');

      this.el.pageTabs.querySelectorAll('.page-tab-btn').forEach(btn => {
        const idx = parseInt(btn.dataset.pidx, 10);
        if (idx >= 2 && this.editMode) {
          this.bindCustomTabDrag(btn, idx);
        } else {
          btn.addEventListener('click', () => {
            if (idx !== this.currentPage) {
              this.haptic(0);
              this.switchToPage(idx, idx > this.currentPage ? 'left' : 'right');
            }
          });
        }
      });

      // Update bottom-left switch button label ("更多" on numeric page, "数字" on others)
      const nextIdx = (this.currentPage + 1) % pages.length;
      this.el.btnSwitchPage.textContent = pages.length === 2
        ? (this.currentPage === 0 ? '更多' : '数字')
        : pages[nextIdx].name;
    }

    // 5A: Zero-accidental-delete custom tab interaction:
    // - Tap inactive tab -> switch; Tap already-active custom tab (or double-click) -> inline rename
    // - Long-press (touch ~240ms) or drag (mouse >8px) -> floating ghost pill + drag-to-reorder OR drag into red trash zone to delete (with 4.5s Undo Toast!)
    bindCustomTabDrag(btn, idx) {
      let pressTimer = null;
      let dragging = false;
      let suppressedClick = false;
      let startX = 0, startY = 0;
      let ghost = null;
      let overTrash = false;
      let dropTargetIdx = idx;

      const clearHoverStyles = () => {
        this.el.pageTabs.querySelectorAll('.drag-over-tab').forEach(el => el.classList.remove('drag-over-tab'));
        if (this.el.tabTrashZone) this.el.tabTrashZone.classList.remove('active-hover');
      };

      const startDrag = (clientX, clientY) => {
        if (dragging) return;
        dragging = true;
        suppressedClick = true;
        this.haptic(1);
        btn.classList.add('is-dragging');
        if (this.el.tabTrashZone) {
          this.el.tabTrashZone.classList.add('visible');
          this.el.tabTrashZone.setAttribute('aria-hidden', 'false');
        }
        ghost = document.createElement('div');
        ghost.className = 'tab-drag-ghost';
        ghost.textContent = this.store.layout.pages[idx] ? this.store.layout.pages[idx].name : '';
        ghost.style.left = clientX + 'px';
        ghost.style.top = clientY + 'px';
        document.body.appendChild(ghost);
      };

      const updateDrag = (clientX, clientY) => {
        if (!dragging || !ghost) return;
        ghost.style.left = clientX + 'px';
        ghost.style.top = clientY + 'px';

        // Check trash zone intersection
        const trash = this.el.tabTrashZone;
        overTrash = false;
        if (trash) {
          const r = trash.getBoundingClientRect();
          if (clientX >= r.left - 8 && clientX <= r.right + 8 && clientY >= r.top - 12 && clientY <= r.bottom + 12) {
            overTrash = true;
          }
          trash.classList.toggle('active-hover', overTrash);
        }
        ghost.classList.toggle('over-trash', overTrash);

        // Check reorder target among custom tabs (idx >= 2)
        this.el.pageTabs.querySelectorAll('.drag-over-tab').forEach(el => el.classList.remove('drag-over-tab'));
        dropTargetIdx = idx;
        if (!overTrash) {
          const el = document.elementFromPoint(clientX, clientY);
          const tab = el && el.closest ? el.closest('.page-tab-btn') : null;
          if (tab) {
            const tIdx = parseInt(tab.dataset.pidx, 10);
            if (tIdx >= 2 && tIdx !== idx) {
              dropTargetIdx = tIdx;
              tab.classList.add('drag-over-tab');
            }
          }
        }
      };

      const finishDrag = (cancelled = false) => {
        clearTimeout(pressTimer);
        pressTimer = null;
        if (!dragging) return;
        dragging = false;
        btn.classList.remove('is-dragging');
        clearHoverStyles();
        if (this.el.tabTrashZone) {
          this.el.tabTrashZone.classList.remove('visible', 'active-hover');
          this.el.tabTrashZone.setAttribute('aria-hidden', 'true');
        }
        if (ghost) { ghost.remove(); ghost = null; }

        if (cancelled) return;
        if (overTrash) {
          this.deleteCustomPageWithUndo(idx);
        } else if (dropTargetIdx >= 2 && dropTargetIdx !== idx) {
          const curPageId = this.store.layout.pages[this.currentPage]?.id;
          if (this.store.moveCustomPage(idx, dropTargetIdx)) {
            this.currentPage = Math.max(0, this.store.layout.pages.findIndex(p => p.id === curPageId));
            this.renderPageTabs();
            this.renderEditPresets();
            this.renderKeypad();
            this.showToast('已调整分页顺序');
          }
        }
      };

      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        suppressedClick = false;
        startX = e.clientX;
        startY = e.clientY;
        const pid = e.pointerId;
        try { btn.setPointerCapture(pid); } catch (_) {}

        if (e.pointerType !== 'mouse') {
          pressTimer = setTimeout(() => startDrag(startX, startY), 240);
        }

        const onMove = (ev) => {
          if (ev.pointerId !== pid) return;
          const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
          if (!dragging) {
            if (ev.pointerType === 'mouse' && dist > 8) {
              startDrag(ev.clientX, ev.clientY);
            } else if (ev.pointerType !== 'mouse' && dist > 12) {
              // User is horizontally scrolling the tab bar before long-press fired
              clearTimeout(pressTimer);
              pressTimer = null;
            }
          }
          if (dragging) {
            ev.preventDefault();
            updateDrag(ev.clientX, ev.clientY);
          }
        };

        const cleanup = (ev, cancelled) => {
          if (ev && ev.pointerId !== pid) return;
          btn.removeEventListener('pointermove', onMove);
          btn.removeEventListener('pointerup', onUp);
          btn.removeEventListener('pointercancel', onCancel);
          try { btn.releasePointerCapture(pid); } catch (_) {}
          finishDrag(cancelled);
        };
        const onUp = (ev) => cleanup(ev, false);
        const onCancel = (ev) => cleanup(ev, true);

        btn.addEventListener('pointermove', onMove);
        btn.addEventListener('pointerup', onUp);
        btn.addEventListener('pointercancel', onCancel);
      });

      btn.addEventListener('click', (e) => {
        if (suppressedClick) { suppressedClick = false; return; }
        if (idx !== this.currentPage) {
          this.haptic(0);
          this.switchToPage(idx, idx > this.currentPage ? 'left' : 'right');
        } else {
          // Clicking the already-active custom tab in edit mode starts inline rename cleanly!
          e.stopPropagation();
          this.startInlineRename(btn, idx);
        }
      });

      btn.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        this.startInlineRename(btn, idx);
      });
    }

    deleteCustomPageWithUndo(delIdx) {
      const removed = this.store.removeCustomPage(delIdx);
      if (!removed) return;
      this.haptic(1);
      this.currentPage = Math.min(this.currentPage, this.store.layout.pages.length - 1);
      this.renderPageTabs();
      this.renderEditPresets();
      this.renderKeypad();
      this.updateFillNumPadBtn();
      this.showToast(`已删除「${removed.name}」`, {
        label: '撤销',
        onClick: () => {
          const restoredIdx = this.store.insertCustomPageAt(delIdx, removed);
          if (restoredIdx >= 0) {
            this.switchToPage(restoredIdx, 'left');
            this.showToast(`已恢复分页「${removed.name}」`);
          }
        }
      });
    }

    startInlineRename(tabBtn, pageIdx) {
      const page = this.store.layout.pages[pageIdx];
      if (!page) return;
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'page-tab-input';
      input.value = page.name;
      input.maxLength = 12;
      input.setAttribute('aria-label', '重命名页面');

      tabBtn.replaceWith(input);
      input.focus();
      input.select();

      let done = false;
      const commit = (save) => {
        if (done) return;
        done = true;
        if (save) {
          const nextName = input.value.trim();
          if (nextName && nextName !== page.name) {
            this.store.renamePage(pageIdx, nextName);
            this.showToast(`已重命名为「${nextName}」`);
          }
        }
        this.renderPageTabs();
      };

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); commit(true); }
        else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
      });
      input.addEventListener('blur', () => commit(true));
    }

    renderKeypad(slideDir = null) {
      const page = this.store.layout.pages[this.currentPage];
      const grid = this.el.keypadGrid;
      grid.classList.remove('anim-slide-left', 'anim-slide-right');
      if (slideDir) {
        void grid.offsetWidth; // trigger reflow for clean animation restart
        grid.classList.add(slideDir === 'left' ? 'anim-slide-left' : 'anim-slide-right');
      }

      grid.innerHTML = '';
      page.slots.forEach((modId, slotIdx) => {
        const mod = this.store.getModule(modId);
        const locked = this.store.isSlotLocked(this.currentPage, slotIdx);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `key-btn style-${mod.style || 'white'}${locked ? ' is-locked' : ''}`;
        if (slideDir) {
          const col = slotIdx % 6;
          const row = Math.floor(slotIdx / 6);
          btn.style.animationDelay = ((col * 16) + (row * 14)) + 'ms';
        }
        btn.dataset.slotIdx = slotIdx;
        btn.dataset.modId = mod.id;
        const isSmartAC = mod.id === 'backspace' && this.justCalculated && !this.editMode;
        if (isSmartAC) btn.classList.add('is-smart-ac');
        btn.title = this.editMode
          ? (locked ? '数字核心键已锁定' : `${mod.name}（点击替换 / 拖拽换位）`)
          : (isSmartAC ? '一键全部清空 AC（点击公式栏可切回退格 ⌫）' : (mod.variants ? `${mod.name}（长按或右键展开更多）` : mod.name));

        let inner = isSmartAC ? 'AC' : (mod.html || '');
        if (mod.variants && mod.variants.length > 1 && !this.editMode) {
          inner += '<span class="key-corner-tri"></span>';
        }
        inner += '<span class="key-edit-dot"></span>';
        btn.innerHTML = inner;

        if (this.editMode) {
          if (!locked) {
            btn.draggable = true;
            this.bindEditKeyEvents(btn, slotIdx);
          }
        } else {
          this.bindNormalKeyEvents(btn, mod);
        }

        grid.appendChild(btn);
      });
    }

    bindNormalKeyEvents(btn, mod) {
      if (mod.id === 'empty') return;
      let pressTimer = null;
      let repeatInterval = null;
      let longPressed = false;

      btn.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return;
        this.haptic(0);
        longPressed = false;
        if (mod.variants && mod.variants.length > 1) {
          pressTimer = setTimeout(() => {
            longPressed = true;
            this.haptic(1);
            this.openVariantPopover(btn, mod.variants);
          }, 340);
        } else if (mod.action && mod.action.type === 'backspace' && !this.justCalculated) {
          // Hold backspace for smooth continuous delete (when not in Smart AC mode)
          pressTimer = setTimeout(() => {
            longPressed = true;
            repeatInterval = setInterval(() => {
              if (this.editor.isEmpty()) { clearInterval(repeatInterval); return; }
              this.haptic(0);
              this.executeAction(mod.action);
            }, 65);
          }, 360);
        }
      });

      const cancelPress = () => {
        clearTimeout(pressTimer);
        clearInterval(repeatInterval);
      };
      btn.addEventListener('pointerup', cancelPress);
      btn.addEventListener('pointerleave', cancelPress);
      btn.addEventListener('pointercancel', cancelPress);

      btn.addEventListener('click', (e) => {
        btn.blur();
        if (longPressed) { longPressed = false; return; }
        this.spawnRipple(btn, e);
        this.executeAction(mod.action);
      });

      if (mod.variants && mod.variants.length > 1) {
        btn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          this.openVariantPopover(btn, mod.variants);
        });
      }
    }

    executeAction(action) {
      if (!action) return;
      if (action.type === 'backspace' && this.justCalculated) {
        this.haptic(1);
        this.clearAll();
        return;
      }
      if (action.type === 'clear') {
        this.clearAll();
        return;
      }
      if (action.type !== 'noop') {
        this.setJustCalculated(false);
        if (action.type !== 'ans' || this.lastAnswer) {
          this.editor.recordUndo();
        }
      }
      switch (action.type) {
        case 'char': this.editor.insertChar(action.value); break;
        case 'text': this.editor.insertText(action.value); break;
        case 'fn': this.editor.insertFn(action.value); break;
        case 'template': this.editor.insertTemplate(action.value, action.preset || {}); break;
        case 'backspace': this.editor.backspace(); break;
        case 'ans':
          if (this.lastAnswer) this.editor.insertText(this.lastAnswer);
          else this.showToast('尚无上一次计算结果');
          break;
        case 'noop': return;
      }
      this.onFormulaChanged();
    }

    openVariantPopover(anchorBtn, variants) {
      this.closeVariantPopover();
      const pop = document.createElement('div');
      pop.className = 'variant-popover';
      variants.forEach(v => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'variant-item';
        item.innerHTML = `<div>${v.html}</div><span class="v-sub">${this.esc(v.name)}</span>`;
        item.addEventListener('click', () => {
          this.haptic(0);
          this.executeAction(v.action);
          this.closeVariantPopover();
        });
        pop.appendChild(item);
      });

      document.body.appendChild(pop);
      const rect = anchorBtn.getBoundingClientRect();
      const popRect = pop.getBoundingClientRect();
      let left = rect.left + rect.width / 2 - popRect.width / 2;
      left = Math.max(10, Math.min(left, window.innerWidth - popRect.width - 10));
      let top = rect.top - popRect.height - 10;
      if (top < 10) top = rect.bottom + 8;
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
      this.activePopover = pop;
    }

    closeVariantPopover() {
      if (this.activePopover) {
        this.activePopover.remove();
        this.activePopover = null;
      }
    }

    // =========================================================================
    // Modular Customization Mode (Drag-and-Drop Swap + Click-to-Replace Picker)
    // =========================================================================
    toggleEditMode() {
      this.closeVariantPopover();
      this.editMode = !this.editMode;
      this.el.btnEditMode.classList.toggle('is-active', this.editMode);
      this.el.btnEditMode.textContent = this.editMode ? '✓ 完成' : '🧩 自定义';
      this.el.keypadContainer.classList.toggle('edit-mode', this.editMode);
      this.el.editBanner.classList.toggle('open', this.editMode);
      this.renderPageTabs();
      this.renderEditPresets();
      this.renderKeypad();
      this.updateFillNumPadBtn();
    }

    renderEditPresets() {
      const presets = window.ModuleRegistry.PRESETS;
      const page = this.store.layout.pages[this.currentPage];
      const active = page ? (page.presetId || (this.currentPage === 0 ? this.store.layout.activePreset : '')) : '';
      this.el.presetStrip.innerHTML = Object.entries(presets).map(([id, p]) => {
        const addedIdx = p.isSymbolPack ? this.store.findPresetPageIndex(id) : -1;
        const isCurrent = active === id;
        const label = p.isSymbolPack
          ? (addedIdx >= 0 ? `✓ ${p.name}` : `+ ${p.name}`)
          : p.name;
        return `<button type="button" class="preset-pill ${isCurrent ? 'active' : ''}" data-preset="${id}" title="${this.esc(p.desc)}">${this.esc(label)}</button>`;
      }).join('');

      this.el.presetStrip.querySelectorAll('.preset-pill').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.preset;
          const preset = presets[id];
          if (!preset) return;
          // 1A: Pure-symbol packs append cleanly after 数字/更多 when user is on Page 0/1 (never overwrite core pages!)
          if (preset.isSymbolPack && this.currentPage < 2) {
            const existingIdx = this.store.findPresetPageIndex(id);
            if (existingIdx >= 0) {
              this.switchToPage(existingIdx, 'left');
              this.showToast(`已切换到「${preset.name}」（纯符号页）`);
              return;
            }
            const newIdx = this.store.addPresetPage(id);
            this.switchToPage(newIdx, 'left');
            this.showToast(`已添加纯符号页「${preset.name}」到标签栏后`);
            return;
          }
          this.store.applyPreset(id, this.currentPage);
          this.renderEditPresets();
          this.renderPageTabs();
          this.renderKeypad('left');
          this.updateFillNumPadBtn();
          const curName = this.store.layout.pages[this.currentPage].name;
          this.showToast(`已将「${preset.name}」应用到「${curName}」`);
        });
      });
    }

    bindEditKeyEvents(btn, slotIdx) {
      let touchMoved = false;
      let touchStartX = 0, touchStartY = 0;
      let ghost = null;
      let lastHoverBtn = null;

      btn.addEventListener('click', () => {
        if (touchMoved) { touchMoved = false; return; }
        this.openModulePicker(this.currentPage, slotIdx);
      });

      // Touch drag-and-drop for Android / mobile touchscreens
      btn.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        touchMoved = false;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });

      btn.addEventListener('touchmove', (e) => {
        if (e.touches.length !== 1) return;
        const tx = e.touches[0].clientX;
        const ty = e.touches[0].clientY;
        if (!touchMoved && Math.hypot(tx - touchStartX, ty - touchStartY) > 10) {
          touchMoved = true;
          this.dragSourceIdx = slotIdx;
          btn.classList.add('is-dragging');
          const r = btn.getBoundingClientRect();
          ghost = btn.cloneNode(true);
          ghost.className = btn.className.replace('is-dragging', '') + ' touch-drag-ghost';
          ghost.style.width = r.width + 'px';
          ghost.style.height = r.height + 'px';
          document.body.appendChild(ghost);
        }
        if (touchMoved && ghost) {
          e.preventDefault();
          ghost.style.left = (tx - ghost.offsetWidth / 2) + 'px';
          ghost.style.top = (ty - ghost.offsetHeight / 2) + 'px';
          const under = document.elementFromPoint(tx, ty);
          const targetBtn = under ? under.closest('.key-btn:not(.is-locked)') : null;
          if (lastHoverBtn && lastHoverBtn !== targetBtn) lastHoverBtn.classList.remove('drag-over');
          if (targetBtn && targetBtn !== btn && targetBtn.dataset.slotIdx !== undefined) {
            targetBtn.classList.add('drag-over');
            lastHoverBtn = targetBtn;
          } else {
            lastHoverBtn = null;
          }
        }
      }, { passive: false });

      const finishTouch = () => {
        if (ghost) { ghost.remove(); ghost = null; }
        btn.classList.remove('is-dragging');
        if (lastHoverBtn) {
          const targetIdx = parseInt(lastHoverBtn.dataset.slotIdx, 10);
          lastHoverBtn.classList.remove('drag-over');
          lastHoverBtn = null;
          if (this.dragSourceIdx !== null && !Number.isNaN(targetIdx) && targetIdx !== this.dragSourceIdx) {
            this.haptic(1);
            this.store.swapSlots(this.currentPage, this.dragSourceIdx, targetIdx);
            this.renderEditPresets();
            this.renderKeypad();
          }
        }
        this.dragSourceIdx = null;
      };
      btn.addEventListener('touchend', finishTouch);
      btn.addEventListener('touchcancel', finishTouch);

      // Desktop HTML5 drag-and-drop
      btn.addEventListener('dragstart', (e) => {
        this.dragSourceIdx = slotIdx;
        btn.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(slotIdx));
      });
      btn.addEventListener('dragend', () => {
        this.dragSourceIdx = null;
        btn.classList.remove('is-dragging');
        this.el.keypadGrid.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
      });
      btn.addEventListener('dragover', (e) => {
        if (this.dragSourceIdx === null || this.dragSourceIdx === slotIdx) return;
        e.preventDefault();
        btn.classList.add('drag-over');
      });
      btn.addEventListener('dragleave', () => btn.classList.remove('drag-over'));
      btn.addEventListener('drop', (e) => {
        e.preventDefault();
        btn.classList.remove('drag-over');
        if (this.dragSourceIdx !== null && this.dragSourceIdx !== slotIdx) {
          this.store.swapSlots(this.currentPage, this.dragSourceIdx, slotIdx);
          this.renderEditPresets();
          this.renderKeypad();
        }
      });
    }

    openModulePicker(pageIdx, slotIdx) {
      this.pickerTarget = { pageIdx, slotIdx };
      const curId = this.store.layout.pages[pageIdx].slots[slotIdx];
      const curMod = this.store.getModule(curId);
      this.openSheet(`选择模块替换（当前：${curMod.name}）`, '', () => this.renderPickerBody());
    }

    renderPickerBody(preserveScrollLeft = null) {
      const cats = window.ModuleRegistry.CATEGORIES;
      const allItems = this.store.getAllCatalogItems();
      const filtered = allItems.filter(m => m.category === this.pickerCategory);

      const tabsHtml = `
        <div class="cat-tabs-wrap">
          <button type="button" class="cat-scroll-btn" id="catScrollLeft" aria-label="向左滚动分类" title="向左查看更多分类">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <div class="cat-tabs" id="catTabsScroll">
            ${cats.map(c =>
              `<button class="cat-tab ${c.id === this.pickerCategory ? 'active' : ''}" data-cat="${c.id}">${this.esc(c.name)}</button>`
            ).join('')}
          </div>
          <button type="button" class="cat-scroll-btn" id="catScrollRight" aria-label="向右滚动分类" title="向右查看更多分类">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </button>
        </div>
      `;

      let macroHtml = '';
      if (this.pickerCategory === 'custom') {
        macroHtml = `
          <div class="macro-form">
            <div style="font-size:12px;font-weight:600;color:var(--text-secondary)">创建自定义按钮 / 公式宏</div>
            <div class="macro-row">
              <input class="macro-input" id="macroLabel" placeholder="显示文字，如 2π 或 Δ" maxlength="8" />
              <input class="macro-input" id="macroExpr" placeholder="插入内容，如 2π 或 b^2-4ac" />
              <button class="macro-submit" id="macroAddBtn">创建并选用</button>
            </div>
          </div>
        `;
      }

      const itemsHtml = filtered.length > 0
        ? `<div class="picker-grid">${filtered.map(m => `
            <button class="picker-item" data-mod="${m.id}">
              ${m.custom ? `<span class="picker-item-del" data-del-mod="${m.id}" title="删除此自定义宏">×</span>` : ''}
              <div class="picker-glyph">${m.html || '<span style="opacity:.4">空</span>'}</div>
              <div class="picker-name">${this.esc(m.name)}</div>
            </button>
          `).join('')}</div>`
        : '<div class="empty-state">该分类暂无自定义按钮，可在上方新建</div>';

      this.el.sheetBody.innerHTML = tabsHtml + macroHtml + itemsHtml;

      const tabsEl = document.getElementById('catTabsScroll');
      const leftBtn = document.getElementById('catScrollLeft');
      const rightBtn = document.getElementById('catScrollRight');

      const syncArrows = () => {
        if (!tabsEl || !leftBtn || !rightBtn) return;
        leftBtn.disabled = tabsEl.scrollLeft <= 2;
        rightBtn.disabled = tabsEl.scrollLeft + tabsEl.clientWidth >= tabsEl.scrollWidth - 2;
      };

      if (tabsEl) {
        if (preserveScrollLeft !== null) {
          tabsEl.style.scrollBehavior = 'auto';
          tabsEl.scrollLeft = preserveScrollLeft;
          tabsEl.style.scrollBehavior = 'smooth';
        }
        const activeTab = tabsEl.querySelector('.cat-tab.active');
        if (activeTab && preserveScrollLeft === null) {
          requestAnimationFrame(() => {
            activeTab.scrollIntoView({ inline: 'nearest', block: 'nearest' });
            syncArrows();
          });
        } else {
          requestAnimationFrame(syncArrows);
        }

        tabsEl.addEventListener('scroll', syncArrows);
        tabsEl.addEventListener('wheel', (e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            tabsEl.scrollLeft += e.deltaY;
          }
        }, { passive: false });

        leftBtn.addEventListener('click', () => {
          tabsEl.scrollBy({ left: -170, behavior: 'smooth' });
        });
        rightBtn.addEventListener('click', () => {
          tabsEl.scrollBy({ left: 170, behavior: 'smooth' });
        });
      }

      this.el.sheetBody.querySelectorAll('.cat-tab').forEach(tab => {
        tab.addEventListener('click', () => {
          const curScroll = tabsEl ? tabsEl.scrollLeft : 0;
          this.pickerCategory = tab.dataset.cat;
          this.renderPickerBody(curScroll);
        });
      });

      this.el.sheetBody.querySelectorAll('.picker-item').forEach(item => {
        item.addEventListener('click', (e) => {
          const del = e.target.closest('.picker-item-del');
          if (del) {
            e.stopPropagation();
            const delId = del.dataset.delMod;
            const modObj = this.store.getModule(delId);
            this.store.deleteCustomModule(delId);
            this.renderKeypad();
            this.renderPickerBody(tabsEl ? tabsEl.scrollLeft : 0);
            this.showToast(`已删除自定义宏「${modObj.name}」`);
            return;
          }
          const { pageIdx, slotIdx } = this.pickerTarget;
          this.store.setSlot(pageIdx, slotIdx, item.dataset.mod);
          this.renderEditPresets();
          this.renderKeypad();
          this.closeSheet();
        });
      });

      const addBtn = document.getElementById('macroAddBtn');
      if (addBtn) {
        addBtn.addEventListener('click', () => {
          const label = document.getElementById('macroLabel').value.trim();
          const expr = document.getElementById('macroExpr').value.trim();
          if (!label || !expr) { this.showToast('请填写按钮名称和插入公式'); return; }
          const mod = this.store.addCustomModule(label, expr);
          const { pageIdx, slotIdx } = this.pickerTarget;
          this.store.setSlot(pageIdx, slotIdx, mod.id);
          this.renderEditPresets();
          this.renderKeypad();
          this.closeSheet();
          this.showToast(`已创建并装配「${label}」`);
        });
      }
    }

    // =========================================================================
    // Modal Sheets: History, Examples, Help
    // =========================================================================
    openAuthorEgg() {
      if (!this._eggBackdrop) {
        const el = document.createElement('div');
        el.className = 'egg-backdrop';
        el.innerHTML = `
          <div class="egg-card" role="dialog" aria-modal="true" aria-label="Author Signature">
            <div class="egg-emblem">✦</div>
            <div class="egg-badge">ORIGINAL AUTHOR</div>
            <div class="egg-name">${this.esc(_d(_SIG_NAME))}</div>
            <div class="egg-rows">
              <div class="egg-row">
                <span class="egg-row-k">Email</span>
                <span class="egg-row-v">${this.esc(_d(_SIG_MAIL))}</span>
              </div>
              <div class="egg-row">
                <span class="egg-row-k">GitHub</span>
                <span class="egg-row-v">${this.esc(_d(_SIG_GH))}</span>
              </div>
            </div>
            <div class="egg-mark">${this.esc(_d(_SIG_MARK))}</div>
            <button type="button" class="egg-close" id="btnCloseEgg">收起</button>
          </div>
        `;
        el.addEventListener('click', (e) => {
          if (e.target === el || e.target.closest('#btnCloseEgg')) {
            this.closeAuthorEgg();
          }
        });
        this.el.shell.appendChild(el);
        this._eggBackdrop = el;
      }
      this.haptic(1);
      requestAnimationFrame(() => this._eggBackdrop.classList.add('open'));
    }

    closeAuthorEgg() {
      if (!this._eggBackdrop) return;
      this._eggBackdrop.classList.remove('open');
      const ref = this._eggBackdrop;
      setTimeout(() => {
        if (ref && !ref.classList.contains('open')) {
          ref.remove();
          if (this._eggBackdrop === ref) this._eggBackdrop = null;
        }
      }, 320);
    }

    openSheet(title, actionsHtml, renderFn) {
      clearTimeout(this._sheetCleanupTimer);
      this.el.sheetTitle.textContent = title;
      this.el.sheetActions.innerHTML = actionsHtml || '';
      renderFn();
      this.el.modalBackdrop.classList.add('open');
    }

    closeSheet() {
      this.el.modalBackdrop.classList.remove('open');
      clearTimeout(this._sheetCleanupTimer);
      this._sheetCleanupTimer = setTimeout(() => {
        if (!this.el.modalBackdrop.classList.contains('open')) {
          this.el.sheetBody.innerHTML = '';
        }
      }, 320);
    }

    openHistorySheet() {
      const clearBtnHtml = this.history.length > 0
        ? '<button class="res-mini-btn" id="btnClearHistory" style="color:var(--danger)">清空记录</button>'
        : '';
      this.openSheet(`历史记录 (${this.history.length}/${MAX_HISTORY})`, clearBtnHtml, () => {
        if (this.history.length === 0) {
          this.el.sheetBody.innerHTML = '<div class="empty-state">暂无计算历史记录</div>';
          return;
        }
        this.el.sheetBody.innerHTML = this.history.map((h, i) => `
          <div class="history-item" data-hidx="${i}">
            <div class="history-expr">${this.esc(h.display)}</div>
            <div class="history-res">= ${this.esc(h.exactText)}</div>
            <div class="history-meta">
              <span>${h.decimalText && h.decimalText !== h.exactText ? this.esc(h.decimalText.slice(0, 42)) : ''}</span>
              <span>${this.esc(h.time || '')}</span>
            </div>
          </div>
        `).join('');

        this.el.sheetBody.querySelectorAll('.history-item').forEach(item => {
          item.addEventListener('click', () => {
            const h = this.history[parseInt(item.dataset.hidx, 10)];
            if (h && h.state) {
              this.editor.importState(h.state);
              this.onFormulaChanged();
              this.evaluateNow(false);
              this.closeSheet();
            }
          });
        });

        const clearBtn = document.getElementById('btnClearHistory');
        if (clearBtn) {
          clearBtn.addEventListener('click', () => {
            this.history = [];
            this.saveHistory();
            this.openHistorySheet();
          });
        }
      });
    }

    openExamplesSheet() {
      this.openSheet('举个例子（点击立即体验）', '', () => {
        this.el.sheetBody.innerHTML = EXAMPLES.map((g, gi) => `
          <div class="example-group-title">${this.esc(g.group)}</div>
          <div class="example-list">
            ${g.items.map((it, ii) => `
              <button class="example-card" data-gi="${gi}" data-ii="${ii}">
                <div class="ex-name">${this.esc(it.name)}</div>
                <div class="ex-code">${this.esc(it.code)}</div>
              </button>
            `).join('')}
          </div>
        `).join('');

        this.el.sheetBody.querySelectorAll('.example-card').forEach(card => {
          card.addEventListener('click', () => {
            const gi = parseInt(card.dataset.gi, 10);
            const ii = parseInt(card.dataset.ii, 10);
            if (!this.editor.isEmpty()) this.editor.recordUndo();
            this.editor.clear();
            EXAMPLES[gi].items[ii].build(this.editor);
            this.onFormulaChanged();
            this.closeSheet();
            this.evaluateNow();
          });
        });
      });
    }

    // 1A: Add Pure-Symbol Extension Page (or Blank Custom Page) Sheet
    openAddPageSheet() {
      this.openSheet('添加符号扩展页', '', () => {
        const presets = window.ModuleRegistry.PRESETS;
        const packs = Object.entries(presets).filter(([, p]) => p.isSymbolPack);
        this.el.sheetBody.innerHTML = `
          <div class="pack-list">
            ${packs.map(([id, p]) => {
              const existIdx = this.store.findPresetPageIndex(id);
              return `
                <button type="button" class="pack-card" data-pack="${id}">
                  <div>
                    <div class="pack-card-title">${this.esc(p.name)}</div>
                    <div class="pack-card-preview">${this.esc(p.preview || '')}</div>
                    <div class="io-option-desc">${this.esc(p.desc)}</div>
                  </div>
                  <span class="pack-card-badge ${existIdx >= 0 ? 'added' : ''}">${existIdx >= 0 ? '已添加 · 打开' : '+ 添加'}</span>
                </button>
              `;
            }).join('')}
            <button type="button" class="pack-card" data-pack="__blank__">
              <div>
                <div class="pack-card-title">＋ 新建空白自定义页</div>
                <div class="io-option-desc">30 格空白画布，完全自由拼装</div>
              </div>
              <span class="pack-card-badge">新建</span>
            </button>
          </div>
        `;

        this.el.sheetBody.querySelectorAll('.pack-card').forEach(card => {
          card.addEventListener('click', () => {
            const id = card.dataset.pack;
            this.haptic(1);
            if (id === '__blank__') {
              const name = '模块页 ' + (this.store.layout.pages.length - 1);
              const newIdx = this.store.addCustomPage(name);
              this.closeSheet();
              if (!this.editMode) this.toggleEditMode();
              this.switchToPage(newIdx, 'left');
              this.showToast(`已新建「${name}」`);
              return;
            }
            const existIdx = this.store.findPresetPageIndex(id);
            if (existIdx >= 0) {
              this.closeSheet();
              this.switchToPage(existIdx, 'left');
              this.showToast(`已切换到「${presets[id].name}」`);
              return;
            }
            const newIdx = this.store.addPresetPage(id);
            this.closeSheet();
            this.switchToPage(newIdx, 'left');
            this.showToast(`已添加「${presets[id].name}」`);
          });
        });
      });
    }

    // 4A: Upgraded Export / Backup Sheet (Save File with Real Path + Native Share + Copy JSON)
    openExportSheet() {
      const json = this.store.exportJSON();
      const filename = '高级计算器-自定义模块布局.json';
      const isAndroid = !!(window.AndroidBridge && typeof window.AndroidBridge.exportTextFile === 'function');
      this.openSheet('导出 / 备份自定义布局', '', () => {
        this.el.sheetBody.innerHTML = `
          <div class="io-option-list">
            <button type="button" class="io-option-card" id="ioSaveFile">
              <div>
                <div class="io-option-title">💾 保存为 JSON 文件</div>
                <div class="io-option-desc">${isAndroid ? '自选手机文件夹保存，完成后将明确显示保存目录与文件名' : '下载 JSON 配置文件到系统「下载」文件夹'}</div>
              </div>
              <span class="pack-card-badge">推荐</span>
            </button>
            <button type="button" class="io-option-card" id="ioShareText">
              <div>
                <div class="io-option-title">📤 直接分享配置（微信 / QQ / 备忘录）</div>
                <div class="io-option-desc">调用系统原生分享面板直接发送备份，免去翻找文件夹</div>
              </div>
              <span class="pack-card-badge">分享</span>
            </button>
            <button type="button" class="io-option-card" id="ioCopyJson">
              <div>
                <div class="io-option-title">📋 复制配置文本（JSON）</div>
                <div class="io-option-desc">复制到剪贴板，在其他设备点「导入 → 粘贴文本」即可秒还原</div>
              </div>
              <span class="pack-card-badge">复制</span>
            </button>
          </div>
        `;

        document.getElementById('ioSaveFile').addEventListener('click', () => {
          this.haptic(0);
          if (isAndroid) {
            try {
              window.AndroidBridge.exportTextFile(filename, json);
              return;
            } catch (_) {}
          }
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          a.click();
          URL.revokeObjectURL(url);
          this.showExportSavedSheet(`浏览器默认「下载」目录 / ${filename}`);
        });

        document.getElementById('ioShareText').addEventListener('click', async () => {
          this.haptic(0);
          if (window.AndroidBridge && typeof window.AndroidBridge.shareTextFile === 'function') {
            try {
              window.AndroidBridge.shareTextFile(filename, json);
              this.closeSheet();
              return;
            } catch (_) {}
          }
          if (navigator.share) {
            try {
              await navigator.share({ title: filename, text: json });
              this.closeSheet();
              return;
            } catch (_) {}
          }
          this.copyText(json);
          this.showToast('当前环境不支持系统分享，已为你复制到剪贴板');
        });

        document.getElementById('ioCopyJson').addEventListener('click', () => {
          this.haptic(1);
          this.copyText(json);
          this.closeSheet();
          this.showToast('已复制 JSON 配置文本，可发给其他设备粘贴导入');
        });
      });
    }

    showExportSavedSheet(savedPath) {
      const json = this.store.exportJSON();
      const filename = '高级计算器-自定义模块布局.json';
      const displayPath = savedPath || `所选目录 / ${filename}`;
      this.openSheet('导出成功', '', () => {
        this.el.sheetBody.innerHTML = `
          <div class="io-path-card">
            <div class="io-path-label">✓ 文件已保存至</div>
            <div class="io-path-val">${this.esc(displayPath)}</div>
          </div>
          <div class="io-option-list">
            <button type="button" class="io-option-card" id="ioSavedCopy">
              <div>
                <div class="io-option-title">📋 顺便复制配置文本</div>
                <div class="io-option-desc">方便直接粘贴给微信 / 备忘录或其他设备</div>
              </div>
              <span class="pack-card-badge">复制</span>
            </button>
          </div>
        `;
        document.getElementById('ioSavedCopy').addEventListener('click', () => {
          this.haptic(1);
          this.copyText(json);
          this.closeSheet();
        });
      });
    }

    // 4A: Upgraded Import Sheet (Pick JSON File + Paste JSON Text)
    openImportSheet() {
      this.openSheet('导入布局配置', '', () => {
        this.el.sheetBody.innerHTML = `
          <div class="io-option-list">
            <button type="button" class="io-option-card" id="ioPickFile">
              <div>
                <div class="io-option-title">📂 从本地 JSON 文件导入</div>
                <div class="io-option-desc">选择之前保存的「高级计算器-自定义模块布局.json」文件</div>
              </div>
              <span class="pack-card-badge">选文件</span>
            </button>
          </div>
          <div class="io-paste-box">
            <div class="studio-section-title" style="margin:6px 0 0"><span>📋 或直接粘贴配置文本（JSON）</span></div>
            <textarea class="io-paste-textarea" id="ioPasteInput" placeholder='粘贴分享或复制的 {"version": 1, "pages": [...]} 配置内容...'></textarea>
            <div class="io-paste-actions">
              <button type="button" class="edit-chip" id="ioPasteClip">从剪贴板读取</button>
              <button type="button" class="edit-chip is-highlight" id="ioApplyPaste">确认导入</button>
            </div>
          </div>
        `;

        document.getElementById('ioPickFile').addEventListener('click', () => {
          this.el.importFileInput.click();
        });

        const textarea = document.getElementById('ioPasteInput');
        document.getElementById('ioPasteClip').addEventListener('click', async () => {
          try {
            if (navigator.clipboard && navigator.clipboard.readText) {
              const txt = await navigator.clipboard.readText();
              if (txt) { textarea.value = txt; this.showToast('已读取剪贴板内容'); return; }
            }
          } catch (_) {}
          textarea.focus();
          this.showToast('请在输入框内长按选择「粘贴」');
        });

        document.getElementById('ioApplyPaste').addEventListener('click', () => {
          const raw = (textarea.value || '').trim();
          if (!raw) { this.showToast('请先粘贴 JSON 配置文本'); return; }
          try {
            this.store.importJSON(raw);
            this.currentPage = 0;
            this.renderEditPresets();
            this.renderPageTabs();
            this.renderKeypad();
            this.updateFillNumPadBtn();
            this.closeSheet();
            this.showToast('已成功从文本导入自定义布局');
          } catch (err) {
            this.showToast('导入失败：' + err.message);
          }
        });
      });
    }

    // 3A: Unified Settings Sheet (Segmented Tabs: 皮肤与动效 | 使用说明; no "实验版")
    openSettingsSheet(initialTab = 'theme') {
      this._settingsTab = initialTab;
      this.openSheet('设置', '', () => this.renderSettingsBody());
    }

    renderSettingsBody() {
      const tab = this._settingsTab || 'theme';
      const segHtml = `
        <div class="settings-tabs" role="tablist">
          <button type="button" class="settings-tab-btn ${tab === 'theme' ? 'active' : ''}" data-stab="theme" role="tab">🎨 皮肤与动效</button>
          <button type="button" class="settings-tab-btn ${tab === 'help' ? 'active' : ''}" data-stab="help" role="tab">📖 使用说明</button>
        </div>
        <div id="settingsTabContent"></div>
      `;
      this.el.sheetBody.innerHTML = segHtml;

      this.el.sheetBody.querySelectorAll('.settings-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          this.haptic(0);
          this._settingsTab = btn.dataset.stab;
          this.renderSettingsBody();
        });
      });

      const box = document.getElementById('settingsTabContent');
      if (tab === 'help') {
        this.renderHelpContent(box);
      } else {
        this.renderThemeStudioBody(box);
      }
    }

    renderThemeStudioBody(container) {
      const target = container || this.el.sheetBody;
      const themes = window.FX_THEMES || [];
      const s = this.settings;

      const themeCardsHtml = themes.map(t => `
        <button type="button" class="theme-card ${s.theme === t.id ? 'active' : ''}" data-theme-id="${t.id}">
          <div class="theme-preview" style="background:${t.previewBg}">
            <div class="theme-preview-accent" style="background:${t.previewAccent}"></div>
          </div>
          <div>
            <div class="theme-info-name">${this.esc(t.name)}</div>
            <div class="theme-info-desc">${this.esc(t.desc)}</div>
          </div>
        </button>
      `).join('');

      target.innerHTML = `
        <div class="studio-section-title">
          <span>精选主题皮肤（共 ${themes.length} 套）</span>
          <span style="font-weight:400;opacity:.75">即时生效</span>
        </div>
        <div class="theme-grid">${themeCardsHtml}</div>

        <div class="studio-section-title"><span>氛围与清空动效</span></div>
        <div class="fx-list">
          <div class="fx-row">
            <div>
              <div class="fx-row-title">流体极光氛围光</div>
              <div class="fx-row-sub">三层柔光极光随主题色系在背景中缓慢游弋流动</div>
            </div>
            <button type="button" class="fx-toggle ${s.ambient ? 'on' : ''}" id="toggleAmbient" aria-label="开关流体极光"></button>
          </div>

          <div class="fx-row">
            <div>
              <div class="fx-row-title">AC 代码块消散动画</div>
              <div class="fx-row-sub">清空时每个数字与符号逐块化作微代码块上浮消散</div>
            </div>
            <button type="button" class="fx-toggle ${s.acBlocks !== false ? 'on' : ''}" id="toggleAcBlocks" aria-label="开关代码块消散动画"></button>
          </div>
        </div>
      `;

      target.querySelectorAll('.theme-card').forEach(card => {
        card.addEventListener('click', () => {
          const id = card.dataset.themeId;
          this.settings.theme = id;
          this.saveSettings();
          this.applyTheme();
          this.haptic(1);
          this.renderThemeStudioBody(target);
          const meta = window.getThemeMeta(id);
          this.showToast(`已切换皮肤「${meta.name}」`);
        });
      });

      const blkToggle = document.getElementById('toggleAcBlocks');
      if (blkToggle) {
        blkToggle.addEventListener('click', () => {
          this.settings.acBlocks = !(this.settings.acBlocks !== false);
          this.saveSettings();
          this.haptic(0);
          this.renderThemeStudioBody(target);
        });
      }

      const ambToggle = document.getElementById('toggleAmbient');
      if (ambToggle) {
        ambToggle.addEventListener('click', () => {
          this.settings.ambient = !this.settings.ambient;
          this.saveSettings();
          this.applyFXSettings();
          this.haptic(0);
          this.renderThemeStudioBody(target);
        });
      }
    }

    renderHelpContent(container) {
      const target = container || this.el.sheetBody;
      target.innerHTML = `
        <div class="help-section">
          <h4>1. 高精度双核引擎与结果显示</h4>
          <ul>
            <li><b>零浮点误差</b>：基于 BigInt 自研任意精度引擎（内部 76 位保护精度），彻底消除 0.1+0.2 漂移；点击胶囊栏 <b>50位</b> 可在 15 / 30 / 50 / 80 位有效数字间切换。</li>
            <li><b>精确符号与角度混算</b>：支持分数通分约分、根式化简（如 √72 = 6√2）及特殊角精确三角值（如 sin(60°) = √3/2）。点击 <b>DEG / RAD</b> 切换角度制与弧度制；带显式角度符号 <b>°</b> 的数值（如 sin(30°)）在弧度制下仍自动按角度精确运算。</li>
            <li><b>结果栏快捷工具</b>：支持 <b>S⇔D</b>（在精确分数/根式与小数主显示间一键切换并记忆偏好）、<b>科学计数</b>、<b>复制结果</b> 以及 <b>代入继续算</b>（方程自动取实根，拉普拉斯/微分方程自动提取右侧解析式）。</li>
          </ul>
        </div>
        <div class="help-section">
          <h4>2. 二维公式编辑、两步退格与智能 AC</h4>
          <ul>
            <li><b>精准移动光标</b>：点击公式任意位置，或使用底部 <b>← / →</b>（实体键盘支持 <b>↑ / ↓</b> 在分子分母及多行间跳转）进出分数、指数、根号与对数底数。</li>
            <li><b>两步退格法则</b>：对结构化公式（如 5²、1/2、³√8）按第 1 下 <b>⌫</b> 仅清除内容并保留虚线占位框（如 5^□，可直接改算 5³），再按第 2 下才拆除结构，防止误删整个模板。</li>
            <li><b>长按扩展键 ◢</b>：右下角带小三角的按键（如 <b>□²</b>、<b>√□</b>、<b>□/□</b>、<b>x°</b>），<b>长按</b>（桌面端也可右键）可弹出隐藏扩展菜单（立方、任意次幂、n次方根、带分数、倒数、常用角度）。</li>
            <li><b>智能 AC 与 50 步撤销</b>：算完结果后键盘右上角 <b>⌫</b> 自动变为 <b>AC</b>；编辑中途也可点右上胶囊 <b>AC</b> 一键清空，误清随时点 <b>↩</b>（或 <span class="kbd">Ctrl+Z</span>）撤回。</li>
          </ul>
        </div>
        <div class="help-section">
          <h4>3. 方程、不等式、求导、拉普拉斯变换与微分方程</h4>
          <ul>
            <li><b>一元方程</b>：直接输入含 <b>=</b> 的方程（如 x²−2x−1=0 输出精确根式 1±√2，x²+1=0 输出共轭复根 ±i，eˣ=10 高精度数值求根）。</li>
            <li><b>方程组与不等式</b>：点底部 <b>换行</b>（或 <span class="kbd">Shift+Enter</span>）输入多行线性方程组或不等式组自动求精确解/交集；单行也支持连不等式（如 1 &lt; x ≤ 5）与分式/根号/对数定义域不等式。</li>
            <li><b>符号求导</b>：在「更多」或「高数微积分」页点 <b>()'</b> 自动求导并化简（支持链式、乘积与商法则）。</li>
            <li><b>拉普拉斯变换 ℒ / ℒ⁻¹</b>：支持多项式、指数、三角函数、频率平移与频域微分正变换（如 ℒ(e⁻²ᵗ·sin(3t))），以及有理分式部分分式展开逆变换（含重实极点、二阶欠阻尼共轭极点与三阶混合极点）。</li>
            <li><b>常微分方程（ODE &amp; IVP）</b>：输入一/二阶常系数微分方程（如 y''+2y'+5y=0），用 <b>换行</b> 附加 y(0)=1、y'(0)=1 即可求精确解析特解并展示分步过程。点击公式栏下方的 <b>举个例子</b> 可一键体验全部题型。</li>
          </ul>
        </div>
        <div class="help-section">
          <h4>4. 纯符号扩展页与模块化键盘自定义</h4>
          <ul>
            <li><b>进入自定义模式</b>：点击胶囊栏 <b>🧩 自定义</b>（完成后点 <b>✓ 完成</b> 退出）。首页 12 格数字核心保持稳定锚点，其余全部按键均可自由改造。</li>
            <li><b>添加纯符号扩展页</b>：在自定义模式下，点编辑栏 <b>+ 新页</b>（或直接点预设条中的 <b>+ 信号与微分</b>、<b>+ 高数微积分</b>、<b>+ 方程与不等式</b>、<b>+ 概率与数论</b>、<b>+ 工程计算</b>），即可将 30 格纯符号专页追加到「数字 / 更多」后面，不会覆盖原有经典键盘。</li>
            <li><b>自由混装数字键盘</b>：如果想在某个纯符号页或空白页里加入数字键盘，切换到该页后点编辑栏的 <b>⊞ 填数字键盘</b> 即可一键铺入数字与四则运算；再点 <b>⊘ 移除数字</b> 可恢复为纯符号画布。</li>
            <li><b>调整与替换按键</b>：按住任意非数字键<b>拖拽</b>到目标槽位即可互换；<b>单击</b>任意非数字槽位可打开 65+ 内置模块库替换，或切到「自定义宏」创建/删除专属快捷公式按钮（如一键输入 b²−4ac）。</li>
          </ul>
        </div>
        <div class="help-section">
          <h4>5. 自定义分页改名、排序、防误触删除与备份</h4>
          <ul>
            <li><b>原地改名</b>：在自定义模式下，<b>再次点击当前已选中的自定义分页标签</b>（桌面端也支持双击），即可直接在标签上输入新名称，按回车或点空白处保存。</li>
            <li><b>长按拖拽排序</b>：在自定义模式下，<b>长按自定义分页标签约 0.25 秒</b>（桌面端直接鼠标拖动），左右拖动到其他自定义标签位置松手即可调整顺序。</li>
            <li><b>拖拽删除（防误触）</b>：长按拖动自定义分页标签时，上方编辑栏会自动浮现醒目的红色 <b>🗑 拖到此处删除该分页</b> 区域，将标签拖入红色区域松手才会删除；删除后顶部会弹出 <b>4.5 秒「撤销」按钮</b>，误删可一键完整恢复。</li>
            <li><b>导出与跨设备迁移</b>：点 <b>导出</b> 可选：① <b>保存为 JSON 文件</b>（Android 保存后会自动展示具体目录与文件名）；② <b>直接分享配置</b>（调用系统分享发给微信/QQ/备忘录）；③ <b>复制配置文本</b>。点 <b>导入</b> 支持从本地 JSON 文件或直接粘贴配置文本一键还原。</li>
          </ul>
        </div>
        <div class="help-section">
          <h4>6. 实体键盘快捷键速查</h4>
          <ul>
            <li><span class="kbd">Enter</span> 计算结果 &nbsp;·&nbsp; <span class="kbd">Shift+Enter</span> 换行输入方程组/初值条件</li>
            <li><span class="kbd">Esc</span> 全部清空（AC） &nbsp;·&nbsp; <span class="kbd">Ctrl+Z</span> / <span class="kbd">Ctrl+Y</span> 撤销 / 重做</li>
            <li><span class="kbd">Ctrl+V</span> 直接粘贴单行或多行数学公式 &nbsp;·&nbsp; <span class="kbd">^</span> 插入指数</li>
            <li><span class="kbd">←</span> <span class="kbd">→</span> 左右移动光标 &nbsp;·&nbsp; <span class="kbd">↑</span> <span class="kbd">↓</span> 在分子分母及多行间上下跳转</li>
          </ul>
        </div>
      `;
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.calcApp = new CalculatorApp();
    // Native Android Back button integration
    window.handleAndroidBack = () => {
      const app = window.calcApp;
      if (!app) return false;
      if (app._eggBackdrop && app._eggBackdrop.classList.contains('open')) { app.closeAuthorEgg(); return true; }
      if (app.activePopover) { app.closeVariantPopover(); return true; }
      if (app.el.modalBackdrop.classList.contains('open')) { app.closeSheet(); return true; }
      if (app.editMode) { app.toggleEditMode(); return true; }
      return false;
    };
    window.onAndroidExportResult = (ok, info) => {
      const app = window.calcApp;
      if (!app) return;
      if (ok) {
        app.showExportSavedSheet(info || '所选目录 / 高级计算器-自定义模块布局.json');
      } else {
        app.showToast('导出失败：' + (info || '请重试'));
      }
    };
    // Register PWA Service Worker only on HTTP(S) origins (keeps local file:// completely zero-error)
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
})();

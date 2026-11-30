/**
 * App Controller - Connects FormulaEditor, CAS Engine, ModuleStore, and Animated UI.
 */
(function () {
  'use strict';

  const HISTORY_KEY = 'adv_calc_history_v1';
  const SETTINGS_KEY = 'adv_calc_settings_v1';

  const EXAMPLES = [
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
        presetStrip: document.getElementById('presetStrip'),
        btnSwitchPage: document.getElementById('btnSwitchPage'),
        btnNewline: document.getElementById('btnNewline'),
        btnLeft: document.getElementById('btnLeft'),
        btnRight: document.getElementById('btnRight'),
        btnCalc: document.getElementById('btnCalc'),
        btnHelp: document.getElementById('btnHelp'),
        btnHistory: document.getElementById('btnHistory'),
        btnExamples: document.getElementById('btnExamples'),
        btnClearFormula: document.getElementById('btnClearFormula'),
        btnEditMode: document.getElementById('btnEditMode'),
        btnTheme: document.getElementById('btnTheme'),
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
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) return { angleMode: 'DEG', displayDigits: 50, theme: 'light', ...JSON.parse(raw) };
      } catch (_) {}
      return { angleMode: 'DEG', displayDigits: 50, theme: 'light' };
    }

    saveSettings() {
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch (_) {}
    }

    loadHistory() {
      try {
        const raw = localStorage.getItem(HISTORY_KEY);
        if (raw) return JSON.parse(raw);
      } catch (_) {}
      return [];
    }

    saveHistory() {
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(this.history.slice(0, 60))); } catch (_) {}
    }

    showToast(msg) {
      const t = this.el.toast;
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => t.classList.remove('show'), 2100);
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
      document.documentElement.setAttribute('data-theme', this.settings.theme);
      if (window.AndroidBridge && typeof window.AndroidBridge.setDarkTheme === 'function') {
        try { window.AndroidBridge.setDarkTheme(this.settings.theme === 'dark'); } catch (_) {}
      }
      this.el.btnTheme.innerHTML = this.settings.theme === 'dark'
        ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
        : '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    }

    updateSettingPills() {
      this.el.btnAngle.textContent = this.settings.angleMode === 'DEG' ? '角度 DEG' : '弧度 RAD';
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
        this.editor.insertNewline();
        this.onFormulaChanged();
      });
      this.el.btnLeft.addEventListener('click', (e) => {
        this.spawnRipple(e.currentTarget, e);
        this.editor.moveLeft();
        this.renderFormula();
      });
      this.el.btnRight.addEventListener('click', (e) => {
        this.spawnRipple(e.currentTarget, e);
        this.editor.moveRight();
        this.renderFormula();
      });
      this.el.btnCalc.addEventListener('click', (e) => {
        this.spawnRipple(e.currentTarget, e);
        this.evaluateNow();
      });

      // Click anywhere in formula box to place caret
      this.el.formulaBox.addEventListener('click', (e) => {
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
      this.el.btnTheme.addEventListener('click', () => {
        this.settings.theme = this.settings.theme === 'dark' ? 'light' : 'dark';
        this.saveSettings();
        this.applyTheme();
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
      this.el.btnHelp.addEventListener('click', () => this.openHelpSheet());
      this.el.btnHistory.addEventListener('click', () => this.openHistorySheet());
      this.el.btnExamples.addEventListener('click', () => this.openExamplesSheet());
      this.el.btnClearFormula.addEventListener('click', () => {
        this.haptic(1);
        this.editor.clear();
        this.el.resultArea.innerHTML = '';
        this.onFormulaChanged();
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
        const name = '模块页 ' + (this.store.layout.pages.length - 1);
        const newIdx = this.store.addCustomPage(name);
        this.switchToPage(newIdx, 'left');
        this.renderPageTabs();
        this.showToast(`已新增「${name}」，点 ✎ 或双击标签可改名`);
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
        const blob = new Blob([this.store.exportJSON()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '高级计算器-自定义模块布局.json';
        a.click();
        URL.revokeObjectURL(url);
        this.showToast('布局配置已导出为 JSON');
      });

      this.el.btnImportLayout.addEventListener('click', () => this.el.importFileInput.click());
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

      // Physical keyboard support
      document.addEventListener('keydown', (e) => this.handleKeyDown(e));
    }

    handleKeyDown(e) {
      // Don't hijack typing inside inputs or modals
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (this.el.modalBackdrop.classList.contains('open')) {
        if (e.key === 'Escape') this.closeSheet();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) {
          this.editor.insertNewline();
          this.onFormulaChanged();
        } else {
          this.evaluateNow();
        }
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        this.editor.backspace();
        this.onFormulaChanged();
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (this.editMode) this.toggleEditMode();
        else { this.editor.clear(); this.el.resultArea.innerHTML = ''; this.onFormulaChanged(); }
        return;
      }
      if (e.key === 'ArrowLeft') { e.preventDefault(); this.editor.moveLeft(); this.renderFormula(); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); this.editor.moveRight(); this.renderFormula(); return; }

      if (e.key === '^') { e.preventDefault(); this.editor.insertTemplate('powN'); this.onFormulaChanged(); return; }
      if (e.key === '/') { e.preventDefault(); this.editor.insertChar('÷'); this.onFormulaChanged(); return; }
      if (e.key === '*') { e.preventDefault(); this.editor.insertChar('×'); this.onFormulaChanged(); return; }

      if (/^[0-9a-zA-Z.+\-=()\[\]{}<>,!%|]$/.test(e.key)) {
        e.preventDefault();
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
        this.renderResultCard(res);
        this.lastAnswer = res.decimalText && !res.decimalText.includes('\n') && !res.decimalText.includes('：')
          ? res.decimalText
          : res.exactText;
        this.el.livePreview.textContent = '';

        if (recordHistory) {
          this.history.unshift({
            id: Date.now(),
            display: this.editor.toDisplayString(),
            expr,
            state: this.editor.exportState(),
            exactText: res.exactText,
            decimalText: res.decimalText,
            kind: res.kind,
            time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
          });
          this.saveHistory();
        }
      } catch (err) {
        this.renderErrorCard(err.message || '公式解析或计算出错');
      }
    }

    renderResultCard(res) {
      const kindLabels = {
        numeric: `高精度结果 (${this.settings.displayDigits}位)`,
        equation: '方程求解结果',
        system: '方程组精确解',
        inequality: '不等式解集',
        derivative: '符号求导结果',
        symbolic: '符号化简结果',
        boolean: '真值判定',
        multi: '多行计算结果'
      };
      const badge = kindLabels[res.kind] || '计算结果';
      const showDec = res.decimalText && res.decimalText !== res.exactText;
      const stepsHtml = (res.steps && res.steps.length > 0)
        ? `<div class="res-steps">${res.steps.map(s => `<div class="res-step-item"><span class="res-step-dot">·</span><span>${this.esc(s)}</span></div>`).join('')}</div>`
        : '';

      this.el.resultArea.innerHTML = `
        <div class="result-card">
          <div class="res-header">
            <span class="res-badge">${badge}</span>
            <div class="res-actions">
              <button class="res-mini-btn" id="btnCopyRes">复制结果</button>
              <button class="res-mini-btn" id="btnUseAns">代入继续算</button>
            </div>
          </div>
          <div class="res-exact">${res.exactHtml || this.esc(res.exactText)}</div>
          ${showDec ? `<div class="res-decimal">${this.esc(res.decimalText)}</div>` : ''}
          ${stepsHtml}
        </div>
      `;

      const copyBtn = document.getElementById('btnCopyRes');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          const text = showDec ? `${res.exactText}\n${res.decimalText}` : res.exactText;
          navigator.clipboard?.writeText(text).then(() => this.showToast('已复制到剪贴板')).catch(() => {
            this.showToast('结果：' + res.exactText);
          });
        });
      }
      const useBtn = document.getElementById('btnUseAns');
      if (useBtn) {
        useBtn.addEventListener('click', () => {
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
      const showTabs = pages.length > 2 || this.editMode;
      this.el.pageTabs.classList.toggle('visible', showTabs);
      this.el.pageTabs.innerHTML = pages.map((p, idx) => {
        const customActions = (idx >= 2 && this.editMode)
          ? `<span class="tab-act tab-rename" data-rename="${idx}" title="重命名页面">✎</span><span class="tab-act tab-del" data-del="${idx}" title="删除页面">×</span>`
          : '';
        return `
          <button class="page-tab-btn ${idx === this.currentPage ? 'active' : ''}" data-pidx="${idx}" title="${idx >= 2 && this.editMode ? '双击或点击 ✎ 重命名' : this.esc(p.name)}">
            <span class="tab-label">${this.esc(p.name)}</span>${customActions}
          </button>
        `;
      }).join('');

      this.el.pageTabs.querySelectorAll('.page-tab-btn').forEach(btn => {
        const idx = parseInt(btn.dataset.pidx, 10);

        btn.addEventListener('click', (e) => {
          const del = e.target.closest('.tab-del');
          if (del) {
            e.stopPropagation();
            const delIdx = parseInt(del.dataset.del, 10);
            this.store.removeCustomPage(delIdx);
            this.currentPage = Math.min(this.currentPage, this.store.layout.pages.length - 1);
            this.renderPageTabs();
            this.renderKeypad();
            this.updateFillNumPadBtn();
            return;
          }
          const ren = e.target.closest('.tab-rename');
          if (ren) {
            e.stopPropagation();
            this.startInlineRename(btn, parseInt(ren.dataset.rename, 10));
            return;
          }
          if (idx !== this.currentPage) {
            this.switchToPage(idx, idx > this.currentPage ? 'left' : 'right');
          }
        });

        if (idx >= 2 && this.editMode) {
          btn.addEventListener('dblclick', (e) => {
            e.stopPropagation();
            this.startInlineRename(btn, idx);
          });
        }
      });

      // Update bottom-left switch button label ("更多" on numeric page, "数字" on others)
      const nextIdx = (this.currentPage + 1) % pages.length;
      this.el.btnSwitchPage.textContent = pages.length === 2
        ? (this.currentPage === 0 ? '更多' : '数字')
        : pages[nextIdx].name;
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
        btn.dataset.slotIdx = slotIdx;
        btn.title = this.editMode
          ? (locked ? '数字核心键已锁定' : `${mod.name}（点击替换 / 拖拽换位）`)
          : (mod.variants ? `${mod.name}（长按或右键展开更多）` : mod.name);

        let inner = mod.html || '';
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
        } else if (mod.action && mod.action.type === 'backspace') {
          // Hold backspace for smooth continuous delete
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
      switch (action.type) {
        case 'char': this.editor.insertChar(action.value); break;
        case 'text': this.editor.insertText(action.value); break;
        case 'fn': this.editor.insertFn(action.value); break;
        case 'template': this.editor.insertTemplate(action.value, action.preset || {}); break;
        case 'backspace': this.editor.backspace(); break;
        case 'clear':
          this.editor.clear();
          this.el.resultArea.innerHTML = '';
          break;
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
      this.el.btnEditMode.textContent = this.editMode ? '✓ 完成布局' : '🧩 自定义按键';
      this.el.keypadContainer.classList.toggle('edit-mode', this.editMode);
      this.el.editBanner.classList.toggle('open', this.editMode);
      this.renderPageTabs();
      this.renderEditPresets();
      this.renderKeypad();
      this.updateFillNumPadBtn();
      if (this.editMode) {
        this.showToast('拖拽非数字键可自由换位，点击可替换模块');
      }
    }

    renderEditPresets() {
      const presets = window.ModuleRegistry.PRESETS;
      const active = this.store.layout.activePreset;
      this.el.presetStrip.innerHTML = Object.entries(presets).map(([id, p]) => `
        <button class="preset-pill ${active === id ? 'active' : ''}" data-preset="${id}" title="${this.esc(p.desc)}">${this.esc(p.name)}</button>
      `).join('');

      this.el.presetStrip.querySelectorAll('.preset-pill').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.preset;
          this.store.applyPreset(id);
          if (this.currentPage >= this.store.layout.pages.length) this.currentPage = 0;
          this.renderEditPresets();
          this.renderPageTabs();
          this.renderKeypad('left');
          this.showToast(`已切换模块方案：${presets[id].name}`);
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
        item.addEventListener('click', () => {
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
    openSheet(title, actionsHtml, renderFn) {
      this.el.sheetTitle.textContent = title;
      this.el.sheetActions.innerHTML = actionsHtml || '';
      renderFn();
      this.el.modalBackdrop.classList.add('open');
    }

    closeSheet() {
      this.el.modalBackdrop.classList.remove('open');
    }

    openHistorySheet() {
      const clearBtnHtml = this.history.length > 0
        ? '<button class="res-mini-btn" id="btnClearHistory" style="color:var(--danger)">清空记录</button>'
        : '';
      this.openSheet('历史记录', clearBtnHtml, () => {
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
            this.editor.clear();
            EXAMPLES[gi].items[ii].build(this.editor);
            this.onFormulaChanged();
            this.closeSheet();
            this.evaluateNow();
          });
        });
      });
    }

    openHelpSheet() {
      this.openSheet('使用说明', '', () => {
        this.el.sheetBody.innerHTML = `
          <div class="help-section">
            <h4>1. 二维数学公式编辑与高精度计算</h4>
            <ul>
              <li>内置 <b>BigInt 任意精度引擎</b>（内部 76 位保护精度），杜绝 0.1+0.2 浮点误差，最高支持 <b>80 位有效数字</b>（点击精度胶囊随时切换）。</li>
              <li>同时支持精确分数、根式化简与特殊角精确值（如 sin(60°) = √3/2）。</li>
              <li>点击公式任意位置或使用 <span class="kbd">←</span> <span class="kbd">→</span> 移动光标进出分数、指数与根号。</li>
            </ul>
          </div>
          <div class="help-section">
            <h4>2. 快捷清空 & 右下角三角 ◢ 扩展键</h4>
            <p>输入公式后，公式栏底部右侧会出现圆形 <b>×</b> 按钮，点击即可一键全部清空；长按 <b>⌫</b> 可连续退格。</p>
            <p>带右下角小三角的按键（如 <b>□²</b>、<b>√□</b>、<b>□/□</b>、<b>x°</b>），<b>长按</b>或<b>鼠标右键</b>可弹出扩展菜单（如立方、任意次幂、n次方根、带分数）。</p>
          </div>
          <div class="help-section">
            <h4>3. 方程、方程组、不等式与求导</h4>
            <ul>
              <li><b>方程求解</b>：输入含 = 的方程（如 x²-2x-1=0、e^x=10）直接求精确根与高精度小数。</li>
              <li><b>方程组/不等式组</b>：点击 <b>换行</b>（或 <span class="kbd">Shift+Enter</span>）输入多行方程或不等式，自动求精确解或交集。</li>
              <li><b>符号求导</b>：在「更多」面板点击 <b>()'</b> 输入表达式自动求导并化简。</li>
            </ul>
          </div>
          <div class="help-section">
            <h4>4. 非数字按键完全模块化自定义</h4>
            <ul>
              <li>点击 <b>🧩 自定义按键</b> 进入布局编辑模式（12 个核心数字键保持固定锚点，其余所有按键均可自由调整）。</li>
              <li><b>拖拽换位</b>：按住任意非数字键拖到目标位置即可互换。</li>
              <li><b>点击替换</b>：点击任意非数字槽位，从 60+ 内置模块库选取，或在「自定义宏」中创建专属快捷按钮。</li>
              <li>支持一键切换场景方案（经典、高数微积分、方程、概率数论、工程）、新增自定义分页，以及 JSON 导出/导入备份。</li>
            </ul>
          </div>
          <div class="help-section">
            <h4>5. 实体键盘快捷键</h4>
            <p>支持直接键入数字、字母与运算符；<span class="kbd">Enter</span> 计算，<span class="kbd">Shift+Enter</span> 换行，<span class="kbd">Esc</span> 清空，<span class="kbd">^</span> 插入指数。</p>
          </div>
        `;
      });
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.calcApp = new CalculatorApp();
    // Native Android Back button integration
    window.handleAndroidBack = () => {
      const app = window.calcApp;
      if (!app) return false;
      if (app.activePopover) { app.closeVariantPopover(); return true; }
      if (app.el.modalBackdrop.classList.contains('open')) { app.closeSheet(); return true; }
      if (app.editMode) { app.toggleEditMode(); return true; }
      return false;
    };
  });
})();

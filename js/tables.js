/**
 * Deutsch Studio - Das Leben A1
 * Module: tables.js
 * Toàn bộ logic Tab 3: Luyện điền bảng Deklination & Konjugation,
 * đục lỗ, tự chuyển Umlaut, lưu lịch sử điểm và tạo bảng động từ mới.
 */

(function () {
  'use strict';

  const App = (window.DeutschApp = window.DeutschApp || {});

  let tableState = {
    category: 'deklination',
    deklinationMode: 'basic', // 'basic' | 'possessiv'
    deklinationCase: 'nominativ',
    konjugationTense: 'all', // 'all' | 'praesens' | 'perfekt' | 'praeteritum'
    verbSetId: 'set-1',
    blankRatio: 0.4,
    lastFocusedInput: null,
    currentCells: []
  };

  App.getAllVerbSets = () => {
    return [...window.DEUTSCH_DATA.DEFAULT_VERB_SETS, ...App.appData.customVerbSets];
  };

  App.getFilteredVerbSets = () => {
    const all = App.getAllVerbSets();
    if (tableState.konjugationTense === 'all') return all;
    return all.filter((s) => (s.tense || 'praesens') === tableState.konjugationTense);
  };

  App.populateVerbSetSelect = () => {
    const $ = App.$;
    const sel = $('verbSetSelect');
    const sets = App.getFilteredVerbSets();
    if (!sets.length) {
      sel.innerHTML = `<option value="">(Chưa có bộ động từ)</option>`;
      $('btnDeleteVerbSet').classList.add('hidden');
      return;
    }
    sel.innerHTML = sets.map((s) => `<option value="${App.escapeHtml(s.id)}">${App.escapeHtml(s.name)}</option>`).join('');
    if (!sets.some((s) => s.id === tableState.verbSetId)) {
      tableState.verbSetId = sets[0].id;
    }
    sel.value = tableState.verbSetId;
    const current = sets.find((s) => s.id === tableState.verbSetId);
    $('btnDeleteVerbSet').classList.toggle('hidden', Boolean(current?.isBuiltIn));
  };

  function getCurrentTableScoreKey() {
    if (tableState.category === 'deklination') {
      return tableState.deklinationMode === 'possessiv'
        ? `deklination:possessiv:${tableState.deklinationCase}`
        : `deklination:${tableState.deklinationCase}`;
    }
    if (tableState.category === 'pronomen') {
      return 'pronomen:personal';
    }
    return `konjugation:${tableState.verbSetId}`;
  }

  function formatLastScoreBadge(scoreKey) {
    const rec = App.appData.tableScores?.[scoreKey];
    if (!rec) return '';
    return `<span class="table-last-score" id="tableLastScoreBadge">🏆 Gần nhất: ${rec.correct}/${rec.total} (${rec.pct}%) • ${App.escapeHtml(rec.time || '')}</span>`;
  }

  function buildDrillTableHtml(columns, rows, prefix, blankRatio) {
    const totalCells = rows.length * columns.length;
    const indices = Array.from({ length: totalCells }, (_, i) => i);
    const blankCount = blankRatio >= 1 ? totalCells : Math.max(1, Math.round(totalCells * blankRatio));
    const blankSet = new Set(indices.sort(() => Math.random() - 0.5).slice(0, blankCount));

    let cellCounter = 0;
    const thead = `<thead><tr><th></th>${columns.map((c) => `<th>${App.escapeHtml(c)}</th>`).join('')}</tr></thead>`;
    const tbody = rows.map((row, rIdx) => {
      const tds = row.values.map((val, cIdx) => {
        const isBlank = blankSet.has(cellCounter++);
        if (!isBlank) {
          return `<td><span class="cell-given">${App.escapeHtml(val)}</span></td>`;
        }
        const cellId = `cell_${prefix}_${rIdx}_${cIdx}`;
        tableState.currentCells.push({
          id: cellId,
          answer: val,
          caseSensitive: Boolean(row.caseSensitive)
        });
        return `<td><input type="text" class="cell-input" id="${cellId}" autocomplete="off" spellcheck="false" /></td>`;
      }).join('');
      return `<tr><th>${App.escapeHtml(row.label)}</th>${tds}</tr>`;
    }).join('');

    return `<table class="drill-table">${thead}<tbody>${tbody}</tbody></table>`;
  }

  App.renderTableExercise = () => {
    const $ = App.$;
    const container = $('tableExerciseContainer');
    tableState.currentCells = [];
    $('tableScoreSummary').textContent = '';

    const ratio = parseFloat($('tableBlankLevel').value);
    tableState.blankRatio = ratio;
    const scoreKey = getCurrentTableScoreKey();
    const scoreBadge = formatLastScoreBadge(scoreKey);

    const pronomenHint = $('pronomenCaseHint');
    if (pronomenHint) pronomenHint.classList.toggle('hidden', tableState.category !== 'pronomen');

    let html = '';

    if (tableState.category === 'deklination') {
      const tableSource = tableState.deklinationMode === 'possessiv'
        ? window.DEUTSCH_DATA.DEKLINATION_POSSESSIV_TABLES
        : window.DEUTSCH_DATA.DEKLINATION_TABLES;
      const casesToRender = tableState.deklinationCase === 'all'
        ? ['nominativ', 'akkusativ', 'dativ']
        : [tableState.deklinationCase];

      casesToRender.forEach((caseKey, idx) => {
        const tbl = tableSource[caseKey];
        if (!tbl) return;
        if (idx === 0) {
          html += `<div class="drill-title-row"><div class="drill-section-title">${App.escapeHtml(tbl.title)}</div>${scoreBadge}</div>`;
        } else {
          html += `<div class="drill-section-title">${App.escapeHtml(tbl.title)}</div>`;
        }
        html += buildDrillTableHtml(tbl.columns, tbl.rows.map((r) => ({ label: r.label, values: r.values })), `${tableState.deklinationMode}_${caseKey}`, ratio);
      });
    } else if (tableState.category === 'pronomen') {
      const tbl = window.DEUTSCH_DATA.PRONOMEN_TABLE;
      if (tbl) {
        html += `<div class="drill-title-row"><div class="drill-section-title">${App.escapeHtml(tbl.title)}</div>${scoreBadge}</div>`;
        html += buildDrillTableHtml(
          tbl.columns,
          tbl.rows.map((r) => ({ label: r.label, values: r.values, caseSensitive: Boolean(r.caseSensitive) })),
          'pronomen_personal',
          ratio
        );
      }
    } else {
      App.populateVerbSetSelect();
      const filteredSets = App.getFilteredVerbSets();
      const set = filteredSets.find((s) => s.id === tableState.verbSetId) || filteredSets[0];
      if (set) {
        html += `<div class="drill-title-row"><div class="drill-section-title">${App.escapeHtml(set.name)}</div>${scoreBadge}</div>`;
        if (set.layout === 'perfekt' && Array.isArray(set.perfektRows)) {
          html += buildDrillTableHtml(
            set.columns || ['Trợ động từ (haben / sein)', 'Partizip II'],
            set.perfektRows.map((r) => ({ label: r.label, values: r.values })),
            set.id,
            ratio
          );
        } else {
          const rows = window.DEUTSCH_DATA.PRONOUNS.map((p) => ({
            label: p,
            values: set.rows[p] || set.verbs.map(() => '')
          }));
          html += buildDrillTableHtml(set.verbs, rows, set.id, ratio);
        }
      }
    }

    container.innerHTML = html;

    const inputs = Array.from(container.querySelectorAll('.cell-input'));
    inputs.forEach((inp, idx) => {
      inp.addEventListener('focus', () => {
        tableState.lastFocusedInput = inp;
      });
      inp.addEventListener('input', () => {
        App.applyAutoUmlaut(inp, $('toggleTableAutoUmlaut').checked);
        inp.classList.remove('is-correct', 'is-wrong');
        const corr = inp.parentElement.querySelector('.cell-correction');
        if (corr) corr.remove();
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const next = inputs[idx + 1];
          if (next) next.focus();
          else $('btnCheckTable').focus();
        }
      });
    });

    if (inputs.length) {
      tableState.lastFocusedInput = inputs[0];
    }
  };

  App.checkTableAnswers = () => {
    const $ = App.$;
    let correct = 0;
    const total = tableState.currentCells.length;
    if (!total) return;

    tableState.currentCells.forEach((cell) => {
      const inp = $(cell.id);
      if (!inp) return;
      const oldCorr = inp.parentElement.querySelector('.cell-correction');
      if (oldCorr) oldCorr.remove();

      let isOk = false;
      if (cell.caseSensitive) {
        const userExact = String(inp.value || '').trim().replace(/\s+/g, ' ');
        const expectedExact = String(cell.answer || '').trim().replace(/\s+/g, ' ');
        isOk = userExact === expectedExact;
      } else {
        const userVal = App.normalizeGermanAnswer(inp.value);
        const expected = App.normalizeGermanAnswer(cell.answer);
        isOk = userVal === expected || (expected === 'x' && (userVal === '-' || userVal === 'x'));
      }

      inp.classList.remove('is-correct', 'is-wrong');
      if (isOk) {
        correct++;
        inp.classList.add('is-correct');
      } else {
        inp.classList.add('is-wrong');
        const div = document.createElement('div');
        div.className = 'cell-correction';
        div.textContent = cell.answer;
        inp.parentElement.appendChild(div);
      }
    });

    const pct = Math.round((correct / total) * 100);
    const summary = $('tableScoreSummary');
    summary.style.color = pct === 100 ? 'var(--success)' : pct >= 70 ? 'var(--der)' : 'var(--warn)';
    summary.textContent = `Kết quả: ${correct} / ${total} ô đúng (${pct}%)`;

    const scoreKey = getCurrentTableScoreKey();
    if (!App.appData.tableScores || typeof App.appData.tableScores !== 'object') App.appData.tableScores = {};
    const nowLabel = new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
    App.appData.tableScores[scoreKey] = { correct, total, pct, time: nowLabel };
    App.saveData();

    const titleRow = $('tableExerciseContainer').querySelector('.drill-title-row');
    if (titleRow) {
      const existingBadge = titleRow.querySelector('#tableLastScoreBadge');
      const badgeHtml = formatLastScoreBadge(scoreKey);
      if (existingBadge) existingBadge.outerHTML = badgeHtml;
      else titleRow.insertAdjacentHTML('beforeend', badgeHtml);
    }
  };

  App.retryWrongTableCells = () => {
    const $ = App.$;
    let firstWrong = null;
    tableState.currentCells.forEach((cell) => {
      const inp = $(cell.id);
      if (!inp) return;
      if (inp.classList.contains('is-wrong')) {
        inp.value = '';
        inp.classList.remove('is-wrong');
        const corr = inp.parentElement.querySelector('.cell-correction');
        if (corr) corr.remove();
        if (!firstWrong) firstWrong = inp;
      }
    });
    if (firstWrong) {
      firstWrong.focus();
      App.toast('Đã xóa các ô sai để bạn điền lại!', 'info');
    } else {
      App.toast('Không có ô sai nào để làm lại.', 'success');
    }
  };

  App.revealTableAnswers = () => {
    const $ = App.$;
    tableState.currentCells.forEach((cell) => {
      const inp = $(cell.id);
      if (!inp) return;
      inp.value = cell.answer;
      inp.classList.remove('is-wrong');
      inp.classList.add('is-correct');
      const corr = inp.parentElement.querySelector('.cell-correction');
      if (corr) corr.remove();
    });
    $('tableScoreSummary').textContent = 'Đã hiển thị toàn bộ đáp án chuẩn.';
  };

  function buildNewVerbGrid(verbs, prefillRows = null) {
    const editor = App.$('newVerbTableEditor');
    if (!verbs.length) {
      editor.innerHTML = `<p class="muted small">Hãy nhập ít nhất 1 động từ.</p>`;
      return;
    }
    const thead = `<thead><tr><th>Ngôi</th>${verbs.map((v) => `<th>${App.escapeHtml(v)}</th>`).join('')}</tr></thead>`;
    const tbody = window.DEUTSCH_DATA.PRONOUNS.map((p) => {
      const cells = verbs.map((v, idx) => {
        const val = prefillRows?.[p]?.[idx] || '';
        return `<td><input type="text" class="cell-input new-verb-cell" data-pronoun="${App.escapeHtml(p)}" data-vidx="${idx}" value="${App.escapeHtml(val)}" /></td>`;
      }).join('');
      return `<tr><th>${App.escapeHtml(p)}</th>${cells}</tr>`;
    }).join('');
    editor.innerHTML = `<table class="drill-table" data-verbs='${App.escapeHtml(JSON.stringify(verbs))}'>${thead}<tbody>${tbody}</tbody></table>`;
  }

  // ==================== TABLE EVENTS ====================
  App.bindTableEvents = () => {
    const $ = App.$;

    $('tableCategorySwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      tableState.category = btn.dataset.cat;
      $('tableCategorySwitch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $('deklinationControls').classList.toggle('hidden', tableState.category !== 'deklination');
      $('konjugationControls').classList.toggle('hidden', tableState.category !== 'konjugation');
      const pronomenHint = $('pronomenCaseHint');
      if (pronomenHint) pronomenHint.classList.toggle('hidden', tableState.category !== 'pronomen');
      App.renderTableExercise();
    });

    const dekTypeBtns = $('deklinationTypeBtns');
    if (dekTypeBtns) {
      dekTypeBtns.addEventListener('click', (e) => {
        const btn = e.target.closest('.pill-btn');
        if (!btn) return;
        tableState.deklinationMode = btn.dataset.dekType;
        dekTypeBtns.querySelectorAll('.pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
        App.renderTableExercise();
      });
    }

    $('deklinationCaseBtns').addEventListener('click', (e) => {
      const btn = e.target.closest('.pill-btn');
      if (!btn) return;
      tableState.deklinationCase = btn.dataset.case;
      $('deklinationCaseBtns').querySelectorAll('.pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
      App.renderTableExercise();
    });

    const konjTenseBtns = $('konjugationTenseBtns');
    if (konjTenseBtns) {
      konjTenseBtns.addEventListener('click', (e) => {
        const btn = e.target.closest('.pill-btn');
        if (!btn) return;
        tableState.konjugationTense = btn.dataset.tense;
        konjTenseBtns.querySelectorAll('.pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
        App.renderTableExercise();
      });
    }

    $('verbSetSelect').addEventListener('change', (e) => {
      tableState.verbSetId = e.target.value;
      App.renderTableExercise();
    });

    $('btnDeleteVerbSet').addEventListener('click', () => {
      const idx = App.appData.customVerbSets.findIndex((s) => s.id === tableState.verbSetId);
      if (idx < 0) return;
      if (confirm('Xóa bộ động từ tùy chỉnh này?')) {
        App.appData.customVerbSets.splice(idx, 1);
        tableState.verbSetId = 'set-1';
        App.saveData();
        App.renderTableExercise();
        App.toast('Đã xóa bộ động từ.', 'info');
      }
    });

    $('tableBlankLevel').addEventListener('change', App.renderTableExercise);
    $('btnRegenerateBlanks').addEventListener('click', App.renderTableExercise);
    $('btnCheckTable').addEventListener('click', App.checkTableAnswers);
    $('btnRetryWrongCells').addEventListener('click', App.retryWrongTableCells);
    $('btnRevealTable').addEventListener('click', App.revealTableAnswers);

    $('tableUmlautBar').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-char]');
      if (!btn) return;
      App.insertCharAtCursor(tableState.lastFocusedInput, btn.dataset.char);
    });

    // New Custom Verb Set Modal
    $('btnOpenNewVerbSetModal').addEventListener('click', () => {
      $('inputVerbSetName').value = '';
      $('inputVerbSetList').value = '';
      $('newVerbTableEditor').innerHTML = `<p class="muted small">Nhập danh sách động từ rồi bấm <strong>AI sinh bảng chuẩn</strong> hoặc bấm <strong>Tạo khung nhập tay</strong>.</p>`;
      App.openModal('modalNewVerbSet');
    });

    $('btnManualVerbGrid').addEventListener('click', () => {
      const verbs = $('inputVerbSetList').value.split(/[,;\n]+/).map((v) => v.trim()).filter(Boolean);
      buildNewVerbGrid(verbs);
    });

    $('btnAiGenVerbTable').addEventListener('click', async () => {
      const verbs = $('inputVerbSetList').value.split(/[,;\n]+/).map((v) => v.trim()).filter(Boolean);
      if (!verbs.length) {
        App.toast('Hãy nhập ít nhất 1 động từ nguyên mẫu.', 'warn');
        return;
      }
      const btn = $('btnAiGenVerbTable');
      btn.disabled = true;
      btn.textContent = '⏳ AI đang chia...';
      try {
        const prompt = `Chia thì hiện tại (Präsens) chuẩn tiếng Đức cho danh sách động từ: ${JSON.stringify(verbs)}.
Nếu là động từ tách (VD: einkaufen), ghi dạng "kaufe ein".
Trả về JSON theo đúng cấu trúc sau (mỗi mảng có độ dài bằng số động từ theo đúng thứ tự):
{
  "ich": [...],
  "du": [...],
  "er/sie/es": [...],
  "wir": [...],
  "ihr": [...],
  "sie/Sie": [...]
}`;
        const rows = await App.callAI(prompt, true, { tier: 'fast', maxOutputTokens: 700 });
        buildNewVerbGrid(verbs, rows);
        App.toast('AI đã sinh bảng chia động từ chuẩn!', 'success');
      } catch (err) {
        App.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ AI sinh bảng chuẩn';
      }
    });

    $('btnSaveVerbSet').addEventListener('click', () => {
      const name = $('inputVerbSetName').value.trim();
      const tbl = $('newVerbTableEditor').querySelector('table');
      if (!name) {
        App.toast('Hãy đặt tên cho bộ động từ.', 'warn');
        return;
      }
      if (!tbl) {
        App.toast('Hãy bấm "AI sinh bảng chuẩn" hoặc "Tạo khung nhập tay" trước khi lưu.', 'warn');
        return;
      }
      const verbs = JSON.parse(tbl.dataset.verbs || '[]');
      const rows = {};
      window.DEUTSCH_DATA.PRONOUNS.forEach((p) => {
        rows[p] = verbs.map((_, idx) => {
          const inp = tbl.querySelector(`input[data-pronoun="${p}"][data-vidx="${idx}"]`);
          return (inp?.value || '').trim();
        });
      });

      const newSet = { id: App.uid('vset'), name, isBuiltIn: false, verbs, rows };
      App.appData.customVerbSets.push(newSet);
      tableState.verbSetId = newSet.id;
      App.saveData();
      App.closeModal('modalNewVerbSet');
      App.renderTableExercise();
      App.toast(`Đã lưu bộ động từ "${name}"!`, 'success');
    });
  };
})();

/**
 * Deutsch Studio - Das Leben A1
 * Module: grammar.js
 * Toàn bộ logic Tab 4 (Kho Ngữ Pháp) và Tab 5 (Ôn Tập Ngữ Pháp:
 * nhớ lại công thức, dịch tự gõ & ghép thẻ từ, AI đổi 5 câu và AI chấm sửa lỗi).
 */

(function () {
  'use strict';

  const App = (window.DeutschApp = window.DeutschApp || {});

  let hideAllFormulas = false;
  let maskedGrammarIds = new Set();
  let selectedGrammarIds = new Set();
  let lastFilteredGrammarIds = [];
  let selectedReviewGrammarId = '';
  let translationMode = 'type';
  let lastFocusedTransInput = null;
  let chipStates = {};

  function syncGrammarSelectionUi() {
    const $ = App.$;
    const validIds = new Set(App.appData.grammar.map((g) => g.id));
    for (const id of selectedGrammarIds) {
      if (!validIds.has(id)) selectedGrammarIds.delete(id);
    }
    const count = selectedGrammarIds.size;
    $('grammarBulkBar').classList.toggle('hidden', count === 0);
    $('grammarBulkCount').textContent = `Đã chọn ${count} cấu trúc`;

    const allVisibleSelected = lastFilteredGrammarIds.length > 0 && lastFilteredGrammarIds.every((id) => selectedGrammarIds.has(id));
    $('btnSelectAllGrammar').textContent = allVisibleSelected ? '⬜ Bỏ chọn tất cả' : '☑️ Chọn tất cả';
  }

  // ==================== TAB 4: GRAMMAR BANK ====================
  App.renderGrammarTab = () => {
    const $ = App.$;
    const total = App.appData.grammar.length;
    const mastered = App.appData.grammar.filter((g) => g.mastered).length;
    const pct = total ? Math.round((mastered / total) * 100) : 0;

    $('grammarProgressText').textContent = `Đã học: ${mastered} / ${total} cấu trúc (${pct}%)`;
    $('grammarProgressFill').style.width = `${pct}%`;

    const q = $('grammarSearch').value.trim().toLowerCase();
    const fEinheit = $('filterGrammarEinheit').value;
    const fStatus = $('filterGrammarStatus').value;

    const filtered = App.appData.grammar.filter((g) => {
      if (q) {
        const hay = `${g.title} ${g.formula} ${g.explanation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (fEinheit && g.einheit !== fEinheit) return false;
      if (fStatus === 'mastered' && !g.mastered) return false;
      if (fStatus === 'unmastered' && g.mastered) return false;
      return true;
    });

    lastFilteredGrammarIds = filtered.map((g) => g.id);
    syncGrammarSelectionUi();

    const listEl = $('grammarList');
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;">Chưa có cấu trúc ngữ pháp phù hợp.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((g) => {
      const isMasked = hideAllFormulas || maskedGrammarIds.has(g.id);
      const isSelected = selectedGrammarIds.has(g.id);
      const examplesHtml = (g.examples || []).map((ex) => {
        const germanPart = ex.split(/\s+[—–-]\s+/)[0].trim();
        return `<li>${App.escapeHtml(ex)}<button type="button" class="btn-speak-inline" data-speak-grammar="${App.escapeHtml(germanPart)}" title="Nghe phát âm tiếng Đức">🔊</button></li>`;
      }).join('');
      return `
        <article class="grammar-card ${g.mastered ? 'is-mastered' : ''} ${isSelected ? 'is-selected' : ''}" data-grammar-card="${g.id}">
          <div class="grammar-card-head">
            <div class="card-select-wrap">
              <input type="checkbox" class="card-select-cb" data-select-grammar="${g.id}" ${isSelected ? 'checked' : ''} aria-label="Chọn cấu trúc ${App.escapeHtml(g.title)}" />
              <div>
                <span class="tag-einheit">${App.escapeHtml(g.einheit)}</span>
                <h3>${App.escapeHtml(g.title)}</h3>
              </div>
            </div>
            <div style="display:flex; gap:4px;">
              <button type="button" class="icon-btn" data-gaction="toggle-mask" data-id="${g.id}" title="Ẩn/Hiện công thức">
                ${isMasked ? '👁️ Hiện' : '🙈 Ẩn'}
              </button>
              <button type="button" class="icon-btn ${g.mastered ? 'active-success' : ''}" data-gaction="toggle-master" data-id="${g.id}" title="${g.mastered ? 'Đánh dấu chưa học' : 'Đánh dấu đã học'}">
                ${g.mastered ? '✅' : '○'}
              </button>
              <button type="button" class="icon-btn" data-gaction="edit" data-id="${g.id}" title="Sửa">✏️</button>
              <button type="button" class="icon-btn danger" data-gaction="delete" data-id="${g.id}" title="Xóa">🗑️</button>
            </div>
          </div>

          <div class="formula-box ${isMasked ? 'masked' : ''}" data-gaction="toggle-mask" data-id="${g.id}" title="Click để ẩn/hiện công thức">
            ${App.escapeHtml(g.formula)}
          </div>

          ${g.explanation ? `<p class="muted" style="font-size: 13px;">${App.escapeHtml(g.explanation)}</p>` : ''}
          ${examplesHtml ? `<ul class="grammar-examples">${examplesHtml}</ul>` : ''}

          <div class="grammar-practice-btns">
            <button type="button" class="btn btn-secondary btn-xs" data-gaction="practice-5" data-id="${g.id}">📝 5 câu luyện dịch</button>
            <button type="button" class="btn btn-ai btn-xs" data-gaction="practice-ai" data-id="${g.id}">✨ Đặt câu AI</button>
            <button type="button" class="btn btn-outline btn-xs" data-gaction="review-struct" data-id="${g.id}">🧠 Ôn cấu trúc</button>
          </div>
        </article>
      `;
    }).join('');
  };

  function resetGrammarForm() {
    const $ = App.$;
    $('grammarEditId').value = '';
    $('grammarForm').reset();
    $('grammarFormTitle').textContent = 'Thêm cấu trúc ngữ pháp mới';
    $('btnSaveGrammar').textContent = '➕ Lưu cấu trúc';
    $('btnCancelEditGrammar').classList.add('hidden');
  }

  function startEditGrammar(id) {
    const $ = App.$;
    const g = App.appData.grammar.find((x) => x.id === id);
    if (!g) return;
    $('grammarEditId').value = g.id;
    $('grammarTitle').value = g.title;
    $('grammarEinheit').value = g.einheit || 'Einheit 1';
    $('grammarFormula').value = g.formula;
    $('grammarExplanation').value = g.explanation || '';
    $('grammarExamples').value = (g.examples || []).join('\n');
    $('grammarFormTitle').textContent = `Đang sửa: ${g.title}`;
    $('btnSaveGrammar').textContent = '💾 Cập nhật cấu trúc';
    $('btnCancelEditGrammar').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function aiQuickFillGrammar() {
    const $ = App.$;
    const title = $('grammarTitle').value.trim();
    if (!title) {
      App.toast('Hãy nhập Tên cấu trúc ngữ pháp trước.', 'warn');
      $('grammarTitle').focus();
      return;
    }
    const btn = $('btnAiQuickFillGrammar');
    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ Đang gọi AI...';
    try {
      const prompt = `Bạn là giáo viên tiếng Đức theo giáo trình Das Leben A1 (Cornelsen).
Hãy tạo thẻ ngữ pháp cho cấu trúc: "${title}".
Trả về JSON duy nhất:
{
  "formula": "Công thức tổng quát ngắn gọn bằng thuật ngữ tiếng Đức (VD: Subjekt + Modalverb + ... + Infinitiv)",
  "explanation": "Giải thích cách dùng bằng tiếng Việt ngắn gọn, dễ hiểu cho người mới học A1",
  "einheit": "Einheit 1" đến "Einheit 16",
  "examples": ["Câu tiếng Đức 1. — Nghĩa tiếng Việt 1.", "Câu tiếng Đức 2. — Nghĩa tiếng Việt 2.", "Câu tiếng Đức 3. — Nghĩa tiếng Việt 3."],
  "sentences": [
    {"vi": "Câu tiếng Việt 1 trình độ A1", "de": "Câu dịch tiếng Đức chuẩn 1."},
    {"vi": "Câu tiếng Việt 2", "de": "Câu dịch tiếng Đức chuẩn 2."},
    {"vi": "Câu tiếng Việt 3", "de": "Câu dịch tiếng Đức chuẩn 3."},
    {"vi": "Câu tiếng Việt 4", "de": "Câu dịch tiếng Đức chuẩn 4."},
    {"vi": "Câu tiếng Việt 5", "de": "Câu dịch tiếng Đức chuẩn 5."}
  ]
}`;
      const rawRes = await App.callAI(prompt, true, { tier: 'fast', maxOutputTokens: 800 });
      const res = Array.isArray(rawRes) ? rawRes[0] : rawRes;
      if (!res || typeof res !== 'object') {
        throw new Error('Dữ liệu ngữ pháp AI trả về không đúng định dạng JSON.');
      }
      if (res.formula) $('grammarFormula').value = String(res.formula).trim();
      if (res.explanation) $('grammarExplanation').value = String(res.explanation).trim();
      const validEinheits = Array.from({ length: 16 }, (_, i) => `Einheit ${i + 1}`);
      if (validEinheits.includes(String(res.einheit || '').trim())) {
        $('grammarEinheit').value = String(res.einheit).trim();
      }
      if (Array.isArray(res.examples)) {
        $('grammarExamples').value = res.examples.map((ex) => String(ex || '').trim()).filter(Boolean).join('\n');
      }
      const cleanSentences = Array.isArray(res.sentences)
        ? res.sentences
            .filter((s) => s && typeof s === 'object' && (s.vi || s.de))
            .slice(0, 5)
            .map((s) => ({ vi: String(s.vi || '').trim(), de: String(s.de || '').trim() }))
        : [];
      $('grammarForm').dataset.aiSentences = JSON.stringify(cleanSentences);
      App.toast('AI đã điền công thức, giải thích và ví dụ!', 'success');
    } catch (err) {
      App.toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  }

  // ==================== TAB 5: GRAMMAR REVIEW ====================
  App.renderGrammarReviewTab = (autoTriggerAi = false) => {
    const $ = App.$;
    if (App.stopPronunciationRecording) App.stopPronunciationRecording();
    const sel = $('reviewGrammarSelect');
    const filterEl = $('filterReviewGrammarStatus');
    const emptyEl = $('grammarReviewEmpty');
    const bodyEl = $('grammarReviewBody');
    const fStatus = filterEl ? filterEl.value : '';

    if (!App.appData.grammar.length) {
      sel.innerHTML = `<option value="">— Chưa có cấu trúc —</option>`;
      sel.disabled = true;
      emptyEl.innerHTML = 'Chưa có cấu trúc ngữ pháp nào. Hãy thêm ở tab <strong>Kho Ngữ Pháp</strong> trước nhé!';
      emptyEl.classList.remove('hidden');
      bodyEl.classList.add('hidden');
      App.renderAiErrorNotebook();
      return;
    }

    const filtered = App.appData.grammar.filter((g) => {
      if (fStatus === 'mastered') return Boolean(g.mastered);
      if (fStatus === 'unmastered') return !g.mastered;
      return true;
    });

    if (!filtered.length) {
      sel.innerHTML = `<option value="">— Không có cấu trúc phù hợp —</option>`;
      sel.disabled = true;
      if (fStatus === 'unmastered') {
        emptyEl.innerHTML = '🎉 Tuyệt vời! Không còn cấu trúc <strong>Chưa học</strong> nào. Hãy đổi bộ lọc sang <strong>Tất cả trạng thái</strong> hoặc <strong>Đã học</strong> để ôn lại.';
      } else if (fStatus === 'mastered') {
        emptyEl.innerHTML = 'Chưa có cấu trúc nào được đánh dấu <strong>Đã học</strong>. Hãy chọn <strong>Tất cả trạng thái</strong> hoặc <strong>Chưa học</strong> để bắt đầu ôn tập.';
      } else {
        emptyEl.innerHTML = 'Không có cấu trúc ngữ pháp phù hợp với bộ lọc hiện tại.';
      }
      emptyEl.classList.remove('hidden');
      bodyEl.classList.add('hidden');
      App.renderAiErrorNotebook();
      return;
    }

    sel.disabled = false;
    emptyEl.classList.add('hidden');
    bodyEl.classList.remove('hidden');

    sel.innerHTML = filtered.map((g) => {
      const statusLabel = g.mastered ? '✅ Đã học' : '○ Chưa học';
      return `<option value="${g.id}">${statusLabel} • ${App.escapeHtml(g.einheit)} — ${App.escapeHtml(g.title)}</option>`;
    }).join('');
    if (!filtered.some((g) => g.id === selectedReviewGrammarId)) {
      selectedReviewGrammarId = filtered[0].id;
    }
    sel.value = selectedReviewGrammarId;

    const g = filtered.find((x) => x.id === selectedReviewGrammarId);
    $('rgEinheitBadge').textContent = g.einheit;
    $('rgTitle').textContent = g.title;
    $('rgExplanation').textContent = g.explanation || 'Hãy tự nhớ lại công thức tổng quát của cấu trúc này.';
    $('rgFormulaInput').value = '';
    $('rgFormulaFeedback').classList.add('hidden');

    const statusBadge = $('rgStatusBadge');
    if (statusBadge) {
      statusBadge.textContent = g.mastered ? '✅ Đã học' : '○ Chưa học';
      statusBadge.classList.toggle('is-mastered', Boolean(g.mastered));
    }
    const toggleBtn = $('btnToggleReviewGrammarMaster');
    if (toggleBtn) {
      toggleBtn.textContent = g.mastered ? '↩️ Đánh dấu chưa học' : '✅ Đánh dấu đã học';
      toggleBtn.classList.toggle('btn-mastered-active', Boolean(g.mastered));
    }

    renderGrammarReviewExamples(g);
    renderTranslationSentences(g);
    App.renderAiErrorNotebook();

    if (autoTriggerAi) {
      aiGenerate5Sentences();
    }
  };

  App.renderAiErrorNotebook = () => {
    const $ = App.$;
    const listEl = $('aiErrorNotebookList');
    const countBadge = $('aiErrorCountBadge');
    const clearBtn = $('btnClearAllAiErrors');
    if (!listEl) return;

    const logs = Array.isArray(App.appData.aiErrorLogs) ? App.appData.aiErrorLogs : [];
    if (countBadge) countBadge.textContent = logs.length;
    if (clearBtn) clearBtn.classList.toggle('hidden', logs.length === 0);

    if (!logs.length) {
      listEl.innerHTML = `<div class="empty-state" style="padding: 18px;">Chưa có lỗi nào được ghi nhận. Khi bạn dùng <strong>AI chấm &amp; sửa lỗi</strong> hoặc <strong>AI Roleplay</strong>, các lỗi ngữ pháp hay gặp sẽ tự động được tổng hợp tại đây!</div>`;
      return;
    }

    const sorted = [...logs].sort((a, b) => (b.count || 1) - (a.count || 1) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    listEl.innerHTML = sorted.map((item) => `
      <div class="error-log-item" data-err-id="${App.escapeHtml(item.id)}">
        <div class="error-log-top">
          <div class="error-log-badges">
            <span class="meta-tag tag-wrong">Mắc ${item.count} lần</span>
            <span class="meta-tag tag-einheit">${App.escapeHtml(item.source || 'AI')}</span>
            ${item.topic ? `<span class="meta-tag">${App.escapeHtml(item.topic)}</span>` : ''}
          </div>
          <button type="button" class="btn btn-ghost btn-xs" data-del-ai-err="${App.escapeHtml(item.id)}" title="Đánh dấu đã khắc phục và xóa">✓ Đã khắc phục</button>
        </div>
        <div class="error-log-text">${App.escapeHtml(item.errorText)}</div>
        ${(item.wrongExample || item.correctExample) ? `
          <div class="error-log-examples">
            ${item.wrongExample ? `<div class="err-ex-wrong">❌ <strong>Sai:</strong> ${App.escapeHtml(item.wrongExample)}</div>` : ''}
            ${item.correctExample ? `<div class="err-ex-correct">✅ <strong>Đúng:</strong> ${App.escapeHtml(item.correctExample)} <button type="button" class="btn-speak-inline" data-speak-err-correct="${App.escapeHtml(item.correctExample)}" title="Nghe câu đúng">🔊</button></div>` : ''}
          </div>
        ` : ''}
      </div>
    `).join('');
  };

  function buildChipStateForSentence(idx, germanSentence) {
    const tokens = germanSentence
      .replace(/([?.!,])/g, ' $1')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const pool = tokens
      .map((text, i) => ({ id: `tok_${idx}_${i}`, text, used: false }))
      .sort(() => Math.random() - 0.5);
    chipStates[idx] = { pool, selected: [] };
  }

  function renderGrammarReviewExamples(g) {
    const $ = App.$;
    const section = $('rgExamplesSection');
    const listEl = $('rgExamplesList');
    if (!section || !listEl) return;

    const examples = Array.isArray(g.examples) ? g.examples.filter((x) => String(x || '').trim()) : [];
    if (!examples.length) {
      section.classList.add('hidden');
      listEl.innerHTML = '';
      return;
    }

    section.classList.remove('hidden');
    listEl.innerHTML = examples.map((ex, idx) => {
      const parts = String(ex).split(/\s+[—–-]\s+/);
      const germanPart = (parts[0] || '').trim();
      const vietPart = parts.slice(1).join(' — ').trim();
      return `
        <div class="rg-example-item">
          <div class="rg-example-row">
            <div class="rg-example-text">
              <div class="rg-example-de">${App.escapeHtml(germanPart)}</div>
              ${vietPart ? `<div class="rg-example-vi muted small">${App.escapeHtml(vietPart)}</div>` : ''}
            </div>
            <div class="rg-example-btns">
              <button type="button" class="btn btn-ghost btn-xs" data-rg-speak="${App.escapeHtml(germanPart)}" title="Nghe phát âm mẫu (de-DE)">🔊 Nghe</button>
              <button type="button" class="btn btn-mic btn-xs" data-rg-pronounce="${App.escapeHtml(germanPart)}" data-rg-ex-idx="${idx}" title="Thu âm và để Gemini AI chấm phát âm">🎤 Luyện phát âm</button>
            </div>
          </div>
          <div id="rgExPronounce_${idx}" class="pronounce-result-wrap hidden"></div>
        </div>
      `;
    }).join('');
  }

  function renderTranslationSentences(g) {
    const $ = App.$;
    const container = $('translationSentencesList');
    const sentences = (g.sentences && g.sentences.length)
      ? g.sentences.slice(0, 5)
      : [{ vi: 'Chưa có câu luyện dịch mẫu cho cấu trúc này. Hãy bấm "AI đổi bộ 5 câu mới"!', de: '' }];

    $('translationTypeTools').classList.toggle('hidden', translationMode !== 'type');
    chipStates = {};

    container.innerHTML = sentences.map((s, idx) => {
      if (s.de) buildChipStateForSentence(idx, s.de);
      return `
        <div class="sentence-item" data-sidx="${idx}">
          <div class="sentence-vi">
            <span class="sentence-num">${idx + 1}</span>
            <span>${App.escapeHtml(s.vi)}</span>
          </div>

          ${translationMode === 'type' ? `
            <input type="text" class="trans-input" id="transInput_${idx}" placeholder="Nhập câu dịch tiếng Đức của bạn..." autocomplete="off" />
          ` : `
            <div class="chip-answer-zone" id="chipAnswer_${idx}"><span class="muted small">Click các thẻ từ bên dưới để ghép câu...</span></div>
            <div class="chip-bank" id="chipBank_${idx}"></div>
          `}

          <div class="sentence-actions">
            <button type="button" class="btn btn-secondary btn-xs" data-saction="check-local" data-sidx="${idx}">✅ Kiểm tra nhanh</button>
            <button type="button" class="btn btn-ai btn-xs" data-saction="ai-grade" data-sidx="${idx}">✨ AI chấm &amp; sửa lỗi</button>
            ${s.de ? `<button type="button" class="btn btn-ghost btn-xs" data-saction="show-ref" data-sidx="${idx}">👁️ Đáp án gợi ý</button>` : ''}
            ${translationMode === 'chips' ? `<button type="button" class="btn btn-ghost btn-xs" data-saction="reset-chips" data-sidx="${idx}">🔄 Xếp lại</button>` : ''}
          </div>
          <div id="transFeedback_${idx}" class="ai-grade-box hidden"></div>
          <div id="transPronounce_${idx}" class="pronounce-result-wrap hidden"></div>
        </div>
      `;
    }).join('');

    if (translationMode === 'type') {
      container.querySelectorAll('.trans-input').forEach((inp) => {
        inp.addEventListener('focus', () => {
          lastFocusedTransInput = inp;
        });
        inp.addEventListener('input', () => {
          App.applyAutoUmlaut(inp, $('toggleTransAutoUmlaut').checked);
        });
      });
    } else {
      sentences.forEach((s, idx) => {
        if (s.de) renderChipUi(idx);
      });
    }
  }

  function renderChipUi(idx) {
    const $ = App.$;
    const st = chipStates[idx];
    if (!st) return;
    const ansEl = $(`chipAnswer_${idx}`);
    const bankEl = $(`chipBank_${idx}`);
    if (!ansEl || !bankEl) return;

    if (!st.selected.length) {
      ansEl.innerHTML = `<span class="muted small">Click các thẻ từ bên dưới để ghép câu...</span>`;
    } else {
      ansEl.innerHTML = st.selected.map((tok, pos) => `
        <button type="button" class="word-chip in-answer" data-chip-remove="${pos}">${App.escapeHtml(tok.text)}</button>
      `).join('');
      ansEl.querySelectorAll('[data-chip-remove]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pos = Number(btn.dataset.chipRemove);
          const [removed] = st.selected.splice(pos, 1);
          const poolItem = st.pool.find((p) => p.id === removed.id);
          if (poolItem) poolItem.used = false;
          renderChipUi(idx);
        });
      });
    }

    bankEl.innerHTML = st.pool.map((tok) => `
      <button type="button" class="word-chip ${tok.used ? 'used' : ''}" data-chip-add="${tok.id}">${App.escapeHtml(tok.text)}</button>
    `).join('');
    bankEl.querySelectorAll('[data-chip-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const poolItem = st.pool.find((p) => p.id === btn.dataset.chipAdd);
        if (!poolItem || poolItem.used) return;
        poolItem.used = true;
        st.selected.push({ id: poolItem.id, text: poolItem.text });
        renderChipUi(idx);
      });
    });
  }

  function getUserTranslation(idx) {
    if (translationMode === 'type') {
      return (App.$(`transInput_${idx}`)?.value || '').trim();
    }
    const st = chipStates[idx];
    if (!st) return '';
    return st.selected.map((t) => t.text).join(' ').replace(/\s+([?.!,])/g, '$1').trim();
  }

  async function aiGenerate5Sentences() {
    const $ = App.$;
    const g = App.appData.grammar.find((x) => x.id === selectedReviewGrammarId);
    if (!g) return;
    const btn = $('btnAiNew5Sentences');
    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ AI đang tạo 5 câu...';
    try {
      const sampleWords = App.appData.vocab.slice(0, 15).map((v) => v.word).join(', ');
      const prompt = `Bạn là giáo viên tiếng Đức theo giáo trình Das Leben A1.
Hãy tạo đúng 5 câu luyện dịch Việt - Đức mới, trình độ A1, để luyện cấu trúc ngữ pháp:
- Tên cấu trúc: ${g.title}
- Công thức: ${g.formula}
- Giải thích: ${g.explanation}
(Có thể lồng ghép tự nhiên vài từ vựng A1 như: ${sampleWords || 'Apfel, Brot, Kaffee, Deutsch, einkaufen'})
Trả về JSON là mảng đúng 5 phần tử:
[
  {"vi": "Câu tiếng Việt 1", "de": "Câu tiếng Đức chuẩn A1 1."}
]`;
      const rawRes = await App.callAI(prompt, true, { tier: 'fast', maxOutputTokens: 700 });
      const list = Array.isArray(rawRes)
        ? rawRes
        : (Array.isArray(rawRes?.sentences) ? rawRes.sentences : (Array.isArray(rawRes?.items) ? rawRes.items : null));
      if (!Array.isArray(list) || !list.length) throw new Error('AI không trả về danh sách câu hợp lệ.');
      g.sentences = list
        .filter((s) => s && typeof s === 'object' && (s.vi || s.de))
        .slice(0, 5)
        .map((s) => ({ vi: String(s.vi || '').trim(), de: String(s.de || '').trim() }));
      if (!g.sentences.length) throw new Error('AI không trả về câu luyện dịch hợp lệ.');
      App.saveData();
      renderTranslationSentences(g);
      App.toast('Đã tạo bộ 5 câu luyện dịch mới!', 'success');
    } catch (err) {
      App.toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  }

  async function aiGradeSentence(idx, btnEl) {
    const g = App.appData.grammar.find((x) => x.id === selectedReviewGrammarId);
    if (!g) return;
    const s = g.sentences?.[idx];
    if (!s) return;

    const userAns = getUserTranslation(idx);
    if (!userAns) {
      App.toast('Hãy nhập hoặc ghép câu tiếng Đức trước khi bấm AI chấm!', 'warn');
      return;
    }

    const oldText = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = '⏳ Đang chấm...';
    const fbEl = App.$(`transFeedback_${idx}`);

    try {
      const prompt = `Bạn là giáo viên tiếng Đức A1 nghiêm túc và tận tâm (giáo trình Das Leben A1).
Cấu trúc đang luyện: ${g.title} (${g.formula})
Câu tiếng Việt cần dịch: "${s.vi}"
Đáp án tham khảo: "${s.de}"
Câu học viên dịch: "${userAns}"

Hãy chấm điểm và nhận xét bằng tiếng Việt, trả về JSON:
{
  "score": 0 đến 10,
  "isCorrect": true/false,
  "errors": ["Chỉ rõ từng lỗi về chia động từ (Konjugation), giống der/die/das, cách Nominativ/Akkusativ, hoặc vị trí động từ V2/cuối câu. Nếu đúng hoàn toàn thì để mảng rỗng."],
  "corrected": "Câu tiếng Đức đã sửa hoàn chỉnh tự nhiên nhất ở trình độ A1",
  "tip": "1 câu nhận xét/động viên ngắn gọn"
}`;
      const rawRes = await App.callAI(prompt, true, { tier: 'accurate', maxOutputTokens: 700 });
      const res = Array.isArray(rawRes) ? rawRes[0] : rawRes;
      if (!res || typeof res !== 'object') {
        throw new Error('Phản hồi chấm điểm từ AI không đúng định dạng JSON.');
      }
      fbEl.classList.remove('hidden');
      const errorsList = Array.isArray(res.errors)
        ? res.errors.map((e) => String(e || '').trim()).filter(Boolean)
        : [];
      const errorsHtml = errorsList.length
        ? `<ul>${errorsList.map((e) => `<li>${App.escapeHtml(e)}</li>`).join('')}</ul>`
        : `<p style="color: var(--success); margin: 4px 0;">Không có lỗi ngữ pháp! Rất xuất sắc.</p>`;

      const correctedSentence = String(res.corrected || s.de || '').trim();
      const scoreVal = res.score !== undefined && res.score !== null && !Number.isNaN(Number(res.score))
        ? Number(res.score)
        : (res.isCorrect ? 10 : 0);
      if (errorsList.length && typeof App.logAiErrors === 'function') {
        App.logAiErrors(errorsList, {
          wrongExample: userAns,
          correctExample: correctedSentence,
          source: 'Ôn Tập Ngữ Pháp',
          topic: g.title
        });
      }
      fbEl.innerHTML = `
        <h4>${res.isCorrect ? '✅' : '📝'} Điểm AI: ${App.escapeHtml(scoreVal)}/10</h4>
        ${errorsHtml}
        <p style="margin: 6px 0 4px;"><strong>Câu sửa chuẩn:</strong> <span style="color: var(--success); font-weight: 700;">${App.escapeHtml(correctedSentence)}</span><button type="button" class="btn-speak-inline" data-saction="speak-ai-corrected" data-sidx="${idx}" data-speak-text="${App.escapeHtml(correctedSentence)}" title="Nghe phát âm tiếng Đức">🔊</button> <button type="button" class="btn btn-mic btn-xs" style="margin-left:4px;" data-saction="pronounce-ai-corrected" data-sidx="${idx}" data-speak-text="${App.escapeHtml(correctedSentence)}" title="Luyện phát âm câu chuẩn này">🎤 Luyện phát âm</button></p>
        ${res.tip ? `<p class="muted small">💡 ${App.escapeHtml(res.tip)}</p>` : ''}
      `;
    } catch (err) {
      App.toast(err.message, 'error');
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = oldText;
    }
  }

  // ==================== GRAMMAR EVENTS ====================
  App.bindGrammarEvents = () => {
    const $ = App.$;

    // Tab 4: Grammar Form & List
    $('grammarForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const editId = $('grammarEditId').value;
      const examples = $('grammarExamples').value.split('\n').map((l) => l.trim()).filter(Boolean);
      let aiSentences = [];
      try {
        aiSentences = JSON.parse($('grammarForm').dataset.aiSentences || '[]');
      } catch (_) {}

      const payload = {
        title: $('grammarTitle').value.trim(),
        einheit: $('grammarEinheit').value,
        formula: $('grammarFormula').value.trim(),
        explanation: $('grammarExplanation').value.trim(),
        examples
      };
      if (!payload.title || !payload.formula) return;

      if (editId) {
        const idx = App.appData.grammar.findIndex((g) => g.id === editId);
        if (idx >= 0) {
          App.appData.grammar[idx] = { ...App.appData.grammar[idx], ...payload };
          App.toast('Đã cập nhật cấu trúc ngữ pháp.', 'success');
        }
      } else {
        App.appData.grammar.unshift({
          id: App.uid('gram'),
          ...payload,
          mastered: false,
          sentences: aiSentences
        });
        App.toast('Đã thêm cấu trúc ngữ pháp mới!', 'success');
      }
      delete $('grammarForm').dataset.aiSentences;
      resetGrammarForm();
      App.saveData();
      App.renderGrammarTab();
    });

    $('btnCancelEditGrammar').addEventListener('click', resetGrammarForm);
    $('btnAiQuickFillGrammar').addEventListener('click', aiQuickFillGrammar);

    $('btnToggleAllFormulas').addEventListener('click', () => {
      hideAllFormulas = !hideAllFormulas;
      maskedGrammarIds.clear();
      $('btnToggleAllFormulas').textContent = hideAllFormulas ? '👁️ Hiện tất cả công thức' : '🙈 Ẩn tất cả công thức';
      App.renderGrammarTab();
    });

    $('grammarSearch').addEventListener('input', App.renderGrammarTab);
    ['filterGrammarEinheit', 'filterGrammarStatus'].forEach((id) => {
      $(id).addEventListener('change', App.renderGrammarTab);
    });

    $('grammarList').addEventListener('change', (e) => {
      const cb = e.target.closest('[data-select-grammar]');
      if (!cb) return;
      const id = cb.dataset.selectGrammar;
      if (cb.checked) selectedGrammarIds.add(id);
      else selectedGrammarIds.delete(id);
      const card = cb.closest('.grammar-card');
      if (card) card.classList.toggle('is-selected', cb.checked);
      syncGrammarSelectionUi();
    });

    $('btnSelectAllGrammar').addEventListener('click', () => {
      if (!lastFilteredGrammarIds.length) return;
      const allSelected = lastFilteredGrammarIds.every((id) => selectedGrammarIds.has(id));
      if (allSelected) {
        lastFilteredGrammarIds.forEach((id) => selectedGrammarIds.delete(id));
      } else {
        lastFilteredGrammarIds.forEach((id) => selectedGrammarIds.add(id));
      }
      App.renderGrammarTab();
    });

    $('btnBulkAssignGrammarEinheit').addEventListener('click', () => {
      const einheit = $('bulkAssignGrammarEinheit').value;
      let updated = 0;
      App.appData.grammar.forEach((g) => {
        if (selectedGrammarIds.has(g.id)) {
          g.einheit = einheit;
          updated++;
        }
      });
      if (updated) {
        App.saveData();
        App.renderGrammarTab();
        App.toast(`Đã gán ${einheit} cho ${updated} cấu trúc!`, 'success');
      }
    });

    $('btnBulkMasterGrammar').addEventListener('click', () => {
      let updated = 0;
      const nowIso = new Date().toISOString();
      App.appData.grammar.forEach((g) => {
        if (selectedGrammarIds.has(g.id)) {
          g.mastered = true;
          g.updatedAt = nowIso;
          updated++;
        }
      });
      if (updated) {
        App.saveData();
        App.renderGrammarTab();
        App.toast(`Đã đánh dấu Đã học cho ${updated} cấu trúc!`, 'success');
      }
    });

    $('btnBulkDeleteGrammar').addEventListener('click', () => {
      const count = selectedGrammarIds.size;
      if (!count) return;
      if (confirm(`Bạn có chắc muốn xóa ${count} cấu trúc ngữ pháp đã chọn không?`)) {
        App.appData.grammar = App.appData.grammar.filter((g) => !selectedGrammarIds.has(g.id));
        selectedGrammarIds.clear();
        App.saveData();
        App.renderGrammarTab();
        App.toast(`Đã xóa ${count} cấu trúc ngữ pháp.`, 'info');
      }
    });

    $('btnBulkClearGrammar').addEventListener('click', () => {
      selectedGrammarIds.clear();
      App.renderGrammarTab();
    });

    $('grammarList').addEventListener('click', (e) => {
      const speakExBtn = e.target.closest('[data-speak-grammar]');
      if (speakExBtn) {
        App.speakGerman(speakExBtn.dataset.speakGrammar);
        return;
      }
      const el = e.target.closest('[data-gaction]');
      if (!el) return;
      const action = el.dataset.gaction;
      const id = el.dataset.id;
      const g = App.appData.grammar.find((x) => x.id === id);
      if (!g) return;

      if (action === 'toggle-mask') {
        if (hideAllFormulas) {
          hideAllFormulas = false;
          App.appData.grammar.forEach((item) => {
            if (item.id !== id) maskedGrammarIds.add(item.id);
          });
          $('btnToggleAllFormulas').textContent = '🙈 Ẩn tất cả công thức';
        } else if (maskedGrammarIds.has(id)) {
          maskedGrammarIds.delete(id);
        } else {
          maskedGrammarIds.add(id);
        }
        App.renderGrammarTab();
      } else if (action === 'toggle-master') {
        g.mastered = !g.mastered;
        g.updatedAt = new Date().toISOString();
        App.saveData();
        App.renderGrammarTab();
      } else if (action === 'edit') {
        startEditGrammar(id);
      } else if (action === 'delete') {
        if (confirm(`Xóa cấu trúc "${g.title}"?`)) {
          App.appData.grammar = App.appData.grammar.filter((x) => x.id !== id);
          App.saveData();
          App.renderGrammarTab();
          App.toast('Đã xóa cấu trúc ngữ pháp.', 'info');
        }
      } else if (action === 'practice-5' || action === 'review-struct') {
        selectedReviewGrammarId = id;
        const filterEl = $('filterReviewGrammarStatus');
        if (filterEl && ((filterEl.value === 'mastered' && !g.mastered) || (filterEl.value === 'unmastered' && g.mastered))) {
          filterEl.value = '';
        }
        App.switchTab('review-grammar');
        if (action === 'practice-5') {
          $('translationSentencesList').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } else if (action === 'practice-ai') {
        selectedReviewGrammarId = id;
        const filterEl = $('filterReviewGrammarStatus');
        if (filterEl && ((filterEl.value === 'mastered' && !g.mastered) || (filterEl.value === 'unmastered' && g.mastered))) {
          filterEl.value = '';
        }
        App.switchTab('review-grammar', true);
        App.renderGrammarReviewTab(true);
      }
    });

    // Tab 5: Grammar Review Events
    $('reviewGrammarSelect').addEventListener('change', (e) => {
      selectedReviewGrammarId = e.target.value;
      App.renderGrammarReviewTab();
    });

    const filterReviewGrammarStatus = $('filterReviewGrammarStatus');
    if (filterReviewGrammarStatus) {
      filterReviewGrammarStatus.addEventListener('change', () => {
        App.renderGrammarReviewTab();
      });
    }

    const btnToggleReviewGrammarMaster = $('btnToggleReviewGrammarMaster');
    if (btnToggleReviewGrammarMaster) {
      btnToggleReviewGrammarMaster.addEventListener('click', () => {
        const g = App.appData.grammar.find((x) => x.id === selectedReviewGrammarId);
        if (!g) return;
        g.mastered = !g.mastered;
        g.updatedAt = new Date().toISOString();
        App.saveData();
        App.renderGrammarTab();
        App.renderGrammarReviewTab();
        App.toast(
          g.mastered ? 'Đã đánh dấu cấu trúc này là Đã học!' : 'Đã chuyển cấu trúc này về Chưa học.',
          g.mastered ? 'success' : 'info'
        );
      });
    }

    $('btnCheckFormulaRecall').addEventListener('click', () => {
      const g = App.appData.grammar.find((x) => x.id === selectedReviewGrammarId);
      if (!g) return;
      const user = $('rgFormulaInput').value.trim();
      const fb = $('rgFormulaFeedback');
      fb.classList.remove('hidden', 'ok', 'warn');

      if (!user) {
        fb.classList.add('warn');
        fb.textContent = 'Hãy nhập công thức bạn nhớ trước khi kiểm tra.';
        return;
      }

      const refTokens = g.formula.toLowerCase().match(/[a-zäöüß0-9]+/g) || [];
      const userTokens = new Set(user.toLowerCase().match(/[a-zäöüß0-9]+/g) || []);
      const matched = refTokens.filter((t) => userTokens.has(t)).length;
      const ratio = refTokens.length ? Math.round((matched / refTokens.length) * 100) : 0;

      if (ratio >= 65) {
        fb.classList.add('ok');
        fb.innerHTML = `✅ Rất tốt (khớp ~${ratio}% từ khóa)!<br/><strong>Công thức chuẩn:</strong> <code>${App.escapeHtml(g.formula)}</code>`;
      } else {
        fb.classList.add('warn');
        fb.innerHTML = `⚠️ Gần đúng (khớp ~${ratio}% từ khóa). Hãy đối chiếu lại:<br/><strong>Công thức chuẩn:</strong> <code>${App.escapeHtml(g.formula)}</code>`;
      }
    });

    $('btnHintFormulaRecall').addEventListener('click', () => {
      const g = App.appData.grammar.find((x) => x.id === selectedReviewGrammarId);
      if (!g) return;
      const fb = $('rgFormulaFeedback');
      fb.classList.remove('hidden', 'ok', 'warn');
      fb.innerHTML = `💡 <strong>Công thức gợi ý:</strong> <code>${App.escapeHtml(g.formula)}</code>`;
    });

    $('translationModeSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      translationMode = btn.dataset.mode;
      $('translationModeSwitch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      const g = App.appData.grammar.find((x) => x.id === selectedReviewGrammarId);
      if (g) renderTranslationSentences(g);
    });

    $('transUmlautBar').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-char]');
      if (!btn) return;
      App.insertCharAtCursor(lastFocusedTransInput, btn.dataset.char);
    });

    $('btnAiNew5Sentences').addEventListener('click', aiGenerate5Sentences);

    // Tab 5: Grammar Review Examples speak & pronounce
    const rgExList = $('rgExamplesList');
    if (rgExList) {
      rgExList.addEventListener('click', (e) => {
        const speakBtn = e.target.closest('[data-rg-speak]');
        if (speakBtn) {
          App.speakGerman(speakBtn.dataset.rgSpeak);
          return;
        }
        const pronBtn = e.target.closest('[data-rg-pronounce]');
        if (pronBtn) {
          const idx = pronBtn.dataset.rgExIdx;
          const resEl = $(`rgExPronounce_${idx}`);
          App.handlePronounceToggle(pronBtn, pronBtn.dataset.rgPronounce, resEl, 'sentence');
        }
      });
    }

    $('translationSentencesList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-saction]');
      if (!btn) return;
      const action = btn.dataset.saction;
      const idx = Number(btn.dataset.sidx);
      const g = App.appData.grammar.find((x) => x.id === selectedReviewGrammarId);
      const s = g?.sentences?.[idx];
      if (!s) return;

      const fb = $(`transFeedback_${idx}`);

      if (action === 'check-local') {
        const userAns = getUserTranslation(idx);
        if (!userAns) {
          App.toast('Hãy nhập hoặc ghép câu trước.', 'warn');
          return;
        }
        const normUser = userAns.toLowerCase().replace(/[?.!,]/g, '').replace(/\s+/g, ' ').trim();
        const normRef = (s.de || '').toLowerCase().replace(/[?.!,]/g, '').replace(/\s+/g, ' ').trim();
        fb.classList.remove('hidden');
        const pronBtnHtml = s.de ? ` <button type="button" class="btn btn-mic btn-xs" style="margin-left:6px;" data-saction="pronounce-ref" data-sidx="${idx}">🎤 Luyện phát âm</button>` : '';
        if (normRef && normUser === normRef) {
          fb.innerHTML = `<span style="color: var(--success); font-weight: 700;">✅ Chính xác hoàn toàn!</span> <code>${App.escapeHtml(s.de)}</code>${pronBtnHtml}`;
          App.speakGerman(s.de);
        } else {
          fb.innerHTML = `<span style="color: var(--warn); font-weight: 700;">⚠️ Chưa khớp hoàn toàn với câu mẫu.</span><br/>Đáp án gợi ý: <strong>${App.escapeHtml(s.de)}</strong>${pronBtnHtml}<br/><span class="muted small">Mẹo: Bấm "AI chấm & sửa lỗi" vì câu của bạn vẫn có thể đúng theo cách diễn đạt khác!</span>`;
        }
      } else if (action === 'show-ref') {
        fb.classList.remove('hidden');
        fb.innerHTML = `💡 <strong>Đáp án tham khảo:</strong> ${App.escapeHtml(s.de)} <button type="button" class="icon-btn" style="margin-left:6px;" data-saction="speak-ref" data-sidx="${idx}">🔊</button> <button type="button" class="btn btn-mic btn-xs" style="margin-left:4px;" data-saction="pronounce-ref" data-sidx="${idx}">🎤 Luyện phát âm</button>`;
      } else if (action === 'speak-ref') {
        App.speakGerman(s.de);
      } else if (action === 'speak-ai-corrected') {
        App.speakGerman(btn.dataset.speakText || s.de);
      } else if (action === 'pronounce-ref') {
        App.handlePronounceToggle(btn, s.de, $(`transPronounce_${idx}`), 'sentence');
      } else if (action === 'pronounce-ai-corrected') {
        App.handlePronounceToggle(btn, btn.dataset.speakText || s.de, $(`transPronounce_${idx}`), 'sentence');
      } else if (action === 'reset-chips') {
        if (s.de) {
          buildChipStateForSentence(idx, s.de);
          renderChipUi(idx);
        }
      } else if (action === 'ai-grade') {
        aiGradeSentence(idx, btn);
      }
    });

    // AI Error Notebook events
    const errList = $('aiErrorNotebookList');
    if (errList) {
      errList.addEventListener('click', (e) => {
        const speakBtn = e.target.closest('[data-speak-err-correct]');
        if (speakBtn) {
          App.speakGerman(speakBtn.dataset.speakErrCorrect);
          return;
        }
        const delBtn = e.target.closest('[data-del-ai-err]');
        if (!delBtn) return;
        const id = delBtn.dataset.delAiErr;
        App.appData.aiErrorLogs = (App.appData.aiErrorLogs || []).filter((x) => x.id !== id);
        App.saveData();
        App.renderAiErrorNotebook();
        App.toast('Đã xóa lỗi khỏi Sổ tay!', 'success');
      });
    }

    const btnClearAll = $('btnClearAllAiErrors');
    if (btnClearAll) {
      btnClearAll.addEventListener('click', () => {
        if (!App.appData.aiErrorLogs?.length) return;
        if (confirm('Xóa toàn bộ Sổ tay lỗi hay gặp?')) {
          App.appData.aiErrorLogs = [];
          App.saveData();
          App.renderAiErrorNotebook();
          App.toast('Đã làm sạch Sổ tay lỗi hay gặp.', 'info');
        }
      });
    }
  };
})();

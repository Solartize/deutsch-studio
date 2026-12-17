/**
 * Deutsch Studio - Das Leben A1
 * Module: vocab.js
 * Toàn bộ logic Tab 1: Kho Từ Vựng, form thêm/sửa, AI điền nhanh,
 * Nhập hàng loạt định dạng |, AI trích xuất đoạn văn và quản lý chủ đề.
 */

(function () {
  'use strict';

  const App = (window.DeutschApp = window.DeutschApp || {});

  const VOCAB_PAGE_SIZE = 20;
  let vocabVisibleCount = VOCAB_PAGE_SIZE;
  let bulkParsedItems = [];
  let bulkLastParsedRaw = '';
  let passageParsedItems = [];
  let selectedVocabIds = new Set();
  let lastFilteredVocabIds = [];

  function syncVocabSelectionUi() {
    const $ = App.$;
    const validIds = new Set(App.appData.vocab.map((v) => v.id));
    for (const id of selectedVocabIds) {
      if (!validIds.has(id)) selectedVocabIds.delete(id);
    }
    const count = selectedVocabIds.size;
    $('vocabBulkBar').classList.toggle('hidden', count === 0);
    $('vocabBulkCount').textContent = `Đã chọn ${count} từ`;

    const allVisibleSelected = lastFilteredVocabIds.length > 0 && lastFilteredVocabIds.every((id) => selectedVocabIds.has(id));
    $('btnSelectAllVocab').textContent = allVisibleSelected ? '⬜ Bỏ chọn tất cả' : '☑️ Chọn tất cả';
  }

  App.populateTopicSelects = () => {
    const $ = App.$;
    const datalist = $('topicDatalist');
    if (datalist) {
      datalist.innerHTML = App.appData.topics.map((t) => `<option value="${App.escapeHtml(t)}"></option>`).join('');
    }

    const passageSel = $('passageTopic');
    if (passageSel) {
      const hadOptions = passageSel.options.length > 0;
      const prev = passageSel.value;
      passageSel.innerHTML = `<option value="">— Không chọn —</option>` +
        App.appData.topics.map((t) => `<option value="${App.escapeHtml(t)}">${App.escapeHtml(t)}</option>`).join('');
      if (hadOptions && prev === '') {
        passageSel.value = '';
      } else if (prev && App.appData.topics.includes(prev)) {
        passageSel.value = prev;
      } else if (App.appData.topics.length) {
        passageSel.value = App.appData.topics[0];
      }
    }

    const filterSel = $('filterVocabTopic');
    const prevFilter = filterSel.value;
    filterSel.innerHTML = `<option value="">Tất cả chủ đề</option><option value="__EMPTY__">Chưa có chủ đề</option>` +
      App.appData.topics.map((t) => `<option value="${App.escapeHtml(t)}">${App.escapeHtml(t)}</option>`).join('');
    if (prevFilter === '__EMPTY__' || (prevFilter && App.appData.topics.includes(prevFilter))) filterSel.value = prevFilter;

    const reviewTopicSel = $('reviewTopicFilter');
    if (reviewTopicSel) {
      const prevReviewTopic = reviewTopicSel.value;
      reviewTopicSel.innerHTML = `<option value="">Mọi chủ đề</option><option value="__EMPTY__">Chưa có chủ đề</option>` +
        App.appData.topics.map((t) => `<option value="${App.escapeHtml(t)}">${App.escapeHtml(t)}</option>`).join('');
      if (prevReviewTopic === '__EMPTY__' || (prevReviewTopic && App.appData.topics.includes(prevReviewTopic))) {
        reviewTopicSel.value = prevReviewTopic;
      }
    }
  };

  App.renderVocabTab = () => {
    const $ = App.$;
    App.populateTopicSelects();
    const total = App.appData.vocab.length;
    const mastered = App.appData.vocab.filter((v) => v.status === 'mastered').length;
    const pct = total ? Math.round((mastered / total) * 100) : 0;

    $('vocabProgressText').textContent = `Đã thuộc: ${mastered} / ${total} từ (${pct}%)`;
    $('vocabProgressFill').style.width = `${pct}%`;

    const q = $('vocabSearch').value.trim().toLowerCase();
    const fType = $('filterVocabType').value;
    const fTopic = $('filterVocabTopic').value;
    const fEinheit = $('filterVocabEinheit').value;
    const fLevel = $('filterVocabLevel') ? $('filterVocabLevel').value : '';
    const fStatus = $('filterVocabStatus').value;

    const filtered = App.appData.vocab.filter((v) => {
      if (q) {
        const hay = `${v.article} ${v.word} ${v.plural} ${v.meaning} ${v.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (fType && v.type !== fType) return false;
      if (fTopic === '__EMPTY__') {
        if (v.topic) return false;
      } else if (fTopic && v.topic !== fTopic) {
        return false;
      }
      if (fEinheit === '__EMPTY__') {
        if (v.einheit) return false;
      } else if (fEinheit && v.einheit !== fEinheit) {
        return false;
      }
      const vLevel = App.normalizeLevel(v.level, '');
      if (fLevel === '__EMPTY__') {
        if (vLevel) return false;
      } else if (fLevel && vLevel !== fLevel) {
        return false;
      }
      if (fStatus === 'new' && v.status !== 'new') return false;
      if (fStatus === 'mastered' && v.status !== 'mastered') return false;
      if (fStatus === 'wrong' && !(v.wrongCount > 0)) return false;
      if (fStatus === 'hard' && !v.hard) return false;
      return true;
    });

    lastFilteredVocabIds = filtered.map((v) => v.id);
    syncVocabSelectionUi();

    const listEl = $('vocabList');
    const loadMoreWrap = $('vocabLoadMoreWrap');
    const btnLoadMore = $('btnVocabLoadMore');
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;">Không có từ vựng nào khớp bộ lọc. Hãy thêm từ mới hoặc bấm <strong>Nạp gói mẫu A1</strong>!</div>`;
      if (loadMoreWrap) loadMoreWrap.classList.add('hidden');
      return;
    }

    const visibleItems = filtered.slice(0, vocabVisibleCount);
    if (loadMoreWrap && btnLoadMore) {
      if (filtered.length > visibleItems.length) {
        const remaining = filtered.length - visibleItems.length;
        const nextStep = Math.min(VOCAB_PAGE_SIZE, remaining);
        btnLoadMore.textContent = `Xem thêm ${nextStep} từ (đang hiện ${visibleItems.length} / ${filtered.length} từ)`;
        loadMoreWrap.classList.remove('hidden');
      } else {
        loadMoreWrap.classList.add('hidden');
      }
    }

    listEl.innerHTML = visibleItems.map((v) => {
      const ac = App.articleClass(v.article);
      const artBadge = v.article ? `<span class="art-pill art-${ac}">${App.escapeHtml(v.article)}</span>` : '';
      const speakPhrase = (v.article && v.article !== 'Plural' ? `${v.article} ` : '') + v.word;
      const isSelected = selectedVocabIds.has(v.id);
      const typeCls = App.getWordTypeClass(v.type);
      const topicHtml = v.topic ? `<span class="meta-tag ${App.getTopicColorClass(v.topic)}">${App.escapeHtml(v.topic)}</span>` : '';
      const einheitHtml = v.einheit ? `<span class="tag-einheit">${App.escapeHtml(v.einheit)}</span>` : '';
      const level = App.normalizeLevel(v.level, '');
      const levelHtml = level ? `<span class="meta-tag ${App.getLevelColorClass(level)}">${App.escapeHtml(level)}</span>` : '';
      return `
        <article class="vocab-card border-${ac} ${v.status === 'mastered' ? 'is-mastered' : ''} ${isSelected ? 'is-selected' : ''}" data-vocab-card="${v.id}">
          <div class="vocab-card-top">
            <div class="card-select-wrap">
              <input type="checkbox" class="card-select-cb" data-select-vocab="${v.id}" ${isSelected ? 'checked' : ''} aria-label="Chọn từ ${App.escapeHtml(v.word)}" />
              <div>
                <div class="vocab-word-line">
                  ${artBadge}
                  <span class="vocab-word-text">${App.escapeHtml(v.word)}</span>
                </div>
                ${v.plural && v.plural !== '-' ? `<div class="vocab-plural">Pl.: ${App.escapeHtml(v.plural)}</div>` : ''}
              </div>
            </div>
            <button type="button" class="icon-btn" data-speak="${App.escapeHtml(speakPhrase)}" title="Nghe phát âm tiếng Đức">🔊</button>
          </div>
          <div class="vocab-meaning">${App.escapeHtml(v.meaning)}</div>
          <div class="vocab-meta">
            <span class="meta-tag ${typeCls}">${App.escapeHtml(v.type)}</span>
            ${topicHtml}
            ${einheitHtml}
            ${levelHtml}
            ${v.wrongCount > 0 ? `<span class="meta-tag tag-wrong">Sai ${v.wrongCount} lần</span>` : ''}
            ${v.hard ? `<span class="meta-tag tag-hard">★ Khó nhớ</span>` : ''}
            ${v.status === 'scheduled' && v.srsLevel > 0 ? `<span class="meta-tag tag-srs">SRS Chặng ${v.srsLevel}/4</span>` : ''}
          </div>
          ${v.note ? `<div class="vocab-note">💡 ${App.escapeHtml(v.note)}</div>` : ''}
          <div class="vocab-card-actions">
            <div class="left-btns">
              <button type="button" class="icon-btn ${v.status === 'mastered' ? 'active-success' : ''}" data-action="toggle-master" data-id="${v.id}">
                ${v.status === 'mastered' ? '✅ Đã thuộc' : '○ Chưa thuộc'}
              </button>
              <button type="button" class="icon-btn ${v.hard ? 'active-warn' : ''}" data-action="toggle-hard" data-id="${v.id}" title="Đánh dấu khó nhớ">★</button>
            </div>
            <div class="right-btns">
              <button type="button" class="icon-btn" data-action="edit-vocab" data-id="${v.id}" title="Sửa">✏️</button>
              <button type="button" class="icon-btn danger" data-action="delete-vocab" data-id="${v.id}" title="Xóa">🗑️</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
  };

  App.resetVocabForm = () => {
    const $ = App.$;
    $('vocabEditId').value = '';
    $('vocabForm').reset();
    $('vocabEinheit').value = 'Einheit 4';
    if ($('vocabLevel')) $('vocabLevel').value = 'A1';
    $('vocabFormTitle').textContent = 'Thêm từ vựng mới';
    $('btnSaveVocab').textContent = '💾 Lưu từ vựng';
    $('btnCancelEditVocab').classList.add('hidden');
  };

  App.startEditVocab = (id) => {
    const $ = App.$;
    const v = App.appData.vocab.find((x) => x.id === id);
    if (!v) return;
    $('vocabEditId').value = v.id;
    $('vocabArticle').value = v.article || '';
    $('vocabWord').value = v.word;
    $('vocabPlural').value = v.plural || '';
    $('vocabMeaning').value = v.meaning;
    $('vocabType').value = v.type || 'Danh từ';
    $('vocabTopic').value = v.topic || '';
    $('vocabEinheit').value = v.einheit ?? '';
    if ($('vocabLevel')) $('vocabLevel').value = App.normalizeLevel(v.level, '');
    $('vocabNote').value = v.note || '';
    $('vocabFormTitle').textContent = `Đang sửa từ: ${v.word}`;
    $('btnSaveVocab').textContent = '💾 Cập nhật từ';
    $('btnCancelEditVocab').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  App.aiQuickFillVocab = async () => {
    const $ = App.$;
    const word = $('vocabWord').value.trim();
    if (!word) {
      App.toast('Hãy nhập từ tiếng Đức vào ô "Từ gốc tiếng Đức" trước.', 'warn');
      $('vocabWord').focus();
      return;
    }
    const btn = $('btnAiQuickFillVocab');
    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ Đang gọi AI...';
    try {
      const prompt = `Bạn là giáo viên tiếng Đức theo giáo trình Das Leben A1-A2 (Cornelsen).
Hãy phân tích từ tiếng Đức: "${word}".
Trả về JSON duy nhất với các khóa:
{
  "article": "der" | "die" | "das" | "Plural" | "",
  "word": "từ chuẩn viết hoa đúng chính tả tiếng Đức (bỏ mạo từ)",
  "plural": "dạng số nhiều kèm die (hoặc '-' nếu không có)",
  "meaning": "nghĩa tiếng Việt ngắn gọn, tự nhiên",
  "type": "Danh từ" | "Động từ" | "Tính từ" | "Trạng từ" | "Cụm từ",
  "level": "A1" | "A2" | "B1" | "B2",
  "note": "1 mẹo nhớ hoặc ví dụ ngắn bằng tiếng Việt/Đức"
}`;
      const rawRes = await App.callAI(prompt, true, { tier: 'fast', maxOutputTokens: 600 });
      const res = Array.isArray(rawRes) ? rawRes[0] : rawRes;
      if (!res || typeof res !== 'object') {
        throw new Error('Dữ liệu AI trả về không đúng định dạng JSON.');
      }
      const normArt = String(res.article || '').trim();
      const validArticle = ['der', 'die', 'das', 'Plural', ''].includes(normArt) ? normArt : '';
      const validType = ['Danh từ', 'Động từ', 'Tính từ', 'Trạng từ', 'Cụm từ'].includes(res.type) ? res.type : '';
      const normLevel = String(res.level || '').trim().toUpperCase();
      $('vocabArticle').value = validType && validType !== 'Danh từ' ? '' : validArticle;
      if (res.word) $('vocabWord').value = String(res.word).trim();
      $('vocabPlural').value = res.plural ? String(res.plural).trim() : '-';
      if (res.meaning) $('vocabMeaning').value = String(res.meaning).trim();
      if (validType) $('vocabType').value = validType;
      if ($('vocabLevel') && App.VALID_LEVELS.includes(normLevel)) $('vocabLevel').value = normLevel;
      if (res.note) $('vocabNote').value = String(res.note).trim();
      App.toast('AI đã điền thông tin từ vựng!', 'success');
    } catch (err) {
      App.toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  };

  App.renderTopicsModal = () => {
    const list = App.$('topicsList');
    list.innerHTML = App.appData.topics.map((t, idx) => `
      <div class="topic-row">
        <span>${App.escapeHtml(t)}</span>
        <button type="button" class="icon-btn danger" data-del-topic="${idx}">Xóa</button>
      </div>
    `).join('');
  };

  App.loadSampleVocab = () => {
    const existingKeys = new Set(App.appData.vocab.map((v) => v.word.toLowerCase()));
    let added = 0;
    window.DEUTSCH_DATA.SAMPLE_VOCAB.forEach((item) => {
      if (!existingKeys.has(item.word.toLowerCase())) {
        App.appData.vocab.push(App.createVocabEntry(item));
        added++;
      }
    });
    if (added > 0) {
      App.saveData();
      App.renderVocabTab();
      App.renderReviewVocabStats();
      App.toast(`Đã nạp thêm ${added} từ vựng mẫu Das Leben A1!`, 'success');
    } else {
      App.toast('Tất cả từ vựng mẫu đã có sẵn trong kho của bạn.', 'info');
    }
  };

  // ==================== PIPE BULK PARSER ====================
  function cleanPipeCell(val) {
    const s = String(val ?? '').trim();
    return s === '-' ? '' : s;
  }

  function normalizeArticleCell(val) {
    const low = cleanPipeCell(val).toLowerCase();
    if (low === 'der') return 'der';
    if (low === 'die') return 'die';
    if (low === 'das') return 'das';
    if (low === 'plural' || low === 'pl' || low === 'pl.') return 'Plural';
    return '';
  }

  function parseBulkPipeInput(rawText) {
    const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const validTypes = ['Danh từ', 'Động từ', 'Tính từ', 'Trạng từ', 'Cụm từ'];
    const validEinheits = Array.from({ length: 16 }, (_, i) => `Einheit ${i + 1}`);

    return lines.map((line) => {
      const parts = line.split('|').map((p) => p.trim());
      let article = '', word = '', plural = '', meaning = '', type = '', topic = '', einheit = '', level = '';

      if (parts.length === 2 && !['der', 'die', 'das', 'plural', 'pl', '-', ''].includes(parts[0].toLowerCase())) {
        word = cleanPipeCell(parts[0]);
        meaning = cleanPipeCell(parts[1]);
      } else {
        article = normalizeArticleCell(parts[0]);
        word = cleanPipeCell(parts[1]);
        plural = cleanPipeCell(parts[2]);
        meaning = cleanPipeCell(parts[3]);
        const rawType = cleanPipeCell(parts[4]);
        type = validTypes.includes(rawType) ? rawType : '';
        topic = cleanPipeCell(parts[5]);
        const rawEinheit = cleanPipeCell(parts[6]);
        if (validEinheits.includes(rawEinheit)) {
          einheit = rawEinheit;
        } else if (/^\d{1,2}$/.test(rawEinheit) && Number(rawEinheit) >= 1 && Number(rawEinheit) <= 16) {
          einheit = `Einheit ${rawEinheit}`;
        }
        const rawLevel = cleanPipeCell(parts[7]).toUpperCase();
        if (App.VALID_LEVELS.includes(rawLevel)) {
          level = rawLevel;
        }
      }

      const valid = Boolean(word && meaning);
      return { article, word, plural, meaning, type, topic, einheit, level, valid };
    });
  }

  function renderBulkPreviewTable() {
    const $ = App.$;
    const section = $('bulkPreviewSection');
    const area = $('bulkPreviewArea');
    if (!bulkParsedItems.length) {
      section.classList.add('hidden');
      return;
    }

    const existingWords = new Set(App.appData.vocab.map((v) => v.word.trim().toLowerCase()));
    bulkParsedItems.forEach((it) => {
      it.isDuplicate = Boolean(it.word && existingWords.has(it.word.trim().toLowerCase()));
    });

    const validCount = bulkParsedItems.filter((x) => x.valid).length;
    const dupCount = bulkParsedItems.filter((x) => x.valid && x.isDuplicate).length;
    const invalidCount = bulkParsedItems.length - validCount;
    $('bulkPreviewCount').textContent = `Đã tách ${bulkParsedItems.length} dòng (${validCount} hợp lệ${dupCount ? `, ${dupCount} đã có` : ''}${invalidCount ? `, ${invalidCount} thiếu Từ Đức hoặc Nghĩa` : ''})`;

    area.innerHTML = `
      <table class="preview-table">
        <thead>
          <tr>
            <th style="width: 32px;"></th>
            <th>Mạo từ</th>
            <th>Từ tiếng Đức</th>
            <th>Số nhiều</th>
            <th>Nghĩa tiếng Việt</th>
            <th>Loại từ</th>
            <th>Chủ đề</th>
            <th>Einheit</th>
            <th>Cấp độ</th>
          </tr>
        </thead>
        <tbody>
          ${bulkParsedItems.map((it, i) => `
            <tr class="${!it.valid ? 'row-invalid' : it.isDuplicate ? 'row-duplicate' : ''}">
              <td><input type="checkbox" ${it.valid && !it.isDuplicate ? 'checked' : ''} ${it.valid ? '' : 'disabled'} data-bulk-idx="${i}" /></td>
              <td>${it.article ? `<span class="art-pill art-${App.articleClass(it.article)}">${App.escapeHtml(it.article)}</span>` : '<span class="muted">-</span>'}</td>
              <td><strong>${App.escapeHtml(it.word || '(Thiếu)')}</strong>${it.isDuplicate ? '<span class="dup-badge">Đã có</span>' : ''}</td>
              <td>${App.escapeHtml(it.plural || '-')}</td>
              <td>${App.escapeHtml(it.meaning || '(Thiếu)')}</td>
              <td>${App.escapeHtml(it.type || '-')}</td>
              <td>${App.escapeHtml(it.topic || '-')}</td>
              <td>${App.escapeHtml(it.einheit || '-')}</td>
              <td>${it.level ? `<span class="meta-tag ${App.getLevelColorClass(it.level)}">${App.escapeHtml(it.level)}</span>` : '<span class="muted">-</span>'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
    section.classList.remove('hidden');
  }

  // ==================== VOCAB EVENTS ====================
  App.bindVocabEvents = () => {
    const $ = App.$;

    // Quick Umlaut hint buttons in Vocab Form (tracks last focused German input: vocabWord / vocabPlural / vocabNote)
    let lastFocusedVocabInput = $('vocabWord');
    ['vocabWord', 'vocabPlural', 'vocabNote'].forEach((fieldId) => {
      const el = $(fieldId);
      if (el) {
        el.addEventListener('focus', () => {
          lastFocusedVocabInput = el;
        });
      }
    });
    document.querySelectorAll('.umlaut-hint-row button, .umlaut-mini button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.parentElement.dataset.target;
        const targetEl = (targetId === 'vocabWord' && lastFocusedVocabInput)
          ? lastFocusedVocabInput
          : $(targetId);
        App.insertCharAtCursor(targetEl, btn.dataset.char);
      });
    });

    // Auto-reset article when switching Loại từ
    $('vocabType').addEventListener('change', (e) => {
      const selectedType = e.target.value;
      const artSel = $('vocabArticle');
      if (['Động từ', 'Tính từ', 'Trạng từ', 'Cụm từ'].includes(selectedType)) {
        artSel.value = '';
      } else if (selectedType === 'Danh từ' && artSel.value === '') {
        artSel.value = 'der';
      }
    });

    // Quick clear topic button in Vocab Form
    const btnClearTopic = $('btnClearVocabTopic');
    if (btnClearTopic) {
      btnClearTopic.addEventListener('click', () => {
        $('vocabTopic').value = '';
        $('vocabTopic').focus();
      });
    }

    // Vocab Form submit
    $('vocabForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const editId = $('vocabEditId').value;
      const typedTopic = $('vocabTopic').value.trim();
      const payload = {
        article: $('vocabArticle').value,
        word: $('vocabWord').value.trim(),
        plural: $('vocabPlural').value.trim() || '-',
        meaning: $('vocabMeaning').value.trim(),
        type: $('vocabType').value,
        topic: typedTopic,
        einheit: $('vocabEinheit').value,
        level: App.normalizeLevel($('vocabLevel') ? $('vocabLevel').value : '', ''),
        note: $('vocabNote').value.trim()
      };
      if (!payload.word || !payload.meaning) return;

      const duplicate = App.appData.vocab.find(
        (v) => v.id !== editId && v.word.trim().toLowerCase() === payload.word.toLowerCase()
      );
      if (duplicate) {
        const proceed = confirm(`Từ "${payload.word}" đã tồn tại trong kho từ vựng (${duplicate.meaning}). Bạn vẫn muốn lưu thêm không?`);
        if (!proceed) return;
      }

      if (typedTopic && !App.appData.topics.includes(typedTopic)) {
        App.appData.topics.push(typedTopic);
      }

      if (editId) {
        const idx = App.appData.vocab.findIndex((v) => v.id === editId);
        if (idx >= 0) {
          App.appData.vocab[idx] = { ...App.appData.vocab[idx], ...payload };
          App.toast(`Đã cập nhật từ "${payload.word}".`, 'success');
        }
      } else {
        App.appData.vocab.unshift(App.createVocabEntry(payload));
        App.toast(`Đã thêm từ "${payload.word}" vào kho!`, 'success');
      }
      App.resetVocabForm();
      App.saveData();
      App.renderVocabTab();
      App.renderReviewVocabStats();
    });

    $('btnCancelEditVocab').addEventListener('click', App.resetVocabForm);
    $('btnAiQuickFillVocab').addEventListener('click', App.aiQuickFillVocab);
    $('btnLoadSampleVocab').addEventListener('click', App.loadSampleVocab);

    // Vocab Filters (reset pagination on any filter/search change)
    const resetPaginationAndRender = () => {
      vocabVisibleCount = VOCAB_PAGE_SIZE;
      App.renderVocabTab();
    };
    $('vocabSearch').addEventListener('input', resetPaginationAndRender);
    ['filterVocabType', 'filterVocabTopic', 'filterVocabEinheit', 'filterVocabLevel', 'filterVocabStatus'].forEach((id) => {
      if ($(id)) $(id).addEventListener('change', resetPaginationAndRender);
    });

    const btnLoadMore = $('btnVocabLoadMore');
    if (btnLoadMore) {
      btnLoadMore.addEventListener('click', () => {
        vocabVisibleCount += VOCAB_PAGE_SIZE;
        App.renderVocabTab();
      });
    }

    // Vocab List Delegation
    $('vocabList').addEventListener('change', (e) => {
      const cb = e.target.closest('[data-select-vocab]');
      if (!cb) return;
      const id = cb.dataset.selectVocab;
      if (cb.checked) selectedVocabIds.add(id);
      else selectedVocabIds.delete(id);
      const card = cb.closest('.vocab-card');
      if (card) card.classList.toggle('is-selected', cb.checked);
      syncVocabSelectionUi();
    });

    $('btnSelectAllVocab').addEventListener('click', () => {
      if (!lastFilteredVocabIds.length) return;
      const allSelected = lastFilteredVocabIds.every((id) => selectedVocabIds.has(id));
      if (allSelected) {
        lastFilteredVocabIds.forEach((id) => selectedVocabIds.delete(id));
      } else {
        lastFilteredVocabIds.forEach((id) => selectedVocabIds.add(id));
      }
      App.renderVocabTab();
    });

    $('btnBulkAssignTopic').addEventListener('click', () => {
      const topic = $('bulkAssignTopic').value.trim();
      if (!topic) {
        App.toast('Hãy nhập hoặc chọn tên Chủ đề muốn gán.', 'warn');
        $('bulkAssignTopic').focus();
        return;
      }
      if (!App.appData.topics.includes(topic)) {
        App.appData.topics.push(topic);
      }
      let updated = 0;
      App.appData.vocab.forEach((v) => {
        if (selectedVocabIds.has(v.id)) {
          v.topic = topic;
          updated++;
        }
      });
      if (updated) {
        App.saveData();
        App.renderVocabTab();
        $('bulkAssignTopic').value = '';
        App.toast(`Đã gán chủ đề "${topic}" cho ${updated} từ!`, 'success');
      }
    });

    const btnBulkClearTopic = $('btnBulkClearTopic');
    if (btnBulkClearTopic) {
      btnBulkClearTopic.addEventListener('click', () => {
        let updated = 0;
        App.appData.vocab.forEach((v) => {
          if (selectedVocabIds.has(v.id)) {
            v.topic = '';
            updated++;
          }
        });
        if (updated) {
          App.saveData();
          App.renderVocabTab();
          App.toast(`Đã bỏ chủ đề cho ${updated} từ!`, 'success');
        }
      });
    }

    $('btnBulkAssignVocabEinheit').addEventListener('click', () => {
      const einheit = $('bulkAssignVocabEinheit').value;
      let updated = 0;
      App.appData.vocab.forEach((v) => {
        if (selectedVocabIds.has(v.id)) {
          v.einheit = einheit;
          updated++;
        }
      });
      if (updated) {
        App.saveData();
        App.renderVocabTab();
        App.toast(einheit ? `Đã gán ${einheit} cho ${updated} từ!` : `Đã bỏ gán Einheit cho ${updated} từ!`, 'success');
      }
    });

    const btnBulkLevel = $('btnBulkAssignVocabLevel');
    if (btnBulkLevel) {
      btnBulkLevel.addEventListener('click', () => {
        const level = App.normalizeLevel($('bulkAssignVocabLevel').value, '');
        let updated = 0;
        App.appData.vocab.forEach((v) => {
          if (selectedVocabIds.has(v.id)) {
            v.level = level;
            updated++;
          }
        });
        if (updated) {
          App.saveData();
          App.renderVocabTab();
          App.toast(level ? `Đã gán cấp độ ${level} cho ${updated} từ!` : `Đã bỏ gán cấp độ cho ${updated} từ!`, 'success');
        }
      });
    }

    $('btnBulkReviewSelected').addEventListener('click', () => {
      const ids = [...selectedVocabIds];
      if (!ids.length) return;
      App.setCustomReviewIds(ids);
      App.switchTab('review-vocab');
      App.toast(`Đang ôn tập ${ids.length} từ vừa chọn!`, 'info');
    });

    $('btnBulkMasterVocab').addEventListener('click', () => {
      let updated = 0;
      App.appData.vocab.forEach((v) => {
        if (selectedVocabIds.has(v.id)) {
          v.status = 'mastered';
          v.srsLevel = 4;
          v.nextReview = 0;
          updated++;
        }
      });
      if (updated) {
        App.saveData();
        App.renderVocabTab();
        App.renderReviewVocabStats();
        App.toast(`Đã đánh dấu Đã thuộc cho ${updated} từ!`, 'success');
      }
    });

    $('btnBulkDeleteVocab').addEventListener('click', () => {
      const count = selectedVocabIds.size;
      if (!count) return;
      if (confirm(`Bạn có chắc muốn xóa ${count} từ vựng đã chọn không?`)) {
        App.appData.vocab = App.appData.vocab.filter((v) => !selectedVocabIds.has(v.id));
        selectedVocabIds.clear();
        App.saveData();
        App.renderVocabTab();
        App.renderReviewVocabStats();
        App.toast(`Đã xóa ${count} từ vựng.`, 'info');
      }
    });

    $('btnBulkClearVocab').addEventListener('click', () => {
      selectedVocabIds.clear();
      App.renderVocabTab();
    });

    $('vocabList').addEventListener('click', (e) => {
      const speakBtn = e.target.closest('[data-speak]');
      if (speakBtn) {
        App.speakGerman(speakBtn.dataset.speak);
        return;
      }
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const id = actionBtn.dataset.id;
      const action = actionBtn.dataset.action;
      const item = App.appData.vocab.find((v) => v.id === id);
      if (!item) return;

      if (action === 'toggle-master') {
        const becomingMastered = item.status !== 'mastered';
        item.status = becomingMastered ? 'mastered' : 'new';
        item.srsLevel = becomingMastered ? 4 : 0;
        item.nextReview = 0;
        App.saveData();
        App.renderVocabTab();
        App.renderReviewVocabStats();
      } else if (action === 'toggle-hard') {
        item.hard = !item.hard;
        App.saveData();
        App.renderVocabTab();
      } else if (action === 'edit-vocab') {
        App.startEditVocab(id);
      } else if (action === 'delete-vocab') {
        if (confirm(`Xóa từ "${item.word}" khỏi kho từ vựng?`)) {
          App.appData.vocab = App.appData.vocab.filter((v) => v.id !== id);
          App.saveData();
          App.renderVocabTab();
          App.renderReviewVocabStats();
          App.toast('Đã xóa từ vựng.', 'info');
        }
      }
    });

    // Bulk Import Modal
    $('btnOpenBulkModal').addEventListener('click', () => {
      bulkParsedItems = [];
      bulkLastParsedRaw = '';
      $('bulkPreviewSection').classList.add('hidden');
      App.openModal('modalBulkVocab');
    });

    $('btnPreviewBulk').addEventListener('click', () => {
      const raw = $('bulkRawInput').value.trim();
      if (!raw) {
        App.toast('Hãy nhập ít nhất 1 dòng từ vựng trước khi xem trước.', 'warn');
        return;
      }
      bulkParsedItems = parseBulkPipeInput(raw);
      bulkLastParsedRaw = raw;
      renderBulkPreviewTable();
    });

    $('btnAiFillBulkMissing').addEventListener('click', async () => {
      if (!bulkParsedItems.length) {
        const raw = $('bulkRawInput').value.trim();
        if (!raw) return;
        bulkParsedItems = parseBulkPipeInput(raw);
      }

      const targets = bulkParsedItems
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => item.valid && (!item.article || !item.plural || !item.type || !item.topic || !item.einheit || !item.level));

      if (!targets.length) {
        App.toast('Tất cả các dòng hợp lệ đã đầy đủ thông tin!', 'info');
        return;
      }

      const btn = $('btnAiFillBulkMissing');
      const oldText = btn.textContent;
      btn.disabled = true;
      btn.textContent = '⏳ AI đang điền cột trống...';
      try {
        const payloadList = targets.map(({ item, idx }) => ({
          idx,
          article: item.article,
          word: item.word,
          plural: item.plural,
          meaning: item.meaning,
          type: item.type,
          topic: item.topic,
          einheit: item.einheit,
          level: item.level
        }));
        const prompt = `Bạn là giáo viên tiếng Đức theo giáo trình Das Leben A1-A2 (Cornelsen).
Cho danh sách từ vựng sau (một số trường đang bị trống ""), hãy CHỈ điền bổ sung các trường còn trống cho chính xác (giữ nguyên các trường đã có sẵn):
Danh sách chủ đề gợi ý: ${JSON.stringify(App.appData.topics)}
Dữ liệu:
${JSON.stringify(payloadList)}

Trả về mảng JSON với cùng các phần tử và khóa:
[{"idx": 0, "article": "der"|"die"|"das"|"Plural"|"", "word": "Từ chuẩn", "plural": "die ... hoặc '-'", "meaning": "nghĩa tiếng Việt", "type": "Danh từ"|"Động từ"|"Tính từ"|"Trạng từ"|"Cụm từ", "topic": "Chủ đề phù hợp", "einheit": "Einheit 1..16", "level": "A1"|"A2"|"B1"|"B2"}]`;

        const rawFilled = await App.callAI(prompt, true, { tier: 'fast', maxOutputTokens: 800 });
        const filled = Array.isArray(rawFilled)
          ? rawFilled
          : (Array.isArray(rawFilled?.items) ? rawFilled.items : (Array.isArray(rawFilled?.data) ? rawFilled.data : null));
        if (!Array.isArray(filled)) throw new Error('AI không trả về mảng hợp lệ.');

        filled.forEach((f) => {
          const item = bulkParsedItems[Number(f.idx)];
          if (!item) return;
          if (!item.article && ['der', 'die', 'das', 'Plural', ''].includes(f.article)) item.article = f.article;
          if (!item.plural && f.plural) item.plural = f.plural === '-' ? '' : f.plural;
          if (!item.type && ['Danh từ', 'Động từ', 'Tính từ', 'Trạng từ', 'Cụm từ'].includes(f.type)) item.type = f.type;
          if (!item.topic && f.topic) item.topic = f.topic;
          if (!item.einheit && f.einheit) item.einheit = f.einheit;
          const normLvl = String(f.level || '').trim().toUpperCase();
          if (!item.level && App.VALID_LEVELS.includes(normLvl)) item.level = normLvl;
        });

        const syncedRaw = bulkParsedItems.map((it) =>
          `${it.article || '-'} | ${it.word} | ${it.plural || '-'} | ${it.meaning} | ${it.type || '-'} | ${it.topic || '-'} | ${it.einheit || '-'} | ${it.level || '-'}`
        ).join('\n');
        $('bulkRawInput').value = syncedRaw;
        bulkLastParsedRaw = syncedRaw.trim();

        renderBulkPreviewTable();
        App.toast('AI đã tự điền xong các cột còn trống!', 'success');
      } catch (err) {
        App.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = oldText;
      }
    });

    $('btnConfirmBulkAdd').addEventListener('click', () => {
      const raw = $('bulkRawInput').value.trim();
      const rawChanged = raw !== bulkLastParsedRaw;
      if (rawChanged) {
        bulkParsedItems = raw ? parseBulkPipeInput(raw) : [];
        bulkLastParsedRaw = raw;
      }
      if (!bulkParsedItems.length) {
        App.toast('Chưa có dữ liệu từ vựng để lưu.', 'warn');
        return;
      }

      const isPreviewVisible = !rawChanged && !$('bulkPreviewSection').classList.contains('hidden');
      let indicesToAdd = [];
      if (isPreviewVisible) {
        const checkedBoxes = $('bulkPreviewArea').querySelectorAll('input[type="checkbox"]:checked');
        indicesToAdd = Array.from(checkedBoxes).map((cb) => Number(cb.dataset.bulkIdx));
      } else {
        const existingWords = new Set(App.appData.vocab.map((v) => v.word.trim().toLowerCase()));
        indicesToAdd = bulkParsedItems
          .map((it, idx) => (it.valid && !existingWords.has(it.word.trim().toLowerCase()) ? idx : -1))
          .filter((i) => i >= 0);
      }

      let count = 0;
      indicesToAdd.forEach((idx) => {
        const it = bulkParsedItems[idx];
        if (!it || !it.valid) return;
        const topic = it.topic || '';
        if (topic && !App.appData.topics.includes(topic)) {
          App.appData.topics.push(topic);
        }
        App.appData.vocab.unshift(App.createVocabEntry({
          article: it.article || '',
          word: it.word,
          plural: it.plural || '-',
          meaning: it.meaning,
          type: it.type || 'Danh từ',
          topic,
          einheit: it.einheit || '',
          level: it.level || ''
        }));
        count++;
      });

      if (count) {
        App.saveData();
        App.renderVocabTab();
        App.renderReviewVocabStats();
        $('bulkRawInput').value = '';
        bulkParsedItems = [];
        bulkLastParsedRaw = '';
        $('bulkPreviewSection').classList.add('hidden');
        App.toast(`Đã lưu ${count} từ vựng mới vào kho!`, 'success');
        App.closeModal('modalBulkVocab');
      } else {
        App.toast('Không có dòng hợp lệ nào (cần ít nhất Từ tiếng Đức và Nghĩa tiếng Việt).', 'warn');
      }
    });

    // Passage Extraction Modal
    $('btnOpenPassageModal').addEventListener('click', () => {
      passageParsedItems = [];
      $('passagePreviewArea').classList.add('hidden');
      $('btnConfirmPassageAdd').classList.add('hidden');
      App.openModal('modalPassageVocab');
    });

    $('btnAiExtractPassage').addEventListener('click', async () => {
      const text = $('passageInput').value.trim();
      if (!text) {
        App.toast('Hãy dán đoạn hội thoại hoặc bài đọc tiếng Đức trước.', 'warn');
        return;
      }
      const selectedLevel = App.normalizeLevel($('passageLevel') ? $('passageLevel').value : '', '') || 'A1-A2';
      const btn = $('btnAiExtractPassage');
      btn.disabled = true;
      btn.textContent = '⏳ AI đang trích xuất...';
      try {
        const prompt = `Bạn là giáo viên tiếng Đức Das Leben A1-A2.
Từ đoạn văn tiếng Đức sau, hãy trích xuất 6 đến 15 từ vựng quan trọng phù hợp trình độ ${selectedLevel} (đưa động từ về nguyên mẫu, danh từ kèm mạo từ):
"""${text}"""
Trả về mảng JSON:
[{"article": "der"|"die"|"das"|"Plural"|"", "word": "Từ chuẩn", "plural": "die ... hoặc '-'", "meaning": "nghĩa tiếng Việt", "type": "Danh từ"|"Động từ"|"Tính từ"|"Trạng từ"|"Cụm từ", "note": "mẹo nhớ ngắn"}]`;
        const rawItems = await App.callAI(prompt, true, { tier: 'fast', maxOutputTokens: 800 });
        const list = Array.isArray(rawItems)
          ? rawItems
          : (Array.isArray(rawItems?.items) ? rawItems.items : (Array.isArray(rawItems?.vocab) ? rawItems.vocab : rawItems?.words));
        if (!Array.isArray(list) || !list.length) throw new Error('Không tìm thấy từ vựng phù hợp.');
        const validTypes = ['Danh từ', 'Động từ', 'Tính từ', 'Trạng từ', 'Cụm từ'];
        const items = list
          .filter((it) => it && typeof it === 'object' && String(it.word || '').trim())
          .map((it) => {
            const art = String(it.article || '').trim();
            const type = validTypes.includes(it.type) ? it.type : 'Danh từ';
            return {
              article: ['der', 'die', 'das', 'Plural', ''].includes(art) ? (type !== 'Danh từ' ? '' : art) : '',
              word: String(it.word).trim(),
              plural: String(it.plural || '-').trim() || '-',
              meaning: String(it.meaning || '').trim(),
              type,
              note: String(it.note || '').trim()
            };
          });
        if (!items.length) throw new Error('Không tìm thấy từ vựng phù hợp.');
        passageParsedItems = items;
        const preview = $('passagePreviewArea');
        preview.classList.remove('hidden');
        preview.innerHTML = items.map((it, i) => `
          <label class="preview-row">
            <input type="checkbox" checked data-pass-idx="${i}" />
            <span class="art-pill art-${App.articleClass(it.article)}">${App.escapeHtml(it.article || '-')}</span>
            <strong>${App.escapeHtml(it.word)}</strong>
            <span>— ${App.escapeHtml(it.meaning)}</span>
          </label>
        `).join('');
        $('btnConfirmPassageAdd').classList.remove('hidden');
      } catch (err) {
        App.toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ Trích xuất từ vựng';
      }
    });

    $('btnConfirmPassageAdd').addEventListener('click', () => {
      const topic = $('passageTopic').value;
      const einheit = $('passageEinheit').value;
      const level = App.normalizeLevel($('passageLevel') ? $('passageLevel').value : '', '');
      let count = 0;
      $('passagePreviewArea').querySelectorAll('input[type="checkbox"]:checked').forEach((cb) => {
        const it = passageParsedItems[Number(cb.dataset.passIdx)];
        if (it && it.word) {
          App.appData.vocab.unshift(App.createVocabEntry({ ...it, topic, einheit, level }));
          count++;
        }
      });
      if (count) {
        App.saveData();
        App.renderVocabTab();
        App.renderReviewVocabStats();
        App.toast(`Đã thêm ${count} từ trích xuất từ đoạn văn!`, 'success');
      }
      App.closeModal('modalPassageVocab');
    });

    // Manage Topics Modal
    $('btnOpenTopicsModal').addEventListener('click', () => {
      App.renderTopicsModal();
      App.openModal('modalTopics');
    });
    $('btnAddTopic').addEventListener('click', () => {
      const name = $('inputNewTopic').value.trim();
      if (!name) return;
      if (App.appData.topics.includes(name)) {
        App.toast('Chủ đề này đã tồn tại.', 'warn');
        return;
      }
      App.appData.topics.push(name);
      $('inputNewTopic').value = '';
      App.saveData();
      App.populateTopicSelects();
      App.renderTopicsModal();
      App.toast(`Đã thêm chủ đề "${name}".`, 'success');
    });
    $('topicsList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-topic]');
      if (!btn) return;
      if (App.appData.topics.length <= 1) {
        App.toast('Cần giữ lại ít nhất 1 chủ đề.', 'warn');
        return;
      }
      App.appData.topics.splice(Number(btn.dataset.delTopic), 1);
      App.saveData();
      App.populateTopicSelects();
      App.renderTopicsModal();
    });
  };
})();

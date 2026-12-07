/**
 * Deutsch Studio - Das Leben A1
 * Main Application Logic (Vanilla JS, localStorage, OpenRouter AI, GitHub Gist Sync)
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'deutsch_studio_data_v1';
  const SETTINGS_KEY = 'deutsch_studio_settings_v1';
  const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
  const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
  const OPENROUTER_MODELS = [
    'openrouter/free',
    'mistralai/mistral-small-3.1-24b-instruct:free',
    'meta-llama/llama-3.3-70b-instruct:free'
  ];

  // ==================== STATE ====================
  let appData = {
    version: 1,
    updatedAt: new Date().toISOString(),
    topics: [...window.DEUTSCH_DATA.DEFAULT_TOPICS],
    vocab: [],
    grammar: [],
    customVerbSets: [],
    tableScores: {}
  };

  let settings = {
    theme: 'dark',
    openrouterApiKey: '',
    githubToken: '',
    gistId: '',
    autoSync: false,
    lastSyncAt: '',
    lastSyncedRemoteAt: ''
  };

  // Runtime UI State
  let activeTab = 'vocab';
  let activeReviewMode = 'flashcard';
  let flashcardQueue = [];
  let flashcardIndex = 0;
  let quizDirection = 'de-vi';
  let quizStats = { correct: 0, total: 0 };
  let currentQuizItem = null;

  // Speed Test state
  let speedState = {
    running: false,
    queue: [],
    current: null,
    timerId: null,
    nextTimeoutId: null,
    deadline: 0,
    score: 0,
    streak: 0,
    total: 0
  };

  // Table Drill state
  let tableState = {
    category: 'deklination', // 'deklination' | 'konjugation'
    deklinationCase: 'nominativ', // 'nominativ' | 'akkusativ' | 'dativ' | 'all'
    verbSetId: 'set-1',
    blankRatio: 0.4,
    lastFocusedInput: null,
    currentCells: [] // [{ id, answer }]
  };

  // Grammar state
  let hideAllFormulas = false;
  let maskedGrammarIds = new Set();
  let selectedReviewGrammarId = '';
  let translationMode = 'type'; // 'type' | 'chips'
  let lastFocusedTransInput = null;
  let chipStates = {}; // { [sentenceIdx]: { pool: [{id, text, used}], selected: [{id, text}] } }

  // Bulk / Passage preview buffers
  let bulkParsedItems = [];
  let bulkLastParsedRaw = '';
  let passageParsedItems = [];
  let autoSyncTimer = null;

  // ==================== HELPERS ====================
  const $ = (id) => document.getElementById(id);

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(message, type = 'info') {
    const container = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(16px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3200);
  }

  function speakGerman(text) {
    if (!text) return;
    if (!('speechSynthesis' in window)) {
      toast('Trình duyệt không hỗ trợ Web Speech API.', 'warn');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'de-DE';
    utter.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const deVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('de'));
    if (deVoice) utter.voice = deVoice;
    window.speechSynthesis.speak(utter);
  }

  function applyAutoUmlaut(inputEl, enabled) {
    if (!enabled) return;
    const start = inputEl.selectionStart;
    const val = inputEl.value;
    if (start === null) return;

    const before = val.slice(0, start);
    const after = val.slice(start);
    const rules = [
      [/ae$/, 'ä'],
      [/oe$/, 'ö'],
      [/ue$/, 'ü'],
      [/Ae$/, 'Ä'],
      [/Oe$/, 'Ö'],
      [/Ue$/, 'Ü'],
      [/AE$/, 'Ä'],
      [/OE$/, 'Ö'],
      [/UE$/, 'Ü'],
      [/sz$/, 'ß']
    ];

    for (const [regex, replacement] of rules) {
      if (regex.test(before)) {
        const newBefore = before.replace(regex, replacement);
        inputEl.value = newBefore + after;
        const pos = newBefore.length;
        inputEl.setSelectionRange(pos, pos);
        return;
      }
    }

    // Convert ss -> ß except for common short-vowel German stems (müssen/muss, essen/isst, Wasser, besser, lassen, wissen...)
    if (/ss$/.test(before) && !/(?:^|[\s,;.!?(\-])(?:m[uü]|e|i|wa|be|la|lä|wi|pa|ta|kla|ka|me|mi|na|ha)ss$/i.test(before)) {
      const newBefore = before.replace(/ss$/, 'ß');
      inputEl.value = newBefore + after;
      const pos = newBefore.length;
      inputEl.setSelectionRange(pos, pos);
    }
  }

  function insertCharAtCursor(inputEl, ch) {
    if (!inputEl) return;
    const start = inputEl.selectionStart ?? inputEl.value.length;
    const end = inputEl.selectionEnd ?? inputEl.value.length;
    inputEl.value = inputEl.value.slice(0, start) + ch + inputEl.value.slice(end);
    inputEl.focus();
    const pos = start + ch.length;
    inputEl.setSelectionRange(pos, pos);
  }

  function normalizeGermanAnswer(str) {
    return String(str || '')
      .trim()
      .toLowerCase()
      .replace(/\.{2,}/g, ' ')
      .replace(/\s+/g, ' ');
  }

  function articleClass(article) {
    if (article === 'der') return 'der';
    if (article === 'die') return 'die';
    if (article === 'das') return 'das';
    if (article === 'Plural') return 'plural';
    return 'none';
  }

  function createVocabEntry(raw) {
    return {
      id: raw.id || uid('v'),
      article: raw.article ?? '',
      word: (raw.word || '').trim(),
      plural: (raw.plural || '').trim(),
      meaning: (raw.meaning || '').trim(),
      type: raw.type || 'Danh từ',
      topic: raw.topic || appData.topics[0] || 'Essen & Trinken',
      einheit: raw.einheit || 'Einheit 4',
      note: (raw.note || '').trim(),
      status: raw.status || 'new', // 'new' | 'due' | 'scheduled' | 'mastered'
      nextReview: raw.nextReview || 0,
      wrongCount: Number(raw.wrongCount || 0),
      hard: Boolean(raw.hard),
      createdAt: raw.createdAt || new Date().toISOString()
    };
  }

  function getVocabEffectiveStatus(item) {
    if (item.status === 'mastered') return 'mastered';
    if (item.status === 'new') return 'new';
    if (item.status === 'scheduled' && item.nextReview && Date.now() < item.nextReview) {
      return 'scheduled';
    }
    return 'due';
  }

  function isVocabDue(item) {
    const st = getVocabEffectiveStatus(item);
    return st === 'new' || st === 'due';
  }

  // ==================== PERSISTENCE ====================
  function loadState() {
    try {
      const savedSettings = localStorage.getItem(SETTINGS_KEY);
      if (savedSettings) {
        settings = { ...settings, ...JSON.parse(savedSettings) };
      }
    } catch (e) {
      console.warn('Could not load settings:', e);
    }

    try {
      const savedData = localStorage.getItem(STORAGE_KEY);
      if (savedData) {
        const parsed = JSON.parse(savedData);
        appData = {
          version: 1,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          topics: Array.isArray(parsed.topics) && parsed.topics.length ? parsed.topics : [...window.DEUTSCH_DATA.DEFAULT_TOPICS],
          vocab: Array.isArray(parsed.vocab) ? parsed.vocab.map(createVocabEntry) : [],
          grammar: Array.isArray(parsed.grammar) ? parsed.grammar : [],
          customVerbSets: Array.isArray(parsed.customVerbSets) ? parsed.customVerbSets : [],
          tableScores: parsed.tableScores && typeof parsed.tableScores === 'object' ? parsed.tableScores : {}
        };
      } else {
        // First visit: preload sample Das Leben A1 vocab & 6 core grammar structures
        appData.vocab = window.DEUTSCH_DATA.SAMPLE_VOCAB.map(createVocabEntry);
        appData.grammar = JSON.parse(JSON.stringify(window.DEUTSCH_DATA.SAMPLE_GRAMMAR));
        saveData(false);
      }
    } catch (e) {
      console.warn('Could not load appData:', e);
      appData.vocab = window.DEUTSCH_DATA.SAMPLE_VOCAB.map(createVocabEntry);
      appData.grammar = JSON.parse(JSON.stringify(window.DEUTSCH_DATA.SAMPLE_GRAMMAR));
    }
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    updateHeaderDots();
  }

  function saveData(triggerAutoSync = true) {
    appData.updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    updateBadges();
    if (triggerAutoSync && settings.autoSync && settings.githubToken && settings.gistId) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = setTimeout(() => {
        pushToGist(true);
      }, 1500);
    }
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', settings.theme);
    $('themeIcon').textContent = settings.theme === 'dark' ? '☀️' : '🌙';
  }

  function updateHeaderDots() {
    $('apiStatusDot').classList.toggle('connected', Boolean(settings.openrouterApiKey));
    $('syncStatusDot').classList.toggle('connected', Boolean(settings.githubToken && settings.gistId));
  }

  function updateBadges() {
    $('badgeVocabCount').textContent = appData.vocab.length;
    const dueCount = appData.vocab.filter(isVocabDue).length;
    $('badgeDueCount').textContent = dueCount;
    $('badgeGrammarCount').textContent = appData.grammar.length;
  }

  // ==================== OPENROUTER AI API (WITH SEQUENTIAL FALLBACK) ====================
  function extractJsonFromText(rawText) {
    const cleaned = String(rawText || '')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim();
    try {
      return JSON.parse(cleaned);
    } catch (_) {
      const startArr = cleaned.indexOf('[');
      const startObj = cleaned.indexOf('{');
      let start = -1;
      let end = -1;
      if (startArr !== -1 && (startObj === -1 || startArr < startObj)) {
        start = startArr;
        end = cleaned.lastIndexOf(']');
      } else if (startObj !== -1) {
        start = startObj;
        end = cleaned.lastIndexOf('}');
      }
      if (start !== -1 && end > start) {
        return JSON.parse(cleaned.slice(start, end + 1));
      }
      throw new Error('Phản hồi AI không phải JSON hợp lệ.');
    }
  }

  async function callAI(prompt, expectJson = false) {
    if (!settings.openrouterApiKey) {
      openModal('modalApi');
      throw new Error('Vui lòng nhập OpenRouter API Key trước khi dùng tính năng AI.');
    }

    const systemContent = expectJson
      ? 'Bạn là trợ lý học tiếng Đức chuẩn giáo trình Das Leben A1 (Cornelsen). Chỉ trả về đúng JSON hợp lệ, không thêm lời giải thích ngoài JSON.'
      : 'Bạn là trợ lý học tiếng Đức chuẩn giáo trình Das Leben A1 (Cornelsen). Trả lời ngắn gọn, chính xác bằng tiếng Việt/Đức.';

    let lastError = null;

    for (let i = 0; i < OPENROUTER_MODELS.length; i++) {
      const model = OPENROUTER_MODELS[i];
      try {
        const res = await fetch(OPENROUTER_ENDPOINT, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${settings.openrouterApiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': window.location.origin || 'https://deutsch-studio.local',
            'X-Title': 'Deutsch Studio - Das Leben A1'
          },
          body: JSON.stringify({
            model,
            temperature: 0.3,
            messages: [
              { role: 'system', content: systemContent },
              { role: 'user', content: prompt }
            ]
          })
        });

        if (res.status === 401 || res.status === 403) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(`OpenRouter API Key không hợp lệ (${errData?.error?.message || `HTTP ${res.status}`}).`);
        }

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          const msg = errData?.error?.message || `HTTP ${res.status}`;
          lastError = new Error(`[${model}] ${msg}`);
          continue; // Retry with next free model (429 / 5xx / overload)
        }

        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        const text = typeof content === 'string'
          ? content.trim()
          : Array.isArray(content)
            ? content.map((p) => p?.text || '').join('').trim()
            : '';

        if (!text) {
          lastError = new Error(`[${model}] Không trả về nội dung.`);
          continue;
        }

        if (expectJson) {
          return extractJsonFromText(text);
        }
        return text;
      } catch (err) {
        if (err.message && err.message.includes('API Key không hợp lệ')) {
          throw err;
        }
        lastError = err;
        // Network error or JSON parse failure -> try next fallback model
      }
    }

    throw new Error(`Tất cả các model miễn phí trên OpenRouter đang bận hoặc gặp lỗi. Chi tiết: ${lastError?.message || 'Không rõ'}`);
  }

  // ==================== GITHUB GIST SYNC ====================
  const GIST_FILENAME = 'deutsch-studio-a1-backup.json';

  async function createNewGist() {
    const token = $('inputGithubToken').value.trim();
    if (!token) {
      showStatusMsg('syncStatusMsg', 'Vui lòng nhập GitHub Personal Access Token trước.', 'err');
      return;
    }
    showStatusMsg('syncStatusMsg', 'Đang tạo Gist mới...', 'info');
    try {
      const res = await fetch('https://api.github.com/gists', {
        method: 'POST',
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          description: 'Deutsch Studio - Das Leben A1 Sync Data',
          public: false,
          files: {
            [GIST_FILENAME]: {
              content: JSON.stringify(appData, null, 2)
            }
          }
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      $('inputGistId').value = data.id;
      settings.githubToken = token;
      settings.gistId = data.id;
      settings.lastSyncAt = new Date().toLocaleString('vi-VN');
      settings.lastSyncedRemoteAt = appData.updatedAt;
      saveSettings();
      $('lastSyncInfo').textContent = `Đồng bộ lần cuối: ${settings.lastSyncAt}`;
      showStatusMsg('syncStatusMsg', `Đã tạo Gist thành công! ID: ${data.id}`, 'ok');
      toast('Đã tạo GitHub Gist mới và đẩy dữ liệu lên!', 'success');
    } catch (err) {
      showStatusMsg('syncStatusMsg', `Lỗi tạo Gist: ${err.message}`, 'err');
    }
  }

  async function pushToGist(silent = false) {
    const token = silent ? settings.githubToken : $('inputGithubToken').value.trim();
    const gistId = silent ? settings.gistId : $('inputGistId').value.trim();
    if (!token || !gistId) {
      if (!silent) showStatusMsg('syncStatusMsg', 'Cần nhập đủ GitHub Token và Gist ID.', 'err');
      return;
    }
    if (!silent) showStatusMsg('syncStatusMsg', 'Đang kiểm tra phiên bản trên Gist...', 'info');
    try {
      // Check remote Gist updatedAt before overwriting
      const checkRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json'
        }
      });
      if (checkRes.ok) {
        const remoteGist = await checkRes.json();
        const remoteFile = remoteGist.files?.[GIST_FILENAME] || Object.values(remoteGist.files || {})[0];
        if (remoteFile?.content) {
          try {
            const remoteData = JSON.parse(remoteFile.content);
            const remoteTime = Date.parse(remoteData?.updatedAt || '');
            const baseSyncTime = Date.parse(settings.lastSyncedRemoteAt || '');
            const localTime = Date.parse(appData?.updatedAt || '');
            const isRemoteNewer = !Number.isNaN(remoteTime) && (
              !Number.isNaN(baseSyncTime)
                ? remoteTime > baseSyncTime
                : (!Number.isNaN(localTime) && remoteTime > localTime)
            );
            if (isRemoteNewer) {
              const ok = confirm('Dữ liệu trên GitHub Gist mới hơn trên máy này. Bạn có chắc muốn ghi đè không?');
              if (!ok) {
                if (!silent) showStatusMsg('syncStatusMsg', 'Đã hủy Push để tránh ghi đè dữ liệu mới hơn trên Gist.', 'info');
                else toast('Đã hủy tự động đồng bộ vì Gist có dữ liệu mới hơn.', 'warn');
                return;
              }
            }
          } catch (_) {
            // Ignore malformed remote JSON and proceed
          }
        }
      }

      if (!silent) showStatusMsg('syncStatusMsg', 'Đang đẩy dữ liệu lên Gist...', 'info');
      const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          files: {
            [GIST_FILENAME]: {
              content: JSON.stringify(appData, null, 2)
            }
          }
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `HTTP ${res.status}`);
      }
      settings.githubToken = token;
      settings.gistId = gistId;
      settings.lastSyncAt = new Date().toLocaleString('vi-VN');
      settings.lastSyncedRemoteAt = appData.updatedAt;
      saveSettings();
      $('lastSyncInfo').textContent = `Đồng bộ lần cuối: ${settings.lastSyncAt}`;
      if (!silent) {
        showStatusMsg('syncStatusMsg', 'Đẩy dữ liệu (Push) lên Gist thành công!', 'ok');
        toast('Đã đẩy dữ liệu lên GitHub Gist.', 'success');
      }
    } catch (err) {
      if (!silent) {
        showStatusMsg('syncStatusMsg', `Lỗi Push: ${err.message}`, 'err');
      } else {
        toast(`Tự động đồng bộ thất bại: ${err.message}`, 'error');
      }
    }
  }

  async function pullFromGist() {
    const token = $('inputGithubToken').value.trim();
    const gistId = $('inputGistId').value.trim();
    if (!token || !gistId) {
      showStatusMsg('syncStatusMsg', 'Cần nhập đủ GitHub Token và Gist ID.', 'err');
      return;
    }
    showStatusMsg('syncStatusMsg', 'Đang kéo dữ liệu từ Gist về...', 'info');
    try {
      const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json'
        }
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const file = data.files?.[GIST_FILENAME] || Object.values(data.files || {})[0];
      if (!file || !file.content) {
        throw new Error('Không tìm thấy file dữ liệu trong Gist.');
      }
      const imported = JSON.parse(file.content);
      applyImportedData(imported);
      settings.githubToken = token;
      settings.gistId = gistId;
      settings.lastSyncAt = new Date().toLocaleString('vi-VN');
      settings.lastSyncedRemoteAt = appData.updatedAt;
      saveSettings();
      $('lastSyncInfo').textContent = `Đồng bộ lần cuối: ${settings.lastSyncAt}`;
      showStatusMsg('syncStatusMsg', 'Kéo dữ liệu (Pull) từ Gist thành công!', 'ok');
      toast('Đã cập nhật dữ liệu từ GitHub Gist!', 'success');
    } catch (err) {
      showStatusMsg('syncStatusMsg', `Lỗi Pull: ${err.message}`, 'err');
    }
  }

  function showStatusMsg(elId, msg, type) {
    const el = $(elId);
    el.textContent = msg;
    el.className = `status-msg ${type}`;
  }

  // ==================== EXPORT / IMPORT DATA ====================
  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportJson() {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`deutsch-studio-a1-${stamp}.json`, JSON.stringify(appData, null, 2), 'application/json');
    toast('Đã tải file sao lưu JSON.', 'success');
  }

  function exportTxt() {
    const lines = [
      '========================================',
      'DEUTSCH STUDIO - DAS LEBEN A1',
      `Xuất ngày: ${new Date().toLocaleString('vi-VN')}`,
      '========================================',
      '',
      `1. KHO TỪ VỰNG (${appData.vocab.length} từ)`,
      '----------------------------------------'
    ];
    appData.vocab.forEach((v, i) => {
      const art = v.article && v.article !== 'Plural' ? `${v.article} ` : '';
      const pl = v.plural && v.plural !== '-' ? ` (${v.plural})` : '';
      lines.push(`${i + 1}. ${art}${v.word}${pl} — ${v.meaning} [${v.type} | ${v.topic} | ${v.einheit}]${v.note ? ' | Mẹo: ' + v.note : ''}`);
    });
    lines.push('', `2. KHO NGỮ PHÁP (${appData.grammar.length} cấu trúc)`, '----------------------------------------');
    appData.grammar.forEach((g, i) => {
      lines.push(`${i + 1}. ${g.title} (${g.einheit})`);
      lines.push(`   Công thức: ${g.formula}`);
      if (g.explanation) lines.push(`   Giải thích: ${g.explanation}`);
      if (g.examples?.length) {
        g.examples.forEach((ex) => lines.push(`   • ${ex}`));
      }
      lines.push('');
    });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`deutsch-studio-a1-${stamp}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
    toast('Đã xuất file TXT.', 'success');
  }

  function applyImportedData(imported) {
    if (!imported || typeof imported !== 'object') {
      throw new Error('File JSON không hợp lệ.');
    }
    appData = {
      version: 1,
      updatedAt: imported.updatedAt || new Date().toISOString(),
      topics: Array.isArray(imported.topics) && imported.topics.length ? imported.topics : [...window.DEUTSCH_DATA.DEFAULT_TOPICS],
      vocab: Array.isArray(imported.vocab) ? imported.vocab.map(createVocabEntry) : [],
      grammar: Array.isArray(imported.grammar) ? imported.grammar : [],
      customVerbSets: Array.isArray(imported.customVerbSets) ? imported.customVerbSets : [],
      tableScores: imported.tableScores && typeof imported.tableScores === 'object' ? imported.tableScores : {}
    };
    saveData(false);
    renderAll();
  }

  // ==================== MODAL HELPERS ====================
  function openModal(id) {
    $(id).classList.remove('hidden');
  }

  function closeModal(id) {
    $(id).classList.add('hidden');
  }

  // ==================== TAB 1: VOCAB BANK ====================
  function populateTopicSelects() {
    const datalist = $('topicDatalist');
    if (datalist) {
      datalist.innerHTML = appData.topics.map((t) => `<option value="${escapeHtml(t)}"></option>`).join('');
    }

    const passageSel = $('passageTopic');
    if (passageSel) {
      const prev = passageSel.value;
      passageSel.innerHTML = appData.topics.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
      if (prev && appData.topics.includes(prev)) passageSel.value = prev;
    }

    const filterSel = $('filterVocabTopic');
    const prevFilter = filterSel.value;
    filterSel.innerHTML = `<option value="">Tất cả chủ đề</option>` +
      appData.topics.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    if (prevFilter && appData.topics.includes(prevFilter)) filterSel.value = prevFilter;
  }

  function renderVocabTab() {
    populateTopicSelects();
    const total = appData.vocab.length;
    const mastered = appData.vocab.filter((v) => v.status === 'mastered').length;
    const pct = total ? Math.round((mastered / total) * 100) : 0;

    $('vocabProgressText').textContent = `Đã thuộc: ${mastered} / ${total} từ (${pct}%)`;
    $('vocabProgressFill').style.width = `${pct}%`;

    const q = $('vocabSearch').value.trim().toLowerCase();
    const fType = $('filterVocabType').value;
    const fTopic = $('filterVocabTopic').value;
    const fEinheit = $('filterVocabEinheit').value;
    const fStatus = $('filterVocabStatus').value;

    const filtered = appData.vocab.filter((v) => {
      if (q) {
        const hay = `${v.article} ${v.word} ${v.plural} ${v.meaning} ${v.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (fType && v.type !== fType) return false;
      if (fTopic && v.topic !== fTopic) return false;
      if (fEinheit && v.einheit !== fEinheit) return false;
      if (fStatus === 'new' && v.status !== 'new') return false;
      if (fStatus === 'mastered' && v.status !== 'mastered') return false;
      if (fStatus === 'wrong' && !(v.wrongCount > 0)) return false;
      if (fStatus === 'hard' && !v.hard) return false;
      return true;
    });

    const listEl = $('vocabList');
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;">Không có từ vựng nào khớp bộ lọc. Hãy thêm từ mới hoặc bấm <strong>Nạp gói mẫu A1</strong>!</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((v) => {
      const ac = articleClass(v.article);
      const artBadge = v.article ? `<span class="art-pill art-${ac}">${escapeHtml(v.article)}</span>` : '';
      const speakPhrase = (v.article && v.article !== 'Plural' ? `${v.article} ` : '') + v.word;
      return `
        <article class="vocab-card border-${ac} ${v.status === 'mastered' ? 'is-mastered' : ''}">
          <div class="vocab-card-top">
            <div>
              <div class="vocab-word-line">
                ${artBadge}
                <span class="vocab-word-text">${escapeHtml(v.word)}</span>
              </div>
              ${v.plural && v.plural !== '-' ? `<div class="vocab-plural">Pl.: ${escapeHtml(v.plural)}</div>` : ''}
            </div>
            <button type="button" class="icon-btn" data-speak="${escapeHtml(speakPhrase)}" title="Nghe phát âm tiếng Đức">🔊</button>
          </div>
          <div class="vocab-meaning">${escapeHtml(v.meaning)}</div>
          <div class="vocab-meta">
            <span class="meta-tag">${escapeHtml(v.type)}</span>
            <span class="meta-tag">${escapeHtml(v.topic)}</span>
            <span class="meta-tag">${escapeHtml(v.einheit)}</span>
            ${v.wrongCount > 0 ? `<span class="meta-tag tag-wrong">Sai ${v.wrongCount} lần</span>` : ''}
            ${v.hard ? `<span class="meta-tag tag-hard">★ Khó nhớ</span>` : ''}
          </div>
          ${v.note ? `<div class="vocab-note">💡 ${escapeHtml(v.note)}</div>` : ''}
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
  }

  function resetVocabForm() {
    $('vocabEditId').value = '';
    $('vocabForm').reset();
    $('vocabEinheit').value = 'Einheit 4';
    $('vocabFormTitle').textContent = 'Thêm từ vựng mới';
    $('btnSaveVocab').textContent = '💾 Lưu từ vựng';
    $('btnCancelEditVocab').classList.add('hidden');
  }

  function startEditVocab(id) {
    const v = appData.vocab.find((x) => x.id === id);
    if (!v) return;
    $('vocabEditId').value = v.id;
    $('vocabArticle').value = v.article || '';
    $('vocabWord').value = v.word;
    $('vocabPlural').value = v.plural || '';
    $('vocabMeaning').value = v.meaning;
    $('vocabType').value = v.type || 'Danh từ';
    $('vocabTopic').value = v.topic || '';
    $('vocabEinheit').value = v.einheit || 'Einheit 4';
    $('vocabNote').value = v.note || '';
    $('vocabFormTitle').textContent = `Đang sửa từ: ${v.word}`;
    $('btnSaveVocab').textContent = '💾 Cập nhật từ';
    $('btnCancelEditVocab').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function aiQuickFillVocab() {
    const word = $('vocabWord').value.trim();
    if (!word) {
      toast('Hãy nhập từ tiếng Đức vào ô "Từ gốc tiếng Đức" trước.', 'warn');
      $('vocabWord').focus();
      return;
    }
    const btn = $('btnAiQuickFillVocab');
    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ Đang gọi AI...';
    try {
      const prompt = `Bạn là giáo viên tiếng Đức theo giáo trình Das Leben A1 (Cornelsen).
Hãy phân tích từ tiếng Đức: "${word}".
Trả về JSON duy nhất với các khóa:
{
  "article": "der" | "die" | "das" | "Plural" | "",
  "word": "từ chuẩn viết hoa đúng chính tả tiếng Đức (bỏ mạo từ)",
  "plural": "dạng số nhiều kèm die (hoặc '-' nếu không có)",
  "meaning": "nghĩa tiếng Việt ngắn gọn, tự nhiên",
  "type": "Danh từ" | "Động từ" | "Tính từ" | "Trạng từ" | "Cụm từ",
  "note": "1 mẹo nhớ hoặc ví dụ A1 rất ngắn bằng tiếng Việt/Đức"
}`;
      const res = await callAI(prompt, true);
      $('vocabArticle').value = ['der', 'die', 'das', 'Plural', ''].includes(res.article) ? res.article : '';
      if (res.word) $('vocabWord').value = res.word;
      $('vocabPlural').value = res.plural || '-';
      if (res.meaning) $('vocabMeaning').value = res.meaning;
      if (['Danh từ', 'Động từ', 'Tính từ', 'Trạng từ', 'Cụm từ'].includes(res.type)) {
        $('vocabType').value = res.type;
      }
      if (res.note) $('vocabNote').value = res.note;
      toast('AI đã điền thông tin từ vựng!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  }

  function renderTopicsModal() {
    const list = $('topicsList');
    list.innerHTML = appData.topics.map((t, idx) => `
      <div class="topic-row">
        <span>${escapeHtml(t)}</span>
        <button type="button" class="icon-btn danger" data-del-topic="${idx}">Xóa</button>
      </div>
    `).join('');
  }

  function loadSampleVocab() {
    const existingKeys = new Set(appData.vocab.map((v) => v.word.toLowerCase()));
    let added = 0;
    window.DEUTSCH_DATA.SAMPLE_VOCAB.forEach((item) => {
      if (!existingKeys.has(item.word.toLowerCase())) {
        appData.vocab.push(createVocabEntry(item));
        added++;
      }
    });
    if (added > 0) {
      saveData();
      renderVocabTab();
      renderReviewVocabStats();
      toast(`Đã nạp thêm ${added} từ vựng mẫu Das Leben A1!`, 'success');
    } else {
      toast('Tất cả từ vựng mẫu đã có sẵn trong kho của bạn.', 'info');
    }
  }

  // ==================== TAB 2: REVIEW VOCAB ====================
  function getReviewPool() {
    const scope = $('reviewScopeFilter').value;
    const einheit = $('reviewEinheitFilter').value;
    return appData.vocab.filter((v) => {
      if (einheit && v.einheit !== einheit) return false;
      if (scope === 'due') return isVocabDue(v);
      if (scope === 'wrong') return v.wrongCount > 0;
      if (scope === 'hard') return v.hard;
      return true;
    });
  }

  function renderReviewVocabStats() {
    let cNew = 0, cDue = 0, cSched = 0, cMaster = 0, wrongSum = 0;
    appData.vocab.forEach((v) => {
      const st = getVocabEffectiveStatus(v);
      if (st === 'new') cNew++;
      else if (st === 'due') cDue++;
      else if (st === 'scheduled') cSched++;
      else if (st === 'mastered') cMaster++;
      wrongSum += Number(v.wrongCount || 0);
    });
    $('statNew').textContent = cNew;
    $('statDue').textContent = cDue;
    $('statScheduled').textContent = cSched;
    $('statMastered').textContent = cMaster;
    $('statWrongTotal').textContent = wrongSum;
  }

  function initActiveReviewMode() {
    renderReviewVocabStats();
    stopSpeedTimer();
    if (activeReviewMode === 'flashcard') initFlashcardMode();
    else if (activeReviewMode === 'quiz') initQuizMode();
    else if (activeReviewMode === 'speed') renderSpeedStartScreen();
  }

  // --- Mode 1: Flashcard ---
  function initFlashcardMode() {
    flashcardQueue = [...getReviewPool()].sort(() => Math.random() - 0.5);
    flashcardIndex = 0;
    renderFlashcard();
  }

  function renderFlashcard() {
    const container = $('flashcardContainer');
    if (!flashcardQueue.length) {
      container.innerHTML = `<div class="empty-state">🎉 Không còn từ nào cần ôn trong phạm vi này! Hãy đổi bộ lọc sang <strong>Tất cả từ vựng</strong> để luyện thêm.</div>`;
      return;
    }
    if (flashcardIndex >= flashcardQueue.length) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>🎉 Hoàn thành phiên Flashcard!</h3>
          <p class="muted">Bạn đã ôn xong ${flashcardQueue.length} thẻ từ vựng.</p>
          <button type="button" class="btn btn-primary" style="margin-top: 12px;" id="btnRestartFlashcard">🔄 Ôn lại lượt mới</button>
        </div>
      `;
      $('btnRestartFlashcard').addEventListener('click', initFlashcardMode);
      return;
    }

    const v = flashcardQueue[flashcardIndex];
    const ac = articleClass(v.article);
    const speakPhrase = (v.article && v.article !== 'Plural' ? `${v.article} ` : '') + v.word;
    const artBadge = v.article ? `<span class="art-pill art-${ac}">${escapeHtml(v.article)}</span>` : '';

    container.innerHTML = `
      <div class="flashcard-wrap">
        <div class="flashcard-counter">
          <span>Thẻ ${flashcardIndex + 1} / ${flashcardQueue.length}</span>
          <span>${escapeHtml(v.einheit)} • ${escapeHtml(v.topic)}</span>
        </div>
        <div class="flashcard-scene" id="fcScene">
          <div class="flashcard-inner">
            <div class="flashcard-face flashcard-front">
              <span class="meta-tag">${escapeHtml(v.type)}</span>
              <div class="fc-word">${escapeHtml(v.word)}</div>
              <button type="button" class="btn btn-secondary btn-sm" id="fcSpeakFront">🔊 Nghe phát âm (de-DE)</button>
              <span class="muted small">Click thẻ hoặc nhấn phím Space để lật mặt sau</span>
            </div>
            <div class="flashcard-face flashcard-back">
              <div class="vocab-word-line">
                ${artBadge}
                <span class="fc-word">${escapeHtml(v.word)}</span>
              </div>
              ${v.plural && v.plural !== '-' ? `<div class="muted">Số nhiều: <strong>${escapeHtml(v.plural)}</strong></div>` : ''}
              <div class="fc-meaning">${escapeHtml(v.meaning)}</div>
              ${v.note ? `<div class="vocab-note">💡 ${escapeHtml(v.note)}</div>` : ''}
              <button type="button" class="btn btn-ghost btn-xs" id="fcSpeakBack">🔊 Đọc lại</button>
            </div>
          </div>
        </div>
        <div class="fc-actions">
          <button type="button" class="fc-rate-btn fc-rate-again" data-rate="again">1. Quên / Sai</button>
          <button type="button" class="fc-rate-btn fc-rate-hard" data-rate="hard">2. Khó nhớ</button>
          <button type="button" class="fc-rate-btn fc-rate-good" data-rate="good">3. Ôn sau 2 ngày</button>
          <button type="button" class="fc-rate-btn fc-rate-master" data-rate="master">4. Đã thuộc</button>
        </div>
      </div>
    `;

    const scene = $('fcScene');
    scene.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      scene.classList.toggle('flipped');
    });
    $('fcSpeakFront').addEventListener('click', () => speakGerman(speakPhrase));
    $('fcSpeakBack').addEventListener('click', () => speakGerman(speakPhrase));
    container.querySelectorAll('.fc-rate-btn').forEach((btn) => {
      btn.addEventListener('click', () => rateFlashcard(v.id, btn.dataset.rate));
    });
  }

  function rateFlashcard(vocabId, rating) {
    const item = appData.vocab.find((x) => x.id === vocabId);
    if (item) {
      if (rating === 'again') {
        item.status = 'due';
        item.nextReview = Date.now();
        item.wrongCount = (item.wrongCount || 0) + 1;
      } else if (rating === 'hard') {
        item.status = 'due';
        item.hard = true;
        item.nextReview = Date.now();
      } else if (rating === 'good') {
        item.status = 'scheduled';
        item.nextReview = Date.now() + TWO_DAYS_MS;
      } else if (rating === 'master') {
        item.status = 'mastered';
        item.hard = false;
        item.nextReview = 0;
      }
      saveData();
      renderReviewVocabStats();
    }
    flashcardIndex++;
    renderFlashcard();
  }

  // --- Mode 2: Multiple Choice Quiz ---
  function initQuizMode() {
    quizStats = { correct: 0, total: 0 };
    $('quizScoreText').textContent = 'Đúng: 0 / 0';
    renderNextQuizQuestion();
  }

  function renderNextQuizQuestion() {
    const container = $('quizContainer');
    const pool = getReviewPool();
    if (appData.vocab.length < 4) {
      container.innerHTML = `<div class="empty-state">Cần ít nhất 4 từ vựng trong kho để tạo trắc nghiệm 4 đáp án.</div>`;
      return;
    }
    const sourcePool = pool.length ? pool : appData.vocab;
    const target = sourcePool[Math.floor(Math.random() * sourcePool.length)];
    currentQuizItem = target;

    const distractors = appData.vocab
      .filter((v) => v.id !== target.id)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    const options = [target, ...distractors].sort(() => Math.random() - 0.5);

    const isDeVi = quizDirection === 'de-vi';
    const fullGerman = (v) => (v.article && v.article !== 'Plural' ? `${v.article} ` : '') + v.word;
    const promptText = isDeVi ? fullGerman(target) : target.meaning;

    container.innerHTML = `
      <div class="quiz-card">
        <span class="meta-tag">${isDeVi ? 'Chọn nghĩa tiếng Việt đúng' : 'Chọn từ tiếng Đức tương ứng'}</span>
        <div class="quiz-prompt">${escapeHtml(promptText)}</div>
        ${isDeVi ? `<button type="button" class="btn btn-ghost btn-xs" id="quizSpeakBtn">🔊 Nghe phát âm</button>` : ''}
        <div class="quiz-options">
          ${options.map((opt, idx) => `
            <button type="button" class="quiz-opt" data-opt-id="${opt.id}" data-opt-idx="${idx}">
              <span class="quiz-opt-key">${idx + 1}</span>${escapeHtml(isDeVi ? opt.meaning : fullGerman(opt))}
            </button>
          `).join('')}
        </div>
        <div id="quizNextArea" class="hidden" style="margin-top: 16px;">
          <button type="button" class="btn btn-primary" id="btnQuizNext">Câu tiếp theo → <span class="small" style="opacity:0.8;">(Enter / Space)</span></button>
        </div>
      </div>
    `;

    if (isDeVi) {
      $('quizSpeakBtn').addEventListener('click', () => speakGerman(fullGerman(target)));
    }

    container.querySelectorAll('.quiz-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosenId = btn.dataset.optId;
        const isCorrect = chosenId === target.id;
        quizStats.total++;
        if (isCorrect) {
          quizStats.correct++;
          btn.classList.add('correct');
          if (target.status === 'new' || target.status === 'due') {
            target.status = 'scheduled';
            target.nextReview = Date.now() + TWO_DAYS_MS;
          }
        } else {
          btn.classList.add('wrong');
          target.wrongCount = (target.wrongCount || 0) + 1;
          target.status = 'due';
          const rightBtn = container.querySelector(`.quiz-opt[data-opt-id="${target.id}"]`);
          if (rightBtn) rightBtn.classList.add('correct');
        }
        container.querySelectorAll('.quiz-opt').forEach((b) => (b.disabled = true));
        $('quizScoreText').textContent = `Đúng: ${quizStats.correct} / ${quizStats.total}`;
        saveData();
        renderReviewVocabStats();
        speakGerman(fullGerman(target));
        $('quizNextArea').classList.remove('hidden');
      });
    });

    $('btnQuizNext').addEventListener('click', renderNextQuizQuestion);
  }

  // --- Mode 3: Speed Test der / die / das ---
  function stopSpeedTimer() {
    if (speedState.timerId) {
      clearInterval(speedState.timerId);
      speedState.timerId = null;
    }
    if (speedState.nextTimeoutId) {
      clearTimeout(speedState.nextTimeoutId);
      speedState.nextTimeoutId = null;
    }
    speedState.running = false;
  }

  function renderSpeedStartScreen() {
    const nouns = getReviewPool().filter((v) => ['der', 'die', 'das'].includes(v.article));
    const fallbackNouns = appData.vocab.filter((v) => ['der', 'die', 'das'].includes(v.article));
    const usable = nouns.length ? nouns : fallbackNouns;
    const container = $('speedContainer');

    if (!usable.length) {
      container.innerHTML = `<div class="empty-state">Cần ít nhất 1 danh từ có mạo từ <strong>der / die / das</strong> để chơi Speed Test.</div>`;
      return;
    }

    container.innerHTML = `
      <div class="speed-card">
        <h3>⚡ Speed Test phản xạ der / die / das</h3>
        <p class="muted" style="margin: 8px 0 18px;">Bạn có <strong>5 giây</strong> cho mỗi danh từ. Dùng chuột hoặc phím tắt <kbd>1</kbd> (der), <kbd>2</kbd> (die), <kbd>3</kbd> (das). Hiện có <strong>${usable.length}</strong> danh từ sẵn sàng.</p>
        <button type="button" class="btn btn-primary" id="btnStartSpeedTest">🚀 Bắt đầu Speed Test</button>
      </div>
    `;
    $('btnStartSpeedTest').addEventListener('click', () => startSpeedTest(usable));
  }

  function startSpeedTest(nouns) {
    stopSpeedTimer();
    speedState = {
      running: true,
      queue: [...nouns].sort(() => Math.random() - 0.5),
      current: null,
      timerId: null,
      nextTimeoutId: null,
      deadline: 0,
      score: 0,
      streak: 0,
      total: 0
    };
    nextSpeedWord();
  }

  function nextSpeedWord() {
    clearInterval(speedState.timerId);
    if (!speedState.queue.length) {
      speedState.running = false;
      const pct = speedState.total ? Math.round((speedState.score / speedState.total) * 100) : 0;
      $('speedContainer').innerHTML = `
        <div class="speed-card">
          <h3>🏁 Kết thúc Speed Test!</h3>
          <p style="font-size: 20px; font-weight: 800; margin: 12px 0;">Điểm: ${speedState.score} / ${speedState.total} (${pct}%)</p>
          <button type="button" class="btn btn-primary" id="btnReplaySpeed">🔄 Chơi lại</button>
        </div>
      `;
      $('btnReplaySpeed').addEventListener('click', renderSpeedStartScreen);
      return;
    }

    const item = speedState.queue.shift();
    speedState.current = item;
    speedState.deadline = Date.now() + 5000;

    $('speedContainer').innerHTML = `
      <div class="speed-card">
        <div class="speed-stats">
          <span>Điểm: <strong>${speedState.score} / ${speedState.total}</strong></span>
          <span>🔥 Chuỗi đúng: <strong>${speedState.streak}</strong></span>
          <span>Còn lại: <strong>${speedState.queue.length + 1}</strong></span>
        </div>
        <div class="speed-timer-track">
          <div class="speed-timer-bar" id="speedTimerBar" style="width: 100%"></div>
        </div>
        <div class="speed-noun">${escapeHtml(item.word)}</div>
        <div class="speed-meaning">${escapeHtml(item.meaning)}</div>
        <div class="speed-btns">
          <button type="button" class="speed-btn speed-btn-der" data-pick="der">der <kbd>Phím 1</kbd></button>
          <button type="button" class="speed-btn speed-btn-die" data-pick="die">die <kbd>Phím 2</kbd></button>
          <button type="button" class="speed-btn speed-btn-das" data-pick="das">das <kbd>Phím 3</kbd></button>
        </div>
        <div class="speed-feedback" id="speedFeedback"></div>
      </div>
    `;

    $('speedContainer').querySelectorAll('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => handleSpeedAnswer(btn.dataset.pick));
    });

    speedState.timerId = setInterval(() => {
      const left = Math.max(0, speedState.deadline - Date.now());
      const bar = $('speedTimerBar');
      if (bar) bar.style.width = `${(left / 5000) * 100}%`;
      if (left <= 0) {
        handleSpeedAnswer(null);
      }
    }, 50);
  }

  function handleSpeedAnswer(picked) {
    if (!speedState.running || !speedState.current) return;
    clearInterval(speedState.timerId);
    const item = speedState.current;
    speedState.current = null;
    speedState.total++;

    const fb = $('speedFeedback');
    const correct = picked === item.article;
    if (correct) {
      speedState.score++;
      speedState.streak++;
      if (fb) {
        fb.style.color = 'var(--success)';
        fb.textContent = `✅ Chính xác! ${item.article} ${item.word}`;
      }
    } else {
      speedState.streak = 0;
      item.wrongCount = (item.wrongCount || 0) + 1;
      item.status = 'due';
      saveData();
      renderReviewVocabStats();
      if (fb) {
        fb.style.color = 'var(--danger)';
        fb.textContent = picked === null
          ? `⏱️ Hết giờ! Đáp án đúng: ${item.article} ${item.word}`
          : `❌ Sai rồi! Đáp án đúng: ${item.article} ${item.word}`;
      }
    }
    speakGerman(`${item.article} ${item.word}`);
    speedState.nextTimeoutId = setTimeout(() => {
      speedState.nextTimeoutId = null;
      if (speedState.running) nextSpeedWord();
    }, 850);
  }

  // ==================== TAB 3: TABLE DRILLS ====================
  function getAllVerbSets() {
    return [...window.DEUTSCH_DATA.DEFAULT_VERB_SETS, ...appData.customVerbSets];
  }

  function populateVerbSetSelect() {
    const sel = $('verbSetSelect');
    const sets = getAllVerbSets();
    sel.innerHTML = sets.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
    if (!sets.some((s) => s.id === tableState.verbSetId)) {
      tableState.verbSetId = sets[0].id;
    }
    sel.value = tableState.verbSetId;
    const current = sets.find((s) => s.id === tableState.verbSetId);
    $('btnDeleteVerbSet').classList.toggle('hidden', Boolean(current?.isBuiltIn));
  }

  function getCurrentTableScoreKey() {
    return tableState.category === 'deklination'
      ? `deklination:${tableState.deklinationCase}`
      : `konjugation:${tableState.verbSetId}`;
  }

  function formatLastScoreBadge(scoreKey) {
    const rec = appData.tableScores?.[scoreKey];
    if (!rec) return '';
    return `<span class="table-last-score" id="tableLastScoreBadge">🏆 Gần nhất: ${rec.correct}/${rec.total} (${rec.pct}%) • ${escapeHtml(rec.time || '')}</span>`;
  }

  function renderTableExercise() {
    const container = $('tableExerciseContainer');
    tableState.currentCells = [];
    $('tableScoreSummary').textContent = '';

    const ratio = parseFloat($('tableBlankLevel').value);
    tableState.blankRatio = ratio;
    const scoreKey = getCurrentTableScoreKey();
    const scoreBadge = formatLastScoreBadge(scoreKey);

    let html = '';

    if (tableState.category === 'deklination') {
      const casesToRender = tableState.deklinationCase === 'all'
        ? ['nominativ', 'akkusativ', 'dativ']
        : [tableState.deklinationCase];

      casesToRender.forEach((caseKey, idx) => {
        const tbl = window.DEUTSCH_DATA.DEKLINATION_TABLES[caseKey];
        if (idx === 0) {
          html += `<div class="drill-title-row"><div class="drill-section-title">${escapeHtml(tbl.title)}</div>${scoreBadge}</div>`;
        } else {
          html += `<div class="drill-section-title">${escapeHtml(tbl.title)}</div>`;
        }
        html += buildDrillTableHtml(tbl.columns, tbl.rows.map((r) => ({ label: r.label, values: r.values })), caseKey, ratio);
      });
    } else {
      populateVerbSetSelect();
      const set = getAllVerbSets().find((s) => s.id === tableState.verbSetId) || getAllVerbSets()[0];
      const rows = window.DEUTSCH_DATA.PRONOUNS.map((p) => ({
        label: p,
        values: set.rows[p] || set.verbs.map(() => '')
      }));
      html += `<div class="drill-title-row"><div class="drill-section-title">${escapeHtml(set.name)}</div>${scoreBadge}</div>`;
      html += buildDrillTableHtml(set.verbs, rows, set.id, ratio);
    }

    container.innerHTML = html;

    // Bind input listeners for auto-umlaut, focus tracking, and Enter/Tab jump
    const inputs = Array.from(container.querySelectorAll('.cell-input'));
    inputs.forEach((inp, idx) => {
      inp.addEventListener('focus', () => {
        tableState.lastFocusedInput = inp;
      });
      inp.addEventListener('input', () => {
        applyAutoUmlaut(inp, $('toggleTableAutoUmlaut').checked);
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
  }

  function buildDrillTableHtml(columns, rows, prefix, blankRatio) {
    // Decide which cells are blanked out
    const totalCells = rows.length * columns.length;
    const indices = Array.from({ length: totalCells }, (_, i) => i);
    const blankCount = blankRatio >= 1 ? totalCells : Math.max(1, Math.round(totalCells * blankRatio));
    const blankSet = new Set(indices.sort(() => Math.random() - 0.5).slice(0, blankCount));

    let cellCounter = 0;
    const thead = `<thead><tr><th></th>${columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>`;
    const tbody = rows.map((row, rIdx) => {
      const tds = row.values.map((val, cIdx) => {
        const isBlank = blankSet.has(cellCounter++);
        if (!isBlank) {
          return `<td><span class="cell-given">${escapeHtml(val)}</span></td>`;
        }
        const cellId = `cell_${prefix}_${rIdx}_${cIdx}`;
        tableState.currentCells.push({ id: cellId, answer: val });
        return `<td><input type="text" class="cell-input" id="${cellId}" autocomplete="off" spellcheck="false" /></td>`;
      }).join('');
      return `<tr><th>${escapeHtml(row.label)}</th>${tds}</tr>`;
    }).join('');

    return `<table class="drill-table">${thead}<tbody>${tbody}</tbody></table>`;
  }

  function checkTableAnswers() {
    let correct = 0;
    const total = tableState.currentCells.length;
    if (!total) return;

    tableState.currentCells.forEach((cell) => {
      const inp = $(cell.id);
      if (!inp) return;
      const oldCorr = inp.parentElement.querySelector('.cell-correction');
      if (oldCorr) oldCorr.remove();

      const userVal = normalizeGermanAnswer(inp.value);
      const expected = normalizeGermanAnswer(cell.answer);
      const isOk = userVal === expected || (expected === 'x' && (userVal === '-' || userVal === 'x'));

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

    // Save latest table score to localStorage
    const scoreKey = getCurrentTableScoreKey();
    if (!appData.tableScores || typeof appData.tableScores !== 'object') appData.tableScores = {};
    const nowLabel = new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
    appData.tableScores[scoreKey] = { correct, total, pct, time: nowLabel };
    saveData();

    const titleRow = $('tableExerciseContainer').querySelector('.drill-title-row');
    if (titleRow) {
      const existingBadge = titleRow.querySelector('#tableLastScoreBadge');
      const badgeHtml = formatLastScoreBadge(scoreKey);
      if (existingBadge) existingBadge.outerHTML = badgeHtml;
      else titleRow.insertAdjacentHTML('beforeend', badgeHtml);
    }
  }

  function retryWrongTableCells() {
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
      toast('Đã xóa các ô sai để bạn điền lại!', 'info');
    } else {
      toast('Không có ô sai nào để làm lại.', 'success');
    }
  }

  function revealTableAnswers() {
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
  }

  // Custom Verb Set Modal Editor
  function buildNewVerbGrid(verbs, prefillRows = null) {
    const editor = $('newVerbTableEditor');
    if (!verbs.length) {
      editor.innerHTML = `<p class="muted small">Hãy nhập ít nhất 1 động từ.</p>`;
      return;
    }
    const thead = `<thead><tr><th>Ngôi</th>${verbs.map((v) => `<th>${escapeHtml(v)}</th>`).join('')}</tr></thead>`;
    const tbody = window.DEUTSCH_DATA.PRONOUNS.map((p) => {
      const cells = verbs.map((v, idx) => {
        const val = prefillRows?.[p]?.[idx] || '';
        return `<td><input type="text" class="cell-input new-verb-cell" data-pronoun="${escapeHtml(p)}" data-vidx="${idx}" value="${escapeHtml(val)}" /></td>`;
      }).join('');
      return `<tr><th>${escapeHtml(p)}</th>${cells}</tr>`;
    }).join('');
    editor.innerHTML = `<table class="drill-table" data-verbs='${escapeHtml(JSON.stringify(verbs))}'>${thead}<tbody>${tbody}</tbody></table>`;
  }

  // ==================== TAB 4: GRAMMAR BANK ====================
  function renderGrammarTab() {
    const total = appData.grammar.length;
    const mastered = appData.grammar.filter((g) => g.mastered).length;
    const pct = total ? Math.round((mastered / total) * 100) : 0;

    $('grammarProgressText').textContent = `Đã thuộc: ${mastered} / ${total} cấu trúc (${pct}%)`;
    $('grammarProgressFill').style.width = `${pct}%`;

    const q = $('grammarSearch').value.trim().toLowerCase();
    const fEinheit = $('filterGrammarEinheit').value;
    const fStatus = $('filterGrammarStatus').value;

    const filtered = appData.grammar.filter((g) => {
      if (q) {
        const hay = `${g.title} ${g.formula} ${g.explanation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (fEinheit && g.einheit !== fEinheit) return false;
      if (fStatus === 'mastered' && !g.mastered) return false;
      if (fStatus === 'unmastered' && g.mastered) return false;
      return true;
    });

    const listEl = $('grammarList');
    if (!filtered.length) {
      listEl.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;">Chưa có cấu trúc ngữ pháp phù hợp.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((g) => {
      const isMasked = hideAllFormulas || maskedGrammarIds.has(g.id);
      const examplesHtml = (g.examples || []).map((ex) => {
        const germanPart = ex.split(/\s+[—–-]\s+/)[0].trim();
        return `<li>${escapeHtml(ex)}<button type="button" class="btn-speak-inline" data-speak-grammar="${escapeHtml(germanPart)}" title="Nghe phát âm tiếng Đức">🔊</button></li>`;
      }).join('');
      return `
        <article class="grammar-card ${g.mastered ? 'is-mastered' : ''}">
          <div class="grammar-card-head">
            <div>
              <span class="pill-tag">${escapeHtml(g.einheit)}</span>
              <h3>${escapeHtml(g.title)}</h3>
            </div>
            <div style="display:flex; gap:4px;">
              <button type="button" class="icon-btn" data-gaction="toggle-mask" data-id="${g.id}" title="Ẩn/Hiện công thức">
                ${isMasked ? '👁️ Hiện' : '🙈 Ẩn'}
              </button>
              <button type="button" class="icon-btn ${g.mastered ? 'active-success' : ''}" data-gaction="toggle-master" data-id="${g.id}" title="Đánh dấu đã thuộc">
                ${g.mastered ? '✅' : '○'}
              </button>
              <button type="button" class="icon-btn" data-gaction="edit" data-id="${g.id}" title="Sửa">✏️</button>
              <button type="button" class="icon-btn danger" data-gaction="delete" data-id="${g.id}" title="Xóa">🗑️</button>
            </div>
          </div>

          <div class="formula-box ${isMasked ? 'masked' : ''}" data-gaction="toggle-mask" data-id="${g.id}" title="Click để ẩn/hiện công thức">
            ${escapeHtml(g.formula)}
          </div>

          ${g.explanation ? `<p class="muted" style="font-size: 13px;">${escapeHtml(g.explanation)}</p>` : ''}
          ${examplesHtml ? `<ul class="grammar-examples">${examplesHtml}</ul>` : ''}

          <div class="grammar-practice-btns">
            <button type="button" class="btn btn-secondary btn-xs" data-gaction="practice-5" data-id="${g.id}">📝 5 câu luyện dịch</button>
            <button type="button" class="btn btn-ai btn-xs" data-gaction="practice-ai" data-id="${g.id}">✨ Đặt câu AI</button>
            <button type="button" class="btn btn-outline btn-xs" data-gaction="review-struct" data-id="${g.id}">🧠 Ôn cấu trúc</button>
          </div>
        </article>
      `;
    }).join('');
  }

  function resetGrammarForm() {
    $('grammarEditId').value = '';
    $('grammarForm').reset();
    $('grammarFormTitle').textContent = 'Thêm cấu trúc ngữ pháp mới';
    $('btnSaveGrammar').textContent = '➕ Lưu cấu trúc';
    $('btnCancelEditGrammar').classList.add('hidden');
  }

  function startEditGrammar(id) {
    const g = appData.grammar.find((x) => x.id === id);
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
    const title = $('grammarTitle').value.trim();
    if (!title) {
      toast('Hãy nhập Tên cấu trúc ngữ pháp trước.', 'warn');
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
  "einheit": "Einheit 1" đến "Einheit 12",
  "examples": ["Câu tiếng Đức 1. — Nghĩa tiếng Việt 1.", "Câu tiếng Đức 2. — Nghĩa tiếng Việt 2.", "Câu tiếng Đức 3. — Nghĩa tiếng Việt 3."],
  "sentences": [
    {"vi": "Câu tiếng Việt 1 trình độ A1", "de": "Câu dịch tiếng Đức chuẩn 1."},
    {"vi": "Câu tiếng Việt 2", "de": "Câu dịch tiếng Đức chuẩn 2."},
    {"vi": "Câu tiếng Việt 3", "de": "Câu dịch tiếng Đức chuẩn 3."},
    {"vi": "Câu tiếng Việt 4", "de": "Câu dịch tiếng Đức chuẩn 4."},
    {"vi": "Câu tiếng Việt 5", "de": "Câu dịch tiếng Đức chuẩn 5."}
  ]
}`;
      const res = await callAI(prompt, true);
      if (res.formula) $('grammarFormula').value = res.formula;
      if (res.explanation) $('grammarExplanation').value = res.explanation;
      if (res.einheit) $('grammarEinheit').value = res.einheit;
      if (Array.isArray(res.examples)) $('grammarExamples').value = res.examples.join('\n');
      $('grammarForm').dataset.aiSentences = JSON.stringify(res.sentences || []);
      toast('AI đã điền công thức, giải thích và ví dụ!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  }

  // ==================== TAB 5: GRAMMAR REVIEW ====================
  function renderGrammarReviewTab(autoTriggerAi = false) {
    const sel = $('reviewGrammarSelect');
    if (!appData.grammar.length) {
      sel.innerHTML = '';
      $('grammarReviewEmpty').classList.remove('hidden');
      $('grammarReviewBody').classList.add('hidden');
      return;
    }

    $('grammarReviewEmpty').classList.add('hidden');
    $('grammarReviewBody').classList.remove('hidden');

    sel.innerHTML = appData.grammar.map((g) => `<option value="${g.id}">${escapeHtml(g.einheit)} — ${escapeHtml(g.title)}</option>`).join('');
    if (!appData.grammar.some((g) => g.id === selectedReviewGrammarId)) {
      selectedReviewGrammarId = appData.grammar[0].id;
    }
    sel.value = selectedReviewGrammarId;

    const g = appData.grammar.find((x) => x.id === selectedReviewGrammarId);
    $('rgEinheitBadge').textContent = g.einheit;
    $('rgTitle').textContent = g.title;
    $('rgExplanation').textContent = g.explanation || 'Hãy tự nhớ lại công thức tổng quát của cấu trúc này.';
    $('rgFormulaInput').value = '';
    $('rgFormulaFeedback').classList.add('hidden');

    renderTranslationSentences(g);

    if (autoTriggerAi) {
      aiGenerate5Sentences();
    }
  }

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

  function renderTranslationSentences(g) {
    const container = $('translationSentencesList');
    const sentences = (g.sentences && g.sentences.length)
      ? g.sentences.slice(0, 5)
      : [
          { vi: 'Chưa có câu luyện dịch mẫu cho cấu trúc này. Hãy bấm "AI đổi bộ 5 câu mới"!', de: '' }
        ];

    $('translationTypeTools').classList.toggle('hidden', translationMode !== 'type');
    chipStates = {};

    container.innerHTML = sentences.map((s, idx) => {
      if (s.de) buildChipStateForSentence(idx, s.de);
      return `
        <div class="sentence-item" data-sidx="${idx}">
          <div class="sentence-vi">
            <span class="sentence-num">${idx + 1}</span>
            <span>${escapeHtml(s.vi)}</span>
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
        </div>
      `;
    }).join('');

    if (translationMode === 'type') {
      container.querySelectorAll('.trans-input').forEach((inp) => {
        inp.addEventListener('focus', () => {
          lastFocusedTransInput = inp;
        });
        inp.addEventListener('input', () => {
          applyAutoUmlaut(inp, $('toggleTransAutoUmlaut').checked);
        });
      });
    } else {
      sentences.forEach((s, idx) => {
        if (s.de) renderChipUi(idx);
      });
    }
  }

  function renderChipUi(idx) {
    const st = chipStates[idx];
    if (!st) return;
    const ansEl = $(`chipAnswer_${idx}`);
    const bankEl = $(`chipBank_${idx}`);
    if (!ansEl || !bankEl) return;

    if (!st.selected.length) {
      ansEl.innerHTML = `<span class="muted small">Click các thẻ từ bên dưới để ghép câu...</span>`;
    } else {
      ansEl.innerHTML = st.selected.map((tok, pos) => `
        <button type="button" class="word-chip in-answer" data-chip-remove="${pos}">${escapeHtml(tok.text)}</button>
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
      <button type="button" class="word-chip ${tok.used ? 'used' : ''}" data-chip-add="${tok.id}">${escapeHtml(tok.text)}</button>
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
      return ($(`transInput_${idx}`)?.value || '').trim();
    }
    const st = chipStates[idx];
    if (!st) return '';
    return st.selected.map((t) => t.text).join(' ').replace(/\s+([?.!,])/g, '$1').trim();
  }

  async function aiGenerate5Sentences() {
    const g = appData.grammar.find((x) => x.id === selectedReviewGrammarId);
    if (!g) return;
    const btn = $('btnAiNew5Sentences');
    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ AI đang tạo 5 câu...';
    try {
      const sampleWords = appData.vocab.slice(0, 15).map((v) => v.word).join(', ');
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
      const res = await callAI(prompt, true);
      if (!Array.isArray(res) || !res.length) throw new Error('AI không trả về danh sách câu hợp lệ.');
      g.sentences = res.slice(0, 5).map((s) => ({ vi: String(s.vi || ''), de: String(s.de || '') }));
      saveData();
      renderTranslationSentences(g);
      toast('Đã tạo bộ 5 câu luyện dịch mới!', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  }

  async function aiGradeSentence(idx, btnEl) {
    const g = appData.grammar.find((x) => x.id === selectedReviewGrammarId);
    if (!g) return;
    const s = g.sentences?.[idx];
    if (!s) return;

    const userAns = getUserTranslation(idx);
    if (!userAns) {
      toast('Hãy nhập hoặc ghép câu tiếng Đức trước khi bấm AI chấm!', 'warn');
      return;
    }

    const oldText = btnEl.textContent;
    btnEl.disabled = true;
    btnEl.textContent = '⏳ Đang chấm...';
    const fbEl = $(`transFeedback_${idx}`);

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
      const res = await callAI(prompt, true);
      fbEl.classList.remove('hidden');
      const errorsHtml = Array.isArray(res.errors) && res.errors.length
        ? `<ul>${res.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul>`
        : `<p style="color: var(--success); margin: 4px 0;">Không có lỗi ngữ pháp! Rất xuất sắc.</p>`;

      const correctedSentence = res.corrected || s.de;
      fbEl.innerHTML = `
        <h4>${res.isCorrect ? '✅' : '📝'} Điểm AI: ${escapeHtml(res.score)}/10</h4>
        ${errorsHtml}
        <p style="margin: 6px 0 4px;"><strong>Câu sửa chuẩn:</strong> <span style="color: var(--success); font-weight: 700;">${escapeHtml(correctedSentence)}</span><button type="button" class="btn-speak-inline" data-saction="speak-ai-corrected" data-sidx="${idx}" data-speak-text="${escapeHtml(correctedSentence)}" title="Nghe phát âm tiếng Đức">🔊</button></p>
        ${res.tip ? `<p class="muted small">💡 ${escapeHtml(res.tip)}</p>` : ''}
      `;
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = oldText;
    }
  }

  // ==================== NAVIGATION & MASTER RENDER ====================
  function switchTab(tabName, skipRender = false) {
    activeTab = tabName;
    stopSpeedTimer();
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });

    if (skipRender) return;
    if (tabName === 'vocab') renderVocabTab();
    else if (tabName === 'review-vocab') initActiveReviewMode();
    else if (tabName === 'tables') renderTableExercise();
    else if (tabName === 'grammar') renderGrammarTab();
    else if (tabName === 'review-grammar') renderGrammarReviewTab();
  }

  function renderAll() {
    updateBadges();
    renderVocabTab();
    renderReviewVocabStats();
    populateVerbSetSelect();
    renderGrammarTab();
    if (activeTab === 'tables') renderTableExercise();
    if (activeTab === 'review-grammar') renderGrammarReviewTab();
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Nav tabs
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Theme toggle
    $('btnThemeToggle').addEventListener('click', () => {
      settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      saveSettings();
    });

    // Data dropdown
    $('btnDataMenu').addEventListener('click', (e) => {
      e.stopPropagation();
      $('dataDropdown').classList.toggle('open');
    });
    document.addEventListener('click', () => $('dataDropdown').classList.remove('open'));
    $('btnExportJson').addEventListener('click', exportJson);
    $('btnExportTxt').addEventListener('click', exportTxt);
    $('btnImportJsonTrigger').addEventListener('click', () => $('inputImportJson').click());
    $('inputImportJson').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          applyImportedData(parsed);
          toast('Khôi phục dữ liệu JSON thành công!', 'success');
        } catch (err) {
          toast(`Lỗi đọc file JSON: ${err.message}`, 'error');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Modal close buttons & backdrop click
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.add('hidden');
      });
    });

    // API Key Modal (OpenRouter)
    $('btnOpenApiModal').addEventListener('click', () => {
      $('inputOpenRouterKey').value = settings.openrouterApiKey;
      $('apiTestStatus').classList.add('hidden');
      openModal('modalApi');
    });
    $('btnSaveApiKey').addEventListener('click', () => {
      settings.openrouterApiKey = $('inputOpenRouterKey').value.trim();
      saveSettings();
      toast('Đã lưu OpenRouter API Key.', 'success');
      closeModal('modalApi');
    });
    $('btnClearApiKey').addEventListener('click', () => {
      settings.openrouterApiKey = '';
      $('inputOpenRouterKey').value = '';
      saveSettings();
      toast('Đã xóa OpenRouter API Key.', 'info');
    });
    $('btnTestApiKey').addEventListener('click', async () => {
      settings.openrouterApiKey = $('inputOpenRouterKey').value.trim();
      saveSettings();
      showStatusMsg('apiTestStatus', 'Đang kiểm tra kết nối tới OpenRouter...', 'info');
      try {
        const reply = await callAI('Trả lời đúng 2 từ: Hallo Deutsch!');
        showStatusMsg('apiTestStatus', `Kết nối OpenRouter thành công! Phản hồi: "${reply}"`, 'ok');
      } catch (err) {
        showStatusMsg('apiTestStatus', err.message, 'err');
      }
    });

    // GitHub Gist Sync Modal
    $('btnOpenSyncModal').addEventListener('click', () => {
      $('inputGithubToken').value = settings.githubToken;
      $('inputGistId').value = settings.gistId;
      $('toggleAutoSync').checked = Boolean(settings.autoSync);
      $('syncStatusMsg').classList.add('hidden');
      $('lastSyncInfo').textContent = settings.lastSyncAt
        ? `Đồng bộ lần cuối: ${settings.lastSyncAt}`
        : 'Chưa đồng bộ lần nào.';
      openModal('modalSync');
    });
    $('btnSaveSyncConfig').addEventListener('click', () => {
      settings.githubToken = $('inputGithubToken').value.trim();
      settings.gistId = $('inputGistId').value.trim();
      settings.autoSync = $('toggleAutoSync').checked;
      saveSettings();
      toast('Đã lưu cấu hình đồng bộ GitHub Gist.', 'success');
      closeModal('modalSync');
    });
    $('btnCreateGist').addEventListener('click', createNewGist);
    $('btnPushGist').addEventListener('click', () => pushToGist(false));
    $('btnPullGist').addEventListener('click', pullFromGist);

    // Quick Umlaut hint buttons in Vocab Form
    document.querySelectorAll('.umlaut-hint-row button, .umlaut-mini button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.parentElement.dataset.target;
        insertCharAtCursor($(targetId), btn.dataset.char);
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

    // Tab 1: Vocab Form & Actions
    $('vocabForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const editId = $('vocabEditId').value;
      const typedTopic = $('vocabTopic').value.trim() || appData.topics[0] || 'Essen & Trinken';
      const payload = {
        article: $('vocabArticle').value,
        word: $('vocabWord').value.trim(),
        plural: $('vocabPlural').value.trim() || '-',
        meaning: $('vocabMeaning').value.trim(),
        type: $('vocabType').value,
        topic: typedTopic,
        einheit: $('vocabEinheit').value,
        note: $('vocabNote').value.trim()
      };
      if (!payload.word || !payload.meaning) return;

      // Warn on duplicate German word (case-insensitive)
      const duplicate = appData.vocab.find(
        (v) => v.id !== editId && v.word.trim().toLowerCase() === payload.word.toLowerCase()
      );
      if (duplicate) {
        const proceed = confirm(`Từ "${payload.word}" đã tồn tại trong kho từ vựng (${duplicate.meaning}). Bạn vẫn muốn lưu thêm không?`);
        if (!proceed) return;
      }

      if (typedTopic && !appData.topics.includes(typedTopic)) {
        appData.topics.push(typedTopic);
      }

      if (editId) {
        const idx = appData.vocab.findIndex((v) => v.id === editId);
        if (idx >= 0) {
          appData.vocab[idx] = { ...appData.vocab[idx], ...payload };
          toast(`Đã cập nhật từ "${payload.word}".`, 'success');
        }
      } else {
        appData.vocab.unshift(createVocabEntry(payload));
        toast(`Đã thêm từ "${payload.word}" vào kho!`, 'success');
      }
      resetVocabForm();
      saveData();
      renderVocabTab();
      renderReviewVocabStats();
    });

    $('btnCancelEditVocab').addEventListener('click', resetVocabForm);
    $('btnAiQuickFillVocab').addEventListener('click', aiQuickFillVocab);
    $('btnLoadSampleVocab').addEventListener('click', loadSampleVocab);

    // Vocab Filters
    $('vocabSearch').addEventListener('input', renderVocabTab);
    ['filterVocabType', 'filterVocabTopic', 'filterVocabEinheit', 'filterVocabStatus'].forEach((id) => {
      $(id).addEventListener('change', renderVocabTab);
    });

    // Vocab List Delegation
    $('vocabList').addEventListener('click', (e) => {
      const speakBtn = e.target.closest('[data-speak]');
      if (speakBtn) {
        speakGerman(speakBtn.dataset.speak);
        return;
      }
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const id = actionBtn.dataset.id;
      const action = actionBtn.dataset.action;
      const item = appData.vocab.find((v) => v.id === id);
      if (!item) return;

      if (action === 'toggle-master') {
        item.status = item.status === 'mastered' ? 'new' : 'mastered';
        saveData();
        renderVocabTab();
        renderReviewVocabStats();
      } else if (action === 'toggle-hard') {
        item.hard = !item.hard;
        saveData();
        renderVocabTab();
      } else if (action === 'edit-vocab') {
        startEditVocab(id);
      } else if (action === 'delete-vocab') {
        if (confirm(`Xóa từ "${item.word}" khỏi kho từ vựng?`)) {
          appData.vocab = appData.vocab.filter((v) => v.id !== id);
          saveData();
          renderVocabTab();
          renderReviewVocabStats();
          toast('Đã xóa từ vựng.', 'info');
        }
      }
    });

    // Bulk Import Modal (Pipe Format + Preview + AI Fill Missing)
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
      const validEinheits = Array.from({ length: 12 }, (_, i) => `Einheit ${i + 1}`);

      return lines.map((line) => {
        const parts = line.split('|').map((p) => p.trim());
        let article = '', word = '', plural = '', meaning = '', type = '', topic = '', einheit = '';

        // Quick 2-column shorthand: "Apfel | quả táo"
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
          } else if (/^\d{1,2}$/.test(rawEinheit) && Number(rawEinheit) >= 1 && Number(rawEinheit) <= 12) {
            einheit = `Einheit ${rawEinheit}`;
          }
        }

        const valid = Boolean(word && meaning);
        return { article, word, plural, meaning, type, topic, einheit, valid };
      });
    }

    function renderBulkPreviewTable() {
      const section = $('bulkPreviewSection');
      const area = $('bulkPreviewArea');
      if (!bulkParsedItems.length) {
        section.classList.add('hidden');
        return;
      }

      const existingWords = new Set(appData.vocab.map((v) => v.word.trim().toLowerCase()));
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
            </tr>
          </thead>
          <tbody>
            ${bulkParsedItems.map((it, i) => `
              <tr class="${!it.valid ? 'row-invalid' : it.isDuplicate ? 'row-duplicate' : ''}">
                <td><input type="checkbox" ${it.valid && !it.isDuplicate ? 'checked' : ''} ${it.valid ? '' : 'disabled'} data-bulk-idx="${i}" /></td>
                <td>${it.article ? `<span class="art-pill art-${articleClass(it.article)}">${escapeHtml(it.article)}</span>` : '<span class="muted">-</span>'}</td>
                <td><strong>${escapeHtml(it.word || '(Thiếu)')}</strong>${it.isDuplicate ? '<span class="dup-badge">Đã có</span>' : ''}</td>
                <td>${escapeHtml(it.plural || '-')}</td>
                <td>${escapeHtml(it.meaning || '(Thiếu)')}</td>
                <td>${escapeHtml(it.type || '-')}</td>
                <td>${escapeHtml(it.topic || '-')}</td>
                <td>${escapeHtml(it.einheit || '-')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
      section.classList.remove('hidden');
    }

    $('btnOpenBulkModal').addEventListener('click', () => {
      bulkParsedItems = [];
      bulkLastParsedRaw = '';
      $('bulkPreviewSection').classList.add('hidden');
      openModal('modalBulkVocab');
    });

    $('btnPreviewBulk').addEventListener('click', () => {
      const raw = $('bulkRawInput').value.trim();
      if (!raw) {
        toast('Hãy nhập ít nhất 1 dòng từ vựng trước khi xem trước.', 'warn');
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
        .filter(({ item }) => item.valid && (!item.article || !item.plural || !item.type || !item.topic || !item.einheit));

      if (!targets.length) {
        toast('Tất cả các dòng hợp lệ đã đầy đủ thông tin!', 'info');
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
          einheit: item.einheit
        }));
        const prompt = `Bạn là giáo viên tiếng Đức theo giáo trình Das Leben A1 (Cornelsen).
Cho danh sách từ vựng sau (một số trường đang bị trống ""), hãy CHỈ điền bổ sung các trường còn trống cho chính xác (giữ nguyên các trường đã có sẵn):
Danh sách chủ đề gợi ý: ${JSON.stringify(appData.topics)}
Dữ liệu:
${JSON.stringify(payloadList)}

Trả về mảng JSON với cùng các phần tử và khóa:
[{"idx": 0, "article": "der"|"die"|"das"|"Plural"|"", "word": "Từ chuẩn", "plural": "die ... hoặc '-'", "meaning": "nghĩa tiếng Việt", "type": "Danh từ"|"Động từ"|"Tính từ"|"Trạng từ"|"Cụm từ", "topic": "Chủ đề phù hợp", "einheit": "Einheit 1..12"}]`;

        const filled = await callAI(prompt, true);
        if (!Array.isArray(filled)) throw new Error('AI không trả về mảng hợp lệ.');

        filled.forEach((f) => {
          const item = bulkParsedItems[Number(f.idx)];
          if (!item) return;
          if (!item.article && ['der', 'die', 'das', 'Plural', ''].includes(f.article)) item.article = f.article;
          if (!item.plural && f.plural) item.plural = f.plural === '-' ? '' : f.plural;
          if (!item.type && ['Danh từ', 'Động từ', 'Tính từ', 'Trạng từ', 'Cụm từ'].includes(f.type)) item.type = f.type;
          if (!item.topic && f.topic) item.topic = f.topic;
          if (!item.einheit && f.einheit) item.einheit = f.einheit;
        });

        // Sync completed pipe format back into textarea for transparency
        const syncedRaw = bulkParsedItems.map((it) =>
          `${it.article || '-'} | ${it.word} | ${it.plural || '-'} | ${it.meaning} | ${it.type || '-'} | ${it.topic || '-'} | ${it.einheit || '-'}`
        ).join('\n');
        $('bulkRawInput').value = syncedRaw;
        bulkLastParsedRaw = syncedRaw.trim();

        renderBulkPreviewTable();
        toast('AI đã tự điền xong các cột còn trống!', 'success');
      } catch (err) {
        toast(err.message, 'error');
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
        toast('Chưa có dữ liệu từ vựng để lưu.', 'warn');
        return;
      }

      const isPreviewVisible = !rawChanged && !$('bulkPreviewSection').classList.contains('hidden');
      let indicesToAdd = [];
      if (isPreviewVisible) {
        const checkedBoxes = $('bulkPreviewArea').querySelectorAll('input[type="checkbox"]:checked');
        indicesToAdd = Array.from(checkedBoxes).map((cb) => Number(cb.dataset.bulkIdx));
      } else {
        const existingWords = new Set(appData.vocab.map((v) => v.word.trim().toLowerCase()));
        indicesToAdd = bulkParsedItems
          .map((it, idx) => (it.valid && !existingWords.has(it.word.trim().toLowerCase()) ? idx : -1))
          .filter((i) => i >= 0);
      }

      let count = 0;
      indicesToAdd.forEach((idx) => {
        const it = bulkParsedItems[idx];
        if (!it || !it.valid) return;
        const topic = it.topic || appData.topics[0] || 'Essen & Trinken';
        if (topic && !appData.topics.includes(topic)) {
          appData.topics.push(topic);
        }
        appData.vocab.unshift(createVocabEntry({
          article: it.article || '',
          word: it.word,
          plural: it.plural || '-',
          meaning: it.meaning,
          type: it.type || 'Danh từ',
          topic,
          einheit: it.einheit || 'Einheit 4'
        }));
        count++;
      });

      if (count) {
        saveData();
        renderVocabTab();
        renderReviewVocabStats();
        $('bulkRawInput').value = '';
        bulkParsedItems = [];
        $('bulkPreviewSection').classList.add('hidden');
        toast(`Đã lưu ${count} từ vựng mới vào kho!`, 'success');
        closeModal('modalBulkVocab');
      } else {
        toast('Không có dòng hợp lệ nào (cần ít nhất Từ tiếng Đức và Nghĩa tiếng Việt).', 'warn');
      }
    });

    // Passage Extraction Modal
    $('btnOpenPassageModal').addEventListener('click', () => {
      passageParsedItems = [];
      $('passagePreviewArea').classList.add('hidden');
      $('btnConfirmPassageAdd').classList.add('hidden');
      openModal('modalPassageVocab');
    });

    $('btnAiExtractPassage').addEventListener('click', async () => {
      const text = $('passageInput').value.trim();
      if (!text) {
        toast('Hãy dán đoạn hội thoại hoặc bài đọc tiếng Đức trước.', 'warn');
        return;
      }
      const btn = $('btnAiExtractPassage');
      btn.disabled = true;
      btn.textContent = '⏳ AI đang trích xuất...';
      try {
        const prompt = `Bạn là giáo viên tiếng Đức Das Leben A1.
Từ đoạn văn tiếng Đức sau, hãy trích xuất 6 đến 15 từ vựng quan trọng trình độ A1 (đưa động từ về nguyên mẫu, danh từ kèm mạo từ):
"""${text}"""
Trả về mảng JSON:
[{"article": "der"|"die"|"das"|"Plural"|"", "word": "Từ chuẩn", "plural": "die ... hoặc '-'", "meaning": "nghĩa tiếng Việt", "type": "Danh từ"|"Động từ"|"Tính từ"|"Trạng từ"|"Cụm từ", "note": "mẹo nhớ ngắn"}]`;
        const items = await callAI(prompt, true);
        if (!Array.isArray(items) || !items.length) throw new Error('Không tìm thấy từ vựng phù hợp.');
        passageParsedItems = items;
        const preview = $('passagePreviewArea');
        preview.classList.remove('hidden');
        preview.innerHTML = items.map((it, i) => `
          <label class="preview-row">
            <input type="checkbox" checked data-pass-idx="${i}" />
            <span class="art-pill art-${articleClass(it.article)}">${escapeHtml(it.article || '-')}</span>
            <strong>${escapeHtml(it.word)}</strong>
            <span>— ${escapeHtml(it.meaning)}</span>
          </label>
        `).join('');
        $('btnConfirmPassageAdd').classList.remove('hidden');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ Trích xuất từ vựng';
      }
    });

    $('btnConfirmPassageAdd').addEventListener('click', () => {
      const topic = $('passageTopic').value;
      const einheit = $('passageEinheit').value;
      let count = 0;
      $('passagePreviewArea').querySelectorAll('input[type="checkbox"]:checked').forEach((cb) => {
        const it = passageParsedItems[Number(cb.dataset.passIdx)];
        if (it && it.word) {
          appData.vocab.unshift(createVocabEntry({ ...it, topic, einheit }));
          count++;
        }
      });
      if (count) {
        saveData();
        renderVocabTab();
        toast(`Đã thêm ${count} từ trích xuất từ đoạn văn!`, 'success');
      }
      closeModal('modalPassageVocab');
    });

    // Manage Topics Modal
    $('btnOpenTopicsModal').addEventListener('click', () => {
      renderTopicsModal();
      openModal('modalTopics');
    });
    $('btnAddTopic').addEventListener('click', () => {
      const name = $('inputNewTopic').value.trim();
      if (!name) return;
      if (appData.topics.includes(name)) {
        toast('Chủ đề này đã tồn tại.', 'warn');
        return;
      }
      appData.topics.push(name);
      $('inputNewTopic').value = '';
      saveData();
      populateTopicSelects();
      renderTopicsModal();
      toast(`Đã thêm chủ đề "${name}".`, 'success');
    });
    $('topicsList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-del-topic]');
      if (!btn) return;
      if (appData.topics.length <= 1) {
        toast('Cần giữ lại ít nhất 1 chủ đề.', 'warn');
        return;
      }
      appData.topics.splice(Number(btn.dataset.delTopic), 1);
      saveData();
      populateTopicSelects();
      renderTopicsModal();
    });

    // Tab 2: Review Mode Tabs & Filters
    $('reviewModeTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      activeReviewMode = btn.dataset.mode;
      $('reviewModeTabs').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      ['flashcard', 'quiz', 'speed'].forEach((m) => {
        $(`review-mode-${m}`).classList.toggle('hidden', m !== activeReviewMode);
      });
      initActiveReviewMode();
    });

    $('reviewScopeFilter').addEventListener('change', initActiveReviewMode);
    $('reviewEinheitFilter').addEventListener('change', initActiveReviewMode);

    $('quizDirectionToggle').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      quizDirection = btn.dataset.dir;
      $('quizDirectionToggle').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      initQuizMode();
    });

    // Keyboard shortcuts for Flashcard, Quiz & Speed Test
    document.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (document.querySelector('.modal-backdrop:not(.hidden)')) return;
      if (activeTab !== 'review-vocab') return;

      if (activeReviewMode === 'speed' && speedState.running) {
        if (e.key === '1') handleSpeedAnswer('der');
        else if (e.key === '2') handleSpeedAnswer('die');
        else if (e.key === '3') handleSpeedAnswer('das');
      } else if (activeReviewMode === 'flashcard' && flashcardQueue[flashcardIndex]) {
        if (e.code === 'Space') {
          e.preventDefault();
          $('fcScene')?.classList.toggle('flipped');
        } else if (e.key === '1') rateFlashcard(flashcardQueue[flashcardIndex].id, 'again');
        else if (e.key === '2') rateFlashcard(flashcardQueue[flashcardIndex].id, 'hard');
        else if (e.key === '3') rateFlashcard(flashcardQueue[flashcardIndex].id, 'good');
        else if (e.key === '4') rateFlashcard(flashcardQueue[flashcardIndex].id, 'master');
      } else if (activeReviewMode === 'quiz') {
        if (['1', '2', '3', '4'].includes(e.key)) {
          const optIdx = Number(e.key) - 1;
          const optBtn = $('quizContainer')?.querySelector(`.quiz-opt[data-opt-idx="${optIdx}"]`);
          if (optBtn && !optBtn.disabled) {
            e.preventDefault();
            optBtn.click();
          }
        } else if (e.key === 'Enter' || e.code === 'Space') {
          const nextArea = $('quizNextArea');
          const nextBtn = $('btnQuizNext');
          if (nextArea && !nextArea.classList.contains('hidden') && nextBtn) {
            e.preventDefault();
            nextBtn.click();
          }
        }
      }
    });

    // Tab 3: Table Drills Controls
    $('tableCategorySwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      tableState.category = btn.dataset.cat;
      $('tableCategorySwitch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $('deklinationControls').classList.toggle('hidden', tableState.category !== 'deklination');
      $('konjugationControls').classList.toggle('hidden', tableState.category !== 'konjugation');
      renderTableExercise();
    });

    $('deklinationCaseBtns').addEventListener('click', (e) => {
      const btn = e.target.closest('.pill-btn');
      if (!btn) return;
      tableState.deklinationCase = btn.dataset.case;
      $('deklinationCaseBtns').querySelectorAll('.pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderTableExercise();
    });

    $('verbSetSelect').addEventListener('change', (e) => {
      tableState.verbSetId = e.target.value;
      renderTableExercise();
    });

    $('btnDeleteVerbSet').addEventListener('click', () => {
      const idx = appData.customVerbSets.findIndex((s) => s.id === tableState.verbSetId);
      if (idx < 0) return;
      if (confirm('Xóa bộ động từ tùy chỉnh này?')) {
        appData.customVerbSets.splice(idx, 1);
        tableState.verbSetId = 'set-1';
        saveData();
        renderTableExercise();
        toast('Đã xóa bộ động từ.', 'info');
      }
    });

    $('tableBlankLevel').addEventListener('change', renderTableExercise);
    $('btnRegenerateBlanks').addEventListener('click', renderTableExercise);
    $('btnCheckTable').addEventListener('click', checkTableAnswers);
    $('btnRetryWrongCells').addEventListener('click', retryWrongTableCells);
    $('btnRevealTable').addEventListener('click', revealTableAnswers);

    $('tableUmlautBar').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-char]');
      if (!btn) return;
      insertCharAtCursor(tableState.lastFocusedInput, btn.dataset.char);
    });

    // New Custom Verb Set Modal
    $('btnOpenNewVerbSetModal').addEventListener('click', () => {
      $('inputVerbSetName').value = '';
      $('inputVerbSetList').value = '';
      $('newVerbTableEditor').innerHTML = `<p class="muted small">Nhập danh sách động từ rồi bấm <strong>AI sinh bảng chuẩn</strong> hoặc bấm <strong>Tạo khung nhập tay</strong>.</p>`;
      openModal('modalNewVerbSet');
    });

    $('btnManualVerbGrid').addEventListener('click', () => {
      const verbs = $('inputVerbSetList').value.split(/[,;\n]+/).map((v) => v.trim()).filter(Boolean);
      buildNewVerbGrid(verbs);
    });

    $('btnAiGenVerbTable').addEventListener('click', async () => {
      const verbs = $('inputVerbSetList').value.split(/[,;\n]+/).map((v) => v.trim()).filter(Boolean);
      if (!verbs.length) {
        toast('Hãy nhập ít nhất 1 động từ nguyên mẫu.', 'warn');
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
        const rows = await callAI(prompt, true);
        buildNewVerbGrid(verbs, rows);
        toast('AI đã sinh bảng chia động từ chuẩn!', 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ AI sinh bảng chuẩn';
      }
    });

    $('btnSaveVerbSet').addEventListener('click', () => {
      const name = $('inputVerbSetName').value.trim();
      const tbl = $('newVerbTableEditor').querySelector('table');
      if (!name) {
        toast('Hãy đặt tên cho bộ động từ.', 'warn');
        return;
      }
      if (!tbl) {
        toast('Hãy bấm "AI sinh bảng chuẩn" hoặc "Tạo khung nhập tay" trước khi lưu.', 'warn');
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

      const newSet = { id: uid('vset'), name, isBuiltIn: false, verbs, rows };
      appData.customVerbSets.push(newSet);
      tableState.verbSetId = newSet.id;
      saveData();
      closeModal('modalNewVerbSet');
      renderTableExercise();
      toast(`Đã lưu bộ động từ "${name}"!`, 'success');
    });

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
        const idx = appData.grammar.findIndex((g) => g.id === editId);
        if (idx >= 0) {
          appData.grammar[idx] = { ...appData.grammar[idx], ...payload };
          toast('Đã cập nhật cấu trúc ngữ pháp.', 'success');
        }
      } else {
        appData.grammar.unshift({
          id: uid('gram'),
          ...payload,
          mastered: false,
          sentences: aiSentences
        });
        toast('Đã thêm cấu trúc ngữ pháp mới!', 'success');
      }
      delete $('grammarForm').dataset.aiSentences;
      resetGrammarForm();
      saveData();
      renderGrammarTab();
    });

    $('btnCancelEditGrammar').addEventListener('click', resetGrammarForm);
    $('btnAiQuickFillGrammar').addEventListener('click', aiQuickFillGrammar);

    $('btnLoadSampleGrammar').addEventListener('click', () => {
      const existingTitles = new Set(appData.grammar.map((g) => g.title.toLowerCase()));
      let added = 0;
      window.DEUTSCH_DATA.SAMPLE_GRAMMAR.forEach((sg) => {
        if (!existingTitles.has(sg.title.toLowerCase())) {
          appData.grammar.push(JSON.parse(JSON.stringify(sg)));
          added++;
        }
      });
      if (added) {
        saveData();
        renderGrammarTab();
        toast(`Đã nạp thêm ${added} cấu trúc mẫu Das Leben A1!`, 'success');
      } else {
        toast('Các cấu trúc ngữ pháp mẫu đã có sẵn.', 'info');
      }
    });

    $('btnToggleAllFormulas').addEventListener('click', () => {
      hideAllFormulas = !hideAllFormulas;
      maskedGrammarIds.clear();
      $('btnToggleAllFormulas').textContent = hideAllFormulas ? '👁️ Hiện tất cả công thức' : '🙈 Ẩn tất cả công thức';
      renderGrammarTab();
    });

    $('grammarSearch').addEventListener('input', renderGrammarTab);
    ['filterGrammarEinheit', 'filterGrammarStatus'].forEach((id) => {
      $(id).addEventListener('change', renderGrammarTab);
    });

    $('grammarList').addEventListener('click', (e) => {
      const speakExBtn = e.target.closest('[data-speak-grammar]');
      if (speakExBtn) {
        speakGerman(speakExBtn.dataset.speakGrammar);
        return;
      }
      const el = e.target.closest('[data-gaction]');
      if (!el) return;
      const action = el.dataset.gaction;
      const id = el.dataset.id;
      const g = appData.grammar.find((x) => x.id === id);
      if (!g) return;

      if (action === 'toggle-mask') {
        if (hideAllFormulas) {
          hideAllFormulas = false;
          appData.grammar.forEach((item) => {
            if (item.id !== id) maskedGrammarIds.add(item.id);
          });
          $('btnToggleAllFormulas').textContent = '🙈 Ẩn tất cả công thức';
        } else if (maskedGrammarIds.has(id)) {
          maskedGrammarIds.delete(id);
        } else {
          maskedGrammarIds.add(id);
        }
        renderGrammarTab();
      } else if (action === 'toggle-master') {
        g.mastered = !g.mastered;
        saveData();
        renderGrammarTab();
      } else if (action === 'edit') {
        startEditGrammar(id);
      } else if (action === 'delete') {
        if (confirm(`Xóa cấu trúc "${g.title}"?`)) {
          appData.grammar = appData.grammar.filter((x) => x.id !== id);
          saveData();
          renderGrammarTab();
          toast('Đã xóa cấu trúc ngữ pháp.', 'info');
        }
      } else if (action === 'practice-5' || action === 'review-struct') {
        selectedReviewGrammarId = id;
        switchTab('review-grammar');
        if (action === 'practice-5') {
          $('translationSentencesList').scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } else if (action === 'practice-ai') {
        selectedReviewGrammarId = id;
        switchTab('review-grammar', true);
        renderGrammarReviewTab(true);
      }
    });

    // Tab 5: Grammar Review Events
    $('reviewGrammarSelect').addEventListener('change', (e) => {
      selectedReviewGrammarId = e.target.value;
      renderGrammarReviewTab();
    });

    $('btnCheckFormulaRecall').addEventListener('click', () => {
      const g = appData.grammar.find((x) => x.id === selectedReviewGrammarId);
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
        fb.innerHTML = `✅ Rất tốt (khớp ~${ratio}% từ khóa)!<br/><strong>Công thức chuẩn:</strong> <code>${escapeHtml(g.formula)}</code>`;
      } else {
        fb.classList.add('warn');
        fb.innerHTML = `⚠️ Gần đúng (khớp ~${ratio}% từ khóa). Hãy đối chiếu lại:<br/><strong>Công thức chuẩn:</strong> <code>${escapeHtml(g.formula)}</code>`;
      }
    });

    $('btnHintFormulaRecall').addEventListener('click', () => {
      const g = appData.grammar.find((x) => x.id === selectedReviewGrammarId);
      if (!g) return;
      const fb = $('rgFormulaFeedback');
      fb.classList.remove('hidden', 'ok', 'warn');
      fb.innerHTML = `💡 <strong>Công thức gợi ý:</strong> <code>${escapeHtml(g.formula)}</code>`;
    });

    $('translationModeSwitch').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      translationMode = btn.dataset.mode;
      $('translationModeSwitch').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      const g = appData.grammar.find((x) => x.id === selectedReviewGrammarId);
      if (g) renderTranslationSentences(g);
    });

    $('transUmlautBar').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-char]');
      if (!btn) return;
      insertCharAtCursor(lastFocusedTransInput, btn.dataset.char);
    });

    $('btnAiNew5Sentences').addEventListener('click', aiGenerate5Sentences);

    $('translationSentencesList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-saction]');
      if (!btn) return;
      const action = btn.dataset.saction;
      const idx = Number(btn.dataset.sidx);
      const g = appData.grammar.find((x) => x.id === selectedReviewGrammarId);
      const s = g?.sentences?.[idx];
      if (!s) return;

      const fb = $(`transFeedback_${idx}`);

      if (action === 'check-local') {
        const userAns = getUserTranslation(idx);
        if (!userAns) {
          toast('Hãy nhập hoặc ghép câu trước.', 'warn');
          return;
        }
        const normUser = userAns.toLowerCase().replace(/[?.!,]/g, '').replace(/\s+/g, ' ').trim();
        const normRef = (s.de || '').toLowerCase().replace(/[?.!,]/g, '').replace(/\s+/g, ' ').trim();
        fb.classList.remove('hidden');
        if (normRef && normUser === normRef) {
          fb.innerHTML = `<span style="color: var(--success); font-weight: 700;">✅ Chính xác hoàn toàn!</span> <code>${escapeHtml(s.de)}</code>`;
          speakGerman(s.de);
        } else {
          fb.innerHTML = `<span style="color: var(--warn); font-weight: 700;">⚠️ Chưa khớp hoàn toàn với câu mẫu.</span><br/>Đáp án gợi ý: <strong>${escapeHtml(s.de)}</strong><br/><span class="muted small">Mẹo: Bấm "AI chấm & sửa lỗi" vì câu của bạn vẫn có thể đúng theo cách diễn đạt khác!</span>`;
        }
      } else if (action === 'show-ref') {
        fb.classList.remove('hidden');
        fb.innerHTML = `💡 <strong>Đáp án tham khảo:</strong> ${escapeHtml(s.de)} <button type="button" class="icon-btn" style="margin-left:6px;" data-saction="speak-ref" data-sidx="${idx}">🔊</button>`;
      } else if (action === 'speak-ref') {
        speakGerman(s.de);
      } else if (action === 'speak-ai-corrected') {
        speakGerman(btn.dataset.speakText || s.de);
      } else if (action === 'reset-chips') {
        if (s.de) {
          buildChipStateForSentence(idx, s.de);
          renderChipUi(idx);
        }
      } else if (action === 'ai-grade') {
        aiGradeSentence(idx, btn);
      }
    });
  }

  window._speakDe = speakGerman;

  // ==================== BOOTSTRAP ====================
  function init() {
    loadState();
    applyTheme();
    updateHeaderDots();
    bindEvents();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();

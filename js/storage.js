/**
 * Deutsch Studio - Das Leben A1
 * Module: storage.js
 * Quản lý namespace window.DeutschApp, state dùng chung, tiện ích lõi,
 * localStorage, sao lưu/khôi phục JSON, xuất TXT và đồng bộ GitHub Gist.
 */

(function () {
  'use strict';

  const App = (window.DeutschApp = window.DeutschApp || {});

  App.STORAGE_KEY = 'deutsch_studio_data_v1';
  App.SETTINGS_KEY = 'deutsch_studio_settings_v1';
  App.DAY_MS = 24 * 60 * 60 * 1000;
  App.SRS_INTERVALS_DAYS = [1, 3, 7, 14];
  App.GIST_FILENAME = 'deutsch-studio-a1-backup.json';

  App.getTodayKey = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  App.getYesterdayKey = () => {
    const d = new Date(Date.now() - App.DAY_MS);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  App.createDefaultStats = () => ({
    streak: 0,
    bestStreak: 0,
    lastStudyDate: '',
    dailyGoal: 20,
    todayDate: App.getTodayKey(),
    todayReviewed: 0
  });

  App.normalizeStats = (raw) => {
    const base = App.createDefaultStats();
    const s = raw && typeof raw === 'object' ? { ...base, ...raw } : base;
    const today = App.getTodayKey();
    const yesterday = App.getYesterdayKey();

    s.dailyGoal = Math.max(1, Math.min(500, Number(s.dailyGoal) || 20));
    s.streak = Math.max(0, Number(s.streak) || 0);
    s.bestStreak = Math.max(s.streak, Number(s.bestStreak) || 0);
    s.todayReviewed = Math.max(0, Number(s.todayReviewed) || 0);

    if (s.todayDate !== today) {
      s.todayDate = today;
      s.todayReviewed = 0;
    }
    if (s.lastStudyDate && s.lastStudyDate !== today && s.lastStudyDate !== yesterday) {
      s.streak = 0;
    }
    return s;
  };

  App.normalizeAiErrorLogs = (raw) => {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((it) => it && typeof it === 'object' && String(it.errorText || '').trim())
      .map((it) => ({
        id: it.id || App.uid('err'),
        errorText: String(it.errorText || '').trim(),
        count: Math.max(1, Number(it.count) || 1),
        wrongExample: String(it.wrongExample || '').trim(),
        correctExample: String(it.correctExample || '').trim(),
        source: String(it.source || 'Ôn Tập Ngữ Pháp').trim(),
        topic: String(it.topic || '').trim(),
        updatedAt: it.updatedAt || new Date().toISOString()
      }));
  };

  // ==================== SHARED STATE ====================
  App.appData = {
    version: 2,
    updatedAt: new Date().toISOString(),
    topics: [...window.DEUTSCH_DATA.DEFAULT_TOPICS],
    vocab: [],
    grammar: [],
    customVerbSets: [],
    tableScores: {},
    stats: App.createDefaultStats(),
    aiErrorLogs: []
  };

  App.settings = {
    theme: 'dark',
    aiProvider: 'gemini',
    geminiApiKey: '',
    openrouterApiKey: '',
    githubToken: '',
    gistId: '',
    autoSync: false,
    lastSyncAt: '',
    lastSyncedRemoteAt: ''
  };

  App.ui = {
    activeTab: 'vocab'
  };

  let autoSyncTimer = null;

  // ==================== CORE HELPERS ====================
  App.$ = (id) => document.getElementById(id);

  App.uid = (prefix = 'id') => {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  };

  App.escapeHtml = (str) => {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  App.speakGerman = (text, rate = 0.92) => {
    if (!text) return;
    if (!('speechSynthesis' in window)) {
      App.toast('Trình duyệt không hỗ trợ Web Speech API.', 'warn');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'de-DE';
    utter.rate = rate;
    const voices = window.speechSynthesis.getVoices();
    const deVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('de'));
    if (deVoice) utter.voice = deVoice;
    window.speechSynthesis.speak(utter);
  };
  window._speakDe = App.speakGerman;

  App.applyAutoUmlaut = (inputEl, enabled) => {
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
  };

  App.insertCharAtCursor = (inputEl, ch) => {
    if (!inputEl) return;
    const start = inputEl.selectionStart ?? inputEl.value.length;
    const end = inputEl.selectionEnd ?? inputEl.value.length;
    inputEl.value = inputEl.value.slice(0, start) + ch + inputEl.value.slice(end);
    inputEl.focus();
    const pos = start + ch.length;
    inputEl.setSelectionRange(pos, pos);
  };

  App.normalizeGermanAnswer = (str) => {
    return String(str || '')
      .trim()
      .toLowerCase()
      .replace(/\.{2,}/g, ' ')
      .replace(/\s+/g, ' ');
  };

  App.articleClass = (article) => {
    if (article === 'der') return 'der';
    if (article === 'die') return 'die';
    if (article === 'das') return 'das';
    if (article === 'Plural') return 'plural';
    return 'none';
  };

  App.getWordTypeClass = (type) => {
    if (type === 'Danh từ') return 'tag-type-noun';
    if (type === 'Động từ') return 'tag-type-verb';
    if (type === 'Tính từ') return 'tag-type-adj';
    if (type === 'Trạng từ') return 'tag-type-adv';
    if (type === 'Cụm từ') return 'tag-type-phrase';
    return '';
  };

  App.getTopicColorClass = (topic) => {
    const str = String(topic || '');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    return `tag-topic-${hash % 6}`;
  };

  App.VALID_LEVELS = ['A1', 'A2', 'B1', 'B2'];

  App.normalizeLevel = (level, fallback = 'A1') => {
    const up = String(level || '').trim().toUpperCase();
    return App.VALID_LEVELS.includes(up) ? up : fallback;
  };

  App.getLevelColorClass = (level) => {
    const lvl = App.normalizeLevel(level);
    return `tag-level-${lvl.toLowerCase()}`;
  };

  App.createVocabEntry = (raw) => {
    const status = raw.status || 'new';
    let srsLevel = 0;
    if (raw.srsLevel !== undefined && raw.srsLevel !== null && !Number.isNaN(Number(raw.srsLevel))) {
      srsLevel = Math.max(0, Math.min(4, Math.floor(Number(raw.srsLevel))));
    } else if (status === 'mastered') {
      srsLevel = 4;
    } else if (status === 'scheduled') {
      srsLevel = 1;
    }
    return {
      id: raw.id || App.uid('v'),
      article: raw.article ?? '',
      word: (raw.word || '').trim(),
      plural: (raw.plural || '').trim(),
      meaning: (raw.meaning || '').trim(),
      type: raw.type || 'Danh từ',
      topic: raw.topic || App.appData.topics[0] || 'Essen & Trinken',
      einheit: raw.einheit || 'Einheit 4',
      level: App.normalizeLevel(raw.level, 'A1'),
      note: (raw.note || '').trim(),
      status,
      srsLevel,
      nextReview: Number(raw.nextReview || 0),
      wrongCount: Number(raw.wrongCount || 0),
      hard: Boolean(raw.hard),
      createdAt: raw.createdAt || new Date().toISOString()
    };
  };

  App.getSrsNextPreview = (item) => {
    const lvl = Math.max(0, Math.min(4, Number(item?.srsLevel || 0)));
    if (item?.status === 'mastered' || lvl >= 4) {
      return {
        currentLevel: lvl,
        nextLevel: 4,
        days: 0,
        isMastered: true,
        shortLabel: 'Đã thuộc',
        fullLabel: 'Lên Đã thuộc (Mastered)'
      };
    }
    const days = App.SRS_INTERVALS_DAYS[lvl];
    const nextLevel = lvl + 1;
    return {
      currentLevel: lvl,
      nextLevel,
      days,
      isMastered: false,
      shortLabel: `Ôn sau ${days} ngày`,
      fullLabel: `Ôn sau ${days} ngày (Chặng ${nextLevel}/4)`
    };
  };

  App.advanceVocabSrs = (item) => {
    if (!item) return null;
    if (item.status === 'mastered') {
      item.srsLevel = 4;
      item.nextReview = 0;
      item.hard = false;
      return { status: 'mastered', srsLevel: 4, days: 0, label: 'Đã thuộc' };
    }
    const lvl = Math.max(0, Math.min(4, Number(item.srsLevel || 0)));
    if (lvl < App.SRS_INTERVALS_DAYS.length) {
      const days = App.SRS_INTERVALS_DAYS[lvl];
      item.srsLevel = lvl + 1;
      item.status = 'scheduled';
      item.nextReview = Date.now() + days * App.DAY_MS;
      item.hard = false;
      return {
        status: 'scheduled',
        srsLevel: item.srsLevel,
        days,
        label: `Ôn sau ${days} ngày (Chặng ${item.srsLevel}/4)`
      };
    }
    item.srsLevel = 4;
    item.status = 'mastered';
    item.nextReview = 0;
    item.hard = false;
    return { status: 'mastered', srsLevel: 4, days: 0, label: 'Đã thuộc (Mastered)' };
  };

  App.resetVocabSrs = (item, markHard = false) => {
    if (!item) return;
    if (markHard) {
      item.srsLevel = Math.max(0, Number(item.srsLevel || 0) - 1);
      item.hard = true;
    } else {
      item.srsLevel = 0;
    }
    item.status = 'due';
    item.nextReview = Date.now();
  };

  App.recordStudyProgress = (count = 1) => {
    App.appData.stats = App.normalizeStats(App.appData.stats);
    const s = App.appData.stats;
    const today = App.getTodayKey();
    const yesterday = App.getYesterdayKey();

    s.todayDate = today;
    s.todayReviewed += Math.max(1, Number(count) || 1);

    if (s.lastStudyDate === today) {
      if (s.streak < 1) s.streak = 1;
    } else if (s.lastStudyDate === yesterday) {
      s.streak = (s.streak || 0) + 1;
    } else {
      s.streak = 1;
    }
    s.lastStudyDate = today;
    if (s.streak > s.bestStreak) s.bestStreak = s.streak;

    if (typeof App.renderDailyStatsUI === 'function') {
      App.renderDailyStatsUI();
    }
  };

  App.logAiErrors = (errors, meta = {}) => {
    if (!Array.isArray(errors) || !errors.length) return 0;
    if (!Array.isArray(App.appData.aiErrorLogs)) App.appData.aiErrorLogs = [];

    const wrongExample = String(meta.wrongExample || '').trim();
    const correctExample = String(meta.correctExample || '').trim();
    const source = String(meta.source || 'Ôn Tập Ngữ Pháp').trim();
    const topic = String(meta.topic || '').trim();
    const nowIso = new Date().toISOString();

    let logged = 0;
    errors.forEach((rawErr) => {
      const text = String(rawErr || '').trim();
      if (!text || text.length < 3) return;
      const key = text.toLowerCase().replace(/\s+/g, ' ');
      const existingIdx = App.appData.aiErrorLogs.findIndex(
        (e) => e.errorText.toLowerCase().replace(/\s+/g, ' ') === key
      );
      if (existingIdx >= 0) {
        const entry = App.appData.aiErrorLogs[existingIdx];
        entry.count = (entry.count || 1) + 1;
        if (wrongExample) entry.wrongExample = wrongExample;
        if (correctExample) entry.correctExample = correctExample;
        entry.source = source;
        if (topic) entry.topic = topic;
        entry.updatedAt = nowIso;
        App.appData.aiErrorLogs.splice(existingIdx, 1);
        App.appData.aiErrorLogs.unshift(entry);
      } else {
        App.appData.aiErrorLogs.unshift({
          id: App.uid('err'),
          errorText: text,
          count: 1,
          wrongExample,
          correctExample,
          source,
          topic,
          updatedAt: nowIso
        });
      }
      logged++;
    });

    if (logged > 0) {
      if (App.appData.aiErrorLogs.length > 100) {
        App.appData.aiErrorLogs = App.appData.aiErrorLogs.slice(0, 100);
      }
      App.saveData();
      if (typeof App.renderAiErrorNotebook === 'function') {
        App.renderAiErrorNotebook();
      }
    }
    return logged;
  };

  App.getVocabEffectiveStatus = (item) => {
    if (item.status === 'mastered') return 'mastered';
    if (item.status === 'new') return 'new';
    if (item.status === 'scheduled' && item.nextReview && Date.now() < item.nextReview) {
      return 'scheduled';
    }
    return 'due';
  };

  App.isVocabDue = (item) => {
    const st = App.getVocabEffectiveStatus(item);
    return st === 'new' || st === 'due';
  };

  // ==================== PERSISTENCE ====================
  App.loadState = () => {
    try {
      const savedSettings = localStorage.getItem(App.SETTINGS_KEY);
      if (savedSettings) {
        App.settings = { ...App.settings, ...JSON.parse(savedSettings) };
      }
    } catch (e) {
      console.warn('Could not load settings:', e);
    }

    try {
      const savedData = localStorage.getItem(App.STORAGE_KEY);
      if (savedData) {
        const parsed = JSON.parse(savedData);
        App.appData = {
          version: 2,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          topics: Array.isArray(parsed.topics) && parsed.topics.length ? parsed.topics : [...window.DEUTSCH_DATA.DEFAULT_TOPICS],
          vocab: Array.isArray(parsed.vocab) ? parsed.vocab.map(App.createVocabEntry) : [],
          grammar: Array.isArray(parsed.grammar) ? parsed.grammar : [],
          customVerbSets: Array.isArray(parsed.customVerbSets) ? parsed.customVerbSets : [],
          tableScores: parsed.tableScores && typeof parsed.tableScores === 'object' ? parsed.tableScores : {},
          stats: App.normalizeStats(parsed.stats),
          aiErrorLogs: App.normalizeAiErrorLogs(parsed.aiErrorLogs)
        };
      } else {
        App.appData.vocab = window.DEUTSCH_DATA.SAMPLE_VOCAB.map(App.createVocabEntry);
        App.appData.grammar = JSON.parse(JSON.stringify(window.DEUTSCH_DATA.SAMPLE_GRAMMAR));
        App.appData.stats = App.createDefaultStats();
        App.appData.aiErrorLogs = [];
        App.saveData(false);
      }
    } catch (e) {
      console.warn('Could not load appData:', e);
      App.appData.vocab = window.DEUTSCH_DATA.SAMPLE_VOCAB.map(App.createVocabEntry);
      App.appData.grammar = JSON.parse(JSON.stringify(window.DEUTSCH_DATA.SAMPLE_GRAMMAR));
    }
  };

  App.saveSettings = () => {
    localStorage.setItem(App.SETTINGS_KEY, JSON.stringify(App.settings));
    App.updateHeaderDots();
  };

  App.saveData = (triggerAutoSync = true) => {
    App.appData.updatedAt = new Date().toISOString();
    localStorage.setItem(App.STORAGE_KEY, JSON.stringify(App.appData));
    App.updateBadges();
    if (triggerAutoSync && App.settings.autoSync && App.settings.githubToken && App.settings.gistId) {
      clearTimeout(autoSyncTimer);
      autoSyncTimer = setTimeout(() => {
        App.pushToGist(true);
      }, 1500);
    }
  };

  App.applyTheme = () => {
    document.documentElement.setAttribute('data-theme', App.settings.theme);
    App.$('themeIcon').textContent = App.settings.theme === 'dark' ? '☀️' : '🌙';
  };

  App.updateHeaderDots = () => {
    App.$('apiStatusDot').classList.toggle(
      'connected',
      Boolean(App.settings.geminiApiKey || App.settings.openrouterApiKey)
    );
    App.$('syncStatusDot').classList.toggle('connected', Boolean(App.settings.githubToken && App.settings.gistId));
  };

  App.updateBadges = () => {
    App.$('badgeVocabCount').textContent = App.appData.vocab.length;
    const dueCount = App.appData.vocab.filter(App.isVocabDue).length;
    App.$('badgeDueCount').textContent = dueCount;
    App.$('badgeGrammarCount').textContent = App.appData.grammar.length;
  };

  // ==================== GITHUB GIST SYNC ====================
  App.createNewGist = async () => {
    const $ = App.$;
    const token = $('inputGithubToken').value.trim();
    if (!token) {
      App.showStatusMsg('syncStatusMsg', 'Vui lòng nhập GitHub Personal Access Token trước.', 'err');
      return;
    }
    App.showStatusMsg('syncStatusMsg', 'Đang tạo Gist mới...', 'info');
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
            [App.GIST_FILENAME]: {
              content: JSON.stringify(App.appData, null, 2)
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
      App.settings.githubToken = token;
      App.settings.gistId = data.id;
      App.settings.lastSyncAt = new Date().toLocaleString('vi-VN');
      App.settings.lastSyncedRemoteAt = App.appData.updatedAt;
      App.saveSettings();
      $('lastSyncInfo').textContent = `Đồng bộ lần cuối: ${App.settings.lastSyncAt}`;
      App.showStatusMsg('syncStatusMsg', `Đã tạo Gist thành công! ID: ${data.id}`, 'ok');
      App.toast('Đã tạo GitHub Gist mới và đẩy dữ liệu lên!', 'success');
    } catch (err) {
      App.showStatusMsg('syncStatusMsg', `Lỗi tạo Gist: ${err.message}`, 'err');
    }
  };

  App.pushToGist = async (silent = false) => {
    const $ = App.$;
    const token = silent ? App.settings.githubToken : $('inputGithubToken').value.trim();
    const gistId = silent ? App.settings.gistId : $('inputGistId').value.trim();
    if (!token || !gistId) {
      if (!silent) App.showStatusMsg('syncStatusMsg', 'Cần nhập đủ GitHub Token và Gist ID.', 'err');
      return;
    }
    if (!silent) App.showStatusMsg('syncStatusMsg', 'Đang kiểm tra phiên bản trên Gist...', 'info');
    try {
      const checkRes = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json'
        }
      });
      if (checkRes.ok) {
        const remoteGist = await checkRes.json();
        const remoteFile = remoteGist.files?.[App.GIST_FILENAME] || Object.values(remoteGist.files || {})[0];
        if (remoteFile?.content) {
          try {
            const remoteData = JSON.parse(remoteFile.content);
            const remoteTime = Date.parse(remoteData?.updatedAt || '');
            const baseSyncTime = Date.parse(App.settings.lastSyncedRemoteAt || '');
            const localTime = Date.parse(App.appData?.updatedAt || '');
            const isRemoteNewer = !Number.isNaN(remoteTime) && (
              !Number.isNaN(baseSyncTime)
                ? remoteTime > baseSyncTime
                : (!Number.isNaN(localTime) && remoteTime > localTime)
            );
            if (isRemoteNewer) {
              const ok = confirm('Dữ liệu trên GitHub Gist mới hơn trên máy này. Bạn có chắc muốn ghi đè không?');
              if (!ok) {
                if (!silent) App.showStatusMsg('syncStatusMsg', 'Đã hủy Push để tránh ghi đè dữ liệu mới hơn trên Gist.', 'info');
                else App.toast('Đã hủy tự động đồng bộ vì Gist có dữ liệu mới hơn.', 'warn');
                return;
              }
            }
          } catch (_) {
            // Ignore malformed remote JSON
          }
        }
      }

      if (!silent) App.showStatusMsg('syncStatusMsg', 'Đang đẩy dữ liệu lên Gist...', 'info');
      const res = await fetch(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `token ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          files: {
            [App.GIST_FILENAME]: {
              content: JSON.stringify(App.appData, null, 2)
            }
          }
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `HTTP ${res.status}`);
      }
      App.settings.githubToken = token;
      App.settings.gistId = gistId;
      App.settings.lastSyncAt = new Date().toLocaleString('vi-VN');
      App.settings.lastSyncedRemoteAt = App.appData.updatedAt;
      App.saveSettings();
      $('lastSyncInfo').textContent = `Đồng bộ lần cuối: ${App.settings.lastSyncAt}`;
      if (!silent) {
        App.showStatusMsg('syncStatusMsg', 'Đẩy dữ liệu (Push) lên Gist thành công!', 'ok');
        App.toast('Đã đẩy dữ liệu lên GitHub Gist.', 'success');
      }
    } catch (err) {
      if (!silent) {
        App.showStatusMsg('syncStatusMsg', `Lỗi Push: ${err.message}`, 'err');
      } else {
        App.toast(`Tự động đồng bộ thất bại: ${err.message}`, 'error');
      }
    }
  };

  App.pullFromGist = async () => {
    const $ = App.$;
    const token = $('inputGithubToken').value.trim();
    const gistId = $('inputGistId').value.trim();
    if (!token || !gistId) {
      App.showStatusMsg('syncStatusMsg', 'Cần nhập đủ GitHub Token và Gist ID.', 'err');
      return;
    }
    App.showStatusMsg('syncStatusMsg', 'Đang kéo dữ liệu từ Gist về...', 'info');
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
      const file = data.files?.[App.GIST_FILENAME] || Object.values(data.files || {})[0];
      if (!file || !file.content) {
        throw new Error('Không tìm thấy file dữ liệu trong Gist.');
      }
      const imported = JSON.parse(file.content);
      App.applyImportedData(imported);
      App.settings.githubToken = token;
      App.settings.gistId = gistId;
      App.settings.lastSyncAt = new Date().toLocaleString('vi-VN');
      App.settings.lastSyncedRemoteAt = App.appData.updatedAt;
      App.saveSettings();
      $('lastSyncInfo').textContent = `Đồng bộ lần cuối: ${App.settings.lastSyncAt}`;
      App.showStatusMsg('syncStatusMsg', 'Kéo dữ liệu (Pull) từ Gist thành công!', 'ok');
      App.toast('Đã cập nhật dữ liệu từ GitHub Gist!', 'success');
    } catch (err) {
      App.showStatusMsg('syncStatusMsg', `Lỗi Pull: ${err.message}`, 'err');
    }
  };

  // ==================== EXPORT / IMPORT DATA ====================
  App.downloadFile = (filename, content, mime) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  App.exportJson = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    App.downloadFile(`deutsch-studio-a1-${stamp}.json`, JSON.stringify(App.appData, null, 2), 'application/json');
    App.toast('Đã tải file sao lưu JSON.', 'success');
  };

  App.exportTxt = () => {
    const lines = [
      '========================================',
      'DEUTSCH STUDIO - DAS LEBEN A1',
      `Xuất ngày: ${new Date().toLocaleString('vi-VN')}`,
      '========================================',
      '',
      `1. KHO TỪ VỰNG (${App.appData.vocab.length} từ)`,
      '----------------------------------------'
    ];
    App.appData.vocab.forEach((v, i) => {
      const art = v.article && v.article !== 'Plural' ? `${v.article} ` : '';
      const pl = v.plural && v.plural !== '-' ? ` (${v.plural})` : '';
      const lvl = App.normalizeLevel(v.level, 'A1');
      lines.push(`${i + 1}. ${art}${v.word}${pl} — ${v.meaning} [${v.type} | ${v.topic} | ${v.einheit} | ${lvl}]${v.note ? ' | Mẹo: ' + v.note : ''}`);
    });
    lines.push('', `2. KHO NGỮ PHÁP (${App.appData.grammar.length} cấu trúc)`, '----------------------------------------');
    App.appData.grammar.forEach((g, i) => {
      lines.push(`${i + 1}. ${g.title} (${g.einheit})`);
      lines.push(`   Công thức: ${g.formula}`);
      if (g.explanation) lines.push(`   Giải thích: ${g.explanation}`);
      if (g.examples?.length) {
        g.examples.forEach((ex) => lines.push(`   • ${ex}`));
      }
      lines.push('');
    });
    if (App.appData.aiErrorLogs?.length) {
      lines.push('', `3. SỔ TAY LỖI HAY GẶP AI (${App.appData.aiErrorLogs.length} lỗi)`, '----------------------------------------');
      App.appData.aiErrorLogs.forEach((e, i) => {
        lines.push(`${i + 1}. [Mắc ${e.count} lần | ${e.source}] ${e.errorText}`);
        if (e.wrongExample) lines.push(`   Sai: ${e.wrongExample}`);
        if (e.correctExample) lines.push(`   Đúng: ${e.correctExample}`);
      });
    }
    const stamp = new Date().toISOString().slice(0, 10);
    App.downloadFile(`deutsch-studio-a1-a2-${stamp}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
    App.toast('Đã xuất file TXT.', 'success');
  };

  App.applyImportedData = (imported) => {
    if (!imported || typeof imported !== 'object') {
      throw new Error('File JSON không hợp lệ.');
    }
    App.appData = {
      version: 2,
      updatedAt: imported.updatedAt || new Date().toISOString(),
      topics: Array.isArray(imported.topics) && imported.topics.length ? imported.topics : [...window.DEUTSCH_DATA.DEFAULT_TOPICS],
      vocab: Array.isArray(imported.vocab) ? imported.vocab.map(App.createVocabEntry) : [],
      grammar: Array.isArray(imported.grammar) ? imported.grammar : [],
      customVerbSets: Array.isArray(imported.customVerbSets) ? imported.customVerbSets : [],
      tableScores: imported.tableScores && typeof imported.tableScores === 'object' ? imported.tableScores : {},
      stats: App.normalizeStats(imported.stats),
      aiErrorLogs: App.normalizeAiErrorLogs(imported.aiErrorLogs)
    };
    App.saveData(false);
    App.renderAll();
  };

  // ==================== STORAGE & SYNC EVENTS ====================
  App.bindStorageEvents = () => {
    const $ = App.$;

    // Data dropdown
    $('btnDataMenu').addEventListener('click', (e) => {
      e.stopPropagation();
      $('dataDropdown').classList.toggle('open');
    });
    document.addEventListener('click', () => $('dataDropdown').classList.remove('open'));
    $('btnExportJson').addEventListener('click', App.exportJson);
    $('btnExportTxt').addEventListener('click', App.exportTxt);
    $('btnImportJsonTrigger').addEventListener('click', () => $('inputImportJson').click());
    $('inputImportJson').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          App.applyImportedData(parsed);
          App.toast('Khôi phục dữ liệu JSON thành công!', 'success');
        } catch (err) {
          App.toast(`Lỗi đọc file JSON: ${err.message}`, 'error');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // GitHub Gist Sync Modal
    $('btnOpenSyncModal').addEventListener('click', () => {
      $('inputGithubToken').value = App.settings.githubToken;
      $('inputGistId').value = App.settings.gistId;
      $('toggleAutoSync').checked = Boolean(App.settings.autoSync);
      $('syncStatusMsg').classList.add('hidden');
      $('lastSyncInfo').textContent = App.settings.lastSyncAt
        ? `Đồng bộ lần cuối: ${App.settings.lastSyncAt}`
        : 'Chưa đồng bộ lần nào.';
      App.openModal('modalSync');
    });
    $('btnSaveSyncConfig').addEventListener('click', () => {
      App.settings.githubToken = $('inputGithubToken').value.trim();
      App.settings.gistId = $('inputGistId').value.trim();
      App.settings.autoSync = $('toggleAutoSync').checked;
      App.saveSettings();
      App.toast('Đã lưu cấu hình đồng bộ GitHub Gist.', 'success');
      App.closeModal('modalSync');
    });
    $('btnCreateGist').addEventListener('click', App.createNewGist);
    $('btnPushGist').addEventListener('click', () => App.pushToGist(false));
    $('btnPullGist').addEventListener('click', App.pullFromGist);
  };
})();

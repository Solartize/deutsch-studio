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
  App.SYNC_APP_ID = 'deutsch';
  App.DAY_MS = 24 * 60 * 60 * 1000;
  App.SRS_INTERVALS_DAYS = [1, 3, 7, 14];
  App.GIST_FILENAME = 'deutsch-studio-a1-backup.json';
  App.SYNC_TIMEOUT_MS = 15000;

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
    backendUrl: '',
    backendPin: '',
    pullMergeMode: 'merge',
    lastBackendSyncedAt: '',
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
  let backendSyncInFlight = false;

  App.normalizeBackendUrl = (raw) => String(raw || '').trim().replace(/\/+$/, '');

  App.isValidHttpUrl = (url) => /^https?:\/\/[^/\s]+/i.test(String(url || '').trim());

  App.getBackendConfig = () => ({
    url: App.normalizeBackendUrl(App.settings.backendUrl),
    pin: String(App.settings.backendPin || '').trim()
  });

  App.hasBackendConfig = () => {
    const cfg = App.getBackendConfig();
    return Boolean(cfg.url && App.isValidHttpUrl(cfg.url) && cfg.pin);
  };

  App.fetchWithTimeout = async (url, fetchOptions = {}, timeoutMs = 20000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...fetchOptions, signal: controller.signal });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        const timeoutErr = new Error(`Quá thời gian chờ (${Math.round(timeoutMs / 1000)}s).`);
        timeoutErr.isTimeout = true;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };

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
        App.appData.updatedAt = new Date(0).toISOString();
        App.appData.vocab = window.DEUTSCH_DATA.SAMPLE_VOCAB.map(App.createVocabEntry);
        App.appData.grammar = JSON.parse(JSON.stringify(window.DEUTSCH_DATA.SAMPLE_GRAMMAR));
        App.appData.stats = App.createDefaultStats();
        App.appData.aiErrorLogs = [];
        App.saveData(false, true);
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

  App.saveData = (triggerAutoSync = true, preserveUpdatedAt = false) => {
    if (!preserveUpdatedAt) {
      App.appData.updatedAt = new Date().toISOString();
    }
    localStorage.setItem(App.STORAGE_KEY, JSON.stringify(App.appData));
    App.updateBadges();
    if (triggerAutoSync && App.settings.autoSync) {
      if (App.hasBackendConfig()) {
        clearTimeout(autoSyncTimer);
        autoSyncTimer = setTimeout(() => {
          App.pushToBackend(true);
        }, 1500);
      } else if (App.settings.githubToken && App.settings.gistId) {
        clearTimeout(autoSyncTimer);
        autoSyncTimer = setTimeout(() => {
          App.pushToGist(true);
        }, 1500);
      }
    }
  };

  App.applyTheme = () => {
    document.documentElement.setAttribute('data-theme', App.settings.theme);
    App.$('themeIcon').textContent = App.settings.theme === 'dark' ? '☀️' : '🌙';
  };

  App.updateHeaderDots = () => {
    const hasBackend = App.hasBackendConfig();
    const apiDot = App.$('apiStatusDot');
    const syncDot = App.$('syncStatusDot');
    if (apiDot) {
      apiDot.classList.toggle(
        'connected',
        hasBackend || Boolean(App.settings.geminiApiKey || App.settings.openrouterApiKey)
      );
    }
    if (syncDot) {
      syncDot.classList.toggle(
        'connected',
        hasBackend || Boolean(App.settings.githubToken && App.settings.gistId)
      );
    }
    if (typeof App.updateBackendConnectionCard === 'function') {
      App.updateBackendConnectionCard();
    }
    if (typeof App.updateBackendProxyBanner === 'function') {
      App.updateBackendProxyBanner();
    }
  };

  App.updateBadges = () => {
    App.$('badgeVocabCount').textContent = App.appData.vocab.length;
    const dueCount = App.appData.vocab.filter(App.isVocabDue).length;
    App.$('badgeDueCount').textContent = dueCount;
    App.$('badgeGrammarCount').textContent = App.appData.grammar.length;
  };

  // ==================== CLOUD RUN BACKEND SYNC ====================
  function formatLastSyncTime(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  function formatSyncTimestamp(iso) {
    const ms = Date.parse(iso || '');
    if (Number.isNaN(ms) || ms <= 0) return 'chưa chỉnh sửa';
    return formatLastSyncTime(new Date(ms));
  }

  function updateLastSyncDisplay() {
    const infoEl = App.$('lastSyncInfo');
    if (!infoEl) return;
    infoEl.textContent = App.settings.lastSyncAt
      ? `Đồng bộ lần cuối: ${App.settings.lastSyncAt}`
      : 'Đồng bộ lần cuối: Chưa đồng bộ';
  }

  const BACKEND_SYNC_BTN_IDS = ['btnSyncBackend', 'btnPushBackend', 'btnPullBackend'];
  const GIST_SYNC_BTN_IDS = ['btnCreateGist', 'btnPushGist', 'btnPullGist'];

  function beginButtonLoading(activeBtnId, loadingLabel, groupIds) {
    const activeBtn = activeBtnId ? App.$(activeBtnId) : null;
    const origHtml = activeBtn ? activeBtn.innerHTML : '';

    groupIds.forEach((id) => {
      const btn = App.$(id);
      if (btn) btn.disabled = true;
    });

    if (activeBtn) {
      activeBtn.classList.add('is-loading');
      activeBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> ${App.escapeHtml(loadingLabel)}`;
    }

    return () => {
      if (activeBtn) {
        activeBtn.classList.remove('is-loading');
        activeBtn.innerHTML = origHtml;
      }
      groupIds.forEach((id) => {
        const btn = App.$(id);
        if (btn) btn.disabled = false;
      });
    };
  }

  App.getSelectedPullMode = () => {
    const checked = document.querySelector('input[name="syncPullMode"]:checked');
    if (checked && (checked.value === 'merge' || checked.value === 'overwrite')) {
      return checked.value;
    }
    return App.settings.pullMergeMode === 'overwrite' ? 'overwrite' : 'merge';
  };

  App.updateBackendConnectionCard = () => {
    const card = App.$('backendConnectionCard');
    const hostEl = App.$('backendConnectedHost');
    if (!card || !hostEl) return;

    const hasBackend = App.hasBackendConfig();
    card.classList.toggle('hidden', !hasBackend);
    if (!hasBackend) {
      hostEl.textContent = '';
      return;
    }

    const { url } = App.getBackendConfig();
    let host = url;
    try {
      host = new URL(url).host || url;
    } catch (_) {}
    hostEl.textContent = host;
  };

  App.switchSyncTab = (tabName) => {
    const activeTab = tabName === 'gist' ? 'gist' : 'cloudrun';
    document.querySelectorAll('#syncModeTabs [data-sync-tab]').forEach((btn) => {
      const isActive = btn.dataset.syncTab === activeTab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });
    const cloudPane = App.$('syncPaneCloudRun');
    const gistPane = App.$('syncPaneGist');
    if (cloudPane) cloudPane.classList.toggle('hidden', activeTab !== 'cloudrun');
    if (gistPane) gistPane.classList.toggle('hidden', activeTab !== 'gist');
  };

  function getVocabSrsRank(v) {
    if (!v) return -1;
    if (v.status === 'mastered') return 100;
    const lvl = Math.max(0, Math.min(4, Number(v.srsLevel) || 0));
    const bonus = v.status === 'scheduled' ? 5 : v.status === 'due' ? 2 : 0;
    return lvl * 10 + bonus;
  }

  function mergeSingleVocab(localItem, remoteItem) {
    const l = App.createVocabEntry(localItem);
    const r = App.createVocabEntry(remoteItem);
    const lRank = getVocabSrsRank(l);
    const rRank = getVocabSrsRank(r);

    let winner = r;
    let loser = l;
    let keptLocalProgress = false;

    if (lRank > rRank) {
      winner = l;
      loser = r;
      keptLocalProgress = true;
    } else if (lRank === rRank && (l.nextReview || 0) > (r.nextReview || 0)) {
      winner = l;
      loser = r;
      keptLocalProgress = true;
    }

    const merged = {
      ...winner,
      plural: winner.plural || loser.plural || '',
      note: winner.note || loser.note || '',
      meaning: winner.meaning || loser.meaning || '',
      wrongCount: Math.max(l.wrongCount || 0, r.wrongCount || 0)
    };
    return { entry: merged, keptLocalProgress };
  }

  App.mergeAppData = (localData, remoteData) => {
    const local = localData && typeof localData === 'object' ? localData : {};
    const remote = remoteData && typeof remoteData === 'object' ? remoteData : {};

    // 1. Topics union
    const topicSeen = new Set();
    const topics = [];
    [...(Array.isArray(remote.topics) ? remote.topics : []), ...(Array.isArray(local.topics) ? local.topics : [])].forEach((t) => {
      const clean = String(t || '').trim();
      const key = clean.toLowerCase();
      if (clean && !topicSeen.has(key)) {
        topicSeen.add(key);
        topics.push(clean);
      }
    });
    if (!topics.length) topics.push(...window.DEUTSCH_DATA.DEFAULT_TOPICS);

    // 2. Vocab smart merge (keep higher SRS progress & union of words)
    const remoteVocab = (Array.isArray(remote.vocab) ? remote.vocab : []).map(App.createVocabEntry);
    const localVocab = (Array.isArray(local.vocab) ? local.vocab : []).map(App.createVocabEntry);
    const mergedVocab = remoteVocab.map((v) => ({ ...v }));
    const idToIdx = new Map();
    const wordKeyToIdx = new Map();

    const makeWordKey = (v) => `${String(v.article || '').trim().toLowerCase()}|${String(v.word || '').trim().toLowerCase()}`;

    mergedVocab.forEach((v, idx) => {
      if (v.id) idToIdx.set(v.id, idx);
      const wk = makeWordKey(v);
      if (v.word) wordKeyToIdx.set(wk, idx);
    });

    let localAdditionsOrHigherSrs = false;
    localVocab.forEach((lv) => {
      const wk = makeWordKey(lv);
      let matchIdx = lv.id && idToIdx.has(lv.id) ? idToIdx.get(lv.id) : undefined;
      if (matchIdx === undefined && lv.word && wordKeyToIdx.has(wk)) {
        matchIdx = wordKeyToIdx.get(wk);
      }
      if (matchIdx !== undefined) {
        const { entry, keptLocalProgress } = mergeSingleVocab(lv, mergedVocab[matchIdx]);
        mergedVocab[matchIdx] = entry;
        if (keptLocalProgress) localAdditionsOrHigherSrs = true;
      } else {
        const newIdx = mergedVocab.length;
        mergedVocab.push({ ...lv });
        if (lv.id) idToIdx.set(lv.id, newIdx);
        if (lv.word) wordKeyToIdx.set(wk, newIdx);
        localAdditionsOrHigherSrs = true;
      }
    });

    // 3. Grammar union (preserve mastered = true from either side)
    const remoteGrammar = Array.isArray(remote.grammar) ? remote.grammar : [];
    const localGrammar = Array.isArray(local.grammar) ? local.grammar : [];
    const mergedGrammar = remoteGrammar.map((g) => ({ ...g }));
    const gIdMap = new Map();
    const gTitleMap = new Map();
    mergedGrammar.forEach((g, idx) => {
      if (g?.id) gIdMap.set(g.id, idx);
      const tk = String(g?.title || '').trim().toLowerCase();
      if (tk) gTitleMap.set(tk, idx);
    });
    localGrammar.forEach((lg) => {
      if (!lg || typeof lg !== 'object') return;
      const tk = String(lg.title || '').trim().toLowerCase();
      let idx = lg.id && gIdMap.has(lg.id) ? gIdMap.get(lg.id) : undefined;
      if (idx === undefined && tk && gTitleMap.has(tk)) idx = gTitleMap.get(tk);
      if (idx !== undefined) {
        const rg = mergedGrammar[idx];
        const mastered = Boolean(rg.mastered || lg.mastered);
        if (lg.mastered && !rg.mastered) localAdditionsOrHigherSrs = true;
        mergedGrammar[idx] = {
          ...rg,
          mastered,
          explanation: rg.explanation || lg.explanation || '',
          examples: (Array.isArray(rg.examples) && rg.examples.length >= (Array.isArray(lg.examples) ? lg.examples.length : 0))
            ? rg.examples
            : (Array.isArray(lg.examples) ? lg.examples : [])
        };
      } else {
        const newIdx = mergedGrammar.length;
        mergedGrammar.push({ ...lg });
        if (lg.id) gIdMap.set(lg.id, newIdx);
        if (tk) gTitleMap.set(tk, newIdx);
        localAdditionsOrHigherSrs = true;
      }
    });

    // 4. Custom verb sets union
    const verbSets = [];
    const vsSeen = new Set();
    [...(Array.isArray(remote.customVerbSets) ? remote.customVerbSets : []), ...(Array.isArray(local.customVerbSets) ? local.customVerbSets : [])].forEach((vs) => {
      if (!vs || typeof vs !== 'object') return;
      const key = vs.id || String(vs.name || '').trim().toLowerCase();
      if (key && !vsSeen.has(key)) {
        vsSeen.add(key);
        verbSets.push(vs);
      }
    });
    if (verbSets.length > (Array.isArray(remote.customVerbSets) ? remote.customVerbSets.length : 0)) {
      localAdditionsOrHigherSrs = true;
    }

    // 5. Table scores (keep higher accuracy)
    const tableScores = { ...(remote.tableScores && typeof remote.tableScores === 'object' ? remote.tableScores : {}) };
    if (local.tableScores && typeof local.tableScores === 'object') {
      Object.keys(local.tableScores).forEach((k) => {
        const ls = local.tableScores[k];
        const rs = tableScores[k];
        if (!rs) {
          tableScores[k] = ls;
          localAdditionsOrHigherSrs = true;
        } else {
          const lPct = ls && ls.total ? (ls.correct || 0) / ls.total : -1;
          const rPct = rs && rs.total ? (rs.correct || 0) / rs.total : -1;
          if (lPct > rPct) {
            tableScores[k] = ls;
            localAdditionsOrHigherSrs = true;
          }
        }
      });
    }

    // 6. Stats (keep higher streak, bestStreak & todayReviewed)
    const lStats = App.normalizeStats(local.stats);
    const rStats = App.normalizeStats(remote.stats);
    const today = App.getTodayKey();
    const latestStudyDate = [lStats.lastStudyDate || '', rStats.lastStudyDate || ''].sort().pop() || '';
    let mergedStreak = Math.max(lStats.streak, rStats.streak);
    if (lStats.lastStudyDate !== rStats.lastStudyDate) {
      mergedStreak = latestStudyDate === lStats.lastStudyDate ? lStats.streak : rStats.streak;
    }
    const mergedStats = App.normalizeStats({
      streak: mergedStreak,
      bestStreak: Math.max(lStats.bestStreak, rStats.bestStreak, mergedStreak),
      lastStudyDate: latestStudyDate,
      dailyGoal: lStats.dailyGoal || rStats.dailyGoal || 20,
      todayDate: today,
      todayReviewed: Math.max(
        lStats.todayDate === today ? lStats.todayReviewed : 0,
        rStats.todayDate === today ? rStats.todayReviewed : 0
      )
    });

    // 7. AI Error Logs union
    const errMap = new Map();
    [...App.normalizeAiErrorLogs(remote.aiErrorLogs), ...App.normalizeAiErrorLogs(local.aiErrorLogs)].forEach((e) => {
      const key = e.errorText.toLowerCase().replace(/\s+/g, ' ');
      if (!errMap.has(key)) {
        errMap.set(key, { ...e });
      } else {
        const cur = errMap.get(key);
        const curTime = Date.parse(cur.updatedAt || '') || 0;
        const newTime = Date.parse(e.updatedAt || '') || 0;
        errMap.set(key, {
          ...(newTime >= curTime ? e : cur),
          count: Math.max(cur.count || 1, e.count || 1)
        });
      }
    });
    const aiErrorLogs = Array.from(errMap.values())
      .sort((a, b) => (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0))
      .slice(0, 100);

    const rTime = Date.parse(remote.updatedAt || '') || 0;
    const lTime = Date.parse(local.updatedAt || '') || 0;
    const resolvedUpdatedAt = localAdditionsOrHigherSrs
      ? new Date().toISOString()
      : (rTime >= lTime && remote.updatedAt ? remote.updatedAt : (local.updatedAt || new Date().toISOString()));

    return {
      data: {
        version: 2,
        updatedAt: resolvedUpdatedAt,
        topics,
        vocab: mergedVocab,
        grammar: mergedGrammar,
        customVerbSets: verbSets,
        tableScores,
        stats: mergedStats,
        aiErrorLogs
      },
      hadLocalPriority: localAdditionsOrHigherSrs
    };
  };

  async function buildBackendError(res) {
    const errData = await res.json().catch(() => ({}));
    const rawMsg = typeof errData?.error === 'string'
      ? errData.error
      : (errData?.error?.message || errData?.message || `HTTP ${res.status}`);
    if (res.status === 401 || res.status === 403) {
      const err = new Error('Sai mã PIN cá nhân! Vui lòng kiểm tra lại.');
      err.status = res.status;
      err.isAuthError = true;
      return err;
    }
    const err = new Error(rawMsg);
    err.status = res.status;
    return err;
  }

  function normalizeBackendCatchError(err) {
    if (err && (err.isAuthError || err.isTimeout || err.status)) return err;
    if (err && err.name === 'TypeError') {
      return new Error('Không kết nối được tới Backend (kiểm tra URL, mạng hoặc CORS).');
    }
    return err instanceof Error ? err : new Error(String(err || 'Lỗi không rõ'));
  }

  function readBackendInputs(silent = false) {
    const $ = App.$;
    const url = silent
      ? App.normalizeBackendUrl(App.settings.backendUrl)
      : App.normalizeBackendUrl($('inputBackendUrl')?.value);
    const pin = silent
      ? String(App.settings.backendPin || '').trim()
      : String($('inputBackendPin')?.value || '').trim();

    if (!url || !pin) {
      if (!silent) {
        const msg = 'Vui lòng nhập đủ URL Backend (Cloud Run) và Mã PIN cá nhân.';
        App.showStatusMsg('syncStatusMsg', msg, 'err');
        App.toast(msg, 'warn');
      }
      return null;
    }
    if (!App.isValidHttpUrl(url)) {
      if (!silent) {
        const msg = 'URL Backend phải bắt đầu bằng https:// hoặc http://';
        App.showStatusMsg('syncStatusMsg', msg, 'err');
        App.toast(msg, 'warn');
      }
      return null;
    }
    return { url, pin };
  }

  function commitBackendSyncSuccess(url, pin, syncedUpdatedAt) {
    App.settings.backendUrl = url;
    App.settings.backendPin = pin;
    App.settings.pullMergeMode = App.getSelectedPullMode();
    App.settings.lastSyncAt = formatLastSyncTime(new Date());
    if (syncedUpdatedAt) {
      App.settings.lastBackendSyncedAt = syncedUpdatedAt;
    }
    App.saveSettings();
    updateLastSyncDisplay();
  }

  function getBackendSyncEndpoint(url) {
    return `${url}/api/sync/${encodeURIComponent(App.SYNC_APP_ID)}`;
  }

  async function fetchBackendSnapshot(url, pin) {
    let res;
    try {
      res = await App.fetchWithTimeout(
        getBackendSyncEndpoint(url),
        {
          method: 'GET',
          headers: {
            'x-app-pin': pin,
            'Accept': 'application/json'
          },
          cache: 'no-store'
        },
        App.SYNC_TIMEOUT_MS
      );
    } catch (err) {
      throw normalizeBackendCatchError(err);
    }

    if (res.status === 404 || res.status === 204) {
      return { exists: false, data: null, updatedAt: '' };
    }
    if (!res.ok) {
      throw await buildBackendError(res);
    }

    const payload = await res.json().catch(() => null);
    if (!payload || typeof payload !== 'object') {
      return { exists: false, data: null, updatedAt: '' };
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'data')) {
      if (!payload.data || typeof payload.data !== 'object') {
        return { exists: false, data: null, updatedAt: '' };
      }
      return {
        exists: true,
        data: payload.data,
        updatedAt: payload.updatedAt || payload.data.updatedAt || ''
      };
    }

    const hasAppKeys = Array.isArray(payload.vocab) || Array.isArray(payload.grammar) || Array.isArray(payload.topics);
    if (!hasAppKeys) {
      return { exists: false, data: null, updatedAt: '' };
    }
    return {
      exists: true,
      data: payload,
      updatedAt: payload.updatedAt || ''
    };
  }

  App.buildBackendSyncPayload = (updatedAtOverride) => {
    const src = App.appData && typeof App.appData === 'object' ? App.appData : {};
    const isPlainObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
    const resolvedUpdatedAt = updatedAtOverride || src.updatedAt || new Date().toISOString();

    return {
      ...src,
      version: Number(src.version) || 2,
      updatedAt: resolvedUpdatedAt,
      topics: Array.isArray(src.topics) ? src.topics : [...window.DEUTSCH_DATA.DEFAULT_TOPICS],
      vocab: Array.isArray(src.vocab) ? src.vocab : [],
      grammar: Array.isArray(src.grammar) ? src.grammar : [],
      customVerbSets: Array.isArray(src.customVerbSets) ? src.customVerbSets : [],
      tableScores: isPlainObj(src.tableScores) ? src.tableScores : {},
      stats: isPlainObj(src.stats) ? App.normalizeStats(src.stats) : App.createDefaultStats(),
      aiErrorLogs: Array.isArray(src.aiErrorLogs) ? src.aiErrorLogs : []
    };
  };

  async function performBackendPush(url, pin, silent) {
    const rawLocalTime = Date.parse(App.appData?.updatedAt || '');
    const pushUpdatedAt = (!Number.isNaN(rawLocalTime) && rawLocalTime > 0)
      ? App.appData.updatedAt
      : new Date().toISOString();

    if (App.appData.updatedAt !== pushUpdatedAt) {
      App.appData.updatedAt = pushUpdatedAt;
      localStorage.setItem(App.STORAGE_KEY, JSON.stringify(App.appData));
    }

    const syncPayload = App.buildBackendSyncPayload(pushUpdatedAt);

    if (!silent) App.showStatusMsg('syncStatusMsg', 'Đang đẩy dữ liệu lên Cloud Run...', 'info');
    let res;
    try {
      res = await App.fetchWithTimeout(
        getBackendSyncEndpoint(url),
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-app-pin': pin
          },
          body: JSON.stringify(syncPayload)
        },
        App.SYNC_TIMEOUT_MS
      );
    } catch (err) {
      throw normalizeBackendCatchError(err);
    }

    if (!res.ok) {
      throw await buildBackendError(res);
    }

    const resData = await res.json().catch(() => ({}));
    const syncedAt = (resData && typeof resData.updatedAt === 'string' && !Number.isNaN(Date.parse(resData.updatedAt)))
      ? resData.updatedAt
      : pushUpdatedAt;

    if (App.appData.updatedAt !== syncedAt) {
      App.appData.updatedAt = syncedAt;
      localStorage.setItem(App.STORAGE_KEY, JSON.stringify(App.appData));
    }

    commitBackendSyncSuccess(url, pin, syncedAt);
    if (!silent) {
      App.showStatusMsg('syncStatusMsg', 'Đẩy dữ liệu lên Cloud Run thành công!', 'ok');
      App.toast('Đã đẩy dữ liệu lên Cloud thành công!', 'success');
    }
  }

  function applyBackendPullSnapshot(url, pin, remote, pullMode = 'merge') {
    const remoteUpdatedAt = remote.updatedAt || remote.data?.updatedAt || new Date().toISOString();
    if (pullMode === 'merge') {
      const { data: merged, hadLocalPriority } = App.mergeAppData(App.appData, {
        ...remote.data,
        updatedAt: remoteUpdatedAt
      });
      App.applyImportedData(merged, { updatedAt: merged.updatedAt });
      commitBackendSyncSuccess(url, pin, hadLocalPriority ? remoteUpdatedAt : merged.updatedAt);
      App.showStatusMsg('syncStatusMsg', 'Đã gộp thông minh dữ liệu từ Cloud Run (giữ tiến độ SRS cao hơn)!', 'ok');
      App.toast('Đã gộp thông minh dữ liệu từ Cloud về!', 'success');
      return { hadLocalPriority };
    }

    App.applyImportedData(remote.data, { updatedAt: remoteUpdatedAt });
    commitBackendSyncSuccess(url, pin, remoteUpdatedAt);
    App.showStatusMsg('syncStatusMsg', 'Đã kéo và ghi đè toàn bộ dữ liệu từ Cloud Run!', 'ok');
    App.toast('Đã kéo dữ liệu từ Cloud về!', 'success');
    return { hadLocalPriority: false };
  }

  App.pushToBackend = async (silent = false) => {
    const cfg = readBackendInputs(silent);
    if (!cfg) return false;
    if (backendSyncInFlight) {
      if (!silent) App.toast('Đang đồng bộ dữ liệu, vui lòng đợi...', 'info');
      return false;
    }

    backendSyncInFlight = true;
    const stopLoading = silent ? () => {} : beginButtonLoading('btnPushBackend', 'Đang đẩy...', BACKEND_SYNC_BTN_IDS);
    try {
      if (!silent) App.showStatusMsg('syncStatusMsg', 'Đang kiểm tra phiên bản trên Cloud...', 'info');
      const remote = await fetchBackendSnapshot(cfg.url, cfg.pin);
      if (remote.exists) {
        const remoteTime = Date.parse(remote.updatedAt || '');
        const baseSyncTime = Date.parse(App.settings.lastBackendSyncedAt || '');
        const localTime = Date.parse(App.appData?.updatedAt || '');
        const isRemoteNewer = !Number.isNaN(remoteTime) && (
          !Number.isNaN(baseSyncTime)
            ? remoteTime > baseSyncTime
            : (Number.isNaN(localTime) || remoteTime > localTime)
        );
        if (isRemoteNewer) {
          if (silent) {
            App.toast('Đã hủy tự động đẩy vì Cloud có dữ liệu mới hơn.', 'warn');
            return false;
          }
          const ok = confirm(
            `Dữ liệu trên Cloud (${formatSyncTimestamp(remote.updatedAt)}) mới hơn trên máy này (${formatSyncTimestamp(App.appData?.updatedAt)}).\n\nBạn có chắc muốn ghi đè dữ liệu trên Cloud không?`
          );
          if (!ok) {
            App.showStatusMsg('syncStatusMsg', 'Đã hủy đẩy lên để tránh ghi đè dữ liệu mới hơn trên Cloud.', 'info');
            App.toast('Đã hủy đẩy dữ liệu để giữ bản mới hơn trên Cloud.', 'info');
            return false;
          }
        }
      }

      await performBackendPush(cfg.url, cfg.pin, silent);
      return true;
    } catch (err) {
      const normalized = normalizeBackendCatchError(err);
      const errMsg = normalized.isAuthError ? normalized.message : `Lỗi đẩy lên Cloud: ${normalized.message}`;
      if (!silent) {
        App.showStatusMsg('syncStatusMsg', errMsg, 'err');
        App.toast(errMsg, 'error');
      } else {
        App.toast(normalized.isAuthError ? 'Sai mã PIN! Tự động đồng bộ thất bại.' : `Tự động đồng bộ thất bại: ${normalized.message}`, 'error');
      }
      return false;
    } finally {
      backendSyncInFlight = false;
      stopLoading();
    }
  };

  App.pullFromBackend = async () => {
    const cfg = readBackendInputs(false);
    if (!cfg) return false;
    if (backendSyncInFlight) {
      App.toast('Đang đồng bộ dữ liệu, vui lòng đợi...', 'info');
      return false;
    }

    const pullMode = App.getSelectedPullMode();
    backendSyncInFlight = true;
    const stopLoading = beginButtonLoading('btnPullBackend', 'Đang kéo...', BACKEND_SYNC_BTN_IDS);
    try {
      App.showStatusMsg('syncStatusMsg', 'Đang kéo dữ liệu từ Cloud Run...', 'info');
      const remote = await fetchBackendSnapshot(cfg.url, cfg.pin);
      if (!remote.exists) {
        const msg = `Chưa có dữ liệu trên Cloud cho "${App.SYNC_APP_ID}". Hãy bấm Đẩy lên để tạo bản sao lưu đầu tiên.`;
        App.showStatusMsg('syncStatusMsg', msg, 'info');
        App.toast('Chưa có dữ liệu trên Cloud.', 'info');
        return false;
      }

      if (pullMode === 'overwrite') {
        const remoteTime = Date.parse(remote.updatedAt || '');
        const localTime = Date.parse(App.appData?.updatedAt || '');
        const baseSyncTime = Date.parse(App.settings.lastBackendSyncedAt || '');
        const hasLocalEdits = !Number.isNaN(localTime) && localTime > 0 && (Number.isNaN(baseSyncTime) || localTime > baseSyncTime);
        const isLocalNewer = hasLocalEdits && !Number.isNaN(remoteTime) && localTime > remoteTime;

        if (isLocalNewer) {
          const ok = confirm(
            `Dữ liệu trên máy này (${formatSyncTimestamp(App.appData?.updatedAt)}) mới hơn trên Cloud (${formatSyncTimestamp(remote.updatedAt)}).\n\nBạn có chắc muốn kéo từ Cloud về và ghi đè toàn bộ dữ liệu trên máy không?`
          );
          if (!ok) {
            App.showStatusMsg('syncStatusMsg', 'Đã hủy kéo về để giữ dữ liệu mới hơn trên máy.', 'info');
            App.toast('Đã hủy kéo về để giữ bản mới hơn trên máy.', 'info');
            return false;
          }
        }
      }

      applyBackendPullSnapshot(cfg.url, cfg.pin, remote, pullMode);
      return true;
    } catch (err) {
      const normalized = normalizeBackendCatchError(err);
      const errMsg = normalized.isAuthError ? normalized.message : `Lỗi kéo từ Cloud: ${normalized.message}`;
      App.showStatusMsg('syncStatusMsg', errMsg, 'err');
      App.toast(errMsg, 'error');
      return false;
    } finally {
      backendSyncInFlight = false;
      stopLoading();
    }
  };

  App.syncWithBackend = async () => {
    const cfg = readBackendInputs(false);
    if (!cfg) return false;
    if (backendSyncInFlight) {
      App.toast('Đang đồng bộ dữ liệu, vui lòng đợi...', 'info');
      return false;
    }

    const pullMode = App.getSelectedPullMode();
    backendSyncInFlight = true;
    const stopLoading = beginButtonLoading('btnSyncBackend', 'Đang đồng bộ...', BACKEND_SYNC_BTN_IDS);
    try {
      App.showStatusMsg('syncStatusMsg', 'Đang so sánh thời gian cập nhật với Cloud...', 'info');
      const remote = await fetchBackendSnapshot(cfg.url, cfg.pin);

      if (!remote.exists) {
        await performBackendPush(cfg.url, cfg.pin, false);
        return true;
      }

      const remoteTime = Date.parse(remote.updatedAt || '');
      const localTime = Date.parse(App.appData?.updatedAt || '');
      const baseSyncTime = Date.parse(App.settings.lastBackendSyncedAt || '');

      if (Number.isNaN(remoteTime)) {
        const msg = 'Bản sao lưu trên Cloud không có mốc thời gian cập nhật. Hãy chọn thủ công Đẩy lên hoặc Kéo về.';
        App.showStatusMsg('syncStatusMsg', msg, 'info');
        App.toast('Vui lòng chọn Đẩy lên hoặc Kéo về thủ công.', 'warn');
        return false;
      }

      if (!Number.isNaN(localTime) && localTime > 0 && Math.abs(localTime - remoteTime) < 1000) {
        commitBackendSyncSuccess(cfg.url, cfg.pin, remote.updatedAt || App.appData.updatedAt);
        App.showStatusMsg('syncStatusMsg', 'Dữ liệu trên máy và trên Cloud đã khớp nhau.', 'ok');
        App.toast('Dữ liệu đã đồng bộ mới nhất!', 'success');
        return true;
      }

      const bothChanged = !Number.isNaN(baseSyncTime) && !Number.isNaN(localTime) && localTime > baseSyncTime && remoteTime > baseSyncTime;
      const isFreshLocal = Number.isNaN(localTime) || localTime <= 0;
      const shouldPull = isFreshLocal || remoteTime > localTime;

      if (bothChanged && pullMode === 'merge') {
        applyBackendPullSnapshot(cfg.url, cfg.pin, remote, 'merge');
        await performBackendPush(cfg.url, cfg.pin, true);
        App.showStatusMsg('syncStatusMsg', 'Đã gộp thông minh 2 chiều và cập nhật lên Cloud Run!', 'ok');
        App.toast('Đồng bộ gộp thông minh 2 chiều thành công!', 'success');
        return true;
      }

      if (shouldPull) {
        if (bothChanged && pullMode === 'overwrite') {
          const ok = confirm(
            `Cả hai thiết bị đều có thay đổi mới kể từ lần đồng bộ trước.\nCloud: ${formatSyncTimestamp(remote.updatedAt)} (mới hơn)\nMáy này: ${formatSyncTimestamp(App.appData?.updatedAt)}\n\nBấm OK để kéo bản trên Cloud về, hoặc Hủy để chọn thủ công.`
          );
          if (!ok) {
            App.showStatusMsg('syncStatusMsg', 'Đã hủy đồng bộ. Bạn có thể chọn Đẩy lên hoặc Kéo về thủ công.', 'info');
            return false;
          }
        }
        const effectiveMode = isFreshLocal ? 'overwrite' : pullMode;
        const { hadLocalPriority } = applyBackendPullSnapshot(cfg.url, cfg.pin, remote, effectiveMode);
        if (effectiveMode === 'merge' && hadLocalPriority) {
          await performBackendPush(cfg.url, cfg.pin, true);
        }
        return true;
      }

      if (bothChanged && pullMode === 'overwrite') {
        const ok = confirm(
          `Cả hai thiết bị đều có thay đổi mới kể từ lần đồng bộ trước.\nMáy này: ${formatSyncTimestamp(App.appData?.updatedAt)} (mới hơn)\nCloud: ${formatSyncTimestamp(remote.updatedAt)}\n\nBấm OK để đẩy bản trên máy lên Cloud, hoặc Hủy để chọn thủ công.`
        );
        if (!ok) {
          App.showStatusMsg('syncStatusMsg', 'Đã hủy đồng bộ. Bạn có thể chọn Đẩy lên hoặc Kéo về thủ công.', 'info');
          return false;
        }
      }
      await performBackendPush(cfg.url, cfg.pin, false);
      return true;
    } catch (err) {
      const normalized = normalizeBackendCatchError(err);
      const errMsg = normalized.isAuthError ? normalized.message : `Lỗi đồng bộ Cloud: ${normalized.message}`;
      App.showStatusMsg('syncStatusMsg', errMsg, 'err');
      App.toast(errMsg, 'error');
      return false;
    } finally {
      backendSyncInFlight = false;
      stopLoading();
    }
  };

  // ==================== GITHUB GIST SYNC ====================
  App.createNewGist = async () => {
    const $ = App.$;
    const token = $('inputGithubToken').value.trim();
    if (!token) {
      App.showStatusMsg('syncStatusMsg', 'Vui lòng nhập GitHub Personal Access Token trước.', 'err');
      return;
    }
    const stopLoading = beginButtonLoading('btnCreateGist', 'Đang tạo...', GIST_SYNC_BTN_IDS);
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
      App.settings.lastSyncAt = formatLastSyncTime(new Date());
      App.settings.lastSyncedRemoteAt = App.appData.updatedAt;
      App.saveSettings();
      updateLastSyncDisplay();
      App.showStatusMsg('syncStatusMsg', `Đã tạo Gist thành công! ID: ${data.id}`, 'ok');
      App.toast('Đã tạo GitHub Gist mới và đẩy dữ liệu lên!', 'success');
    } catch (err) {
      App.showStatusMsg('syncStatusMsg', `Lỗi tạo Gist: ${err.message}`, 'err');
      App.toast(`Lỗi tạo Gist: ${err.message}`, 'error');
    } finally {
      stopLoading();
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
    const stopLoading = silent ? () => {} : beginButtonLoading('btnPushGist', 'Đang đẩy...', GIST_SYNC_BTN_IDS);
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
      App.settings.lastSyncAt = formatLastSyncTime(new Date());
      App.settings.lastSyncedRemoteAt = App.appData.updatedAt;
      App.saveSettings();
      updateLastSyncDisplay();
      if (!silent) {
        App.showStatusMsg('syncStatusMsg', 'Đẩy dữ liệu (Push) lên Gist thành công!', 'ok');
        App.toast('Đã đẩy dữ liệu lên GitHub Gist.', 'success');
      }
    } catch (err) {
      if (!silent) {
        App.showStatusMsg('syncStatusMsg', `Lỗi Push: ${err.message}`, 'err');
        App.toast(`Lỗi đẩy lên Gist: ${err.message}`, 'error');
      } else {
        App.toast(`Tự động đồng bộ thất bại: ${err.message}`, 'error');
      }
    } finally {
      stopLoading();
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
    const stopLoading = beginButtonLoading('btnPullGist', 'Đang kéo...', GIST_SYNC_BTN_IDS);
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
      App.settings.lastSyncAt = formatLastSyncTime(new Date());
      App.settings.lastSyncedRemoteAt = App.appData.updatedAt;
      App.saveSettings();
      updateLastSyncDisplay();
      App.showStatusMsg('syncStatusMsg', 'Kéo dữ liệu (Pull) từ Gist thành công!', 'ok');
      App.toast('Đã cập nhật dữ liệu từ GitHub Gist!', 'success');
    } catch (err) {
      App.showStatusMsg('syncStatusMsg', `Lỗi Pull: ${err.message}`, 'err');
      App.toast(`Lỗi kéo từ Gist: ${err.message}`, 'error');
    } finally {
      stopLoading();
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

  App.applyImportedData = (imported, options = {}) => {
    if (!imported || typeof imported !== 'object') {
      throw new Error('File JSON không hợp lệ.');
    }
    const resolvedUpdatedAt = options.updatedAt || imported.updatedAt || new Date().toISOString();
    const shouldPreserveUpdatedAt = Boolean(options.updatedAt || imported.updatedAt);
    App.appData = {
      version: 2,
      updatedAt: resolvedUpdatedAt,
      topics: Array.isArray(imported.topics) && imported.topics.length ? imported.topics : [...window.DEUTSCH_DATA.DEFAULT_TOPICS],
      vocab: Array.isArray(imported.vocab) ? imported.vocab.map(App.createVocabEntry) : [],
      grammar: Array.isArray(imported.grammar) ? imported.grammar : [],
      customVerbSets: Array.isArray(imported.customVerbSets) ? imported.customVerbSets : [],
      tableScores: imported.tableScores && typeof imported.tableScores === 'object' ? imported.tableScores : {},
      stats: App.normalizeStats(imported.stats),
      aiErrorLogs: App.normalizeAiErrorLogs(imported.aiErrorLogs)
    };
    App.saveData(false, shouldPreserveUpdatedAt);
    App.renderAll();
  };

  function resetPinVisibility() {
    const pinInput = App.$('inputBackendPin');
    const toggleBtn = App.$('btnToggleBackendPin');
    if (pinInput) pinInput.type = 'password';
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-pressed', 'false');
      toggleBtn.setAttribute('aria-label', 'Hiện mã PIN');
      const eyeOpen = toggleBtn.querySelector('.eye-open');
      const eyeClosed = toggleBtn.querySelector('.eye-closed');
      if (eyeOpen) eyeOpen.classList.remove('hidden');
      if (eyeClosed) eyeClosed.classList.add('hidden');
    }
  }

  App.openSyncModal = () => {
    const $ = App.$;
    if ($('inputBackendUrl')) $('inputBackendUrl').value = App.settings.backendUrl || '';
    if ($('inputBackendPin')) $('inputBackendPin').value = App.settings.backendPin || '';
    resetPinVisibility();

    const savedPullMode = App.settings.pullMergeMode === 'overwrite' ? 'overwrite' : 'merge';
    document.querySelectorAll('input[name="syncPullMode"]').forEach((radio) => {
      radio.checked = radio.value === savedPullMode;
    });

    if ($('inputGithubToken')) $('inputGithubToken').value = App.settings.githubToken || '';
    if ($('inputGistId')) $('inputGistId').value = App.settings.gistId || '';
    if ($('toggleAutoSync')) $('toggleAutoSync').checked = Boolean(App.settings.autoSync);
    if ($('syncStatusMsg')) $('syncStatusMsg').classList.add('hidden');

    updateLastSyncDisplay();
    App.updateBackendConnectionCard();

    const defaultTab = (!App.hasBackendConfig() && App.settings.githubToken && App.settings.gistId) ? 'gist' : 'cloudrun';
    App.switchSyncTab(defaultTab);
    App.openModal('modalSync');
  };

  // ==================== STORAGE & SYNC EVENTS ====================
  App.bindStorageEvents = () => {
    const $ = App.$;
    const on = (id, ev, fn) => {
      const el = $(id);
      if (el) el.addEventListener(ev, fn);
    };

    // Data dropdown
    on('btnDataMenu', 'click', (e) => {
      e.stopPropagation();
      const dd = $('dataDropdown');
      if (dd) dd.classList.toggle('open');
    });
    document.addEventListener('click', () => {
      const dd = $('dataDropdown');
      if (dd) dd.classList.remove('open');
    });
    on('btnExportJson', 'click', App.exportJson);
    on('btnExportTxt', 'click', App.exportTxt);
    on('btnImportJsonTrigger', 'click', () => {
      const inp = $('inputImportJson');
      if (inp) inp.click();
    });
    on('inputImportJson', 'change', (e) => {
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

    // Sync Modal Tabs (Cloud Run vs GitHub Gist)
    document.querySelectorAll('#syncModeTabs [data-sync-tab]').forEach((btn) => {
      btn.addEventListener('click', () => App.switchSyncTab(btn.dataset.syncTab));
    });

    // Toggle Backend PIN visibility
    on('btnToggleBackendPin', 'click', () => {
      const pinInput = $('inputBackendPin');
      const toggleBtn = $('btnToggleBackendPin');
      if (!pinInput || !toggleBtn) return;
      const show = pinInput.type === 'password';
      pinInput.type = show ? 'text' : 'password';
      toggleBtn.setAttribute('aria-pressed', String(show));
      toggleBtn.setAttribute('aria-label', show ? 'Ẩn mã PIN' : 'Hiện mã PIN');
      const eyeOpen = toggleBtn.querySelector('.eye-open');
      const eyeClosed = toggleBtn.querySelector('.eye-closed');
      if (eyeOpen) eyeOpen.classList.toggle('hidden', show);
      if (eyeClosed) eyeClosed.classList.toggle('hidden', !show);
    });

    // Sync Modal (Cloud Run + GitHub Gist)
    on('btnOpenSyncModal', 'click', App.openSyncModal);
    on('btnSaveSyncConfig', 'click', () => {
      const backendUrl = App.normalizeBackendUrl($('inputBackendUrl')?.value);
      const backendPin = String($('inputBackendPin')?.value || '').trim();
      if (backendUrl && !App.isValidHttpUrl(backendUrl)) {
        const msg = 'URL Backend phải bắt đầu bằng https:// hoặc http://';
        App.showStatusMsg('syncStatusMsg', msg, 'err');
        App.toast(msg, 'warn');
        return;
      }
      if (backendUrl && !backendPin) {
        App.toast('Đã lưu URL Backend. Hãy nhập thêm Mã PIN cá nhân để kích hoạt đồng bộ & proxy AI.', 'warn');
      } else {
        App.toast('Đã lưu cấu hình đồng bộ.', 'success');
      }
      if (App.normalizeBackendUrl(App.settings.backendUrl) !== backendUrl) {
        App.settings.lastBackendSyncedAt = '';
      }
      App.settings.backendUrl = backendUrl;
      App.settings.backendPin = backendPin;
      App.settings.pullMergeMode = App.getSelectedPullMode();
      App.settings.githubToken = String($('inputGithubToken')?.value || '').trim();
      App.settings.gistId = String($('inputGistId')?.value || '').trim();
      App.settings.autoSync = Boolean($('toggleAutoSync')?.checked);
      App.saveSettings();
      App.closeModal('modalSync');
    });
    on('btnSyncBackend', 'click', () => App.syncWithBackend());
    on('btnPushBackend', 'click', () => App.pushToBackend(false));
    on('btnPullBackend', 'click', () => App.pullFromBackend());
    on('btnCreateGist', 'click', () => App.createNewGist());
    on('btnPushGist', 'click', () => App.pushToGist(false));
    on('btnPullGist', 'click', () => App.pullFromGist());
  };
})();

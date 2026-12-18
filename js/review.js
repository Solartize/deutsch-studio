/**
 * Deutsch Studio - Das Leben A1
 * Module: review.js
 * Toàn bộ logic Tab 2: Thống kê SRS, Flashcard lật thẻ,
 * Trắc nghiệm 4 đáp án và Speed Test der/die/das.
 */

(function () {
  'use strict';

  const App = (window.DeutschApp = window.DeutschApp || {});

  let activeReviewMode = 'flashcard';
  let customReviewIds = null; // null | Set<string>
  let flashcardQueue = [];
  let flashcardIndex = 0;
  let quizDirection = 'de-vi';
  let quizStats = { correct: 0, total: 0 };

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

  let writtenDirection = 'vi-de';
  let writtenAutoUmlaut = true;
  let writtenState = {
    queue: [],
    index: 0,
    answered: 0,
    correct: 0,
    checked: false,
    lastCorrect: false,
    prevStatus: 'new',
    ended: false
  };

  let dictationAutoUmlaut = true;
  let dictationShiftStandalone = false;
  let dictationState = {
    queue: [],
    index: 0,
    answered: 0,
    correct: 0,
    checked: false,
    lastCorrect: false,
    prevStatus: 'new',
    ended: false
  };

  App.setCustomReviewIds = (ids) => {
    if (Array.isArray(ids) && ids.length) {
      customReviewIds = new Set(ids);
    } else {
      customReviewIds = null;
    }
    updateCustomReviewBanner();
  };

  function updateCustomReviewBanner() {
    const $ = App.$;
    const banner = $('customReviewBanner');
    if (!banner) return;
    if (customReviewIds && customReviewIds.size > 0) {
      const existingCount = App.appData.vocab.filter((v) => customReviewIds.has(v.id)).length;
      if (existingCount === 0) {
        customReviewIds = null;
        banner.classList.add('hidden');
        return;
      }
      $('customReviewText').textContent = `🎯 Đang ôn theo nhóm từ tự chọn (${existingCount} từ)`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }

  App.getReviewPool = () => {
    const $ = App.$;
    if (customReviewIds && customReviewIds.size > 0) {
      return App.appData.vocab.filter((v) => customReviewIds.has(v.id));
    }
    const scope = $('reviewScopeFilter').value;
    const einheit = $('reviewEinheitFilter').value;
    const topic = $('reviewTopicFilter') ? $('reviewTopicFilter').value : '';
    const type = $('reviewTypeFilter') ? $('reviewTypeFilter').value : '';
    const level = $('reviewLevelFilter') ? $('reviewLevelFilter').value : '';

    return App.appData.vocab.filter((v) => {
      if (einheit === '__EMPTY__') {
        if (v.einheit) return false;
      } else if (einheit && v.einheit !== einheit) {
        return false;
      }
      if (topic === '__EMPTY__') {
        if (v.topic) return false;
      } else if (topic && v.topic !== topic) {
        return false;
      }
      if (type && v.type !== type) return false;
      const vLevel = App.normalizeLevel(v.level, '');
      if (level === '__EMPTY__') {
        if (vLevel) return false;
      } else if (level && vLevel !== level) {
        return false;
      }
      if (scope === 'due') return App.isVocabDue(v);
      if (scope === 'wrong') return v.wrongCount > 0;
      if (scope === 'hard') return v.hard;
      return true;
    });
  };

  function buildEmptyFilterHtml() {
    if (!App.appData.vocab.length) {
      return `<div class="empty-state">Kho từ vựng đang trống. Hãy thêm từ ở Tab <strong>Kho Từ Vựng</strong> trước nhé!</div>`;
    }
    return `<div class="empty-state">🔍 Không có từ vựng nào khớp với tổ hợp bộ lọc hiện tại. Hãy nới lỏng bộ lọc (<strong>Einheit</strong>, <strong>Chủ đề</strong>, <strong>Loại từ</strong>, <strong>Cấp độ</strong>) hoặc đổi phạm vi sang <strong>Tất cả từ vựng</strong>.</div>`;
  }

  App.renderDailyStatsUI = () => {
    const $ = App.$;
    App.appData.stats = App.normalizeStats(App.appData.stats);
    const s = App.appData.stats;
    const pct = Math.min(100, Math.round((s.todayReviewed / s.dailyGoal) * 100));

    const headerStreak = $('headerStreakBadge');
    if (headerStreak) {
      headerStreak.textContent = `🔥 ${s.streak} ngày`;
      headerStreak.title = `Chuỗi học liên tiếp: ${s.streak} ngày (Kỷ lục: ${s.bestStreak} ngày) • Hôm nay: ${s.todayReviewed}/${s.dailyGoal} từ`;
    }
    const streakVal = $('dailyStreakValue');
    if (streakVal) streakVal.textContent = `${s.streak} ngày`;
    const bestVal = $('dailyBestStreak');
    if (bestVal) bestVal.textContent = `Kỷ lục: ${s.bestStreak} ngày`;
    const goalText = $('dailyGoalProgressText');
    if (goalText) {
      const doneIcon = s.todayReviewed >= s.dailyGoal ? '🎉 ' : '';
      goalText.textContent = `${doneIcon}Hôm nay: ${s.todayReviewed} / ${s.dailyGoal} từ (${pct}%)`;
    }
    const goalFill = $('dailyGoalProgressFill');
    if (goalFill) goalFill.style.width = `${pct}%`;
    const goalInput = $('inputDailyGoal');
    if (goalInput && document.activeElement !== goalInput) {
      goalInput.value = s.dailyGoal;
    }
  };

  App.renderReviewVocabStats = () => {
    const $ = App.$;
    let cNew = 0, cDue = 0, cSched = 0, cMaster = 0, wrongSum = 0;
    App.appData.vocab.forEach((v) => {
      const st = App.getVocabEffectiveStatus(v);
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
    App.renderDailyStatsUI();
  };

  App.initActiveReviewMode = () => {
    updateCustomReviewBanner();
    App.renderReviewVocabStats();
    App.stopSpeedTimer();
    if (App.stopPronunciationRecording) App.stopPronunciationRecording();
    if (activeReviewMode === 'flashcard') initFlashcardMode();
    else if (activeReviewMode === 'quiz') initQuizMode();
    else if (activeReviewMode === 'speed') renderSpeedStartScreen();
    else if (activeReviewMode === 'written') initWrittenMode();
    else if (activeReviewMode === 'dictation') initDictationMode();
  };

  // --- Mode 1: Flashcard ---
  function initFlashcardMode() {
    flashcardQueue = [...App.getReviewPool()].sort(() => Math.random() - 0.5);
    flashcardIndex = 0;
    renderFlashcard();
  }

  function renderFlashcard() {
    const $ = App.$;
    if (App.stopPronunciationRecording) App.stopPronunciationRecording();
    const container = $('flashcardContainer');
    if (!flashcardQueue.length) {
      container.innerHTML = buildEmptyFilterHtml();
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
    const ac = App.articleClass(v.article);
    const speakPhrase = (v.article && v.article !== 'Plural' ? `${v.article} ` : '') + v.word;
    const artBadge = v.article ? `<span class="art-pill art-${ac}">${App.escapeHtml(v.article)}</span>` : '';
    const nextPreview = App.getSrsNextPreview(v);
    const srsBadgeText = v.status === 'mastered'
      ? 'Đã thuộc'
      : `SRS Chặng ${Number(v.srsLevel || 0)}/4`;
    const level = App.normalizeLevel(v.level, '');
    const fcMetaParts = [];
    if (level) fcMetaParts.push(`<span class="meta-tag ${App.getLevelColorClass(level)}">${App.escapeHtml(level)}</span>`);
    if (v.einheit) fcMetaParts.push(App.escapeHtml(v.einheit));
    if (v.topic) fcMetaParts.push(App.escapeHtml(v.topic));

    container.innerHTML = `
      <div class="flashcard-wrap">
        <div class="flashcard-counter">
          <span>Thẻ ${flashcardIndex + 1} / ${flashcardQueue.length} • <span class="meta-tag tag-srs">${srsBadgeText}</span></span>
          ${fcMetaParts.length ? `<span>${fcMetaParts.join(' • ')}</span>` : ''}
        </div>
        <div class="flashcard-scene" id="fcScene">
          <div class="flashcard-inner">
            <div class="flashcard-face flashcard-front">
              <span class="meta-tag ${App.getWordTypeClass(v.type)}">${App.escapeHtml(v.type)}</span>
              <div class="fc-word">${App.escapeHtml(v.word)}</div>
              <button type="button" class="btn btn-secondary btn-sm" id="fcSpeakFront">🔊 Nghe phát âm (de-DE)</button>
              <span class="muted small">Click thẻ hoặc nhấn phím Space để lật mặt sau</span>
            </div>
            <div class="flashcard-face flashcard-back">
              <div class="vocab-word-line">
                ${artBadge}
                <span class="fc-word">${App.escapeHtml(v.word)}</span>
              </div>
              ${v.plural && v.plural !== '-' ? `<div class="muted">Số nhiều: <strong>${App.escapeHtml(v.plural)}</strong></div>` : ''}
              <div class="fc-meaning">${App.escapeHtml(v.meaning)}</div>
              ${v.note ? `<div class="vocab-note">💡 ${App.escapeHtml(v.note)}</div>` : ''}
              <button type="button" class="btn btn-ghost btn-xs" id="fcSpeakBack">🔊 Đọc lại</button>
            </div>
          </div>
        </div>
        <div class="pronounce-bar">
          <button type="button" class="btn btn-mic btn-sm" id="btnFcPronounce" title="Thu âm trực tiếp và để Gemini AI chấm phát âm">🎤 Luyện phát âm</button>
          <span class="muted small">Đọc to từ tiếng Đức để AI chấm khẩu hình &amp; trọng âm</span>
        </div>
        <div id="fcPronounceResult" class="pronounce-result-wrap hidden"></div>
        <div class="fc-actions">
          <button type="button" class="fc-rate-btn fc-rate-again" data-rate="again">1. Quên / Sai<span class="fc-sub">Ôn lại ngay</span></button>
          <button type="button" class="fc-rate-btn fc-rate-hard" data-rate="hard">2. Khó nhớ<span class="fc-sub">Lùi 1 chặng</span></button>
          <button type="button" class="fc-rate-btn fc-rate-good" data-rate="good">3. ${App.escapeHtml(nextPreview.shortLabel)}<span class="fc-sub">${nextPreview.isMastered ? 'Hoàn thành SRS' : `Chặng ${nextPreview.nextLevel}/4`}</span></button>
          <button type="button" class="fc-rate-btn fc-rate-master" data-rate="master">4. Đã thuộc<span class="fc-sub">Mastered</span></button>
        </div>
      </div>
    `;

    const scene = $('fcScene');
    scene.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      scene.classList.toggle('flipped');
    });
    $('fcSpeakFront').addEventListener('click', () => App.speakGerman(speakPhrase));
    $('fcSpeakBack').addEventListener('click', () => App.speakGerman(speakPhrase));
    $('btnFcPronounce').addEventListener('click', () => {
      App.handlePronounceToggle($('btnFcPronounce'), speakPhrase, $('fcPronounceResult'), 'word');
    });
    container.querySelectorAll('.fc-rate-btn').forEach((btn) => {
      btn.addEventListener('click', () => rateFlashcard(v.id, btn.dataset.rate));
    });
  }

  function rateFlashcard(vocabId, rating) {
    const item = App.appData.vocab.find((x) => x.id === vocabId);
    if (item) {
      if (rating === 'again') {
        App.resetVocabSrs(item, false);
        item.wrongCount = (item.wrongCount || 0) + 1;
      } else if (rating === 'hard') {
        App.resetVocabSrs(item, true);
      } else if (rating === 'good') {
        App.advanceVocabSrs(item);
      } else if (rating === 'master') {
        item.status = 'mastered';
        item.srsLevel = 4;
        item.hard = false;
        item.nextReview = 0;
      }
      App.recordStudyProgress(1);
      App.saveData();
      App.renderReviewVocabStats();
    }
    flashcardIndex++;
    renderFlashcard();
  }

  // --- Mode 2: Multiple Choice Quiz ---
  function initQuizMode() {
    quizStats = { correct: 0, total: 0 };
    App.$('quizScoreText').textContent = 'Đúng: 0 / 0';
    renderNextQuizQuestion();
  }

  function renderNextQuizQuestion() {
    const $ = App.$;
    if (App.stopPronunciationRecording) App.stopPronunciationRecording();
    const container = $('quizContainer');
    const pool = App.getReviewPool();
    if (!pool.length) {
      container.innerHTML = buildEmptyFilterHtml();
      return;
    }
    if (App.appData.vocab.length < 4) {
      container.innerHTML = `<div class="empty-state">Cần ít nhất 4 từ vựng trong kho để tạo trắc nghiệm 4 đáp án.</div>`;
      return;
    }
    const target = pool[Math.floor(Math.random() * pool.length)];

    const distractors = App.appData.vocab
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
        <div class="quiz-prompt">${App.escapeHtml(promptText)}</div>
        ${isDeVi ? `
          <div class="pronounce-inline-row">
            <button type="button" class="btn btn-ghost btn-xs" id="quizSpeakBtn">🔊 Nghe phát âm</button>
            <button type="button" class="btn btn-mic btn-xs" id="btnQuizPronounce">🎤 Luyện phát âm</button>
          </div>
        ` : ''}
        <div class="quiz-options">
          ${options.map((opt, idx) => `
            <button type="button" class="quiz-opt" data-opt-id="${opt.id}" data-opt-idx="${idx}">
              <span class="quiz-opt-key">${idx + 1}</span>${App.escapeHtml(isDeVi ? opt.meaning : fullGerman(opt))}
            </button>
          `).join('')}
        </div>
        <div id="quizNextArea" class="hidden" style="margin-top: 16px;">
          <div class="pronounce-inline-row" style="justify-content: center;">
            ${!isDeVi ? `<button type="button" class="btn btn-mic btn-sm" id="btnQuizPronounceAfter">🎤 Luyện phát âm</button>` : ''}
            <button type="button" class="btn btn-primary" id="btnQuizNext">Câu tiếp theo → <span class="small" style="opacity:0.8;">(Enter / Space)</span></button>
          </div>
        </div>
        <div id="quizPronounceResult" class="pronounce-result-wrap hidden"></div>
      </div>
    `;

    if (isDeVi) {
      $('quizSpeakBtn').addEventListener('click', () => App.speakGerman(fullGerman(target)));
      $('btnQuizPronounce').addEventListener('click', () => {
        App.handlePronounceToggle($('btnQuizPronounce'), fullGerman(target), $('quizPronounceResult'), 'word');
      });
    } else {
      $('btnQuizPronounceAfter').addEventListener('click', () => {
        App.handlePronounceToggle($('btnQuizPronounceAfter'), fullGerman(target), $('quizPronounceResult'), 'word');
      });
    }

    container.querySelectorAll('.quiz-opt').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosenId = btn.dataset.optId;
        const isCorrect = chosenId === target.id;
        quizStats.total++;
        if (isCorrect) {
          quizStats.correct++;
          btn.classList.add('correct');
          if (target.status !== 'mastered') {
            const adv = App.advanceVocabSrs(target);
            const nextEl = $('quizNextArea');
            if (adv && nextEl && !nextEl.querySelector('.srs-next-hint')) {
              nextEl.insertAdjacentHTML('afterbegin', `<div class="srs-next-hint muted small" style="margin-bottom:8px;">📅 Lịch ôn tiếp theo: <strong>${App.escapeHtml(adv.label)}</strong></div>`);
            }
          }
        } else {
          btn.classList.add('wrong');
          target.wrongCount = (target.wrongCount || 0) + 1;
          App.resetVocabSrs(target, false);
          const rightBtn = container.querySelector(`.quiz-opt[data-opt-id="${target.id}"]`);
          if (rightBtn) rightBtn.classList.add('correct');
        }
        App.recordStudyProgress(1);
        container.querySelectorAll('.quiz-opt').forEach((b) => (b.disabled = true));
        $('quizScoreText').textContent = `Đúng: ${quizStats.correct} / ${quizStats.total}`;
        App.saveData();
        App.renderReviewVocabStats();
        App.speakGerman(fullGerman(target));
        $('quizNextArea').classList.remove('hidden');
      });
    });

    $('btnQuizNext').addEventListener('click', renderNextQuizQuestion);
  }

  // --- Mode 3: Speed Test der / die / das ---
  App.stopSpeedTimer = () => {
    if (speedState.timerId) {
      clearInterval(speedState.timerId);
      speedState.timerId = null;
    }
    if (speedState.nextTimeoutId) {
      clearTimeout(speedState.nextTimeoutId);
      speedState.nextTimeoutId = null;
    }
    speedState.running = false;
  };

  function renderSpeedStartScreen() {
    const $ = App.$;
    const pool = App.getReviewPool();
    const container = $('speedContainer');

    if (!pool.length) {
      container.innerHTML = buildEmptyFilterHtml();
      return;
    }

    const usable = pool.filter((v) => ['der', 'die', 'das'].includes(v.article));
    if (!usable.length) {
      container.innerHTML = `<div class="empty-state">${customReviewIds ? 'Nhóm từ bạn chọn không có danh từ nào mang mạo từ <strong>der / die / das</strong> để chơi Speed Test.' : 'Tổ hợp bộ lọc hiện tại không có danh từ nào mang mạo từ <strong>der / die / das</strong> để chơi Speed Test.'}</div>`;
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
    App.stopSpeedTimer();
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
    const $ = App.$;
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
        <div class="speed-noun">${App.escapeHtml(item.word)}</div>
        <div class="speed-meaning">${App.escapeHtml(item.meaning)}</div>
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

    const fb = App.$('speedFeedback');
    const correct = picked === item.article;
    if (correct) {
      speedState.score++;
      speedState.streak++;
      if (item.status !== 'mastered') {
        App.advanceVocabSrs(item);
      }
      App.recordStudyProgress(1);
      App.saveData();
      App.renderReviewVocabStats();
      if (fb) {
        fb.style.color = 'var(--success)';
        fb.textContent = `✅ Chính xác! ${item.article} ${item.word}`;
      }
    } else {
      speedState.streak = 0;
      item.wrongCount = (item.wrongCount || 0) + 1;
      App.resetVocabSrs(item, false);
      App.recordStudyProgress(1);
      App.saveData();
      App.renderReviewVocabStats();
      if (fb) {
        fb.style.color = 'var(--danger)';
        fb.textContent = picked === null
          ? `⏱️ Hết giờ! Đáp án đúng: ${item.article} ${item.word}`
          : `❌ Sai rồi! Đáp án đúng: ${item.article} ${item.word}`;
      }
    }
    App.speakGerman(`${item.article} ${item.word}`);
    speedState.nextTimeoutId = setTimeout(() => {
      speedState.nextTimeoutId = null;
      if (speedState.running) nextSpeedWord();
    }, 850);
  }

  // ==================== SHARED HELPERS FOR WRITTEN & DICTATION ====================
  function getFullGermanPhrase(v) {
    if (['der', 'die', 'das'].includes(v.article)) return `${v.article} ${v.word}`;
    if (v.article === 'Plural') return `die ${v.word}`;
    return v.word;
  }

  function isGermanAnswerMatch(userRaw, item) {
    const u = App.normalizeGermanAnswer(userRaw);
    if (!u) return false;
    if (['der', 'die', 'das'].includes(item.article)) {
      return u === App.normalizeGermanAnswer(`${item.article} ${item.word}`);
    }
    if (item.article === 'Plural') {
      return u === App.normalizeGermanAnswer(`die ${item.word}`) || u === App.normalizeGermanAnswer(item.word);
    }
    return u === App.normalizeGermanAnswer(item.word);
  }

  function isVietnameseAnswerMatch(userRaw, item) {
    const u = App.normalizeGermanAnswer(userRaw);
    if (!u) return false;
    const full = App.normalizeGermanAnswer(item.meaning);
    if (u === full) return true;
    const variants = item.meaning.split(/[\/,;]+/).map((s) => App.normalizeGermanAnswer(s)).filter(Boolean);
    return variants.includes(u);
  }

  function buildLetterHint(phrase) {
    return phrase.split(/\s+/).map((word) => {
      const chars = Array.from(word);
      if (chars.length <= 1) return chars[0] || '';
      return chars[0] + ' ' + chars.slice(1).map(() => '_').join(' ');
    }).join('   ');
  }

  function renderSessionSummary(containerId, title, state, onRestart) {
    const pct = state.answered ? Math.round((state.correct / state.answered) * 100) : 0;
    const container = App.$(containerId);
    container.innerHTML = `
      <div class="session-summary-card">
        <h3>🏁 ${App.escapeHtml(title)}</h3>
        <div class="summary-grid">
          <div class="summary-box">
            <div class="stat-label">Đã làm</div>
            <div class="stat-value">${state.answered}</div>
          </div>
          <div class="summary-box stat-success">
            <div class="stat-label">Số câu đúng</div>
            <div class="stat-value">${state.correct}</div>
          </div>
          <div class="summary-box stat-info">
            <div class="stat-label">Chính xác</div>
            <div class="stat-value">${pct}%</div>
          </div>
        </div>
        <button type="button" class="btn btn-primary" id="${containerId}_restart">🔄 Bắt đầu phiên mới</button>
      </div>
    `;
    App.$(`${containerId}_restart`).addEventListener('click', onRestart);
  }

  // --- Mode 4: Written (Tự luận) ---
  function initWrittenMode() {
    const pool = App.getReviewPool();
    writtenState = {
      queue: [...pool].sort(() => Math.random() - 0.5),
      index: 0,
      answered: 0,
      correct: 0,
      checked: false,
      lastCorrect: false,
      prevStatus: 'new',
      ended: false
    };
    renderWrittenQuestion();
  }

  function updateWrittenProgress() {
    const total = writtenState.queue.length;
    const currentNum = total ? Math.min(writtenState.index + 1, total) : 0;
    App.$('writtenProgressText').textContent = `Câu ${currentNum} / ${total} • Đúng: ${writtenState.correct}`;
  }

  function renderWrittenQuestion() {
    const $ = App.$;
    if (App.stopPronunciationRecording) App.stopPronunciationRecording();
    const container = $('writtenContainer');
    updateWrittenProgress();

    if (!writtenState.queue.length) {
      container.innerHTML = buildEmptyFilterHtml();
      return;
    }

    if (writtenState.ended || writtenState.index >= writtenState.queue.length) {
      writtenState.ended = true;
      renderSessionSummary('writtenContainer', 'Tổng kết phiên Tự luận', writtenState, initWrittenMode);
      return;
    }

    const item = writtenState.queue[writtenState.index];
    writtenState.checked = false;
    writtenState.lastCorrect = false;

    const isViDe = writtenDirection === 'vi-de';
    const fullDe = getFullGermanPhrase(item);
    const promptText = isViDe ? item.meaning : fullDe;
    const placeholder = isViDe
      ? (['der', 'die', 'das'].includes(item.article) ? 'Nhập mạo từ + từ tiếng Đức (VD: der Apfel)...' : 'Nhập từ tiếng Đức...')
      : 'Nhập nghĩa tiếng Việt...';

    const writtenLevel = App.normalizeLevel(item.level, '');
    container.innerHTML = `
      <div class="written-card">
        <div class="written-meta-row">
          <span class="meta-tag ${App.getWordTypeClass(item.type)}">${App.escapeHtml(item.type)}</span>
          ${item.einheit ? `<span class="tag-einheit">${App.escapeHtml(item.einheit)}</span>` : ''}
          ${writtenLevel ? `<span class="meta-tag ${App.getLevelColorClass(writtenLevel)}">${App.escapeHtml(writtenLevel)}</span>` : ''}
          ${item.topic ? `<span class="meta-tag ${App.getTopicColorClass(item.topic)}">${App.escapeHtml(item.topic)}</span>` : ''}
        </div>
        <div class="written-prompt">${App.escapeHtml(promptText)}</div>
        ${!isViDe ? `
          <div class="pronounce-inline-row">
            <button type="button" class="btn btn-ghost btn-xs" id="writtenSpeakPrompt">🔊 Nghe phát âm (de-DE)</button>
            <button type="button" class="btn btn-mic btn-xs" id="btnWrittenPronouncePrompt">🎤 Luyện phát âm</button>
          </div>
        ` : ''}

        <div class="written-input-wrap">
          <input type="text" id="writtenInput" class="written-input" placeholder="${App.escapeHtml(placeholder)}" autocomplete="off" spellcheck="false" />
          ${isViDe ? `
            <div class="written-tools-row">
              <label class="switch-label">
                <input type="checkbox" id="toggleWrittenAutoUmlaut" ${writtenAutoUmlaut ? 'checked' : ''} />
                <span>Tự chuyển ae/oe/ue/ss</span>
              </label>
              <div class="umlaut-bar" id="writtenUmlautBar">
                <button type="button" data-char="ä">ä</button>
                <button type="button" data-char="ö">ö</button>
                <button type="button" data-char="ü">ü</button>
                <button type="button" data-char="ß">ß</button>
              </div>
            </div>
          ` : ''}
        </div>

        <div class="written-actions" id="writtenActions">
          <button type="button" class="btn btn-primary" id="btnWrittenCheck">✅ Kiểm tra (Enter)</button>
          <button type="button" class="btn btn-ghost" id="btnWrittenSkip">⏭️ Bỏ qua</button>
        </div>
        <div id="writtenFeedback" class="written-feedback hidden"></div>
        <div id="writtenPronounceResult" class="pronounce-result-wrap hidden"></div>
      </div>
    `;

    const inp = $('writtenInput');
    inp.focus();

    if (!isViDe) {
      $('writtenSpeakPrompt').addEventListener('click', () => App.speakGerman(fullDe));
      $('btnWrittenPronouncePrompt').addEventListener('click', () => {
        App.handlePronounceToggle($('btnWrittenPronouncePrompt'), fullDe, $('writtenPronounceResult'), 'word');
      });
    } else {
      $('toggleWrittenAutoUmlaut').addEventListener('change', (e) => {
        writtenAutoUmlaut = e.target.checked;
      });
      $('writtenUmlautBar').addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-char]');
        if (!btn || inp.readOnly) return;
        App.insertCharAtCursor(inp, btn.dataset.char);
      });
      inp.addEventListener('input', () => {
        if (!inp.readOnly) App.applyAutoUmlaut(inp, writtenAutoUmlaut);
      });
    }

    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!writtenState.checked) checkWrittenAnswer();
        else nextWrittenQuestion();
      }
    });

    $('btnWrittenCheck').addEventListener('click', checkWrittenAnswer);
    $('btnWrittenSkip').addEventListener('click', skipWrittenQuestion);
  }

  function checkWrittenAnswer() {
    if (writtenState.checked) return;
    const $ = App.$;
    const item = writtenState.queue[writtenState.index];
    const inp = $('writtenInput');
    const userAns = inp.value.trim();
    if (!userAns) {
      App.toast('Hãy nhập đáp án trước khi kiểm tra.', 'warn');
      inp.focus();
      return;
    }

    const isViDe = writtenDirection === 'vi-de';
    const isCorrect = isViDe ? isGermanAnswerMatch(userAns, item) : isVietnameseAnswerMatch(userAns, item);
    const fullDe = getFullGermanPhrase(item);

    writtenState.checked = true;
    writtenState.lastCorrect = isCorrect;
    writtenState.answered++;
    writtenState.prevStatus = item.status;
    writtenState.prevSrsLevel = Number(item.srsLevel || 0);

    inp.readOnly = true;
    inp.classList.add(isCorrect ? 'is-correct' : 'is-wrong');

    let srsInfoLabel = '';
    if (isCorrect) {
      writtenState.correct++;
      if (item.status !== 'mastered') {
        const adv = App.advanceVocabSrs(item);
        if (adv) srsInfoLabel = adv.label;
      }
    } else {
      item.wrongCount = (item.wrongCount || 0) + 1;
      App.resetVocabSrs(item, false);
    }

    App.recordStudyProgress(1);
    App.saveData();
    App.renderReviewVocabStats();
    updateWrittenProgress();
    App.speakGerman(fullDe);

    const ac = App.articleClass(item.article);
    const artBadge = item.article ? `<span class="art-pill art-${ac}">${App.escapeHtml(item.article)}</span> ` : '';
    const fb = $('writtenFeedback');
    fb.classList.remove('hidden', 'ok', 'err');
    fb.classList.add(isCorrect ? 'ok' : 'err');
    fb.innerHTML = `
      <div style="font-weight: 700; margin-bottom: 6px; color: ${isCorrect ? 'var(--success)' : 'var(--danger)'};">
        ${isCorrect ? '✅ Chính xác!' : '❌ Chưa chính xác!'}
      </div>
      <div>
        <strong>Đáp án chuẩn:</strong> ${artBadge}<strong>${App.escapeHtml(item.word)}</strong>
        ${item.plural && item.plural !== '-' ? `<span class="muted"> (Pl.: ${App.escapeHtml(item.plural)})</span>` : ''}
        — ${App.escapeHtml(item.meaning)}
      </div>
      ${srsInfoLabel ? `<div class="muted small" style="margin-top: 4px;">📅 Lịch ôn tiếp theo: <strong>${App.escapeHtml(srsInfoLabel)}</strong></div>` : ''}
      ${item.note ? `<div class="muted small" style="margin-top: 4px;">💡 ${App.escapeHtml(item.note)}</div>` : ''}
    `;

    const actions = $('writtenActions');
    actions.innerHTML = `
      ${!isCorrect ? `<button type="button" class="btn btn-override-correct" id="btnWrittenOverride">✅ Tôi làm đúng</button>` : ''}
      ${isViDe ? `<button type="button" class="btn btn-mic btn-sm" id="btnWrittenPronounceAfter">🎤 Luyện phát âm</button>` : ''}
      <button type="button" class="btn btn-primary" id="btnWrittenNext">Câu tiếp theo → (Enter)</button>
    `;

    if (isViDe) {
      $('btnWrittenPronounceAfter').addEventListener('click', () => {
        App.handlePronounceToggle($('btnWrittenPronounceAfter'), fullDe, $('writtenPronounceResult'), 'word');
      });
    }

    if (!isCorrect) {
      $('btnWrittenOverride').addEventListener('click', () => {
        writtenState.correct++;
        item.wrongCount = Math.max(0, (item.wrongCount || 0) - 1);
        item.srsLevel = writtenState.prevSrsLevel || 0;
        if (writtenState.prevStatus === 'mastered') {
          item.status = 'mastered';
          item.srsLevel = 4;
          item.nextReview = 0;
        } else {
          item.status = writtenState.prevStatus;
          App.advanceVocabSrs(item);
        }
        App.saveData();
        App.renderReviewVocabStats();
        App.toast('Đã ghi nhận câu này là ĐÚNG!', 'success');
        nextWrittenQuestion();
      });
    }
    $('btnWrittenNext').addEventListener('click', nextWrittenQuestion);
  }

  function skipWrittenQuestion() {
    if (writtenState.checked) return;
    nextWrittenQuestion();
  }

  function nextWrittenQuestion() {
    writtenState.index++;
    renderWrittenQuestion();
  }

  // --- Mode 5: Dictation (Nghe điền) ---
  function initDictationMode() {
    const pool = App.getReviewPool();
    dictationState = {
      queue: [...pool].sort(() => Math.random() - 0.5),
      index: 0,
      answered: 0,
      correct: 0,
      checked: false,
      lastCorrect: false,
      prevStatus: 'new',
      ended: false
    };
    renderDictationQuestion();
  }

  function updateDictationProgress() {
    const total = dictationState.queue.length;
    const currentNum = total ? Math.min(dictationState.index + 1, total) : 0;
    App.$('dictationProgressText').textContent = `Câu ${currentNum} / ${total} • Đúng: ${dictationState.correct}`;
  }

  function renderDictationQuestion() {
    const $ = App.$;
    if (App.stopPronunciationRecording) App.stopPronunciationRecording();
    const container = $('dictationContainer');
    updateDictationProgress();

    if (!dictationState.queue.length) {
      container.innerHTML = buildEmptyFilterHtml();
      return;
    }

    if (dictationState.ended || dictationState.index >= dictationState.queue.length) {
      dictationState.ended = true;
      renderSessionSummary('dictationContainer', 'Tổng kết phiên Nghe điền', dictationState, initDictationMode);
      return;
    }

    const item = dictationState.queue[dictationState.index];
    dictationState.checked = false;
    dictationState.lastCorrect = false;
    const fullDe = getFullGermanPhrase(item);

    const dictLevel = App.normalizeLevel(item.level, '');
    container.innerHTML = `
      <div class="written-card">
        <div class="written-meta-row">
          <span class="meta-tag ${App.getWordTypeClass(item.type)}">${App.escapeHtml(item.type)}</span>
          ${item.einheit ? `<span class="tag-einheit">${App.escapeHtml(item.einheit)}</span>` : ''}
          ${dictLevel ? `<span class="meta-tag ${App.getLevelColorClass(dictLevel)}">${App.escapeHtml(dictLevel)}</span>` : ''}
          <span class="meta-tag">🎧 Nghe &amp; gõ tiếng Đức</span>
        </div>

        <div class="dictation-audio-btns">
          <button type="button" class="btn btn-primary" id="btnDictReplay">🔊 Nghe lại <span class="small" style="opacity:0.85;">(Shift)</span></button>
          <button type="button" class="btn btn-secondary" id="btnDictSlow">🐢 Nghe chậm</button>
          <button type="button" class="btn btn-ghost" id="btnDictHint">💡 Gợi ý</button>
        </div>

        <div id="dictationHintBox" class="dictation-hint-box hidden">
          <div>Nghĩa: <strong>${App.escapeHtml(item.meaning)}</strong></div>
          <div class="dictation-mask">${App.escapeHtml(buildLetterHint(fullDe))}</div>
        </div>

        <div class="written-input-wrap">
          <input type="text" id="dictationInput" class="written-input" placeholder="${['der', 'die', 'das'].includes(item.article) ? 'Gõ mạo từ + từ tiếng Đức (VD: der Apfel)...' : 'Gõ từ tiếng Đức bạn nghe được...'}" autocomplete="off" spellcheck="false" />
          <div class="written-tools-row">
            <label class="switch-label">
              <input type="checkbox" id="toggleDictationAutoUmlaut" ${dictationAutoUmlaut ? 'checked' : ''} />
              <span>Tự chuyển ae/oe/ue/ss</span>
            </label>
            <div class="umlaut-bar" id="dictationUmlautBar">
              <button type="button" data-char="ä">ä</button>
              <button type="button" data-char="ö">ö</button>
              <button type="button" data-char="ü">ü</button>
              <button type="button" data-char="ß">ß</button>
            </div>
          </div>
        </div>

        <div class="written-actions" id="dictationActions">
          <button type="button" class="btn btn-primary" id="btnDictCheck">✅ Kiểm tra (Enter)</button>
        </div>
        <div id="dictationFeedback" class="written-feedback hidden"></div>
        <div id="dictationPronounceResult" class="pronounce-result-wrap hidden"></div>
      </div>
    `;

    const inp = $('dictationInput');
    inp.focus();

    // Auto-speak German word immediately
    App.speakGerman(fullDe, 0.92);

    $('btnDictReplay').addEventListener('click', () => {
      App.speakGerman(fullDe, 0.92);
      inp.focus();
    });
    $('btnDictSlow').addEventListener('click', () => {
      App.speakGerman(fullDe, 0.65);
      inp.focus();
    });
    $('btnDictHint').addEventListener('click', () => {
      $('dictationHintBox').classList.toggle('hidden');
      inp.focus();
    });

    $('toggleDictationAutoUmlaut').addEventListener('change', (e) => {
      dictationAutoUmlaut = e.target.checked;
    });
    $('dictationUmlautBar').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-char]');
      if (!btn || inp.readOnly) return;
      App.insertCharAtCursor(inp, btn.dataset.char);
    });
    inp.addEventListener('input', () => {
      if (!inp.readOnly) App.applyAutoUmlaut(inp, dictationAutoUmlaut);
    });

    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Shift') {
        dictationShiftStandalone = true;
      } else {
        dictationShiftStandalone = false;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!dictationState.checked) checkDictationAnswer();
        else nextDictationQuestion();
      }
    });
    inp.addEventListener('keyup', (e) => {
      if (e.key === 'Shift' && dictationShiftStandalone) {
        dictationShiftStandalone = false;
        App.speakGerman(fullDe, 0.92);
      }
    });

    $('btnDictCheck').addEventListener('click', checkDictationAnswer);
  }

  function checkDictationAnswer() {
    if (dictationState.checked) return;
    const $ = App.$;
    const item = dictationState.queue[dictationState.index];
    const inp = $('dictationInput');
    const userAns = inp.value.trim();
    if (!userAns) {
      App.toast('Hãy nhập từ bạn nghe được trước khi kiểm tra.', 'warn');
      inp.focus();
      return;
    }

    const isCorrect = isGermanAnswerMatch(userAns, item);
    dictationState.checked = true;
    dictationState.lastCorrect = isCorrect;
    dictationState.answered++;
    dictationState.prevStatus = item.status;
    dictationState.prevSrsLevel = Number(item.srsLevel || 0);

    inp.readOnly = true;
    inp.classList.add(isCorrect ? 'is-correct' : 'is-wrong');

    let srsInfoLabel = '';
    if (isCorrect) {
      dictationState.correct++;
      if (item.status !== 'mastered') {
        const adv = App.advanceVocabSrs(item);
        if (adv) srsInfoLabel = adv.label;
      }
    } else {
      item.wrongCount = (item.wrongCount || 0) + 1;
      App.resetVocabSrs(item, false);
    }

    App.recordStudyProgress(1);
    App.saveData();
    App.renderReviewVocabStats();
    updateDictationProgress();

    const ac = App.articleClass(item.article);
    const artBadge = item.article ? `<span class="art-pill art-${ac}">${App.escapeHtml(item.article)}</span> ` : '';
    const fb = $('dictationFeedback');
    fb.classList.remove('hidden', 'ok', 'err');
    fb.classList.add(isCorrect ? 'ok' : 'err');
    fb.innerHTML = `
      <div style="font-weight: 700; margin-bottom: 6px; color: ${isCorrect ? 'var(--success)' : 'var(--danger)'};">
        ${isCorrect ? '✅ Nghe & viết chính xác!' : '❌ Chưa chính xác!'}
      </div>
      <div>
        ${artBadge}<strong>${App.escapeHtml(item.word)}</strong>
        ${item.plural && item.plural !== '-' ? `<span class="muted"> (Pl.: ${App.escapeHtml(item.plural)})</span>` : ''}
        — ${App.escapeHtml(item.meaning)}
      </div>
      ${srsInfoLabel ? `<div class="muted small" style="margin-top: 4px;">📅 Lịch ôn tiếp theo: <strong>${App.escapeHtml(srsInfoLabel)}</strong></div>` : ''}
      ${item.note ? `<div class="muted small" style="margin-top: 4px;">💡 ${App.escapeHtml(item.note)}</div>` : ''}
    `;

    const actions = $('dictationActions');
    actions.innerHTML = `
      ${!isCorrect ? `<button type="button" class="btn btn-override-correct" id="btnDictOverride">✅ Tôi làm đúng</button>` : ''}
      <button type="button" class="btn btn-mic btn-sm" id="btnDictPronounce">🎤 Luyện phát âm</button>
      <button type="button" class="btn btn-primary" id="btnDictNext">Câu tiếp theo → (Enter)</button>
    `;

    const fullDe = getFullGermanPhrase(item);
    $('btnDictPronounce').addEventListener('click', () => {
      App.handlePronounceToggle($('btnDictPronounce'), fullDe, $('dictationPronounceResult'), 'word');
    });

    if (!isCorrect) {
      $('btnDictOverride').addEventListener('click', () => {
        dictationState.correct++;
        item.wrongCount = Math.max(0, (item.wrongCount || 0) - 1);
        item.srsLevel = dictationState.prevSrsLevel || 0;
        if (dictationState.prevStatus === 'mastered') {
          item.status = 'mastered';
          item.srsLevel = 4;
          item.nextReview = 0;
        } else {
          item.status = dictationState.prevStatus;
          App.advanceVocabSrs(item);
        }
        App.saveData();
        App.renderReviewVocabStats();
        App.toast('Đã ghi nhận câu này là ĐÚNG!', 'success');
        nextDictationQuestion();
      });
    }
    $('btnDictNext').addEventListener('click', nextDictationQuestion);
  }

  function nextDictationQuestion() {
    dictationState.index++;
    renderDictationQuestion();
  }

  // Called by global keydown handler in main.js
  App.handleReviewKeydown = (e) => {
    const $ = App.$;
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
    } else if (activeReviewMode === 'written' && !writtenState.ended) {
      if (e.key === 'Enter' && writtenState.checked) {
        e.preventDefault();
        nextWrittenQuestion();
      }
    } else if (activeReviewMode === 'dictation' && !dictationState.ended) {
      if (e.key === 'Enter' && dictationState.checked) {
        e.preventDefault();
        nextDictationQuestion();
      }
    }
  };

  // ==================== REVIEW EVENTS ====================
  App.bindReviewEvents = () => {
    const $ = App.$;

    $('reviewModeTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      activeReviewMode = btn.dataset.mode;
      $('reviewModeTabs').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      ['flashcard', 'quiz', 'speed', 'written', 'dictation'].forEach((m) => {
        $(`review-mode-${m}`).classList.toggle('hidden', m !== activeReviewMode);
      });
      App.initActiveReviewMode();
    });

    ['reviewScopeFilter', 'reviewEinheitFilter', 'reviewTopicFilter', 'reviewTypeFilter', 'reviewLevelFilter'].forEach((id) => {
      if ($(id)) $(id).addEventListener('change', App.initActiveReviewMode);
    });

    $('quizDirectionToggle').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      quizDirection = btn.dataset.dir;
      $('quizDirectionToggle').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      initQuizMode();
    });

    $('writtenDirectionToggle').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      writtenDirection = btn.dataset.dir;
      $('writtenDirectionToggle').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      initWrittenMode();
    });

    $('btnExitWritten').addEventListener('click', () => {
      if (!writtenState.queue.length || writtenState.ended) return;
      writtenState.ended = true;
      renderSessionSummary('writtenContainer', 'Tổng kết phiên Tự luận', writtenState, initWrittenMode);
    });

    $('btnExitDictation').addEventListener('click', () => {
      if (!dictationState.queue.length || dictationState.ended) return;
      dictationState.ended = true;
      renderSessionSummary('dictationContainer', 'Tổng kết phiên Nghe điền', dictationState, initDictationMode);
    });

    $('btnExitCustomReview').addEventListener('click', () => {
      App.setCustomReviewIds(null);
      App.initActiveReviewMode();
      App.toast('Đã thoát chế độ ôn nhóm từ tự chọn.', 'info');
    });

    const btnSaveGoal = $('btnSaveDailyGoal');
    if (btnSaveGoal) {
      btnSaveGoal.addEventListener('click', () => {
        const val = parseInt($('inputDailyGoal').value, 10);
        if (Number.isNaN(val) || val < 1 || val > 500) {
          App.toast('Mục tiêu ngày cần từ 1 đến 500 từ.', 'warn');
          return;
        }
        App.appData.stats = App.normalizeStats(App.appData.stats);
        App.appData.stats.dailyGoal = val;
        App.saveData();
        App.renderDailyStatsUI();
        App.toast(`Đã cập nhật mục tiêu ngày: ${val} từ/ngày!`, 'success');
      });
    }
  };
})();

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

  App.getReviewPool = () => {
    const $ = App.$;
    const scope = $('reviewScopeFilter').value;
    const einheit = $('reviewEinheitFilter').value;
    return App.appData.vocab.filter((v) => {
      if (einheit && v.einheit !== einheit) return false;
      if (scope === 'due') return App.isVocabDue(v);
      if (scope === 'wrong') return v.wrongCount > 0;
      if (scope === 'hard') return v.hard;
      return true;
    });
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
  };

  App.initActiveReviewMode = () => {
    App.renderReviewVocabStats();
    App.stopSpeedTimer();
    if (activeReviewMode === 'flashcard') initFlashcardMode();
    else if (activeReviewMode === 'quiz') initQuizMode();
    else if (activeReviewMode === 'speed') renderSpeedStartScreen();
  };

  // --- Mode 1: Flashcard ---
  function initFlashcardMode() {
    flashcardQueue = [...App.getReviewPool()].sort(() => Math.random() - 0.5);
    flashcardIndex = 0;
    renderFlashcard();
  }

  function renderFlashcard() {
    const $ = App.$;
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
    const ac = App.articleClass(v.article);
    const speakPhrase = (v.article && v.article !== 'Plural' ? `${v.article} ` : '') + v.word;
    const artBadge = v.article ? `<span class="art-pill art-${ac}">${App.escapeHtml(v.article)}</span>` : '';

    container.innerHTML = `
      <div class="flashcard-wrap">
        <div class="flashcard-counter">
          <span>Thẻ ${flashcardIndex + 1} / ${flashcardQueue.length}</span>
          <span>${App.escapeHtml(v.einheit)} • ${App.escapeHtml(v.topic)}</span>
        </div>
        <div class="flashcard-scene" id="fcScene">
          <div class="flashcard-inner">
            <div class="flashcard-face flashcard-front">
              <span class="meta-tag">${App.escapeHtml(v.type)}</span>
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
    $('fcSpeakFront').addEventListener('click', () => App.speakGerman(speakPhrase));
    $('fcSpeakBack').addEventListener('click', () => App.speakGerman(speakPhrase));
    container.querySelectorAll('.fc-rate-btn').forEach((btn) => {
      btn.addEventListener('click', () => rateFlashcard(v.id, btn.dataset.rate));
    });
  }

  function rateFlashcard(vocabId, rating) {
    const item = App.appData.vocab.find((x) => x.id === vocabId);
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
        item.nextReview = Date.now() + App.TWO_DAYS_MS;
      } else if (rating === 'master') {
        item.status = 'mastered';
        item.hard = false;
        item.nextReview = 0;
      }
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
    const container = $('quizContainer');
    const pool = App.getReviewPool();
    if (App.appData.vocab.length < 4) {
      container.innerHTML = `<div class="empty-state">Cần ít nhất 4 từ vựng trong kho để tạo trắc nghiệm 4 đáp án.</div>`;
      return;
    }
    const sourcePool = pool.length ? pool : App.appData.vocab;
    const target = sourcePool[Math.floor(Math.random() * sourcePool.length)];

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
        ${isDeVi ? `<button type="button" class="btn btn-ghost btn-xs" id="quizSpeakBtn">🔊 Nghe phát âm</button>` : ''}
        <div class="quiz-options">
          ${options.map((opt, idx) => `
            <button type="button" class="quiz-opt" data-opt-id="${opt.id}" data-opt-idx="${idx}">
              <span class="quiz-opt-key">${idx + 1}</span>${App.escapeHtml(isDeVi ? opt.meaning : fullGerman(opt))}
            </button>
          `).join('')}
        </div>
        <div id="quizNextArea" class="hidden" style="margin-top: 16px;">
          <button type="button" class="btn btn-primary" id="btnQuizNext">Câu tiếp theo → <span class="small" style="opacity:0.8;">(Enter / Space)</span></button>
        </div>
      </div>
    `;

    if (isDeVi) {
      $('quizSpeakBtn').addEventListener('click', () => App.speakGerman(fullGerman(target)));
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
            target.nextReview = Date.now() + App.TWO_DAYS_MS;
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
    const nouns = App.getReviewPool().filter((v) => ['der', 'die', 'das'].includes(v.article));
    const fallbackNouns = App.appData.vocab.filter((v) => ['der', 'die', 'das'].includes(v.article));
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
      if (fb) {
        fb.style.color = 'var(--success)';
        fb.textContent = `✅ Chính xác! ${item.article} ${item.word}`;
      }
    } else {
      speedState.streak = 0;
      item.wrongCount = (item.wrongCount || 0) + 1;
      item.status = 'due';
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
      ['flashcard', 'quiz', 'speed'].forEach((m) => {
        $(`review-mode-${m}`).classList.toggle('hidden', m !== activeReviewMode);
      });
      App.initActiveReviewMode();
    });

    $('reviewScopeFilter').addEventListener('change', App.initActiveReviewMode);
    $('reviewEinheitFilter').addEventListener('change', App.initActiveReviewMode);

    $('quizDirectionToggle').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      quizDirection = btn.dataset.dir;
      $('quizDirectionToggle').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      initQuizMode();
    });
  };
})();

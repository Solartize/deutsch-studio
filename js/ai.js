/**
 * Deutsch Studio - Das Leben A1-A2
 * Module: ai.js
 * Hỗ trợ Google AI Studio (Gemini 3.5 Flash-Lite / Gemini 3.8 Flash) và OpenRouter
 * với cơ chế tự động dự phòng (fallback) 2 chiều & xử lý JSON an toàn.
 */

(function () {
  'use strict';

  const App = (window.DeutschApp = window.DeutschApp || {});

  const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
  const GEMINI_MODELS = {
    fast: 'gemini-3.5-flash-lite',
    accurate: 'gemini-3.8-flash'
  };

  const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
  const OPENROUTER_MODELS = [
    'openrouter/free',
    'mistralai/mistral-small-3.1-24b-instruct:free',
    'meta-llama/llama-3.3-70b-instruct:free'
  ];

  const OPENROUTER_FALLBACK_TIMEOUT_MS = 6000;
  const GEMINI_TIMEOUT_MS = 25000;

  App.lastAiUsed = { provider: '', model: '' };

  // ==================== PRONUNCIATION RECORDER & GEMINI AUDIO ====================
  const pronState = {
    mediaRecorder: null,
    stream: null,
    chunks: [],
    activeBtn: null,
    activeBtnOriginalHtml: '',
    activeResultEl: null,
    activeTargetText: '',
    activeContextType: 'word',
    autoStopTimer: null,
    cancelled: false
  };

  const activeAudioUrls = new WeakMap();

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        if (commaIdx === -1) {
          reject(new Error('Không thể chuyển đổi file ghi âm sang Base64.'));
          return;
        }
        resolve(result.slice(commaIdx + 1));
      };
      reader.onerror = () => reject(new Error('Lỗi khi đọc dữ liệu âm thanh ghi âm.'));
      reader.readAsDataURL(blob);
    });
  }

  function pickSupportedAudioMimeType() {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return '';
    }
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4'
    ];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return '';
  }

  function releasePronunciationStream() {
    if (pronState.autoStopTimer) {
      clearTimeout(pronState.autoStopTimer);
      pronState.autoStopTimer = null;
    }
    if (pronState.stream) {
      pronState.stream.getTracks().forEach((t) => {
        try { t.stop(); } catch (_) {}
      });
      pronState.stream = null;
    }
  }

  function restorePronounceButton(btn, originalHtml) {
    if (!btn) return;
    btn.classList.remove('is-recording', 'is-evaluating');
    btn.disabled = false;
    if (originalHtml) btn.innerHTML = originalHtml;
  }

  App.stopPronunciationRecording = () => {
    pronState.cancelled = true;
    const prevBtn = pronState.activeBtn;
    const prevHtml = pronState.activeBtnOriginalHtml;
    if (pronState.mediaRecorder && pronState.mediaRecorder.state !== 'inactive') {
      try {
        pronState.mediaRecorder.stop();
      } catch (_) {}
    }
    releasePronunciationStream();
    restorePronounceButton(prevBtn, prevHtml);
    pronState.mediaRecorder = null;
    pronState.chunks = [];
    pronState.activeBtn = null;
    pronState.activeBtnOriginalHtml = '';
    pronState.activeResultEl = null;
    pronState.activeTargetText = '';
  };

  App.evaluateGermanPronunciation = async (audioBlob, targetText, contextType = 'word') => {
    const hasBackend = Boolean(App.hasBackendConfig && App.hasBackendConfig());
    const apiKey = (App.settings.geminiApiKey || '').trim();
    if (!hasBackend && !apiKey) {
      App.openModal('modalApi');
      throw new Error('Vui lòng cấu hình Backend (Cloud Run) trong mục Đồng bộ hoặc nhập Google AI Studio (Gemini) API Key để chấm phát âm.');
    }

    const base64Audio = await blobToBase64(audioBlob);
    const rawMime = (audioBlob && audioBlob.type) ? audioBlob.type : 'audio/webm';
    const cleanMimeType = rawMime.split(';')[0].trim() || 'audio/webm';
    const model = GEMINI_MODELS.fast; // gemini-3.5-flash-lite

    const targetLabel = contextType === 'sentence' ? 'Câu tiếng Đức mẫu' : 'Từ/cụm từ tiếng Đức mẫu';
    const systemContent = 'Bạn là giáo viên luyện phát âm tiếng Đức chuẩn (Hochdeutsch, giáo trình Das Leben A1-A2) dạy cho học viên Việt Nam. Hãy nghe trực tiếp file âm thanh người dùng đọc, đánh giá trung thực, chính xác và chỉ trả về đúng JSON hợp lệ, không thêm chữ ngoài JSON.';
    const prompt = `${targetLabel}: "${targetText}"

Hãy lắng nghe kỹ file âm thanh đính kèm (giọng đọc của học viên) và chấm điểm phát âm tiếng Đức so với mẫu trên.
Lưu ý kiểm tra kỹ:
- Trọng âm từ (Wortakzent) và ngữ điệu tự nhiên.
- Các âm người Việt hay đọc sai trong tiếng Đức: nguyên âm biến âm (ä, ö, ü), âm "ch" (ich-Laut mềm vs ach-Laut khàn), âm "r" (âm r rung lưỡi gà/âm r cuối từ thành -a nhẹ), phụ âm cuối từ (Auslautverhärtung: b/d/g cuối từ, -t, -st, -ts), nguyên âm dài/ngắn, âm "sp/st/sch/z/eu/ei/ie".
- Nếu âm thanh quá nhỏ, im lặng hoặc không nghe rõ tiếng Đức, hãy chấm điểm thấp (0-20) và nêu rõ lý do.

Trả về duy nhất 1 object JSON theo cấu trúc:
{
  "score": 0 đến 100 (số nguyên),
  "summary": "Nhận xét tổng quan ngắn gọn 1 câu bằng tiếng Việt",
  "naturalnessAndStress": "Đánh giá độ tự nhiên, nhịp điệu và trọng âm từ (Wortakzent) bằng tiếng Việt",
  "mispronouncedSounds": [
    {
      "sound": "Âm hoặc từ đọc chưa chuẩn (VD: 'ü trong frühstücken', 'ch trong ich', 'âm cuối -t')",
      "issue": "Mô tả ngắn gọn lỗi nghe được bằng tiếng Việt"
    }
  ],
  "tips": [
    "Mẹo chỉnh khẩu hình/lưỡi cụ thể, dễ làm theo bằng tiếng Việt"
  ]
}`;

    const requestBody = {
      systemInstruction: {
        parts: [{ text: systemContent }]
      },
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: cleanMimeType,
                data: base64Audio
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 900,
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: 'minimal' }
      }
    };

    let text = '';
    let backendErr = null;
    if (hasBackend) {
      try {
        text = await callBackendGeminiProxy({ model, ...requestBody });
      } catch (err) {
        backendErr = err;
        if (err.isAuthError) {
          App.toast(
            apiKey
              ? 'Sai mã PIN Backend! Đang chuyển sang Gemini API Key dự phòng.'
              : 'Sai mã PIN cá nhân! Vui lòng kiểm tra lại trong mục Đồng bộ.',
            apiKey ? 'warn' : 'error'
          );
        }
        if (!apiKey) {
          throw err;
        }
        console.warn('Cloud Run Proxy chấm phát âm lỗi, chuyển sang Gemini trực tiếp:', err.message);
      }
    }

    if (!text) {
      try {
        const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await App.fetchWithTimeout(
          url,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody)
          },
          GEMINI_TIMEOUT_MS
        );

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          const msg = errData?.error?.message || `HTTP ${res.status}`;
          const err = new Error(`[Gemini/${model}] ${msg}`);
          err.status = res.status;
          throw err;
        }

        const data = await res.json();
        text = extractGeminiResponseText(data);
        if (!text) {
          const reason = data?.candidates?.[0]?.finishReason || 'Không có nội dung';
          throw new Error(`[Gemini/${model}] Không trả về kết quả chấm phát âm (${reason}).`);
        }
        App.lastAiUsed = { provider: 'Google AI Studio', model };
      } catch (directErr) {
        if (backendErr) {
          throw new Error(`Cloud Run Proxy lỗi (${backendErr.message}) và Gemini trực tiếp cũng lỗi (${directErr.message}).`);
        }
        throw directErr;
      }
    }
    const parsed = App.extractJsonFromText(text);
    const obj = Array.isArray(parsed) ? parsed[0] : parsed;
    if (!obj || typeof obj !== 'object') {
      throw new Error('Phản hồi chấm phát âm không đúng định dạng JSON.');
    }

    const rawScore = Number(obj.score);
    const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 0;
    const rawSounds = Array.isArray(obj.mispronouncedSounds) ? obj.mispronouncedSounds : [];
    const mispronouncedSounds = rawSounds
      .map((item) => {
        if (typeof item === 'string' && item.trim()) {
          return { sound: 'Âm cần chỉnh', issue: item.trim() };
        }
        if (item && typeof item === 'object') {
          const sound = String(item.sound || item.phoneme || item.word || '').trim();
          const issue = String(item.issue || item.detail || item.description || '').trim();
          if (sound || issue) return { sound: sound || 'Âm cần chỉnh', issue };
        }
        return null;
      })
      .filter(Boolean);

    const tips = Array.isArray(obj.tips)
      ? obj.tips.map((t) => String(t || '').trim()).filter(Boolean)
      : (typeof obj.tips === 'string' && obj.tips.trim() ? [obj.tips.trim()] : []);

    return {
      score,
      summary: String(obj.summary || '').trim(),
      naturalnessAndStress: String(obj.naturalnessAndStress || obj.wortakzent || '').trim(),
      mispronouncedSounds,
      tips
    };
  };

  App.renderPronunciationCard = (containerEl, result, targetText, audioUrl) => {
    if (!containerEl) return;

    const prevUrl = activeAudioUrls.get(containerEl);
    if (prevUrl && prevUrl !== audioUrl) {
      try { URL.revokeObjectURL(prevUrl); } catch (_) {}
    }
    if (audioUrl) activeAudioUrls.set(containerEl, audioUrl);

    const score = result.score;
    const tierClass = score >= 85 ? 'score-high' : score >= 65 ? 'score-mid' : 'score-low';
    const tierLabel = score >= 85 ? 'Phát âm rất chuẩn!' : score >= 65 ? 'Khá tốt, cần chỉnh nhẹ' : 'Cần luyện thêm';

    const soundsHtml = result.mispronouncedSounds.length
      ? `<ul class="pronounce-sound-list">
          ${result.mispronouncedSounds.map((s) => `
            <li>
              <span class="pronounce-sound-tag">${App.escapeHtml(s.sound)}</span>
              <span>${App.escapeHtml(s.issue)}</span>
            </li>
          `).join('')}
        </ul>`
      : `<div class="pronounce-ok-pill">✅ Không phát hiện lỗi âm tiếng Đức rõ rệt!</div>`;

    const tipsHtml = result.tips.length
      ? `<ul class="pronounce-tips-list">
          ${result.tips.map((t) => `<li>${App.escapeHtml(t)}</li>`).join('')}
        </ul>`
      : '';

    containerEl.classList.remove('hidden');
    containerEl.innerHTML = `
      <div class="pronounce-result-card ${tierClass}">
        <div class="pronounce-card-top">
          <div class="pronounce-score-block">
            <div class="pronounce-score-badge ${tierClass}">
              <span class="pronounce-score-num">${score}</span>
              <span class="pronounce-score-max">/100</span>
            </div>
            <div class="pronounce-score-meta">
              <div class="pronounce-tier-label">${App.escapeHtml(tierLabel)}</div>
              <div class="pronounce-target-text">Mẫu: <strong>${App.escapeHtml(targetText)}</strong></div>
              ${result.summary ? `<div class="muted small">${App.escapeHtml(result.summary)}</div>` : ''}
            </div>
          </div>
          <div class="pronounce-card-actions">
            ${audioUrl ? `<button type="button" class="btn btn-ghost btn-xs" data-pron-play-user="1" title="Nghe lại bản thu âm của bạn">▶️ Giọng bạn</button>` : ''}
            <button type="button" class="btn btn-ghost btn-xs" data-pron-play-ref="1" title="Nghe phát âm mẫu (de-DE)">🔊 Mẫu</button>
            <button type="button" class="btn btn-ghost btn-xs" data-pron-close="1" title="Đóng thẻ kết quả">✕</button>
          </div>
        </div>

        ${result.naturalnessAndStress ? `
          <div class="pronounce-section">
            <div class="pronounce-section-title">🎵 Độ tự nhiên &amp; Trọng âm (Wortakzent)</div>
            <p class="pronounce-section-text">${App.escapeHtml(result.naturalnessAndStress)}</p>
          </div>
        ` : ''}

        <div class="pronounce-section">
          <div class="pronounce-section-title">🔎 Các âm tiếng Đức cần lưu ý</div>
          ${soundsHtml}
        </div>

        ${tipsHtml ? `
          <div class="pronounce-section">
            <div class="pronounce-section-title">💡 Mẹo chỉnh phát âm</div>
            ${tipsHtml}
          </div>
        ` : ''}
      </div>
    `;

    const playUserBtn = containerEl.querySelector('[data-pron-play-user]');
    if (playUserBtn && audioUrl) {
      playUserBtn.addEventListener('click', () => {
        const audio = new Audio(audioUrl);
        audio.play().catch(() => App.toast('Không phát lại được bản ghi âm trên trình duyệt này.', 'warn'));
      });
    }
    const playRefBtn = containerEl.querySelector('[data-pron-play-ref]');
    if (playRefBtn) {
      playRefBtn.addEventListener('click', () => App.speakGerman(targetText, 0.9));
    }
    const closeBtn = containerEl.querySelector('[data-pron-close]');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        containerEl.classList.add('hidden');
        containerEl.innerHTML = '';
      });
    }
  };

  App.handlePronounceToggle = async (buttonEl, targetText, resultContainerEl, contextType = 'word') => {
    if (!buttonEl || !targetText) return;

    // Nếu đang thu âm chính nút này -> Dừng để gửi chấm điểm
    if (pronState.mediaRecorder && pronState.activeBtn === buttonEl) {
      if (pronState.mediaRecorder.state === 'recording') {
        pronState.cancelled = false;
        pronState.mediaRecorder.stop();
      }
      return;
    }

    // Nếu đang thu âm ở nút khác -> Hủy phiên cũ trước
    if (pronState.mediaRecorder) {
      App.stopPronunciationRecording();
    }

    // Kiểm tra Backend Cloud Run hoặc Gemini API Key trước khi xin quyền micro
    const hasBackend = Boolean(App.hasBackendConfig && App.hasBackendConfig());
    const apiKey = (App.settings.geminiApiKey || '').trim();
    if (!hasBackend && !apiKey) {
      App.toast('Vui lòng cấu hình Backend (Cloud Run) trong mục Đồng bộ hoặc nhập Gemini API Key để chấm phát âm!', 'warn');
      App.openModal('modalApi');
      const keyInput = App.$('inputGeminiKey');
      if (keyInput) setTimeout(() => keyInput.focus(), 100);
      return;
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof MediaRecorder === 'undefined') {
      App.toast('Trình duyệt hiện tại không hỗ trợ thu âm (cần HTTPS hoặc localhost và trình duyệt hiện đại).', 'error');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickSupportedAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      pronState.cancelled = false;
      pronState.stream = stream;
      pronState.mediaRecorder = recorder;
      pronState.chunks = [];
      pronState.activeBtn = buttonEl;
      pronState.activeBtnOriginalHtml = buttonEl.innerHTML;
      pronState.activeResultEl = resultContainerEl;
      pronState.activeTargetText = targetText;
      pronState.activeContextType = contextType;

      buttonEl.classList.add('is-recording');
      buttonEl.innerHTML = `<span class="rec-dot" aria-hidden="true"></span> Dừng &amp; chấm điểm`;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          pronState.chunks.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const wasCancelled = pronState.cancelled;
        const btn = pronState.activeBtn;
        const origHtml = pronState.activeBtnOriginalHtml;
        const resEl = pronState.activeResultEl;
        const textToGrade = pronState.activeTargetText;
        const ctxType = pronState.activeContextType;
        const blobType = mimeType || recorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(pronState.chunks, { type: blobType });

        releasePronunciationStream();
        pronState.mediaRecorder = null;
        pronState.chunks = [];
        pronState.activeBtn = null;
        pronState.activeBtnOriginalHtml = '';
        pronState.activeResultEl = null;
        pronState.activeTargetText = '';

        if (wasCancelled) {
          restorePronounceButton(btn, origHtml);
          return;
        }

        if (!audioBlob || audioBlob.size < 200) {
          restorePronounceButton(btn, origHtml);
          App.toast('Bản ghi âm quá ngắn hoặc không có tiếng. Hãy thử nói lại nhé!', 'warn');
          return;
        }

        if (btn) {
          btn.classList.remove('is-recording');
          btn.classList.add('is-evaluating');
          btn.disabled = true;
          btn.innerHTML = '⏳ AI đang chấm...';
        }
        if (resEl) {
          const viaLabel = (App.hasBackendConfig && App.hasBackendConfig())
            ? 'Cloud Run Proxy (Gemini)'
            : 'Gemini (gemini-3.5-flash-lite)';
          resEl.classList.remove('hidden');
          resEl.innerHTML = `<div class="pronounce-loading">🎙️ Đang gửi giọng đọc tới ${viaLabel} để phân tích khẩu hình &amp; trọng âm...</div>`;
        }

        const audioUrl = URL.createObjectURL(audioBlob);
        try {
          const result = await App.evaluateGermanPronunciation(audioBlob, textToGrade, ctxType);
          App.renderPronunciationCard(resEl, result, textToGrade, audioUrl);
        } catch (err) {
          try { URL.revokeObjectURL(audioUrl); } catch (_) {}
          if (resEl) {
            resEl.classList.remove('hidden');
            resEl.innerHTML = `<div class="pronounce-error-box">⚠️ ${App.escapeHtml(err.message)}</div>`;
          }
          App.toast(err.message, 'error');
        } finally {
          restorePronounceButton(btn, origHtml);
        }
      };

      recorder.start();
      App.toast('🎙️ Đang thu âm... Hãy đọc to rõ rồi bấm lại nút để chấm điểm!', 'info');

      // Tự dừng sau 15 giây để file audio luôn gọn nhẹ
      pronState.autoStopTimer = setTimeout(() => {
        if (pronState.mediaRecorder && pronState.mediaRecorder.state === 'recording') {
          pronState.mediaRecorder.stop();
        }
      }, 15000);
    } catch (err) {
      releasePronunciationStream();
      let msg = 'Không thể truy cập micro.';
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        msg = 'Bạn đã từ chối quyền sử dụng Micro. Hãy cấp quyền Micro cho trình duyệt để luyện phát âm.';
      } else if (err && err.name === 'NotFoundError') {
        msg = 'Không tìm thấy thiết bị Micro trên máy của bạn.';
      } else if (err && err.message) {
        msg = `Lỗi micro: ${err.message}`;
      }
      App.toast(msg, 'error');
    }
  };

  function tryParseJson(str) {
    try {
      return JSON.parse(str);
    } catch (_) {
      // Remove trailing commas before } or ] as a safe recovery
      const noTrailingComma = str.replace(/,\s*([}\]])/g, '$1');
      return JSON.parse(noTrailingComma);
    }
  }

  App.extractJsonFromText = (rawText) => {
    const cleaned = String(rawText || '')
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```\s*$/i, '')
      .trim();
    if (!cleaned) {
      throw new Error('Phản hồi AI rỗng, không có dữ liệu JSON.');
    }
    try {
      return tryParseJson(cleaned);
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
        try {
          return tryParseJson(cleaned.slice(start, end + 1));
        } catch (__) {
          // fall through
        }
      }
      throw new Error('Phản hồi AI không phải JSON hợp lệ.');
    }
  };

  function extractGeminiResponseText(data) {
    if (!data) return '';
    if (typeof data === 'string') return data.trim();
    if (typeof data.text === 'string') return data.text.trim();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const joined = parts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();
    if (joined) return joined;
    if (data.data && typeof data.data === 'object') {
      return extractGeminiResponseText(data.data);
    }
    return '';
  }

  function buildGeminiRequest({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature }) {
    const isAccurate = tier === 'accurate';
    const model = isAccurate ? GEMINI_MODELS.accurate : GEMINI_MODELS.fast;
    const generationConfig = {
      temperature: typeof temperature === 'number' ? temperature : 0.3,
      maxOutputTokens: Number(maxOutputTokens) || 700
    };
    if (expectJson) {
      generationConfig.responseMimeType = 'application/json';
    }
    if (!isAccurate) {
      generationConfig.thinkingConfig = { thinkingLevel: 'minimal' };
    }
    return {
      model,
      body: {
        systemInstruction: {
          parts: [{ text: systemContent }]
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }]
          }
        ],
        generationConfig
      }
    };
  }

  async function callBackendGeminiProxy({ model, contents, systemInstruction, generationConfig }) {
    const cfg = App.getBackendConfig ? App.getBackendConfig() : { url: '', pin: '' };
    if (!cfg.url || !cfg.pin) {
      throw new Error('Chưa cấu hình URL Backend hoặc Mã PIN cá nhân.');
    }

    let res;
    try {
      res = await App.fetchWithTimeout(
        `${cfg.url}/api/gemini`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-app-pin': cfg.pin
          },
          body: JSON.stringify({
            model,
            contents,
            systemInstruction,
            generationConfig
          })
        },
        GEMINI_TIMEOUT_MS
      );
    } catch (err) {
      if (err && err.name === 'TypeError') {
        throw new Error(`[Cloud Run/${model}] Không kết nối được tới Backend.`);
      }
      throw err;
    }

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const rawMsg = typeof errData?.error === 'string'
        ? errData.error
        : (errData?.error?.message || errData?.message || `HTTP ${res.status}`);
      const isAuth = res.status === 401 || res.status === 403;
      const err = new Error(`[Cloud Run/${model}] ${isAuth ? 'Sai mã PIN cá nhân' : rawMsg}`);
      err.status = res.status;
      err.isAuthError = isAuth;
      throw err;
    }

    const data = await res.json();
    const text = extractGeminiResponseText(data);
    if (!text) {
      const reason = data?.candidates?.[0]?.finishReason || 'Không có nội dung';
      throw new Error(`[Cloud Run/${model}] Không trả về nội dung (${reason}).`);
    }

    App.lastAiUsed = { provider: 'Cloud Run Proxy', model: (data && data.model) || model };
    return text;
  }

  async function callGeminiAPI({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature }) {
    const apiKey = (App.settings.geminiApiKey || '').trim();
    if (!apiKey) {
      throw new Error('Chưa nhập Gemini API Key.');
    }

    const { model, body } = buildGeminiRequest({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature });
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await App.fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      },
      GEMINI_TIMEOUT_MS
    );

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const msg = errData?.error?.message || `HTTP ${res.status}`;
      const err = new Error(`[Gemini/${model}] ${msg}`);
      err.status = res.status;
      throw err;
    }

    const data = await res.json();
    const text = extractGeminiResponseText(data);

    if (!text) {
      const reason = data?.candidates?.[0]?.finishReason || 'Không có nội dung';
      throw new Error(`[Gemini/${model}] Không trả về nội dung (${reason}).`);
    }

    App.lastAiUsed = { provider: 'Google AI Studio', model };
    return expectJson ? App.extractJsonFromText(text) : text;
  }

  async function callOpenRouterAPI({ prompt, expectJson, systemContent, temperature, hasGeminiFallback }) {
    const apiKey = (App.settings.openrouterApiKey || '').trim();
    if (!apiKey) {
      throw new Error('Chưa nhập OpenRouter API Key.');
    }

    let lastError = null;
    const timeoutMs = hasGeminiFallback ? OPENROUTER_FALLBACK_TIMEOUT_MS : 25000;

    for (let i = 0; i < OPENROUTER_MODELS.length; i++) {
      const model = OPENROUTER_MODELS[i];
      try {
        const res = await App.fetchWithTimeout(
          OPENROUTER_ENDPOINT,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': window.location.origin || 'https://deutsch-studio.local',
              'X-Title': 'Deutsch Studio - Das Leben A1-A2'
            },
            body: JSON.stringify({
              model,
              temperature: typeof temperature === 'number' ? temperature : 0.3,
              messages: [
                { role: 'system', content: systemContent },
                { role: 'user', content: prompt }
              ]
            })
          },
          timeoutMs
        );

        if (res.status === 401 || res.status === 403) {
          const errData = await res.json().catch(() => ({}));
          const err = new Error(`OpenRouter API Key không hợp lệ (${errData?.error?.message || `HTTP ${res.status}`}).`);
          err.status = res.status;
          throw err;
        }

        if (res.status === 429 && hasGeminiFallback) {
          const errData = await res.json().catch(() => ({}));
          const err = new Error(`[OpenRouter/${model}] HTTP 429 (${errData?.error?.message || 'Rate limit'})`);
          err.status = 429;
          throw err;
        }

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          const msg = errData?.error?.message || `HTTP ${res.status}`;
          lastError = new Error(`[${model}] ${msg}`);
          continue;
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

        App.lastAiUsed = { provider: 'OpenRouter', model };
        return expectJson ? App.extractJsonFromText(text) : text;
      } catch (err) {
        if (err.status === 401 || err.status === 403) {
          throw err;
        }
        if (hasGeminiFallback && (err.status === 429 || err.isTimeout)) {
          throw err;
        }
        lastError = err;
      }
    }

    throw new Error(`Tất cả các model miễn phí trên OpenRouter đang bận hoặc gặp lỗi. Chi tiết: ${lastError?.message || 'Không rõ'}`);
  }

  async function callLegacyAI({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature, hasGemini, hasOpenRouter }) {
    const preferred = App.settings.aiProvider === 'openrouter' ? 'openrouter' : 'gemini';

    if (preferred === 'gemini') {
      if (hasGemini) {
        try {
          return await callGeminiAPI({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature });
        } catch (geminiErr) {
          if (hasOpenRouter) {
            console.warn('Gemini API lỗi, tự động chuyển sang OpenRouter:', geminiErr.message);
            try {
              return await callOpenRouterAPI({ prompt, expectJson, systemContent, temperature, hasGeminiFallback: false });
            } catch (orErr) {
              throw new Error(`Google AI Studio lỗi (${geminiErr.message}) và OpenRouter dự phòng cũng lỗi (${orErr.message}).`);
            }
          }
          throw geminiErr;
        }
      }
      return await callOpenRouterAPI({ prompt, expectJson, systemContent, temperature, hasGeminiFallback: false });
    }

    if (hasOpenRouter) {
      try {
        return await callOpenRouterAPI({ prompt, expectJson, systemContent, temperature, hasGeminiFallback: hasGemini });
      } catch (orErr) {
        if (hasGemini) {
          console.warn('OpenRouter lỗi/quá 6s, tự động chuyển sang Google AI Studio:', orErr.message);
          try {
            return await callGeminiAPI({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature });
          } catch (geminiErr) {
            throw new Error(`OpenRouter lỗi (${orErr.message}) và Google AI Studio dự phòng cũng lỗi (${geminiErr.message}).`);
          }
        }
        throw orErr;
      }
    }
    return await callGeminiAPI({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature });
  }

  /**
   * Gọi AI thống nhất (ưu tiên Cloud Run Backend Proxy nếu đã cấu hình,
   * tự động fallback về Google AI Studio & OpenRouter 2 chiều).
   * @param {string} prompt
   * @param {boolean} expectJson
   * @param {string|object} optionsOrSystemPrompt - Có thể truyền string (systemPrompt) hoặc object { tier: 'fast'|'accurate', maxOutputTokens, temperature, systemPrompt }
   */
  App.callAI = async (prompt, expectJson = false, optionsOrSystemPrompt = {}) => {
    const hasBackend = Boolean(App.hasBackendConfig && App.hasBackendConfig());
    const hasGemini = Boolean((App.settings.geminiApiKey || '').trim());
    const hasOpenRouter = Boolean((App.settings.openrouterApiKey || '').trim());

    if (!hasBackend && !hasGemini && !hasOpenRouter) {
      App.openModal('modalApi');
      throw new Error('Vui lòng cấu hình Backend (Cloud Run) trong mục Đồng bộ hoặc nhập Gemini / OpenRouter API Key trước khi dùng tính năng AI.');
    }

    const opts = typeof optionsOrSystemPrompt === 'string'
      ? { systemPrompt: optionsOrSystemPrompt }
      : (optionsOrSystemPrompt && typeof optionsOrSystemPrompt === 'object' ? optionsOrSystemPrompt : {});

    const tier = opts.tier === 'accurate' ? 'accurate' : 'fast';
    const maxOutputTokens = opts.maxOutputTokens || 700;
    const temperature = typeof opts.temperature === 'number' ? opts.temperature : 0.3;

    const systemContent = opts.systemPrompt || (expectJson
      ? 'Bạn là trợ lý học tiếng Đức chuẩn giáo trình Das Leben A1-A2 (Cornelsen). Chỉ trả về đúng JSON hợp lệ, không thêm lời giải thích ngoài JSON.'
      : 'Bạn là trợ lý học tiếng Đức chuẩn giáo trình Das Leben A1-A2 (Cornelsen). Trả lời ngắn gọn, chính xác bằng tiếng Việt/Đức.');

    if (hasBackend) {
      const { model, body } = buildGeminiRequest({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature });
      try {
        const text = await callBackendGeminiProxy({ model, ...body });
        return expectJson ? App.extractJsonFromText(text) : text;
      } catch (backendErr) {
        const hasFallback = hasGemini || hasOpenRouter;
        if (backendErr.isAuthError) {
          App.toast(
            hasFallback
              ? 'Sai mã PIN Backend! Đang chuyển sang API Key dự phòng.'
              : 'Sai mã PIN cá nhân! Vui lòng kiểm tra lại trong mục Đồng bộ.',
            hasFallback ? 'warn' : 'error'
          );
        }
        if (hasFallback) {
          console.warn('Cloud Run Proxy lỗi, tự động fallback về cách gọi cũ:', backendErr.message);
          try {
            return await callLegacyAI({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature, hasGemini, hasOpenRouter });
          } catch (fallbackErr) {
            throw new Error(`Cloud Run Proxy lỗi (${backendErr.message}) và fallback cũ cũng lỗi (${fallbackErr.message}).`);
          }
        }
        throw backendErr;
      }
    }

    return await callLegacyAI({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature, hasGemini, hasOpenRouter });
  };

  App.updateBackendProxyBanner = () => {
    const $ = App.$;
    const banner = $('backendProxyBanner');
    const textEl = $('backendProxyBannerText');
    const btnEl = $('btnGoToBackendSync');
    if (!banner || !textEl) return;

    const hasBackend = Boolean(App.hasBackendConfig && App.hasBackendConfig());
    banner.classList.toggle('is-active', hasBackend);
    if (hasBackend) {
      const { url } = App.getBackendConfig();
      textEl.textContent = `Đang ưu tiên gọi Gemini qua Cloud Run Proxy (${url}). API Key bên dưới chỉ dùng làm dự phòng khi Backend lỗi.`;
      if (btnEl) btnEl.textContent = 'Đổi cài đặt';
    } else {
      textEl.textContent = 'Mẹo: Nhập URL Backend (Cloud Run) và Mã PIN cá nhân trong mục Đồng bộ để gọi Gemini qua proxy mà không cần lưu API Key trên trình duyệt.';
      if (btnEl) btnEl.textContent = 'Cấu hình Backend';
    }
  };

  App.bindAiEvents = () => {
    const $ = App.$;

    App.updateBackendProxyBanner();

    if ($('btnGoToBackendSync')) {
      $('btnGoToBackendSync').addEventListener('click', () => {
        App.closeModal('modalApi');
        if (typeof App.openSyncModal === 'function') {
          App.openSyncModal();
          const urlInput = $('inputBackendUrl');
          if (urlInput) setTimeout(() => urlInput.focus(), 80);
        }
      });
    }

    $('btnOpenApiModal').addEventListener('click', () => {
      if ($('selectAiProvider')) {
        $('selectAiProvider').value = App.settings.aiProvider === 'openrouter' ? 'openrouter' : 'gemini';
      }
      if ($('inputGeminiKey')) {
        $('inputGeminiKey').value = App.settings.geminiApiKey || '';
      }
      $('inputOpenRouterKey').value = App.settings.openrouterApiKey || '';
      $('apiTestStatus').classList.add('hidden');
      App.updateBackendProxyBanner();
      App.openModal('modalApi');
    });

    $('btnSaveApiKey').addEventListener('click', () => {
      if ($('selectAiProvider')) {
        App.settings.aiProvider = $('selectAiProvider').value === 'openrouter' ? 'openrouter' : 'gemini';
      }
      if ($('inputGeminiKey')) {
        App.settings.geminiApiKey = $('inputGeminiKey').value.trim();
      }
      App.settings.openrouterApiKey = $('inputOpenRouterKey').value.trim();
      App.saveSettings();
      App.toast('Đã lưu cài đặt AI Provider & API Key.', 'success');
      App.closeModal('modalApi');
    });

    $('btnClearApiKey').addEventListener('click', () => {
      App.settings.geminiApiKey = '';
      App.settings.openrouterApiKey = '';
      if ($('inputGeminiKey')) $('inputGeminiKey').value = '';
      $('inputOpenRouterKey').value = '';
      App.saveSettings();
      App.toast('Đã xóa toàn bộ API Key.', 'info');
    });

    $('btnTestApiKey').addEventListener('click', async () => {
      if ($('selectAiProvider')) {
        App.settings.aiProvider = $('selectAiProvider').value === 'openrouter' ? 'openrouter' : 'gemini';
      }
      if ($('inputGeminiKey')) {
        App.settings.geminiApiKey = $('inputGeminiKey').value.trim();
      }
      App.settings.openrouterApiKey = $('inputOpenRouterKey').value.trim();
      App.saveSettings();
      const hasBackend = Boolean(App.hasBackendConfig && App.hasBackendConfig());
      const targetName = hasBackend
        ? 'Cloud Run Backend (Gemini Proxy)'
        : (App.settings.aiProvider === 'openrouter' ? 'OpenRouter' : 'Google AI Studio (Gemini)');
      App.showStatusMsg('apiTestStatus', `Đang kiểm tra kết nối tới ${targetName}...`, 'info');
      try {
        const reply = await App.callAI('Trả lời đúng 2 từ: Hallo Deutsch!', false, { tier: 'fast', maxOutputTokens: 100 });
        const via = App.lastAiUsed.provider ? ` [${App.lastAiUsed.provider} • ${App.lastAiUsed.model}]` : '';
        App.showStatusMsg('apiTestStatus', `Kết nối thành công${via}! Phản hồi: "${reply}"`, 'ok');
      } catch (err) {
        App.showStatusMsg('apiTestStatus', err.message, 'err');
      }
    });
  };
})();

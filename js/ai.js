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

  async function fetchWithTimeout(url, fetchOptions, timeoutMs) {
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
  }

  async function callGeminiAPI({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature }) {
    const apiKey = (App.settings.geminiApiKey || '').trim();
    if (!apiKey) {
      throw new Error('Chưa nhập Gemini API Key.');
    }

    const isAccurate = tier === 'accurate';
    const model = isAccurate ? GEMINI_MODELS.accurate : GEMINI_MODELS.fast;
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const generationConfig = {
      temperature: typeof temperature === 'number' ? temperature : 0.3,
      maxOutputTokens: Number(maxOutputTokens) || (isAccurate ? 700 : 700)
    };
    if (expectJson) {
      generationConfig.responseMimeType = 'application/json';
    }
    if (!isAccurate) {
      generationConfig.thinkingConfig = { thinkingLevel: 'minimal' };
    }

    const res = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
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
        })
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
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts
      .filter((p) => !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();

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
        const res = await fetchWithTimeout(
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

  /**
   * Gọi AI thống nhất (hỗ trợ Google AI Studio & OpenRouter + fallback 2 chiều).
   * @param {string} prompt
   * @param {boolean} expectJson
   * @param {string|object} optionsOrSystemPrompt - Có thể truyền string (systemPrompt) hoặc object { tier: 'fast'|'accurate', maxOutputTokens, temperature, systemPrompt }
   */
  App.callAI = async (prompt, expectJson = false, optionsOrSystemPrompt = {}) => {
    const hasGemini = Boolean((App.settings.geminiApiKey || '').trim());
    const hasOpenRouter = Boolean((App.settings.openrouterApiKey || '').trim());

    if (!hasGemini && !hasOpenRouter) {
      App.openModal('modalApi');
      throw new Error('Vui lòng nhập Gemini API Key hoặc OpenRouter API Key trước khi dùng tính năng AI.');
    }

    const opts = typeof optionsOrSystemPrompt === 'string'
      ? { systemPrompt: optionsOrSystemPrompt }
      : (optionsOrSystemPrompt && typeof optionsOrSystemPrompt === 'object' ? optionsOrSystemPrompt : {});

    const tier = opts.tier === 'accurate' ? 'accurate' : 'fast';
    const maxOutputTokens = opts.maxOutputTokens || (tier === 'accurate' ? 700 : 700);
    const temperature = typeof opts.temperature === 'number' ? opts.temperature : 0.3;

    const systemContent = opts.systemPrompt || (expectJson
      ? 'Bạn là trợ lý học tiếng Đức chuẩn giáo trình Das Leben A1-A2 (Cornelsen). Chỉ trả về đúng JSON hợp lệ, không thêm lời giải thích ngoài JSON.'
      : 'Bạn là trợ lý học tiếng Đức chuẩn giáo trình Das Leben A1-A2 (Cornelsen). Trả lời ngắn gọn, chính xác bằng tiếng Việt/Đức.');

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
      // Chưa nhập Gemini key -> tự động dùng OpenRouter
      return await callOpenRouterAPI({ prompt, expectJson, systemContent, temperature, hasGeminiFallback: false });
    } else {
      // Ưu tiên OpenRouter -> nếu lỗi 429, timeout > 6s hoặc lỗi khác -> fallback sang Google AI Studio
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
      // Chưa nhập OpenRouter key -> tự động dùng Google AI Studio
      return await callGeminiAPI({ prompt, expectJson, systemContent, tier, maxOutputTokens, temperature });
    }
  };

  App.bindAiEvents = () => {
    const $ = App.$;

    $('btnOpenApiModal').addEventListener('click', () => {
      if ($('selectAiProvider')) {
        $('selectAiProvider').value = App.settings.aiProvider === 'openrouter' ? 'openrouter' : 'gemini';
      }
      if ($('inputGeminiKey')) {
        $('inputGeminiKey').value = App.settings.geminiApiKey || '';
      }
      $('inputOpenRouterKey').value = App.settings.openrouterApiKey || '';
      $('apiTestStatus').classList.add('hidden');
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
      const targetName = App.settings.aiProvider === 'openrouter' ? 'OpenRouter' : 'Google AI Studio (Gemini)';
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

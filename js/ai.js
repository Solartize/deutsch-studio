/**
 * Deutsch Studio - Das Leben A1
 * Module: ai.js
 * Gọi OpenRouter API với cơ chế fallback tuần tự 3 model miễn phí & xử lý JSON.
 */

(function () {
  'use strict';

  const App = (window.DeutschApp = window.DeutschApp || {});

  const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
  const OPENROUTER_MODELS = [
    'openrouter/free',
    'mistralai/mistral-small-3.1-24b-instruct:free',
    'meta-llama/llama-3.3-70b-instruct:free'
  ];

  App.extractJsonFromText = (rawText) => {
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
  };

  App.callAI = async (prompt, expectJson = false) => {
    if (!App.settings.openrouterApiKey) {
      App.openModal('modalApi');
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
            'Authorization': `Bearer ${App.settings.openrouterApiKey}`,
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

        if (expectJson) {
          return App.extractJsonFromText(text);
        }
        return text;
      } catch (err) {
        if (err.message && err.message.includes('API Key không hợp lệ')) {
          throw err;
        }
        lastError = err;
      }
    }

    throw new Error(`Tất cả các model miễn phí trên OpenRouter đang bận hoặc gặp lỗi. Chi tiết: ${lastError?.message || 'Không rõ'}`);
  };

  App.bindAiEvents = () => {
    const $ = App.$;

    $('btnOpenApiModal').addEventListener('click', () => {
      $('inputOpenRouterKey').value = App.settings.openrouterApiKey;
      $('apiTestStatus').classList.add('hidden');
      App.openModal('modalApi');
    });

    $('btnSaveApiKey').addEventListener('click', () => {
      App.settings.openrouterApiKey = $('inputOpenRouterKey').value.trim();
      App.saveSettings();
      App.toast('Đã lưu OpenRouter API Key.', 'success');
      App.closeModal('modalApi');
    });

    $('btnClearApiKey').addEventListener('click', () => {
      App.settings.openrouterApiKey = '';
      $('inputOpenRouterKey').value = '';
      App.saveSettings();
      App.toast('Đã xóa OpenRouter API Key.', 'info');
    });

    $('btnTestApiKey').addEventListener('click', async () => {
      App.settings.openrouterApiKey = $('inputOpenRouterKey').value.trim();
      App.saveSettings();
      App.showStatusMsg('apiTestStatus', 'Đang kiểm tra kết nối tới OpenRouter...', 'info');
      try {
        const reply = await App.callAI('Trả lời đúng 2 từ: Hallo Deutsch!');
        App.showStatusMsg('apiTestStatus', `Kết nối OpenRouter thành công! Phản hồi: "${reply}"`, 'ok');
      } catch (err) {
        App.showStatusMsg('apiTestStatus', err.message, 'err');
      }
    });
  };
})();

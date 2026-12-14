/**
 * Deutsch Studio - Das Leben A1-A2
 * Module: practice_ai.js
 * Tab 6: Luyện Phản Xạ AI
 * - Chế độ 1: AI Roleplay theo Einheit (1-16) hoặc bối cảnh tự do (5-6 lượt),
 *   phân tích lỗi ngữ pháp/từ vựng dưới mỗi tin nhắn người dùng, lưu vào aiErrorLogs,
 *   hỗ trợ phát âm de-DE và phím nhanh ä, ö, ü, ß.
 * - Chế độ 2: Luyện Nghe - Đọc hiểu ngắn (5-7 câu A1-A2 lồng ghép từ vựng trong kho),
 *   3 câu hỏi Richtig/Falsch, nghe tốc độ thường & chậm, ẩn/hiện transcript.
 */

(function () {
  'use strict';

  const App = (window.DeutschApp = window.DeutschApp || {});

  const EINHEIT_SCENARIOS = {
    'Einheit 1': 'Làm quen, chào hỏi & giới thiệu bản thân (Kennenlernen)',
    'Einheit 2': 'Hỏi thăm nghề nghiệp, sở thích & thời gian rảnh (Beruf & Freizeit)',
    'Einheit 3': 'Hẹn lịch gặp mặt, nói giờ giấc & kế hoạch tuần (Termine & Alltag)',
    'Einheit 4': 'Đi siêu thị / quán ăn gọi món (Essen, Trinken & Einkaufen)',
    'Einheit 5': 'Hỏi đường & di chuyển trong thành phố (Unterwegs in der Stadt)',
    'Einheit 6': 'Tìm nhà, mô tả căn hộ & đồ nội thất (Wohnen & Möbel)',
    'Einheit 7': 'Kể về cuối tuần & kỷ niệm quá khứ với Perfekt (Wochenende)',
    'Einheit 8': 'Khám bệnh tại phòng khám bác sĩ (Beim Arzt & Gesundheit)',
    'Einheit 9': 'Mua sắm quần áo & hỏi giá cả, kích cỡ (Kleidung & Einkaufen)',
    'Einheit 10': 'Đặt phòng khách sạn & lên kế hoạch du lịch (Reisen & Urlaub)',
    'Einheit 11': 'Tiệc sinh nhật, mời bạn bè & tặng quà (Feste & Einladungen)',
    'Einheit 12': 'Nói về thời tiết & kế hoạch ngoài trời (Wetter & Natur)',
    'Einheit 13': 'Phỏng vấn xin việc / trao đổi công việc (Arbeit & Bewerbung)',
    'Einheit 14': 'Thuê nhà, trao đổi với chủ nhà về hợp đồng (Wohnungssuche A2)',
    'Einheit 15': 'Học tập, trường lớp & khóa học tiếng Đức (Lernen & Bildung)',
    'Einheit 16': 'Giao tiếp tại ngân hàng / bưu điện / cơ quan (Im Alltag A2)'
  };

  const SAMPLE_LISTENING_EXERCISE = {
    title: 'Einkaufen am Samstag (Bài mẫu A1-A2)',
    genre: 'Hội thoại ngắn',
    usedVocab: ['Apfel', 'Brot', 'Käse', 'Kaffee', 'einkaufen'],
    lines: [
      { speaker: 'Anna', text: 'Hallo Lukas! Gehst du heute im Supermarkt einkaufen?' },
      { speaker: 'Lukas', text: 'Ja, ich brauche ein Brot, vier Äpfel und 200 Gramm Käse.' },
      { speaker: 'Anna', text: 'Super! Kannst du bitte auch Kaffee und Milch kaufen?' },
      { speaker: 'Lukas', text: 'Kein Problem. Trinkst du heute Nachmittag Kaffee bei mir?' },
      { speaker: 'Anna', text: 'Gern! Ich bringe einen Kuchen mit.' },
      { speaker: 'Lukas', text: 'Toll, dann bis 15 Uhr!' }
    ],
    questions: [
      {
        statement: 'Lukas kauft heute ein Brot, Äpfel und Käse.',
        answer: true,
        explanation: 'Đúng — Lukas nói: "ich brauche ein Brot, vier Äpfel und 200 Gramm Käse."'
      },
      {
        statement: 'Anna möchte keinen Kaffee kaufen lassen.',
        answer: false,
        explanation: 'Sai — Anna nhờ Lukas mua thêm cà phê và sữa ("Kannst du bitte auch Kaffee und Milch kaufen?").'
      },
      {
        statement: 'Anna und Lukas treffen sich um 15 Uhr.',
        answer: true,
        explanation: 'Đúng — Lukas kết thúc bằng câu: "Toll, dann bis 15 Uhr!"'
      }
    ]
  };

  let activeAiMode = 'roleplay'; // 'roleplay' | 'listening'

  let roleplayState = {
    started: false,
    loading: false,
    einheit: 'Einheit 4',
    customContext: '',
    maxTurns: 6,
    userTurns: 0,
    partnerRole: '',
    messages: []
    // Each message:
    // { role: 'ai', text, viHint }
    // { role: 'user', text, feedback: { isCorrect, errors: [], corrected, naturalTip } | null }
  };

  let listeningState = {
    loading: false,
    exercise: null,
    showTranscript: false,
    answers: {}, // { 0: true/false, 1: ..., 2: ... }
    checked: false
  };

  // ==================== SHARED ====================
  App.renderPracticeAiTab = () => {
    const $ = App.$;
    if (!$('tab-practice-ai')) return;
    renderRoleplayView();
    renderListeningView();
  };

  function getActiveRoleplayScenario() {
    const custom = roleplayState.customContext.trim();
    if (custom) return custom;
    return `${roleplayState.einheit}: ${EINHEIT_SCENARIOS[roleplayState.einheit] || 'Giao tiếp hàng ngày A1-A2'}`;
  }

  // ==================== MODE 1: AI ROLEPLAY ====================
  function renderRoleplayView() {
    const $ = App.$;
    const chatBox = $('roleplayChatBox');
    const turnBadge = $('roleplayTurnBadge');
    const inputArea = $('roleplayInputArea');
    const sendBtn = $('btnRoleplaySend');
    const inp = $('roleplayUserInput');
    if (!chatBox) return;

    if (turnBadge) {
      turnBadge.textContent = `Lượt: ${roleplayState.userTurns} / ${roleplayState.maxTurns}`;
    }

    if (!roleplayState.started) {
      chatBox.innerHTML = `
        <div class="empty-state roleplay-empty">
          <div style="font-size: 28px; margin-bottom: 6px;">💬</div>
          <h4>Sẵn sàng luyện hội thoại tiếng Đức A1-A2!</h4>
          <p class="muted">Chọn một <strong>Einheit</strong> hoặc nhập bối cảnh tự do ở trên (VD: đi siêu thị, hỏi đường, khám bệnh, thuê nhà...), sau đó bấm <strong>Bắt đầu hội thoại</strong>.</p>
          <p class="muted small" style="margin-top: 6px;">AI sẽ đóng vai người bản xứ trò chuyện 5–6 lượt, tự động chỉ ra lỗi ngữ pháp/từ vựng dưới mỗi câu bạn gửi và lưu lỗi hay gặp vào Sổ tay.</p>
        </div>
      `;
      if (inputArea) inputArea.classList.add('hidden');
      return;
    }

    const isFinished = roleplayState.userTurns >= roleplayState.maxTurns;
    if (inputArea) inputArea.classList.toggle('hidden', isFinished);
    if (sendBtn) sendBtn.disabled = roleplayState.loading || isFinished;
    if (inp) inp.disabled = roleplayState.loading || isFinished;

    let html = `
      <div class="roleplay-scenario-banner">
        <span>🎭 <strong>Bối cảnh:</strong> ${App.escapeHtml(getActiveRoleplayScenario())}</span>
        ${roleplayState.partnerRole ? `<span class="meta-tag">${App.escapeHtml(roleplayState.partnerRole)}</span>` : ''}
      </div>
    `;

    roleplayState.messages.forEach((msg, idx) => {
      if (msg.role === 'ai') {
        html += `
          <div class="chat-msg chat-msg-ai">
            <div class="chat-bubble chat-bubble-ai">
              <div class="chat-bubble-head">
                <span class="chat-sender">🇩🇪 ${App.escapeHtml(roleplayState.partnerRole || 'Người bản xứ (AI)')}</span>
                <div class="chat-bubble-tools">
                  <button type="button" class="btn-speak-inline" data-rp-speak="${App.escapeHtml(msg.text)}" title="Nghe phát âm (de-DE)">🔊</button>
                  <button type="button" class="btn-speak-inline" data-rp-speak-slow="${App.escapeHtml(msg.text)}" title="Nghe chậm">🐢</button>
                  ${msg.viHint ? `<button type="button" class="btn-speak-inline" data-rp-toggle-hint="${idx}" title="Ẩn/hiện dịch gợi ý">🇻🇳</button>` : ''}
                </div>
              </div>
              <div class="chat-text">${App.escapeHtml(msg.text)}</div>
              ${msg.viHint ? `<div class="chat-vi-hint hidden" id="rpHint_${idx}">🇻🇳 ${App.escapeHtml(msg.viHint)}</div>` : ''}
            </div>
          </div>
        `;
      } else {
        const fb = msg.feedback;
        let fbHtml = '';
        if (fb) {
          const hasErrors = Array.isArray(fb.errors) && fb.errors.length > 0;
          fbHtml = `
            <div class="roleplay-feedback ${hasErrors ? 'has-error' : 'is-perfect'}">
              ${hasErrors
                ? `<div class="rp-fb-title">🔍 Góp ý ngữ pháp &amp; từ vựng:</div>
                   <ul class="rp-fb-list">${fb.errors.map((e) => `<li>${App.escapeHtml(e)}</li>`).join('')}</ul>`
                : `<div class="rp-fb-title ok">✅ Câu tiếng Đức rất chuẩn, không có lỗi!</div>`}
              ${fb.corrected ? `
                <div class="rp-fb-corrected">
                  <strong>Câu tự nhiên:</strong> <span>${App.escapeHtml(fb.corrected)}</span>
                  <button type="button" class="btn-speak-inline" data-rp-speak="${App.escapeHtml(fb.corrected)}" title="Nghe câu sửa chuẩn">🔊</button>
                </div>` : ''}
              ${fb.naturalTip ? `<div class="muted small" style="margin-top:3px;">💡 ${App.escapeHtml(fb.naturalTip)}</div>` : ''}
            </div>
          `;
        }
        html += `
          <div class="chat-msg chat-msg-user">
            <div class="chat-bubble chat-bubble-user">
              <div class="chat-bubble-head">
                <span class="chat-sender">👤 Bạn</span>
                <button type="button" class="btn-speak-inline" data-rp-speak="${App.escapeHtml(msg.text)}" title="Nghe câu của bạn">🔊</button>
              </div>
              <div class="chat-text">${App.escapeHtml(msg.text)}</div>
            </div>
            ${fbHtml}
          </div>
        `;
      }
    });

    if (roleplayState.loading) {
      html += `<div class="chat-typing">⏳ AI đang phản hồi và phân tích câu tiếng Đức của bạn...</div>`;
    }

    if (isFinished && !roleplayState.loading) {
      html += `
        <div class="roleplay-complete-banner">
          <h4>🎉 Hoàn thành phiên Roleplay (${roleplayState.maxTurns} lượt)!</h4>
          <p class="muted">Bạn đã luyện phản xạ trọn vẹn cuộc hội thoại. Các lỗi ngữ pháp (nếu có) đã được tự động lưu vào <strong>Sổ tay lỗi hay gặp</strong> ở Tab Ôn Tập Ngữ Pháp.</p>
          <button type="button" class="btn btn-primary btn-sm" id="btnRoleplayRestartInline" style="margin-top: 8px;">🔄 Bắt đầu hội thoại mới</button>
        </div>
      `;
    }

    chatBox.innerHTML = html;
    chatBox.scrollTop = chatBox.scrollHeight;

    const restartInline = $('btnRoleplayRestartInline');
    if (restartInline) {
      restartInline.addEventListener('click', startRoleplaySession);
    }
  }

  async function startRoleplaySession() {
    const $ = App.$;
    roleplayState.einheit = $('roleplayEinheit').value;
    roleplayState.customContext = $('roleplayCustomContext').value.trim();
    const scenario = getActiveRoleplayScenario();

    const btn = $('btnStartRoleplay');
    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ Đang khởi tạo...';
    roleplayState.started = true;
    roleplayState.loading = true;
    roleplayState.userTurns = 0;
    roleplayState.messages = [];
    roleplayState.partnerRole = '';
    renderRoleplayView();

    try {
      const prompt = `Bạn đóng vai một người Đức bản xứ thân thiện nói chuyện với học viên trình độ A1-A2 (giáo trình Das Leben A1-A2).
Bối cảnh hội thoại: "${scenario}".
Hãy mở đầu cuộc hội thoại bằng 1-2 câu tiếng Đức ngắn gọn, tự nhiên trình độ A1-A2 và đặt 1 câu hỏi mở để học viên dễ trả lời.
Trả về JSON duy nhất:
{
  "partnerRole": "Vai của bạn (VD: Nhân viên siêu thị / Bác sĩ / Người qua đường...)",
  "aiMessage": "Câu mở đầu tiếng Đức A1-A2",
  "viHint": "Bản dịch tiếng Việt ngắn gọn của câu mở đầu"
}`;
      const res = await App.callAI(prompt, true, { tier: 'accurate', maxOutputTokens: 600 });
      roleplayState.partnerRole = res.partnerRole || 'Người bản xứ (AI)';
      roleplayState.messages.push({
        role: 'ai',
        text: String(res.aiMessage || 'Hallo! Wie kann ich Ihnen helfen?'),
        viHint: String(res.viHint || '')
      });
      roleplayState.loading = false;
      renderRoleplayView();
      App.speakGerman(roleplayState.messages[0].text);
      $('roleplayUserInput')?.focus();
    } catch (err) {
      roleplayState.started = false;
      roleplayState.loading = false;
      renderRoleplayView();
      App.toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  }

  async function sendRoleplayReply() {
    const $ = App.$;
    if (!roleplayState.started || roleplayState.loading) return;
    if (roleplayState.userTurns >= roleplayState.maxTurns) return;

    const inp = $('roleplayUserInput');
    const userText = inp.value.trim();
    if (!userText) {
      App.toast('Hãy nhập câu trả lời bằng tiếng Đức trước khi gửi.', 'warn');
      inp.focus();
      return;
    }

    inp.value = '';
    const userMsgObj = { role: 'user', text: userText, feedback: null };
    roleplayState.messages.push(userMsgObj);
    roleplayState.userTurns++;
    roleplayState.loading = true;
    renderRoleplayView();

    const isLastTurn = roleplayState.userTurns >= roleplayState.maxTurns;
    const scenario = getActiveRoleplayScenario();
    const transcript = roleplayState.messages
      .map((m) => `${m.role === 'ai' ? 'Partner' : 'User'}: ${m.text}`)
      .join('\n');

    try {
      const prompt = `Bạn là người bản xứ Đức đang đóng vai (${roleplayState.partnerRole}) trong bối cảnh: "${scenario}" (trình độ Das Leben A1-A2).
Lịch sử hội thoại đến hiện tại:
${transcript}

Nhiệm vụ:
1. Phân tích câu mới nhất của User ("${userText}"): chỉ ra lỗi ngữ pháp (chia động từ, giống der/die/das, cách Nominativ/Akkusativ/Dativ, trật tự từ V2, Perfekt...) hoặc lỗi dùng từ bằng tiếng Việt ngắn gọn. Nếu đúng hoàn toàn, để mảng "errors" rỗng [].
2. Đưa ra "corrected": câu tiếng Đức tự nhiên, chuẩn xác nhất ở trình độ A1-A2 cho ý của User.
3. Viết câu phản hồi tiếp theo của Partner ("aiReply") bằng tiếng Đức A1-A2 (1-2 câu). ${isLastTurn ? 'Đây là lượt cuối cùng, hãy chào tạm biệt tự nhiên để kết thúc hội thoại.' : 'Hãy tiếp tục hội thoại và gợi mở cho User trả lời lượt tiếp theo.'}

Trả về JSON duy nhất:
{
  "isCorrect": true/false,
  "errors": ["Lỗi 1 bằng tiếng Việt...", "..."],
  "corrected": "Câu tiếng Đức chuẩn tự nhiên",
  "naturalTip": "1 mẹo ngắn bằng tiếng Việt (có thể để rỗng)",
  "aiReply": "Câu trả lời tiếp theo bằng tiếng Đức A1-A2",
  "viHint": "Dịch tiếng Việt ngắn cho aiReply"
}`;
      const res = await App.callAI(prompt, true, { tier: 'accurate', maxOutputTokens: 700 });
      const errors = Array.isArray(res.errors) ? res.errors.filter((x) => String(x || '').trim()) : [];
      userMsgObj.feedback = {
        isCorrect: Boolean(res.isCorrect && errors.length === 0),
        errors,
        corrected: String(res.corrected || userText),
        naturalTip: String(res.naturalTip || '')
      };

      if (errors.length > 0 && typeof App.logAiErrors === 'function') {
        App.logAiErrors(errors, {
          wrongExample: userText,
          correctExample: userMsgObj.feedback.corrected,
          source: 'AI Roleplay',
          topic: scenario
        });
      }

      if (res.aiReply) {
        roleplayState.messages.push({
          role: 'ai',
          text: String(res.aiReply),
          viHint: String(res.viHint || '')
        });
      }

      roleplayState.loading = false;
      renderRoleplayView();
      if (res.aiReply) App.speakGerman(String(res.aiReply));
      if (!isLastTurn) $('roleplayUserInput')?.focus();
    } catch (err) {
      roleplayState.loading = false;
      renderRoleplayView();
      App.toast(err.message, 'error');
    }
  }

  // ==================== MODE 2: LISTENING & READING ====================
  function getFullListeningText(ex) {
    if (!ex || !Array.isArray(ex.lines)) return '';
    return ex.lines.map((l) => l.text).join(' ');
  }

  function renderListeningView() {
    const $ = App.$;
    const container = $('listeningExerciseArea');
    if (!container) return;

    const ex = listeningState.exercise;
    if (listeningState.loading) {
      container.innerHTML = `<div class="empty-state">⏳ AI đang soạn đoạn nghe - đọc hiểu A1-A2 từ kho từ vựng của bạn...</div>`;
      return;
    }

    if (!ex) {
      container.innerHTML = `
        <div class="empty-state">
          <div style="font-size: 28px; margin-bottom: 6px;">🎧</div>
          <h4>Luyện Nghe &amp; Đọc hiểu ngắn A1-A2</h4>
          <p class="muted">AI sẽ tự động tạo đoạn hội thoại hoặc email ngắn 5–7 câu lồng ghép các từ vựng hiện có trong kho của bạn, kèm 3 câu hỏi <strong>Richtig / Falsch</strong>.</p>
          <div style="margin-top: 14px; display:flex; justify-content:center; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-ai btn-sm" id="btnGenListeningInline">✨ AI tạo bài mới</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnLoadSampleListeningInline">🇩🇪 Thử bài mẫu ngay</button>
          </div>
        </div>
      `;
      $('btnGenListeningInline')?.addEventListener('click', generateListeningExercise);
      $('btnLoadSampleListeningInline')?.addEventListener('click', loadSampleListening);
      return;
    }

    const usedVocabHtml = (ex.usedVocab || []).length
      ? `<div class="listening-vocab-tags"><span class="muted small">Từ vựng lồng ghép:</span>${ex.usedVocab.map((w) => `<span class="meta-tag tag-einheit">${App.escapeHtml(w)}</span>`).join('')}</div>`
      : '';

    const transcriptHtml = ex.lines.map((l) => `
      <div class="transcript-line">
        ${l.speaker ? `<strong class="transcript-speaker">${App.escapeHtml(l.speaker)}:</strong> ` : ''}
        <span>${App.escapeHtml(l.text)}</span>
        <button type="button" class="btn-speak-inline" data-listen-line="${App.escapeHtml(l.text)}" title="Nghe câu này">🔊</button>
      </div>
    `).join('');

    let correctCount = 0;
    const questionsHtml = (ex.questions || []).map((q, idx) => {
      const picked = listeningState.answers[idx];
      const isRight = listeningState.checked && picked === Boolean(q.answer);
      if (isRight) correctCount++;
      const statusCls = listeningState.checked
        ? (isRight ? 'rf-correct' : 'rf-wrong')
        : '';
      return `
        <div class="rf-question ${statusCls}">
          <div class="rf-statement">
            <span class="sentence-num">${idx + 1}</span>
            <span>${App.escapeHtml(q.statement)}</span>
          </div>
          <div class="rf-btns">
            <button type="button" class="btn btn-sm ${picked === true ? 'btn-primary' : 'btn-secondary'}" data-rf-q="${idx}" data-rf-val="true" ${listeningState.checked ? 'disabled' : ''}>✓ Richtig</button>
            <button type="button" class="btn btn-sm ${picked === false ? 'btn-primary' : 'btn-secondary'}" data-rf-q="${idx}" data-rf-val="false" ${listeningState.checked ? 'disabled' : ''}>✕ Falsch</button>
          </div>
          ${listeningState.checked ? `
            <div class="rf-explain">
              <strong>${isRight ? '✅ Chính xác!' : `❌ Chưa đúng (Đáp án: ${q.answer ? 'Richtig' : 'Falsch'})`}</strong>
              ${q.explanation ? `<div class="muted small">${App.escapeHtml(q.explanation)}</div>` : ''}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="listening-card">
        <div class="listening-header">
          <div>
            <span class="tag-einheit">${App.escapeHtml(ex.genre || 'Hội thoại ngắn')}</span>
            <h3>${App.escapeHtml(ex.title || 'Bài nghe A1-A2')}</h3>
          </div>
          <div class="listening-audio-controls">
            <button type="button" class="btn btn-primary btn-sm" id="btnListenPlayNormal">🔊 Nghe toàn đoạn</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnListenPlaySlow">🐢 Nghe chậm</button>
            <button type="button" class="btn btn-ghost btn-sm" id="btnListenStop">⏹️ Dừng</button>
            <button type="button" class="btn btn-outline btn-sm" id="btnToggleTranscript">
              ${listeningState.showTranscript ? '🙈 Ẩn Transcript' : '👁️ Hiện Transcript'}
            </button>
          </div>
        </div>

        ${usedVocabHtml}

        <div id="listeningTranscriptBox" class="transcript-box ${listeningState.showTranscript ? '' : 'hidden'}">
          ${transcriptHtml}
        </div>
        ${!listeningState.showTranscript ? `<p class="muted small" style="margin: 8px 0 14px;">💡 Mẹo: Hãy bấm <strong>Nghe toàn đoạn</strong> 1–2 lần để luyện tai trước khi mở Transcript nhé!</p>` : ''}

        <div class="rf-quiz-section">
          <h4>📝 Câu hỏi Đọc / Nghe hiểu (Richtig / Falsch)</h4>
          <div class="rf-list">${questionsHtml}</div>
          <div class="rf-footer">
            ${!listeningState.checked
              ? `<button type="button" class="btn btn-primary" id="btnCheckListeningQuiz">✅ Kiểm tra 3 câu hỏi</button>`
              : `<div class="score-pill">Kết quả: ${correctCount} / ${ex.questions.length} câu đúng</div>
                 <button type="button" class="btn btn-secondary btn-sm" id="btnRetryListeningQuiz">🔄 Làm lại bài này</button>`}
          </div>
        </div>
      </div>
    `;

    const fullText = getFullListeningText(ex);
    $('btnListenPlayNormal')?.addEventListener('click', () => App.speakGerman(fullText, 0.92));
    $('btnListenPlaySlow')?.addEventListener('click', () => App.speakGerman(fullText, 0.68));
    $('btnListenStop')?.addEventListener('click', () => {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    });
    $('btnToggleTranscript')?.addEventListener('click', () => {
      listeningState.showTranscript = !listeningState.showTranscript;
      renderListeningView();
    });

    container.querySelectorAll('[data-listen-line]').forEach((b) => {
      b.addEventListener('click', () => App.speakGerman(b.dataset.listenLine, 0.9));
    });

    container.querySelectorAll('[data-rf-q]').forEach((b) => {
      b.addEventListener('click', () => {
        if (listeningState.checked) return;
        const qIdx = Number(b.dataset.rfQ);
        listeningState.answers[qIdx] = b.dataset.rfVal === 'true';
        renderListeningView();
      });
    });

    $('btnCheckListeningQuiz')?.addEventListener('click', () => {
      const total = ex.questions.length;
      const answeredCount = Object.keys(listeningState.answers).length;
      if (answeredCount < total) {
        App.toast(`Hãy chọn Richtig hoặc Falsch cho đủ ${total} câu hỏi trước khi kiểm tra.`, 'warn');
        return;
      }
      listeningState.checked = true;
      listeningState.showTranscript = true;
      renderListeningView();
    });

    $('btnRetryListeningQuiz')?.addEventListener('click', () => {
      listeningState.answers = {};
      listeningState.checked = false;
      renderListeningView();
    });
  }

  function loadSampleListening() {
    listeningState.exercise = JSON.parse(JSON.stringify(SAMPLE_LISTENING_EXERCISE));
    listeningState.showTranscript = false;
    listeningState.answers = {};
    listeningState.checked = false;
    renderListeningView();
    App.toast('Đã nạp bài Nghe - Đọc hiểu mẫu A1-A2!', 'info');
  }

  async function generateListeningExercise() {
    const $ = App.$;
    const einheit = $('listeningEinheitFilter').value;
    const genre = $('listeningGenreSelect').value;

    const pool = einheit
      ? App.appData.vocab.filter((v) => v.einheit === einheit)
      : App.appData.vocab;
    const sourceVocab = (pool.length ? pool : App.appData.vocab)
      .slice()
      .sort(() => Math.random() - 0.5)
      .slice(0, 10)
      .map((v) => (v.article && v.article !== 'Plural' ? `${v.article} ${v.word}` : v.word));

    const btn = $('btnGenerateListening');
    const oldText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '⏳ AI đang tạo bài...';
    listeningState.loading = true;
    renderListeningView();

    try {
      const prompt = `Bạn là giáo viên tiếng Đức chuẩn giáo trình Das Leben A1-A2 (Cornelsen).
Hãy tạo một bài luyện Nghe - Đọc hiểu ngắn ở dạng "${genre}" gồm 5 đến 7 câu tiếng Đức trình độ A1-A2.
Hãy lồng ghép tự nhiên ít nhất 4-6 từ vựng trong danh sách sau của học viên: ${JSON.stringify(sourceVocab.length ? sourceVocab : ['der Apfel', 'das Brot', 'der Kaffee', 'einkaufen', 'lecker'])}.
Kèm theo đúng 3 câu hỏi trắc nghiệm Đúng / Sai (Richtig / Falsch) bằng tiếng Đức (pha trộn cả câu đúng và câu sai).

Trả về JSON duy nhất:
{
  "title": "Tiêu đề ngắn tiếng Đức",
  "genre": "${genre}",
  "usedVocab": ["từ 1", "từ 2", "..."],
  "lines": [
    {"speaker": "Tên người nói (hoặc '' nếu là Email)", "text": "Câu tiếng Đức 1."}
  ],
  "questions": [
    {"statement": "Câu khẳng định tiếng Đức 1.", "answer": true, "explanation": "Giải thích ngắn bằng tiếng Việt"},
    {"statement": "Câu khẳng định tiếng Đức 2.", "answer": false, "explanation": "Giải thích ngắn bằng tiếng Việt"},
    {"statement": "Câu khẳng định tiếng Đức 3.", "answer": true, "explanation": "Giải thích ngắn bằng tiếng Việt"}
  ]
}`;
      const res = await App.callAI(prompt, true, { tier: 'fast', maxOutputTokens: 800 });
      if (!res || !Array.isArray(res.lines) || !res.lines.length || !Array.isArray(res.questions)) {
        throw new Error('Dữ liệu bài nghe AI trả về chưa hợp lệ.');
      }
      listeningState.exercise = {
        title: String(res.title || 'Bài luyện nghe A1-A2'),
        genre: String(res.genre || genre),
        usedVocab: Array.isArray(res.usedVocab) ? res.usedVocab : [],
        lines: res.lines.map((l) => ({
          speaker: String(l.speaker || '').trim(),
          text: String(l.text || '').trim()
        })).filter((l) => l.text),
        questions: res.questions.slice(0, 3).map((q) => ({
          statement: String(q.statement || '').trim(),
          answer: Boolean(q.answer),
          explanation: String(q.explanation || '').trim()
        }))
      };
      listeningState.showTranscript = false;
      listeningState.answers = {};
      listeningState.checked = false;
      listeningState.loading = false;
      renderListeningView();
      App.toast('AI đã tạo xong bài Nghe - Đọc hiểu mới!', 'success');
    } catch (err) {
      listeningState.loading = false;
      renderListeningView();
      App.toast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = oldText;
    }
  }

  // ==================== EVENTS ====================
  App.bindPracticeAiEvents = () => {
    const $ = App.$;
    if (!$('tab-practice-ai')) return;

    // Switch between Mode 1 (Roleplay) & Mode 2 (Listening)
    $('practiceAiModeTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      activeAiMode = btn.dataset.aimode;
      $('practiceAiModeTabs').querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
      $('ai-mode-roleplay').classList.toggle('hidden', activeAiMode !== 'roleplay');
      $('ai-mode-listening').classList.toggle('hidden', activeAiMode !== 'listening');
    });

    // Update scenario hint when Einheit changes
    $('roleplayEinheit').addEventListener('change', (e) => {
      const hint = $('roleplayScenarioHint');
      if (hint) {
        hint.textContent = `Gợi ý: ${EINHEIT_SCENARIOS[e.target.value] || ''}`;
      }
    });

    $('btnStartRoleplay').addEventListener('click', startRoleplaySession);
    $('btnResetRoleplay').addEventListener('click', () => {
      roleplayState.started = false;
      roleplayState.loading = false;
      roleplayState.userTurns = 0;
      roleplayState.messages = [];
      renderRoleplayView();
    });

    $('btnRoleplaySend').addEventListener('click', sendRoleplayReply);

    const rpInput = $('roleplayUserInput');
    rpInput.addEventListener('input', () => {
      App.applyAutoUmlaut(rpInput, $('toggleRoleplayAutoUmlaut').checked);
    });
    rpInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendRoleplayReply();
      }
    });

    $('roleplayUmlautBar').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-char]');
      if (!btn) return;
      App.insertCharAtCursor(rpInput, btn.dataset.char);
    });

    // Event delegation for speak & hint buttons inside chat box
    $('roleplayChatBox').addEventListener('click', (e) => {
      const speakBtn = e.target.closest('[data-rp-speak]');
      if (speakBtn) {
        App.speakGerman(speakBtn.dataset.rpSpeak, 0.92);
        return;
      }
      const slowBtn = e.target.closest('[data-rp-speak-slow]');
      if (slowBtn) {
        App.speakGerman(slowBtn.dataset.rpSpeakSlow, 0.68);
        return;
      }
      const hintBtn = e.target.closest('[data-rp-toggle-hint]');
      if (hintBtn) {
        const el = $(`rpHint_${hintBtn.dataset.rpToggleHint}`);
        if (el) el.classList.toggle('hidden');
      }
    });

    // Listening Mode Buttons
    $('btnGenerateListening').addEventListener('click', generateListeningExercise);
    $('btnLoadSampleListening').addEventListener('click', loadSampleListening);
  };
})();

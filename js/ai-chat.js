// ai-chat.js — AI Study Assistant chat widget
// Requires: ai-config.js loaded before this script

(function () {

  var chatPanel, chatMessages, chatInput, chatSendBtn;
  var chatFab;
  var isOpen    = false;
  var isLoading = false;

  // Context: current question being viewed (set by exam.js or read from page)
  var currentContext = '';

  // Suggestion prompts shown in the panel
  var SUGGESTIONS = [
    'Explain this question',
    'Why is this answer correct?',
    'Give me a hint',
    'Explain the GCP service involved'
  ];

  // System prompt for the study assistant
  var SYSTEM_PROMPT =
    'You are a Google Cloud Platform (GCP) expert and study assistant helping someone prepare for the Associate Cloud Engineer (ACE) certification exam. ' +
    'Answer questions clearly and concisely. When relevant, explain the GCP service or concept involved, why certain options are correct or incorrect, and share useful exam tips. ' +
    'Keep responses focused and under 200 words unless the user asks for more detail. ' +
    'You are embedded in a practice exam app, so the user may be asking about a specific question they are working on.';

  // ── Build the widget DOM ──────────────────────────────────────────────────────
  function buildWidget() {

    // FAB button
    chatFab = document.createElement('button');
    chatFab.id        = 'ai-chat-fab';
    chatFab.className = 'ai-chat-fab';
    chatFab.type      = 'button';
    chatFab.setAttribute('aria-label', 'Open AI Study Assistant');
    chatFab.setAttribute('title', 'AI Study Assistant');
    chatFab.innerHTML =
      '<span class="fab-icon-open" aria-hidden="true">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' +
      '</span>' +
      '<span class="fab-icon-close" aria-hidden="true">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
      '</span>';
    chatFab.addEventListener('click', togglePanel);
    document.body.appendChild(chatFab);

    // Panel
    chatPanel = document.createElement('div');
    chatPanel.id        = 'ai-chat-panel';
    chatPanel.className = 'ai-chat-panel';
    chatPanel.setAttribute('role', 'dialog');
    chatPanel.setAttribute('aria-label', 'AI Study Assistant');
    chatPanel.hidden = true;
    chatPanel.innerHTML =
      '<div class="ai-chat-header">' +
        '<div class="ai-chat-avatar">🤖</div>' +
        '<div class="ai-chat-header-text">' +
          '<div class="ai-chat-title">AI Study Assistant</div>' +
          '<div class="ai-chat-subtitle">Ask me anything about GCP</div>' +
        '</div>' +
        '<button type="button" class="ai-chat-clear-btn" id="ai-clear-btn" title="Clear chat" aria-label="Clear chat">✕</button>' +
      '</div>' +
      '<div class="ai-chat-messages" id="ai-chat-messages" role="log" aria-live="polite"></div>' +
      '<div class="ai-chat-suggestions" id="ai-suggestions"></div>' +
      '<div class="ai-chat-input-row">' +
        '<textarea class="ai-chat-input" id="ai-chat-input" placeholder="Ask about GCP concepts, this question…" rows="1" aria-label="Your message"></textarea>' +
        '<button type="button" class="ai-chat-send-btn" id="ai-send-btn" aria-label="Send message" disabled>' +
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>' +
        '</button>' +
      '</div>';

    document.body.appendChild(chatPanel);

    // Wire refs
    chatMessages = document.getElementById('ai-chat-messages');
    chatInput    = document.getElementById('ai-chat-input');
    chatSendBtn  = document.getElementById('ai-send-btn');

    // Events
    document.getElementById('ai-clear-btn').addEventListener('click', clearChat);
    chatInput.addEventListener('input', onInputChange);
    chatInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });
    chatSendBtn.addEventListener('click', sendMessage);

    // Suggestion chips
    buildSuggestions();

    // Welcome message
    addSystemMsg('Hi! I\'m your GCP study assistant. Ask me anything about the exam, services, or a specific question you\'re working on.');
  }

  // ── Suggestions ───────────────────────────────────────────────────────────────
  function buildSuggestions() {
    var container = document.getElementById('ai-suggestions');
    container.innerHTML = '';
    SUGGESTIONS.forEach(function (s) {
      var chip = document.createElement('button');
      chip.type      = 'button';
      chip.className = 'ai-suggestion-chip';
      chip.textContent = s;
      chip.addEventListener('click', function () {
        chatInput.value = s;
        onInputChange();
        sendMessage();
      });
      container.appendChild(chip);
    });
  }

  // ── Open / close ──────────────────────────────────────────────────────────────
  function togglePanel() {
    isOpen = !isOpen;
    chatPanel.hidden = !isOpen;
    chatFab.classList.toggle('is-open', isOpen);
    chatFab.setAttribute('aria-label', isOpen ? 'Close AI Study Assistant' : 'Open AI Study Assistant');
    if (isOpen) {
      updateContext();
      setTimeout(function () { chatInput.focus(); }, 50);
      scrollMessages();
    }
  }

  // ── Context detection ─────────────────────────────────────────────────────────
  function updateContext() {
    // Try to pick up the current question text from the exam page
    var focusedCard = document.querySelector('.question-card:not(.review-correct):not(.review-wrong) .question-text');
    var examTitle   = document.getElementById('exam-title');
    var parts       = [];
    if (examTitle)   parts.push('Current exam: ' + examTitle.textContent.trim());
    if (focusedCard) parts.push('Current question: ' + focusedCard.textContent.trim().slice(0, 200));
    currentContext = parts.join('\n');
  }

  // ── Send message ──────────────────────────────────────────────────────────────
  function sendMessage() {
    var text = chatInput.value.trim();
    if (!text || isLoading) return;

    addUserMsg(text);
    chatInput.value = '';
    chatSendBtn.disabled = true;
    autoResizeInput();

    // Hide suggestion chips after first real message
    var sugg = document.getElementById('ai-suggestions');
    if (sugg) sugg.style.display = 'none';

    showTyping();
    callClaude(text);
  }

  // ── Call Claude API ───────────────────────────────────────────────────────────
  function callClaude(userText) {
    if (!window.AI_CONFIG || !AI_CONFIG.apiKey || AI_CONFIG.apiKey === 'YOUR_API_KEY_HERE') {
      removeTyping();
      addAiMsg('⚠️ Please open **js/ai-config.js** and paste your Claude API key to enable the AI assistant.');
      return;
    }

    // Build system message with optional exam context
    var systemContent = SYSTEM_PROMPT;
    if (currentContext) systemContent += '\n\nContext:\n' + currentContext;

    fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type':         'application/json',
        'x-api-key':            AI_CONFIG.apiKey,
        'anthropic-version':    '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model:      AI_CONFIG.model || 'claude-haiku-4-5-20251001',
        max_tokens: AI_CONFIG.chatMaxTokens || 512,
        system:     systemContent,
        messages:   [{ role: 'user', content: userText }]
      })
    })
    .then(function (res) { return res.json(); })
    .then(function (data) {
      removeTyping();
      isLoading = false;
      if (data.content && data.content[0]) {
        addAiMsg(data.content[0].text);
      } else if (data.error) {
        addAiMsg('⚠️ API error: ' + (data.error.message || JSON.stringify(data.error)));
      }
    })
    .catch(function (err) {
      removeTyping();
      isLoading = false;
      addAiMsg('⚠️ Could not reach the Claude API. Check your internet connection and API key.');
      console.error('AI Chat error:', err);
    });
  }

  // ── Message helpers ───────────────────────────────────────────────────────────
  function addUserMsg(text) {
    var el = document.createElement('div');
    el.className = 'ai-msg ai-msg--user';
    el.textContent = text;
    chatMessages.appendChild(el);
    scrollMessages();
  }

  function addAiMsg(text) {
    var el = document.createElement('div');
    el.className = 'ai-msg ai-msg--ai';
    // Simple markdown: bold **text**, newlines
    el.innerHTML = text
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');
    chatMessages.appendChild(el);
    scrollMessages();
  }

  function addSystemMsg(text) {
    var el = document.createElement('div');
    el.className = 'ai-msg ai-msg--system';
    el.textContent = text;
    chatMessages.appendChild(el);
  }

  function showTyping() {
    isLoading = true;
    var el = document.createElement('div');
    el.className = 'ai-msg ai-msg--typing';
    el.id = 'ai-typing';
    el.innerHTML = '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>';
    chatMessages.appendChild(el);
    scrollMessages();
  }

  function removeTyping() {
    var el = document.getElementById('ai-typing');
    if (el) el.remove();
  }

  function scrollMessages() {
    setTimeout(function () { chatMessages.scrollTop = chatMessages.scrollHeight; }, 30);
  }

  function clearChat() {
    chatMessages.innerHTML = '';
    addSystemMsg('Chat cleared. Ask me anything about GCP!');
    var sugg = document.getElementById('ai-suggestions');
    if (sugg) { sugg.style.display = ''; buildSuggestions(); }
  }

  // ── Input helpers ─────────────────────────────────────────────────────────────
  function onInputChange() {
    chatSendBtn.disabled = chatInput.value.trim() === '';
    autoResizeInput();
  }

  function autoResizeInput() {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 100) + 'px';
  }

  // ── Init ──────────────────────────────────────────────────────────────────────
  function init() {
    buildWidget();
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen) togglePanel();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Expose so exam.js can update context when question changes
  window.AiChat = { updateContext: updateContext };

})();

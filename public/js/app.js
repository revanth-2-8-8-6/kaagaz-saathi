'use strict';

(function () {
  const SPEECH_LOCALE = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' };
  const STEP_LABELS = {
    ASK_LOAN_TYPE: 'Step 1 of 5',
    ASK_STAGE: 'Step 2 of 5',
    ASK_AMOUNT: 'Step 3 of 5',
    ASK_INCOME: 'Step 4 of 5',
    ASK_BANK: 'Step 5 of 5',
    DONE: 'Checklist Ready'
  };

  let sessionId = null;
  let currentLang = 'en';
  let ttsEnabled = false;
  let recognition = null;

  const messagesEl = document.getElementById('messages');
  const quickRepliesEl = document.getElementById('quickReplies');
  const chatForm = document.getElementById('chatForm');
  const chatInput = document.getElementById('chatInput');
  const stepBadge = document.getElementById('stepBadge');
  const checklistBody = document.getElementById('checklistBody');
  const printBtn = document.getElementById('printBtn');
  const restartBtn = document.getElementById('restartBtn');
  const ttsToggle = document.getElementById('ttsToggle');
  const micBtn = document.getElementById('micBtn');
  const engineStatus = document.getElementById('engineStatus');
  const langButtons = document.querySelectorAll('.lang-btn');

  function appendMessage(role, text) {
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    div.textContent = text;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function speakText(text) {
    if (!ttsEnabled || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = SPEECH_LOCALE[currentLang] || 'en-IN';
    window.speechSynthesis.speak(utterance);
  }

  function renderQuickReplies(options) {
    quickRepliesEl.innerHTML = '';
    (options || []).forEach((label) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.textContent = label;
      btn.addEventListener('click', () => sendMessage(label));
      quickRepliesEl.appendChild(btn);
    });
  }

  function createSummaryCard(label, value) {
    const card = document.createElement('div');
    card.className = 'summary-card';
    const labelEl = document.createElement('div');
    labelEl.className = 'label';
    labelEl.textContent = label;
    const valueEl = document.createElement('div');
    valueEl.className = 'value';
    valueEl.textContent = value;
    card.appendChild(labelEl);
    card.appendChild(valueEl);
    return card;
  }

  function renderChecklist(checklist) {
    checklistBody.innerHTML = '';
    if (!checklist) {
      printBtn.disabled = true;
      const p = document.createElement('p');
      p.className = 'empty-state';
      p.textContent = 'Answer the questions on the left to generate your personalized bank document checklist.';
      checklistBody.appendChild(p);
      return;
    }

    printBtn.disabled = false;

    const grid = document.createElement('div');
    grid.className = 'summary-grid';
    grid.appendChild(createSummaryCard('Scheme', checklist.schemeName));
    if (checklist.amountFormatted) grid.appendChild(createSummaryCard('Loan Amount', checklist.amountFormatted));
    if (checklist.incomeFormatted) grid.appendChild(createSummaryCard('Annual Income', checklist.incomeFormatted));
    if (checklist.bank) grid.appendChild(createSummaryCard('Target Bank', checklist.bank));
    checklistBody.appendChild(grid);

    const list = document.createElement('ul');
    list.className = 'doc-list';
    checklist.documents.forEach((doc) => {
      const li = document.createElement('li');
      li.className = 'doc-item';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = `doc-${doc.id}`;
      const label = document.createElement('label');
      label.htmlFor = checkbox.id;
      label.textContent = doc.label;
      li.appendChild(checkbox);
      li.appendChild(label);
      list.appendChild(li);
    });
    checklistBody.appendChild(list);

    const tipBox = document.createElement('div');
    tipBox.className = 'callout tip';
    tipBox.textContent = checklist.tip;
    checklistBody.appendChild(tipBox);

    if (checklist.rejectionAdvice) {
      const warnBox = document.createElement('div');
      warnBox.className = 'callout warn';
      warnBox.textContent = checklist.rejectionAdvice;
      checklistBody.appendChild(warnBox);
    }
  }

  function applyPayload(payload) {
    sessionId = payload.sessionId;
    currentLang = payload.lang || currentLang;
    stepBadge.textContent = STEP_LABELS[payload.step] || payload.step;
    appendMessage('bot', payload.reply);
    speakText(payload.reply);
    renderQuickReplies(payload.quickReplies);
    renderChecklist(payload.checklist);
  }

  async function startSession(lang) {
    messagesEl.innerHTML = '';
    const res = await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang })
    });
    const data = await res.json();
    if (data.ok) {
      applyPayload(data);
    }
  }

  async function sendMessage(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed || !sessionId) return;

    appendMessage('user', trimmed);
    chatInput.value = '';

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, message: trimmed, lang: currentLang })
      });
      const data = await res.json();
      if (!data.ok) {
        appendMessage('bot', data.error || 'Something went wrong. Please try again.');
        return;
      }
      applyPayload(data);
    } catch {
      appendMessage('bot', 'Network error. Please check if the server is running.');
    }
  }

  async function loadHealth() {
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      engineStatus.textContent = data.llmStatusMessage || 'Local Engine Ready';
      if (data.llmConfigured) engineStatus.classList.add('ready');
    } catch {
      engineStatus.textContent = 'Server offline';
    }
  }

  function setupVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      micBtn.disabled = true;
      micBtn.title = 'Voice input not supported in this browser';
      return;
    }

    micBtn.addEventListener('click', () => {
      if (recognition) {
        recognition.stop();
        return;
      }
      recognition = new SpeechRecognition();
      recognition.lang = SPEECH_LOCALE[currentLang] || 'en-IN';
      recognition.interimResults = false;
      micBtn.classList.add('listening');

      recognition.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        chatInput.value = transcript;
        sendMessage(transcript);
      };
      recognition.onerror = () => {
        micBtn.classList.remove('listening');
        recognition = null;
      };
      recognition.onend = () => {
        micBtn.classList.remove('listening');
        recognition = null;
      };
      recognition.start();
    });
  }

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(chatInput.value);
  });

  restartBtn.addEventListener('click', () => startSession(currentLang));
  printBtn.addEventListener('click', () => window.print());

  ttsToggle.addEventListener('click', () => {
    ttsEnabled = !ttsEnabled;
    ttsToggle.setAttribute('aria-pressed', String(ttsEnabled));
    ttsToggle.textContent = ttsEnabled ? '🔊 Voice On' : '🔇 Voice Off';
  });

  langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      langButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentLang = btn.dataset.lang;
      startSession(currentLang);
    });
  });

  loadHealth();
  setupVoiceInput();
  startSession(currentLang);
})();

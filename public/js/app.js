'use strict';

(function () {
  const SPEECH_LOCALE = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' };
  const STEP_NUMBERS = {
    ASK_LOAN_TYPE: 1,
    ASK_STAGE: 2,
    ASK_AMOUNT: 3,
    ASK_INCOME: 4,
    ASK_BANK: 5,
    DONE: 6
  };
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
  let currentChecklist = null;
  let currentUser = null;
  let savedChecklists = [];
  let authMode = 'login';
  let ttsEnabled = false;
  let recognition = null;

  const messagesEl = document.getElementById('messages');
  const quickRepliesEl = document.getElementById('quickReplies');
  const chatForm = document.getElementById('chatForm');
  const chatInput = document.getElementById('chatInput');
  const stepBadge = document.getElementById('stepBadge');
  const checklistBody = document.getElementById('checklistBody');
  const readinessText = document.getElementById('readinessText');
  const readinessFill = document.getElementById('readinessFill');
  const printBtn = document.getElementById('printBtn');
  const saveChecklistBtn = document.getElementById('saveChecklistBtn');
  const restartBtn = document.getElementById('restartBtn');
  const ttsToggle = document.getElementById('ttsToggle');
  const micBtn = document.getElementById('micBtn');
  const engineStatus = document.getElementById('engineStatus');
  const langButtons = document.querySelectorAll('.lang-btn');
  const stepDots = document.querySelectorAll('.step-dot');

  const panelTabs = document.querySelectorAll('.panel-tab');
  const checklistTab = document.getElementById('checklistTab');
  const savedTab = document.getElementById('savedTab');
  const savedBody = document.getElementById('savedBody');
  const savedCountBadge = document.getElementById('savedCountBadge');

  const authControls = document.getElementById('authControls');
  const authModal = document.getElementById('authModal');
  const authModalTitle = document.getElementById('authModalTitle');
  const closeAuthBtn = document.getElementById('closeAuthBtn');
  const authTabs = document.querySelectorAll('.auth-tab');
  const authForm = document.getElementById('authForm');
  const nameFieldGroup = document.getElementById('nameFieldGroup');
  const authName = document.getElementById('authName');
  const authEmail = document.getElementById('authEmail');
  const authPassword = document.getElementById('authPassword');
  const authError = document.getElementById('authError');
  const authSubmitBtn = document.getElementById('authSubmitBtn');
  const toastEl = document.getElementById('toast');

  const chatView = document.getElementById('chatView');
  const sideView = document.getElementById('sideView');
  const mobileNavBtns = document.querySelectorAll('.mobile-nav-btn[data-mobile-view]');
  const mobileAuthNavBtn = document.getElementById('mobileAuthNavBtn');
  const mobileAuthLabel = document.getElementById('mobileAuthLabel');

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove('hidden');
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => toastEl.classList.add('hidden'), 3200);
  }

  function updateStepper(step) {
    const activeNum = STEP_NUMBERS[step] || 1;
    stepDots.forEach((dot) => {
      const dotNum = Number(dot.dataset.step);
      dot.classList.remove('active', 'done');
      if (dotNum < activeNum || activeNum === 6) {
        dot.classList.add('done');
      }
      if (dotNum === activeNum) {
        dot.classList.add('active');
      }
    });
  }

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

  function updateReadinessProgress() {
    const checkboxes = checklistBody.querySelectorAll('input[type="checkbox"]');
    if (!checkboxes.length) {
      readinessText.textContent = currentChecklist ? 'Mark documents you already have' : 'Complete 5 steps to unlock';
      readinessFill.style.width = '0%';
      return;
    }
    const checkedCount = Array.from(checkboxes).filter((c) => c.checked).length;
    const pct = Math.round((checkedCount / checkboxes.length) * 100);
    readinessFill.style.width = `${pct}%`;
    readinessText.textContent = `${checkedCount} of ${checkboxes.length} documents ready (${pct}%)`;
  }

  function renderChecklist(checklist) {
    currentChecklist = checklist;
    checklistBody.innerHTML = '';

    if (!checklist) {
      printBtn.disabled = true;
      saveChecklistBtn.disabled = true;
      updateReadinessProgress();
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      const p = document.createElement('p');
      p.textContent = 'Answer the 5 questions to generate your personalized bank document checklist.';
      empty.appendChild(p);
      checklistBody.appendChild(empty);
      return;
    }

    printBtn.disabled = false;
    saveChecklistBtn.disabled = false;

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
      checkbox.checked = Boolean(doc.checked);
      checkbox.addEventListener('change', () => {
        doc.checked = checkbox.checked;
        updateReadinessProgress();
      });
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

    updateReadinessProgress();
  }

  function applyPayload(payload) {
    sessionId = payload.sessionId;
    currentLang = payload.lang || currentLang;
    stepBadge.textContent = STEP_LABELS[payload.step] || payload.step;
    updateStepper(payload.step);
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
        appendMessage('bot', data.error || 'Please try again.');
        if (res.status === 429) showToast(data.error);
        return;
      }
      applyPayload(data);
    } catch {
      appendMessage('bot', 'Network error. Please check your connection.');
    }
  }

  function switchSideTab(tabName) {
    panelTabs.forEach((t) => {
      const active = t.dataset.tab === tabName;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    checklistTab.classList.toggle('active', tabName === 'checklist');
    savedTab.classList.toggle('active', tabName === 'saved');
  }

  function renderSavedVault() {
    savedCountBadge.textContent = String(savedChecklists.length);
    savedBody.innerHTML = '';

    if (!currentUser) {
      const box = document.createElement('div');
      box.className = 'empty-state';
      const p = document.createElement('p');
      p.textContent = 'Sign in to save your loan document checklists and access them anytime.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'primary-btn';
      btn.textContent = 'Sign In / Create Account';
      btn.addEventListener('click', () => openAuthModal('login'));
      box.appendChild(p);
      box.appendChild(btn);
      savedBody.appendChild(box);
      return;
    }

    if (savedChecklists.length === 0) {
      const p = document.createElement('p');
      p.className = 'empty-state';
      p.textContent = 'No saved checklists yet. Complete a loan flow and click "Save".';
      savedBody.appendChild(p);
      return;
    }

    savedChecklists.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'saved-card';

      const top = document.createElement('div');
      top.className = 'saved-card-top';
      const title = document.createElement('h4');
      title.textContent = item.schemeName;
      top.appendChild(title);

      const meta = document.createElement('p');
      meta.className = 'saved-meta';
      meta.textContent = `${item.amountFormatted || 'Amount N/A'} · ${item.bank || 'Any Bank'}`;

      const actions = document.createElement('div');
      actions.className = 'saved-actions';

      const loadBtn = document.createElement('button');
      loadBtn.type = 'button';
      loadBtn.className = 'ghost-btn';
      loadBtn.textContent = 'Open Checklist';
      loadBtn.addEventListener('click', () => {
        renderChecklist(item);
        switchSideTab('checklist');
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ghost-btn';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => deleteSavedChecklist(item.id));

      actions.appendChild(loadBtn);
      actions.appendChild(delBtn);

      card.appendChild(top);
      card.appendChild(meta);
      card.appendChild(actions);
      savedBody.appendChild(card);
    });
  }

  async function fetchSavedChecklists() {
    if (!currentUser) {
      savedChecklists = [];
      renderSavedVault();
      return;
    }
    const res = await fetch('/api/checklists');
    const data = await res.json();
    if (data.ok) {
      savedChecklists = data.checklists || [];
      renderSavedVault();
    }
  }

  async function saveCurrentChecklist() {
    if (!currentChecklist) return;
    if (!currentUser) {
      openAuthModal('login');
      showToast('Please sign in to save your checklist.');
      return;
    }
    const res = await fetch('/api/checklists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checklist: currentChecklist })
    });
    const data = await res.json();
    if (data.ok) {
      showToast('Checklist saved to your account!');
      await fetchSavedChecklists();
    } else {
      showToast(data.error || 'Could not save checklist.');
    }
  }

  async function deleteSavedChecklist(id) {
    const res = await fetch(`/api/checklists/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.ok) {
      showToast('Saved checklist removed.');
      await fetchSavedChecklists();
    }
  }

  function renderAuthControls() {
    authControls.innerHTML = '';
    if (!currentUser) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'auth-btn';
      btn.textContent = 'Sign In';
      btn.addEventListener('click', () => openAuthModal('login'));
      authControls.appendChild(btn);
      mobileAuthLabel.textContent = 'Sign In';
      return;
    }

    const pill = document.createElement('div');
    pill.className = 'user-pill';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = currentUser.name;
    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.className = 'logout-btn';
    logoutBtn.textContent = 'Sign Out';
    logoutBtn.addEventListener('click', logoutUser);
    pill.appendChild(nameSpan);
    pill.appendChild(logoutBtn);
    authControls.appendChild(pill);
    mobileAuthLabel.textContent = 'Account';
  }

  function setAuthMode(mode) {
    authMode = mode;
    authError.classList.add('hidden');
    authTabs.forEach((t) => t.classList.toggle('active', t.dataset.authMode === mode));
    const isRegister = mode === 'register';
    nameFieldGroup.classList.toggle('hidden', !isRegister);
    authName.required = isRegister;
    authModalTitle.textContent = isRegister ? 'Create Citizen Account' : 'Sign In to Kaagaz Saathi';
    authSubmitBtn.textContent = isRegister ? 'Create Account' : 'Sign In';
  }

  function openAuthModal(mode = 'login') {
    setAuthMode(mode);
    authModal.classList.remove('hidden');
  }

  function closeAuthModal() {
    authModal.classList.add('hidden');
    authError.classList.add('hidden');
  }

  async function submitAuthForm(e) {
    e.preventDefault();
    authError.classList.add('hidden');
    const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
    const payload = {
      email: authEmail.value.trim(),
      password: authPassword.value,
      preferredLang: currentLang
    };
    if (authMode === 'register') {
      payload.name = authName.value.trim();
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!data.ok) {
      authError.textContent = data.error || 'Authentication failed.';
      authError.classList.remove('hidden');
      return;
    }

    currentUser = data.user;
    authForm.reset();
    closeAuthModal();
    renderAuthControls();
    await fetchSavedChecklists();
    showToast(`Welcome, ${currentUser.name}!`);
  }

  async function logoutUser() {
    await fetch('/api/auth/logout', { method: 'POST' });
    currentUser = null;
    renderAuthControls();
    await fetchSavedChecklists();
    showToast('Signed out.');
  }

  async function loadInitialUser() {
    try {
      const res = await fetch('/api/auth/me');
      const data = await res.json();
      currentUser = data.user || null;
    } catch {
      currentUser = null;
    }
    renderAuthControls();
    await fetchSavedChecklists();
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
  saveChecklistBtn.addEventListener('click', saveCurrentChecklist);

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

  panelTabs.forEach((tab) => {
    tab.addEventListener('click', () => switchSideTab(tab.dataset.tab));
  });

  mobileNavBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.mobileView;
      mobileNavBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (target === 'chat') {
        chatView.classList.add('active');
        sideView.classList.remove('active');
      } else {
        chatView.classList.remove('active');
        sideView.classList.add('active');
        switchSideTab(target);
      }
    });
  });

  mobileAuthNavBtn.addEventListener('click', () => {
    if (currentUser) {
      const wantsLogout = window.confirm(`Signed in as ${currentUser.name} (${currentUser.email}). Sign out?`);
      if (wantsLogout) logoutUser();
    } else {
      openAuthModal('login');
    }
  });

  authTabs.forEach((tab) => {
    tab.addEventListener('click', () => setAuthMode(tab.dataset.authMode));
  });
  closeAuthBtn.addEventListener('click', closeAuthModal);
  authForm.addEventListener('submit', submitAuthForm);

  loadHealth();
  loadInitialUser();
  setupVoiceInput();
  startSession(currentLang);
})();

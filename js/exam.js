// exam.js — Shared exam engine + Admin features (add / edit / delete questions)
// Depends on: theme.js and a per-module questions-data.js loaded before this script

(function () {

  // ── References ───────────────────────────────────────────────────────────────
  var questionsList, progressFill, progressText, answeredCountEl,
      submitBtn, resultsPanel, retryBtn, addModal, addForm, pwModal;

  // ── State ────────────────────────────────────────────────────────────────────
  var answers        = {};
  var submitted      = false;
  var adminUnlocked  = false;   // password verified this session
  var editModeActive = false;   // edit/delete toggle
  var editingId      = null;    // id of question being edited (null = new)
  var pendingAction  = null;    // 'add' | 'edit-mode' — what to do after password OK

  // ── SHA-256 of "admin1234" — change to match your password ───────────────────
  var ADMIN_HASH = 'ac9689e2272427085e35b9d3e3e8bed88cb3434828b43b86fc0596cad4c6e270';

  // ── Helpers ──────────────────────────────────────────────────────────────────
  function escapeHtml(str) {
    var d = document.createElement('div');
    d.appendChild(document.createTextNode(str));
    return d.innerHTML;
  }

  function totalQuestions() { return QUESTIONS_DATA.questions.length; }
  function answeredCount()  { return Object.keys(answers).length; }

  function hashPassword(pw) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(pw))
      .then(function (buf) {
        return Array.from(new Uint8Array(buf))
          .map(function (b) { return b.toString(16).padStart(2, '0'); })
          .join('');
      });
  }

  // ── Merge localStorage extra questions ───────────────────────────────────────
  function loadStoredQuestions() {
    var labId   = QUESTIONS_DATA.labId;
    // Filter out questions deleted by the admin
    var deleted = JSON.parse(localStorage.getItem('gcp-deleted-questions-' + labId) || '[]');
    if (deleted.length) {
      QUESTIONS_DATA.questions = QUESTIONS_DATA.questions.filter(function (q) {
        return deleted.indexOf(q.id) === -1;
      });
    }
    // Append any extra questions added by the admin
    var extra = JSON.parse(localStorage.getItem('gcp-extra-questions-' + labId) || '[]');
    extra.forEach(function (q) { QUESTIONS_DATA.questions.push(q); });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  CARD RENDERING
  // ─────────────────────────────────────────────────────────────────────────────
  function buildCard(q, idx) {
    var card = document.createElement('div');
    card.className = 'question-card';
    card.id = 'question-' + q.id;

    var optionsHtml = q.options.map(function (opt, i) {
      var letter = String.fromCharCode(65 + i);
      return '<li>' +
        '<label class="option-label">' +
          '<input class="option-radio" type="radio" name="q' + q.id + '" value="' + i + '" aria-label="Option ' + letter + ': ' + escapeHtml(opt) + '">' +
          '<span class="option-text"><strong>' + letter + '.</strong> ' + escapeHtml(opt) + '</span>' +
        '</label>' +
      '</li>';
    }).join('');

    card.innerHTML =
      '<div class="question-header">' +
        '<span class="question-number">' + (idx + 1) + '</span>' +
        '<p class="question-text">' + escapeHtml(q.question) + '</p>' +
        // Admin controls — hidden until edit mode is active
        '<div class="card-admin-controls">' +
          '<button type="button" class="card-admin-btn card-edit-btn" title="Edit question" aria-label="Edit question">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>' +
            'Edit' +
          '</button>' +
          '<button type="button" class="card-admin-btn card-delete-btn" title="Delete question" aria-label="Delete question">' +
            '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>' +
            'Delete' +
          '</button>' +
        '</div>' +
      '</div>' +
      '<ul class="options-list">' + optionsHtml + '</ul>';

    card.querySelectorAll('.option-radio').forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (submitted) return;
        answers[q.id] = parseInt(radio.value, 10);
        card.classList.add('answered');
        updateProgress();
        updateSubmitBtn();
      });
    });

    // Edit button
    card.querySelector('.card-edit-btn').addEventListener('click', function () {
      openEditQuestion(q.id);
    });

    // Delete button
    card.querySelector('.card-delete-btn').addEventListener('click', function () {
      openDeleteConfirm(card, q.id);
    });

    return card;
  }

  function renderQuestions() {
    if (QUESTIONS_DATA.questions.length === 0) {
      showEmptyState();
      return;
    }
    var frag = document.createDocumentFragment();
    QUESTIONS_DATA.questions.forEach(function (q, idx) {
      frag.appendChild(buildCard(q, idx));
    });
    questionsList.appendChild(frag);
  }

  function showEmptyState() {
    questionsList.innerHTML = '';
    var empty = document.createElement('div');
    empty.id        = 'questions-empty-state';
    empty.className = 'questions-empty-state';
    empty.innerHTML =
      '<div class="empty-state-icon" aria-hidden="true">📋</div>' +
      '<p class="empty-state-title">No questions yet</p>' +
      '<p class="empty-state-text">Use the lock icon in the header to add the first question.</p>' +
      '<button type="button" class="aq-btn-submit empty-add-btn" id="empty-add-btn">+ Add Question</button>';
    questionsList.appendChild(empty);
    // Wire the button — same password gate as the header lock
    document.getElementById('empty-add-btn').addEventListener('click', handleLockClick);
  }

  function hideEmptyState() {
    var empty = document.getElementById('questions-empty-state');
    if (empty) empty.remove();
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  EXAM FLOW
  // ─────────────────────────────────────────────────────────────────────────────
  function updateProgress() {
    var done  = answeredCount();
    var total = totalQuestions();
    var pct   = total > 0 ? Math.round((done / total) * 100) : 0;
    progressFill.style.width = pct + '%';
    progressText.textContent = done + ' / ' + total + ' answered';
    answeredCountEl.innerHTML =
      '<strong>' + done + '</strong> of <strong>' + total + '</strong> questions answered';
  }

  function updateSubmitBtn() {
    var all = totalQuestions() > 0 && answeredCount() === totalQuestions();
    submitBtn.disabled = !all;
  }

  function gradeExam() {
    var correct = 0;
    var total   = totalQuestions();
    QUESTIONS_DATA.questions.forEach(function (q) {
      if (answers[q.id] === q.correct) correct++;
    });
    var score  = Math.round((correct / total) * 100);
    var passed = score >= (QUESTIONS_DATA.passingScore || 60);
    showResults(score, correct, total, passed);
    showReview();
    if (passed) markLabComplete(QUESTIONS_DATA.labId);
  }

  function showResults(score, correct, total, passed) {
    resultsPanel.querySelector('.results-score-value').textContent = score + '%';
    resultsPanel.querySelector('.results-score-ring').className =
      'results-score-ring ' + (passed ? 'pass' : 'fail');

    var verdict  = resultsPanel.querySelector('.results-verdict');
    var subtitle = resultsPanel.querySelector('.results-subtitle');
    if (passed) {
      verdict.textContent  = '🎉 Exam Passed!';
      verdict.className    = 'results-verdict pass';
      subtitle.textContent = 'Congratulations! You scored ' + score + '% — minimum required is ' + (QUESTIONS_DATA.passingScore || 60) + '%.';
    } else {
      verdict.textContent  = 'Exam Not Passed';
      verdict.className    = 'results-verdict fail';
      subtitle.textContent = 'You scored ' + score + '%. You need at least ' + (QUESTIONS_DATA.passingScore || 60) + '% to pass. Review the answers below and try again.';
    }

    var sc = document.getElementById('stat-correct');
    var sw = document.getElementById('stat-wrong');
    var ss = document.getElementById('stat-score');
    if (sc) sc.textContent = correct;
    if (sw) sw.textContent = total - correct;
    if (ss) ss.textContent = score + '%';

    if (retryBtn) retryBtn.style.display = passed ? 'none' : '';
    resultsPanel.classList.add('visible');
    resultsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function showReview() {
    submitted = true;
    QUESTIONS_DATA.questions.forEach(function (q) {
      var card   = document.getElementById('question-' + q.id);
      var chosen = answers[q.id];
      var right  = chosen === q.correct;
      card.classList.add(right ? 'review-correct' : 'review-wrong');
      card.querySelectorAll('.option-radio').forEach(function (r) { r.disabled = true; });
      card.querySelectorAll('.option-label').forEach(function (label, i) {
        if (i === q.correct)             label.classList.add('review-correct-answer');
        else if (i === chosen && !right) label.classList.add('review-wrong-answer');
      });
      var expBox = document.createElement('div');
      expBox.className = 'explanation-box';
      expBox.innerHTML = '<span class="explanation-label">Explanation</span>' + escapeHtml(q.explanation);
      card.appendChild(expBox);
    });
    document.querySelector('.exam-submit-bar').style.display = 'none';
  }

  function markLabComplete(labId) {
    var data = JSON.parse(localStorage.getItem('gcp-exams-completed') || '{}');
    data[labId] = true;
    localStorage.setItem('gcp-exams-completed', JSON.stringify(data));
  }

  function retryExam() { window.location.reload(); }

  // ─────────────────────────────────────────────────────────────────────────────
  //  PASSWORD MODAL
  // ─────────────────────────────────────────────────────────────────────────────
  function buildPasswordModal() {
    pwModal = document.createElement('div');
    pwModal.id        = 'pw-modal';
    pwModal.className = 'aq-overlay';
    pwModal.setAttribute('role', 'dialog');
    pwModal.setAttribute('aria-modal', 'true');
    pwModal.setAttribute('aria-labelledby', 'pw-modal-title');
    pwModal.hidden = true;
    pwModal.innerHTML =
      '<div class="aq-box pw-box">' +
        '<div class="aq-header">' +
          '<div class="pw-header-left">' +
            '<div class="pw-lock-icon" aria-hidden="true">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>' +
            '</div>' +
            '<h2 class="aq-title" id="pw-modal-title">Admin Access</h2>' +
          '</div>' +
          '<button class="aq-close" id="pw-close-btn" type="button" aria-label="Close">&times;</button>' +
        '</div>' +
        '<p class="pw-subtitle" id="pw-subtitle">Enter the admin password to continue.</p>' +
        '<form id="pw-form" novalidate>' +
          '<div class="aq-field">' +
            '<label class="aq-label" for="pw-input">Password <span class="aq-required">*</span></label>' +
            '<div class="pw-input-wrap">' +
              '<input id="pw-input" class="aq-input pw-input" type="password" placeholder="Enter password…" autocomplete="current-password" required />' +
              '<button type="button" class="pw-show-btn" id="pw-show-btn" aria-label="Show password" title="Show password">' +
                '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>' +
              '</button>' +
            '</div>' +
          '</div>' +
          '<p class="aq-error" id="pw-error" role="alert" aria-live="polite"></p>' +
          '<div class="aq-actions">' +
            '<button type="button" class="aq-btn-cancel" id="pw-cancel-btn">Cancel</button>' +
            '<button type="submit" class="aq-btn-submit" id="pw-submit-btn">Unlock</button>' +
          '</div>' +
        '</form>' +
      '</div>';

    document.body.appendChild(pwModal);

    document.getElementById('pw-close-btn').addEventListener('click', closePwModal);
    document.getElementById('pw-cancel-btn').addEventListener('click', closePwModal);
    pwModal.addEventListener('click', function (e) { if (e.target === pwModal) closePwModal(); });

    document.getElementById('pw-show-btn').addEventListener('click', function () {
      var input = document.getElementById('pw-input');
      var showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      this.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    });

    document.getElementById('pw-form').addEventListener('submit', function (e) {
      e.preventDefault();
      verifyPassword();
    });
  }

  function openPwModal(action, subtitleText) {
    pendingAction = action || 'add';
    document.getElementById('pw-input').value = '';
    document.getElementById('pw-error').textContent = '';
    document.getElementById('pw-subtitle').textContent =
      subtitleText || 'Enter the admin password to continue.';
    pwModal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { document.getElementById('pw-input').focus(); }, 50);
  }

  function closePwModal() {
    pwModal.hidden = true;
    document.body.style.overflow = '';
    pendingAction = null;
  }

  function verifyPassword() {
    var pw      = document.getElementById('pw-input').value;
    var errorEl = document.getElementById('pw-error');
    var btn     = document.getElementById('pw-submit-btn');
    if (!pw) { errorEl.textContent = 'Please enter the password.'; return; }

    btn.disabled = true;
    btn.textContent = 'Verifying…';

    hashPassword(pw).then(function (hash) {
      btn.disabled = false;
      btn.textContent = 'Unlock';

      if (hash === ADMIN_HASH) {
        adminUnlocked = true;
        closePwModal();
        updateLockIcon(true);

        if (pendingAction === 'add') {
          openAddModal(null);
        } else if (pendingAction === 'edit-mode') {
          activateEditMode();
        }
        pendingAction = null;
      } else {
        errorEl.textContent = 'Incorrect password. Please try again.';
        document.getElementById('pw-input').value = '';
        document.getElementById('pw-input').focus();
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'Unlock';
      errorEl.textContent = 'An error occurred. Please try again.';
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  EDIT MODE
  // ─────────────────────────────────────────────────────────────────────────────
  function activateEditMode() {
    editModeActive = true;
    questionsList.classList.add('edit-mode-on');
    var editBtn = document.getElementById('admin-edit-btn');
    if (editBtn) {
      editBtn.classList.add('edit-mode-active');
      editBtn.setAttribute('aria-pressed', 'true');
      editBtn.setAttribute('title', 'Edit mode ON — click to turn off');
    }
    showEditBanner(true);
  }

  function deactivateEditMode() {
    editModeActive = false;
    questionsList.classList.remove('edit-mode-on');
    var editBtn = document.getElementById('admin-edit-btn');
    if (editBtn) {
      editBtn.classList.remove('edit-mode-active');
      editBtn.setAttribute('aria-pressed', 'false');
      editBtn.setAttribute('title', 'Admin: edit questions');
    }
    document.querySelectorAll('.delete-confirm').forEach(function (el) { el.remove(); });
    showEditBanner(false);
  }

  function toggleEditMode() {
    if (editModeActive) {
      deactivateEditMode();
    } else {
      if (adminUnlocked) {
        activateEditMode();
      } else {
        openPwModal('edit-mode', 'Enter the admin password to enable edit mode.');
      }
    }
  }

  function showEditBanner(show) {
    var existing = document.getElementById('edit-mode-banner');
    if (!show) {
      if (existing) existing.remove();
      return;
    }
    if (existing) return;
    var banner = document.createElement('div');
    banner.id        = 'edit-mode-banner';
    banner.className = 'edit-mode-banner';
    banner.setAttribute('role', 'status');
    banner.innerHTML =
      '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>' +
      '<span>Edit mode active — you can edit or delete questions</span>' +
      '<button type="button" class="edit-banner-close" aria-label="Exit edit mode" title="Exit edit mode">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
      '</button>';
    banner.querySelector('.edit-banner-close').addEventListener('click', deactivateEditMode);
    // Insert at the top of the exam main container
    var main = document.querySelector('.exam-main .container');
    if (main) main.insertBefore(banner, main.firstChild);
    else document.body.insertBefore(banner, document.body.firstChild);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  DELETE QUESTION
  // ─────────────────────────────────────────────────────────────────────────────
  function openDeleteConfirm(card, qId) {
    // Remove any existing confirm on other cards
    document.querySelectorAll('.delete-confirm').forEach(function (el) { el.remove(); });

    var confirm = document.createElement('div');
    confirm.className = 'delete-confirm';
    confirm.setAttribute('role', 'alert');
    confirm.innerHTML =
      '<p class="delete-confirm-text">Delete this question permanently?</p>' +
      '<div class="delete-confirm-actions">' +
        '<button type="button" class="delete-btn-cancel">Cancel</button>' +
        '<button type="button" class="delete-btn-confirm">Yes, delete</button>' +
      '</div>';

    confirm.querySelector('.delete-btn-cancel').addEventListener('click', function () {
      confirm.remove();
    });
    confirm.querySelector('.delete-btn-confirm').addEventListener('click', function () {
      deleteQuestion(qId);
    });

    card.appendChild(confirm);
    confirm.querySelector('.delete-btn-confirm').focus();
  }

  function deleteQuestion(qId) {
    // Persist deletion so it survives page reload
    var delKey  = 'gcp-deleted-questions-' + QUESTIONS_DATA.labId;
    var deleted = JSON.parse(localStorage.getItem(delKey) || '[]');
    if (deleted.indexOf(qId) === -1) {
      deleted.push(qId);
      localStorage.setItem(delKey, JSON.stringify(deleted));
    }

    // Also remove from extras list if it was an added question
    var extraKey = 'gcp-extra-questions-' + QUESTIONS_DATA.labId;
    var extra    = JSON.parse(localStorage.getItem(extraKey) || '[]');
    extra = extra.filter(function (q) { return q.id !== qId; });
    localStorage.setItem(extraKey, JSON.stringify(extra));

    // Remove from live data and DOM
    QUESTIONS_DATA.questions = QUESTIONS_DATA.questions.filter(function (q) {
      return q.id !== qId;
    });
    var card = document.getElementById('question-' + qId);
    if (card) card.remove();

    renumberCards();
    updateProgress();
    updateSubmitBtn();
    if (QUESTIONS_DATA.questions.length === 0) showEmptyState();
  }

  function renumberCards() {
    var cards = questionsList.querySelectorAll('.question-card');
    cards.forEach(function (card, i) {
      var numEl = card.querySelector('.question-number');
      if (numEl) numEl.textContent = i + 1;
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  ADD / EDIT QUESTION MODAL
  // ─────────────────────────────────────────────────────────────────────────────
  var optionCount        = 0;
  var correctOptionIndex = -1;

  function buildAddQuestionUI() {
    var modal = document.createElement('div');
    modal.id        = 'add-question-modal';
    modal.className = 'aq-overlay';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'aq-modal-title');
    modal.hidden = true;
    modal.innerHTML =
      '<div class="aq-box">' +
        '<div class="aq-header">' +
          '<h2 class="aq-title" id="aq-modal-title">Add New Question</h2>' +
          '<button class="aq-close" id="aq-close-btn" type="button" aria-label="Close">&times;</button>' +
        '</div>' +
        '<form id="aq-form" novalidate>' +
          '<div class="aq-field">' +
            '<label class="aq-label" for="aq-question">Question <span class="aq-required">*</span></label>' +
            '<textarea id="aq-question" class="aq-textarea" rows="3" placeholder="Type your question here…" required></textarea>' +
          '</div>' +
          '<div class="aq-field">' +
            '<label class="aq-label">Answer Options <span class="aq-required">*</span></label>' +
            '<p class="aq-hint">Click the circle on the left to mark the correct answer.</p>' +
            '<div id="aq-options-list" class="aq-options-list"></div>' +
            '<button type="button" id="aq-add-option-btn" class="aq-add-option-btn">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>' +
              ' Add option' +
            '</button>' +
          '</div>' +
          '<div class="aq-field">' +
            '<label class="aq-label" for="aq-explanation">Explanation <span class="aq-hint-inline">(shown after answering)</span></label>' +
            '<textarea id="aq-explanation" class="aq-textarea" rows="2" placeholder="Explain why the correct answer is right…"></textarea>' +
          '</div>' +
          '<p class="aq-error" id="aq-error" role="alert" aria-live="polite"></p>' +
          '<div class="aq-actions">' +
            '<button type="button" class="aq-btn-cancel" id="aq-cancel-btn">Cancel</button>' +
            '<button type="submit" class="aq-btn-submit" id="aq-submit-btn">Save Question</button>' +
          '</div>' +
        '</form>' +
        '<div class="aq-success" id="aq-success" hidden>' +
          '<div class="aq-success-icon">✓</div>' +
          '<p class="aq-success-title" id="aq-success-title">Question Saved!</p>' +
          '<div class="aq-actions">' +
            '<button type="button" class="aq-btn-submit" id="aq-done-btn">Close & Reload</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);
    addModal = modal;
    addForm  = document.getElementById('aq-form');

    document.getElementById('aq-close-btn').addEventListener('click', closeAddModal);
    document.getElementById('aq-cancel-btn').addEventListener('click', closeAddModal);
    document.getElementById('aq-done-btn').addEventListener('click', function () {
      closeAddModal();
      window.location.reload();
    });
    modal.addEventListener('click', function (e) { if (e.target === modal) closeAddModal(); });
    document.getElementById('aq-add-option-btn').addEventListener('click', addOptionRow);
    addForm.addEventListener('submit', function (e) { e.preventDefault(); submitQuestion(); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (addModal && !addModal.hidden) closeAddModal();
        if (pwModal  && !pwModal.hidden)  closePwModal();
      }
    });
  }

  // ── Open add modal — pass null for new, qId to edit ──────────────────────────
  function openAddModal(qId) {
    editingId = qId || null;

    // Reset form
    addForm.reset();
    addForm.hidden = false;
    document.getElementById('aq-success').hidden = true;
    document.getElementById('aq-error').textContent = '';
    document.getElementById('aq-options-list').innerHTML = '';
    document.getElementById('aq-add-option-btn').disabled = false;
    correctOptionIndex = -1;
    optionCount = 0;

    if (editingId !== null) {
      // Edit mode: pre-fill with existing question data
      var q = QUESTIONS_DATA.questions.filter(function (x) { return x.id === editingId; })[0];
      document.getElementById('aq-modal-title').textContent = 'Edit Question';
      document.getElementById('aq-submit-btn').textContent  = 'Update Question';
      document.getElementById('aq-question').value    = q.question;
      document.getElementById('aq-explanation').value = q.explanation || '';
      q.options.forEach(function (opt) { addOptionRow(opt); });
      markCorrect(q.correct);
    } else {
      document.getElementById('aq-modal-title').textContent = 'Add New Question';
      document.getElementById('aq-submit-btn').textContent  = 'Save Question';
      addOptionRow(); addOptionRow(); addOptionRow();
    }

    addModal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { document.getElementById('aq-question').focus(); }, 50);
  }

  function openEditQuestion(qId) {
    openAddModal(qId);
  }

  function closeAddModal() {
    addModal.hidden = true;
    document.body.style.overflow = '';
    editingId = null;
  }

  // ── Option row helpers ────────────────────────────────────────────────────────
  function addOptionRow(prefillValue) {
    var list   = document.getElementById('aq-options-list');
    var idx    = optionCount;
    var letter = String.fromCharCode(65 + idx);

    var row = document.createElement('div');
    row.className   = 'aq-option-row';
    row.dataset.idx = idx;
    row.innerHTML =
      '<button type="button" class="aq-correct-btn" title="Mark as correct" aria-label="Mark option ' + letter + ' as correct">' +
        '<span class="aq-correct-indicator"></span>' +
      '</button>' +
      '<span class="aq-option-letter">' + letter + '.</span>' +
      '<input type="text" class="aq-option-input" placeholder="Option ' + letter + '…" required />' +
      '<button type="button" class="aq-remove-btn" aria-label="Remove option ' + letter + '" title="Remove option">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
      '</button>';

    if (prefillValue) row.querySelector('.aq-option-input').value = prefillValue;

    row.querySelector('.aq-correct-btn').addEventListener('click', function () { markCorrect(idx); });
    row.querySelector('.aq-remove-btn').addEventListener('click',  function () { removeOptionRow(row, idx); });

    list.appendChild(row);
    optionCount++;
    document.getElementById('aq-add-option-btn').disabled = optionCount >= 6;
  }

  function markCorrect(idx) {
    correctOptionIndex = idx;
    document.querySelectorAll('.aq-option-row').forEach(function (row) {
      var isThis = parseInt(row.dataset.idx, 10) === idx;
      row.querySelector('.aq-correct-btn').classList.toggle('is-correct', isThis);
      row.classList.toggle('is-correct-row', isThis);
    });
  }

  function removeOptionRow(row, removedIdx) {
    row.remove();
    if (correctOptionIndex === removedIdx) correctOptionIndex = -1;
    var rows = document.querySelectorAll('.aq-option-row');
    rows.forEach(function (r, i) {
      var letter = String.fromCharCode(65 + i);
      r.dataset.idx = i;
      r.querySelector('.aq-option-letter').textContent = letter + '.';
      r.querySelector('.aq-option-input').placeholder  = 'Option ' + letter + '…';
      r.querySelector('.aq-correct-btn').onclick = function () { markCorrect(i); };
      r.querySelector('.aq-remove-btn').onclick  = function () { removeOptionRow(r, i); };
    });
    optionCount = rows.length;
    if (correctOptionIndex > optionCount - 1) correctOptionIndex = -1;
    document.getElementById('aq-add-option-btn').disabled = optionCount >= 6;
  }

  // ── Save / update question ────────────────────────────────────────────────────
  function submitQuestion() {
    var errorEl      = document.getElementById('aq-error');
    errorEl.textContent = '';
    var questionText = document.getElementById('aq-question').value.trim();
    var explanation  = document.getElementById('aq-explanation').value.trim();
    var optionRows   = document.querySelectorAll('#aq-options-list .aq-option-row');
    var options      = [];
    var valid        = true;

    optionRows.forEach(function (row) {
      var val = row.querySelector('.aq-option-input').value.trim();
      if (!val) valid = false;
      options.push(val);
    });

    if (!questionText)          { errorEl.textContent = 'Please enter a question.';                     return; }
    if (options.length < 2)     { errorEl.textContent = 'Add at least 2 answer options.';               return; }
    if (!valid)                  { errorEl.textContent = 'All option fields must be filled in.';         return; }
    if (correctOptionIndex < 0) { errorEl.textContent = 'Click the circle next to the correct answer.'; return; }

    if (editingId !== null) {
      // UPDATE existing question
      var q = QUESTIONS_DATA.questions.filter(function (x) { return x.id === editingId; })[0];
      if (q) {
        q.question    = questionText;
        q.options     = options;
        q.correct     = correctOptionIndex;
        q.explanation = explanation || 'No explanation provided.';
        // Rebuild card in DOM
        rebuildCard(q);
      }
      document.getElementById('aq-success-title').textContent = 'Question Updated!';
    } else {
      // ADD new question
      var newQ = {
        id:          Date.now(),
        question:    questionText,
        options:     options,
        correct:     correctOptionIndex,
        explanation: explanation || 'No explanation provided.'
      };
      var key   = 'gcp-extra-questions-' + QUESTIONS_DATA.labId;
      var extra = JSON.parse(localStorage.getItem(key) || '[]');
      extra.push(newQ);
      localStorage.setItem(key, JSON.stringify(extra));
      QUESTIONS_DATA.questions.push(newQ);
      // Append new card
      var newCard = buildCard(newQ, QUESTIONS_DATA.questions.length - 1);
      hideEmptyState();
      questionsList.appendChild(newCard);
      document.getElementById('aq-success-title').textContent = 'Question Added!';
    }

    updateProgress();
    updateSubmitBtn();
    addForm.hidden = true;
    document.getElementById('aq-success').hidden = false;
  }

  function rebuildCard(q) {
    var oldCard = document.getElementById('question-' + q.id);
    if (!oldCard) return;
    var idx     = Array.from(questionsList.querySelectorAll('.question-card')).indexOf(oldCard);
    var newCard = buildCard(q, idx);
    questionsList.replaceChild(newCard, oldCard);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  HEADER ICON HELPERS
  // ─────────────────────────────────────────────────────────────────────────────
  function updateLockIcon(unlocked) {
    var icon = document.getElementById('admin-lock-icon');
    if (!icon) return;
    if (unlocked) {
      icon.innerHTML =
        '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>' +
        '<path d="M7 11V7a5 5 0 0 1 9.9-1"/>';
      icon.parentElement.setAttribute('title', 'Add Question (Admin)');
      icon.parentElement.style.color = 'var(--color-brand-primary)';
    }
  }

  function handleLockClick() {
    if (adminUnlocked) {
      openAddModal(null);
    } else {
      openPwModal('add', 'Enter the admin password to add a question.');
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  INIT
  // ─────────────────────────────────────────────────────────────────────────────
  function init() {
    Theme.init();
    var themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) themeBtn.addEventListener('click', Theme.toggle);

    questionsList   = document.getElementById('questions-list');
    progressFill    = document.getElementById('progress-fill');
    progressText    = document.getElementById('progress-text');
    answeredCountEl = document.getElementById('answered-count');
    submitBtn       = document.getElementById('btn-submit');
    resultsPanel    = document.getElementById('results-panel');
    retryBtn        = document.getElementById('btn-retry');

    if (!QUESTIONS_DATA || !questionsList) return;

    var titleEl = document.getElementById('exam-title');
    if (titleEl) titleEl.textContent = QUESTIONS_DATA.title;

    loadStoredQuestions();
    renderQuestions();
    updateProgress();
    updateSubmitBtn();

    submitBtn.addEventListener('click', gradeExam);
    if (retryBtn) retryBtn.addEventListener('click', retryExam);

    buildPasswordModal();
    buildAddQuestionUI();

    var lockBtn = document.getElementById('admin-lock-btn');
    if (lockBtn) lockBtn.addEventListener('click', handleLockClick);

    var editBtn = document.getElementById('admin-edit-btn');
    if (editBtn) editBtn.addEventListener('click', toggleEditMode);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();

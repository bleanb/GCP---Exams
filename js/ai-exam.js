// ai-exam.js — AI Exam Generator
// Requires: ai-config.js, simulations-data.js, and all questions-data files (loaded dynamically)

(function () {

  var generateBtn, statusEl, examContainer, loadingEl;
  var generatedQuestions = [];
  var answers            = {};
  var submitted          = false;

  // Collect all questions from SIMULATIONS_DATA question banks loaded inline
  // We'll pass a summary to Claude and ask it to create new exam-style questions
  var ALL_TOPICS = [
    'Compute Engine (VMs, instance templates, managed instance groups, autoscaling, preemptible VMs)',
    'Google Kubernetes Engine (GKE clusters, node pools, deployments, services, DaemonSets, autoscaling)',
    'Cloud Storage (storage classes: Standard, Nearline, Coldline, Archive; lifecycle policies; signed URLs)',
    'IAM (roles, service accounts, custom roles, OS Login, groups, principle of least privilege)',
    'Cloud SQL, Cloud Spanner, Cloud Bigtable, Firestore, BigQuery (choosing the right database)',
    'Networking (VPC, subnets, firewall rules, load balancers, Cloud VPN, Shared VPC, VPC peering)',
    'App Engine (Standard vs Flexible, traffic splitting, versions, deployment)',
    'Cloud Run and Cloud Functions (serverless, triggers, Pub/Sub integration)',
    'Cloud Logging and Monitoring (log sinks, audit logs, Stackdriver, budget alerts)',
    'Deployment Manager and Terraform (IaC, configuration files, preview, update)',
    'BigQuery (job roles, cost control, dry run, external tables, flat-rate vs on-demand)',
    'Billing (billing accounts, linking projects, budget alerts, cost consolidation)',
    'Cloud Pub/Sub (topics, subscriptions, push vs pull, integration with Cloud Run)',
    'GCP Organization hierarchy (organization, folders, projects, resource hierarchy)',
    'Container Registry and artifact management',
    'AI Infrastructure (GPUs, TPUs, Vertex AI deployment types)'
  ];

  var SYSTEM_PROMPT =
    'You are an expert Google Cloud Platform (GCP) Associate Cloud Engineer (ACE) exam question writer. ' +
    'Generate exam-style multiple choice questions that test real knowledge required for the ACE exam. ' +
    'Each question must have exactly 4 answer options (A, B, C, D), one correct answer, and a brief explanation. ' +
    'Questions should be scenario-based, realistic, and cover practical GCP usage. ' +
    'Return ONLY valid JSON — no markdown, no code blocks, no extra text. ' +
    'The JSON must be an array of objects with this exact structure: ' +
    '[{"id":1,"question":"...","options":["A. ...","B. ...","C. ...","D. ..."],"correct":0,"explanation":"..."}] ' +
    'where "correct" is the 0-based index of the correct option.';

  // ── Init ──────────────────────────────────────────────────────────────────────
  function init() {
    Theme.init();
    var themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) themeBtn.addEventListener('click', Theme.toggle);

    generateBtn  = document.getElementById('ai-generate-btn');
    statusEl     = document.getElementById('ai-status');
    examContainer = document.getElementById('ai-exam-container');
    loadingEl    = document.getElementById('ai-loading');

    if (generateBtn) generateBtn.addEventListener('click', generateExam);

    // Topic chips
    document.querySelectorAll('.topic-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        chip.classList.toggle('active');
        chip.setAttribute('aria-pressed', chip.classList.contains('active') ? 'true' : 'false');
      });
    });

    // Select / deselect all
    var selectAll = document.getElementById('select-all-topics');
    if (selectAll) {
      selectAll.addEventListener('click', function () {
        var all = document.querySelectorAll('.topic-chip');
        var anyInactive = Array.from(all).some(function (c) { return !c.classList.contains('active'); });
        all.forEach(function (c) {
          c.classList.toggle('active', anyInactive);
          c.setAttribute('aria-pressed', anyInactive ? 'true' : 'false');
        });
        selectAll.textContent = anyInactive ? 'Deselect All' : 'Select All';
      });
    }
  }

  // ── Generate exam ─────────────────────────────────────────────────────────────
  function generateExam() {
    if (!window.AI_CONFIG || !AI_CONFIG.apiKey || AI_CONFIG.apiKey === 'YOUR_API_KEY_HERE') {
      showStatus('⚠️ Please open js/ai-config.js and paste your Claude API key first.', 'error');
      return;
    }

    var selectedTopics = getSelectedTopics();
    if (selectedTopics.length === 0) {
      showStatus('Please select at least one topic.', 'error');
      return;
    }

    var questionCount = parseInt(document.getElementById('question-count').value, 10) || 10;
    var difficulty    = document.getElementById('difficulty-select').value;

    generateBtn.disabled = true;
    generateBtn.innerHTML = '<span class="btn-spinner"></span> Generating…';
    examContainer.innerHTML = '';
    examContainer.hidden = true;
    submitted = false;
    answers   = {};
    loadingEl.hidden = false;

    var prompt =
      'Generate exactly ' + questionCount + ' unique, ' + difficulty + '-difficulty ACE certification exam questions. ' +
      'Focus ONLY on these GCP topics:\n' + selectedTopics.map(function (t) { return '- ' + t; }).join('\n') + '\n\n' +
      'Make the questions varied in style (scenario-based, command-line, architecture decisions). ' +
      'Return only the JSON array, nothing else.';

    fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type':      'application/json',
        'x-api-key':         AI_CONFIG.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model:      AI_CONFIG.model || 'claude-haiku-4-5-20251001',
        max_tokens: AI_CONFIG.examMaxTokens || 4096,
        system:     SYSTEM_PROMPT,
        messages:   [{ role: 'user', content: prompt }]
      })
    })
    .then(function (res) { return res.json(); })
    .then(function (data) {
      loadingEl.hidden = true;
      generateBtn.disabled = false;
      generateBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> Generate New Exam';

      if (data.error) {
        showStatus('API error: ' + (data.error.message || JSON.stringify(data.error)), 'error');
        return;
      }

      var raw = data.content && data.content[0] ? data.content[0].text.trim() : '';
      // Strip markdown code fences if present
      raw = raw.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/i, '').trim();

      try {
        generatedQuestions = JSON.parse(raw);
        renderGeneratedExam(generatedQuestions);
        showStatus('', '');
      } catch (e) {
        showStatus('Could not parse the AI response. Try generating again.', 'error');
        console.error('Parse error:', e, '\nRaw:', raw);
      }
    })
    .catch(function (err) {
      loadingEl.hidden = true;
      generateBtn.disabled = false;
      generateBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> Generate New Exam';
      showStatus('Network error. Check your connection and try again.', 'error');
      console.error(err);
    });
  }

  // ── Render exam ───────────────────────────────────────────────────────────────
  function renderGeneratedExam(questions) {
    examContainer.innerHTML = '';
    examContainer.hidden = false;
    answers   = {};
    submitted = false;

    var frag = document.createDocumentFragment();

    questions.forEach(function (q, idx) {
      var card = document.createElement('div');
      card.className = 'question-card';
      card.id = 'aiq-' + idx;

      var optHtml = q.options.map(function (opt, i) {
        return '<li>' +
          '<label class="option-label">' +
            '<input class="option-radio" type="radio" name="aiq' + idx + '" value="' + i + '" aria-label="' + opt.replace(/"/g,'\'') + '">' +
            '<span class="option-text">' + escapeHtml(opt) + '</span>' +
          '</label>' +
        '</li>';
      }).join('');

      card.innerHTML =
        '<div class="question-header">' +
          '<span class="question-number">' + (idx + 1) + '</span>' +
          '<p class="question-text">' + escapeHtml(q.question) + '</p>' +
        '</div>' +
        '<ul class="options-list">' + optHtml + '</ul>';

      card.querySelectorAll('.option-radio').forEach(function (radio) {
        radio.addEventListener('change', function () {
          if (submitted) return;
          answers[idx] = parseInt(radio.value, 10);
          card.classList.add('answered');
          updateSubmitBtn(questions.length);
        });
      });

      frag.appendChild(card);
    });

    // Submit bar
    var bar = document.createElement('div');
    bar.className = 'exam-submit-bar';
    bar.id = 'ai-submit-bar';
    bar.innerHTML =
      '<p class="exam-answered-count" id="ai-answered-count" role="status" aria-live="polite">' +
        '<strong>0</strong> of <strong>' + questions.length + '</strong> questions answered' +
      '</p>' +
      '<button id="ai-submit-btn" class="btn-submit" type="button" disabled>' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>' +
        ' Submit Exam' +
      '</button>';

    examContainer.appendChild(frag);
    examContainer.appendChild(bar);

    document.getElementById('ai-submit-btn').addEventListener('click', function () { gradeExam(questions); });
    examContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function updateSubmitBtn(total) {
    var done   = Object.keys(answers).length;
    var count  = document.getElementById('ai-answered-count');
    var btn    = document.getElementById('ai-submit-btn');
    if (count) count.innerHTML = '<strong>' + done + '</strong> of <strong>' + total + '</strong> questions answered';
    if (btn)   btn.disabled = done < total;
  }

  // ── Grade ─────────────────────────────────────────────────────────────────────
  function gradeExam(questions) {
    submitted = true;
    var correct = 0;
    questions.forEach(function (q, idx) {
      var card   = document.getElementById('aiq-' + idx);
      var chosen = answers[idx];
      var right  = chosen === q.correct;
      if (right) correct++;

      card.classList.add(right ? 'review-correct' : 'review-wrong');
      card.querySelectorAll('.option-radio').forEach(function (r) { r.disabled = true; });
      card.querySelectorAll('.option-label').forEach(function (label, i) {
        if (i === q.correct)             label.classList.add('review-correct-answer');
        else if (i === chosen && !right) label.classList.add('review-wrong-answer');
      });

      var exp = document.createElement('div');
      exp.className = 'explanation-box';
      exp.innerHTML = '<span class="explanation-label">Explanation</span>' + escapeHtml(q.explanation || '');
      card.appendChild(exp);
    });

    var score  = Math.round((correct / questions.length) * 100);
    var passed = score >= 60;

    var resultBanner = document.createElement('div');
    resultBanner.className = 'ai-result-banner ' + (passed ? 'ai-result--pass' : 'ai-result--fail');
    resultBanner.innerHTML =
      '<div class="ai-result-score">' + score + '%</div>' +
      '<div class="ai-result-info">' +
        '<strong>' + (passed ? '🎉 Passed!' : 'Not Passed') + '</strong>' +
        '<span>' + correct + '/' + questions.length + ' correct · ' + (passed ? 'Great work!' : 'Keep studying and try again.') + '</span>' +
      '</div>' +
      '<button type="button" class="btn-retry" onclick="window.location.reload()">' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-4.5"/></svg>' +
        ' Generate New Exam' +
      '</button>';

    var bar = document.getElementById('ai-submit-bar');
    if (bar) bar.replaceWith(resultBanner);
    resultBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────────
  function getSelectedTopics() {
    var selected = [];
    document.querySelectorAll('.topic-chip.active').forEach(function (c) {
      selected.push(c.dataset.topic);
    });
    return selected;
  }

  function showStatus(msg, type) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className   = 'ai-status-msg' + (type ? ' ai-status-' + type : '');
    statusEl.hidden      = !msg;
  }

  function escapeHtml(str) {
    var d = document.createElement('div');
    d.appendChild(document.createTextNode(str || ''));
    return d.innerHTML;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();

// simulations.js — Exam Simulations standalone simulations page
(function () {

  var ICON_CHECK = '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  var ICON_CLOCK = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
  var ICON_STAR  = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
  var ICON_ARROW = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>';

  function escapeHtml(str) {
    var d = document.createElement('div');
    d.appendChild(document.createTextNode(str));
    return d.innerHTML;
  }

  function buildGrid() {
    var grid = document.getElementById('sim-grid');
    if (!grid || typeof SIMULATIONS_DATA === 'undefined') return;

    var stored       = JSON.parse(localStorage.getItem('gcp-exams-completed') || '{}');
    var completedCount = 0;
    var frag         = document.createDocumentFragment();

    SIMULATIONS_DATA.forEach(function (sim, i) {
      var done = stored[sim.id] === true || sim.completed;
      if (done) completedCount++;

      var card = document.createElement('a');
      card.className = 'scard' + (done ? ' scard--done' : '');
      card.href      = sim.examPath;
      card.style.setProperty('--card-index', i);
      card.setAttribute('role', 'article');
      card.setAttribute('aria-label', sim.title + ' — ' + (done ? 'Complete' : 'Pending'));

      card.innerHTML =
        '<div class="scard-head">' +
          '<span class="scard-num">Sim ' + String(i + 1).padStart(2, '0') + '</span>' +
          '<span class="scard-flag ' + (done ? 'scard-flag--done' : 'scard-flag--pending') + '">' +
            (done ? ICON_CHECK + ' Complete' : '⏳ Pending') +
          '</span>' +
        '</div>' +
        '<h3 class="scard-title">' + escapeHtml(sim.title) + '</h3>' +
        '<p class="scard-topics">' + escapeHtml(sim.subtitle) + '</p>' +
        '<div class="scard-footer">' +
          '<span class="scard-meta">' + ICON_CLOCK + sim.questionCount + ' questions</span>' +
          '<span class="scard-meta">' + ICON_STAR  + sim.passingScore  + '% to pass</span>' +
          '<span class="scard-arrow">' + ICON_ARROW + '</span>' +
        '</div>';

      frag.appendChild(card);
    });

    grid.appendChild(frag);
    updateProgress(completedCount);
  }

  function updateProgress(completedCount) {
    var total   = (SIMULATIONS_DATA || []).length;
    var pct     = total ? Math.round((completedCount / total) * 100) : 0;

    var scoreEl = document.getElementById('sim-score');
    var barEl   = document.getElementById('sim-bar');
    var pctEl   = document.getElementById('sim-pct');
    var lblEl   = document.getElementById('sim-label');

    if (scoreEl) scoreEl.textContent = completedCount + '/' + total;
    if (barEl)   barEl.style.width   = pct + '%';
    if (pctEl)   pctEl.textContent   = pct + '%';
    if (lblEl)   lblEl.textContent   = completedCount + ' of ' + total + ' simulations passed';
  }

  function init() {
    Theme.init();
    var themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) themeBtn.addEventListener('click', Theme.toggle);
    buildGrid();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();

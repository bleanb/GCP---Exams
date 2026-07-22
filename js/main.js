// main.js — Application entry point
// Depends on: theme.js, navigation.js, labs-data.js (all loaded before this)

(function () {

  // ── DOM refs ────────────────────────────────────────────────────────────────
  var cardsGrid   = document.getElementById('cards-grid');
  var searchInput = document.getElementById('search-input');
  var resultsEl   = document.getElementById('results-count');
  var sortSelect  = document.getElementById('sort-select');

  // ── State ───────────────────────────────────────────────────────────────────
  // Merge localStorage completions into the data so passing the exam
  // is reflected on the dashboard immediately without editing labs-data.js manually.
  var storedCompleted = JSON.parse(localStorage.getItem('gcp-exams-completed') || '{}');
  var allLabs = (LABS_DATA || []).map(function (lab) {
    if (storedCompleted[lab.id] === true) {
      return Object.assign({}, lab, { completed: true });
    }
    return lab;
  });
  var activeFilter = 'all';
  var activeView   = localStorage.getItem('gcp-exams-view') || 'grid';
  var searchQuery  = '';

  // ── SVG icons ───────────────────────────────────────────────────────────────
  var ICON_CLOCK = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
  var ICON_ARROW = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>';
  var ICON_INFO  = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
  var ICON_CHECK = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  var ICON_CLOCK_MODAL = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
  var ICON_ARROW_RIGHT = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>';
  var ICON_SLIDES = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>';

  // ── Helpers ─────────────────────────────────────────────────────────────────
  function escapeHtml(str) {
    var d = document.createElement('div');
    d.appendChild(document.createTextNode(str));
    return d.innerHTML;
  }

  function parseDuration(str) {
    if (!str) return 0;
    var mins = 0;
    var hr  = str.match(/(\d+(?:\.\d+)?)\s*hr/);
    var min = str.match(/(\d+)\s*min/);
    if (hr)  mins += parseFloat(hr[1]) * 60;
    if (min) mins += parseInt(min[1], 10);
    return mins;
  }

  // ── Card builder ─────────────────────────────────────────────────────────────
  function createCard(lab, index) {
    var card = document.createElement('a');
    card.className = 'lab-card';
    card.href      = lab.modulePath;
    card.dataset.modulePath = lab.modulePath;
    card.dataset.id = lab.id;
    card.style.setProperty('--card-index', index);
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'article');
    card.setAttribute('aria-label', lab.title + ' — ' + lab.category + ', ' + lab.duration);

    var badgeClass   = lab.category.toLowerCase() === 'lab' ? 'badge-lab' : 'badge-course';
    var numPadded    = (index + 1 < 10 ? '0' : '') + (index + 1);

    // Completion status pill
    var statusHtml = lab.completed
      ? '<span class="status-pill status-complete">' + ICON_CHECK + 'Complete</span>'
      : '<span class="status-pill status-pending">Pending</span>';

    // Summary button: disabled (greyed) if no summaryPath set yet
    var hasSummary = lab.summaryPath && lab.summaryPath.trim() !== '';
    var summaryBtnHtml = hasSummary
      ? '<button class="card-summary-btn" data-lab-id="' + escapeHtml(lab.id) + '" type="button" aria-label="Open summary for ' + escapeHtml(lab.title) + '">' +
          ICON_INFO + ' Summary' +
        '</button>'
      : '<button class="card-summary-btn card-summary-btn--disabled" type="button" disabled aria-label="No summary available yet" title="Summary not available yet">' +
          ICON_INFO + ' Summary' +
        '</button>';

    card.innerHTML =
      '<div class="card-header">' +
        '<span class="badge ' + badgeClass + '">' + escapeHtml(lab.category) + '</span>' +
        '<span class="card-number">#' + numPadded + '</span>' +
      '</div>' +
      '<div class="card-body">' +
        '<h2 class="card-title">' + escapeHtml(lab.title) + '</h2>' +
        '<p class="card-description">' + escapeHtml(lab.description) + '</p>' +
      '</div>' +
      '<div class="card-footer">' +
        '<div class="card-meta">' +
          '<span class="card-meta-item">' + ICON_CLOCK + escapeHtml(lab.duration) + '</span>' +
          statusHtml +
          summaryBtnHtml +
        '</div>' +
        '<span class="card-arrow">' + ICON_ARROW + '</span>' +
      '</div>';

    // Summary button click — open PPT and stop card navigation
    if (hasSummary) {
      var summaryBtn = card.querySelector('.card-summary-btn');
      summaryBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        window.open(lab.summaryPath, '_blank');
      });
    }

    return card;
  }

  // ── Filter + sort ────────────────────────────────────────────────────────────
  function getFilteredSorted() {
    var labs = allLabs.slice();

    if (activeFilter !== 'all') {
      if (activeFilter === 'complete') {
        labs = labs.filter(function (l) { return l.completed === true; });
      } else if (activeFilter === 'pending') {
        labs = labs.filter(function (l) { return !l.completed; });
      } else {
        labs = labs.filter(function (l) {
          return l.category.toLowerCase() === activeFilter;
        });
      }
    }

    if (searchQuery.trim()) {
      var q = searchQuery.trim().toLowerCase();
      labs = labs.filter(function (l) {
        return l.title.toLowerCase().indexOf(q) !== -1 ||
               l.description.toLowerCase().indexOf(q) !== -1 ||
               (l.tags && l.tags.some(function (t) { return t.toLowerCase().indexOf(q) !== -1; }));
      });
    }

    var sort = sortSelect ? sortSelect.value : 'default';
    if (sort === 'az') {
      labs.sort(function (a, b) { return a.title.localeCompare(b.title); });
    } else if (sort === 'za') {
      labs.sort(function (a, b) { return b.title.localeCompare(a.title); });
    } else if (sort === 'duration') {
      labs.sort(function (a, b) { return parseDuration(a.duration) - parseDuration(b.duration); });
    } else if (sort === 'status') {
      labs.sort(function (a, b) { return (b.completed ? 1 : 0) - (a.completed ? 1 : 0); });
    }

    return labs;
  }

  // ── Render ───────────────────────────────────────────────────────────────────
  function renderCards() {
    if (!cardsGrid) return;
    var labs = getFilteredSorted();

    cardsGrid.innerHTML = '';

    if (labs.length === 0) {
      cardsGrid.innerHTML =
        '<div class="empty-state" role="status">' +
          '<div class="empty-state-icon">🔍</div>' +
          '<p class="empty-state-title">No results found</p>' +
          '<p class="empty-state-text">Try adjusting your search query or removing filters.</p>' +
        '</div>';
    } else {
      var frag = document.createDocumentFragment();
      labs.forEach(function (lab, i) {
        frag.appendChild(createCard(lab, i));
      });
      cardsGrid.appendChild(frag);
      Navigation.bindAll();
    }

    if (resultsEl) {
      var total = allLabs.length;
      var shown = labs.length;
      resultsEl.innerHTML = shown === total
        ? 'Showing <strong>' + total + '</strong> course' + (total !== 1 ? 's' : '')
        : 'Showing <strong>' + shown + '</strong> of <strong>' + total + '</strong> course' + (total !== 1 ? 's' : '');
    }
  }

  // ── View toggle ───────────────────────────────────────────────────────────────
  function setView(view) {
    activeView = view;
    localStorage.setItem('gcp-exams-view', view);
    if (cardsGrid) {
      cardsGrid.classList.toggle('list-view', view === 'list');
    }
    document.querySelectorAll('.view-btn').forEach(function (btn) {
      var isActive = btn.dataset.view === view;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
  }

  // ── Bind interactions ─────────────────────────────────────────────────────────
  function bindFilterChips() {
    document.querySelectorAll('.chip[data-filter]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        activeFilter = chip.dataset.filter;
        document.querySelectorAll('.chip[data-filter]').forEach(function (c) {
          var active = c.dataset.filter === activeFilter;
          c.classList.toggle('active', active);
          c.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        renderCards();
      });
    });
  }

  function bindSearch() {
    if (!searchInput) return;
    var timer;
    searchInput.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        searchQuery = searchInput.value;
        renderCards();
      }, 200);
    });
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        searchInput.value = '';
        searchQuery = '';
        renderCards();
      }
    });
  }

  function bindSort() {
    if (!sortSelect) return;
    sortSelect.addEventListener('change', renderCards);
  }

  function bindViewToggle() {
    document.querySelectorAll('.view-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { setView(btn.dataset.view); });
    });
  }

  function bindThemeToggle() {
    var btn = document.getElementById('theme-toggle');
    if (btn) btn.addEventListener('click', Theme.toggle);
  }

  function bindKeyboardShortcuts() {
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (searchInput) { searchInput.focus(); searchInput.select(); }
      }
    });
  }

  // ── Boot ──────────────────────────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────────
  //  PHASE 3 — SIMULATION CARDS
  // ─────────────────────────────────────────────────────────────────────────────
  function renderSimulations() {
    if (typeof SIMULATIONS_DATA === 'undefined') return;
    var storedCompleted = JSON.parse(localStorage.getItem('gcp-exams-completed') || '{}');
    var completedCount = SIMULATIONS_DATA.filter(function (s) {
      return storedCompleted[s.id] === true || s.completed;
    }).length;
    var pct = Math.round((completedCount / SIMULATIONS_DATA.length) * 100);

    var scoreEl = document.getElementById('cta-score');
    var barEl   = document.getElementById('cta-bar-fill');
    if (scoreEl) scoreEl.textContent = completedCount + '/' + SIMULATIONS_DATA.length;
    if (barEl)   barEl.style.width   = pct + '%';
  }

  // ─────────────────────────────────────────────────────────────────────────────
  //  INIT
  // ─────────────────────────────────────────────────────────────────────────────
  function init() {
    Theme.init();
    bindThemeToggle();
    bindKeyboardShortcuts();

    setView(activeView);
    renderCards();
    renderSimulations();

    bindFilterChips();
    bindSearch();
    bindSort();
    bindViewToggle();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();

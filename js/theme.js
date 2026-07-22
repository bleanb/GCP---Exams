// theme.js — Theme management with localStorage persistence
var Theme = (function () {
  var STORAGE_KEY = 'gcp-exams-theme';
  var DARK  = 'dark';
  var LIGHT = 'light';

  function getPreferred() {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (saved === DARK || saved === LIGHT) return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? DARK : LIGHT;
  }

  function apply(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(STORAGE_KEY, theme);
    var btn = document.getElementById('theme-toggle');
    if (btn) {
      btn.setAttribute('aria-label', theme === DARK ? 'Switch to light mode' : 'Switch to dark mode');
      btn.setAttribute('title',      theme === DARK ? 'Switch to light mode' : 'Switch to dark mode');
    }
  }

  function toggle() {
    var current = document.documentElement.getAttribute('data-theme') || LIGHT;
    apply(current === DARK ? LIGHT : DARK);
  }

  function init() {
    apply(getPreferred());
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
      if (!localStorage.getItem(STORAGE_KEY)) apply(e.matches ? DARK : LIGHT);
    });
  }

  return { init: init, toggle: toggle, apply: apply };
})();

// navigation.js — Card navigation helpers
var Navigation = (function () {
  function goToLab(modulePath) {
    if (!modulePath) return;
    window.location.href = modulePath;
  }

  function handleCardClick(e) {
    var card = e.currentTarget;
    var path = card.dataset.modulePath;
    if (path) goToLab(path);
  }

  function handleCardKeydown(e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCardClick(e);
    }
  }

  function bindCard(cardEl) {
    cardEl.addEventListener('click',   handleCardClick);
    cardEl.addEventListener('keydown', handleCardKeydown);
  }

  function bindAll() {
    document.querySelectorAll('.lab-card').forEach(bindCard);
  }

  return { bindAll: bindAll, bindCard: bindCard, goToLab: goToLab };
})();

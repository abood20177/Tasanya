// Shared: language toggle (data-en attributes) and the advisor button.
(function () {
  var html = document.documentElement;
  var listeners = [];
  window.T = {
    lang: function () { return html.lang === 'en' ? 'en' : 'ar'; },
    t: function (ar, en) { return html.lang === 'en' ? en : ar; },
    onLang: function (fn) { listeners.push(fn); },
    esc: function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    // 1 JOD = 1000 fils, always 3 decimals: «42.000 د.أ»
    money: function (fils) {
      var v = (Number(fils) / 1000).toFixed(3);
      return html.lang === 'en' ? v + ' JOD' : v + ' د.أ';
    }
  };
  var nodes = [].slice.call(document.querySelectorAll('[data-en]'));
  nodes.forEach(function (n) { n.setAttribute('data-ar', n.innerHTML); });
  var btn = document.getElementById('langBtn');
  function setLang(l, silent) {
    html.lang = l; html.dir = l === 'en' ? 'ltr' : 'rtl';
    nodes.forEach(function (n) { n.innerHTML = n.getAttribute(l === 'en' ? 'data-en' : 'data-ar'); });
    if (btn) btn.textContent = l === 'en' ? 'عربي' : 'EN';
    try { localStorage.setItem('tasanya-lang', l); } catch (e) {}
    if (!silent) listeners.forEach(function (fn) { fn(l); });
  }
  if (btn) btn.addEventListener('click', function () { setLang(html.lang === 'en' ? 'ar' : 'en'); });
  var saved = null; try { saved = localStorage.getItem('tasanya-lang'); } catch (e) {}
  var q = new URLSearchParams(location.search).get('lang');
  if (q === 'en' || (!q && saved === 'en')) setLang('en', true);

  var fab = document.getElementById('fab'), panel = document.getElementById('panel');
  if (fab && panel) {
    var toggle = function (o) { panel.classList.toggle('open', o); fab.setAttribute('aria-expanded', o); };
    fab.addEventListener('click', function () { toggle(!panel.classList.contains('open')); });
    document.getElementById('panelX').addEventListener('click', function () { toggle(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggle(false); });
  }
})();

// Shared for every app page: language toggle, advisor button, Supabase
// client, the cart (kept in this browser) and small helpers.
(function () {
  var html = document.documentElement;
  var C = window.TASANYA;
  var listeners = [];
  var T = window.T = {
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
      var v = (Number(fils || 0) / 1000).toFixed(3);
      return html.lang === 'en' ? v + ' JOD' : v + ' د.أ';
    },
    date: function (iso) {
      try { return new Date(iso).toLocaleDateString(html.lang === 'en' ? 'en-GB' : 'ar-JO', { year: 'numeric', month: 'long', day: 'numeric' }); }
      catch (e) { return String(iso).slice(0, 10); }
    },
    img: function (path, bucket) {
      if (!path) return '';
      if (/^https?:/.test(path)) return path;
      return C.supabaseUrl + '/storage/v1/object/public/' + (bucket || C.imageBucket) + '/' + String(path).split('/').map(encodeURIComponent).join('/');
    },
    toast: function (msg, linkHref, linkText) {
      var el = document.getElementById('toast');
      if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
      el.innerHTML = '<span>' + T.esc(msg) + '</span>' + (linkHref ? '<a href="' + linkHref + '">' + T.esc(linkText) + '</a>' : '');
      el.classList.add('show');
      clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove('show'); }, 3800);
    },
    uuid: function () {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
    }
  };

  // ---------- Supabase ----------
  T.sb = window.supabase && window.supabase.createClient
    ? window.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
    : null;
  var settingsP = null;
  T.settings = function () {
    if (!settingsP) {
      settingsP = T.sb.from('app_settings').select('key,value').then(function (r) {
        var o = {}; (r.data || []).forEach(function (row) { o[row.key] = row.value; }); return o;
      }).catch(function () { return {}; });
    }
    return settingsP;
  };
  T.user = function () {
    return T.sb.auth.getSession().then(function (r) { return r.data && r.data.session ? r.data.session.user : null; });
  };
  T.signInUrl = function () {
    return '/account/?next=' + encodeURIComponent(location.pathname + location.search);
  };

  // ---------- cart (this browser) ----------
  var KEY = 'tasanya-cart';
  T.cart = {
    get: function () {
      try { var a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(function (x) { return x && x.id && x.qty > 0; }) : []; }
      catch (e) { return []; }
    },
    save: function (items) {
      try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {}
      T.cart.badge();
    },
    add: function (id, qty, max) {
      var items = T.cart.get(), found = false;
      items.forEach(function (x) { if (x.id === id) { x.qty = Math.min(x.qty + qty, max || 99); found = true; } });
      if (!found) items.push({ id: id, qty: Math.min(qty, max || 99) });
      T.cart.save(items);
    },
    set: function (id, qty) {
      var items = T.cart.get().map(function (x) { if (x.id === id) x.qty = qty; return x; }).filter(function (x) { return x.qty > 0; });
      T.cart.save(items);
    },
    remove: function (id) { T.cart.save(T.cart.get().filter(function (x) { return x.id !== id; })); },
    clear: function () { T.cart.save([]); },
    count: function () { return T.cart.get().reduce(function (s, x) { return s + x.qty; }, 0); },
    badge: function () {
      var el = document.getElementById('cartCount'); if (!el) return;
      var n = T.cart.count(); el.textContent = n > 99 ? '99+' : String(n); el.hidden = !n;
    }
  };
  window.addEventListener('storage', function (e) { if (e.key === KEY) T.cart.badge(); });

  // ---------- language ----------
  var nodes = [].slice.call(document.querySelectorAll('[data-en]'));
  nodes.forEach(function (n) { n.setAttribute('data-ar', n.innerHTML); });
  var labels = [].slice.call(document.querySelectorAll('[data-en-label]'));
  labels.forEach(function (n) { n.setAttribute('data-ar-label', n.getAttribute('aria-label')); });
  var btn = document.getElementById('langBtn');
  function setLang(l, silent) {
    html.lang = l; html.dir = l === 'en' ? 'ltr' : 'rtl';
    nodes.forEach(function (n) { n.innerHTML = n.getAttribute(l === 'en' ? 'data-en' : 'data-ar'); });
    labels.forEach(function (n) { n.setAttribute('aria-label', n.getAttribute(l === 'en' ? 'data-en-label' : 'data-ar-label')); });
    if (btn) btn.textContent = l === 'en' ? 'عربي' : 'EN';
    try { localStorage.setItem('tasanya-lang', l); } catch (e) {}
    if (!silent) listeners.forEach(function (fn) { fn(l); });
  }
  if (btn) btn.addEventListener('click', function () { setLang(html.lang === 'en' ? 'ar' : 'en'); });
  var saved = null; try { saved = localStorage.getItem('tasanya-lang'); } catch (e) {}
  var q = new URLSearchParams(location.search).get('lang');
  if (q === 'en' || (!q && saved === 'en')) setLang('en', true);

  // ---------- advisor button ----------
  var fab = document.getElementById('fab'), panel = document.getElementById('panel');
  if (fab && panel) {
    var toggle = function (o) { panel.classList.toggle('open', o); fab.setAttribute('aria-expanded', o); };
    fab.addEventListener('click', function () { toggle(!panel.classList.contains('open')); });
    document.getElementById('panelX').addEventListener('click', function () { toggle(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggle(false); });
  }
  T.cart.badge();
})();

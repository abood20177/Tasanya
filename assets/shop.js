// Tasanya web shop: product list (/shop/) and product page (/shop/?p=<id>).
// Reads only published products through Supabase REST with the public key;
// Row Level Security hides everything else.
(function () {
  var C = window.TASANYA, T = window.T, esc = T.esc, t = T.t;
  var app = document.getElementById('app');
  var PAGE = 20;
  var CATS = [
    { key: '', ar: 'الكل', en: 'All' },
    { key: 'skincare', ar: 'العناية بالبشرة', en: 'Skin care', icon: 'i-skin' },
    { key: 'makeup', ar: 'المكياج', en: 'Makeup', icon: 'i-makeup' },
    { key: 'hair', ar: 'العناية بالشعر', en: 'Hair care', icon: 'i-hair' },
    { key: 'body', ar: 'العناية بالجسم', en: 'Body care', icon: 'i-body' }
  ];
  var SKIN = { normal: ['عادية', 'Normal'], dry: ['جافة', 'Dry'], oily: ['دهنية', 'Oily'], combination: ['مختلطة', 'Combination'], sensitive: ['حساسة', 'Sensitive'] };
  var SORTS = {
    newest: { ar: 'الأحدث', en: 'Newest', order: 'created_at.desc' },
    rating: { ar: 'الأعلى تقييمًا', en: 'Top rated', order: 'rating.desc.nullslast' },
    price_asc: { ar: 'السعر: من الأقل', en: 'Price: low to high', order: 'price_fils.asc' },
    price_desc: { ar: 'السعر: من الأعلى', en: 'Price: high to low', order: 'price_fils.desc' }
  };
  var FIELDS = 'id,brand,name_ar,name_en,category,price_fils,stock,rating,image_paths,created_at,product_trials(*)';

  function headers(extra) {
    var h = { apikey: C.supabaseKey, Authorization: 'Bearer ' + C.supabaseKey };
    for (var k in extra || {}) h[k] = extra[k];
    return h;
  }
  function api(path, opts) {
    opts = opts || {};
    return fetch(C.supabaseUrl + '/rest/v1/' + path, {
      method: opts.method || 'GET',
      headers: headers(opts.headers),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json().then(function (data) { return { data: data, range: r.headers.get('content-range') }; });
    });
  }
  var img = function (p) { return T.img(p); };
  function trial(p) {
    var tr = p.product_trials;
    if (Array.isArray(tr)) tr = tr[0];
    return tr || null;
  }
  function name(p) { return T.lang() === 'en' ? (p.name_en || p.name_ar) : (p.name_ar || p.name_en); }
  function catOf(key) { for (var i = 0; i < CATS.length; i++) if (CATS[i].key === key) return CATS[i]; return CATS[1]; }

  // ---------- state in the URL ----------
  function params() { return new URLSearchParams(location.search); }
  function go(next, replace) {
    var p = params();
    for (var k in next) { if (next[k] === '' || next[k] == null || next[k] === false) p.delete(k); else p.set(k, next[k]); }
    var url = location.pathname + (p.toString() ? '?' + p.toString() : '');
    history[replace ? 'replaceState' : 'pushState'](null, '', url);
    route();
  }
  window.addEventListener('popstate', route);
  T.onLang(route);

  // ---------- list ----------
  var listState = { items: [], offset: 0, done: false, loading: false, key: '' };

  function badge(p) {
    if (trial(p)) return '<span class="badge"><svg class="ico"><use href="#i-verified"/></svg>' + t('موثّق', 'Verified') + '</span>';
    return '<span class="badge trial"><svg class="ico"><use href="#i-flask"/></svg>' + t('قيد التوثيق', 'In trial') + '</span>';
  }
  function cardHTML(p) {
    var pic = p.image_paths && p.image_paths[0];
    var cat = catOf(p.category);
    var price = p.stock > 0 ? '<span class="price">' + esc(T.money(p.price_fils)) + '</span>' : '<span class="soon-s">' + t('سيتوفر قريبًا', 'Coming soon') + '</span>';
    var rate = p.rating != null ? '<span class="rate"><svg class="ico"><use href="#i-star"/></svg>' + esc(Number(p.rating).toFixed(1)) + '</span>' : '';
    return '<a class="card" href="/shop/?p=' + encodeURIComponent(p.id) + '">' +
      '<div class="ph">' + (pic ? '<img src="' + esc(img(pic)) + '" alt="' + esc(name(p)) + '" loading="lazy">' : '<svg class="ico"><use href="#' + (cat.icon || 'i-skin') + '"/></svg>') + badge(p) + '</div>' +
      '<div class="bd"><span class="brand-n" dir="ltr">' + esc(p.brand) + '</span><span class="nm">' + esc(name(p)) + '</span>' +
      '<div class="row">' + price + rate + '</div></div></a>';
  }
  function skeletons(n) {
    var s = '';
    for (var i = 0; i < n; i++) s += '<div class="card skel" aria-hidden="true"><div class="ph"></div><div class="bd"><div class="ln" style="width:40%"></div><div class="ln" style="width:85%"></div><div class="ln" style="width:30%"></div></div></div>';
    return s;
  }
  function emptyHTML(filtered, failed) {
    if (failed) return '<div class="empty"><img src="/assets/logo.svg" alt=""><h2>' + t('تعذّر تحميل المنتجات', 'Could not load products') + '</h2><p>' + t('تحقق من الاتصال وحاول مرة أخرى.', 'Check your connection and try again.') + '</p><button class="btn" type="button" data-act="retry">' + t('إعادة المحاولة', 'Try again') + '</button></div>';
    if (filtered) return '<div class="empty"><img src="/assets/logo.svg" alt=""><h2>' + t('لم نجد هذا بعد', "We haven't found this yet") + '</h2><p>' + t('لنجرّب كلمة أخرى أو تصفية أوسع.', 'Try another word or a wider filter.') + '</p><button class="btn ghost" type="button" data-act="reset">' + t('إعادة تعيين', 'Reset') + '</button></div>';
    return '<div class="empty"><img src="/assets/logo.svg" alt=""><h2>' + t('المنتجات الأولى قيد التجربة', 'Our first products are in trial') + '</h2><p>' + t('كل منتج يُجرَّب ويُوثَّق قبل أن يُعرض هنا. تابعنا قريبًا.', 'Every product is tried and verified before it appears here. Check back soon.') + '</p><a class="btn" href="/">' + t('العودة للرئيسية', 'Back to home') + '</a></div>';
  }

  function renderListShell() {
    var p = params();
    var cat = p.get('category') || '', q = p.get('q') || '', sort = SORTS[p.get('sort')] ? p.get('sort') : 'newest', ver = p.get('verified') === '1';
    document.title = t('المتجر — Tasanya', 'Shop — Tasanya');
    var chips = CATS.map(function (c) { return '<button type="button" class="chip' + (c.key === cat ? ' on' : '') + '" data-cat="' + c.key + '" aria-pressed="' + (c.key === cat) + '">' + esc(t(c.ar, c.en)) + '</button>'; }).join('');
    var opts = Object.keys(SORTS).map(function (k) { return '<option value="' + k + '"' + (k === sort ? ' selected' : '') + '>' + esc(t(SORTS[k].ar, SORTS[k].en)) + '</option>'; }).join('');
    app.innerHTML =
      '<section class="shop-h"><div class="wrap"><h1>' + t('المتجر', 'Shop') + '</h1><p>' + t('منتجات تُجرَّب وتُوثَّق قبل أن تصلك.', 'Products tried and verified before they reach you.') + '</p>' +
      '<form class="search" role="search" id="sf"><svg class="ico"><use href="#i-search"/></svg><input id="q" type="search" value="' + esc(q) + '" placeholder="' + t('بحث عن منتج أو مكوّن', 'Search for a product or ingredient') + '" aria-label="' + t('بحث في المتجر', 'Search the shop') + '" autocomplete="off"></form>' +
      '<div class="chips" role="group" aria-label="' + t('الأقسام', 'Categories') + '">' + chips + '</div></div></section>' +
      '<section class="wrap"><div class="tools"><label class="toggle"><input type="checkbox" id="ver"' + (ver ? ' checked' : '') + '>' + t('منتجات موثّقة فقط', 'Verified only') + '</label>' +
      '<span class="count" id="count"></span>' +
      '<label>' + t('الترتيب', 'Sort') + ' <select id="sort">' + opts + '</select></label></div>' +
      '<div class="grid" id="grid">' + skeletons(8) + '</div><div style="text-align:center;padding-bottom:70px" id="more"></div></section>';

    var timer;
    document.getElementById('q').addEventListener('input', function (e) {
      clearTimeout(timer);
      var v = e.target.value.trim();
      timer = setTimeout(function () { if (v.length === 0 || v.length >= 2) go({ q: v }, true); }, 300);
    });
    document.getElementById('sf').addEventListener('submit', function (e) { e.preventDefault(); go({ q: document.getElementById('q').value.trim() }, true); });
    [].forEach.call(app.querySelectorAll('[data-cat]'), function (b) { b.addEventListener('click', function () { go({ category: b.getAttribute('data-cat') }); }); });
    document.getElementById('ver').addEventListener('change', function (e) { go({ verified: e.target.checked ? '1' : '' }, true); });
    document.getElementById('sort').addEventListener('change', function (e) { go({ sort: e.target.value === 'newest' ? '' : e.target.value }, true); });
    return { cat: cat, q: q, sort: sort, ver: ver };
  }

  app.addEventListener('click', function (e) {
    var a = e.target.closest('[data-act]'); if (!a) return;
    if (a.getAttribute('data-act') === 'reset') go({ q: '', category: '', verified: '', sort: '' });
    if (a.getAttribute('data-act') === 'retry') route();
    if (a.getAttribute('data-act') === 'more') loadMore();
  });

  var current;
  function loadList() {
    current = renderListShell();
    listState = { items: [], offset: 0, done: false, loading: false, key: JSON.stringify(current) };
    loadMore();
  }
  function fetchPage(f, offset) {
    if (f.q && f.q.length >= 2) {
      // Server search with Arabic normalisation; filters applied here.
      return api('rpc/search_products', { method: 'POST', body: { q: f.q, limit: 100, offset: 0 } }).then(function (r) {
        var rows = (r.data || []).filter(function (p) { return p.category !== 'aftercare' && (!f.cat || p.category === f.cat) && (!f.ver || trial(p)); });
        var s = SORTS[f.sort].order.split('.');
        if (f.sort !== 'newest') rows.sort(function (a, b) { var x = a[s[0]], y = b[s[0]]; if (x == null) return 1; if (y == null) return -1; return s[1] === 'asc' ? x - y : y - x; });
        return { rows: rows, total: rows.length, all: true };
      });
    }
    var qs = 'products?select=' + FIELDS.replace('product_trials(*)', f.ver ? 'product_trials!inner(*)' : 'product_trials(*)') +
      '&is_published=eq.true&category=neq.aftercare' + (f.cat ? '&category=eq.' + encodeURIComponent(f.cat) : '') +
      '&order=' + SORTS[f.sort].order + ',id&limit=' + PAGE + '&offset=' + offset;
    return api(qs, { headers: { Prefer: 'count=exact' } }).then(function (r) {
      var total = r.range && r.range.split('/')[1];
      return { rows: r.data || [], total: total && total !== '*' ? Number(total) : null };
    });
  }
  function loadMore() {
    if (listState.loading || listState.done) return;
    listState.loading = true;
    var key = listState.key, f = current, grid = document.getElementById('grid'), more = document.getElementById('more');
    if (listState.offset > 0) { grid.insertAdjacentHTML('beforeend', skeletons(4)); more.innerHTML = ''; }
    fetchPage(f, listState.offset).then(function (res) {
      if (key !== listState.key) return;
      listState.loading = false;
      listState.items = listState.items.concat(res.rows);
      listState.offset += res.rows.length;
      listState.done = res.all || res.rows.length < PAGE;
      var filtered = !!(f.q || f.cat || f.ver);
      grid.innerHTML = listState.items.length ? listState.items.map(cardHTML).join('') : emptyHTML(filtered);
      var n = res.total != null ? res.total : listState.items.length;
      document.getElementById('count').textContent = listState.items.length ? (T.lang() === 'en' ? n + (n === 1 ? ' product' : ' products') : n + ' منتج') : '';
      more.innerHTML = listState.done ? '' : '<button class="btn ghost" type="button" data-act="more">' + t('عرض المزيد', 'Show more') + '</button>';
    }).catch(function () {
      if (key !== listState.key) return;
      listState.loading = false;
      grid.innerHTML = emptyHTML(false, true);
    });
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && document.getElementById('more') && document.getElementById('more').firstChild) loadMore(); }); }, { rootMargin: '400px' })
      .observe(document.querySelector('footer'));
  }

  // ---------- product page ----------
  function loadProduct(id) {
    app.innerHTML = '<div class="wrap"><div class="pd"><div class="gal"><div class="main skel"><div class="ph" style="width:100%;height:100%"></div></div></div><div class="pi skel"><div class="ln" style="width:30%"></div><div class="ln" style="width:80%;height:24px"></div><div class="ln" style="width:25%"></div></div></div></div>';
    api('products?select=*,product_trials(*)&is_published=eq.true&id=eq.' + encodeURIComponent(id)).then(function (r) {
      var p = r.data && r.data[0];
      if (!p || p.category === 'aftercare') return notFound();
      renderProduct(p);
    }).catch(function () { notFound(true); });
  }
  function notFound(failed) {
    document.title = 'Tasanya';
    app.innerHTML = '<div class="wrap" style="padding:60px 24px 90px"><div class="grid" style="display:block">' +
      (failed ? emptyHTML(false, true) : '<div class="empty"><img src="/assets/logo.svg" alt=""><h2>' + t('هذا المنتج غير متاح حاليًا', 'This product is not available right now') + '</h2><p></p><a class="btn" href="/shop/">' + t('تصفح المتجر', 'Browse the shop') + '</a></div>') + '</div></div>';
  }
  function renderProduct(p) {
    var nm = name(p), en = T.lang() === 'en', cat = catOf(p.category), tr = trial(p);
    document.title = nm + ' — Tasanya';
    var pics = p.image_paths || [];
    var gal = '<div class="gal"><div class="main">' + (pics[0] ? '<img id="mainImg" src="' + esc(img(pics[0])) + '" alt="' + esc(nm) + '">' : '<svg class="ico"><use href="#' + (cat.icon || 'i-skin') + '"/></svg>') + '</div>' +
      (pics.length > 1 ? '<div class="thumbs">' + pics.map(function (s, i) { return '<button type="button" class="' + (i ? '' : 'on') + '" data-img="' + esc(img(s)) + '" aria-label="' + t('صورة ', 'Image ') + (i + 1) + '"><img src="' + esc(img(s)) + '" alt="" loading="lazy"></button>'; }).join('') + '</div>' : '') + '</div>';
    var trialBox;
    if (tr) {
      var line = en ? 'Tried by ' + tr.testers + ' people for ' + tr.days + ' days' : 'جرّبه ' + tr.testers + ' شخصًا لمدة ' + tr.days + ' يومًا';
      if (tr.would_buy_again_percent != null) line += en ? ', and ' + tr.would_buy_again_percent + '% would buy it again.' : '، و' + tr.would_buy_again_percent + '% سيشترونه مرة أخرى.';
      else line += '.';
      var sum = en ? tr.summary_en : tr.summary_ar;
      trialBox = '<div class="trialbox"><svg class="ico"><use href="#i-verified"/></svg><div><b>' + t('تجربة موثّقة', 'Verified Trials') + '</b><p>' + esc(line) + (sum ? '<br>' + esc(sum) : '') + '</p></div></div>';
    } else {
      trialBox = '<div class="trialbox pending"><svg class="ico"><use href="#i-flask"/></svg><div><b>' + t('قيد التوثيق', 'In trial') + '</b><p>' + t('هذا المنتج في مرحلة التجربة الآن، وستظهر نتائجها هنا عند اكتمالها.', 'This product is being tried now. Results will appear here when the trial ends.') + '</p></div></div>';
    }
    function sec(title, body) { return body ? '<div class="sec"><h2>' + title + '</h2>' + body + '</div>' : ''; }
    var desc = en ? p.description_en || p.description_ar : p.description_ar || p.description_en;
    var ingr = (en ? p.ingredients_en : p.ingredients_ar) || [];
    if (!ingr.length) ingr = (en ? p.ingredients_ar : p.ingredients_en) || [];
    var usage = en ? p.usage_en || p.usage_ar : p.usage_ar || p.usage_en;
    var skins = (p.skin_types || []).filter(function (s) { return SKIN[s]; });
    var rate = p.rating != null ? '<span class="rate"><svg class="ico"><use href="#i-star"/></svg>' + esc(Number(p.rating).toFixed(1)) + '</span>' : '';
    var buy = p.stock > 0
      ? '<div class="buy"><div class="stepper" role="group" aria-label="' + t('الكمية', 'Quantity') + '"><button type="button" data-q="-1" aria-label="' + t('إنقاص', 'Decrease') + '">−</button><span id="qty">1</span><button type="button" data-q="1" aria-label="' + t('زيادة', 'Increase') + '">+</button></div><p>' + t('الدفع عند الاستلام', 'Cash on delivery') + '</p><button class="btn" type="button" id="addBtn">' + t('إضافة إلى السلة', 'Add to cart') + '</button></div>'
      : '<div class="buy"><p>' + t('غير متوفر حاليًا.', 'Not available right now.') + '</p><button class="btn" type="button" disabled>' + t('سيتوفر قريبًا', 'Coming soon') + '</button></div>';
    app.innerHTML = '<div class="wrap"><nav class="crumb" aria-label="' + t('المسار', 'Breadcrumb') + '"><a href="/shop/">' + t('المتجر', 'Shop') + '</a><svg class="ico"><use href="#i-chev"/></svg><a href="/shop/?category=' + cat.key + '">' + esc(t(cat.ar, cat.en)) + '</a></nav>' +
      '<div class="pd">' + gal + '<div class="pi"><span class="brand-n" dir="ltr">' + esc(p.brand) + '</span><h1>' + esc(nm) + '</h1>' +
      '<div class="meta">' + (p.stock > 0 ? '<span class="price">' + esc(T.money(p.price_fils)) + '</span>' : '<span class="soon-s">' + t('سيتوفر قريبًا', 'Coming soon') + '</span>') + rate + '</div>' +
      trialBox +
      sec(t('عن المنتج', 'About'), desc ? '<p>' + esc(desc) + '</p>' : '') +
      sec(t('المكوّنات', 'Ingredients'), ingr.length ? '<div class="tags">' + ingr.map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('') + '</div>' : '') +
      sec(t('مناسب لـ', 'Suitable for'), skins.length ? '<div class="tags">' + skins.map(function (s) { return '<span>' + esc(t(SKIN[s][0], SKIN[s][1])) + '</span>'; }).join('') + '</div>' : '') +
      sec(t('طريقة الاستخدام', 'How to use'), usage ? '<p>' + esc(usage) + '</p>' : '') +
      buy + '</div></div></div>';
    [].forEach.call(app.querySelectorAll('[data-img]'), function (b) {
      b.addEventListener('click', function () {
        document.getElementById('mainImg').src = b.getAttribute('data-img');
        [].forEach.call(app.querySelectorAll('[data-img]'), function (x) { x.classList.toggle('on', x === b); });
      });
    });
    var qty = 1, qEl = document.getElementById('qty');
    function syncQty() {
      if (!qEl) return; qEl.textContent = qty;
      app.querySelector('[data-q="-1"]').disabled = qty <= 1;
      app.querySelector('[data-q="1"]').disabled = qty >= p.stock;
    }
    [].forEach.call(app.querySelectorAll('[data-q]'), function (b) {
      b.addEventListener('click', function () { qty = Math.max(1, Math.min(p.stock, qty + Number(b.getAttribute('data-q')))); syncQty(); });
    });
    syncQty();
    var add = document.getElementById('addBtn');
    if (add) add.addEventListener('click', function () {
      window.T.cart.add(p.id, qty, p.stock);
      window.T.toast(t('أُضيف إلى السلة', 'Added to cart'), '/cart/', t('عرض السلة', 'View cart'));
    });
    window.scrollTo(0, 0);
  }

  function route() {
    var id = params().get('p');
    if (id) loadProduct(id); else loadList();
  }
  route();
})();

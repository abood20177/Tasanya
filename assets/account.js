// Account: sign in with a one-time email code, then orders, addresses and profile.
// /account/?tab=orders|addresses|profile  (&new=1 opens the address form, &next= returns after sign-in)
(function () {
  var T = window.T, t = T.t, esc = T.esc, sb = T.sb;
  var app = document.getElementById('app');
  var signin = { step: 'email', email: '', sentAt: 0, resends: [] };

  function params() { return new URLSearchParams(location.search); }
  function nextUrl() {
    var n = params().get('next');
    return n && n.charAt(0) === '/' && n.charAt(1) !== '/' ? n : null;
  }
  function setTab(tab, extra) {
    var p = params(); p.set('tab', tab); p.delete('new'); p.delete('edit');
    for (var k in extra || {}) p.set(k, extra[k]);
    history.pushState(null, '', '/account/?' + p.toString()); route();
  }
  window.addEventListener('popstate', route);
  T.onLang(route);

  function shell(title, body) {
    app.innerHTML = '<section class="page"><div class="wrap narrow">' + (title ? '<h1>' + title + '</h1>' : '') + body + '</div></section>';
  }

  // ---------- sign in ----------
  function maskEmail(e) {
    var p = e.split('@'); if (p.length !== 2) return e;
    return p[0].charAt(0) + '•••@' + p[1];
  }
  function renderSignIn(msg) {
    document.title = t('تسجيل الدخول — Tasanya', 'Sign in — Tasanya');
    T.settings().then(function (st) {
      var terms = st.terms_url, privacy = st.privacy_url;
      var consent = (terms && privacy)
        ? t('بالمتابعة، أوافق على <a class="lnk" href="' + esc(terms) + '" target="_blank" rel="noopener">الشروط</a> و<a class="lnk" href="' + esc(privacy) + '" target="_blank" rel="noopener">سياسة الخصوصية</a>', 'By continuing, I agree to the <a class="lnk" href="' + esc(terms) + '" target="_blank" rel="noopener">Terms</a> and <a class="lnk" href="' + esc(privacy) + '" target="_blank" rel="noopener">Privacy Policy</a>')
        : t('بالمتابعة، أوافق على الشروط وسياسة الخصوصية', 'By continuing, I agree to the Terms and Privacy Policy');
      if (signin.step === 'email') {
        shell(t('أهلًا بك في Tasanya', 'Welcome to Tasanya'),
          '<div class="panelbox">' + (msg ? '<div class="note bad" role="alert">' + esc(msg) + '</div>' : '') +
          '<p class="muted">' + t('أدخل بريدك الإلكتروني، وسنرسل لك رمزًا من 6 أرقام لتسجيل الدخول أو إنشاء حساب.', "Enter your email and we'll send a 6-digit code to sign in or create an account.") + '</p>' +
          '<form id="ef" novalidate><div class="field"><label for="em">' + t('البريد الإلكتروني', 'Email') + '</label><input id="em" type="email" dir="ltr" autocomplete="email" inputmode="email" required value="' + esc(signin.email) + '"></div>' +
          '<button class="btn" style="width:100%" type="submit" id="send">' + t('إرسال الرمز', 'Send code') + '</button>' +
          '<p class="fine3">' + consent + '</p></form></div>');
        document.getElementById('ef').addEventListener('submit', function (e) {
          e.preventDefault();
          var em = document.getElementById('em').value.trim();
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { renderSignIn(t('يرجى التأكد من البريد الإلكتروني.', 'Please check the email address.')); return; }
          signin.email = em; sendCode();
        });
      } else {
        var wait = Math.max(0, 60 - Math.floor((Date.now() - signin.sentAt) / 1000));
        shell(t('أدخل الرمز', 'Enter the code'),
          '<div class="panelbox">' + (msg ? '<div class="note bad" role="alert">' + esc(msg) + '</div>' : '') +
          '<p class="muted">' + t('أرسلنا رمزًا من 6 أرقام إلى ', 'We sent a 6-digit code to ') + '<b dir="ltr">' + esc(maskEmail(signin.email)) + '</b></p>' +
          '<form id="cf"><div class="field"><label for="code">' + t('رمز التحقق', 'Verification code') + '</label><input id="code" class="code" dir="ltr" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required></div>' +
          '<button class="btn" style="width:100%" type="submit" id="verify">' + t('تأكيد', 'Confirm') + '</button></form>' +
          '<p class="fine3" id="resendBox">' + (wait > 0 ? t('إعادة الإرسال بعد ', 'Resend in ') + '<span id="cd" dir="ltr">0:' + ('0' + wait).slice(-2) + '</span>' : '<button class="lnk" type="button" id="resend">' + t('إعادة إرسال الرمز', 'Resend code') + '</button>') +
          ' · <button class="lnk" type="button" id="back">' + t('تغيير البريد', 'Change email') + '</button></p></div>');
        var code = document.getElementById('code');
        code.focus();
        code.addEventListener('input', function () { code.value = code.value.replace(/\D/g, '').slice(0, 6); if (code.value.length === 6) verify(code.value); });
        document.getElementById('cf').addEventListener('submit', function (e) { e.preventDefault(); verify(code.value); });
        document.getElementById('back').addEventListener('click', function () { signin.step = 'email'; renderSignIn(); });
        var rs = document.getElementById('resend'); if (rs) rs.addEventListener('click', sendCode);
        if (wait > 0) {
          clearInterval(signin.timer);
          signin.timer = setInterval(function () {
            var w = Math.max(0, 60 - Math.floor((Date.now() - signin.sentAt) / 1000)), cd = document.getElementById('cd');
            if (!cd) { clearInterval(signin.timer); return; }
            if (w === 0) { clearInterval(signin.timer); var box = document.getElementById('resendBox'); box.innerHTML = '<button class="lnk" type="button" id="resend">' + t('إعادة إرسال الرمز', 'Resend code') + '</button> · <button class="lnk" type="button" id="back">' + t('تغيير البريد', 'Change email') + '</button>'; document.getElementById('resend').addEventListener('click', sendCode); document.getElementById('back').addEventListener('click', function () { signin.step = 'email'; renderSignIn(); }); }
            else cd.textContent = '0:' + ('0' + w).slice(-2);
          }, 1000);
        }
      }
    });
  }
  function sendCode() {
    var now = Date.now();
    signin.resends = signin.resends.filter(function (x) { return now - x < 600000; });
    if (signin.resends.length >= 4) { renderSignIn(t('لنحاول بعد قليل.', "Let's try again in a little while.")); return; }
    var b = document.getElementById('send') || document.getElementById('resend'); if (b) b.disabled = true;
    sb.auth.signInWithOtp({ email: signin.email, options: { shouldCreateUser: true } }).then(function (r) {
      if (r.error) throw r.error;
      signin.resends.push(now); signin.sentAt = now; signin.step = 'code'; renderSignIn();
    }).catch(function (e) {
      var rate = e && (e.status === 429 || /rate|seconds/i.test(e.message || ''));
      renderSignIn(rate ? t('لنحاول بعد قليل.', "Let's try again in a little while.") : t('تعذّر إرسال الرمز، لنحاول مرة أخرى.', "Couldn't send the code. Let's try again."));
    });
  }
  function verify(code) {
    if (!/^\d{6}$/.test(code)) { renderSignIn(t('الرمز من 6 أرقام، يرجى التأكد منه وإعادة إدخاله.', 'The code has 6 digits. Please check it and enter it again.')); return; }
    var b = document.getElementById('verify'); if (b) { b.disabled = true; b.textContent = t('جارٍ التحقق…', 'Checking…'); }
    sb.auth.verifyOtp({ email: signin.email, token: code, type: 'email' }).then(function (r) {
      if (r.error) throw r.error;
      return afterSignIn(r.data.user);
    }).catch(function (e) {
      var expired = /expired/i.test((e && e.message) || '');
      renderSignIn(expired ? t('انتهت صلاحية الرمز، لنرسل رمزًا جديدًا.', "The code expired. Let's send a new one.") : t('الرمز من 6 أرقام، يرجى التأكد منه وإعادة إدخاله.', 'The code has 6 digits. Please check it and enter it again.'));
    });
  }
  function afterSignIn(user) {
    signin = { step: 'email', email: '', sentAt: 0, resends: [] };
    return T.settings().then(function (st) {
      var v = st.legal_version || 'draft';
      var now = new Date().toISOString();
      return Promise.all([
        sb.from('consents').upsert([
          { user_id: user.id, kind: 'terms', granted: true, version: String(v), updated_at: now },
          { user_id: user.id, kind: 'privacy', granted: true, version: String(v), updated_at: now }
        ]),
        sb.from('profiles').update({ preferred_language: T.lang() }).eq('id', user.id)
      ]);
    }).then(function () {
      return sb.from('profiles').select('display_name').eq('id', user.id).single();
    }).then(function (r) {
      if (r.data && !r.data.display_name) { renderNamePrompt(user); return; }
      finish();
    }).catch(finish);
  }
  function finish() {
    var n = nextUrl();
    if (n) location.replace(n); else setTab('orders');
  }
  function renderNamePrompt(user) {
    shell(t('ما الاسم الذي نناديك به؟', 'What should we call you?'),
      '<div class="panelbox"><form id="nf"><div class="field"><label for="dn">' + t('الاسم', 'Name') + '</label><input id="dn" maxlength="40" autocomplete="nickname"></div>' +
      '<button class="btn" type="submit">' + t('حفظ', 'Save') + '</button> <button class="btn ghost" type="button" id="skip">' + t('لاحقًا', 'Later') + '</button></form></div>');
    document.getElementById('dn').focus();
    document.getElementById('skip').addEventListener('click', finish);
    document.getElementById('nf').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = document.getElementById('dn').value.trim();
      if (!v) { finish(); return; }
      sb.from('profiles').update({ display_name: v }).eq('id', user.id).then(finish, finish);
    });
  }

  // ---------- signed in ----------
  var STATUS = {
    pending: ['قيد المراجعة', 'Pending'], confirmed: ['مؤكَّد', 'Confirmed'], out_for_delivery: ['في الطريق', 'Out for delivery'],
    delivered: ['تم التوصيل', 'Delivered'], cancelled: ['ملغى', 'Cancelled']
  };
  var PAY = { cash_on_delivery: ['الدفع عند الاستلام', 'Cash on delivery'], cliq: ['CliQ', 'CliQ'], card: ['بطاقة', 'Card'] };
  function tabs(active) {
    var list = [['orders', 'طلباتي', 'My orders'], ['addresses', 'العناوين', 'Addresses'], ['profile', 'الملف الشخصي', 'Profile']];
    return '<div class="chips" role="tablist" style="margin:0 0 22px">' + list.map(function (x) {
      return '<button type="button" role="tab" class="chip' + (x[0] === active ? ' on' : '') + '" aria-selected="' + (x[0] === active) + '" data-tab="' + x[0] + '">' + t(x[1], x[2]) + '</button>';
    }).join('') + '</div>';
  }
  function wireTabs() {
    app.querySelectorAll('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); }); });
  }

  function renderOrders(user) {
    document.title = t('طلباتي — Tasanya', 'My orders — Tasanya');
    shell(t('حسابي', 'My account'), tabs('orders') + '<div id="list"><div class="panelbox"><div class="ln skel" style="height:14px;width:50%"></div></div></div>');
    wireTabs();
    sb.from('orders').select('id,order_number,status,payment_method,payment_status,subtotal_fils,delivery_fils,total_fils,created_at,address_snapshot,order_items(name_snapshot,unit_price_fils,quantity,product_id)').order('created_at', { ascending: false }).limit(50).then(function (r) {
      var el = document.getElementById('list');
      if (r.error) { el.innerHTML = '<div class="note bad">' + t('تعذّر تحميل الطلبات.', 'Could not load orders.') + '</div>'; return; }
      if (!r.data.length) { el.innerHTML = '<div class="empty"><img src="/assets/logo.svg" alt=""><h2>' + t('لا توجد طلبات بعد', 'No orders yet') + '</h2><p></p><a class="btn" href="/shop/">' + t('تصفح المتجر', 'Browse the shop') + '</a></div>'; return; }
      el.innerHTML = r.data.map(function (o) {
        var s = STATUS[o.status] || [o.status, o.status], pm = PAY[o.payment_method] || [o.payment_method, o.payment_method];
        var a = o.address_snapshot || {};
        return '<details class="panelbox order"><summary><span><b dir="ltr">#' + esc(o.order_number) + '</b><small>' + esc(T.date(o.created_at)) + '</small></span><span class="st st-' + esc(o.status) + '">' + esc(t(s[0], s[1])) + '</span><b>' + esc(T.money(o.total_fils)) + '</b></summary>' +
          '<div class="obody">' + (o.order_items || []).map(function (i) { return '<div class="srow"><span>' + esc(i.name_snapshot) + ' × ' + i.quantity + '</span><b>' + esc(T.money(i.unit_price_fils * i.quantity)) + '</b></div>'; }).join('') +
          '<div class="srow"><span>' + t('التوصيل', 'Delivery') + '</span><b>' + (o.delivery_fils ? esc(T.money(o.delivery_fils)) : t('مجاني', 'Free')) + '</b></div>' +
          '<div class="srow tot"><span>' + t('المجموع', 'Total') + '</span><b>' + esc(T.money(o.total_fils)) + '</b></div>' +
          '<p class="fine3">' + esc(t(pm[0], pm[1])) + ' · ' + esc([a.recipient_name, a.city === 'Amman' ? t('عمّان', 'Amman') : a.city, a.area, a.street].filter(Boolean).join('، ')) + '</p>' +
          '<button class="btn ghost" type="button" data-reorder="' + esc(o.id) + '">' + t('إعادة الطلب', 'Order again') + '</button></div></details>';
      }).join('');
      app.querySelectorAll('[data-reorder]').forEach(function (b) {
        b.addEventListener('click', function () {
          var o = r.data.filter(function (x) { return x.id === b.getAttribute('data-reorder'); })[0];
          (o.order_items || []).forEach(function (i) { T.cart.add(i.product_id, i.quantity); });
          location.href = '/cart/';
        });
      });
    });
  }

  function normPhone(v) {
    var d = String(v || '').replace(/[^\d+]/g, '');
    if (/^\+9627[789]\d{7}$/.test(d)) return d;
    if (/^009627[789]\d{7}$/.test(d)) return '+' + d.slice(2);
    if (/^07[789]\d{7}$/.test(d)) return '+962' + d.slice(1);
    if (/^7[789]\d{7}$/.test(d)) return '+962' + d;
    return null;
  }
  function renderAddresses(user) {
    document.title = t('العناوين — Tasanya', 'Addresses — Tasanya');
    var p = params(), editing = p.get('edit'), adding = p.get('new') === '1';
    shell(t('حسابي', 'My account'), tabs('addresses') + '<div id="list"><div class="panelbox"><div class="ln skel" style="height:14px;width:50%"></div></div></div>');
    wireTabs();
    Promise.all([sb.from('addresses').select('*').order('is_default', { ascending: false }).order('created_at', { ascending: false }), T.settings()]).then(function (res) {
      var r = res[0], st = res[1], el = document.getElementById('list');
      if (r.error) { el.innerHTML = '<div class="note bad">' + t('تعذّر تحميل العناوين.', 'Could not load addresses.') + '</div>'; return; }
      var list = r.data;
      if (adding || editing) {
        var a = list.filter(function (x) { return x.id === editing; })[0] || { city: 'Amman', is_default: !list.length };
        var cities = Array.isArray(st.delivery_cities) && st.delivery_cities.length ? st.delivery_cities : null;
        var cityField = cities
          ? '<select id="city">' + cities.map(function (c) { var v = typeof c === 'string' ? c : (c.en || c.ar); var lab = typeof c === 'string' ? c : t(c.ar || c.en, c.en || c.ar); return '<option value="' + esc(v) + '"' + (v === a.city ? ' selected' : '') + '>' + esc(lab) + '</option>'; }).join('') + '</select>'
          : '<input id="city" required value="' + esc(a.city === 'Amman' ? t('عمّان', 'Amman') : a.city) + '">';
        el.innerHTML = '<form class="panelbox" id="af" novalidate><div id="amsg"></div>' +
          '<div class="two"><div class="field"><label for="label">' + t('اسم العنوان (اختياري)', 'Label (optional)') + '</label><input id="label" maxlength="40" placeholder="' + t('البيت، العمل', 'Home, Work') + '" value="' + esc(a.label || '') + '"></div>' +
          '<div class="field"><label for="rn">' + t('اسم المستلم', 'Recipient name') + '</label><input id="rn" required maxlength="60" autocomplete="name" value="' + esc(a.recipient_name || '') + '"></div>' +
          '<div class="field"><label for="ph">' + t('رقم الهاتف', 'Phone number') + '</label><input id="ph" required dir="ltr" inputmode="tel" autocomplete="tel" placeholder="0791234567" value="' + esc(a.phone ? '0' + a.phone.replace('+962', '') : '') + '"><small>' + t('مثال 0791234567', 'Example 0791234567') + '</small></div>' +
          '<div class="field"><label for="city">' + t('المدينة', 'City') + '</label>' + cityField + '</div>' +
          '<div class="field"><label for="area">' + t('المنطقة', 'Area') + '</label><input id="area" required maxlength="60" value="' + esc(a.area || '') + '"></div>' +
          '<div class="field"><label for="street">' + t('الشارع والبناية', 'Street and building') + '</label><input id="street" required maxlength="120" value="' + esc(a.street || '') + '"></div></div>' +
          '<div class="field"><label for="details">' + t('تفاصيل إضافية (اختياري)', 'More details (optional)') + '</label><input id="details" maxlength="200" placeholder="' + t('الطابق، رقم الشقة، أقرب معلم', 'Floor, flat, nearest landmark') + '" value="' + esc(a.details || '') + '"></div>' +
          '<label class="toggle" style="margin-bottom:18px"><input type="checkbox" id="def"' + (a.is_default ? ' checked' : '') + '>' + t('العنوان الافتراضي', 'Default address') + '</label><br>' +
          '<button class="btn" type="submit">' + t('حفظ العنوان', 'Save address') + '</button> <button class="btn ghost" type="button" id="cancel">' + t('إلغاء', 'Cancel') + '</button></form>';
        document.getElementById('cancel').addEventListener('click', function () { setTab('addresses'); });
        document.getElementById('af').addEventListener('submit', function (e) {
          e.preventDefault();
          var v = function (id) { return document.getElementById(id).value.trim(); };
          var phone = normPhone(v('ph'));
          var bad = !v('rn') ? t('يرجى كتابة اسم المستلم.', 'Please enter the recipient name.')
            : !phone ? t('يرجى التأكد من الرقم، مثال 0791234567', 'Please check the number, e.g. 0791234567')
            : !v('city') || !v('area') || !v('street') ? t('يرجى إكمال المدينة والمنطقة والشارع.', 'Please fill in the city, area and street.') : null;
          if (bad) { document.getElementById('amsg').innerHTML = '<div class="note bad" role="alert">' + esc(bad) + '</div>'; return; }
          var city = v('city'); if (/^(عمان|عمّان|amman)$/i.test(city)) city = 'Amman';
          var row = { user_id: user.id, label: v('label'), recipient_name: v('rn'), phone: phone, city: city, area: v('area'), street: v('street'), details: v('details') || null, is_default: document.getElementById('def').checked };
          var save = function () { return editing ? sb.from('addresses').update(row).eq('id', editing) : sb.from('addresses').insert(row); };
          var pre = row.is_default ? sb.from('addresses').update({ is_default: false }).eq('user_id', user.id).eq('is_default', true) : Promise.resolve({});
          pre.then(save).then(function (res2) {
            if (res2.error) throw res2.error;
            var n = nextUrl(); if (n) location.href = n; else setTab('addresses');
          }).catch(function () { document.getElementById('amsg').innerHTML = '<div class="note bad" role="alert">' + t('تعذّر حفظ العنوان، لنحاول مرة أخرى.', "Couldn't save the address. Let's try again.") + '</div>'; });
        });
        return;
      }
      el.innerHTML = (list.length ? list.map(function (a) {
        return '<div class="panelbox addr"><div><b>' + esc(a.label || a.recipient_name) + (a.is_default ? ' <span class="st st-confirmed">' + t('افتراضي', 'Default') + '</span>' : '') + '</b><small>' + esc([a.recipient_name, a.city === 'Amman' ? t('عمّان', 'Amman') : a.city, a.area, a.street, a.details].filter(Boolean).join('، ')) + '</small><small dir="ltr">' + esc(a.phone) + '</small></div>' +
          '<div class="cact"><button class="lnk" type="button" data-edit="' + a.id + '">' + t('تعديل', 'Edit') + '</button><button class="lnk" type="button" data-del="' + a.id + '">' + t('حذف', 'Delete') + '</button></div></div>';
      }).join('') : '<div class="empty" style="padding:40px 16px"><h2>' + t('لا توجد عناوين بعد', 'No addresses yet') + '</h2><p></p></div>') +
        '<button class="btn" type="button" id="add" style="margin-top:16px">' + t('إضافة عنوان', 'Add an address') + '</button>';
      document.getElementById('add').addEventListener('click', function () { setTab('addresses', { new: '1' }); });
      app.querySelectorAll('[data-edit]').forEach(function (b) { b.addEventListener('click', function () { setTab('addresses', { edit: b.getAttribute('data-edit') }); }); });
      app.querySelectorAll('[data-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = t('تأكيد الحذف', 'Confirm delete'); return; }
          sb.from('addresses').delete().eq('id', b.getAttribute('data-del')).then(function () { setTab('addresses'); });
        });
      });
    });
  }

  function renderProfile(user) {
    document.title = t('الملف الشخصي — Tasanya', 'Profile — Tasanya');
    shell(t('حسابي', 'My account'), tabs('profile') + '<div id="list"></div>');
    wireTabs();
    sb.from('profiles').select('display_name,preferred_language').eq('id', user.id).single().then(function (r) {
      var pr = r.data || {};
      document.getElementById('list').innerHTML = '<form class="panelbox" id="pf"><div id="pmsg"></div>' +
        '<div class="field"><label>' + t('البريد الإلكتروني', 'Email') + '</label><input dir="ltr" value="' + esc(user.email || user.phone || '') + '" disabled></div>' +
        '<div class="field"><label for="dn">' + t('الاسم', 'Name') + '</label><input id="dn" maxlength="40" value="' + esc(pr.display_name || '') + '"></div>' +
        '<button class="btn" type="submit">' + t('حفظ', 'Save') + '</button></form>' +
        '<div class="panelbox" style="margin-top:18px"><button class="btn ghost" type="button" id="out">' + t('تسجيل الخروج', 'Sign out') + '</button>' +
        '</div><div class="panelbox" style="margin-top:18px"><h2 class="h2s">' + t('حذف الحساب', 'Delete account') + '</h2><p class="muted">' + t('يحذف حسابك ومنشوراتك وعناوينك نهائيًا، ولا يمكن التراجع عنه.', 'This permanently deletes your account, posts and addresses. It cannot be undone.') + '</p><div id="dmsg"></div><button class="btn ghost" type="button" id="del">' + t('حذف الحساب', 'Delete account') + '</button></div>';
      document.getElementById('pf').addEventListener('submit', function (e) {
        e.preventDefault();
        sb.from('profiles').update({ display_name: document.getElementById('dn').value.trim() }).eq('id', user.id).then(function (x) {
          document.getElementById('pmsg').innerHTML = x.error ? '<div class="note bad">' + t('تعذّر الحفظ.', "Couldn't save.") + '</div>' : '<div class="note good">' + t('تم الحفظ.', 'Saved.') + '</div>';
        });
      });
      var del = document.getElementById('del');
      del.addEventListener('click', function () {
        if (del.getAttribute('data-sure') !== '1') { del.setAttribute('data-sure', '1'); del.textContent = t('تأكيد الحذف النهائي', 'Confirm permanent deletion'); return; }
        del.disabled = true;
        sb.functions.invoke('delete-account', { method: 'POST', body: {} }).then(function (r) {
          if (r.error) throw r.error;
          return sb.auth.signOut();
        }).then(function () { T.cart.clear(); location.href = '/'; }).catch(function () {
          del.disabled = false;
          document.getElementById('dmsg').innerHTML = '<div class="note bad">' + t('تعذّر حذف الحساب الآن. تواصل معنا على ', "Couldn't delete the account right now. Contact us at ") + '<a class="lnk" dir="ltr" href="mailto:info@tasanya.com">info@tasanya.com</a></div>';
        });
      });
      document.getElementById('out').addEventListener('click', function () {
        sb.auth.signOut().then(function () { T.cart.clear(); location.href = '/shop/'; });
      });
    });
  }

  function route() {
    T.user().then(function (u) {
      if (!u) { renderSignIn(); return; }
      var tab = params().get('tab');
      if (!params().get('tab') && nextUrl()) { location.replace(nextUrl()); return; }
      if (tab === 'addresses') renderAddresses(u);
      else if (tab === 'profile') renderProfile(u);
      else renderOrders(u);
    });
  }
  route();
})();

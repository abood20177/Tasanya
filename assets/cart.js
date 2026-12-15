// Cart, checkout and order confirmation: /cart/, /cart/?step=checkout, /cart/?done=<number>
// Prices and stock shown here come from the database; the order total is
// computed again by place_order on the server.
(function () {
  var T = window.T, t = T.t, esc = T.esc, sb = T.sb;
  var app = document.getElementById('app');
  var rid = null; // client request id: one order per checkout, even on retry

  function params() { return new URLSearchParams(location.search); }
  function go(qs) { history.pushState(null, '', '/cart/' + (qs ? '?' + qs : '')); route(); }
  window.addEventListener('popstate', route);
  T.onLang(route);

  function shell(title, body) {
    app.innerHTML = '<section class="page"><div class="wrap"><h1>' + title + '</h1>' + body + '</div></section>';
  }
  function emptyBox(title, text, href, label) {
    return '<div class="empty"><img src="/assets/logo.svg" alt=""><h2>' + title + '</h2><p>' + text + '</p>' + (href ? '<a class="btn" href="' + href + '">' + label + '</a>' : '') + '</div>';
  }

  function loadLines() {
    var items = T.cart.get();
    if (!items.length) return Promise.resolve([]);
    var ids = items.map(function (x) { return x.id; });
    return sb.from('products').select('id,brand,name_ar,name_en,price_fils,stock,image_paths,category,is_published').in('id', ids).then(function (r) {
      if (r.error) throw r.error;
      var byId = {}; (r.data || []).forEach(function (p) { byId[p.id] = p; });
      var changed = false, lines = [];
      items.forEach(function (x) {
        var p = byId[x.id];
        if (!p || !p.is_published || p.category === 'aftercare' || p.stock < 1) { changed = true; return; }
        var q = Math.min(x.qty, p.stock); if (q !== x.qty) changed = true;
        lines.push({ p: p, qty: q });
      });
      if (changed) T.cart.save(lines.map(function (l) { return { id: l.p.id, qty: l.qty }; }));
      lines.changed = changed;
      return lines;
    });
  }
  function delivery(settings, subtotal, city) {
    var thr = settings.free_delivery_threshold_fils;
    if (typeof thr === 'number' && subtotal >= thr) return 0;
    var inAmman = !city || /^(amman|عمان|عمّان)$/i.test(String(city).trim());
    var fee = inAmman ? settings.delivery_fee_fils : settings.delivery_fee_outside_amman_fils;
    return typeof fee === 'number' ? fee : null;
  }
  function nm(p) { return T.lang() === 'en' ? (p.name_en || p.name_ar) : (p.name_ar || p.name_en); }

  // ---------- cart ----------
  function renderCart() {
    document.title = t('السلة — Tasanya', 'Cart — Tasanya');
    shell(t('السلة', 'Cart'), '<div class="panelbox"><div class="ln skel" style="height:14px;width:60%"></div></div>');
    Promise.all([loadLines(), T.settings()]).then(function (res) {
      var lines = res[0], st = res[1];
      if (!lines.length) {
        shell(t('السلة', 'Cart'), emptyBox(t('السلة فارغة', 'Your cart is empty'), t('لنكتشف منتجات جُرّبت ووُثّقت قبل أن تصلك.', 'Discover products tried and verified before they reach you.'), '/shop/', t('تصفح المتجر', 'Browse the shop')));
        return;
      }
      var sub = lines.reduce(function (s, l) { return s + l.p.price_fils * l.qty; }, 0);
      var del = delivery(st, sub, null);
      var thr = st.free_delivery_threshold_fils;
      var rows = lines.map(function (l) {
        var pic = l.p.image_paths && l.p.image_paths[0];
        return '<div class="cline"><a class="cimg" href="/shop/?p=' + encodeURIComponent(l.p.id) + '">' + (pic ? '<img src="' + esc(T.img(pic)) + '" alt="" loading="lazy">' : '<img src="/assets/mark.svg" alt="" style="padding:14px">') + '</a>' +
          '<div class="cinfo"><span class="brand-n" dir="ltr">' + esc(l.p.brand) + '</span><a href="/shop/?p=' + encodeURIComponent(l.p.id) + '" class="nm">' + esc(nm(l.p)) + '</a><span class="price">' + esc(T.money(l.p.price_fils * l.qty)) + '</span></div>' +
          '<div class="cact"><div class="stepper"><button type="button" data-dec="' + l.p.id + '"' + (l.qty <= 1 ? ' disabled' : '') + ' aria-label="' + t('إنقاص', 'Decrease') + '">−</button><span>' + l.qty + '</span><button type="button" data-inc="' + l.p.id + '"' + (l.qty >= l.p.stock ? ' disabled' : '') + ' aria-label="' + t('زيادة', 'Increase') + '">+</button></div>' +
          '<button class="lnk" type="button" data-rm="' + l.p.id + '">' + t('إزالة', 'Remove') + '</button></div></div>';
      }).join('');
      var freeNote = (typeof thr === 'number' && sub < thr) ? '<p class="fine3">' + t('التوصيل مجاني للطلبات من ', 'Free delivery on orders from ') + esc(T.money(thr)) + '</p>' : '';
      shell(t('السلة', 'Cart'),
        (lines.changed ? '<div class="note good">' + t('تم تحديث السلة حسب الكميات المتاحة.', 'Your cart was updated to match available stock.') + '</div>' : '') +
        '<div class="cgrid"><div class="panelbox">' + rows + '</div>' +
        '<aside class="panelbox sum"><h2>' + t('ملخص الطلب', 'Order summary') + '</h2>' +
        '<div class="srow"><span>' + t('المجموع الفرعي', 'Subtotal') + '</span><b>' + esc(T.money(sub)) + '</b></div>' +
        '<div class="srow"><span>' + t('التوصيل (عمّان)', 'Delivery (Amman)') + '</span><b>' + (del === null ? t('يُحدَّد عند الطلب', 'Set at checkout') : del === 0 ? t('مجاني', 'Free') : esc(T.money(del))) + '</b></div>' +
        '<div class="srow tot"><span>' + t('المجموع', 'Total') + '</span><b>' + esc(T.money(sub + (del || 0))) + '</b></div>' + freeNote +
        '<button class="btn" style="width:100%;margin-top:14px" type="button" id="toCheckout">' + t('متابعة الطلب', 'Checkout') + '</button>' +
        '<p class="fine3">' + t('الدفع عند الاستلام.', 'Cash on delivery.') + '</p></aside></div>');
      app.querySelectorAll('[data-inc],[data-dec],[data-rm]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-inc') || b.getAttribute('data-dec') || b.getAttribute('data-rm');
          var l = lines.filter(function (x) { return x.p.id === id; })[0];
          if (b.hasAttribute('data-rm')) T.cart.remove(id);
          else T.cart.set(id, Math.max(1, Math.min(l.p.stock, l.qty + (b.hasAttribute('data-inc') ? 1 : -1))));
          renderCart();
        });
      });
      document.getElementById('toCheckout').addEventListener('click', function () {
        T.user().then(function (u) {
          if (u) go('step=checkout');
          else location.href = '/account/?next=' + encodeURIComponent('/cart/?step=checkout');
        });
      });
    }).catch(function () {
      shell(t('السلة', 'Cart'), emptyBox(t('تعذّر تحميل السلة', 'Could not load the cart'), t('تحقق من الاتصال وحاول مرة أخرى.', 'Check your connection and try again.')));
    });
  }

  // ---------- checkout ----------
  var chosenAddr = null, payMethod = 'cash_on_delivery';
  function renderCheckout() {
    document.title = t('إتمام الطلب — Tasanya', 'Checkout — Tasanya');
    shell(t('إتمام الطلب', 'Checkout'), '<div class="panelbox"><div class="ln skel" style="height:14px;width:60%"></div></div>');
    T.user().then(function (u) {
      if (!u) { location.replace('/account/?next=' + encodeURIComponent('/cart/?step=checkout')); return; }
      return Promise.all([loadLines(), T.settings(), sb.from('addresses').select('*').order('is_default', { ascending: false }).order('created_at', { ascending: false })]).then(function (res) {
        var lines = res[0], st = res[1], addrs = (res[2].data || []);
        if (!lines.length) { go(''); return; }
        if (!chosenAddr || !addrs.some(function (a) { return a.id === chosenAddr; })) chosenAddr = addrs[0] ? addrs[0].id : null;
        var addr = addrs.filter(function (a) { return a.id === chosenAddr; })[0];
        var sub = lines.reduce(function (s, l) { return s + l.p.price_fils * l.qty; }, 0);
        var del = delivery(st, sub, addr && addr.city);
        var cliq = st.cliq_alias;
        if (payMethod === 'cliq' && !cliq) payMethod = 'cash_on_delivery';
        var addrHTML = addrs.length
          ? addrs.map(function (a) {
              return '<label class="radio"><input type="radio" name="addr" value="' + a.id + '"' + (a.id === chosenAddr ? ' checked' : '') + '><span><b>' + esc(a.label || a.recipient_name) + '</b><small>' + esc([a.recipient_name, a.city === 'Amman' ? t('عمّان', 'Amman') : a.city, a.area, a.street, a.details].filter(Boolean).join('، ')) + '</small><small dir="ltr">' + esc(a.phone) + '</small></span></label>';
            }).join('') + '<a class="lnk" href="/account/?tab=addresses&new=1&next=' + encodeURIComponent('/cart/?step=checkout') + '">' + t('إضافة عنوان', 'Add an address') + '</a>'
          : '<div class="empty" style="padding:30px 16px"><h2 style="font-size:19px">' + t('لنضف عنوان التوصيل', "Let's add a delivery address") + '</h2><a class="btn" href="/account/?tab=addresses&new=1&next=' + encodeURIComponent('/cart/?step=checkout') + '">' + t('إضافة عنوان', 'Add an address') + '</a></div>';
        var pay = '<label class="radio"><input type="radio" name="pay" value="cash_on_delivery"' + (payMethod === 'cash_on_delivery' ? ' checked' : '') + '><span><b>' + t('الدفع عند الاستلام', 'Cash on delivery') + '</b><small>' + t('الدفع نقدًا عند وصول الطلب', 'Pay in cash when the order arrives') + '</small></span></label>' +
          (cliq ? '<label class="radio"><input type="radio" name="pay" value="cliq"' + (payMethod === 'cliq' ? ' checked' : '') + '><span><b>CliQ</b><small>' + t('تحويل عبر CliQ، ونؤكد الطلب بعد استلام التحويل خلال ساعات العمل', 'Transfer with CliQ; we confirm the order once the transfer arrives during working hours') + '</small></span></label>' : '');
        var items = lines.map(function (l) { return '<div class="srow"><span>' + esc(nm(l.p)) + ' × ' + l.qty + '</span><b>' + esc(T.money(l.p.price_fils * l.qty)) + '</b></div>'; }).join('');
        shell(t('إتمام الطلب', 'Checkout'),
          '<div id="msg"></div><div class="cgrid"><div>' +
          '<div class="panelbox" style="margin-bottom:18px"><h2 class="h2s">' + t('عنوان التوصيل', 'Delivery address') + '</h2>' + addrHTML + '</div>' +
          '<div class="panelbox" style="margin-bottom:18px"><h2 class="h2s">' + t('طريقة الدفع', 'Payment method') + '</h2>' + pay + '</div>' +
          '<div class="panelbox"><div class="field" style="margin:0"><label for="note">' + t('ملاحظات للمندوب (اختياري)', 'Note for the courier (optional)') + '</label><textarea id="note" rows="3" maxlength="300"></textarea></div></div></div>' +
          '<aside class="panelbox sum"><h2>' + t('ملخص الطلب', 'Order summary') + '</h2>' + items +
          '<div class="srow" style="border-top:1px solid var(--hair);padding-top:12px;margin-top:6px"><span>' + t('المجموع الفرعي', 'Subtotal') + '</span><b>' + esc(T.money(sub)) + '</b></div>' +
          '<div class="srow"><span>' + t('التوصيل', 'Delivery') + '</span><b>' + (del === null ? '—' : del === 0 ? t('مجاني', 'Free') : esc(T.money(del))) + '</b></div>' +
          '<div class="srow tot"><span>' + t('المجموع', 'Total') + '</span><b>' + esc(T.money(sub + (del || 0))) + '</b></div>' +
          '<button class="btn" style="width:100%;margin-top:14px" type="button" id="place"' + (addr && del !== null ? '' : ' disabled') + '>' + t('تأكيد الطلب', 'Place order') + ' · ' + esc(T.money(sub + (del || 0))) + '</button>' +
          (del === null ? '<p class="fine3">' + t('رسوم التوصيل غير محددة بعد، لذلك لا يمكن إتمام الطلب الآن.', 'Delivery fees are not set yet, so orders cannot be placed right now.') + '</p>' : '') +
          '</aside></div>');
        app.querySelectorAll('input[name=addr]').forEach(function (r) { r.addEventListener('change', function () { chosenAddr = r.value; renderCheckout(); }); });
        app.querySelectorAll('input[name=pay]').forEach(function (r) { r.addEventListener('change', function () { payMethod = r.value; }); });
        var placeBtn = document.getElementById('place');
        placeBtn.addEventListener('click', function () {
          if (!rid) rid = sessionStorage.getItem('tasanya-rid') || T.uuid();
          sessionStorage.setItem('tasanya-rid', rid);
          placeBtn.disabled = true; placeBtn.textContent = t('جارٍ إرسال الطلب…', 'Placing order…');
          sb.rpc('place_order', {
            p_items: lines.map(function (l) { return { product_id: l.p.id, quantity: l.qty }; }),
            p_address_id: chosenAddr,
            p_payment_method: payMethod,
            p_courier_note: document.getElementById('note').value.trim() || null,
            p_client_request_id: rid
          }).then(function (r) {
            if (r.error) throw r.error;
            var row = Array.isArray(r.data) ? r.data[0] : r.data;
            T.cart.clear(); rid = null; sessionStorage.removeItem('tasanya-rid');
            history.replaceState(null, '', '/cart/?done=' + encodeURIComponent(row.order_number));
            route();
          }).catch(function (e) {
            var m = String((e && e.message) || '');
            if (m === 'product_unavailable' || m === 'insufficient_stock') {
              // Stock changed: drop the missing product; the cart page re-reads stock and caps quantities.
              if (m === 'product_unavailable' && e.details) T.cart.remove(e.details);
              rid = null; sessionStorage.removeItem('tasanya-rid');
              go('');
              return;
            }
            var text = {
              address_invalid: t('يرجى اختيار عنوان توصيل صحيح.', 'Please choose a valid delivery address.'),
              payment_method_unavailable: t('طريقة الدفع هذه غير متاحة الآن.', 'This payment method is not available right now.'),
              delivery_fee_not_configured: t('رسوم التوصيل غير محددة بعد.', 'Delivery fees are not set yet.'),
              empty_cart: t('السلة فارغة.', 'Your cart is empty.'),
              authentication_required: t('يرجى تسجيل الدخول أولًا.', 'Please sign in first.')
            }[m] || t('لم يكتمل الطلب، لنحاول مرة أخرى.', "The order didn't go through. Let's try again.");
            document.getElementById('msg').innerHTML = '<div class="note bad" role="alert">' + esc(text) + '</div>';
            placeBtn.disabled = false; placeBtn.textContent = t('تأكيد الطلب', 'Place order') + ' · ' + T.money(sub + (del || 0));
            window.scrollTo(0, 0);
          });
        });
      });
    }).catch(function () {
      shell(t('إتمام الطلب', 'Checkout'), emptyBox(t('تعذّر التحميل', 'Could not load'), t('تحقق من الاتصال وحاول مرة أخرى.', 'Check your connection and try again.')));
    });
  }

  function renderDone(num) {
    document.title = t('تم استلام الطلب — Tasanya', 'Order received — Tasanya');
    shell('', '<div class="empty"><img src="/assets/logo.svg" alt=""><h2>' + t('تم استلام طلبك', 'Your order is in') + '</h2><p>' + t('رقم الطلب', 'Order number') + ' <b dir="ltr">#' + esc(num) + '</b>. ' + t('سنتواصل معك لتأكيد التوصيل.', "We'll contact you to confirm delivery.") + '</p>' +
      '<a class="btn" href="/account/?tab=orders">' + t('متابعة طلباتي', 'Track my orders') + '</a> <a class="btn ghost" href="/shop/">' + t('العودة للمتجر', 'Back to the shop') + '</a></div>');
    app.querySelector('h1').remove();
  }

  function route() {
    var p = params();
    if (p.get('done')) renderDone(p.get('done'));
    else if (p.get('step') === 'checkout') renderCheckout();
    else renderCart();
  }
  route();
})();

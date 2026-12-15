// AI advisor panel (the round button on every page).
// Talks to the advisor-chat server function; the AI provider, model and key
// live on the server, never in this file. Works only after sign-in and the
// person's explicit ai_advisor consent.
(function () {
  var panel = document.getElementById('panel'), fab = document.getElementById('fab');
  if (!panel || !fab) return;
  var body = panel.querySelector('.panel-b'), small = panel.querySelector('.panel-h small');
  var C = window.TASANYA, started = false, convId = null, busy = false;
  function L() { return document.documentElement.lang === 'en' ? 'en' : 'ar'; }
  function t(ar, en) { return L() === 'en' ? en : ar; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function client() {
    if (window.T && window.T.sb) return Promise.resolve(window.T.sb);
    return new Promise(function (res, rej) {
      if (window.supabase && window.supabase.createClient) return res(window.supabase.createClient(C.supabaseUrl, C.supabaseKey));
      var s = document.createElement('script'); s.src = '/assets/vendor/supabase.js';
      s.onload = function () { res(window.supabase.createClient(C.supabaseUrl, C.supabaseKey)); };
      s.onerror = rej; document.head.appendChild(s);
    });
  }
  function settings(sb) {
    return sb.from('app_settings').select('key,value').in('key', ['advisor_disclaimer_ar', 'advisor_disclaimer_en']).then(function (r) {
      var o = {}; (r.data || []).forEach(function (x) { o[x.key] = x.value; }); return o;
    });
  }
  function note(html) { body.innerHTML = html; }

  function start() {
    if (started) return; started = true;
    if (small) small.textContent = t('إرشاد عام للعناية', 'General care guidance');
    note('<div class="bubble">' + t('لحظة…', 'One moment…') + '</div>');
    client().then(function (sb) {
      return sb.auth.getSession().then(function (r) {
        var s = r.data && r.data.session;
        if (!s) {
          note('<div class="bubble">' + t('أهلًا بك. لنسجّل الدخول أولًا حتى نبدأ الحديث عن روتين العناية والمكونات.', "Hello. Let's sign in first, then we can talk about your care routine and ingredients.") + '</div>' +
            '<a class="btn" style="min-height:42px" href="/account/?next=' + encodeURIComponent(location.pathname + location.search) + '">' + t('تسجيل الدخول', 'Sign in') + '</a>');
          started = false; return;
        }
        return Promise.all([sb.from('consents').select('granted').eq('user_id', s.user.id).eq('kind', 'ai_advisor').maybeSingle(), settings(sb)]).then(function (res) {
          var ok = res[0].data && res[0].data.granted, st = res[1];
          var disc = L() === 'en' ? st.advisor_disclaimer_en : st.advisor_disclaimer_ar;
          if (!disc) {
            note('<div class="bubble">' + t('المستشار الذكي قيد التجهيز، وسيكون متاحًا هنا قريبًا.', 'The AI advisor is being set up and will be available here soon.') + '</div>');
            started = false; return;
          }
          if (!ok) {
            note('<div class="bubble">' + esc(disc) + '</div><p class="fine2">' + t('لنبدأ، نحتاج موافقتك على معالجة رسائلك مع المستشار. يمكنك إيقاف ذلك لاحقًا.', 'To start, we need your consent to process your messages with the advisor. You can turn this off later.') + '</p>' +
              '<button class="btn" style="min-height:42px" type="button" id="advOk">' + t('أوافق وأبدأ', 'I agree, start') + '</button>');
            document.getElementById('advOk').addEventListener('click', function () {
              sb.from('consents').upsert({ user_id: s.user.id, kind: 'ai_advisor', granted: true, version: 'web-1', updated_at: new Date().toISOString() }).then(function (r2) {
                if (r2.error) { note('<div class="bubble">' + t('تعذّر حفظ الموافقة، لنحاول مرة أخرى.', "Couldn't save your consent. Let's try again.") + '</div>'); started = false; return; }
                chatUI(sb, disc);
              });
            });
            return;
          }
          chatUI(sb, disc);
        });
      });
    }).catch(function () {
      note('<div class="bubble">' + t('تعذّر الاتصال الآن، لنحاول بعد قليل.', "Couldn't connect right now. Let's try again shortly.") + '</div>');
      started = false;
    });
  }

  function chatUI(sb, disc) {
    note('<div class="advlog" id="advLog" aria-live="polite"><div class="bubble">' + t('أهلًا بك. كيف أساعدك في روتين العناية اليوم؟', 'Hello. How can I help with your care routine today?') + '</div></div>' +
      '<form class="advf" id="advF"><input id="advIn" maxlength="1000" autocomplete="off" placeholder="' + t('اكتب سؤالك…', 'Type your question…') + '" aria-label="' + t('رسالتك', 'Your message') + '"><button class="btn" type="submit" aria-label="' + t('إرسال', 'Send') + '">↑</button></form>' +
      '<p class="fine2">' + esc(disc) + '</p>');
    document.getElementById('advF').addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = document.getElementById('advIn'), msg = inp.value.trim();
      if (!msg || busy) return;
      inp.value = ''; send(sb, msg);
    });
    document.getElementById('advIn').focus();
  }
  function add(cls, html) {
    var log = document.getElementById('advLog'); var d = document.createElement('div');
    d.className = 'bubble ' + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
  }
  function send(sb, msg) {
    busy = true;
    add('me', esc(msg));
    var out = add('ai', '<span class="dots">•••</span>'), text = '';
    sb.auth.getSession().then(function (r) {
      var token = r.data.session && r.data.session.access_token;
      return fetch(C.supabaseUrl + '/functions/v1/advisor-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: C.supabaseKey, Authorization: 'Bearer ' + token },
        body: JSON.stringify({ message: msg, locale: L(), conversation_id: convId })
      });
    }).then(function (res) {
      if (!res.ok) {
        return res.json().catch(function () { return {}; }).then(function (j) {
          var c = j.code || j.error;
          out.innerHTML = esc({
            daily_limit: t('وصلت لحد الرسائل اليومي، لنكمل غدًا.', "You've reached today's message limit. Let's continue tomorrow."),
            advisor_not_configured: t('المستشار الذكي قيد التجهيز، وسيكون متاحًا قريبًا.', 'The AI advisor is being set up and will be available soon.'),
            consent_required: t('نحتاج موافقتك أولًا.', 'We need your consent first.')
          }[c] || t('تعذّر الرد الآن، لنحاول مرة أخرى.', "Couldn't reply right now. Let's try again."));
        });
      }
      var reader = res.body.getReader(), dec = new TextDecoder(), buf = '';
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) return;
          buf += dec.decode(r.value, { stream: true });
          var parts = buf.split('\n\n'); buf = parts.pop();
          parts.forEach(function (chunk) {
            var ev = (chunk.match(/^event: (.*)$/m) || [])[1], data = (chunk.match(/^data: (.*)$/m) || [])[1];
            var d = {}; try { d = JSON.parse(data || '{}'); } catch (e) {}
            if (ev === 'sentence') { text += (text ? ' ' : '') + d.text; out.innerHTML = esc(text); }
            if (ev === 'error') { out.innerHTML = esc(d.fallback || t('تعذّر الرد الآن.', "Couldn't reply right now.")); }
            if (ev === 'done') {
              convId = d.conversation_id || convId;
              if (d.products && d.products.length) {
                out.innerHTML += '<div class="advp">' + d.products.map(function (p) {
                  return '<a href="/shop/?p=' + encodeURIComponent(p.id) + '">' + esc(p.reason || t('عرض المنتج', 'View product')) + '</a>';
                }).join('') + '</div>';
              }
            }
          });
          var log = document.getElementById('advLog'); if (log) log.scrollTop = log.scrollHeight;
          return pump();
        });
      }
      return pump();
    }).catch(function () {
      out.innerHTML = esc(t('تعذّر الاتصال، لنحاول مرة أخرى.', "Couldn't connect. Let's try again."));
    }).then(function () { busy = false; });
  }

  fab.addEventListener('click', function () { if (panel.classList.contains('open')) start(); });
})();

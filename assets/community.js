// Community: feed (/community/), post (/community/?post=<id>), new post (/community/?new=1).
// Readable by signed-in members only. New posts wait for moderation before others see them.
(function () {
  var T = window.T, t = T.t, esc = T.esc, sb = T.sb;
  var app = document.getElementById('app');
  var me = null, feedKind = '', feed = [], feedDone = false, loading = false;

  function params() { return new URLSearchParams(location.search); }
  function go(qs) { history.pushState(null, '', '/community/' + (qs ? '?' + qs : '')); route(); }
  window.addEventListener('popstate', route);
  T.onLang(route);

  function shell(body) { app.innerHTML = '<section class="page"><div class="wrap narrow">' + body + '</div></section>'; }
  function ago(iso) {
    var s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    var en = T.lang() === 'en';
    if (s < 60) return en ? 'just now' : 'الآن';
    var m = Math.floor(s / 60); if (m < 60) return en ? m + ' min ago' : 'منذ ' + (m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : m + ' دقائق');
    var h = Math.floor(m / 60); if (h < 24) return en ? h + 'h ago' : 'منذ ' + (h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h + ' ساعات');
    var d = Math.floor(h / 24); if (d < 7) return en ? d + 'd ago' : 'منذ ' + (d === 1 ? 'يوم' : d === 2 ? 'يومين' : d + ' أيام');
    return T.date(iso);
  }
  function avatar(name) {
    var ch = (String(name || '').trim().charAt(0) || '•').toUpperCase();
    return '<span class="av" aria-hidden="true">' + esc(ch) + '</span>';
  }
  function who(name) { return name && name.trim() ? name : t('عضو في المجتمع', 'Community member'); }
  function errText(e) {
    var m = String((e && e.message) || '');
    if (/content_not_allowed/.test(m)) return t('بعض الكلمات غير مسموحة في المجتمع، لنعدّل النص.', "Some words aren't allowed in the community. Let's edit the text.");
    return t('لم يكتمل الطلب، لنحاول مرة أخرى.', "That didn't go through. Let's try again.");
  }
  function signedOut() {
    document.title = t('المجتمع — Tasanya', 'Community — Tasanya');
    shell('<div class="empty"><img src="/assets/logo.svg" alt=""><h2>' + t('المجتمع', 'Community') + '</h2><p>' + t('المجتمع مساحة لتبادل التجارب والأسئلة. لنسجّل الدخول للمشاركة والقراءة.', "The community is a space to share experiences and questions. Let's sign in to read and take part.") + '</p><a class="btn" href="' + T.signInUrl() + '">' + t('تسجيل الدخول', 'Sign in') + '</a></div>');
  }
  function notReady() {
    shell('<div class="empty"><img src="/assets/logo.svg" alt=""><h2>' + t('المجتمع قريبًا', 'Community coming soon') + '</h2><p>' + t('نجهّز مساحة المجتمع الآن، وستفتح هنا قريبًا.', "We're getting the community ready. It opens here soon.") + '</p><a class="btn" href="/shop/">' + t('تصفح المتجر', 'Browse the shop') + '</a></div>');
  }

  // ---------- feed ----------
  function cardHTML(p) {
    var pending = p.status === 'pending';
    var body = esc(p.body);
    return '<article class="panelbox post" data-id="' + esc(p.id) + '">' +
      '<header class="ph-h">' + avatar(p.author_display_name) + '<span><b>' + esc(who(p.author_display_name)) + '</b><small>' + esc(ago(p.created_at)) + '</small></span>' +
      (p.kind === 'qa' ? '<span class="st st-confirmed">' + t('سؤال', 'Question') + '</span>' : '') +
      (pending ? '<span class="st st-pending">' + t('قيد المراجعة', 'In review') + '</span>' : '') + '</header>' +
      '<a class="pbody clamp" href="/community/?post=' + encodeURIComponent(p.id) + '">' + body + '</a>' +
      (p.featured_comment_body ? '<div class="feat"><b>' + t('إجابة مميزة من فريق Tasanya', 'Featured answer from the Tasanya team') + '</b><p>' + esc(p.featured_comment_body) + '</p></div>' : '') +
      '<div class="pact"><button type="button" class="pa' + (p.liked_by_me ? ' on' : '') + '" data-like="' + esc(p.id) + '" aria-pressed="' + !!p.liked_by_me + '" aria-label="' + t('إعجاب', 'Like') + '"><svg class="ico"><use href="#i-heart"/></svg><span>' + (p.like_count || 0) + '</span></button>' +
      '<a class="pa" href="/community/?post=' + encodeURIComponent(p.id) + '" aria-label="' + t('التعليقات', 'Comments') + '"><svg class="ico"><use href="#i-comment"/></svg><span>' + (p.comment_count || 0) + '</span></a>' +
      '<button type="button" class="pa' + (p.saved_by_me ? ' on' : '') + '" data-save="' + esc(p.id) + '" aria-pressed="' + !!p.saved_by_me + '" aria-label="' + t('حفظ', 'Save') + '"><svg class="ico"><use href="#i-bookmark"/></svg></button></div></article>';
  }
  function renderFeed() {
    document.title = t('المجتمع — Tasanya', 'Community — Tasanya');
    var kinds = [['', 'الكل', 'All'], ['qa', 'أسئلة', 'Questions'], ['post', 'تجارب', 'Experiences']];
    shell('<div class="chead"><h1>' + t('المجتمع', 'Community') + '</h1><a class="btn" href="/community/?new=1">' + t('مشاركة', 'Share') + '</a></div>' +
      '<div id="rules"></div>' +
      '<div class="chips" style="margin:0 0 20px">' + kinds.map(function (k) { return '<button type="button" class="chip' + (k[0] === feedKind ? ' on' : '') + '" data-kind="' + k[0] + '">' + t(k[1], k[2]) + '</button>'; }).join('') + '</div>' +
      '<div id="feed"><div class="panelbox"><div class="ln skel" style="height:14px;width:60%"></div><div class="ln skel" style="height:14px;width:90%"></div></div></div><div id="more" style="text-align:center"></div>');
    app.querySelectorAll('[data-kind]').forEach(function (b) { b.addEventListener('click', function () { feedKind = b.getAttribute('data-kind'); renderFeed(); }); });
    T.settings().then(function (st) {
      var rules = T.lang() === 'en' ? st.community_rules_en : st.community_rules_ar;
      document.getElementById('rules').innerHTML = '<details class="panelbox rules"><summary><b>' + t('قواعد مجتمعنا: لطف واحترام', 'Our community rules: kindness and respect') + '</b></summary>' + (rules ? '<p>' + esc(rules) + '</p>' : '') + '</details>';
    });
    feed = []; feedDone = false; loadFeed();
  }
  function loadFeed() {
    if (loading || feedDone) return; loading = true;
    var before = feed.length ? feed[feed.length - 1].created_at : null;
    sb.rpc('community_feed', { p_kind: feedKind || null, p_limit: 20, p_before: before }).then(function (r) {
      loading = false;
      if (r.error) { if (r.error.code === 'PGRST202' || /does not exist|schema cache/.test(r.error.message || '')) notReady(); else document.getElementById('feed').innerHTML = '<div class="note bad">' + errText(r.error) + '</div>'; return; }
      var rows = r.data || [];
      feed = feed.concat(rows); feedDone = rows.length < 20;
      var el = document.getElementById('feed'); if (!el) return;
      el.innerHTML = feed.length ? feed.map(cardHTML).join('') : '<div class="empty"><img src="/assets/logo.svg" alt=""><h2>' + t('لنبدأ أول حديث في المجتمع', "Let's start the first conversation") + '</h2><p></p><a class="btn" href="/community/?new=1">' + t('مشاركة', 'Share') + '</a></div>';
      document.getElementById('more').innerHTML = feedDone ? '' : '<button class="btn ghost" type="button" id="moreBtn">' + t('عرض المزيد', 'Show more') + '</button>';
      var mb = document.getElementById('moreBtn'); if (mb) mb.addEventListener('click', loadFeed);
    });
  }

  // like / save (optimistic, rolled back on failure)
  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-like],[data-save]'); if (!b || !me) return;
    var like = b.hasAttribute('data-like'), id = b.getAttribute(like ? 'data-like' : 'data-save');
    var on = !b.classList.contains('on'), cnt = b.querySelector('span');
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    if (cnt) cnt.textContent = Math.max(0, Number(cnt.textContent) + (on ? 1 : -1));
    var table = like ? 'post_likes' : 'post_saves';
    var q = on ? sb.from(table).insert({ post_id: id, user_id: me.id }) : sb.from(table).delete().eq('post_id', id).eq('user_id', me.id);
    q.then(function (r) {
      if (r.error && r.error.code !== '23505') {
        b.classList.toggle('on', !on); b.setAttribute('aria-pressed', !on);
        if (cnt) cnt.textContent = Math.max(0, Number(cnt.textContent) + (on ? -1 : 1));
      }
    });
  });

  // ---------- post ----------
  var REASONS = [['abuse', 'محتوى غير لطيف أو تنمّر', 'Unkind content or bullying'], ['medical_misinfo', 'معلومة طبية مضللة', 'Misleading medical information'], ['spam', 'إعلان أو رسائل مزعجة', 'Advertising or spam'], ['other', 'سبب آخر', 'Other reason']];
  function reportBox(kind, id) {
    return '<div class="panelbox rep" id="rep"><h2 class="h2s">' + t('إبلاغ للمراجعة', 'Report for review') + '</h2>' +
      REASONS.map(function (r, i) { return '<label class="radio"><input type="radio" name="rr" value="' + r[0] + '"' + (i ? '' : ' checked') + '><span><b>' + t(r[1], r[2]) + '</b></span></label>'; }).join('') +
      '<div class="field"><label for="rt">' + t('تفاصيل (اختياري)', 'Details (optional)') + '</label><textarea id="rt" rows="2" maxlength="300"></textarea></div>' +
      '<button class="btn" type="button" id="repSend" data-k="' + kind + '" data-i="' + esc(id) + '">' + t('إرسال البلاغ', 'Send report') + '</button> <button class="btn ghost" type="button" id="repX">' + t('إلغاء', 'Cancel') + '</button></div>';
  }
  function renderPost(id) {
    document.title = t('منشور — Tasanya', 'Post — Tasanya');
    shell('<div class="panelbox"><div class="ln skel" style="height:14px;width:60%"></div></div>');
    Promise.all([
      sb.from('posts').select('id,author_id,kind,body,status,created_at,profiles(display_name)').eq('id', id).maybeSingle(),
      sb.from('comments').select('id,author_id,body,created_at,is_featured,profiles(display_name)').eq('post_id', id).order('created_at', { ascending: true }),
      sb.from('post_likes').select('user_id', { count: 'exact' }).eq('post_id', id)
    ]).then(function (res) {
      var p = res[0].data;
      if (!p) { shell('<div class="empty"><h2>' + t('هذا المنشور غير متاح', 'This post is not available') + '</h2><p></p><a class="btn" href="/community/">' + t('العودة للمجتمع', 'Back to the community') + '</a></div>'); return; }
      var comments = res[1].data || [], likes = res[2].data || [], liked = likes.some(function (l) { return l.user_id === me.id; });
      var mine = p.author_id === me.id;
      var name = p.profiles && p.profiles.display_name;
      shell('<nav class="crumb" style="padding:0 0 16px"><a href="/community/">' + t('المجتمع', 'Community') + '</a></nav><div id="pmsg"></div>' +
        '<article class="panelbox post"><header class="ph-h">' + avatar(name) + '<span><b>' + esc(who(name)) + '</b><small>' + esc(ago(p.created_at)) + '</small></span>' +
        (p.kind === 'qa' ? '<span class="st st-confirmed">' + t('سؤال', 'Question') + '</span>' : '') + (p.status === 'pending' ? '<span class="st st-pending">' + t('قيد المراجعة', 'In review') + '</span>' : '') + '</header>' +
        '<div class="pbody">' + esc(p.body) + '</div>' +
        '<div class="pact"><button type="button" class="pa' + (liked ? ' on' : '') + '" data-like="' + esc(p.id) + '" aria-pressed="' + liked + '"><svg class="ico"><use href="#i-heart"/></svg><span>' + (res[2].count || likes.length) + '</span></button>' +
        '<span class="pa"><svg class="ico"><use href="#i-comment"/></svg><span>' + comments.length + '</span></span>' +
        (mine ? '<button type="button" class="lnk" id="delPost">' + t('حذف', 'Delete') + '</button>'
              : '<button type="button" class="lnk" id="repPost">' + t('إبلاغ', 'Report') + '</button><button type="button" class="lnk" id="blockU">' + t('حظر الحساب', 'Block account') + '</button>') +
        '</div></article><div id="repSlot"></div>' +
        '<h2 class="h2s" style="margin:26px 0 12px">' + t('التعليقات', 'Comments') + '</h2>' +
        (comments.length ? comments.map(function (c) {
          var cn = c.profiles && c.profiles.display_name;
          return '<div class="panelbox cmt' + (c.is_featured ? ' featured' : '') + '">' + (c.is_featured ? '<b class="fb">' + t('إجابة مميزة من فريق Tasanya', 'Featured answer from the Tasanya team') + '</b>' : '') +
            '<header class="ph-h">' + avatar(cn) + '<span><b>' + esc(who(cn)) + '</b><small>' + esc(ago(c.created_at)) + '</small></span>' +
            (c.author_id === me.id ? '<button type="button" class="lnk" data-delc="' + esc(c.id) + '">' + t('حذف', 'Delete') + '</button>' : '<button type="button" class="lnk" data-repc="' + esc(c.id) + '">' + t('إبلاغ', 'Report') + '</button>') +
            '</header><p>' + esc(c.body) + '</p></div>';
        }).join('') : '<p class="muted">' + t('لا توجد تعليقات بعد.', 'No comments yet.') + '</p>') +
        (p.status === 'pending' ? '' : '<form class="panelbox" id="cf" style="margin-top:16px"><div class="field"><label for="cb">' + t('أضف تعليقًا', 'Add a comment') + '</label><textarea id="cb" rows="3" maxlength="2000" required></textarea></div><button class="btn" type="submit">' + t('نشر التعليق', 'Post comment') + '</button></form>'));
      var cf = document.getElementById('cf');
      if (cf) cf.addEventListener('submit', function (e) {
        e.preventDefault();
        var v = document.getElementById('cb').value.trim(); if (!v) return;
        sb.from('comments').insert({ post_id: p.id, author_id: me.id, body: v }).then(function (r) {
          if (r.error) { document.getElementById('pmsg').innerHTML = '<div class="note bad" role="alert">' + esc(errText(r.error)) + '</div>'; return; }
          renderPost(p.id);
        });
      });
      var openReport = function (kind, rid) {
        document.getElementById('repSlot').innerHTML = reportBox(kind, rid);
        document.getElementById('repX').addEventListener('click', function () { document.getElementById('repSlot').innerHTML = ''; });
        document.getElementById('repSend').addEventListener('click', function () {
          var reason = (app.querySelector('input[name=rr]:checked') || {}).value || 'other';
          var extra = document.getElementById('rt').value.trim();
          var row = { reporter_id: me.id, reason: extra ? reason + ': ' + extra : reason };
          row[kind === 'c' ? 'comment_id' : 'post_id'] = rid;
          sb.from('reports').insert(row).then(function (r) {
            document.getElementById('repSlot').innerHTML = '';
            T.toast(r.error && r.error.code !== '23505' ? errText(r.error) : t('شكرًا، وصلنا البلاغ وسنراجعه', 'Thank you. We got the report and will review it'));
          });
        });
        document.getElementById('repSlot').scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
      var rp = document.getElementById('repPost'); if (rp) rp.addEventListener('click', function () { openReport('p', p.id); });
      app.querySelectorAll('[data-repc]').forEach(function (b) { b.addEventListener('click', function () { openReport('c', b.getAttribute('data-repc')); }); });
      var bu = document.getElementById('blockU');
      if (bu) bu.addEventListener('click', function () {
        if (bu.getAttribute('data-sure') !== '1') { bu.setAttribute('data-sure', '1'); bu.textContent = t('تأكيد الحظر', 'Confirm block'); return; }
        sb.from('user_blocks').insert({ blocker_id: me.id, blocked_id: p.author_id }).then(function () { T.toast(t('تم حظر الحساب، ولن تظهر منشوراته لك.', "Account blocked. You won't see its posts.")); go(''); });
      });
      var dp = document.getElementById('delPost');
      if (dp) dp.addEventListener('click', function () {
        if (dp.getAttribute('data-sure') !== '1') { dp.setAttribute('data-sure', '1'); dp.textContent = t('تأكيد الحذف', 'Confirm delete'); return; }
        sb.from('posts').delete().eq('id', p.id).then(function () { go(''); });
      });
      app.querySelectorAll('[data-delc]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.textContent = t('تأكيد الحذف', 'Confirm delete'); return; }
          sb.from('comments').delete().eq('id', b.getAttribute('data-delc')).then(function () { renderPost(p.id); });
        });
      });
    });
  }

  // ---------- new post ----------
  function renderNew() {
    document.title = t('مشاركة جديدة — Tasanya', 'New post — Tasanya');
    shell('<h1>' + t('مشاركة جديدة', 'New post') + '</h1><form class="panelbox" id="nf"><div id="nmsg"></div>' +
      '<div class="chips" style="margin:0 0 16px" role="radiogroup"><label class="chip on"><input type="radio" name="k" value="post" checked hidden>' + t('تجربة', 'Experience') + '</label><label class="chip"><input type="radio" name="k" value="qa" hidden>' + t('سؤال', 'Question') + '</label></div>' +
      '<div class="field"><label for="nb">' + t('ماذا تريد أن تشارك؟', 'What would you like to share?') + '</label><textarea id="nb" rows="7" maxlength="4000" required></textarea><small>' + t('تظهر المشاركة للآخرين بعد مراجعتها من فريق Tasanya.', 'Your post appears to others after the Tasanya team reviews it.') + '</small></div>' +
      '<button class="btn" type="submit">' + t('إرسال للمراجعة', 'Send for review') + '</button> <a class="btn ghost" href="/community/">' + t('إلغاء', 'Cancel') + '</a></form>');
    app.querySelectorAll('input[name=k]').forEach(function (r) {
      r.addEventListener('change', function () { app.querySelectorAll('input[name=k]').forEach(function (x) { x.parentNode.classList.toggle('on', x.checked); }); });
    });
    document.getElementById('nf').addEventListener('submit', function (e) {
      e.preventDefault();
      var body = document.getElementById('nb').value.trim(); if (!body) return;
      var kind = app.querySelector('input[name=k]:checked').value;
      sb.from('posts').insert({ author_id: me.id, kind: kind, body: body }).then(function (r) {
        if (r.error) { document.getElementById('nmsg').innerHTML = '<div class="note bad" role="alert">' + esc(errText(r.error)) + '</div>'; return; }
        T.toast(t('منشورك قيد المراجعة', 'Your post is in review'));
        go('');
      });
    });
  }

  function route() {
    T.user().then(function (u) {
      me = u;
      if (!u) { signedOut(); return; }
      var p = params();
      if (p.get('post')) renderPost(p.get('post'));
      else if (p.get('new') === '1') renderNew();
      else renderFeed();
    });
  }
  route();
})();

"""Builds the app pages (shop, cart, account, community) from one shell.
Run: python3 tools/build.py   (from the repository root)"""
import json, time
sh = json.load(open('tools/shell.json'))
V = time.strftime('%Y%m%d%H%M')
NAV = [('/', 'الرئيسية', 'Home'), ('/shop/', 'المتجر', 'Shop'), ('/community/', 'المجتمع', 'Community'),
       ('/account/', 'حسابي', 'Account')]
PAGES = [
  ('shop', '/shop/', 'المتجر — Tasanya', 'متجر Tasanya: منتجات عناية بالبشرة والمكياج والشعر والجسم، كل منتج مع سجل تجربته الموثّقة. الأسعار بالدينار الأردني.', 'index, follow', ['shop.js']),
  ('cart', '/cart/', 'السلة — Tasanya', 'سلة Tasanya وإتمام الطلب بالدفع عند الاستلام.', 'noindex, follow', ['cart.js']),
  ('account', '/account/', 'حسابي — Tasanya', 'تسجيل الدخول إلى Tasanya، والطلبات والعناوين.', 'noindex, follow', ['account.js']),
  ('community', '/community/', 'المجتمع — Tasanya', 'مجتمع Tasanya للتجميل والعناية: تجارب وأسئلة يشاركها الأعضاء بصدق.', 'index, follow', ['community.js']),
]
import os
for key, path, title, desc, robots, scripts in PAGES:
    nav = '<nav aria-label="الأقسام">\n' + ''.join(
        '<a href="%s"%s data-en="%s">%s</a>\n' % (h, ' class="on" aria-current="page"' if h == path else '', en, ar) for h, ar, en in NAV)
    nav += '<a href="/cart/" class="cartlink%s" aria-label="السلة" data-en-label="Cart"><svg class="ico"><use href="#i-bag"/></svg><span class="cnt" id="cartCount" hidden></span></a>\n' % (' on' if path == '/cart/' else '')
    nav += '<button class="lang" id="langBtn" type="button" lang="en">EN</button>\n</nav>'
    b = (sh['before'].replace('__NAV__', nav).replace('__TITLE__', title).replace('__DESC__', desc)
         .replace('__PATH__', path).replace('__ROBOTS__', robots).replace('__V__', V))
    js = ''.join('<script src="/assets/%s?v=%s"></script>\n' % (s, V) for s in ['config.js', 'vendor/supabase.js', 'site.js'] + scripts + ['advisor.js'])
    tabs = '<nav class="tabbar" aria-label="التنقل">' + ''.join(
        '<a href="%s"%s><svg class="ico"><use href="#%s"/></svg><span data-en="%s">%s</span></a>' % (h, ' class="on"' if h == path else '', ic, en, ar)
        for (h, ar, en), ic in zip(NAV, ['i-home', 'i-bag', 'i-community', 'i-profile'])) + '</nav>\n'
    html = b + '<main id="app" aria-live="polite"></main>\n' + tabs + sh['after'] + js + '</body>\n</html>\n'
    os.makedirs(key, exist_ok=True)
    open(key + '/index.html', 'w').write(html)
    print('built', key)

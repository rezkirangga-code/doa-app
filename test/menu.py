# The menu never covers what matters: the main button of Beranda is free when the app opens, by day and by night, on every phone
# listed here; larger text; and the phone on its side, also on Harian and Doa. Run: python3 test/menu.py [folder for pictures]
import functools, http.server, json, os, re, subprocess, sys, threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
pics = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None; pics and os.makedirs(pics, exist_ok=True)
PARTS = ['tegak 0', 'tegak 1', 'tegak 2', 'hadits', 'teks 0', 'teks 1', 'teks 2', 'teks 3', 'teks 4', 'mendatar 0', 'mendatar 1', 'mendatar 2']
if len(sys.argv) < 3: # every part by itself, four at a time
    subprocess.run(['node', 'scripts/build.mjs', '--fake'], check=True, stdout=subprocess.DEVNULL)
    with ThreadPoolExecutor(4) as pool: sys.exit(max(pool.map(lambda x: subprocess.run([sys.executable, __file__, pics or '', x]).returncode, PARTS)))
PART, NO = (sys.argv[2] + ' 0').split()[:2]; NO = int(NO)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory='www-test')); srv.handle_error = lambda *a: None; threading.Thread(target=srv.serve_forever, daemon=True).start()
chrome = next((p for p in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if os.path.exists(p)), None)
WIB = timezone(timedelta(hours=7)); bad = []; done = 0; errs = []
def check(name, ok, info=''):
    global done; done += 1
    if not ok: bad.append(name); print('FAIL', name, str(info)[:600], flush=True)
# width, height, safe area: top, right, bottom, left
UP = {'iPhone 390 x 844': (390, 844, 47, 0, 34, 0), 'iPhone kecil 375 x 667': (375, 667, 20, 0, 0, 0), 'Android 360 x 640': (360, 640, 24, 0, 0, 0)}
SIDE = {'844 x 390, notch': (844, 390, 0, 47, 21, 47), '852 x 393, Dynamic Island': (852, 393, 0, 59, 21, 59), '667 x 375': (667, 375, 0, 0, 0, 0), '640 x 360': (640, 360, 24, 0, 0, 0),
        '640 x 360, tombol Android di kanan': (640, 360, 24, 48, 0, 0), '640 x 360, tombol Android di kiri': (640, 360, 24, 0, 0, 48), '568 x 320': (568, 320, 0, 0, 0, 0)}
# An ordinary Friday, a day of fasting, one of the last ten nights, the last day and the morning of Eid.
DAYS = ['2026-12-25', '2027-02-10', '2027-03-04', '2027-03-09', '2027-03-10']
BASE = dict(onboarded=True, started=True, city='Kota Bandung')
halfway = lambda day: dict(resume={'flow': 'pr', 'open': 'pagi', 'idx': 2, 'day': (datetime.fromisoformat(day) - datetime(1970, 1, 1)).days, 'count': 0})
# Text drawn larger, everything else the same size: what an Android phone does with "Ukuran font". (An iPhone leaves the app's text as it is.)
SIZE = re.compile(r'(font(?:-size)?:[^;}"]*?)([\d.]+)px')
def larger_css(route, f): route.fulfill(body=SIZE.sub(lambda m: f'{m[1]}{float(m[2]) * f:g}px', open('www-test/' + route.request.url.split('/')[-1]).read()) + f'html{{font-size:{16 * f:g}px}}', content_type='text/css')
LARGER = '''f=>{const go=()=>document.querySelectorAll('#app [style*=font]').forEach(e=>{if(!e.dataset.f){e.dataset.f=1;e.setAttribute('style',e.getAttribute('style').replace(/(font(?:-size)?:[^;]*?)([\\d.]+)px/g,(_,a,n)=>a+n*f+'px'))}});go();new MutationObserver(go).observe(document.getElementById('app'),{childList:true})}'''
BUTTON = '''()=>{const b=document.querySelector('.nowcard .btn'),r=b.getBoundingClientRect(),n=document.querySelector('nav').getBoundingClientRect(),st=parseFloat(getComputedStyle(document.body,'::before').height)||0,
 side=n.height>n.width,floor=side?innerHeight-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-bottom'))||0):n.top;
 const hit=[[r.left+27,r.top+1],[r.right-27,r.top+1],[r.left+27,r.bottom-1],[r.right-27,r.bottom-1],[r.left+r.width/2,r.top+r.height/2]].every(([x,y])=>{const e=document.elementFromPoint(x,y);return !!e&&b.contains(e)});
 return {spare:Math.floor(floor-r.bottom),above:Math.floor(r.top-st),hit,free:hit&&r.bottom<=floor&&r.top>=st&&r.left>=0&&r.right<=innerWidth,h2:Math.round(r.top-document.querySelector('.nowcard h2').getBoundingClientRect().bottom),title:document.querySelector('.nowcard h2').textContent}}'''
# Everything that can be read or touched on the page, against the menu and the edges.
TOUCHING = '''([t,r,b,l])=>{const n=document.querySelector('nav').getBoundingClientRect(),out=[];const leaf=[...document.querySelectorAll('main *')].filter(e=>!e.closest('.hide,#times')&&(e.matches('button,.card,.strip,li,h1,h2,h3,p')||[...e.childNodes].some(c=>c.nodeType===3&&c.textContent.trim())));document.getElementById('times')&&leaf.push(document.getElementById('times'));
 for(const e of leaf){const q=e.getBoundingClientRect();if(!q.width||!q.height)continue;if(q.left<n.right&&q.right>n.left)out.push(['menu',e.className||e.tagName,q.left,n.right]);if(q.left<l||q.right>innerWidth-r+.5)out.push(['edge',e.className||e.tagName,q.left,q.right])}
 return {n:leaf.length,out:out.slice(0,5),nav:n.left>=l&&n.right<=innerWidth-r&&n.top>=t&&n.bottom<=innerHeight-b,wide:document.documentElement.scrollWidth-innerWidth,gap:Math.round(document.querySelector('.page').getBoundingClientRect().left+18-n.right)}}'''
NAVFITS = '''()=>{const n=document.querySelector('nav'),q=n.getBoundingClientRect();return {in:q.left>=0&&q.right<=innerWidth,clip:[...n.children].filter(b=>b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1).map(b=>b.textContent),box:[q.left,q.right,innerWidth]}}'''
def phone(b, size, at, prefs={}, larger=None, scale=1):
    w, h, t, r, bo, l = size; c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=scale, timezone_id='Asia/Jakarta', locale='id-ID', has_touch=True, is_mobile=True, reduced_motion='reduce'); p = c.new_page(); p.set_default_timeout(8000); p.on('pageerror', lambda e: errs.append(str(e)))
    if larger: [p.route(f'**/{x}.css', lambda route: larger_css(route, larger)) for x in ('app', 'native')]
    p.add_init_script(f'if(!localStorage.getItem("doa-uji-1"))localStorage.setItem("doa-uji-1",{json.dumps(json.dumps({**BASE, **prefs}))})'); p.clock.install(time=datetime.fromisoformat(at).replace(tzinfo=WIB)); p.goto(f'http://127.0.0.1:{srv.server_port}/'); p.wait_for_selector('#count')
    p.evaluate('([t,r,b,l])=>{for(const [k,v] of Object.entries({top:t,right:r,bottom:b,left:l}))document.documentElement.style.setProperty("--safe-area-inset-"+k,v+"px")}', [t, r, bo, l]); larger and p.evaluate(LARGER, larger); p.evaluate('document.fonts.ready'); p.wait_for_timeout(80)
    if larger: s = p.evaluate('[".btn",".count b",".where",".nowcard h2",".nowcard q","nav button",".times li"].map(q=>parseFloat(getComputedStyle(document.querySelector(q)).fontSize))'); check(f'all text is x{larger}', all(abs(x / y - larger) < .01 for x, y in zip(s, [16, 42, 16, 28, 18, 13 if w > h else 14, 13])), s)
    return p
def moment(p, at): p.clock.set_system_time(at); p.evaluate('go("beranda")'); return p.evaluate(BUTTON)
def shot(p, name):
    if pics: p.wait_for_timeout(100); p.screenshot(path=f'{pics}/{name}.png')
def reach(p): # the shortest scroll that frees the button, by the page itself
    return p.evaluate('''async()=>{const look=%s;for(let y=0;y<=document.documentElement.scrollHeight;y+=4){scrollTo(0,y);const r=look();if(r.free)return [y,innerHeight];if(scrollY<y-4)break}return null}''' % BUTTON)
C = json.load(open('web/content.json'))
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=chrome)
    # 1. Upright, every half hour of five days: as the app opens, in the middle of a dzikir, and on the very first day.
    for name, size in list(UP.items())[NO:NO + 1] if PART == 'tegak' else []:
        worst = {}
        for day in DAYS:
            for kind, prefs in (('biasa', {}), ('Lanjutkan', halfway(day)), ('hari pertama', {'started': False})):
                p = phone(b, size, day + 'T00:05', prefs); d0 = datetime.fromisoformat(day + 'T00:05').replace(tzinfo=WIB); seen = 0; miss = []
                for k in range(48):
                    r = moment(p, d0 + timedelta(minutes=30 * k)); s = p.locator('[data-a=resume]').count(); seen += s
                    if not r['free'] or p.evaluate('scrollY'): miss.append(((d0 + timedelta(minutes=30 * k)).strftime('%H.%M'), r))
                    if r['spare'] < worst.get('spare', 999): worst = {**r, 'at': f'{day} {(d0 + timedelta(minutes=30 * k)):%H.%M} {kind}'}
                    if s and k % 8 == 1: check(f'{name}: Lanjutkan directly below the card, above the times', p.evaluate('document.querySelector(".nowcard").nextElementSibling.dataset.a==="resume"&&document.querySelector("[data-a=resume]").nextElementSibling.id==="times"'))
                check(f'{name}, {day}, {kind}: the button is free all day', not miss, (len(miss), miss[:2])); check(f'{name}, {day}, {kind}: Lanjutkan was there', bool(seen) == (kind == 'Lanjutkan'), seen); p.context.close()
        print(f'{name}: at least {worst["spare"]} px between button and menu ({worst["at"]}, {worst["title"]})', flush=True)
        # A real finger on the lowest point of the button, nothing scrolled.
        for at in ('2026-12-25T12:45', '2027-03-03T20:30'):
            p = phone(b, size, at); r = p.locator('.nowcard .btn').bounding_box(); check(f'{name}, {at}: room between title and button', p.evaluate(BUTTON)['h2'] >= (12 if size[1] >= 660 else 8), p.evaluate(BUTTON)); p.touchscreen.tap(r['x'] + r['width'] / 2, r['y'] + r['height'] - 2); p.wait_for_timeout(100); check(f'{name}, {at}: one tap opens it', p.locator('[data-a=begin]').count() == 1); p.context.close()
    # 2. Directly below the button: the hadith, its grade and its source, whole and word for word.
    if PART == 'hadits':
        pairs = {}; js = open('web/app.js').read()
        def walk(x):
            if isinstance(x, dict):
                for k, v in (('ilmu', 'ilmuPill'), ('kutipan', 'kutipanPill')):
                    if x.get(k) and x.get(v): pairs[x[k]] = x[v]
                [walk(y) for y in x.values()]
            elif isinstance(x, list): [walk(y) for y in x]
        walk(C); refs = {q['ref']: q for q in pairs.values()}; p = phone(b, UP['Android 360 x 640'], DAYS[0] + 'T00:05'); seen = set()
        for day in DAYS:
            for h in range(24):
                moment(p, datetime.fromisoformat(f'{day}T{h:02}:20').replace(tzinfo=WIB))
                r = p.evaluate("""()=>{const c=document.querySelector('.nowcard'),s=c.querySelector('.src');return {k:[...c.children].slice(0,5).map(e=>e.tagName.toLowerCase()+(e.classList[0]?'.'+e.classList[0]:'')),q:c.querySelector('q').innerText,ref:s.lastElementChild.innerText,src:s.innerText}}""")
                pill = pairs.get(r['q']) or r['q'] in js and (refs.get(r['ref']) or r['ref'] == 'QS. Al-Baqarah 186' and {'grade': "Qur'an", 'ref': r['ref'], 'type': 'quran'})
                check(f'{day} {h}: hadith, grade and source below the button, word for word', r['k'] == ['span.l', 'h2', 'button.btn', 'q', 'div.src'] and pill and r['ref'] == pill['ref'] and ('Doa ulama' if pill['type'] == 'ulama' else pill['grade']) in r['src'], r); seen.add(r['q'])
        check('many different texts were seen', len(seen) >= 10, len(seen)); print(f'hadits: {len(seen)} texts', flush=True); p.context.close()
    # 3. Smaller screens (also an iPhone with "Tampilan Diperbesar") and larger text: free, or at most one screen of scrolling away (two swipes with text twice as large); nothing wider than the screen.
    for name, size in list({**UP, 'diperbesar 320 x 693': (320, 693, 47, 0, 34, 0), '320 x 568': (320, 568, 20, 0, 0, 0)}.items())[NO:NO + 1] if PART == 'teks' else []:
        for f in (None, 1.15, 1.3, 1.5, 2):
            if f is None and name in UP: continue
            p = phone(b, size, '2026-12-25T00:05', larger=f); free = []; far = 0; r0 = None
            times = [datetime.fromisoformat(f'{d}T{h:02}:{m}').replace(tzinfo=WIB) for d in DAYS for h in range(0, 24, 2) for m in ('05',)]
            for at in times:
                r = moment(p, at); free.append(r['free'])
                if not r['free']:
                    y = reach(p); check(f'{name}, text x{f or 1}, {at:%d %b %H.%M}: a scroll frees the button', y and y[0] <= size[1] * (1.6 if f == 2 else 1), (y, r)); far = max(far, y[0] if y else 0)
                w = p.evaluate('document.documentElement.scrollWidth'); check(f'{name}, text x{f or 1}, {at:%d %b %H.%M}: not wider than the screen', w <= size[0], w)
            n = p.evaluate(NAVFITS); check(f'{name}, text x{f or 1}: the whole menu is on the screen', n['in'] and not n['clip'], n)
            print(f'{name}, text x{f or 1}: free at {sum(free)} of {len(free)} moments, otherwise at most {far} px to scroll', flush=True)
            if f in (1.3, 2): moment(p, datetime(2026, 12, 25, 12, 45, tzinfo=WIB)); shot(p, f'teks-{f}-{size[0]}x{size[1]}')
            p.context.close()
    # 4. On its side: the menu stands beside the page, clear of the camera on either side, on all three pages from top to bottom.
    for name, size in list(SIDE.items())[NO::3] if PART == 'mendatar' else []:
        for at in ('2026-12-25T12:45', '2027-03-03T20:30'):
            p = phone(b, size, at)
            for v in ('beranda', 'harian', 'doa'):
                r = p.locator(f'nav [data-v={v}]').bounding_box(); p.touchscreen.tap(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); p.wait_for_timeout(60); check(f'{name}, {v}: a tap in the menu opens it', p.get_attribute(f'nav [data-v={v}]', 'aria-current') == 'page')
                for part in (0, .5, 1):
                    p.evaluate('f=>scrollTo(0,f*document.documentElement.scrollHeight)', part); t = p.evaluate(TOUCHING, list(size[2:])); check(f'{name}, {at}, {v}, at {part}: nothing under the menu or the camera', t['n'] > 10 and not t['out'] and t['nav'] and t['wide'] <= 0, t)
                n = p.evaluate(NAVFITS); check(f'{name}, {v}: the menu is whole', n['in'] and not n['clip'], n); p.evaluate('scrollTo(0,0)')
                if v == 'beranda': y = reach(p); check(f'{name}, {at}: a scroll frees the main button', y is not None and y[0] <= size[1], y); print(f'{name}, {at}: {y[0]} px to scroll, {t["gap"]} px between menu and page', flush=True); p.evaluate('scrollTo(0,0)')
                shot(p, f'mendatar-{size[0]}-{list(SIDE).index(name)}-{v}-{at[5:7]}')
            p.context.close()
        
        for f in (1.3, 2): p = phone(b, size, '2027-03-03T20:30', larger=f); t = p.evaluate(TOUCHING, list(size[2:])); n = p.evaluate(NAVFITS); check(f'{name}, text x{f}: menu whole and beside the page', not t['out'] and t['nav'] and n['in'] and not n['clip'], (t, n)); p.context.close()
    # The menu stays below while the phone is upright, also when a keyboard leaves only a low strip.
    if PART == 'mendatar' and NO == 0: p = phone(b, (390, 330, 47, 0, 0, 0), '2026-12-25T12:45'); check('a keyboard does not move the menu to the side', p.evaluate('(()=>{const n=document.querySelector("nav").getBoundingClientRect();return n.width>n.height&&n.bottom<=innerHeight})()')); p.context.close()
    b.close()
check('no errors', not errs, errs[:3]); print(f'{sys.argv[2]}: {done} checks, {len(bad)} failed'); sys.exit(bool(bad))

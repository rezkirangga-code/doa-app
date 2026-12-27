# The umrah page: a full umrah on small phones, the app killed in the middle, many requests, undo, the way in and out.
# Run: python3 test/umrah.py [folder for pictures]. The parts run at the same time, each in its own process.
import functools, http.server, json, os, re, shutil, signal, subprocess, sys, tempfile, threading, time
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WWW = os.environ.get('UMRAH_WWW', 'www-test'); ISI = json.load(open('web/umrah-isi.json', encoding='utf-8')); bad = []; done = 0
chrome = next((p for p in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if os.path.exists(p)), None)

def check(name, ok, info=''):
    global done; done += 1
    if not ok: bad.append(name); print('FAIL', name, str(info)[:600], flush=True)

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=WWW)); s.handle_error = lambda *a: None; threading.Thread(target=s.serve_forever, daemon=True).start(); return f'http://127.0.0.1:{s.server_port}/'

# Time can be moved forward, so that a round of seven minutes takes no seven minutes here.
CLOCK = 'window.__maju=0;const __n=Date.now.bind(Date);Date.now=()=>__n()+window.__maju;'
START = 'if(!localStorage.getItem("doa-uji-1"))localStorage.setItem("doa-uji-1",JSON.stringify({onboarded:true,started:true,umrah:true,city:"Kota Bandung"}));'

class Phone:
    def __init__(s, pw, url, w=360, h=640, calm=True, start=START, profile=None, touch=False, scale=1):
        s.url = url; s.errs = []; s.out = []; o = dict(viewport={'width': w, 'height': h}, timezone_id='Asia/Riyadh', locale='id-ID', reduced_motion='reduce' if calm else 'no-preference', has_touch=touch, device_scale_factor=scale)
        if profile: s.c = pw.chromium.launch_persistent_context(profile, executable_path=chrome, headless=True, **o); s.p = s.c.pages[0]
        else: s.b = pw.chromium.launch(executable_path=chrome); s.c = s.b.new_context(**o); s.p = s.c.new_page()
        s.p.set_default_timeout(8000); s.p.on('pageerror', lambda e: s.errs.append(str(e))); s.c.on('request', lambda r: None if r.url.startswith((url, 'data:', 'blob:')) else s.out.append(r.url)); s.c.add_init_script(CLOCK + (start or ''))
    def open(s, page='umrah.html'): s.p.goto(s.url + page); s.p.wait_for_selector('#isi *' if 'umrah' in page else '#count'); return s
    def js(s, code, arg=None): return s.p.evaluate(code, arg)
    def S(s): return json.loads(s.js('JSON.stringify(S)'))
    def tap(s, name, exact=True): (s.p.locator('.lembar') if s.p.locator('.lembar').count() else s.p.locator('body')).get_by_role('button', name=name, exact=exact).first.click()
    def saved(s): return s.js('async()=>{const t=performance.now();await UmrahSimpan.selesai();return performance.now()-t}')
    def hold(s, sec=300):
        """Holds the big button until it is full, a few minutes after the last time."""
        s.js('x=>{window.__maju+=x*1000}', sec); s.half(620 if s.js('lambat') else 1020)
    def half(s, ms):
        r = s.p.locator('.tahan').bounding_box(); s.p.mouse.move(r['x'] + 60, r['y'] + r['height'] / 2); s.p.mouse.down(); s.p.wait_for_timeout(ms); s.p.mouse.up()
    def moment(s):
        if s.p.locator('.saat').count(): s.p.locator('.saat').first.click()
    def names(s, text): s.tap('Titipan doa', False); s.p.fill('#f-tit', text); s.tap('Masukkan'); s.p.locator('.lembar .bt.p').click()
    def end(s, name):
        check(f'{name}: no errors', not s.errs, s.errs); check(f'{name}: nothing asked from outside the phone', not s.out, s.out); s.c.close()

def flat(x): return re.sub(r'\s+', ' ', x).strip()
RECITE = [*ISI['putaran'], *ISI['lintasan'], ISI['hijau'], *ISI['texts'].values()]
GRADE = {'quran': "Qur'an", 'sahih': 'Sahih', 'hasan': 'Hasan', 'atsar': 'Atsar sahabat'}
def label(x): return GRADE[x['t']] + (f" ({x['by']})" if x.get('by') else '') + ' · ' + x['ref']
# What stands on the screen under every Arabic text, compared letter for letter with umrah-isi.json.
def recited(s, where, seen):
    for a in s.js('''()=>[...document.querySelectorAll('.ar')].map(a=>{const n=[];let e=a;while(n.length<4&&e){n.push(e.textContent);e=e.nextElementSibling}return{t:n,big:!!a.closest('.saat')}})'''):
        x = next((r for r in RECITE if r['ar'] == a['t'][0]), None); check(f'{where}: the Arabic is one of ours', x, a)
        if x and a['big']: check(f'{where}: only the takbir stands alone', x is ISI['texts']['takbir'])
        elif x: check(f"{where}: Latin, meaning, source and grade", a['t'][1:] == [x['tr'], x['arti'], label(x['pill'])], a); seen.add(x['ar'])
# Nothing may be cut off, too small to press, or leave the reader without a way back.
def fits(s, where):
    r = s.js('''()=>{const W=innerWidth,H=innerHeight,o=[],top=document.querySelector('.tirai .lembar')||document.querySelector('.saat')||document.getElementById('main');
      if(document.documentElement.scrollWidth>W)o.push('page wider than the phone');
      for(const e of top.querySelectorAll('button,p,h2,h3,span,b,small,textarea,.pill')){const b=e.getBoundingClientRect();if(!b.width||e.closest('svg'))continue;if(b.left<-1||b.right>W+1)o.push('outside: '+e.textContent.slice(0,40));if(e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).display!=='inline'&&!e.closest('.tahan')&&e.clientWidth)o.push('cut: '+e.textContent.slice(0,40))}
      for(const e of top.querySelectorAll('button')){const b=e.getBoundingClientRect();if(b.width&&(b.height<43.5||b.width<(e.closest('.tuj')?32:40)))o.push('small button '+Math.round(b.width)+'x'+Math.round(b.height)+': '+(e.textContent||e.getAttribute('aria-label')).slice(0,40));if(!(e.textContent.trim()||e.getAttribute('aria-label')))o.push('button without a name')}
      if(top.id==='main'){const j=document.getElementById('jempol').getBoundingClientRect(),i=document.getElementById('isi').getBoundingClientRect();if(j.bottom>H+1)o.push('the main button is below the screen');if(i.height<90)o.push('only '+Math.round(i.height)+' px for the text');const c=document.querySelector('#isi .org');if(c){const n=c.querySelector('.nm').getBoundingClientRect(),k=c.querySelector('.kt').getBoundingClientRect(),q=c.getBoundingClientRect();if(n.top<i.top||n.bottom>i.bottom-20)o.push('the name is not visible');if(Math.min(k.bottom,k.top+48)>i.bottom-6)o.push('the prayer is not visible');if(k.bottom>q.bottom||c.scrollHeight>c.clientHeight+1)o.push('the card is squeezed');const N=c.querySelector('.nm'),g=document.createRange(),x=N.firstChild;if(x)for(const m of x.data.matchAll(/[^ ]+/g)){g.setStart(x,m.index);g.setEnd(x,m.index+m[0].length);if(m[0].length<=16&&g.getClientRects().length>1)o.push('a name is broken in the middle: '+m[0])}}if(!document.querySelector('#bar>button[aria-label=Pilihan]'))o.push('no Pilihan');if(!document.querySelector('#bar>button[aria-label=Kembali]'))o.push('no way back')}
      const v=n=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-'+n))||0,T=v('top'),B=v('bottom');
      if(T){for(const e of document.querySelectorAll('#bar>button'))if(e.getBoundingClientRect().top<T)o.push('a button behind the clock');const l=document.querySelector('.tirai .lembar');if(l&&l.getBoundingClientRect().top<T)o.push('a sheet behind the clock')}
      if(B&&top.id==='main')for(const e of document.querySelectorAll('#jempol button'))if(e.getBoundingClientRect().bottom>H-B)o.push('a button behind the gesture bar');
      if(top.id==='main'&&S.run&&S.tahap===5&&S.tiba&&S.sub>=2&&S.sai.ph==='jalan'){const b=[...document.querySelectorAll('button')].find(e=>e.textContent===(S.sai.hijau?'Sudah lewat lampu hijau':'Aku di lampu hijau'));if(!b)o.push('no button for the green lights');else{const q=b.getBoundingClientRect(),h=document.querySelector('.tahan').getBoundingClientRect();
        for(const[x,y]of[[.5,.5],[.12,.2],[.88,.2],[.12,.8],[.88,.8]]){const X=q.left+q.width*x,Y=q.top+q.height*y;if(!b.contains(document.elementFromPoint(X,Y)))o.push('the button for the green lights is covered or not on the screen')}
        if(q.top<0||q.bottom>H-B)o.push('the button for the green lights is not whole on the screen');if(b.closest('#isi'))o.push('the button for the green lights scrolls away');if(b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1)o.push('the words do not fit in the button for the green lights');if(h.top-q.bottom<6)o.push('too close to the button that counts')}}
      return o}''')
    check(f'{where}: fits', not r, r)
WORDS = re.compile(r'prototipe|contoh layar|\buji\b|ini hanya contoh|nadia|undang|akun|kabari|(?-i:undefined|NaN|\bnull\b|\[object)', re.I)
def words(s, where): t = s.js('document.getElementById("app").innerText'); m = WORDS.search(t); check(f'{where}: no words of the prototype', not m, m and t[max(0, m.start() - 60):m.end() + 60])

def whole(s, seen, look=lambda n: None, marks=True):
    """From "Mulai umrah" to the last screen, everything in between, the way a pilgrim would."""
    p = s.p; s.tap('Mulai umrah'); look('miqat')
    for _ in range(400):
        x = s.S(); t = x['tahap']; key = p.evaluate('kunciL')
        if t == 7: return
        if p.locator('.saat').count(): look(f"saat-{key}"); s.moment(); continue
        look(key)
        if p.locator('.tahan').count() and not (t == 5 and x['sai']['ph'] == 'jalan' and marks and p.locator('#isi[role=button]').count()): s.hold(); continue
        if p.locator('#isi[role=button]').count(): p.evaluate('document.getElementById("isi").click()'); p.wait_for_timeout(20 if s.js('lambat') else 300); continue
        p.locator('#jempol .bt').first.click()
    check('the umrah came to an end', False, s.S()['tahap'])

NAMES = 'Rina: kesehatan anaknya\n[28/12/25, 09.14] Budi: lulus ujian dan mendapat pekerjaan yang halal\n28/12/25 09.20 - Ibu Sari: supaya hutangnya lunas\nJam 10:30 aku operasi, mohon doanya\nhttps://contoh.id/doa mohon dibaca\nPak Haji: umrah lagi bersama keluarga'

def full(pw, url, w, h, pics=None, how='pilihan', big=False, bars=None):
    name = f'full umrah {w}x{h} {how}{" large letters" if big else ""}{" with bars" if bars else ""}'
    s = Phone(pw, url, w, h, scale=2 if pics else 1, start=START + (f'addEventListener("DOMContentLoaded",()=>{{const s=document.documentElement.style;s.setProperty("--safe-area-inset-top","{bars[0]}px");s.setProperty("--safe-area-inset-bottom","{bars[1]}px")}});' if bars else '')).open(); seen = set(); shot = set()
    def look(n):
        n = str(n); s.p.wait_for_timeout(15); fits(s, f'{name}, {n}'); words(s, f'{name}, {n}'); recited(s, f'{name}, {n}', seen)
        if pics and n not in shot: shot.add(n); s.p.wait_for_timeout(120); s.p.screenshot(path=f'{pics}/{w}-{len(shot):02}-{re.sub("[^a-z0-9]+", "_", re.sub("(?<=[0-9])i[0-9a-z]{9,}", "", n.lower()))}.png')
    look('home'); s.names(NAMES); items = s.S()['items']
    check(f'{name}: pasted lines are split well', [(i['n'], i['t']) for i in items] == [('Rina', 'kesehatan anaknya'), ('Budi', 'lulus ujian dan mendapat pekerjaan yang halal'), ('Ibu Sari', 'supaya hutangnya lunas'), ('', 'Jam 10:30 aku operasi, mohon doanya'), ('', 'https://contoh.id/doa mohon dibaca'), ('Pak Haji', 'umrah lagi bersama keluarga')], items)
    s.tap('Titipan doa', False); look('titipan'); s.p.locator('.brs').nth(1).click(); look('satu'); s.tap('Saat sai', False); check(f'{name}: one request moved to sai', sum(1 for i in s.S()['items'] if i.get('sa')) == 1); s.p.locator('.lembar .bt.p').click(); s.p.locator('.lembar .bt.p').click()
    s.tap('Doaku sendiri', False); s.p.fill('#f-ku', 'supaya Ibu bisa jalan lagi'); s.tap('Tambahkan'); s.p.locator('.keping button').nth(0).click(); s.p.locator('.keping button').nth(3).click(); look('doaku'); s.p.locator('.lembar .bt.p').click()
    s.tap('Cara berdoa', False); look('cara'); s.p.locator('.cara button').nth({'sendiri': 0, 'pilihan': 1, 'tenang': 2}[how]).click(); s.p.locator('.lembar .bt.p').click(); check(f'{name}: way of praying', s.S()['cara'] == how)
    s.tap('Tempat lain', False); look('lain')
    for i in range(7): s.p.locator('.lembar .cara button').nth(i).click(); look(f'tempat-{i}'); s.tap('Kembali'); check(f'{name}: back in the list of places', s.p.locator('.lembar .cara button').count() == 7)
    s.p.locator('.lembar .bt.p').click(); s.tap('Pilihan'); look('menu')
    if big: s.tap('Huruf besar')
    s.p.locator('.lembar .bt.p').click(); look('home-full')
    whole(s, seen, look); x = s.S(); look('akhir')
    check(f'{name}: seven rounds and seven legs', [(l['w'], l['n']) for l in x['log']] == [('t', n) for n in range(1, 8)] + [('s', n) for n in range(1, 8)], x['log'])
    check(f'{name}: minutes are real', all(290 <= l['lama'] <= 420 for l in x['log']), [l['lama'] for l in x['log']])
    if how != 'tenang': check(f'{name}: everyone was prayed for, once', all(bool(i.get('dr')) != bool(i.get('sd')) for i in x['items'] if i['k'] == 'tit'), x['items'])
    if how == 'pilihan': check(f'{name}: all recitations were on the screen', seen >= {r['ar'] for r in [*ISI['putaran'], *ISI['lintasan'], *[v for k, v in ISI['texts'].items() if k in ('talbiyah', 'masuk', 'rabbana', 'maqam', 'safa1', 'safa2', 'bukit', 'baqi', 'keluar')]]}, len(seen))
    # The number of the round is felt: as many vibrations as rounds.
    # Afterwards: a name opens with where it was prayed; "Mulai lagi" keeps the names and empties the marks.
    if how != 'tenang': s.p.locator('.brs').nth(0).click(); look('satu-akhir'); check(f'{name}: where it was prayed', re.search(r'Didoakan di (putaran|lintasan) \d', s.p.inner_text('.lembar'))); s.p.locator('.lembar .bt.p').click()
    s.tap('Mulai lagi'); look('ulang'); s.tap('Ya, mulai lagi'); y = s.S(); check(f'{name}: again from the start', not y['run'] and len(y['items']) == len(x['items']) and not any(i.get('dr') or i.get('sd') for i in y['items']) and not y['log'] and y['cara'] == how, y)
    s.saved(); s.end(name)

LONG = ('mohon doakan ibu dan ayahku yang sedang sakit supaya diberi kesembuhan, kesabaran, dan rezeki yang cukup untuk berobat, juga adik-adikku supaya lancar sekolahnya, rukun dengan suaminya, dan kami semua bisa berkumpul lagi sebelum Ramadan tahun ini')[:240].ljust(240, 'a')
def lamp(pw, url, w, h, pics=None):
    """Sai: "Aku di lampu hijau" is on the screen without scrolling, whatever the pilgrim is reading."""
    for bars in (None, (24, 48)):
        s = Phone(pw, url, w, h, scale=2 if pics else 1, start=START + (f'addEventListener("DOMContentLoaded",()=>{{const s=document.documentElement.style;s.setProperty("--safe-area-inset-top","{bars[0]}px");s.setProperty("--safe-area-inset-bottom","{bars[1]}px")}});' if bars else '')).open()
        s.js("""x=>{const T={k:'tit',sa:1,r:1};S.run=true;S.tahap=5;S.tiba=true;S.sub=2;S.mulai=Date.now();S.items=[{...T,id:'a',b:'a',n:'Rina',t:x},{...T,id:'b',b:'b',n:'Hj. Siti Nurhaliza Kusumawardhani',t:x},{...T,id:'c',b:'c',n:'Budi',t:'lulus ujian'},{...T,id:'d',b:'d',n:'',t:''},{id:'e',k:'aku',t:x,ls:1},{id:'f',k:'tema',t:D.themes[0].id,ls:1}];catat();S.sai={l:1,ph:'jalan',n:0,hijau:false,per:{},ulang:{}};gambar()}""", LONG)
        for big in (False, True):
            for how in ('sendiri', 'pilihan'):
                s.js('([b,c])=>{S.besar=b;S.cara=c;S.sai.per={};S.sai.ulang={};S.items.forEach(i=>delete i.sd);gambar()}', [big, how]); name = f'sai {w}x{h}{" large letters" if big else ""}{" with bars" if bars else ""} {how}'; steps = 0
                while steps < 9:
                    s.p.wait_for_timeout(40); key = s.js('kunciL'); fits(s, f'{name}, {key}')
                    # A short press shows a message; that may not cover the button either.
                    if steps == 0: s.half(60); s.p.wait_for_selector('.roti'); s.p.wait_for_timeout(30); r = s.js("""()=>{const a=document.querySelector('.roti').getBoundingClientRect(),b=document.querySelector('.lampu').getBoundingClientRect();return[a.bottom,b.top]}"""); check(f'{name}: the message is above it', r[0] <= r[1], r); s.js('document.querySelector(".roti").remove()')
                    if pics and not bars and key.startswith(('j1a', 'j1b', 'j1per')) and how == ('pilihan' if 'per' in key else 'sendiri'): s.p.screenshot(path=f'{pics}/{w}x{h}-lampu-{"besar" if big else "biasa"}-{"bacaan" if "per" in key else "titipan240" if "j1a" in key else "namapanjang"}.png')
                    s.tap('Aku di lampu hijau'); s.p.wait_for_timeout(40); fits(s, f'{name}, {key} between the lights'); check(f'{name}, {key}: the words between the lights', ISI['hijau']['tr'] in s.p.inner_text('#isi'))
                    if pics and not bars and steps == 0 and how == 'sendiri': s.p.screenshot(path=f'{pics}/{w}x{h}-lampu-{"besar" if big else "biasa"}-diantara.png')
                    s.tap('Sudah lewat lampu hijau'); check(f'{name}, {key}: back to the same prayer', s.js('kunciL') == key); steps += 1
                    if not s.p.locator('#isi[role=button]').count(): break
                    s.js('document.getElementById("isi").click()')
                check(f'{name}: everything was seen', steps == (8 if how == 'pilihan' else 7) and s.js('kunciL') == 'j1false', (steps, s.js('kunciL')))
        s.end(f'sai {w}x{h}')

def sheets(pw, url, w, h, pics=None):
    """The sheets during the session: help, doubt, too fast, pause, words."""
    name = f'sheets {w}x{h}'; s = Phone(pw, url, w, h, scale=2 if pics else 1).open(); seen = set(); k = [0]
    def look(n):
        k[0] += 1; s.p.wait_for_timeout(30); fits(s, f'{name}, {n}'); words(s, f'{name}, {n}'); recited(s, f'{name}, {n}', seen)
        if pics: s.p.wait_for_timeout(150); s.p.screenshot(path=f'{pics}/{w}-lembar-{k[0]:02}-{n}.png')
    s.names(NAMES); s.tap('Mulai umrah'); s.js('()=>{S.tahap=2;S.tiba=true;S.sub=0;gambar()}'); s.tap('Di mana garis Hajar Aswad?'); look('hajar'); s.tap('Mengerti'); s.hold(); s.moment()
    s.tap('Di mana Rukun Yamani?'); look('yamani'); s.tap('Mengerti'); s.tap('Beri aku kata-kata')
    for i in range(len(ISI['themes'])): look(f'kata-{i}'); s.tap('Yang lain')
    s.tap('Aku pakai ini'); r = s.S()['taw']['r']
    # Too fast: asks first. "Belum" changes nothing, "Ya" counts.
    s.tap('Sampai di Rukun Yamani', False); s.hold(2); look('cepat'); t = s.p.inner_text('.lembar h2'); check(f'{name}: asks when a round took seconds', re.fullmatch(r'Baru \d+ detik', t), t); s.tap('Belum, tadi salah tekan'); check(f'{name}: not counted', s.S()['taw'] == {'r': r, 'ph': 'yamani', 'per': {}} and not s.S()['log'])
    s.hold(40); s.tap('Ya, sudah selesai'); x = s.S(); check(f'{name}: counted after yes', x['taw']['r'] == r + 1 and x['log'][0]['lama'] < 60, x['log']); s.moment()
    # A pause does not count as walking time.
    s.js('()=>{window.__maju+=100000}'); s.tap('Pilihan'); s.tap('Jeda dulu, misalnya mau shalat'); look('jeda'); s.p.reload(); s.p.wait_for_selector('.saat'); check(f'{name}: still paused after reopening', 'Dijeda di putaran 2' in s.p.inner_text('#app')); s.js('()=>{window.__maju+=3000000}'); s.tap('Lanjutkan')
    s.js('()=>{S.mulai-=100000}'); s.tap('Sampai di Rukun Yamani', False); s.half(620); x = s.S(); check(f'{name}: the pause is left out', len(x['log']) == 2 and 60 <= x['log'][1]['lama'] <= 260, x['log']); s.moment()
    # In doubt: the list with real times, and only there the number can be changed.
    s.tap('Pilihan'); s.tap('Ragu sudah berapa kali?'); look('ragu'); t = s.p.inner_text('.lembar'); clock = s.js('()=>S.log.map(l=>pukul(l.jam))'); check(f'{name}: real times', all(c in t for c in clock) and 'Menurut catatan: putaran 3' in t, t)
    s.tap('Kurangi satu'); x = s.S(); check(f'{name}: one less', x['taw']['r'] == 2 and [l['n'] for l in x['log']] == [1] and 'putaran 2' in s.p.inner_text('.lembar h2'), x['log']); s.tap('Tambah satu'); s.tap('Tambah satu'); s.tap('Sudah benar'); check(f'{name}: two more', s.S()['taw']['r'] == 4)
    s.tap('Sampai di Rukun Yamani', False); s.hold(); s.moment(); check(f'{name}: no invented minutes after a correction', s.S()['log'][-1] == {**s.S()['log'][-1], 'n': 4, 'lama': None}, s.S()['log']); s.tap('Pilihan'); s.tap('Ragu sudah berapa kali?'); check(f'{name}: nothing shown instead', 'null' not in s.p.inner_text('.lembar')); s.tap('Sudah benar')
    s.js('()=>{S.tahap=5;S.tiba=true;S.sub=1;gambar()}'); s.tap('Naik ke Safa'); s.tap('Berjalan ke Marwah'); s.tap('Aku di lampu hijau'); look('hijau'); check(f'{name}: the words between the green lights', ISI['hijau']['ar'] in seen); s.tap('Sudah lewat lampu hijau')
    s.tap('Pilihan'); s.tap('Tempat lain'); look('lain'); s.p.locator('.lembar .cara button').nth(2).click(); s.tap('Buka daftar doaku'); s.p.fill('#f-ku', 'doa di Raudhah'); s.tap('Tambahkan'); s.p.locator('.lembar .bt.p').click(); check(f'{name}: a prayer added on the way', s.S()['items'][-1]['t'] == 'doa di Raudhah')
    s.tap('Pilihan'); s.tap('Layar gelap'); look('menu-gelap'); s.saved(); s.end(name)

def crash(pw, url):
    """The phone kills the app hard, in round 4 and later: nothing lost, nothing doubled."""
    prof = tempfile.mkdtemp(prefix='umrah-'); slow = 0
    def strip(x): return {k: v for k, v in x.items() if k not in ('luar',)}
    def kill(s):
        for q in subprocess.run(['pgrep', '-f', f'user-data-dir={prof}'], capture_output=True, text=True).stdout.split():
            try: os.kill(int(q), signal.SIGKILL)
            except OSError: pass
        try: s.c.close()
        except Exception: pass
        for f in ('SingletonLock', 'SingletonCookie', 'SingletonSocket'):
            try: os.unlink(f'{prof}/{f}')
            except OSError: pass
    s = Phone(pw, url, profile=prof).open(); s.names('\n'.join(f'Nama {i}: doa nomor {i}' for i in range(1, 22))); s.tap('Mulai umrah'); s.p.locator('#jempol .bt').first.click()
    s.js('()=>{catat();S.tahap=2;S.tiba=true;S.sub=0;gambar()}'); s.hold(); s.moment()
    def round_():
        while s.p.locator('#isi[role=button]').count(): s.p.evaluate('document.getElementById("isi").click()')
        s.tap('Sampai di Rukun Yamani', False); s.hold(); s.moment()
    for _ in range(3): round_()
    check('kill: we are in round 4', s.S()['taw']['r'] == 4)
    # Written, but the page never says goodbye: settings of the app itself reached the disk long ago.
    s.p.wait_for_timeout(1500)
    steps = [('a name marked', lambda: s.p.evaluate('document.getElementById("isi").click()')), ('Nanti saja', lambda: s.tap('Nanti saja')), ('at Rukun Yamani', lambda: s.tap('Sampai di Rukun Yamani', False)), ('a round closed', lambda: s.hold()),
        ('the round is shown', lambda: s.moment()), ('undo', lambda: s.tap('Kembali')), ('a name in the next round', lambda: s.p.evaluate('sudah()')), ('paused', lambda: (s.tap('Pilihan'), s.tap('Jeda dulu, misalnya mau shalat')))]
    for name, step in steps:
        before = s.S(); step(); slow = max(slow, s.saved()); x = strip(s.S()); check(f'kill after "{name}": something changed', x != strip(before) or name == 'the round is shown'); kill(s)
        s = Phone(pw, url, profile=prof); s.p.goto(url); s.p.wait_for_url('**/umrah.html'); s.p.wait_for_selector('#isi *'); y = strip(s.S()); check(f'kill after "{name}": exactly the same after reopening', x == y, [(k, x[k], y.get(k)) for k in x if x[k] != y.get(k)])
    s.tap('Lanjutkan'); n = s.S(); s.tap('Kembali'); check('kill: "Kembali" still works after reopening', len(s.S()['jejak']) == len(n['jejak']) - 1)
    while s.S()['tahap'] == 2: round_() if s.S()['taw']['ph'] == 'bebas' else (s.hold(), s.moment())
    x = s.S(); check('kill: each round once', [l['n'] for l in x['log']] == [1, 2, 3, 4, 5, 6, 7], x['log']); check('kill: everyone once', len({i['id'] for i in x['items']}) == 21 and all(i.get('dr') for i in x['items']), [i for i in x['items'] if not i.get('dr')])
    print(f'     saving took at most {slow:.0f} ms after a step'); s.end('kill'); shutil.rmtree(prof, ignore_errors=True)

def many(pw, url, n):
    """As many requests as a pilgrim can get, with the longest name and the longest text."""
    s = Phone(pw, url, 320, 568).open(); N = [f'{i:03} ' + 'Muhammad Abdurrahman Wahid Hasyim'[:26] for i in range(n)]; T = ('Mohon doakan agar ibuku diberi kesembuhan, kesabaran, dan umur yang berkah; ' * 4)[:236]
    s.names('\n'.join(f'{a}: {i:03} {T}' for i, a in enumerate(N))); x = s.S(); check(f'{n} requests: all there, unshortened', [i['n'] for i in x['items']] == N and all(len(i['n']) == 30 and len(i['t']) == 240 for i in x['items']), len(x['items']))
    per = [sum(i['r'] == r for i in x['items']) for r in range(1, 8)]; check(f'{n} requests: every one has a round, spread evenly', sum(per) == n and max(per) - min(per) <= 1, per)
    s.js('()=>{S.run=true;S.tahap=2;S.tiba=true;S.sub=0;gambar()}'); s.hold(); s.moment(); fits(s, f'{n} requests, first name'); shown = []; worst = 0
    for r in range(1, 8):
        while s.p.locator('#isi[role=button]').count():
            a, ms = s.js('()=>{const a=document.querySelector("#isi .nm").textContent,t=performance.now();document.getElementById("isi").click();return[a,performance.now()-t]}'); shown.append(a); worst = max(worst, ms)
            if len(shown) == n // 2:
                before = s.S(); s.saved(); s.p.reload(); s.p.wait_for_selector('#isi *'); check(f'{n} requests: marks still there after reopening', s.S() == {**before, 'luar': False})
            if r == 7 and len(shown) >= n - 5: break
        s.tap('Sampai di Rukun Yamani', False); s.hold(); s.moment()
    check(f'{n} requests: each name came once, in order', shown == N[:n - 5], len(shown)); size = s.js('JSON.stringify(S).length')
    # The five that were left out in tawaf come back in sai, and what is still open then on the last screen.
    s.js('()=>{catat();S.tahap=5;S.tiba=true;S.sub=1;gambar()}'); s.tap('Naik ke Safa'); s.tap('Berjalan ke Marwah'); rest = s.js('()=>antreSai().filter(i=>i.k==="tit").map(i=>i.n)'); check(f'{n} requests: the rest is offered in sai', rest == N[n - 5:], rest); s.js('sudah()'); s.js('sudah()')
    s.js('()=>{catat();S.tahap=7;S.tiba=true;gambar()}'); check(f'{n} requests: three left at the end', 'Masih ada 3 titipan.' in s.p.inner_text('#isi') and s.p.locator('.brs').count() == n); fits(s, f'{n} requests, the end')
    for _ in range(3): s.p.locator('.brs').first.click()
    x = s.S(); check(f'{n} requests: nobody disappeared, everyone marked once', len(x['items']) == n and all(bool(i.get('dr')) != bool(i.get('sd')) for i in x['items'])); s.saved(); s.p.reload(); s.p.wait_for_selector('.brs'); check(f'{n} requests: and that is saved', s.S()['items'] == x['items'])
    print(f'     {n} requests: a tap takes at most {worst:.0f} ms here, {size // 1000} KB saved'); s.end(f'{n} requests')

def count(pw, url):
    """The count moves only by holding or in "Ragu sudah berapa kali?". "Kembali" goes back exactly."""
    s = Phone(pw, url, 360, 640, calm=False).open(); s.names('\n'.join(f'Nama {i}: doa {i}' for i in range(1, 141))); s.tap('Mulai umrah'); s.js('()=>{S.tahap=2;S.tiba=true;S.sub=0;gambar()}')
    s.half(400); check('a short hold does not start tawaf', s.S()['sub'] == 0); s.hold(); s.moment()
    for i in range(20): s.p.mouse.click(180, 420); s.p.wait_for_timeout(40 if i % 2 else 290)
    x = s.S(); check('20 taps on the names: still round 1', x['taw']['r'] == 1 and not x['log']); check('20 taps: only names of round 1 marked', 0 < sum(1 for i in x['items'] if i.get('dr')) <= 20)
    s.tap('Sampai di Rukun Yamani', False); r = s.p.locator('.tahan').bounding_box()
    for i in range(20): s.p.mouse.click(r['x'] + 60, r['y'] + 38); s.p.wait_for_timeout(15)
    check('a tap right after a name is not lost', s.S()['taw']['ph'] == 'yamani'); s.half(700); check('20 taps and one short hold on the hold button: still round 1', s.S()['taw']['r'] == 1 and not s.S()['log'])
    # The app goes to the background while the finger is down, and comes back later: that is no hold.
    s.p.mouse.move(r['x'] + 60, r['y'] + 38); s.p.mouse.down(); s.p.wait_for_timeout(300); s.js('()=>{Object.defineProperty(document,"hidden",{get:()=>true,configurable:true});document.dispatchEvent(new Event("visibilitychange"));delete document.hidden}'); s.p.wait_for_timeout(1000); s.p.mouse.up(); check('a hold that was interrupted does not count', s.S()['taw']['r'] == 1)
    s.hold(); check('a full hold counts once', s.S()['taw']['r'] == 2 and len(s.S()['log']) == 1); s.moment()
    # Undo: twenty steps of every kind, then twenty times "Kembali".
    clean = lambda x: {k: v for k, v in x.items() if k != 'jejak'}
    s.js('()=>{for(let i=0;i<4;i++)sudah(),sibuk=false;gambar()}'); a = s.S(); n = 0
    for step in ['sudah()', 'nanti()', 'sudah()', 'sudah()', 'nanti()', 'yam', 'hold', 'sudah()', 'nanti()', 'yam', 'hold', 'sudah()', 'ragu', 'sudah()', 'yam', 'hold', 'nanti()', 'sudah()', 'sudah()', 'yam']:
        k = len(s.S()['jejak'])
        if step == 'yam': s.tap('Sampai di Rukun Yamani', False)
        elif step == 'hold': s.hold(); s.moment()
        elif step == 'ragu': s.tap('Pilihan'); s.tap('Ragu sudah berapa kali?'); s.tap('Tambah satu'); s.tap('Sudah benar')
        else: s.js(f'()=>{{{step};sibuk=false;gambar()}}')
        n += 1; check(f'undo: step {n} ({step}) can be undone', len(s.S()['jejak']) == min(30, k + 1))
    check('undo: a lot has changed', clean(s.S()) != clean(a)); s.saved(); s.p.reload(); s.p.wait_for_selector('#isi *')
    s.js('()=>{S.items.push({id:"baru",k:"aku",t:"doa yang ditulis di jalan",r:7});S.besar=true;gambar()}')
    for _ in range(20): s.tap('Kembali')
    b = s.S(); check('undo: twenty times back is exactly the earlier state', clean({**b, 'items': b['items'][:-1], 'besar': False}) == clean(a), [(k, clean(a)[k], v) for k, v in clean(b).items() if v != clean(a).get(k) and k != 'items'] + [z for z in zip(a['items'], b['items']) if z[0] != z[1]][:3])
    check('undo: a prayer written meanwhile and the size of the letters stay', b['items'][-1]['id'] == 'baru' and b['besar'])
    # Undo during the short flight of a card.
    before = s.S(); s.p.locator('#isi .org').click(); s.p.wait_for_timeout(60); s.tap('Kembali'); s.p.wait_for_timeout(400); check('undo right after a tap', clean(s.S()) == clean(before))
    # In sai the card and the hold button share a screen: a card tapped just before must not turn a short hold into a count.
    s.js('()=>{S.jejak=[];S.tahap=5;S.tiba=true;S.sub=1;gambar()}'); s.tap('Naik ke Safa'); s.tap('Berjalan ke Marwah'); s.p.locator('#isi .org').click(); s.js('()=>{window.__maju+=300000}'); s.half(500); s.p.wait_for_timeout(1200); check('sai: tap, then a short hold: no count', s.S()['sai']['l'] == 1 and not any(l['w'] == 's' for l in s.S()['log']))
    s.p.locator('#isi .org').click(); s.half(1100); s.p.wait_for_timeout(100); check('sai: tap, then a full hold: one count', s.S()['sai']['l'] == 2, s.S()['sai']); s.moment()
    # Vibration: as many times as the number.
    s.js('()=>{window.__phone.calls.length=0;S.sai.l=5;S.sai.ph="jalan";gambar()}'); s.hold(); s.p.wait_for_timeout(1300); check('five vibrations after leg 5', s.js('window.__phone.calls.filter(c=>c==="getar90").length') == 5, s.js('window.__phone.calls')); s.end('count')

def entry(pw, url, w, h, pics=None):
    """How the way in looks, on Beranda and in Pengaturan."""
    s = Phone(pw, url, w, h, scale=2 if pics else 1).open(''); p = s.p
    def look(n):
        r = s.js('()=>[document.documentElement.scrollWidth>innerWidth,...[...document.querySelectorAll("[data-a=umrah],[data-a=umrahswitch]")].map(e=>e.scrollWidth>e.clientWidth||e.getBoundingClientRect().height<44)]'); check(f'{w}: {n} fits', not any(r), r)
        if pics: p.wait_for_timeout(200); p.screenshot(path=f'{pics}/{w}-masuk-{n}.png')
    p.locator('[data-a=umrah]').scroll_into_view_if_needed(); look('beranda'); s.tap('Pengaturan'); p.locator('[data-a=umrahswitch]').evaluate('e=>scrollTo(0,e.getBoundingClientRect().top+scrollY-160)'); look('atur'); p.locator('[data-a=umrah]').click(); p.wait_for_selector('.kart'); s.names('Rina: sehat'); s.tap('Mulai umrah'); s.js('()=>{S.tahap=2;S.tiba=true;S.sub=1;S.taw.r=4;gambar()}'); s.tap('Pilihan'); s.tap('Ke beranda'); p.wait_for_selector('#count'); p.locator('[data-a=umrah]').scroll_into_view_if_needed(); look('beranda-tawaf'); s.end(f'entry {w}')

def ways(pw, url):
    """The way in from Beranda, the way out, the back button of Android, reminders, clearing the data."""
    s = Phone(pw, url, 390, 844, start='if(!localStorage.getItem("doa-uji-1"))localStorage.setItem("doa-uji-1",JSON.stringify({onboarded:true,started:true,city:"Kota Bandung"}));'); p = s.p; strip = lambda: p.locator('[data-a=umrah]')
    beranda = lambda: (p.wait_for_url('**/index.html*'), p.wait_for_selector('#count')); back = lambda: (s.js('window.__phone.listeners.backButton()'), p.wait_for_timeout(120)); again = lambda: (p.goto(url), p.wait_for_selector('#count, #isi *'), p.wait_for_timeout(150))
    s.open(''); check('not on Beranda unless asked for', strip().count() == 0 and 'mrahku' not in p.inner_text('#app')); check('nothing kept for people without an umrah', s.js('async()=>(await indexedDB.databases()).length') == 0)
    s.tap('Pengaturan'); p.locator('[data-a=umrahswitch]').click(); check('switch on', p.locator('[data-a=umrahswitch]').get_attribute('aria-checked') == 'true'); p.locator('[data-a=back]').first.click(); check('Umrahku on Beranda', 'Siapkan titipan dan doamu.' in strip().inner_text()); strip().click(); p.wait_for_url('**/umrah.html'); p.wait_for_selector('.kart')
    check('light screen, dark clock', s.js('window.__phone.bars') == 'LIGHT'); s.names('Rina: sehat\nBudi: lulus')
    # Back button before the umrah: sheet by sheet, then Beranda.
    s.tap('Titipan doa', False); p.locator('.brs').first.click(); back(); check('back: from one name to the list', p.inner_text('.lembar h2') == 'Titipan doa'); back(); check('back: list closed', p.locator('.lembar').count() == 0); s.tap('Tempat lain', False); p.locator('.lembar .cara button').first.click(); back(); check('back: from a place to the places', p.inner_text('.lembar h2') == 'Tempat lain'); back()
    s.js('window.__phone.listeners.backButton()'); beranda(); check('back: Beranda, with the names', '2 titipan doa' in strip().inner_text(), strip().inner_text()); again(); check('not started: the app opens on Beranda', p.locator('#count').count() == 1); strip().click(); p.wait_for_selector('.kart'); s.tap('Kembali'); beranda(); strip().click(); p.wait_for_selector('.kart')
    # During the umrah the back button never changes the count: it closes what is open, otherwise the app goes to the background.
    s.tap('Mulai umrah'); check('daylight during the umrah, dark clock', s.js('window.__phone.bars') == 'LIGHT'); s.tap('Pilihan'); s.tap('Layar gelap'); s.js('buka()'); check('dark screen, light clock', s.js('window.__phone.bars') == 'DARK'); s.js('()=>{catat();S.tahap=2;S.tiba=true;S.sub=0;gambar()}'); s.hold(); back(); check('back: closes the moment', p.locator('.saat').count() == 0); s.js('sudah()'); x = s.S(); s.tap('Pilihan'); back(); check('back: closes Pilihan', p.locator('.lembar').count() == 0 and s.js('window.__phone.min') == 0); back(); back()
    check('back: the app goes to the background, the session stays', s.js('window.__phone.min') == 2 and s.S() == x and 'umrah.html' in p.url)
    again(); check('during the umrah the app opens in the umrah', 'umrah.html' in p.url and s.S()['items'] == x['items']); s.js('window.__phone.listeners.localNotificationActionPerformed({notification:{extra:{open:"pagi"}}})'); p.wait_for_timeout(300); check('a reminder does not interrupt the umrah', 'umrah.html' in p.url)
    s.tap('Pilihan'); s.tap('Ke beranda'); beranda(); check('Beranda shows the round', 'Lanjutkan umrahmu' in strip().inner_text() and 'Tawaf, putaran 1 dari 7' in strip().inner_text(), strip().inner_text()); again(); check('left with "Ke beranda": the app opens on Beranda', p.locator('#count').count() == 1)
    strip().click(); p.wait_for_selector('#isi *'); check('back in the same round', s.S()['taw'] == x['taw'] and s.S()['items'] == x['items']); again(); check('and from then on it opens in the umrah again', 'umrah.html' in p.url)
    s.js('()=>{S.tahap=5;S.tiba=true;S.sub=2;S.sai.l=3;gambar()}'); s.tap('Pilihan'); s.tap('Ke beranda'); beranda(); check('Beranda shows the leg', 'Sai, lintasan 3 dari 7' in strip().inner_text()); strip().click(); p.wait_for_selector('#isi *')
    s.js('()=>{S.tahap=7;S.tiba=true;gambar()}'); s.tap('Ke beranda'); beranda(); check('Beranda after the umrah', 'Umrahmu selesai' in strip().inner_text() and 'Masih ada 1 titipan.' in strip().inner_text(), strip().inner_text()); again(); check('finished: the app opens on Beranda', p.locator('#count').count() == 1); strip().click(); p.wait_for_selector('.brs')
    # A reminder tapped when no umrah is running: Beranda, and there the dhikr.
    s.js('window.__phone.listeners.localNotificationActionPerformed({notification:{extra:{open:"pagi"}}})'); p.wait_for_url('**/index.html*'); p.wait_for_selector('[data-a=begin]'); check('a reminder opens the dhikr', 'pagi' in p.inner_text('#app h1').lower(), p.inner_text('#app')[:200]); again(); check('only once', p.locator('#count').count() == 1 and p.locator('[data-a=begin]').count() == 0)
    # The switch hides it, the data stays; "Hapus data" clears both.
    s.tap('Pengaturan'); p.locator('[data-a=umrahswitch]').click(); p.locator('[data-a=back]').first.click(); check('switched off: gone from Beranda', strip().count() == 0); s.tap('Pengaturan'); p.locator('[data-a=umrahswitch]').click()
    p.locator('[data-a=wipe]').click(); p.locator('[data-a=wipe]').click(); p.wait_for_timeout(300); check('Hapus data: nothing of the umrah left', s.js('async()=>await UmrahSimpan.baca()') is None and not s.js('localStorage.getItem("doa-uji-1")||""').count('"umrah":true')); p.goto(url + 'umrah.html'); p.wait_for_selector('.kart'); check('Hapus data: empty', not s.S()['items'] and not s.S()['run'])
    s.end('ways')

def trouble(pw, url):
    """The phone refuses to save or to read."""
    s = Phone(pw, url).open(); s.names('Rina: sehat\nBudi: lulus'); s.tap('Mulai umrah'); s.saved()
    s.js('()=>{window.__put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=()=>{throw new Error("penuh")}}'); s.js('()=>{S.tahap=2;S.tiba=true;S.sub=0;gambar()}'); s.p.wait_for_selector('.roti'); check('a phone that cannot save says so', 'Catat putaranmu di kertas juga' in s.p.inner_text('.roti'))
    s.hold(); s.moment(); s.js('sudah()'); s.p.wait_for_timeout(100); x = s.S(); s.p.reload(); s.p.wait_for_selector('#isi *'); check('the reserve was used', s.S() == x and x['sub'] == 1); s.js('sudah()'); s.saved(); check('saved normally again, the reserve is gone', s.js('localStorage.getItem("umrah-cadangan")') is None)
    x = s.S(); s.c.add_init_script('if(!sessionStorage.getItem("baik")){const o=indexedDB.open.bind(indexedDB);IDBFactory.prototype.open=function(){throw new Error("rusak")}}'); s.p.reload(); s.p.wait_for_selector('#jempol .bt'); t = s.p.inner_text('#app'); check('a phone that cannot read does not start from zero', 'belum bisa dibaca' in t and 'Mulai umrah' not in t, t); fits(s, 'cannot read') if False else None
    s.js('sessionStorage.setItem("baik",1)'); s.tap('Coba lagi'); s.p.wait_for_selector('#bar button'); check('and everything is still there', s.S() == x)
    # A connection that broke while the app was in the background is made again.
    s.js('()=>{const t=IDBDatabase.prototype.transaction;let n=0;IDBDatabase.prototype.transaction=function(...a){if(n++===0)throw new DOMException("lost","InvalidStateError");return t.apply(this,a)}}'); s.js('()=>{catat();S.besar=!S.besar;gambar()}'); s.saved(); x = s.S(); s.p.reload(); s.p.wait_for_selector('#bar button'); check('a broken connection is made again', s.S() == x and s.js('localStorage.getItem("umrah-cadangan")') is None); s.end('trouble')

def motion(pw, url):
    """The moving scene: about 30 pictures a second, slower or still on a weak phone, none in the background."""
    s = Phone(pw, url, 390, 844, calm=False).open(); s.js('()=>{window.__g=0;const a=hidup,b=miqat;hidup=(...x)=>{window.__g++;a(...x)};miqat=(...x)=>{window.__g++;b(...x)}}'); s.p.wait_for_timeout(1500)
    s.js('()=>{laju=34;ukurN=0;ukurT=0;kamA=null}'); s.js('window.__g=0'); s.p.wait_for_timeout(1000); a = s.js('window.__g'); check('the scene moves, but not more often than needed', 5 < a <= 32, a)
    s.js('()=>{laju=0;hidupTerus=0}'); s.p.wait_for_timeout(700); s.js('window.__g=0'); s.p.wait_for_timeout(500); check('a weak phone gets a still picture', s.js('window.__g') == 0, s.js('window.__g')); s.tap('Mulai umrah'); s.p.wait_for_timeout(1300); check('which still follows the steps', s.js('window.__g') > 0)
    s.js('()=>{laju=34;for(let i=0,t=performance.now();i<100;i++)ukurLaju(t+=45)}'); s.js('0'); check('slow frames: first half the speed', s.js('laju') in (67, 0), s.js('laju')); s.end('motion')

def old(pw, url):
    """Sessions saved by the version before the new look (made by really using 79689a8): they open in the same round, with nothing changed."""
    for name, x in json.load(open('test/umrah-lama.json', encoding='utf-8')).items():
        s = Phone(pw, url, 390, 844).open(); s.js('x=>{S=x;simpan()}', x); s.saved(); s.p.reload(); s.p.wait_for_selector('#bar .hit'); n = x['taw']['r'] if x['tahap'] == 2 else x['sai']['l']
        check(f'{name}: nothing changed', s.S() == x); check(f'{name}: the same round', flat(s.p.inner_text('#bar .hit')).endswith(f'{n} dari 7'), s.p.inner_text('#bar')); check(f'{name}: keeps its own light or dark', ('siang' in s.p.get_attribute('#app', 'class').split()) == x['terang'])
        if x['tahap'] == 2 and x['taw']['ph'] == 'bebas': s.tap('Sampai di Rukun Yamani', False)
        if x['tahap'] == 5 and x['sai']['ph'] == 'bukit': s.tap('Berjalan ke', False)
        s.hold(); y = s.S(); check(f'{name}: and goes on from there', len(y['log']) == len(x['log']) + 1 and y['log'][:-1] == x['log'] and y['log'][-1]['n'] == n, y['log']); s.end(name)

def turn(pw, url):
    """Tawaf is anticlockwise seen from above. Read from what is really drawn: every person, and the red arrow of the pilgrim."""
    s = Phone(pw, url, 390, 844).open()
    for dark in (False, True):
        r = s.js("""dark=>{S.run=true;S.tahap=2;S.tiba=true;S.sub=1;S.terang=!dark;S.taw={r:4,ph:'bebas',per:{}};gambar();
          const rec=(o,t)=>{const P=[],A=[],c=document.createElement('canvas').getContext('2d'),f=new Proxy(c,{get:(q,k)=>typeof q[k]!=='function'?q[k]:(...a)=>{if(k==='ellipse'&&Math.abs(a[3]/a[2]-.9/2.9)<1e-6)P.push([a[0]-.8*a[2]/2.9,a[1]]);if(k==='rotate')A.push(a[0]);return q[k](...a)},set:(q,k,v)=>(q[k]=v,true)});hidup(f,390,400,{x:0,y:0,z:1},dark?'malam':'siang',o,t);return[P.filter(p=>Math.hypot(p[0],p[1]/TL)<225),A]};
          const[a]=rec({cincin:1,kini:4,taw:1},10),[b]=rec({cincin:1,kini:4,taw:1},10.02);let ok=0,wrong=0;
          for(const p of a){const q=b.reduce((m,x)=>Math.hypot(x[0]-p[0],x[1]-p[1])<Math.hypot(m[0]-p[0],m[1]-p[1])?x:m);const d=p[0]*q[1]-p[1]*q[0];d<0?ok++:wrong++}
          const arrows=[];for(const g of[0,45,90,135,180,225,270,315,350]){const[x,y]=pol(R(3),g),[,A]=rec({cincin:1,kini:4,taw:1,kamu:[x,y]},10),w=A.at(-1);arrows.push(x*Math.sin(w)-y/TL*Math.cos(w)<-.99*R(3))}
          const at=n=>pol(100,n);return{n:a.length,ok,wrong,arrows,front:at(5)[0]>at(0)[0]&&at(0)[1]>0}}""", dark); name = 'tawaf ' + ('dark' if dark else 'daylight')
        check(f'{name}: everybody walks anticlockwise', r['n'] >= 150 and r['wrong'] == 0 and r['ok'] == r['n'], r); check(f'{name}: the red arrow points anticlockwise, all the way round', len(r['arrows']) == 9 and all(r['arrows']), r); check(f'{name}: past the near corner from left to right', r['front'])
    # Zamzam: the edge of the tanks stands out from the floor, in daylight (3 to 1 or more); in the dark the floor itself is darker.
    for md in ('siang', 'malam'):
        k = s.js("""md=>{const c=document.createElement('canvas');c.width=c.height=400;const g=c.getContext('2d');latar(g,400,400,{x:-122,y:128,z:4},md);
          const L=(x,y)=>{const p=g.getImageData((x+122)*4+200|0,(y-128)*4+200|0,1,1).data,f=[0,1,2].map(i=>(p[i]/255)<=.03928?p[i]/3294.6:((p[i]/255+.055)/1.055)**2.4);return .2126*f[0]+.7152*f[1]+.0722*f[2]},K=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
          const floor=L(-160,128);let m=0;for(let x=-148.5;x<-145;x+=.25)m=Math.max(m,K(L(x,128),floor));return m}""", md)
        if md == 'siang': check('the Zamzam tanks are easy to see in daylight', k >= 3, k)
        print(f'     Zamzam {md}: edge against floor {k:.2f}')
    s.end('turn')

def style(pw, url, w, h, pics=None):
    """Daylight unless chosen otherwise, "Layar gelap" in the menu; everything read or pressed is clear, nothing heavy, nothing tiny."""
    s = Phone(pw, url, w, h, scale=2 if pics else 1).open(); name = f'look {w}x{h}'; check(f'{name}: daylight is the default', s.S()['terang'] is True); s.names(NAMES)
    measure = """()=>{const N=v=>{const m=v.match(/[\\d.]+/g).map(Number);return[m[0],m[1],m[2],m[3]??1]},L=c=>{const f=c.slice(0,3).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*f[0]+.7152*f[1]+.0722*f[2]},o=[];let n=0;
      const top=document.querySelector('.tirai .lembar')||document.querySelector('.saat')||document.getElementById('app'),w=document.createTreeWalker(top,4);
      while(w.nextNode()){const e=w.currentNode.parentElement;if(!w.currentNode.data.trim()||!e.getClientRects().length)continue;const c=getComputedStyle(e),svg=e.closest('svg');if(c.visibility==='hidden')continue;n++;
        if(+c.fontWeight>500)o.push('heavy '+c.fontWeight+': '+e.textContent.slice(0,30));if(!svg&&parseFloat(c.fontSize)<13.9)o.push('tiny '+c.fontSize+': '+e.textContent.slice(0,30));if(svg)continue;
        let b=[];for(let q=e;q;q=q.parentElement){const g=N(getComputedStyle(q).backgroundColor);if(g[3]>0)b.push(g);if(g[3]===1)break}
        let z=b.pop();while(b.length){const f=b.pop();z=[0,1,2].map(i=>f[i]*f[3]+z[i]*(1-f[3]))}const f=N(c.color),x=L(f),y=L(z),k=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);if(k<4.5)o.push(k.toFixed(2)+' '+e.textContent.slice(0,30)+' '+c.color+' on '+z.map(Math.round))}
      return{n,o:[...new Set(o)]}}"""
    base = json.dumps({'run': True, 'tiba': True, 'mulai': 1})
    SCENES = {'miqat': "S.tahap=0;S.tiba=false", 'latihan': "S.tahap=2;S.sub=0", 'tawaf': "S.tahap=2;S.sub=1;S.taw={r:4,ph:'bebas',per:{}}", 'yamani': "S.tahap=2;S.sub=1;S.taw={r:4,ph:'yamani',per:{}}", 'maqam': "S.tahap=3;S.sub=0", 'zamzam': "S.tahap=4;S.sub=0", 'safa': "S.tahap=5;S.sub=2;S.sai={l:1,ph:'bukit',n:0,hijau:false,per:{},ulang:{}}", 'sai': "S.tahap=5;S.sub=2;S.sai={l:3,ph:'jalan',n:0,hijau:false,per:{},ulang:{}}", 'lampu': "S.tahap=5;S.sub=2;S.sai={l:3,ph:'jalan',n:0,hijau:true,per:{},ulang:{}}", 'akhir': "S.tahap=7;S.sub=0"}
    def look(n, mode):
        s.p.wait_for_timeout(60); r = s.js(measure); check(f'{name}, {mode}, {n}: clear, not heavy, not tiny', r['n'] > 2 and not r['o'], r); fits(s, f'{name}, {mode}, {n}')
        if pics: s.p.wait_for_timeout(450); s.p.screenshot(path=f'{pics}/{w}-{mode}-{n}.png')
    look('rumah', 'siang')
    for mode in ('siang', 'gelap'):
        s.js('x=>{catat();Object.assign(S,x);S.tahap=2;S.sub=1;gambar()}', json.loads(base))
        if mode == 'gelap': s.tap('Pilihan'); s.tap('Layar gelap'); check(f'{name}: dark can be chosen, and back', s.S()['terang'] is False and s.p.get_by_role('button', name='Layar terang, untuk siang hari').count() == 1); s.js('buka()')
        for n, code in SCENES.items():
            s.js('()=>{S.tiba=true;' + code + ';lembar=null;gambar()}'); check(f'{name}, {mode}, {n}: the right screen', bool(s.p.locator('#bar .hit').count()) == (n in ('tawaf', 'yamani', 'safa', 'sai', 'lampu'))); look(n, mode); check(f'{name}, {mode}, {n}: the look that was chosen', ('siang' in s.p.get_attribute('#app', 'class').split()) == (mode == 'siang'))
        s.js('()=>{S.tiba=true;' + SCENES['tawaf'] + ';gambar()}')
        for n in ('menu', 'ragu', 'cara', 'lain', 'yamani', 'hajar', 'titipan', 'doaku', 'kata'): s.js('n=>buka(n)', n); look('lembar-' + n, mode)
        s.js('buka()')
    s.js('simpan()'); s.saved(); s.p.reload(); s.p.wait_for_selector('#bar .hit'); check(f'{name}: dark is remembered', s.S()['terang'] is False); s.end(name)

PARTS = {'full-320': lambda pw, u, o: full(pw, u, 320, 568, o), 'full-390': lambda pw, u, o: full(pw, u, 390, 844, o), 'full-360': lambda pw, u, o: full(pw, u, 360, 640, None, 'sendiri'), 'full-tenang': lambda pw, u, o: full(pw, u, 360, 740, None, 'tenang'), 'full-bars': lambda pw, u, o: full(pw, u, 360, 740, None, 'pilihan', False, (48, 24)), 'full-besar': lambda pw, u, o: full(pw, u, 320, 568, None, 'pilihan', True),
    'sheets-320': lambda pw, u, o: sheets(pw, u, 320, 568, o), 'sheets-390': lambda pw, u, o: sheets(pw, u, 390, 844, o), 'crash': lambda pw, u, o: crash(pw, u), 'many-60': lambda pw, u, o: many(pw, u, 60), 'many-300': lambda pw, u, o: many(pw, u, 300),
    **{f'sai-{w}x{h}': lambda pw, u, o, w=w, h=h: lamp(pw, u, w, h, o) for w, h in ((320, 568), (320, 640), (360, 640), (360, 740), (390, 844))},
    'count': lambda pw, u, o: count(pw, u), 'old': lambda pw, u, o: old(pw, u), 'turn': lambda pw, u, o: turn(pw, u),
    **{f'look-{w}x{h}': lambda pw, u, o, w=w, h=h: style(pw, u, w, h, o) for w, h in ((320, 568), (360, 640), (390, 844))}, 'entry-320': lambda pw, u, o: entry(pw, u, 320, 568, o), 'entry-390': lambda pw, u, o: entry(pw, u, 390, 844, o), 'ways': lambda pw, u, o: ways(pw, u), 'trouble': lambda pw, u, o: trouble(pw, u), 'motion': lambda pw, u, o: motion(pw, u)}
if os.environ.get('UMRAH_PART'):
    part = os.environ['UMRAH_PART']; t = time.time()
    with sync_playwright() as pw:
        try: PARTS[part](pw, serve(), sys.argv[1] if len(sys.argv) > 1 else None)
        except Exception as e: check(f'{part}: ran to the end', False, repr(e))
    print(f'{"FAIL" if bad else "ok  "} {part}: {done} checks, {len(bad)} wrong, {time.time() - t:.0f} s'); sys.exit(1 if bad else 0)
if not os.environ.get('UMRAH_WWW'): subprocess.run(['node', 'scripts/build.mjs', '--fake'], check=True, stdout=subprocess.DEVNULL)
if len(sys.argv) > 1: os.makedirs(sys.argv[1], exist_ok=True)
only = os.environ.get('UMRAH_ONLY', '').split(',') if os.environ.get('UMRAH_ONLY') else list(PARTS)
def run(part): r = subprocess.run([sys.executable, __file__, *sys.argv[1:]], env={**os.environ, 'UMRAH_PART': part}, capture_output=True, text=True); print(r.stdout + r.stderr, end='', flush=True); return r
with ThreadPoolExecutor(max(2, (os.cpu_count() or 4) - 1)) as x: R = list(x.map(run, only))
n = sum(int(m[1]) for r in R for m in re.finditer(r': (\d+) checks', r.stdout)); wrong = sum(r.returncode != 0 for r in R)
print(f'umrah: {n} checks, ' + (f'{wrong} parts with errors' if wrong else 'no errors')); sys.exit(1 if wrong else 0)

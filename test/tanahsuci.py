# Makkah and Madinah: the question on arrival, the real times, changing between the two, the way home, the day of departure,
# and the line under the city: always there, and the main button of Beranda still free on all three phones.
# Run: python3 test/tanahsuci.py [folder for pictures]
import functools, http.server, json, os, subprocess, sys, threading, time
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
pics = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None; pics and os.makedirs(pics, exist_ok=True)
if len(sys.argv) < 4:
    subprocess.run(['node', 'scripts/build.mjs', '--fake'], check=True, stdout=subprocess.DEVNULL)
    parts = [subprocess.Popen([sys.executable, __file__, pics or '', k, w]) for k in ('there', 'home', 'umrah', 'leaving') for w in ('320', '390')] + [subprocess.Popen([sys.executable, __file__, pics or '', 'button', w]) for w in ('360', '375', '390')]; sys.exit(max(x.wait() for x in parts))
PART, W = sys.argv[2], int(sys.argv[3]); H = {320: 568, 360: 640, 375: 667, 390: 844}[W]; bad = []; done = 0; errs = []; t0 = time.time()
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory='www-test')); srv.handle_error = lambda *a: None; threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{srv.server_port}/'
chrome = next((p for p in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if os.path.exists(p)), None)
def check(name, ok, info=''):
    global done; done += 1
    if not ok: bad.append(name); print('FAIL', PART, W, name, str(info)[:500], flush=True)
KEEP = '''window.__phone={scheduled:JSON.parse(localStorage.getItem("__hp")||"[]"),calls:[],listeners:{},granted:"granted",arrivals:[],min:0};addEventListener("pagehide",()=>localStorage.setItem("__hp",JSON.stringify(window.__phone.scheduled)))'''
PREFS = dict(onboarded=True, started=True, umrah=True, city='Kota Bandung', remind={'on': True, 'after': 30}, remindNight={'at': 'tarawih', 'on': True})
class Phone:
    def __init__(s, b, at='2027-02-10T07:00', tz='Asia/Jakarta', prefs=PREFS):
        s.c = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='id-ID', reduced_motion='reduce'); s.p = s.c.new_page(); s.p.set_default_timeout(6000); s.p.on('pageerror', lambda e: errs.append(str(e)))
        s.p.add_init_script(KEEP + f';if(!localStorage.getItem("doa-uji-1"))localStorage.setItem("doa-uji-1",{json.dumps(json.dumps(prefs))})'); s.p.clock.install(time=datetime.fromisoformat(at + ':00+07:00')); s.cdp = s.c.new_cdp_session(s.p); s.zone(tz)
    def zone(s, tz): s.cdp.send('Emulation.setTimezoneOverride', {'timezoneId': tz})
    def open(s): s.p.goto(URL); s.p.wait_for_selector('#count, #isi *'); s.p.clock.run_for(1500); s.p.wait_for_timeout(150); return s
    def back(s): s.p.evaluate('__phone.listeners.resume()'); s.p.clock.run_for(1500); s.p.wait_for_timeout(150) # the app comes to the front again
    def waiting(s): return s.p.evaluate('__phone.scheduled.map(n=>[n.id,n.at]).sort((a,b)=>a[0]-b[0])')
    def note(s): return ' '.join(s.p.locator('.luar').inner_text().split()) if s.p.locator('.luar').count() else None
    def a(s, x, v=None): s.p.locator(f'[data-a="{x}"]' + (f'[data-v="{v}"]' if v else '')).first.click(); s.p.clock.run_for(1500); s.p.wait_for_timeout(120)
    def shot(s, n, full=False):
        if pics: s.p.wait_for_timeout(200); s.p.screenshot(path=f'{pics}/{W}-{n}.png', full_page=full)

kinds = lambda w: len(w)
NOTE = 'Waktu ini untuk {}, bukan untuk tempatmu sekarang. Ikuti adzan dan jadwal masjid di sana.'
SAUDI = {**PREFS, 'city': 'Makkah', 'home': 'Kota Bandung'}
def saudi(ms): return datetime.fromtimestamp(ms / 1000 + 3 * 3600, timezone.utc).strftime('%Y-%m-%d %H.%M')
def mornings(s): return [x for x in s.waiting() if 100000 <= x[0] < 200000]
def flat(s, x='#app'): return ' '.join(s.p.inner_text(x).split())
def times(s): return [' '.join(x.split()) for x in s.p.locator('#times li').all_inner_texts()]
def fits(s, n):
    r = s.p.evaluate("""()=>{const o=[];if(document.documentElement.scrollWidth>innerWidth)o.push('too wide');for(const e of document.querySelectorAll('.tanya,.tanya *,.khusus,main>[data-a=tanahsuci],#berangkat')){const b=e.getBoundingClientRect();if(b.left<0||b.right>innerWidth)o.push('outside '+e.textContent);if(e.scrollWidth>e.clientWidth+1&&e.clientWidth)o.push('cut '+e.textContent);if(e.tagName==='BUTTON'&&b.height<44)o.push('small '+e.textContent)}return o}"""); check(f'{n}: fits', not r, r)
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=chrome)
    if PART == 'there':
        s = Phone(b, '2027-01-31T16:45', 'Asia/Riyadh').open(); before = times(s); check('Bandung in Makkah: the question', s.note() == 'Kamu sedang di Tanah Suci? Waktu ini masih untuk Kota Bandung. Pilih tempatmu sekarang. Makkah Madinah Di kota lain, ikuti adzan dan jadwal masjid di sana.', s.note()); check('nothing planned', s.waiting() == []); fits(s, 'question'); s.shot('a-pertanyaan')
        s.a('tanahsuci', 'Makkah'); L = times(s); check('Makkah: other times', L != before)
        check('Dzuhur 12.36 is now', any(x.startswith('Dzuhur 12.36') and x.endswith('Sekarang') for x in L), L); check('Ashar 15.48 is next', any(x.startswith('Ashar 15.48') and x.endswith('Berikutnya') for x in L), L)
        check('the place line', s.p.inner_text('.where').strip() == 'Makkah, Arab Saudi', s.p.inner_text('.where')); check('the clock is that of Makkah', '31 Januari 2027 · 12.4' in s.p.inner_text('#clock'), s.p.inner_text('#clock')); check('no warning', s.note() is None); check('the small line', 'Khusus untuk Makkah. Ikuti adzan masjid.' in flat(s))
        w = mornings(s); check('reminders planned', len(w) >= 29); check('the first one 1 February 06.11', saudi(w[0][1]) == '2027-02-01 06.11', saudi(w[0][1])); check('no location was asked for', s.p.evaluate('__phone.asked===undefined')); fits(s, 'Makkah'); s.shot('b-makkah', True)
        s.back(); check('to the front in Makkah: they stay', mornings(s) == w)
        s.a('atur'); t = flat(s); check('Pengaturan: Umm al-Qura, not paused', 'Dihitung di perangkatmu dengan kaidah Umm al-Qura, kalender resmi Arab Saudi, ditambah 1 menit agar tidak pernah lebih awal. Ini perkiraan; ikuti adzan masjid.' in t and 'dijeda' not in t and 'kaidah Kemenag' not in t); s.a('back')
        s.c.set_offline(True); s.a('tanahsuci', 'Madinah'); check('without signal: Madinah', s.p.inner_text('.where').strip() == 'Madinah, Arab Saudi' and 'Khusus untuk Madinah.' in flat(s) and mornings(s) != w and len(mornings(s)) >= 29); check('and a way back', s.p.locator('[data-a=tanahsuci]').inner_text() == 'Pindah ke Makkah'); fits(s, 'Madinah'); s.shot('c-madinah')
        check('the home city is still known', s.p.evaluate('JSON.parse(localStorage.getItem("doa-uji-1")).home') == 'Kota Bandung'); s.c.close()
        s = Phone(b, '2027-02-10T22:30', 'Asia/Riyadh', {**SAUDI, 'city': 'Madinah'}).open(); L = times(s); check('Madinah in Ramadan: Maghrib 18.14, Isya 20.14', any(x.startswith('Maghrib 18.14') for x in L) and any(x.startswith('Isya 20.14') for x in L), L); s.c.close()
        # Elsewhere with Makkah chosen: the ordinary warning, paused.
        s = Phone(b, '2027-01-31T16:45', 'Europe/London', SAUDI).open(); check('London with Makkah', s.note() == NOTE.format('Makkah') and s.waiting() == [], s.note()); s.c.close()
    if PART == 'home':
        for tz in ('Asia/Jakarta', 'Asia/Jayapura'):
            s = Phone(b, '2027-01-31T16:45', 'Asia/Riyadh', SAUDI).open(); check('there: planned', len(mornings(s)) >= 29); s.zone(tz); s.back(); check(f'{tz}: the question', s.note() == 'Sudah kembali ke Indonesia? Waktu ini masih untuk Makkah. Pakai jadwal Kota Bandung Pilih kota lain', s.note()); check(f'{tz}: paused until the tap', s.waiting() == []); check(f'{tz}: no Pindah button', 'Pindah ke' not in flat(s)); fits(s, tz); s.shot('d-pulang')
            s.a('atur'); check(f'{tz}: Pengaturan says it', 'Pengingat dijeda. Jadwalmu masih Makkah, tetapi ponselmu memakai waktu Indonesia. Pengingat aktif lagi setelah kamu memilih kotamu.' in flat(s)); s.a('back'); s.a('tanahsuci', 'Kota Bandung'); check(f'{tz}: home', s.note() is None and s.p.inner_text('.where').strip() == 'Kota Bandung, Indonesia' and 'Khusus untuk' not in flat(s)); check(f'{tz}: reminders back', len(mornings(s)) >= 29); s.c.close()
        # These have the same clock as Indonesia, but are not Indonesia.
        for tz in ('Asia/Singapore', 'Asia/Kuala_Lumpur', 'Asia/Bangkok'):
            s = Phone(b, '2027-01-31T16:45', tz, SAUDI).open(); check(f'{tz}: not asked, but warned', s.note() == NOTE.format('Makkah'), s.note()); check(f'{tz}: paused', s.waiting() == []); s.c.close()
        # Without a known home city there is still a way; another city may be chosen too.
        s = Phone(b, '2027-01-31T16:45', prefs={**PREFS, 'city': 'Makkah'}).open(); check('home unknown', s.note() == 'Sudah kembali ke Indonesia? Waktu ini masih untuk Makkah. Pilih kota lain', s.note()); s.p.locator('.tanya [data-a=city]').click(); s.p.fill('#cari', 'makassar'); s.p.locator('#kota [data-a=pickcity]').first.click(); s.p.wait_for_selector('#count'); s.p.clock.run_for(1500); s.p.wait_for_timeout(150); check('another city', s.note() is None and len(mornings(s)) >= 29); s.c.close()
    if PART == 'umrah':
        s = Phone(b, '2027-01-31T16:45', 'Asia/Riyadh', SAUDI).open(); w = s.waiting(); s.a('umrah'); s.p.wait_for_selector('.kart'); s.p.get_by_role('button', name='Mulai umrah').click(); s.p.evaluate('UmrahSimpan.selesai()'); s.p.wait_for_timeout(200); check('Makkah chosen, umrah page opened there: nothing is paused', len(w) >= 29 and s.waiting() == w, kinds(s.waiting()))
        s.back(); check('to the front: still not', s.waiting() == w); s.p.goto(URL + 'umrah.html'); s.p.wait_for_selector('#isi *'); s.p.wait_for_timeout(200); check('only the umrah page opened: still not', s.waiting() == w and s.p.evaluate('localStorage.getItem("doa-jeda")') is None)
        s.open(); check('the app opens in the umrah there', 'umrah.html' in s.p.url and s.waiting() == w)
        s.zone('Asia/Singapore'); s.back(); check('to the front in Singapore: paused', s.waiting() == [])
        s.p.evaluate('n=>{__phone.scheduled=n.map(([id,at])=>({id,at}))}', w); s.zone('Asia/Jakarta'); s.back(); check('Makkah chosen, back in Jakarta: paused', s.waiting() == [])
        s.open(); check('home with an unfinished umrah: asked once', (s.note() or '').startswith('Sudah kembali ke Indonesia?') and 'Lanjutkan umrahmu' in flat(s), s.p.url); s.open(); check('then the umrah again', 'umrah.html' in s.p.url); s.c.close()
        s = Phone(b, '2027-01-31T16:45', 'Asia/Jakarta').open(); w = s.waiting(); s.a('umrah'); s.p.wait_for_selector('.kart'); s.zone('Asia/Riyadh'); s.back(); check('Bandung chosen, umrah page in Makkah: paused as before', len(w) >= 29 and s.waiting() == []); s.c.close()
    if PART == 'leaving':
        num = lambda d: (datetime.fromisoformat(d) - datetime(1970, 1, 1)).days
        s = Phone(b, '2027-01-10T09:00').open(); full = s.waiting(); s.a('atur'); check('the field', s.p.locator('label[for=berangkat]').inner_text() == 'Tanggal berangkat (boleh dikosongkan)' and s.p.input_value('#berangkat') == ''); s.p.fill('#berangkat', '2027-01-20'); s.p.clock.run_for(1500); s.p.wait_for_timeout(150); w = s.waiting()
        check('planned up to the day before', w and [x for x in full if x[0] < 100000 + num('2027-01-20')] == w, (len(full), len(w))); s.p.locator('#berangkat').scroll_into_view_if_needed(); s.p.locator('#berangkat').evaluate('e=>scrollTo(0,e.getBoundingClientRect().top+scrollY-innerHeight/2)'); fits(s, 'field'); s.shot('e-berangkat')
        s.open(); check('kept after closing', s.waiting() == w); s.a('atur'); check('still in the field', s.p.input_value('#berangkat') == '2027-01-20'); s.p.fill('#berangkat', ''); s.p.clock.run_for(1500); s.p.wait_for_timeout(150); check('emptied: all back', s.waiting() == full); s.p.fill('#berangkat', '2027-01-20'); s.p.clock.run_for(1500)
        s.p.clock.set_system_time(datetime.fromisoformat('2027-01-20T03:00:00+07:00')); s.back(); check('the day itself: none', s.waiting() == [])
        s.p.clock.set_system_time(datetime.fromisoformat('2027-01-22T09:00:00+07:00')); s.zone('Asia/Riyadh'); s.back(); check('there: none before the tap', s.waiting() == []); s.a('back'); s.a('tanahsuci', 'Madinah'); check('after the tap: planned', len(mornings(s)) >= 29)
        s.p.clock.set_system_time(datetime.fromisoformat('2027-02-01T09:00:00+07:00')); s.zone('Asia/Jakarta'); s.back(); check('home: none before the tap', s.waiting() == []); s.a('tanahsuci', 'Kota Bandung'); check('home: planned again', len(mornings(s)) >= 29)
        s.a('atur'); s.a('wipe'); s.a('wipe'); p = s.p.evaluate('localStorage.getItem("doa-uji-1")||""'); check('Hapus data clears the date and the home city', '2027-01-20' not in p and 'home' not in p, p); s.c.close()
    if PART == 'button':
        LOOK = '''()=>{const q=s=>document.querySelector(s),r=e=>e.getBoundingClientRect(),b=q('.nowcard .btn'),x=r(b),n=r(q('nav')),k=q('.khusus'),z=k&&r(k),w=q('.where'),t=q('#times'),c=r(q('.clock')),free=[[x.left+27,x.top+1],[x.right-27,x.top+1],[x.left+27,x.bottom-1],[x.right-27,x.bottom-1]].every(([X,Y])=>b.contains(document.elementFromPoint(X,Y)));
          return {spare:Math.floor(n.top-x.bottom),free:free&&x.bottom<=n.top,line:k?k.textContent:null,under:!!k&&w.nextElementSibling===k&&z.top>=r(w).top+30&&z.bottom<=c.top+4&&z.bottom<=n.top&&k.contains(document.elementFromPoint(z.left+z.width/2,z.top+z.height/2)),move:t.nextElementSibling.textContent,title:q('.nowcard h2').textContent,scroll:scrollY}}'''
        inset = {360: (24, 0), 375: (20, 0), 390: (47, 34)}[W]; worst = None
        for day in ('2026-12-25', '2027-02-10', '2027-03-04', '2027-03-09', '2027-03-10'):
            for place, other in (('Makkah', 'Madinah'), ('Madinah', 'Makkah')):
                s = Phone(b, day + 'T04:05', 'Asia/Riyadh', {**SAUDI, 'city': place}).open(); s.p.evaluate('([t,b])=>{const s=document.documentElement.style;s.setProperty("--safe-area-inset-top",t+"px");s.setProperty("--safe-area-inset-bottom",b+"px")}', inset); s.p.evaluate('document.fonts.ready'); miss = []
                for k in range(48):
                    at = datetime.fromtimestamp(datetime.fromisoformat(day + 'T04:05:00+07:00').timestamp() + 1800 * k, timezone.utc); s.p.clock.set_system_time(at); s.p.evaluate('go("beranda")'); r = s.p.evaluate(LOOK)
                    if not (r['free'] and r['under'] and r['line'] == f'Khusus untuk {place}. Ikuti adzan masjid.' and r['move'] == f'Pindah ke {other}' and not r['scroll']): miss.append((f'{at:%H.%M} UTC', r))
                    if worst is None or r['spare'] < worst[0]: worst = (r['spare'], day, place, r['title'])
                check(f'{day} {place}: the line under the city, Pindah with the times, the main button free all day', not miss, (len(miss), miss[:2])); s.c.close()
        print(f'{W}: at least {worst[0]} px between button and menu {worst[1:]}', flush=True)
        s = Phone(b, '2027-01-31T16:45', 'Asia/Jakarta', SAUDI).open(); r = s.p.evaluate(LOOK); check('back in Indonesia, not answered yet: the line is still there', r['line'] == 'Khusus untuk Makkah. Ikuti adzan masjid.', r); s.c.close()
    b.close()
print(f'{PART} {W}: {done} checks,', f'{len(bad)} wrong' if bad else 'all right', '| errors:', errs or 'none', f'| {time.time() - t0:.0f} s'); sys.exit(1 if bad or errs else 0)

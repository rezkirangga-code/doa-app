# A phone abroad: the note on Beranda, and every reminder paused until the phone is back in Indonesia.
# Run: python3 test/luar.py [folder for pictures]. The time zone is changed while the app is open, and the app is opened there from scratch.
import functools, http.server, json, os, subprocess, sys, threading, time
from datetime import datetime
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
pics = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None; pics and os.makedirs(pics, exist_ok=True)
if len(sys.argv) < 4:
    subprocess.run(['node', 'scripts/build.mjs', '--fake'], check=True, stdout=subprocess.DEVNULL)
    parts = [subprocess.Popen([sys.executable, __file__, pics or '', k, w]) for k in ('trip', 'umrah', 'looks') for w in ('320', '390')] + [subprocess.Popen([sys.executable, __file__, pics or '', 'zones', '360'])]; sys.exit(max(x.wait() for x in parts))
PART, W = sys.argv[2], int(sys.argv[3]); H = {320: 568, 360: 740, 390: 844}[W]; bad = []; done = 0; errs = []; t0 = time.time()
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory='www-test')); srv.handle_error = lambda *a: None; threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{srv.server_port}/'
chrome = next((p for p in ('/usr/bin/google-chrome', '/opt/pw-browsers/chromium') if os.path.exists(p)), None)
def check(name, ok, info=''):
    global done; done += 1
    if not ok: bad.append(name); print('FAIL', PART, W, name, str(info)[:500], flush=True)
NOTE = 'Waktu ini untuk {}, bukan untuk tempatmu sekarang. Ikuti adzan dan jadwal masjid di sana.'
# On Saudi time the app asks instead (test/tanahsuci.py goes on from there); everywhere else abroad it warns.
ASK = 'Kamu sedang di Tanah Suci? Waktu ini masih untuk {}. Pilih tempatmu sekarang. Makkah Madinah Di kota lain, ikuti adzan dan jadwal masjid di sana.'
PAUSE = {'Asia/Singapore': 'Pengingat dijeda. Ponselmu memakai waktu di luar Indonesia. Pengingat aktif lagi saat kamu membuka aplikasi ini di Indonesia.', 'Asia/Riyadh': 'Pengingat dijeda. Ponselmu memakai waktu di luar Indonesia. Pengingat aktif lagi setelah kamu memilih Makkah atau Madinah, atau saat kamu membuka aplikasi ini di Indonesia.'}
# Like a real phone: what is waiting there survives when the app is closed or goes to its other page.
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
kinds = lambda w: (sum(i < 1000 for i, _ in w), sum(100000 <= i < 200000 for i, _ in w), sum(i >= 200000 for i, _ in w)) # trial, mornings, last ten nights
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=chrome)
    if PART == 'trip':
        for FAR, SAYS in (('Asia/Riyadh', ASK), ('Asia/Singapore', NOTE)):
            # The app stays open during the flight: Jakarta, Makkah, and back.
            s = Phone(b).open(); home = s.waiting(); check('at home: 30 mornings and the nights wait', kinds(home)[1] >= 29 and kinds(home)[2] >= 9, kinds(home)); check('at home: no note', s.note() is None)
            s.a('atur'); s.a('remindtest'); check('a trial reminder too', kinds(s.waiting())[0] == 1); t = s.p.inner_text('#app'); check('at home: Pengaturan says when', 'Berikutnya ' in t and 'dijeda' not in t); s.shot('atur-indonesia')
            s.zone(FAR); s.back(); check('Makkah: nothing waits any more', s.waiting() == [], s.waiting()[:3]); t = s.p.inner_text('#app')
            check('Makkah: Pengaturan says it', PAUSE[FAR] in t and 'Berikutnya ' not in t and '1 menit lagi' not in t, t); check('Makkah: the switches stay as they were', s.p.locator('[data-a=remind]').get_attribute('aria-checked') == s.p.locator('[data-a=remindnight]').get_attribute('aria-checked') == 'true')
            s.p.locator('h3', has_text='Pengingat').first.evaluate('e=>scrollTo(0,e.getBoundingClientRect().top+scrollY-60)'); s.shot('atur-makkah')
            log = s.p.evaluate('JSON.parse(localStorage.getItem("doa-pengingat"))'); check('Makkah: no missed reminders in the log later', all(x <= s.p.evaluate('Date.now()') for x in log['plan'].values()), log)
            s.a('remindafter', '45'); s.a('remindnightat', 'isya'); s.a('remind'); s.a('remind'); check('Makkah: changing the settings plans nothing', s.waiting() == [] and 'Pengingat dijeda.' in s.p.inner_text('#app')); s.a('remindafter', '30'); s.a('remindnightat', 'tarawih')
            s.a('remind'); s.a('remindnight'); check('Makkah: all off, nothing to say', 'dijeda' not in s.p.inner_text('#app')); s.a('remind'); s.a('remindnight')
            s.a('back'); check('Makkah: the note on Beranda', s.note() == SAYS.format('Kota Bandung'), s.note())
            s.a('city'); s.p.fill('#cari', 'makassar'); s.p.locator('#kota [data-a=pickcity]').first.click(); s.p.wait_for_timeout(100); s.p.wait_for_selector('#count'); check('another city: the note names it, still nothing waits', s.note() == SAYS.format('Kota Makassar') and s.waiting() == [], s.note()); s.a('city'); s.p.fill('#cari', 'kota bandung'); s.p.locator('#kota [data-a=pickcity]').first.click(); s.p.wait_for_selector('#count')
            # Another day in Makkah: still nothing.
            s.p.clock.fast_forward(26 * 3600 * 1000); s.back(); check('the next day in Makkah: nothing waits', s.waiting() == []); s.p.clock.set_system_time(datetime.fromisoformat('2027-02-10T07:05:00+07:00'))
            s.zone('Asia/Jakarta'); s.back(); w = s.waiting(); check('back at home: exactly the same reminders', w == [x for x in home if x[0] >= 1000], (kinds(home), kinds(w))); check('back at home: the note is gone at once', s.note() is None); s.a('atur'); check('back at home: Pengaturan says when', 'Berikutnya ' in s.p.inner_text('#app') and 'dijeda' not in s.p.inner_text('#app')); s.c.close()
            # No reminders wanted: abroad there is a note, but nothing about reminders.
            s = Phone(b, tz=FAR, prefs={k: v for k, v in PREFS.items() if not k.startswith('remind')}).open(); check('without reminders: the note', s.note() == SAYS.format('Kota Bandung')); check('without reminders: no offer to turn them on there', s.p.locator('#app [data-a=remindnight]').count() == 0); s.a('atur'); check('without reminders: no word about a pause', 'dijeda' not in s.p.inner_text('#app')); s.c.close()
    if PART == 'umrah':
        # Closed during the flight, then opened there: first the app, or straight in the umrah that is running.
        s = Phone(b).open(); home = s.waiting(); check('at home: reminders wait', kinds(home)[1] >= 29); s.zone('Asia/Riyadh'); s.p.goto(URL); s.p.wait_for_selector('#count'); s.p.clock.run_for(1500); s.p.wait_for_timeout(200); check('the app opened in Makkah: nothing waits', s.waiting() == []); check('the app opened in Makkah: the question', s.note() == ASK.format('Kota Bandung'))
        s.zone('Asia/Jakarta'); s.open(); check('opened again at home: all back', s.waiting() == home, kinds(s.waiting()))
        # The umrah page alone.
        s.a('umrah'); s.p.wait_for_selector('.kart'); s.p.get_by_role('button', name='Mulai umrah').click(); s.p.evaluate('UmrahSimpan.selesai()'); check('at home the umrah page leaves them alone', s.waiting() == home, kinds(s.waiting()))
        s.zone('Asia/Riyadh'); s.open(); check('in Makkah the app opens in the umrah', 'umrah.html' in s.p.url); check('the umrah page opened in Makkah: nothing waits', s.waiting() == [], kinds(s.waiting()))
        # It was already open and comes to the front there.
        s.zone('Asia/Jakarta'); s.p.evaluate('n=>{__phone.scheduled=n.map(([id,at])=>({id,at}))}', home); s.back(); check('to the front in Indonesia: they stay', s.waiting() == home); s.zone('Asia/Riyadh'); s.back(); check('to the front in Makkah: nothing waits', s.waiting() == [])
        # Home again, and the umrah was never finished: once Beranda, so that the reminders come back; the umrah is still there.
        s.zone('Asia/Jakarta'); s.open(); check('home with an unfinished umrah: Beranda', s.p.locator('#count').count() == 1 and 'Lanjutkan umrahmu' in s.p.inner_text('#app'), s.p.url); check('home with an unfinished umrah: reminders back', s.waiting() == home, kinds(s.waiting())); s.open(); check('after that the app opens in the umrah again', 'umrah.html' in s.p.url and s.waiting() == home); s.c.close()
    if PART == 'looks':
        # The note at every colour of the sky, in Ramadan and on Id; whole, right under the city, and nothing over anything else.
        for n, at in dict(malam='2026-12-25T02:00', subuh='2026-12-25T04:20', pagi='2026-12-25T07:00', siang='2026-12-25T12:30', maghrib='2026-12-25T18:20', isya='2026-12-25T20:00', ramadan='2027-02-20T10:00', qadar='2027-03-03T20:30', id='2027-03-10T06:30').items():
            for city, FAR in (('Kota Bandung', 'Asia/Riyadh'), ('Kab. Kep. Siau Tagulandang Biaro', 'Asia/Riyadh'), ('Kota Bandung', 'Asia/Singapore'), ('Kab. Kep. Siau Tagulandang Biaro', 'Asia/Singapore')):
                s = Phone(b, at, FAR, {**PREFS, 'city': city}); s.p.goto(URL); s.p.wait_for_selector('#count')
                r = s.p.evaluate('''()=>{const q=x=>{const e=document.querySelector(x),b=e?.getBoundingClientRect();return b&&[b.left,b.top,b.right,b.bottom]},n=document.querySelector('.luar');if(!n)return null;const L=x=>{const c=x.match(/[\\d.]+/g).map(Number);return c},lum=c=>{const f=c.slice(0,3).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*f[0]+.7152*f[1]+.0722*f[2]},s=getComputedStyle(n);return{city:q('.where'),note:q('.luar'),clock:q('#clock'),wide:document.documentElement.scrollWidth,cut:n.scrollHeight>n.clientHeight+1,ink:L(s.color),paper:L(s.backgroundColor),size:parseFloat(s.fontSize),name:document.querySelector('.where').innerText}}''')
                if not r: check(f'{n} {city}: the note', False); s.c.close(); continue
                check(f'{n} {city}: the words', s.note() == (ASK if FAR == 'Asia/Riyadh' else NOTE).format(city), (s.note(), r['name'])); check(f'{n} {city}: under the city, above the clock', r['city'][3] - 1 <= r['note'][1] <= r['city'][3] + 8 and r['note'][3] <= r['clock'][1] + 1, r); check(f'{n} {city}: whole and on the screen', r['note'][0] >= 12 and r['note'][2] <= W - 12 and r['note'][3] < H and r['wide'] <= W and not r['cut'], r)
                s.shot(f'beranda-{n}{"-panjang" if "Kep." in city else ""}')
                s.c.close()
    if PART == 'zones':
        HOME = ['Asia/Jakarta', 'Asia/Pontianak', 'Asia/Makassar', 'Asia/Ujung_Pandang', 'Asia/Jayapura', 'Etc/GMT-7', 'Etc/GMT-8', 'Etc/GMT-9']
        for z in HOME + ['Asia/Riyadh', 'Asia/Singapore', 'Asia/Kuala_Lumpur', 'Asia/Bangkok', 'Asia/Tokyo', 'Asia/Dili', 'Asia/Dubai', 'Asia/Qatar', 'Europe/Istanbul', 'Europe/London', 'America/Los_Angeles', 'Australia/Perth', 'Etc/GMT-3', 'UTC']:
            s = Phone(b, tz=z).open(); check(f'{z}: the note', (s.note() is None) == (z in HOME), s.note()); check(f'{z}: the reminders', bool(s.waiting()) == (z in HOME), kinds(s.waiting())); s.c.close()
    b.close()
print(f'{PART} {W}: {done} checks,', f'{len(bad)} wrong' if bad else 'all right', '| errors:', errs or 'none', f'| {time.time() - t0:.0f} s'); sys.exit(1 if bad or errs else 0)

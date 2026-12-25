# Zakat fitrah, takbir, the morning of Eid and Syawal, by each calendar. Run: python3 test/idulfitri.py [folder for pictures]
# 1. 7 Feb to 13 March 2027 in steps of 30 and 15 minutes, and to the minute where a prayer time comes in; 4 cities x 4 situations: the right card each time, never a fasting card on Eid, and no Dhuha suggested on its morning.
# 2. The screens themselves: every step without internet, at 320 and 390 px, and what is remembered.
import json, os, sys, subprocess, threading, http.server, functools
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); out=sys.argv[1] if len(sys.argv)>1 else None
subprocess.run(['node','scripts/build.mjs','--fake'],check=True,stdout=subprocess.DEVNULL)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory='www-test')); threading.Thread(target=srv.serve_forever,daemon=True).start()
pack=json.load(open('web/content.json')); WIB=timezone(timedelta(hours=7)); errs=[]; ok=[0]
CITIES=['Jakarta Selatan','Kota Jayapura','Kota Banda Aceh','Kota Kupang']
# name: (calendar chosen, last fasting day as the pack tells it, the day of Eid)
SITUATIONS={'Kemenag, belum diumumkan':('kemenag',None,'2027-03-10'),'Kemenag, 30 hari':('kemenag','2027-03-09','2027-03-10'),'Kemenag, 29 hari':('kemenag','2027-03-08','2027-03-09'),'Muhammadiyah':('muhammadiyah',None,'2027-03-09')}
def packed(akhir):
    q=json.loads(json.dumps(pack))
    if akhir:
        for x in (q['ramadan'],q['kalender'][0]): x.update(akhir=akhir,pasti=True)
    return json.dumps(q)

def serve(p,body): p.route('**/content.json',lambda r:r.fulfill(body=body,content_type='application/json'))

# What must be on the screen is worked out here from the dates and prayer times alone, not with the app's own functions.
SWEEP='''([name, eid, open, step]) => {
  const DAY = 864e5, MIN = 6e4, city = CITIES.find(c => c.name === name), day = s => Date.parse(s) / DAY, T = d => Engine.milestones(city, d);
  const E = day(eid), START = day('2027-02-08'), LAST = E - 1, seen = {}, bad = []; let n = 0;
  const $ = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)].map(x => x.textContent), set = t => { window.__t = t; };
  const show = v => { $(`nav [data-v=${v}]`).click(); };
  const look = t => {
    set(t); show('beranda');
    const d = Math.floor((t + city.tz * 36e5) / DAY), x = T(d), night = t < x.subuh || t >= x.maghrib, h = t >= x.maghrib ? d + 1 : d; // h: the Hijri day; it begins at Maghrib
    const third = t < x.subuh ? T(d - 1).sepertiga : 0, fd = t < x.subuh && t < third ? d - 1 : d; // the day whose fasting the app is showing
    const card = $('.nowcard h2').textContent, ram = $('.ram')?.textContent || '', home = $('#app').textContent; show('harian'); const path = all('.path b'), har = $('#app').textContent;
    const is = (what, got, want) => { n++; seen[what + '=' + want] = (seen[what + '=' + want] || 0) + 1; if (got !== want && bad.length < 8) bad.push([new Date(t + city.tz * 36e5).toISOString().slice(0, 16), what, got, want, card, ram]); };
    // fasting
    const unknown = open && fd === START + 29, fasting = fd >= START && fd <= LAST && !unknown && !(fd === LAST && t >= T(fd).isya);
    for (const f of ['Sahur', 'Saat berpuasa', 'Berbuka']) is('Harian ' + f, path.includes(f), fasting);
    const limit = T(d).imsak + 10 * MIN;
    is('card Sahur', card === 'Sahur', fasting && t >= limit - 75 * MIN && t < limit); is('card Berbuka', card === 'Berbuka', fasting && t >= x.maghrib - 10 * MIN && t < x.maghrib + 20 * MIN);
    // the last ten nights
    const no = h - START + 1, isya = t < x.subuh || t >= x.isya;
    is('card Lailatul Qadar', card === 'Mencari Lailatul Qadar', night && isya && no >= 21 && no <= (open ? 30 : LAST - START + 1) && card !== 'Sahur');
    // Idulfitri
    is('card Takbir', card === 'Takbir Idulfitri', night && h === E && isya); is('card Pagi Idulfitri', card === 'Pagi Idulfitri', !night && h === E && t < x.dzuhur);
    is('Harian Pagi Idulfitri', path.includes('Pagi Idulfitri'), h === E && fd === E && t < x.dzuhur);
    is('head Idulfitri', /^(Malam )?Idulfitri/.test(ram), h === E); is('head Malam', /^Malam/.test(ram), h === E && night);
    is('head waiting', ram.includes('Menunggu pengumuman 1 Syawal'), !!open && h === START + 29);
    is('head Ramadan', ram.startsWith('Ramadan'), fd >= START && h <= LAST && !(open && !night && h === START + 29) && fd <= LAST && !(open && fd === START + 29));
    const pay = no >= 21 && (h < E || h === E && (night || t < x.dzuhur));
    is('Harian Zakat', har.includes('Zakat fitrah'), pay); is('Beranda Zakat', home.includes('Zakat fitrah'), pay && fd >= (open ? E - 3 : E - 2));
    is('Harian Syawal', har.includes('Puasa enam hari Syawal'), h > E); is('Beranda Syawal', home.includes('enam hari'), false);
    if (h >= E && (h > E || !night || isya)) is('never fasting on Eid', /Sahur|Berbuka|Saat berpuasa|Lailatul|Tidak puasa/.test(home + path.join()), false);
  };
  // Dhuha on the morning of Id: in Harian and in the times, but not suggested on Beranda as the thing to do now or next; on every other day as always
  const pagiid = done => { set(T(E).subuh); show('harian'); const b = $('[data-a=tick][data-v=pagiid]'); if ((b.getAttribute('aria-pressed') === 'true') !== done) b.click(); };
  const clock = t => new Date(t + city.tz * 36e5).toISOString().slice(11, 16).replace(':', '.');
  const dhuha = t => {
    set(t); show('beranda');
    const d = Math.floor((t + city.tz * 36e5) / DAY), x = T(d), id = d === E && t < x.dzuhur, card = $('.nowcard').textContent, em = all('#times li').find(s => s.startsWith('Dhuha')) || '', home = $('#app').textContent;
    const is = (what, got, want) => { n++; seen[what + '=' + want] = (seen[what + '=' + want] || 0) + 1; if (got !== want && bad.length < 8) bad.push([new Date(t + city.tz * 36e5).toISOString().slice(0, 16), what, got, want, card.slice(0, 60), em]); };
    is('card Dhuha', $('.nowcard h2').textContent === 'Shalat Dhuha', !id && t >= x.dhuha && t < x.dhuhaEnd); if (id) is('card names Dhuha', /Dhuha/.test(card), false);
    // the time row, the countdown and the bar show the real times on every day, Id included
    const real = ['subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar'], NAMES = { subuh: 'Subuh', terbit: 'Terbit', dhuha: 'Dhuha', dzuhur: 'Dzuhur', ashar: 'Ashar' }, i = real.filter(k => x[k] <= t).length - 1, c = real[i], y = real[i + 1];
    is('row now', $('#times li.on').textContent, NAMES[c] + clock(x[c]) + 'Sekarang'); is('row next', all('#times li').find(s => s.endsWith('Berikutnya')), NAMES[y] + clock(x[y]) + 'Berikutnya');
    if (!(c === 'subuh' && x.subuh === t)) is('countdown', $('#count span').textContent, 'menuju ' + NAMES[y]); is('bar', $('#meter .row').textContent, `${NAMES[c]} ${clock(x[c])}${NAMES[y]} ${clock(x[y])}`);
    const gone = (t - x[c]) / (x[y] - x[c]) * 100; is('bar length', Math.abs(parseFloat($('#meter .fill').style.width) - gone) < .5, true);
    if (id) is('Berikutnya Dhuha', /Berikutnya: Shalat Dhuha/.test(home), false);
    show('harian'); is('Harian Dhuha', all('.path b').includes('Shalat Dhuha'), true);
  };
  $('#app').style.display = 'none'; // only the words are read here; without layout it is much faster
  const from = day('2027-02-07') * DAY - city.tz * 36e5;
  const last = day('2027-02-26') * DAY - city.tz * 36e5; // smaller steps from the eve of night 21
  for (let t = from; t < from + 35 * DAY; t += (t < last ? 2 : 1) * step * MIN) look(t);
  // and to the minute at every turn of the first day and of the last days
  for (const d of ['02-08', '02-27', '03-07', '03-08', '03-09', '03-10', '03-11'].map(x => day('2027-' + x))) for (const k of ['imsak', 'subuh', 'dzuhur', 'maghrib', 'isya', 'sepertiga']) for (const x of [-1, 0]) look(T(d)[k] + x * MIN);
  for (const done of [true, false]) { pagiid(done); for (const d of [E - 2, E - 1, E, E + 1]) {
    if (d === E) { set(T(d).terbit); show('beranda'); n++; if (($('.nowcard h2').textContent !== 'Pagi Idulfitri') !== done) bad.push(['Pagi Idulfitri marked', done]); }
    for (let t = T(d).subuh; t < T(d).dzuhur + 30 * MIN; t += 10 * MIN) dhuha(t);
    for (const k of ['subuh', 'terbit', 'dhuha', 'dhuhaEnd', 'dzuhur']) for (const x of [-1, 0]) if (k !== 'subuh' || !x) dhuha(T(d)[k] + x * MIN);
  } }
  return { n, bad, seen };
}'''
def sweep(job):
    """One browser for a few of the 16 combinations."""
    got=[]
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
        for city,name in job:
            cal,akhir,eid=SITUATIONS[name]; c=b.new_context(viewport={'width':390,'height':844},timezone_id='Asia/Jakarta',locale='id-ID'); p=c.new_page()
            p.on('pageerror',lambda e:errs.append(str(e))); serve(p,packed(akhir))
            p.add_init_script('window.__t=%d;Date.now=()=>window.__t;localStorage.setItem("doa-uji-1",%s)'%(int(datetime(2027,2,7,tzinfo=WIB).timestamp()*1000),json.dumps(json.dumps({'onboarded':True,'started':True,'city':city,'kalender':cal}))))
            p.goto(f'http://127.0.0.1:{srv.server_port}/'); p.wait_for_selector('#count'); r=p.evaluate(SWEEP,[city,eid,name.endswith('diumumkan'),15]); got.append((city,name,r)); c.close()
        b.close()
    return got
combos=[(c,s) for s in SITUATIONS for c in CITIES]; jobs=[combos[i::4] for i in range(4)]

def screens():
  with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    def phone(when,city='Jakarta Selatan',width=390,sit='Kemenag, belum diumumkan',saved=None):
        c=b.new_context(viewport={'width':width,'height':844},device_scale_factor=2,timezone_id='Asia/Jakarta',locale='id-ID'); p=c.new_page(); p.set_default_timeout(5000); cal,akhir,_=SITUATIONS[sit]
        p.on('pageerror',lambda e:errs.append(str(e))); p.clock.install(time=datetime.fromisoformat(when).replace(tzinfo=WIB)); serve(p,packed(akhir))
        p.add_init_script('if(!localStorage.getItem("doa-uji-1"))localStorage.setItem("doa-uji-1",%s)'%json.dumps(json.dumps({'onboarded':True,'started':True,'city':city,'kalender':cal,**(saved or {})})))
        p.goto(f'http://127.0.0.1:{srv.server_port}/'); p.wait_for_selector('#count'); return p
    text=lambda p: p.inner_text('#app')
    card=lambda p: p.inner_text('.nowcard h2')
    go=lambda p,v: p.click(f'nav [data-v={v}]')
    def at(p,when): p.clock.set_system_time(datetime.fromisoformat(when).replace(tzinfo=WIB)); p.clock.run_for(6000); p.wait_for_timeout(100)
    def eq(got,want,what=''): assert got==want,(what,got,want); ok[0]+=1
    def has(t,*w):
        for x in w: assert x in t,(x,t[:700]); ok[0]+=1
    def no(t,*w):
        for x in w: assert x not in t,(x,t[:700]); ok[0]+=1
    def pic(p,name):
        if not out: return
        p.evaluate('document.querySelector(".toast")?.remove();document.fonts.ready'); h=p.evaluate('document.documentElement.scrollHeight'); w=p.viewport_size['width']; p.set_viewport_size({'width':w,'height':max(844,h)}); p.wait_for_timeout(150); p.screenshot(path=f'{out}/{w}-{name}.png'); p.set_viewport_size({'width':w,'height':844})
    F=pack['flows']
    for w in (320,390):
        # every flow to its end without internet: each screen whole, no sideways scrolling, the label as approved
        for f,when,sit,start in (('zakatfitrah','2027-03-08T10:00','Kemenag, belum diumumkan','.card'),('takbiran','2027-03-09T20:00','Kemenag, belum diumumkan','.nowcard'),('pagiid','2027-03-10T05:30','Kemenag, belum diumumkan','.nowcard'),('syawal','2027-03-11T10:00','Kemenag, belum diumumkan','harian')):
            p=phone(when,width=w,sit=sit); fits=lambda n: eq(p.evaluate('document.documentElement.scrollWidth')<=w and p.evaluate('[...document.querySelectorAll(".pill")].every(e=>e.getBoundingClientRect().right<=innerWidth-18)'),True,(w,f,n))
            fits('beranda'); pic(p,f'{f}-0-beranda') if start!='harian' else None; p.evaluate('Promise.all([...document.fonts].map(f=>f.load()))'); p.context.set_offline(True); go(p,'harian'); fits('harian'); pic(p,f'{f}-0-harian')
            if start!='harian': go(p,'beranda')
            p.click({'.card':'[data-a=open][data-v=zakatfitrah]','.nowcard':'.nowcard .btn','harian':'[data-a=open][data-v=syawal]'}[start]); eq(p.inner_text('h1'),F[f]['name']); has(text(p),F[f]['desc']); fits('pilih'); pic(p,f'{f}-1-pilih'); p.click('[data-a=begin]')
            for i,s in enumerate(F[f]['screens']):
                t=text(p); eq(p.inner_text('.flow h2'),s['title']); has(t,*[x for x in (s.get('sub'),s.get('ilmu'),s.get('note'),*(s.get('info') or {}).get('lines',[])) if x]); fits(i)
                if 'text' in s: x=pack['texts'][s['text']]; has(t,x['ar'],x['tr'],x['arti'])
                for q in ('pill','ilmuPill'):
                    if s.get(q): g=s[q]; has(t,g['ref'],('Atsar sahabat · ' if g['type']=='atsar' else '')+g['grade']+(f" ({g['grader']})" if g['grader'] else ''))
                if s.get('pill',{}).get('type')=='atsar': eq(p.locator('button.src .pill.atsar').count(),1); has(t,'Bukan sabda Nabi ﷺ')
                pic(p,f'{f}-{i+2}')
                if s.get('pill'): p.click('button.src'); has(p.inner_text('#layer'),s['sheet']['book'],s['sheet']['timing']); eq(p.evaluate('document.documentElement.scrollWidth')<=w,True); (p.wait_for_timeout(100),p.screenshot(path=f'{out}/{w}-{f}-{i+2}-sumber.png')) if out and (f,i) in (('takbiran',0),) else None; p.click('#layer [data-a=close]')
                p.click('#next')
            has(text(p),'Alhamdulillah'); fits('selesai')
        for name,when,sit in (('1300-hari-id','2027-03-10T13:00','Kemenag, belum diumumkan'),('9mar-siang-menunggu','2027-03-09T10:00','Kemenag, belum diumumkan'),('9mar-muhammadiyah','2027-03-09T06:00','Muhammadiyah')): p=phone(when,width=w,sit=sit); eq(p.evaluate('document.documentElement.scrollWidth')<=w,True); pic(p,name)
        for name,sit in (('atur-kemenag','Kemenag, belum diumumkan'),('atur-muhammadiyah','Muhammadiyah')): p=phone('2027-03-08T10:00',width=w,sit=sit); p.click('[data-a=atur]'); eq(p.evaluate('document.documentElement.scrollWidth')<=w,True); has(text(p),'Kalender Hijriah'); pic(p,name)
        p=phone('2027-03-10T20:00',width=w); p.click('[data-a=atur]'); has(text(p),'Kalender Hijriah')
    # zakat: reading the guide is not paying; "Sudah kutunaikan" holds until Eid is over, also after a restart, and can be taken back
    p=phone('2027-03-08T10:00'); p.click('[data-a=open][data-v=zakatfitrah]'); p.click('[data-a=begin]'); p.click('#next'); p.click('#next'); has(text(p),'Panduannya sudah kamu baca'); p.click('[data-a=go]'); has(text(p),'Zakat fitrah'); p.click('[data-a=zakat]'); no(text(p),'Zakat fitrah'); p.reload(); p.wait_for_selector('#count'); no(text(p),'Zakat fitrah'); go(p,'harian'); has(text(p),'Sudah ditunaikan'); p.click('[data-a=zakat]'); no(text(p),'Sudah ditunaikan'); go(p,'beranda'); has(text(p),'Zakat fitrah'); p.click('[data-a=zakat]'); at(p,'2027-03-10T06:00'); no(text(p),'Zakat fitrah'); at(p,'2027-03-11T06:00'); p.reload(); p.wait_for_selector('#count'); eq(p.evaluate("'zakat' in JSON.parse(localStorage.getItem('doa-uji-1'))"),False)
    # takbir: marked once for the whole night, also past the last third, where the app's own day changes; before Maghrib it is still closed
    p=phone('2027-03-09T20:00'); p.click('.nowcard .btn'); p.click('[data-a=begin]'); p.click('#next'); has(text(p),'Takbir Idulfitri selesai'); p.click('[data-a=go]'); eq(card(p),'Sebelum tidur'); at(p,'2027-03-10T03:30'); assert card(p)!='Takbir Idulfitri'; go(p,'harian'); eq(p.get_attribute('[data-a=tick][data-v=takbiran]','aria-pressed'),'true'); p.click('[data-a=tick][data-v=takbiran]'); go(p,'beranda'); eq(card(p),'Takbir Idulfitri')
    p=phone('2027-03-09T14:00'); go(p,'harian'); p.click('.path [data-a=open][data-v=takbiran]'); has(p.inner_text('.toast'),'Bisa dibuka mulai pukul 18.1'); p=phone('2027-03-09T18:20'); assert card(p)!='Takbir Idulfitri'; go(p,'harian'); p.click('.path [data-a=open][data-v=takbiran]'); eq(p.inner_text('h1'),'Takbir Idulfitri')
    # a page that was left open: what is over does not open
    p=phone('2027-03-10T04:20'); go(p,'harian'); at(p,'2027-03-10T04:50'); p.click('.path [data-a=open][data-v=takbiran]'); has(p.inner_text('.toast'),'Waktunya sudah lewat'); p=phone('2027-03-10T11:00'); go(p,'harian'); at(p,'2027-03-10T12:20'); p.click('.path [data-a=open][data-v=pagiid]'); has(p.inner_text('.toast'),'Waktunya sudah lewat')
    # the morning: first on "Sekarang", then dzikir pagi; resumed where it stopped; no hour is given for shalat Id
    p=phone('2027-03-10T04:46'); eq(card(p),'Pagi Idulfitri'); p.click('.nowcard .btn'); p.click('[data-a=begin]'); p.click('#next'); p.click('#next'); p.click('[data-a=exit]'); p.click('[data-a=leave]'); at(p,'2027-03-10T05:20'); has(text(p),'Langkah 3 dari 6'); p.click('[data-a=resume]'); [p.click('#next') for _ in range(4)]; has(text(p),'Pagi Idulfitri selesai'); p.click('[data-a=go]'); eq(card(p),'Dzikir pagi')
    # Dhuha that morning: not suggested on Beranda nor after Pagi Idulfitri, but still there in Harian and it opens; by the chosen calendar; from Dzuhur on nothing special
    for w in (320,390):
        p=phone('2027-03-10T06:40',width=w); eq(card(p),'Pagi Idulfitri'); has(p.inner_text('#count'),'menuju Dzuhur'); no(text(p),'Berikutnya: Shalat Dhuha'); pic(p,'id-0640-sebelum')
        p.click('.nowcard .btn'); p.click('[data-a=begin]'); [p.click('#next') for _ in range(6)]; has(text(p),'Pagi Idulfitri selesai'); no(text(p),'Shalat Dhuha'); p.click('[data-a=go]'); eq(card(p),'Doa dengan bahasamu'); has(p.inner_text('.nowcard'),'hari Idulfitri'); no(p.inner_text('.nowcard'),'Dhuha'); has(text(p),'Berikutnya: Shalat rawatib'); eq(p.locator('#times li.on').inner_text().split()[0],'Dhuha'); pic(p,'id-0640-sesudah')
        go(p,'harian'); has(text(p),'Shalat Dhuha'); pic(p,'id-0640-harian'); p.click('.path [data-a=open][data-v=dhuha]'); eq(p.inner_text('h1'),'Shalat Dhuha')
        p=phone('2027-03-10T06:10',width=w); has(p.inner_text('#count'),'menuju Dhuha'); eq(p.locator('#times li.on').inner_text().split()[0],'Terbit'); no(text(p),'Berikutnya: Shalat Dhuha'); no(p.inner_text('.nowcard'),'Dhuha'); pic(p,'id-0610-sebelum')
        p=phone('2027-03-10T10:00',width=w); p.click('[data-a=atur]'); has(text(p),'Beberapa pengecualian selalu diberi label'); p.locator('section.card',has_text='Tentang sumber').scroll_into_view_if_needed(); (p.wait_for_timeout(150),p.locator('section.card',has_text='Tentang sumber').screenshot(path=f'{out}/{w}-teks-sumber.png')) if out else None
        for v,t in (('ketentuan',('“Atsar sahabat”','bukan sabda Nabi')),('privasi',('kalender Hijriah','dan zakat fitrah, paling lama sekitar 12 hari'))): p.click(f'[data-a=legal][data-v={v}]'); p.wait_for_selector('.legal'); has(p.inner_text('.legal'),*t); (p.wait_for_timeout(150),[(l.scroll_into_view_if_needed(),p.wait_for_timeout(100),p.screenshot(path=f'{out}/{w}-teks-{v}.png')) for l in [p.locator('.legal li',has_text=t[0]).first]]) if out else None; p.click('#layer [data-a=close]'); p.wait_for_selector('.legal',state='detached')
    p=phone('2027-03-09T10:00'); eq(card(p),'Shalat Dhuha'); p.click('[data-a=atur]'); p.click('[data-a=kalender][data-v=muhammadiyah]'); p.click('[data-a=back]'); eq(card(p),'Pagi Idulfitri'); no(text(p),'Berikutnya: Shalat Dhuha')
    p=phone('2027-03-10T10:00',sit='Muhammadiyah'); eq(card(p),'Shalat Dhuha')
    # a change of calendar on 9 March changes the day at once
    p=phone('2027-03-09T09:00'); has(text(p),'Menunggu pengumuman 1 Syawal'); no(text(p),'Pagi Idulfitri'); p.click('[data-a=atur]'); p.click('[data-a=kalender][data-v=muhammadiyah]'); p.click('[data-a=back]'); eq(card(p),'Pagi Idulfitri'); has(p.inner_text('.ram'),'Idulfitri','Kalender Muhammadiyah')
    # Syawal is not counted, and it ends; after that the setting goes as well
    p=phone('2027-04-06T10:00'); go(p,'harian'); has(text(p),'Puasa enam hari Syawal'); eq(p.locator('[data-a=tick][data-v=syawal]').count(),0); p=phone('2027-04-08T10:00'); go(p,'harian'); no(text(p),'Syawal'); go(p,'beranda'); p.click('[data-a=atur]'); no(text(p),'Kalender Hijriah')
    # an old pack without these texts still works
    b.close()
with ThreadPoolExecutor(5) as ex: S=ex.submit(screens); R=[x for r in ex.map(sweep,jobs) for x in r]; S.result()
bad=0
for city,name,r in sorted(R,key=lambda x:(x[1],x[0])): print(f"{name:26} {city:16} {r['n']} checks, {len(r['bad'])} wrong"); bad+=len(r['bad']); [print('   ',x) for x in r['bad']]
# every rule was really met: each card was there at some moment, and absent at others
for city,name,r in R:
    for k in ('card Sahur','card Berbuka','card Lailatul Qadar','card Takbir','card Pagi Idulfitri','Harian Zakat','Beranda Zakat','Harian Syawal','card Dhuha','head Idulfitri','Harian Berbuka'): assert r['seen'].get(k+'=true') and r['seen'].get(k+'=false'),(city,name,k)
    assert bool(r['seen'].get('head waiting=true'))==name.endswith('diumumkan'),name
print('checks passed:',sum(r['n'] for *_,r in R)-bad,'on the calendar,',ok[0],'on the screens'); print('errors:',errs); sys.exit(bool(errs or bad))

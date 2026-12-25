# Ramadan at the hours that matter, with the phone's clock set by hand. Run: python3 test/ramadan.py [folder for pictures]
import json, os, sys, subprocess, threading, http.server, functools
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); out=sys.argv[1] if len(sys.argv)>1 else None
subprocess.run(['node','scripts/build.mjs','--fake'],check=True,stdout=subprocess.DEVNULL)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory='www-test')); threading.Thread(target=srv.serve_forever,daemon=True).start()
pack=json.load(open('web/content.json')); WIB=timezone(timedelta(hours=7)); errs=[]; ok=0
LIMIT='Batas makan sudah lewat. Selamat berpuasa.'; DAWN='Subuh sudah masuk. Selamat berpuasa.'
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    def phone(when,city='Jakarta Selatan',width=390,saved=None,muh=None,**ram):
        """A fresh phone at that hour (WIB unless a zone is given)."""
        t=datetime.fromisoformat(when); t=t if t.tzinfo else t.replace(tzinfo=WIB)
        c=b.new_context(viewport={'width':width,'height':844},device_scale_factor=2,timezone_id='Asia/Jakarta',locale='id-ID'); p=c.new_page(); p.set_default_timeout(5000)
        p.on('pageerror',lambda e:errs.append(str(e))); p.clock.install(time=t)
        q=json.loads(json.dumps(pack)); q['ramadan'].update(ram); q['kalender'][0].update(ram); q['kalender'][1].update(muh or {})
        p.route('**/content.json',lambda r:r.fulfill(body=json.dumps(q),content_type='application/json'))
        p.add_init_script('if(!localStorage.getItem("doa-uji-1"))localStorage.setItem("doa-uji-1",%s)'%json.dumps(json.dumps({'onboarded':True,'started':True,'city':city,**(saved or {})})))
        p.goto(f'http://127.0.0.1:{srv.server_port}/'); p.wait_for_selector('#count'); return p
    text=lambda p: p.inner_text('#app')
    card=lambda p: p.inner_text('.nowcard h2')
    label=lambda p: p.inner_text('.nowcard .l')
    count=lambda p: ' '.join(p.inner_text('#count').split())
    go=lambda p,v: p.click(f'nav [data-v={v}]')
    def path(p): go(p,'harian'); r=p.locator('.path b').all_inner_texts(); go(p,'beranda'); return r
    def opened(p,v):
        """Open an item from Harian; returns the message if it is closed now."""
        go(p,'harian'); p.click(f'.path [data-a=open][data-v={v}]'); return p.inner_text('.toast') if p.locator('.toast').count() and p.locator('.path').count() else ''
    def at(p,when): p.clock.set_system_time(datetime.fromisoformat(when).replace(tzinfo=WIB)); p.clock.run_for(6000); p.wait_for_timeout(100)
    def pic(p,name):
        if out: p.evaluate('document.querySelector(".toast")?.remove();document.fonts.ready'); h=p.evaluate('document.documentElement.scrollHeight'); w=p.viewport_size['width']; p.set_viewport_size({'width':w,'height':max(844,h)}); p.wait_for_timeout(150); p.screenshot(path=f'{out}/{name}.png'); p.set_viewport_size({'width':w,'height':844})
    def eq(got,want,what=''):
        global ok; assert got==want,(what,got,want); ok+=1
    def has(t,*w):
        global ok
        for x in w: assert x in t,(x,t[:600]); ok+=1
    def no(t,*w):
        global ok
        for x in w: assert x not in t,(x,t[:600]); ok+=1

    # before Ramadan: nothing on Beranda, only the setting
    p=phone('2027-02-07T20:00'); no(text(p),'Ramadan','Sahur'); no(' '.join(path(p)),'Sahur','Berbuka')
    # 8 Feb 04.00, 04.36, 04.38
    p=phone('2027-02-08T04:00'); t=text(p); eq(card(p),'Sahur'); has(label(p),'batas makan 04.37'); has(count(p),'27 menit menuju Imsak'); has(t,'Ramadan · hari ke-1','Perkiraan. Menunggu pengumuman Kemenag.','Tidak puasa hari ini'); has(' '.join(path(p)),'Sahur','Saat berpuasa','Berbuka'); no(' '.join(path(p)),'Lailatul Qadar')
    p.click('.nowcard .btn'); has(text(p),'Makan sahur','Sampai kapan boleh makan?','Niat puasa'); p.click('[data-a=begin]'); has(text(p),'Imsak','04.27','Batas makan','04.37'); no(text(p),'04.39')
    # the limit passes while sahur is open: it closes by itself
    at(p,'2027-02-08T04:36:20'); eq(p.locator('.flow').count(),1); at(p,'2027-02-08T04:37:00'); eq(p.locator('.flow').count(),0); has(p.inner_text('#layer'),LIMIT); no(p.inner_text('#layer'),'Subuh sudah masuk'); p.click('#layer .btn'); no(text(p),'Lanjutkan sahur')
    p=phone('2027-02-08T04:36'); eq(card(p),'Sahur'); has(count(p),'1 menit menuju batas makan')
    p=phone('2027-02-08T04:28'); has(count(p),'9 menit menuju batas makan')
    p=phone('2027-02-08T04:38'); assert card(p)!='Sahur'; has(count(p),'menuju Subuh'); eq(opened(p,'ramsahur'),LIMIT)
    # between the limit and the Subuh the app shows (04.39) it never says that Subuh is in; from 04.39 it does
    clock=lambda p,t: p.clock.set_system_time(datetime.fromisoformat('2027-02-08T'+t).replace(tzinfo=WIB))
    for when,says,never in (('04:37:00',LIMIT,DAWN),('04:38:00',LIMIT,DAWN),('04:38:50',LIMIT,DAWN),('04:39:00',DAWN,LIMIT),('04:50:00',DAWN,LIMIT)):
        p=phone('2027-02-08T'+when); has(text(p),'04.39'); eq(opened(p,'ramsahur'),says)
        # the same when sahur is about to be started, when it is open, and when the phone slept with it open
        for how in ('start','next','slept'):
            p=phone('2027-02-08T04:30'); p.click('.nowcard .btn')
            if how=='start': clock(p,when); p.click('[data-a=begin]')
            else: p.click('[data-a=begin]'); clock(p,when); p.click('#next') if how=='next' else p.evaluate('document.dispatchEvent(new Event("visibilitychange"))')
            has(p.inner_text('#layer'),says); no(p.inner_text('#layer'),never)
    p=phone('2027-02-08T03:10'); assert card(p)!='Sahur'; eq(opened(p,'ramsahur'),'')
    # sahur done: the card goes, the end page suggests istighfar
    p=phone('2027-02-08T03:40'); p.click('.nowcard .btn'); p.click('[data-a=begin]'); [p.click('#next') for _ in range(3)]; has(text(p),'Alhamdulillah','Istighfar waktu sahur'); p.click('[data-a=go]'); assert card(p)!='Sahur'
    # 8 Feb 18.05 and 18.21
    p=phone('2027-02-08T18:05'); assert card(p)!='Berbuka'; eq(opened(p,'berbuka'),''); p.click('[data-a=begin]'); n=p.locator('#next'); eq(n.inner_text(),'Tunggu Maghrib · 18.21'); eq(n.is_disabled(),True)
    # Maghrib comes in while a button is pressed: the tap works
    q=phone('2027-02-08T18:20:30'); opened(q,'berbuka'); q.click('[data-a=begin]'); z=q.locator('[data-a=exit]').first.bounding_box(); q.mouse.move(z['x']+20,z['y']+20); clock(q,'18:20:58'); q.mouse.down(); q.clock.run_for(10000); eq(q.locator('#next').is_disabled(),True); q.mouse.up(); has(q.inner_text('#layer'),'Berhenti di sini?'); q.clock.run_for(6000); eq(q.locator('#next').is_disabled(),False)
    at(p,'2027-02-08T18:20:30'); eq(n.is_disabled(),True); at(p,'2027-02-08T18:21:00'); eq(n.inner_text(),'Sudah berbuka, lanjut'); eq(n.is_disabled(),False); p.click('#next')
    d=p.locator('details.lebih'); eq(d.locator('p').first.is_visible(),False); d.locator('summary').click(); has(text(p),'Kenapa doa ini tidak ditampilkan?','Yang kami tampilkan'); p.click('#next'); p.click('#next'); has(text(p),'Berbuka di rumah orang lain? Doakan tuan rumah'); p.click('[data-v=tuanrumah]'); p.click('[data-a=begin]'); has(text(p),'Doa untuk tuan rumah'); p.click('#next'); has(text(p),'Alhamdulillah')
    p=phone('2027-02-08T18:21'); eq(card(p),'Berbuka'); p=phone('2027-02-08T18:42'); assert card(p)!='Berbuka'; p=phone('2027-02-08T18:12'); eq(card(p),'Berbuka')
    p=phone('2027-02-08T14:00'); assert card(p) not in('Sahur','Berbuka','Saat berpuasa'); has(opened(p,'berbuka'),'Bisa dibuka mulai pukul 15.28'); no(p.inner_text('.path'),'Sekarang · Subuh sampai Maghrib'); p.locator('.toast').evaluate('e=>e.remove()'); eq(opened(p,'puasa'),''); eq(p.inner_text('h1'),'Saat berpuasa')
    # 5 Mar 20.30 is malam 27, and 6 Mar 02.00 still is
    p=phone('2027-03-05T20:30'); eq(card(p),'Mencari Lailatul Qadar'); eq(label(p),'Malam ke-27 · malam ganjil'); has(text(p),'Ramadan · malam ke-27')
    p.click('.nowcard .btn'); p.click('[data-a=begin]'); p.click('#next'); at(p,'2027-03-06T02:00'); p.click('[data-a=exit]'); p.click('[data-a=leave]'); eq(label(p),'Malam ke-27 · malam ganjil'); has(text(p),'Lanjutkan sepuluh malam terakhir'); p.click('[data-a=resume]'); [p.click('#next') for _ in range(6)]; has(text(p),'Malam ke-27 sudah kamu isi','malam ke-28'); p.click('[data-a=go]'); assert card(p)!='Mencari Lailatul Qadar'
    at(p,'2027-03-06T20:30'); p.reload(); p.wait_for_selector('#count'); eq(label(p),'Malam ke-28')
    p=phone('2027-03-05T20:30'); go(p,'harian'); p.click('.path [data-a=tick][data-v=qadar]'); at(p,'2027-03-06T02:00'); go(p,'beranda'); assert card(p)!='Mencari Lailatul Qadar'; go(p,'harian'); eq(p.get_attribute('.path [data-a=tick][data-v=qadar]','aria-pressed'),'true')
    p=phone('2027-03-06T02:00'); eq(label(p),'Malam ke-27 · malam ganjil'); has(text(p),'Ramadan · malam ke-27'); p=phone('2027-03-06T03:50'); eq(card(p),'Sahur')
    p=phone('2027-02-26T21:00'); assert card(p)!='Mencari Lailatul Qadar'; p=phone('2027-02-27T21:00'); eq(label(p),'Malam ke-21 · malam ganjil'); p=phone('2027-03-07T21:00'); eq(label(p),'Malam ke-29 · malam ganjil')
    # the evening of day 29 without an announcement
    p=phone('2027-03-08T20:00'); has(text(p),'Menunggu pengumuman 1 Syawal'); no(text(p),'Perkiraan'); eq(label(p),'Malam ke-30'); p=phone('2027-03-08T18:25'); eq(card(p),'Berbuka')
    p=phone('2027-03-09T04:00'); assert card(p)!='Sahur'; no(' '.join(path(p)),'Berbuka'); has(count(p),'menuju Subuh'); has(text(p),'Menunggu pengumuman 1 Syawal')
    # announced: 30 days, or 29 days
    p=phone('2027-03-09T04:00',akhir='2027-03-09',pasti=True); eq(card(p),'Sahur'); has(text(p),'Ramadan · malam ke-30'); no(text(p),'Perkiraan','Menunggu')
    p=phone('2027-03-08T18:25',akhir='2027-03-08',pasti=True); eq(card(p),'Berbuka'); no(text(p),'Ramadan'); p=phone('2027-03-08T20:00',akhir='2027-03-08',pasti=True); no(text(p),'Ramadan','Lailatul Qadar'); no(' '.join(path(p)),'Berbuka','Lailatul')
    # from the night of Id on: nothing of Ramadan is left; the calendar stays in Pengaturan for Syawal (test/idulfitri.py)
    for d in ('2027-03-11T04:00','2027-03-11T18:25','2027-03-11T20:30','2027-03-10T04:00'):
        p=phone(d); no(text(p),'Ramadan','Syawal','Berbuka','Lailatul','Tidak puasa'); no(' '.join(path(p)),'Berbuka','Saat berpuasa','Lailatul'); p.click('[data-a=atur]'); has(text(p),'Kalender Hijriah')
    # "Kalender Hijriah": Kemenag unless the reader picks another; the last evening, the nights and the reminders follow the choice
    MUH={'kalender':'muhammadiyah'}
    p=phone('2027-03-08T20:00'); eq(label(p),'Malam ke-30'); p.click('[data-a=atur]'); has(text(p),'Kalender Hijriah','1 Ramadan: Senin, 8 Februari 2027 (perkiraan).','1 Syawal: menunggu pengumuman Kemenag, paling lambat Rabu, 10 Maret 2027.'); no(text(p),'Awal Ramadanku','Sehari lebih'); eq(p.get_attribute('[data-a=kalender][data-v=kemenag]','aria-pressed'),'true'); eq(p.inner_text('[data-a=kalender][data-v=kemenag]'),'Kemenag (bawaan)')
    p.click('[data-a=kalender][data-v=muhammadiyah]'); has(text(p),'1 Ramadan: Senin, 8 Februari 2027.','1 Syawal: Selasa, 9 Maret 2027.'); no(text(p),'(perkiraan)','menunggu pengumuman'); eq(p.get_attribute('[data-a=kalender][data-v=muhammadiyah]','aria-pressed'),'true'); p.click('[data-a=back]'); no(text(p),'Lailatul Qadar','Menunggu'); p.reload(); p.wait_for_selector('#count'); no(text(p),'Lailatul Qadar','Menunggu')
    p=phone('2027-02-08T10:00'); has(text(p),'Perkiraan. Menunggu pengumuman Kemenag.'); p=phone('2027-02-08T10:00',saved=MUH); has(text(p),'Ramadan · hari ke-1','Kalender Muhammadiyah'); no(text(p),'Perkiraan','Kemenag.')
    p=phone('2027-03-08T04:00',saved=MUH); eq(card(p),'Sahur'); has(text(p),'Ramadan · malam ke-29'); p=phone('2027-03-08T18:25',saved=MUH); eq(card(p),'Berbuka'); p=phone('2027-03-09T04:00',saved=MUH); assert card(p)!='Sahur'; no(text(p),'Ramadan','Menunggu'); no(' '.join(path(p)),'Saat berpuasa','Berbuka','Lailatul')
    # a calendar that starts on another day moves the days and the odd nights; an unknown choice falls back to Kemenag
    p=phone('2027-03-05T20:30',saved=MUH,muh={'awal':'2027-02-07'}); eq(label(p),'Malam ke-28'); p=phone('2027-03-05T20:30',saved=MUH,muh={'awal':'2027-02-09'}); eq(label(p),'Malam ke-26'); p=phone('2027-02-07T04:00',saved=MUH,muh={'awal':'2027-02-07'}); eq(card(p),'Sahur'); p=phone('2027-03-05T20:30',saved={'kalender':'x'}); eq(label(p),'Malam ke-27 · malam ganjil')
    # not fasting today: hidden until Maghrib; Lailatul Qadar stays
    p=phone('2027-03-05T04:00'); p.click('[data-a=nofast]'); assert card(p)!='Sahur'; has(count(p),'menuju Subuh'); x=' '.join(path(p)); no(x,'Saat berpuasa','Berbuka'); eq('Sahur' in path(p),False); has(x,'Lailatul Qadar')
    at(p,'2027-03-05T18:12'); assert card(p)!='Berbuka'; eq('Berbuka' in path(p),False); at(p,'2027-03-05T18:22'); eq('Berbuka' in path(p),True); assert card(p)!='Berbuka'; at(p,'2027-03-06T03:50'); eq(card(p),'Sahur')
    p=phone('2027-02-08T18:15'); p.click('[data-a=nofast]'); assert card(p)!='Berbuka'; p.click('[data-a=atur]'); p.click('[data-a=fast]'); p.click('[data-a=back]'); eq(card(p),'Berbuka')
    # three places whose official times are early: the limit on screen, and the line on the city screen
    for city,when,limit in (('Kab. Nias Utara','2027-02-20T04:40','05.21'),('Kab. Konawe Kepulauan','2027-02-20T04:00+08:00','04.34')):
        p=phone(when,city=city); eq(card(p),'Sahur'); has(label(p),limit); p.click('[data-a=city]'); has(text(p),'Kami memakai waktu yang lebih hati-hati.')
    # every flow to its end without internet, and every screen fits a narrow phone
    for w in (320,390):
        for v,when in (('ramsahur','2027-02-08T04:00'),('puasa','2027-02-08T10:00'),('berbuka','2027-02-08T18:22'),('qadar','2027-03-05T20:30')):
            p=phone(when,width=w); fits=lambda n: eq(p.evaluate('document.documentElement.scrollWidth')<=w,True,(w,n)); fits(v)
            if v!='puasa': pic(p,f'{w}-{v}-0-beranda')
            p.evaluate('Promise.all([...document.fonts].map(f=>f.load()))'); p.context.set_offline(True); go(p,'harian'); fits('harian'); pic(p,f'{w}-{v}-0-harian') if v in('berbuka','qadar') else None; p.click(f'.path [data-a=open][data-v={v}]'); pic(p,f'{w}-{v}-1-pilih'); p.click('[data-a=begin]')
            for i,s in enumerate(pack['flows'][v]['screens']):
                eq(p.inner_text('.flow h2').split(':')[0] if s.get('malam') else p.inner_text('.flow h2'),s['title']); fits((v,i))
                if 'lebih' in s: pic(p,f'{w}-{v}-{i+2}'); p.click('.lebih summary'); fits('lebih'); pic(p,f'{w}-{v}-{i+2}-terbuka')
                else: pic(p,f'{w}-{v}-{i+2}')
                p.click('#next')
            has(text(p),'Alhamdulillah'); fits('selesai'); pic(p,f'{w}-{v}-9-selesai') if v in('ramsahur','berbuka') else None
            if v=='berbuka': p.click('[data-v=tuanrumah]'); p.click('[data-a=begin]'); fits('tuanrumah'); pic(p,f'{w}-tuanrumah'); p.click('#next')
        for name,when,do in (('0436','2027-02-08T04:36',''),('1805-tunggu','2027-02-08T18:05','berbuka'),('0200-malam27','2027-03-06T02:00',''),('8mar-2000','2027-03-08T20:00',''),('atur','2027-02-08T10:00','atur'),('0438','2027-02-08T04:38','ramsahur'),('0439','2027-02-08T04:39','ramsahur')):
            p=phone(when,width=w)
            if do=='atur': p.click('[data-a=atur]'); fits('atur')
            elif do: opened(p,do); p.click('[data-a=begin]') if p.locator('[data-a=begin]').count() else None
            if name in('0438','0439'): p.wait_for_timeout(100); out and p.screenshot(path=f'{out}/{w}-{name}.png')
            else: pic(p,f'{w}-{name}')
    # last ten nights: every choice to its end without internet, on a narrow phone, and each night its own du'a
    for ql,f in (('ringan','qadar'),('sedang','qadarsedang'),('penuh','qadarpenuh'),('dzikir','qadardzikir')):
        p=phone('2027-03-05T20:30',width=320); p.context.set_offline(True); p.click('.nowcard .btn'); p.click(f'[data-a=ql][data-v={ql}]'); p.click('[data-a=begin]')
        for i,s in enumerate(pack['flows'][f]['screens']): eq(p.evaluate('document.documentElement.scrollWidth')<=320,True,(f,i)); has(text(p),s['title']); p.click('#next')
        has(text(p),'Malam ke-27 sudah kamu isi','malam ke-28'); eq(p.locator('.ten .lit').count(),1)
    for x in pack['malam']:
        p=phone((datetime(2027,2,27,20,30)+timedelta(days=x['n']-21)).isoformat()); has(label(p),f"Malam ke-{x['n']}"); has(text(p),x['kutipan'],x['kutipanPill']['ref']); eq(p.evaluate('document.documentElement.dataset.musim'),'qadar')
    p=phone('2027-02-26T10:00'); has(text(p),'1 hari lagi'); p.click('[data-v=siapqadar]'); p.click('[data-a=begin]'); [p.click('#next') for _ in range(3)]; has(text(p),'Alhamdulillah'); eq(p.evaluate('document.documentElement.dataset.musim'),'')
    # the nightly reminder: asked for on Beranda, one a night, never for a filled night, none for night 30 until it is announced
    sch=lambda p: sorted([n for n in p.evaluate('__phone.scheduled') if n['id']>=200000],key=lambda n:n['at'])
    hh=lambda n: datetime.fromtimestamp(n['at']/1000,WIB).strftime('%d.%m %H.%M')
    def settle(p): p.clock.run_for(1500); p.wait_for_timeout(150)
    p=phone('2027-02-26T10:00'); eq(sch(p),[]); p.click('[data-a=remindnight]'); settle(p); s=sch(p); eq([n['title'] for n in s][:2],['Malam ke-21 · malam ganjil','Malam ke-22']); eq(len(s),9); eq(s[6]['body'],'Doa malam ini: ampunan, dengan Sayyidul Istighfar.'); eq(hh(s[0]),'27.02 20.56'); eq(p.locator('.malam10 [data-a=remindnight]').count(),0)
    p.click('[data-a=atur]'); has(text(p),'Ingatkan sepuluh malam terakhir','Berikutnya malam ke-21: Sabtu, 27 Februari, sekitar pukul 20.56.'); p.click('[data-a=remindnightat][data-v=isya]'); settle(p); eq(hh(sch(p)[0]),'27.02 18.56'); eq(p.evaluate('document.documentElement.scrollWidth')<=390,True)
    # with the dzikir pagi reminder on as well, and off again: each leaves the other alone
    p.click('[data-a=remind]'); settle(p); eq((len(sch(p)),len(p.evaluate('__phone.scheduled'))),(9,38)); p.click('[data-a=remindnight]'); settle(p); eq((len(sch(p)),len(p.evaluate('__phone.scheduled'))),(0,29)); p.click('[data-a=back]'); eq(p.locator('[data-a=remindnight]').count(),0)
    p=phone('2027-03-05T20:30',saved={'remindNight':{'on':True,'at':'tarawih'}}); settle(p); eq([n['title'] for n in sch(p)],['Malam ke-27 · malam ganjil','Malam ke-28','Malam ke-29 · malam ganjil'])
    p.click('.nowcard .btn'); p.click('[data-a=begin]'); [p.click('#next') for _ in range(7)]; settle(p); eq([n['title'][:11] for n in sch(p)],['Malam ke-28','Malam ke-29'])
    p=phone('2027-03-05T20:30',saved={'remindNight':{'on':True,'at':'tarawih'}},akhir='2027-03-09',pasti=True); settle(p); eq(sch(p)[-1]['title'],'Malam ke-30')
    p=phone('2027-03-05T20:30',saved={'remindNight':{'on':True,'at':'tarawih'}},akhir='2027-03-08',pasti=True); settle(p); eq(sch(p)[-1]['title'],'Malam ke-29 · malam ganjil')
    # they follow the chosen calendar: Muhammadiyah ends with night 29 (7 March), nothing on the evening of 8 March; a change plans them again
    ON={'remindNight':{'on':True,'at':'tarawih'}}
    p=phone('2027-02-26T10:00',saved={**ON,**MUH}); settle(p); eq((len(sch(p)),sch(p)[-1]['title'],hh(sch(p)[-1])[:5]),(9,'Malam ke-29 · malam ganjil','07.03')); p=phone('2027-03-08T10:00',saved={**ON,**MUH}); settle(p); eq(sch(p),[])
    p=phone('2027-02-26T10:00',saved=ON,akhir='2027-03-09',pasti=True); settle(p); eq((len(sch(p)),hh(sch(p)[-1])[:5]),(10,'08.03')); p.click('[data-a=atur]'); p.click('[data-a=kalender][data-v=muhammadiyah]'); settle(p); eq((len(sch(p)),hh(sch(p)[-1])[:5]),(9,'07.03')); p.click('[data-a=kalender][data-v=kemenag]'); settle(p); eq(len(sch(p)),10)
    p=phone('2027-02-26T10:00',saved={**ON,**MUH},muh={'awal':'2027-02-07'}); settle(p); eq((sch(p)[0]['title'],hh(sch(p)[0])[:5]),('Malam ke-21 · malam ganjil','26.02'))
    # a tap on it opens tonight's choice; before Isya, or while reading, it does not get in the way
    tapped=lambda p: (p.evaluate("__phone.listeners.localNotificationActionPerformed({notification:{extra:{open:'malam'}}})"),p.wait_for_timeout(100))
    p=phone('2027-03-05T21:00'); tapped(p); has(text(p),'Malam ke-27','Ringan','Sampai Subuh'); p=phone('2027-03-05T18:56'); tapped(p); eq(p.locator('.nowcard').count(),1); p=phone('2027-03-05T21:00'); p.click('.nowcard .btn'); p.click('[data-a=begin]'); tapped(p); eq(p.locator('.flow').count(),1)
    p=phone('2027-03-05T21:00'); p.evaluate("__phone.listeners.localNotificationActionPerformed({notification:{extra:{open:'pagi'}}})"); p.wait_for_timeout(100); has(text(p),'Dzikir pagi')
    # no permission: it says so, and does not ask again on Beranda
    p=phone('2027-02-26T10:00'); p.evaluate('__phone.granted="denied"'); p.click('[data-a=remindnight]'); settle(p); eq(sch(p),[]); p.click('[data-a=atur]'); has(text(p),'Izin notifikasi belum aktif'); 
    # out of season there is nothing about it, and old nights are forgotten
    p=phone('2027-01-05T10:00'); p.click('[data-a=atur]'); no(text(p),'sepuluh malam'); p=phone('2027-04-01T10:00',saved={'qadar':{'20880':1}}); no(text(p),'epuluh malam'); eq(p.evaluate("'qadar' in JSON.parse(localStorage.getItem('doa-uji-1'))"),False)
    b.close()
print('checks passed:',ok); print('errors:',errs); sys.exit(bool(errs))

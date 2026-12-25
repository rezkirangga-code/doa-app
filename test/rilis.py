# The store version: no test tools on any screen, and "Laporkan kesalahan" opens an email. Also, in both versions: someone abroad
# who tries "Pakai lokasi saya" then sees the list of cities. Run: python3 test/rilis.py [folder for pictures]
# Eight parts at the same time: each version at 320 and 390 px, abroad and the screens.
import json, os, sys, subprocess, threading, http.server, functools, re, urllib.parse
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
pics=os.path.abspath(sys.argv[1]) if len(sys.argv)>1 and sys.argv[1] else None; pics and os.makedirs(pics,exist_ok=True)
MAIL='uji@example.com'
if len(sys.argv)<4:
    for x,mail in ([],''),(['--release'],MAIL): subprocess.run(['node','scripts/build.mjs','--fake',*x],check=True,stdout=subprocess.DEVNULL,env={**os.environ,'CONTENT_BASE':'','TEST_CONTACT':mail})
    parts=[subprocess.Popen([sys.executable,__file__,pics or '',k,w,x]) for k in ('uji','rilis') for w in ('320','390') for x in ('abroad','screens')]; sys.exit(max(x.wait() for x in parts))
KIND,W,PART=sys.argv[2],int(sys.argv[3]),sys.argv[4]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
def serve(d):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=d)); threading.Thread(target=s.serve_forever,daemon=True).start(); return s.server_port
port={'uji':serve('www-test'),'rilis':serve('www-test-rilis')}; pack=json.load(open('web/content.json')); chrome=next((p for p in ('/usr/bin/google-chrome','/opt/pw-browsers/chromium') if os.path.exists(p)),None)
TOOLS=re.compile(r'versi uji|waktu lain|waktu contoh|catatan uji|catatan pengingat|percobaan|coba, muncul|tulis catatan|simpan catatan|kirim catatan',re.I)
bad=[]; done=0; errs=[]
def check(name,ok,info=''):
    global done; done+=1
    if not ok: bad.append(name); print('FAIL',name,info,flush=True)
ABROAD={'Cupertino':([37.33,-122.03],'America/Los_Angeles'),'Jeddah':([21.54,39.17],'Asia/Riyadh'),'Singapura':([1.29,103.85],'Asia/Singapore'),'London':([51.5,-0.12],'Europe/London')}
def phone(b,kind,w,at='2026-12-25T07:00',tz='Asia/Jakarta',prefs=None,**k):
    h={320:568,390:844}[w]; c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True,timezone_id=tz,locale='id-ID',**k); p=c.new_page(); p.set_default_timeout(6000)
    p.on('pageerror',lambda e:errs.append(f'{kind}: {e}')); p.on('request',lambda r: errs.append('outside: '+r.url) if '127.0.0.1' not in r.url and not r.url.startswith('mailto') else None)
    if prefs: p.add_init_script(f'if(!localStorage.getItem("doa-uji-1"))localStorage.setItem("doa-uji-1",{json.dumps(json.dumps(prefs))})')
    p.clock.install(time=datetime.fromisoformat(at+':00+07:00')); p.goto(f'http://127.0.0.1:{port[kind]}/'); p.wait_for_selector('h1,h2'); return p
# Flows that can only be opened on their own day: a time when they are open.
WHEN={'ramsahur':'2027-03-01T04:00','puasa':'2027-03-01T10:00','berbuka':'2027-03-01T18:20','tuanrumah':'2027-03-01T18:40',**{k:'2027-03-01T20:30' for k in ('qadar','qadarsedang','qadarpenuh','qadardzikir')},'zakatfitrah':'2027-03-08T10:00','takbiran':'2027-03-09T20:00','pagiid':'2027-03-10T05:30','syawal':'2027-03-15T10:00'}
HOME=dict(onboarded=True,started=True,city='Jakarta Selatan',remind={'on':True,'after':30})
a=lambda p,x,v=None: p.click(f'#app [data-a="{x}"]'+(f'[data-v="{v}"]' if v else ''))
def shot(p,name,full=True):
    if pics: p.wait_for_timeout(300); p.screenshot(path=f'{pics}/{p.viewport_size["width"]}-{name}.png',full_page=full)
def rests(p):
    """The names of cities that can be read and touched now: whole on the screen and nothing over them."""
    return p.evaluate('''()=>[...document.querySelectorAll('#kota [data-a=pickcity]')].filter(b=>{const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return r.top>=0&&r.bottom<=innerHeight&&b.contains(document.elementFromPoint(x,y))}).map(b=>b.dataset.v)''')
def city_list(p,name,first):
    """Tried the location abroad: a sheet that says so; its button leaves the person at the list, and a city can be chosen."""
    a(p,'locate'); p.wait_for_selector('#layer .sheet'); s=p.inner_text('#layer'); check(f'{name}: nothing covers the answer',p.locator('.toast').count()==0)
    check(f'{name}: says the city is not in the list','Kotamu belum ada di daftar' in s and 'Saat ini tersedia kota di Indonesia, serta Makkah dan Madinah.' in s,s); shot(p,f'{first}-lembar',False)
    b=p.locator('#layer .btn',has_text='Pilih kota sendiri'); check(f'{name}: one button to go on',b.count()==1); b.click(); p.wait_for_selector('#layer .sheet',state='detached'); p.wait_for_timeout(100)
    r=rests(p); check(f'{name}: at least two cities can be read and touched',len(r)>=2 and p.locator('#layer .sheet').count()==0,r); check(f'{name}: the search box is there',p.locator('#cari').is_visible()); shot(p,f'{first}-daftar',False)
    p.fill('#cari','makassar'); r=rests(p); check(f'{name}: the search finds a city',r==['Kota Makassar'],r)
    p.locator('#kota [data-a=pickcity]').first.tap(); return json.loads(p.evaluate('localStorage.getItem("doa-uji-1")'))['city']
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=chrome)
    # 1. Abroad, in both versions: at first use and from Pengaturan; refused and not found end at the same list.
    for kind in [KIND] if PART=='abroad' else []:
        for w in [W]:
            for place,(at,tz) in ABROAD.items():
                n=f'{kind} {w} {place}'; p=phone(b,kind,w,tz=tz); p.evaluate(f'__phone.loc="granted",__phone.at={at}')
                a(p,'onb','bacaan'); a(p,'onb','kota'); r=rests(p); check(f'{n}, first use: cities on the screen before asking',len(r)>=1,r)
                c=city_list(p,n+', first use','luar-awal' if kind=='rilis' and place=='Cupertino' else 'x'); check(f'{n}, first use: chosen, and on to the next step',c=='Kota Makassar' and 'sedang kamu doakan' in p.inner_text('h2'),c)
                a(p,'finishonb'); check(f'{n}: Beranda shows the city','Makassar' in p.inner_text('#app')); check(f'{n}: and says that it is not here',('Waktu ini masih untuk Kota Makassar. Pilih tempatmu sekarang.' if place=='Jeddah' else 'Waktu ini untuk Kota Makassar, bukan untuk tempatmu sekarang. Ikuti adzan dan jadwal masjid di sana.') in p.inner_text('#app'))
                a(p,'atur'); a(p,'city'); c=city_list(p,n+', Pengaturan','luar-atur' if kind=='rilis' and place=='Cupertino' else 'x'); check(f'{n}, Pengaturan: back in Pengaturan with the city',c=='Kota Makassar' and p.inner_text('h1')=='Pengaturan')
                p.context.close()
            # Near the two mosques the location does find a city, with its own times.
            for place,at in {'Makkah':[21.42,39.83],'Madinah':[24.47,39.61]}.items():
                p=phone(b,kind,w,tz='Asia/Riyadh'); p.evaluate(f'__phone.loc="granted",__phone.at={at}'); a(p,'onb','bacaan'); a(p,'onb','kota'); a(p,'locate'); p.wait_for_selector('#layer .sheet'); s=p.inner_text('#layer'); check(f'{kind} {w}: the location finds {place}',f'{place}, Arab Saudi' in s,s)
                p.locator('#layer .btn').first.click(); p.wait_for_timeout(200); a(p,'finishonb'); s=p.inner_text('#app'); check(f'{kind} {w}: {place} on Beranda, no warning',f'{place}, Arab Saudi' in s and p.locator('.luar').count()==0,s[:200]); check(f'{kind} {w}: no home city that was never chosen','home' not in json.loads(p.evaluate('localStorage.getItem("doa-uji-1")'))); p.context.close()
            for why,set_ in {'refused':'__phone.answer="denied"','not found':'__phone.loc="granted"'}.items():
                p=phone(b,kind,w); p.evaluate(set_); a(p,'onb','bacaan'); a(p,'onb','kota'); a(p,'locate'); p.wait_for_selector('#layer .sheet'); p.locator('#layer .btn',has_text='Pilih kota sendiri').click(); p.wait_for_timeout(100); r=rests(p)
                check(f'{kind} {w}, location {why}: the list',len(r)>=1 and p.locator('#layer .sheet').count()==0,r); p.context.close()
    # 2. The store version: every screen of every flow, without test tools; the test version still shows them.
    for kind in [KIND] if PART=='screens' else []:
        for w in [W]:
            seen={}; look=lambda p,where: seen.__setitem__(where,sorted({x.lower() for x in TOOLS.findall(p.inner_text('body')+' '+' '.join(p.evaluate('[...document.querySelectorAll("[aria-label],[title],[placeholder]")].map(e=>[e.ariaLabel,e.title,e.placeholder].join(" "))')))}))
            p=phone(b,kind,w); look(p,'mulai'); shot(p,f'{kind}-mulai',False)
            for v in ('bacaan','kota'): a(p,'onb',v); look(p,v)
            p.context.close()
            p=phone(b,kind,w,prefs=HOME); p.wait_for_function('__phone.scheduled.length>=29'); check(f'{kind} {w}: the reminder works',p.evaluate('__phone.scheduled.every(n=>n.title&&n.at>Date.now())'))
            look(p,'beranda'); shot(p,f'{kind}-beranda')
            # A reminder that came: the test version writes it down, the store version does not even remember that it was planned.
            n=p.evaluate('(()=>{const n=__phone.scheduled[0];__phone.arrivals=[{id:String(n.id),at:n.at+240000}];return n})()'); p.clock.set_system_time((n['at']+600000)/1000); p.evaluate('__phone.listeners.resume()'); p.clock.run_for(2000); p.wait_for_timeout(300)
            log=p.evaluate('JSON.parse(localStorage.getItem("doa-pengingat"))'); past=[x for x in log['plan'].values() if x<=n['at']]
            check(f'{kind} {w}: the log of reminders',(len(log['arrived'])==1 and len(past)==1) if kind=='uji' else (log['arrived']=={} and past==[]),(log['arrived'],past))
            a(p,'atur'); look(p,'atur'); shot(p,f'{kind}-pengaturan'); check(f'{kind} {w}: the reminder log in Pengaturan',('kemunculannya' in p.inner_text('#app') or 'terlambat 4 menit' in p.inner_text('#app'))==(kind=='uji'))
            for l in ('privasi','ketentuan'):
                p.click(f'#app [data-a=legal][data-v={l}]'); p.wait_for_selector('#layer .legal'); look(p,l); t=p.inner_text('#layer'); check(f'{kind} {w} {l}: contact',(MAIL in t)==(kind=='rilis') or l=='ketentuan',t[-200:])
                if l=='privasi':
                    check(f'{kind} {w}: the privacy page fits this version',('Catatan uji' in t and 'kapan pengingat muncul' in t) if kind=='uji' else ('Catatan uji' not in t and 'kapan pengingat muncul' not in t and 'Laporkan kesalahan' in t))
                    if kind=='rilis': p.evaluate('[...document.querySelectorAll("#layer .legal h2")].find(e=>e.textContent.includes("mengirim laporan")).scrollIntoView({block:"start"})'); shot(p,'rilis-privasi',False)
                p.evaluate('__phone.listeners.backButton()')
            a(p,'back')
            for v in ('harian','doa','beranda'): p.click(f'nav [data-v={v}]'); look(p,v)
            p.context.close()
            cdp_urls=[]
            for f,F in pack['flows'].items():
                at=WHEN.get(f,'2026-12-25T07:00'); day=(datetime.fromisoformat(at)-datetime(1970,1,1)).days
                p=phone(b,kind,w,at=at,prefs={**HOME,'remind':None,'remindNight':{'at':'isya','on':False},'resume':dict(flow=f,open=f if f in WHEN else 'dhuha',idx=0,count=0,day=day,qd=day)})
                if not p.locator('[data-a=resume]').count(): check(f'{kind} {w} {f}: opened',False,p.inner_text('#app')[:300]); p.context.close(); continue
                a(p,'resume'); total=len(F['screens'])
                for i in range(total):
                    look(p,f'{f} {i+1}')
                    if p.locator('#app [data-a=source]').count() and (i==0 or f'{f} sheet' not in seen):
                        p.locator('#app [data-a=source]').first.click(); p.wait_for_selector('#layer .sheet'); look(p,f'{f} sheet'); r=p.locator('#layer button',has_text='Laporkan kesalahan'); check(f'{kind} {w} {f}: one way to report',r.count()==1); check(f'{kind} {w} {f}: the words fit in their button',r.evaluate('b=>b.scrollHeight<=b.clientHeight+1'))
                        if kind=='rilis' and len(cdp_urls)<3:
                            cdp=p.context.new_cdp_session(p); got=[]; cdp.send('Page.enable'); cdp.on('Page.frameRequestedNavigation',lambda e:got.append(e['url'])); cdp.on('Page.frameScheduledNavigation',lambda e:got.append(e['url']))
                            if not cdp_urls: shot(p,'rilis-sumber',False)
                            title=F['screens'][i]['title']; away=len(cdp_urls)==1
                            if away: p.evaluate('document.hasFocus=()=>false') # an email app came to the front
                            r.click(); p.wait_for_timeout(300); u=next((x for x in got if x.startswith('mailto:')),''); cdp_urls.append(u); q=urllib.parse.parse_qs(urllib.parse.urlparse(u).query)
                            check(f'{w} {f}: the email',urllib.parse.urlparse(u).path==MAIL and F['name'] in q.get('subject',[''])[0] and title in q['subject'][0] and f'Bacaan: {F["name"]}' in q['body'][0] and title in q['body'][0] and f'Isi versi: {pack["version"]}' in q['body'][0] and '\r\n' in q['body'][0],(u,got))
                            p.clock.run_for(3000); p.wait_for_timeout(100); t=p.inner_text('#layer'); check(f'{w} {f}: without an email app the address is shown, with one it is not',(MAIL in t and pack['version'] in t)!=away and ('Email belum terbuka' in t)!=away,t[:200])
                            if not away and len(cdp_urls)==1: print('email:',q['subject'][0],'|',q['body'][0].replace('\r\n',' / ')); shot(p,'rilis-tanpa-email',False)
                        elif kind=='uji': r.click(); p.wait_for_selector('#isi'); look(p,f'{f} sheet')
                        p.evaluate('__phone.listeners.backButton()'); p.wait_for_timeout(50)
                    p.locator('#app [data-a=next]' if p.locator('#app [data-a=next]').count() else '#app [data-a=done]').first.click()
                look(p,'selesai'); check(f'{kind} {w} {f}: walked to the end','Alhamdulillah' in p.inner_text('h1'),p.inner_text('h1'))
                if f=='h04r': shot(p,f'{kind}-selesai')
                p.context.close()
            found={k:v for k,v in seen.items() if v}; print(f'{kind} {w}: {len(seen)} screens, test tools on {len(found)}')
            if kind=='rilis': check(f'rilis {w}: no test tool on any of {len(seen)} screens',not found and len(seen)>60,found)
            else: check(f'uji {w}: every test tool is there',all(x in ' '.join(sum(found.values(),[])) for x in ('versi uji','waktu lain','catatan uji','catatan pengingat','coba, muncul','tulis catatan','simpan catatan')) and {'mulai','beranda','atur','privasi','selesai'}<=set(found),found)
    b.close()
print(f'{KIND} {W} {PART}: {done} checks,',f'{len(bad)} wrong' if bad else 'all right','| errors:',errs or 'none'); sys.exit(1 if bad or errs else 0)

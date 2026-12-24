# Walks the phone app in Chrome with a simulated phone (test/fakes.js). Run: python3 test/walk.py
import json, hashlib, subprocess, threading, http.server, functools, os, sys
from playwright.sync_api import sync_playwright
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(root)
os.makedirs('/tmp/pub/content',exist_ok=True)
base=json.load(open('web/content.json'))
def publish(serial,version,edit=None,sha=None):
    p=json.loads(json.dumps(base)); p['version']=version
    if edit: edit(p)
    t=json.dumps(p,ensure_ascii=False).encode()
    open(f'/tmp/pub/content/{version}.json','wb').write(t)
    json.dump({'serial':serial,'version':version,'file':version+'.json','sha256':sha or hashlib.sha256(t).hexdigest()},open('/tmp/pub/content/manifest.json','w'))
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self): self.send_header('Access-Control-Allow-Origin','*'); super().end_headers()
    def log_message(self,*a): pass
def serve(d):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=d)); threading.Thread(target=s.serve_forever,daemon=True).start(); return s.server_port
cp=serve('/tmp/pub'); subprocess.run(['node','scripts/build.mjs','--fake'],check=True,env={**os.environ,'CONTENT_BASE':f'http://127.0.0.1:{cp}/content/'}); ap=serve('www-test')
serial=json.load(open('www-test/release.json'))['serial']
publish(serial,base['version'])
from datetime import datetime,timezone
def ms(s): return int(datetime.fromisoformat(s).timestamp()*1000)
errs=[];ext=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome'); 
    c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,timezone_id='Asia/Jakarta',locale='id-ID')
    p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e))); p.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    p.on('request',lambda r: ext.append(r.url) if '127.0.0.1' not in r.url else None)
    p.clock.install(time=datetime(2026,12,24,20,0,tzinfo=timezone.utc)) # 03:00 WIB, 25 Dec
    url=f'http://127.0.0.1:{ap}/'; p.goto(url)
    a=lambda x,v=None: p.click(f'#app [data-a="{x}"]'+(f'[data-v="{v}"]' if v else ''))
    phone=lambda: p.evaluate('window.__phone')
    back=lambda: p.evaluate('__phone.listeners.backButton()')
    h=lambda: p.inner_text('h1,h2')
    a('onb','bacaan'); back(); assert 'Doa yang tepat' in h(); a('onb','bacaan'); a('onb','kota')
    L=lambda x: p.click(f'#layer [data-a="{x}"]')
    p.evaluate('__phone.answer="denied"'); a('locate'); p.wait_for_selector('.sheet'); assert 'Tidak apa-apa' in p.inner_text('.sheet') and phone()['asked']=={'permissions':['coarseLocation']}; L('close') if p.locator('#layer .btn[data-a=close]').count()==0 else p.click('#layer .btn[data-a=close]')
    p.evaluate('__phone.loc="granted"'); a('locate'); p.wait_for_selector('.sheet'); assert 'belum terbaca' in p.inner_text('.sheet'); back()
    p.evaluate('__phone.at=[-7.57,110.82]'); a('locate'); p.wait_for_selector('.sheet'); assert 'Surakarta' in p.inner_text('.sheet'); p.wait_for_timeout(2700); p.screenshot(path='/tmp/s-loc.png'); p.click('#layer [data-a=usecity] >> nth=0'); assert 'Apa yang sedang' in h(); back()
    a('pickcity','Jakarta Selatan'); back(); assert 'Waktu shalat' in h(); a('pickcity','Jakarta Selatan'); a('finishonb')
    p.clock.run_for(1000); assert phone()['scheduled']==[],'off by default'
    # reminder
    a('atur'); a('remind'); p.clock.run_for(1000); p.wait_for_timeout(200)
    s=phone()['scheduled']; assert len(s)==30,len(s); n=s[0]; assert n['isExactNotification'] is False and n['channelId']=='pengingat'
    print('first reminder',datetime.fromtimestamp(n['at']/1000,timezone.utc),n['title'],'|',n['body'])
    a('remindafter','15'); p.wait_for_timeout(200); s2=phone()['scheduled']; assert len(s2)==30 and s2[0]['at']<n['at']; a('remindafter','30'); p.wait_for_timeout(200)
    p.screenshot(path='/tmp/s-atur.png',full_page=True)
    # reminder arrives 4 min late, app reopened by tapping it
    n=phone()['scheduled'][0]; p.clock.set_system_time((n['at']+10*60000)/1000); p.evaluate('([i,t])=>{__phone.arrivals=[{id:String(i),at:t}]}',[n['id'],n['at']+4*60000])
    p.evaluate('__phone.listeners.localNotificationActionPerformed({})'); assert h()=='Dzikir pagi'; p.evaluate('__phone.listeners.resume()'); p.wait_for_timeout(200)
    # whole flow without network; back button inside it
    c.set_offline(True); before=len(ext)
    a('begin'); back(); assert p.locator('.sheet').count()==1; back(); assert p.locator('.sheet').count()==0
    # a correction arriving mid-reading must wait
    for _ in range(60):
        if h()=='Alhamdulillah': break
        if p.locator('#tap').count():
            for _ in range(3): p.click('#tap')
        a('next')
    assert h()=='Alhamdulillah'; p.clock.run_for(1000); p.wait_for_timeout(200)
    s=phone()['scheduled']; assert all(x['at']>n['at']+86400000/2 for x in s); print('after finishing, next',datetime.fromtimestamp(s[0]['at']/1000,timezone.utc))
    # every other flow, offline
    flows=0
    for v in ['petang','h04','dhuha','tidur','sendiri','istikharah','gelisah','takut','marah','utang','rezeki','sakit','jenguk','musibah','ortu','keluarga','nikmat','tahajud','sahur','fajar','rawatib','jumat','iqamah']:
        a('go','beranda'); p.evaluate('v=>{const x=document.createElement("button");x.dataset.a="open";x.dataset.v=v;x.id="t";document.getElementById("app").append(x);x.click()}',v)
        if p.locator('[data-a=lvl]').count(): a('lvl','Lengkap')
        a('begin')
        for _ in range(80):
            if h()=='Alhamdulillah': break
            p.click('.foot .btn:last-child')
        assert h()=='Alhamdulillah',v; flows+=1
    print('flows finished offline:',flows+1)
    a('go','beranda'); assert back() is None and phone()['min']==1; a('go','harian'); back(); a('atur')
    assert 'terlambat 4 menit' in p.inner_text('#app'); p.screenshot(path='/tmp/s-log.png',full_page=True)
    a('checkcontent'); p.wait_for_timeout(300); assert 'Belum bisa memeriksa' in p.inner_text('#app')
    # content updates
    c.set_offline(False)
    publish(serial+1,'2026-12-30',lambda q:q['texts']['istighfar'].update(ar=''))
    a('checkcontent'); p.wait_for_timeout(400); assert 'ditolak' in p.inner_text('#app')
    publish(serial+1,'2026-12-30',lambda q:q['texts']['istighfar'].update(arti='KATA BARU'))
    a('checkcontent'); p.wait_for_timeout(400); assert 'diperbarui ke versi 2026-12-30' in p.inner_text('#app')
    c.set_offline(False); p.reload(); p.wait_for_timeout(400); a('atur'); assert 'versi 2026-12-30' in p.inner_text('#app')
    # arrives while reading: waits
    back(); a('open'); a('begin'); t=p.inner_text('#app'); publish(serial+2,'2026-12-31'); p.evaluate('__phone.listeners.resume()'); p.clock.run_for(3700000); p.evaluate('__phone.listeners.resume()'); p.wait_for_timeout(500); assert h() in t and p.locator('.flow').count()==1
    p.reload(); p.wait_for_timeout(400); a('atur'); assert 'versi 2026-12-31' in p.inner_text('#app')
    # moved city: asks, respects no, flight mode keeps the city
    p.evaluate('__phone.loc="granted";__phone.at=[-6.92,107.61]'); a('city'); a('locate'); p.wait_for_selector('.sheet'); p.click('#layer [data-a=usecity] >> nth=0'); p.wait_for_timeout(200); assert 'Bandung' in p.inner_text('#app')
    p.evaluate('__phone.at=null'); p.clock.run_for(3700000); p.evaluate('__phone.listeners.resume()'); p.wait_for_timeout(300); assert p.locator('.sheet').count()==0
    p.evaluate('__phone.at=[-7.26,112.75]'); p.clock.run_for(3700000); p.evaluate('__phone.listeners.resume()'); p.wait_for_selector('.sheet'); assert 'kota lain' in p.inner_text('.sheet'); p.wait_for_timeout(200); p.screenshot(path='/tmp/s-moved.png'); L('keepcity'); assert 'Bandung' in p.inner_text('#app')
    p.clock.run_for(3700000); p.evaluate('__phone.listeners.resume()'); p.wait_for_timeout(300); assert p.locator('.sheet').count()==0
    # legal texts inside the app, notes through the share sheet
    for v in ('privasi','ketentuan'): a('legal',v); p.wait_for_selector('.legal'); p.screenshot(path=f'/tmp/s-{v}.png'); back()
    a('note'); p.fill('#isi','tes'); L('savenote'); a('note'); p.click('#layer [data-a=copy]'); p.wait_for_timeout(100); assert 'tes' in phone()['shared'] and 'Catatan pengingat' in phone()['shared']; back()
    # permission refused; wipe
    p.evaluate('__phone.granted="denied"'); a('remind'); a('remind'); p.wait_for_timeout(200); assert 'Izin notifikasi belum aktif' in p.inner_text('#app')
    a('wipe'); a('wipe'); p.wait_for_timeout(200); assert phone()['scheduled']==[] and 'Doa yang tepat' in h()
    # safe areas and narrow phones
    p.evaluate('document.documentElement.style.setProperty("--safe-area-inset-top","32px");document.documentElement.style.setProperty("--safe-area-inset-bottom","24px")')
    a('onb','bacaan');a('onb','kota');a('pickcity','Kota Bandung');a('finishonb'); p.wait_for_timeout(300); p.evaluate('document.fonts.ready'); p.screenshot(path='/tmp/s-home.png')
    for w in (320,360,390):
        p.set_viewport_size({'width':w,'height':760})
        for v in ('beranda','harian','doa'): a('go',v); assert p.evaluate('document.documentElement.scrollWidth')<=w,(w,v)
        a('go','beranda'); a('atur'); assert p.evaluate('document.documentElement.scrollWidth')<=w,(w,'atur'); back()
    p.set_viewport_size({'width':390,'height':844}); a('open'); a('begin'); p.wait_for_timeout(200); p.screenshot(path='/tmp/s-step.png')
    # iPhone: own wording, a sound, and a swipe from the left edge goes back (never from the middle, never up or down)
    p.close(); p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e))); p.goto(url+'?hp=ios'); p.wait_for_selector('.page')
    if 'Doa yang tepat' in h(): a('onb','bacaan');a('onb','kota');a('pickcity','Kota Bandung');a('finishonb')
    swipe=lambda x,to,dy=0: p.evaluate('''([x,to,dy])=>{const e=document.getElementById('app'),t=(X,Y)=>new Touch({identifier:1,target:e,clientX:X,clientY:Y}),f=(n,q,l)=>e.dispatchEvent(new TouchEvent(n,{bubbles:true,touches:l,changedTouches:[q]}));const s=t(x,400),z=t(to,400+dy);f('touchstart',s,[s]);f('touchend',z,[])}''',[x,to,dy])
    a('atur'); w=p.inner_text('#app'); p.evaluate('__phone.granted="granted"')
    if p.get_attribute('[data-a=remind]','aria-checked')=='false': a('remind')
    p.wait_for_timeout(300); w=p.inner_text('#app'); assert 'pengaturan iPhone' in w and 'Xiaomi' not in w and 'info aplikasi' not in w
    s=phone()['scheduled']; assert 0<len(s)<=63 and all(x['sound']=='default' for x in s)
    swipe(200,390); swipe(5,40); swipe(5,200,300); assert h()=='Pengaturan'
    a('legal','privasi'); p.wait_for_selector('.legal'); swipe(5,200); assert p.locator('.sheet').count()==0 and h()=='Pengaturan'
    swipe(5,200); assert 'Pengaturan' not in h(); print('iphone reminders waiting:',len(s))
    b.close()
print('outside requests:',ext); print('errors:',[e for e in errs if 'ERR_INTERNET_DISCONNECTED' not in e and 'Failed to load resource' not in e])

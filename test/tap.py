# A redraw must never swallow a tap. The finger goes down, the app wants to draw again at that moment, the finger goes up:
# the tap must work, and the clock must be right afterwards. Run: python3 test/tap.py [folder of a finished build]
import json, os, sys, subprocess, threading, http.server, functools, hashlib, re
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WIB=timezone(timedelta(hours=7)); bad=[]; done=0; pub={}; held=[]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
def serve(d):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=d)); threading.Thread(target=s.serve_forever,daemon=True).start(); return s.server_port
www=sys.argv[1] if len(sys.argv)>1 else 'www-test'
if len(sys.argv)<2: subprocess.run(['node','scripts/build.mjs','--fake'],check=True,stdout=subprocess.DEVNULL,env={**os.environ,'CONTENT_BASE':'http://127.0.0.1:9/content/'})
port=serve(www); pack=json.load(open('web/content.json')); chrome=next((p for p in ('/usr/bin/google-chrome','/opt/pw-browsers/chromium') if os.path.exists(p)),None)
def check(name,ok,info=''):
    global done; done+=1; print('ok  ' if ok else 'FAIL',name,info if not ok else '')
    if not ok: bad.append(name)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=chrome)
    class Phone:
        """A phone on Beranda, just started at that time. Time only moves with run()."""
        def __init__(s,at,touch=True,manifest=None):
            c=b.new_context(viewport={'width':390,'height':844},has_touch=touch,is_mobile=touch,timezone_id='Asia/Jakarta',locale='id-ID'); s.p=p=c.new_page(); p.set_default_timeout(5000)
            s.errs=[]; p.on('pageerror',lambda e:s.errs.append(str(e))); s.touch=touch; s.cdp=c.new_cdp_session(p); s.gate=[]
            p.route('**/content/**',lambda r: s.gate.append(r) if manifest and 'manifest' in r.request.url else r.fulfill(body=manifest or '',content_type='application/json',headers={'Access-Control-Allow-Origin':'*'}) if manifest else r.abort())
            p.add_init_script('if(!localStorage.getItem("doa-uji-1"))localStorage.setItem("doa-uji-1",JSON.stringify({onboarded:true,started:true,city:"Kota Bandung"}))')
            t=datetime.fromisoformat(at).replace(tzinfo=WIB); p.clock.install(time=t-timedelta(seconds=1)); p.clock.pause_at(t)
            p.goto(f'http://127.0.0.1:{port}/'); p.wait_for_selector('#count'); p.wait_for_timeout(150)
        def run(s,ms): s.p.clock.run_for(ms) # the app looks at the clock every 5 seconds
        def box(s,sel):
            q=s.p.locator(sel).first; q.scroll_into_view_if_needed(); s.p.wait_for_timeout(60); r=q.bounding_box(); return r['x']+r['width']/2,r['y']+min(r['height']/2,20)
        def down(s,sel=None,at=None):
            x,y=at or s.box(sel)
            if s.touch: s.cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
            else: s.p.mouse.move(x,y); s.p.mouse.down()
        def up(s):
            if s.touch: s.cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
            else: s.p.mouse.up()
            s.p.wait_for_timeout(120)
        def mark(s): s.p.evaluate('document.querySelector("#app").firstElementChild.dataset.old=1')
        def redrawn(s): return s.p.evaluate('!document.querySelector("#app").firstElementChild.dataset.old')
        def clock(s):
            """Compares what Beranda shows with the time now: the clock itself, and the countdown to the next time."""
            now=s.p.evaluate('new Date().getHours()*60+new Date().getMinutes()'); t=s.p.inner_text('#app')
            shown=re.search(r'\d{4} · (\d\d)\.(\d\d)',t); nxt=re.search(r'(\d\d)\.(\d\d)\s*\n?\s*Berikutnya',t); c=s.p.inner_text('#count').split('menuju')[0]
            left=sum(int(n)*(60 if u=='jam' else 1) for n,u in re.findall(r'(\d+) (jam|mnt|menit)',c)); m=lambda r:int(r[1])*60+int(r[2])
            return m(shown)==now and left==(m(nxt)-now)%1440, f'now {now//60:02}.{now%60:02}, shown {shown[0]}, {left} minutes to {nxt[0]!r}'
        def end(s,name): check(name+': no errors',not s.errs,s.errs); s.p.context.close()
    settled=lambda s:s.p.locator('#count').count()==0
    # Chrome lets a finger's tap survive a replaced button, but not a mouse's; phones differ. So the button itself must stay.
    # Every button that matters on Beranda, with a finger and with a mouse, at both moments the clock may draw.
    for touch in (True,False):
        how='finger' if touch else 'mouse'
        for sel,name in (('#app [data-a=atur]','Pengaturan'),('nav [data-v=harian]','Harian'),('.nowcard .btn','Mulai')):
            for at,wait,when in (('2026-12-25T09:10:10',4900,'5 seconds after the start'),('2026-12-25T09:10:42',16000,'a new minute')):
                s=Phone(at,touch); x=s.box(sel); s.run(wait); s.mark(); s.down(at=x); s.run(10000); same=not s.redrawn(); s.up()
                check(f'{how}, {name}, {when}: the button stays while it is pressed',same); check(f'{how}, {name}, {when}: the tap works',settled(s)); s.run(6000); s.end(f'{how}, {name}, {when}')
    # Down on the old minute, up on the next, on something that stays on Beranda: first the tap, then the new time.
    s=Phone('2026-12-25T09:10:42'); s.p.evaluate('window.log=[];document.addEventListener("click",()=>log.push(document.querySelector("#app").innerText.match(/\\d{4} · (\\S+)/)[1]))')
    s.run(16000); s.down('.nowcard h2'); s.run(10000); s.mark(); s.up(); check('the tap is handled before the redraw',s.p.evaluate('log')==['09.10'],s.p.evaluate('log')); check('then the clock is right at once',s.redrawn() and s.clock()[0],s.clock()[1]); s.end('order')
    # The finger rests, scrolls or leaves without a tap: nothing waits forever.
    s=Phone('2026-12-25T09:10:42'); s.down('.nowcard h2'); s.run(185000); s.mark(); check('a resting finger keeps the buttons in place',not s.redrawn()); s.up(); s.run(600); check('after a long rest the clock is right',s.clock()[0],s.clock()[1]); s.end('rest')
    s=Phone('2026-12-25T09:10:42'); x,y=s.box('.nowcard h2'); s.down(at=(x,y))
    for d in range(10,130,10): s.cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y-d}]}); s.p.wait_for_timeout(16)
    s.run(20000); s.up(); s.run(5600); check('after scrolling the clock is right',s.clock()[0],s.clock()[1]); s.end('scroll')
    # Something else opens while the finger is down, and its button is gone: the clock still goes on.
    s=Phone('2026-12-25T09:10:42'); s.down('.nowcard h2'); s.p.evaluate('go("harian");go("beranda")'); s.up(); s.run(66000); check('after a lost button the clock goes on',s.clock()[0],s.clock()[1]); s.end('lost button')
    # Nobody touches the phone: every minute, at most 5 seconds late, also past a prayer time and after the phone slept.
    s=Phone('2026-12-25T11:51:30'); wrong=[]
    for i in range(6): s.run(60000); r=s.clock(); wrong+=[] if r[0] else [r[1]]
    check('untouched: right every minute, past Dzuhur',not wrong,wrong); s.mark(); s.p.clock.set_system_time(datetime(2026,12,25,15,40,30,tzinfo=WIB)); s.p.evaluate('document.dispatchEvent(new Event("visibilitychange"))'); check('back after hours: right at once',s.redrawn() and s.clock()[0],s.clock()[1]); s.end('untouched')
    s=Phone('2026-12-25T09:10:10'); s.mark(); s.run(45000); check('no needless redraw within a minute',not s.redrawn()); s.end('needless')
    if os.path.exists(www+'/native.js'): # the phone app's own redraws
        s=Phone('2026-12-25T09:10:10'); s.p.click('#app [data-a=atur]'); s.run(1000); q='#app [data-a=latin]'; was=s.p.get_attribute(q,'aria-checked')
        x=s.box(q); s.mark(); s.down(at=x); s.p.evaluate('__phone.listeners.resume()'); s.p.wait_for_timeout(300); s.run(1000); early=s.redrawn(); s.up()
        check('back in the app, Pengaturan: the tap works',not early and s.p.get_attribute(q,'aria-checked')!=was); s.end('resume')
        new=json.loads(json.dumps(pack)); new['version']='2099-01-01.1'; t=json.dumps(new,ensure_ascii=False)
        s=Phone('2026-12-25T09:10:10',manifest=t); s.run(100); x=s.box('#app [data-a=atur]'); s.mark(); s.down(at=x)
        for r in s.gate: r.fulfill(body=json.dumps({'serial':10**6,'version':new['version'],'file':'new.json','sha256':hashlib.sha256(t.encode()).hexdigest()}),content_type='application/json',headers={'Access-Control-Allow-Origin':'*'})
        s.p.wait_for_timeout(700); s.run(1000); early=s.redrawn(); s.up()
        check('new texts arrive: the tap works',len(s.gate)==1 and not early and settled(s),(len(s.gate),early)); s.run(1000); check('and the new texts are in use',new['version'] in s.p.inner_text('#app')); s.end('new texts')
    b.close()
print(f'{done} checks, {len(bad)} failed'); sys.exit(bool(bad))

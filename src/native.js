// Everything the phone app adds to the web test app: content updates, the reminder, the back button.
// The web files in web/ stay as they are; scripts/build.mjs connects them to this file.
// RELEASE and CONTACT are filled in by the build. A release has no trial reminder and keeps no log of reminders.
import { Capacitor, registerPlugin, SystemBars } from '@capacitor/core';
import { App } from '@capacitor/app';
import { LocalNotifications as LN } from '@capacitor/local-notifications';
import { Geolocation } from '@capacitor/geolocation';
import { Share } from '@capacitor/share';
import { nearest, moved } from './location.js';
import { contentStore } from './update.js';
import { pause, PAUSED, LOGKEY } from './pause.js';
import { planPagi, planMalam, FIRST_ID, NIGHT_ID, NIGHT_AT, TEST_ID } from './plan.js';

const ReminderLog = registerPlugin('ReminderLog'); // our own small native part, one for Android and one for iPhone
const IOS = Capacitor.getPlatform() === 'ios', SETTINGS = IOS ? 'pengaturan iPhone' : 'info aplikasi';
const CHANNEL = 'pengingat', HOUR = 3600000, MIN = 60000;
const AFTER = [15, 30, 45];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const quiet = p => Promise.resolve(p).catch(() => null);

let app, P, store, permission = 'prompt', status = '', checked = 0, sig = '', wasAbroad = null, timer, queue = Promise.resolve(), pendingOpen = false;

/* ---------- content ---------- */
const sha256 = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
async function content() {
  const get = async f => (await fetch(f)).json();
  const [pack, release, config] = await Promise.all([get('content.json'), get('release.json'), get('config.json')]);
  store = contentStore({ storage: localStorage, fetch: (...a) => fetch(...a), sha256, bundled: { pack, release }, base: config.contentBase });
  return store.active();
}
async function update(byHand) {
  if (!byHand && Date.now() - checked < HOUR) return;
  checked = Date.now();
  if (byHand) { status = 'Memeriksa…'; app.redraw(); }
  const r = await store.check();
  if (r.status === 'updated') {
    const now = app.setContent(r.pack);
    if (now) reschedule(); // the pack may bring the announced date of Ramadan
    status = now ? `Isi diperbarui ke versi ${r.version}.` : `Versi ${r.version} siap, dipakai saat aplikasi dibuka lagi.`;
  } else status = { current: 'Isi sudah yang terbaru.', offline: 'Belum bisa memeriksa. Isi yang ada tetap dipakai.', rejected: `Pembaruan ditolak (${r.why}). Isi yang ada tetap dipakai.`, off: 'Alamat pembaruan belum dipasang di versi ini.' }[r.status];
  if (byHand) app.redraw();
}

/* ---------- reminder ---------- */
const readLog = () => { try { return Object.assign({ plan: {}, arrived: {} }, JSON.parse(localStorage.getItem(LOGKEY) || '{}')); } catch { return { plan: {}, arrived: {} }; } };
const writeLog = l => { try { localStorage.setItem(LOGKEY, JSON.stringify(l)); } catch {} };
const wanted = () => (P.remind?.on ? { after: AFTER.includes(P.remind.after) ? P.remind.after : 30 } : null);
const wantedNight = () => (P.remindNight?.on ? { at: NIGHT_AT[P.remindNight.at] ? P.remindNight.at : 'tarawih' } : null);

// From the day of departure nothing is planned with an Indonesian city: the app may not be opened before it would ring at night there.
// Opened in Indonesia on a later day, the journey is over and the date no longer counts.
function until() {
  const d = P.umrah && P.berangkat && !diTanahSuci(P.city) ? Date.parse(P.berangkat) : NaN, tz = app.city().tz * HOUR;
  return d >= Math.floor((Date.now() + tz) / Engine.DAY) * Engine.DAY ? d - tz : Infinity;
}
// Abroad nothing is planned and what was already planned is taken back; at home everything is planned again.
function reschedule(force) {
  const abroad = !waktuCocok(P.city), end = until(), civil = Math.floor((Date.now() + app.city().tz * HOUR) / Engine.DAY);
  const s = JSON.stringify([abroad, String(end), wanted(), P.city, civil, P.done[civil]?.pagi, wantedNight(), wantedNight() && [app.nights(), P.qadar]]);
  if (!force && s === sig) return queue;
  sig = s;
  return queue = queue.then(async () => {
    if (abroad) return pause(LN);
    const w = wanted(), log = readLog(), now = Date.now();
    const plan = w ? planPagi({ engine: Engine, city: app.city(), now, after: w.after, done: P.done }).filter(x => x.at < end) : [];
    const wn = wantedNight(), nights = wn ? planMalam({ engine: Engine, city: app.city(), now, nights: app.nights(), at: wn.at, done: P.qadar }).filter(x => x.at < end) : [];
    const old = ((await quiet(LN.getPending()))?.notifications || []).filter(n => n.id >= FIRST_ID).map(n => ({ id: n.id }));
    if (old.length) await quiet(LN.cancel({ notifications: old }));
    for (const [id, at] of Object.entries(log.plan)) if (at > now || at < now - (RELEASE ? 0 : 14 * Engine.DAY)) { delete log.plan[id]; delete log.arrived[id]; }
    if (plan.length + nights.length && await allowed()) {
      try {
        await LN.schedule({ notifications: plan.map(x => note(x.id, x.at, 'Waktunya dzikir pagi', `Sampai matahari terbit pukul ${app.hm(x.terbit)}. Pelan saja, sebisanya.`)).concat(nights.map(x => note(x.id, x.at, `Malam ke-${x.n}${x.n % 2 ? ' · malam ganjil' : ''}`, `Doa malam ini: ${x.fokus}.`, 'malam'))) });
        [...plan, ...nights].forEach(x => { log.plan[x.id] = x.at; });
      } catch { sig = ''; }
    }
    writeLog(log);
    if (sig) try { localStorage.removeItem(PAUSED); } catch {}
  }).catch(() => { sig = ''; });
}
// isExactNotification false: a few minutes late is fine, and no special alarm permission is needed.
const note = (id, at, title, body, open = 'pagi') => ({ id, title, body, channelId: CHANNEL, isExactNotification: false, autoCancel: false, schedule: { at: new Date(at), allowWhileIdle: true }, ...(IOS && { sound: 'default' }), extra: { open } });
async function allowed() { permission = (await quiet(LN.checkPermissions()))?.display || 'denied'; return permission === 'granted'; }
async function ask() {
  if (!await allowed()) permission = (await quiet(LN.requestPermissions()))?.display || 'denied';
  return permission === 'granted';
}
// The phone tells us when a reminder really appeared; keep that next to the planned time.
async function collect() {
  if (RELEASE) return;
  const got = (await quiet(ReminderLog.arrivals()))?.items || [], log = readLog();
  got.forEach(x => { if (log.plan[x.id] && !log.arrived[x.id]) log.arrived[x.id] = x.at; });
  writeLog(log);
}
function rows() {
  if (RELEASE) return [];
  const log = readLog(), now = Date.now();
  return Object.entries(log.plan).filter(([, at]) => at <= now).sort((a, b) => b[1] - a[1]).map(([id, at]) => {
    const got = log.arrived[id], late = got && Math.max(0, Math.round((got - at) / MIN));
    return `${+id === TEST_ID ? 'Percobaan' : +id >= NIGHT_ID ? 'Sepuluh malam' : 'Dzikir pagi'} · ${app.dayName(at)} · rencana ${app.hm(at)} · ${got ? `muncul ${app.hm(got)} (${late ? `terlambat ${late} menit` : 'tepat waktu'})` : 'kemunculannya tidak tercatat'}`;
  });
}

/* ---------- location: approximate, on the phone, always asks first ---------- */
const zone = () => -new Date().getTimezoneOffset() / 60;
let located = 0;
async function here(ask) {
  let p = (await quiet(Geolocation.checkPermissions()))?.coarseLocation;
  if (p !== 'granted' && ask) p = (await quiet(Geolocation.requestPermissions({ permissions: ['coarseLocation'] })))?.coarseLocation;
  if (p !== 'granted') return { denied: true };
  const g = await quiet(Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 }));
  return g ? { lat: g.coords.latitude, lon: g.coords.longitude } : {};
}
const button = (a, v, text, soft) => `<button class="btn${soft ? ' quiet' : ''}" data-a="${a}" data-v="${esc(v)}">${esc(text)}</button>`;
const line = t => `<p class="s" style="font-size:15px">${esc(t)}</p>`;
const about = n => n.far ? line(`Jaraknya sekitar ${Math.round(n.km)} km darimu, jadi waktunya bisa berbeda beberapa menit. Kalau kamu di luar Indonesia, jangan pakai jadwal ini.`) : '';
function offer(n) { app.sheet('Kota terdekat', line('Kalau tempatmu di dekat perbatasan, pilih yang sesuai alamatmu.') + about(n) + [n.city, ...n.others].map((c, i) => button('usecity', c.name, i ? c.name : `${c.name}, ${c.prov}`, i > 0)).join('') + button('citylist', '', 'Pilih dari daftar', true)); }
// After a trip. Without a position (flight mode, location off) the last city simply stays.
async function checkMoved() {
  if (!P.auto || !P.onboarded || !waktuCocok(P.city) || // then Beranda already asks
     Date.now() - located < HOUR / 2) return;
  located = Date.now();
  const h = await here(false); if (h.lat == null || !app.idle()) return;
  const n = moved(CITIES, h, zone(), P.city, P.notCity); if (!n) return;
  app.sheet('Sepertinya kamu di kota lain', line(`Kamu dekat ${n.city.name}, sedangkan jadwalmu ${P.city}.`) + about(n) + button('usecity', n.city.name, `Pakai jadwal ${n.city.name}`) + button('keepcity', n.city.name, `Tetap ${P.city}`, true) + '<p class="c">Kota tidak pernah diganti tanpa bertanya.</p>');
}

async function share(text) {
  try { await Share.share({ text, dialogTitle: 'Kirim catatan' }); return true; }
  catch (e) { return /cancel/i.test(e?.message || ''); }
}

/* ---------- last ten nights: offered from forty days before, until they are over ---------- */
const nightsAhead = () => { const all = planMalam({ engine: Engine, city: app.city(), now: Date.now(), nights: app.nights(), at: wantedNight()?.at }); return all.length && all[0].at - Date.now() < 40 * Engine.DAY ? all : []; };
function nightSettings() {
  const w = wantedNight(), all = nightsAhead(); if (!all.length) return '';
  const x = all.find(y => !P.qadar?.[y.d] && y.at < until());
  return `<button class="switch" role="switch" aria-checked="${!!w}" data-a="remindnight">Ingatkan sepuluh malam terakhir</button>
    ${w ? `<div class="seg" role="group" aria-label="Waktu pengingat malam">${[['isya', 'Sebelum Isya'], ['tarawih', 'Setelah tarawih']].map(([v, t]) => `<button data-a="remindnightat" data-v="${v}" aria-pressed="${v === w.at}">${t}</button>`).join('')}</div>
      ${!waktuCocok(P.city) ? '' : permission !== 'granted' ? wanted() ? '' : `<p class="note" style="margin:0">Izin notifikasi belum aktif, jadi pengingat belum bisa muncul. Aktifkan lewat ${SETTINGS}.</p><button class="btn quiet" data-a="appinfo" data-v="notifikasi">Buka ${SETTINGS}</button>` : x ? `<p class="s">Berikutnya malam ke-${x.n}: ${app.dayName(x.at)}, sekitar pukul ${app.hm(x.at)}.</p>` : ''}` : '<p class="s">Satu pengingat tiap malam, mulai malam ke-21. Tidak muncul kalau malam itu sudah kamu isi.</p>'}`;
}
// On Beranda only until the reader has chosen once; after that only in Pengaturan.
const nightOffer = () => app && !P.remindNight && waktuCocok(P.city) && nightsAhead().length ? '<button class="btn quiet" data-a="remindnight">Ingatkan aku setiap malam</button>' : '';

/* ---------- settings, drawn inside the app's own Pengaturan ---------- */
function settings(version) {
  const w = wanted(), log = readLog(), next = Object.entries(log.plan).filter(([id, at]) => +id >= FIRST_ID && +id < NIGHT_ID && at > Date.now()).map(x => x[1]).sort()[0], r = rows();
  const abroad = !waktuCocok(P.city), back = diTanahSuci(P.city) && !diLuarIndonesia();
  return `<section class="card"><h3>Pengingat</h3>
    ${abroad && (w || wantedNight()) ? `<p class="note" style="margin:0"><b>Pengingat dijeda.</b> ${diTanahSuci(P.city) ? `Jadwalmu masih ${P.city}, tetapi ponselmu memakai waktu ${back ? 'Indonesia. Pengingat aktif lagi setelah kamu memilih kotamu.' : 'tempat lain.'}` : jamSaudi() ? 'Ponselmu memakai waktu di luar Indonesia. Pengingat aktif lagi setelah kamu memilih Makkah atau Madinah, atau saat kamu membuka aplikasi ini di Indonesia.' : 'Ponselmu memakai waktu di luar Indonesia. Pengingat aktif lagi saat kamu membuka aplikasi ini di Indonesia.'}</p>` : ''}
    <button class="switch" role="switch" aria-checked="${!!w}" data-a="remind">Ingatkan dzikir pagi</button>
    ${w ? `<span class="c">Menit setelah Subuh</span><div class="seg" role="group" aria-label="Menit setelah Subuh">${AFTER.map(n => `<button data-a="remindafter" data-v="${n}" aria-pressed="${n === w.after}">${n} menit</button>`).join('')}</div>${abroad ? '' : `
      ${permission === 'granted' ? `<p class="s">${next ? `Berikutnya ${app.dayName(next)}, sekitar pukul ${app.hm(next)}. ` : ''}${IOS ? 'Kalau mode Fokus atau Jangan Ganggu menyala, pengingat masuk tanpa suara.' : 'Bisa terlambat beberapa menit, tergantung pengaturan baterai ponselmu.'}</p>` : `<p class="note" style="margin:0">Izin notifikasi belum aktif, jadi pengingat belum bisa muncul. Aktifkan lewat ${SETTINGS}.</p>`}
      <p class="s">${IOS ? 'Kalau pengingat tidak muncul, buka pengaturan iPhone, ketuk Notifikasi, lalu nyalakan izinnya.' : 'Kalau pengingat tidak muncul, buka info aplikasi. Di Xiaomi, Oppo, atau Vivo, izinkan mulai otomatis dan lepaskan batas baterai.'}</p>
      <button class="btn quiet" data-a="appinfo" data-v="notifikasi">Buka ${SETTINGS}</button>
      ${RELEASE ? '' : '<button class="btn quiet" data-a="remindtest">Coba, muncul 1 menit lagi</button>'}`}` : '<p class="s">Satu pengingat lembut setiap pagi. Tidak muncul kalau dzikir pagi hari itu sudah selesai.</p>'}
    ${nightSettings()}
    ${!RELEASE && r.length ? `<h3>Catatan pengingat</h3><ul class="col">${r.map(x => `<li class="s">${esc(x)}</li>`).join('')}</ul><button class="link" data-a="copylog">Kirim catatan pengingat</button>` : ''}</section>
    <section class="card"><h3>Isi doa</h3><p class="s">Perbaikan teks bisa masuk tanpa memasang ulang aplikasi. Isi sekarang versi ${esc(version)}.</p><button class="btn quiet" data-a="checkcontent">Periksa pembaruan isi</button>${status ? `<p class="s" role="status">${esc(status)}</p>` : ''}</section>
    <ul class="card list"><li><button data-a="legal" data-v="privasi"><span>Kebijakan privasi</span></button></li><li><button data-a="legal" data-v="ketentuan"><span>Ketentuan penggunaan</span></button></li></ul>`;
}
const logText = () => { const r = rows(); return !RELEASE && r.length ? `\nCatatan pengingat (${/\(([^)]*)\)/.exec(navigator.userAgent)?.[1] || 'perangkat tidak diketahui'})\n${r.map(x => `- ${x}`).join('\n')}` : ''; };
// "Laporkan kesalahan" in a release: the phone's own email app, already filled in. Nothing is sent by itself.
function report(about, version) {
  const text = [`Bacaan: ${about}`, `Isi versi: ${version}`, '', 'Yang keliru:', ''].join('\r\n');
  location.href = `mailto:${CONTACT}?subject=${encodeURIComponent(`Laporan kesalahan: ${about}`)}&body=${encodeURIComponent(text)}`;
  // Still here after a moment: this phone has no email app that answers. Then at least show the address.
  setTimeout(() => { if (document.hasFocus()) app.sheet('Email belum terbuka', line(`Kirim laporanmu ke ${CONTACT}. Tulis nama bacaannya dan “isi versi ${version}”.`) + button('close', '', 'Tutup')); }, 2500);
}
// Only in test builds.
const testActions = {
  async remindtest() {
    if (!await ask()) return app.redraw();
    const at = Date.now() + MIN, log = readLog();
    await quiet(ReminderLog.forget({ id: TEST_ID }));
    if (!await quiet(LN.schedule({ notifications: [note(TEST_ID, at, 'Percobaan pengingat', 'Kalau ini muncul, pengingatnya bekerja.')] }))) return app.toast('Percobaan belum bisa dijadwalkan');
    log.plan[TEST_ID] = at; delete log.arrived[TEST_ID]; writeLog(log);
    app.toast('Tutup aplikasi dan tunggu sekitar 1 menit');
  },
  async copylog() { if (await share(logText().trim())) return; try { await navigator.clipboard.writeText(logText().trim()); app.toast('Tersalin. Tempel di WhatsApp.'); } catch { app.toast('Belum bisa disalin'); } }
};
const actions = {
  ...(RELEASE ? {} : testActions),
  async remind() {
    if (wanted()) P.remind.on = false;
    else { P.remind = { after: P.remind?.after || 30, on: true }; await ask(); }
    app.save(); await reschedule(true); app.redraw();
  },
  async remindnight() {
    const on = !wantedNight(), here = app.view() === 'beranda';
    P.remindNight = { at: P.remindNight?.at || 'tarawih', on };
    const ok = !on || await ask();
    app.save(); await reschedule(true); app.redraw();
    if (here) app.toast(ok ? 'Pengingat menyala. Waktunya bisa diubah di Pengaturan.' : 'Izin notifikasi belum aktif. Buka Pengaturan.');
  },
  async remindnightat(v) { P.remindNight.at = v; app.save(); await reschedule(true); app.redraw(); },
  async remindafter(v) { P.remind.after = +v; app.save(); await reschedule(true); app.redraw(); },
  appinfo: v => quiet(ReminderLog.openAppInfo(v === 'notifikasi' ? { page: v } : {})),
  checkcontent: () => update(true),
  async locate() {
    app.toast('Mencari kotamu…');
    const h = await here(true); located = Date.now(); document.querySelector('.toast')?.remove(); // or it would cover the answer
    if (h.denied) return app.sheet('Tidak apa-apa, pilih kotamu saja', line(`Izin lokasi belum diberikan. Pilih kota dari daftar, atau nyalakan izinnya nanti di ${SETTINGS}.`) + button('citylist', '', 'Pilih kota sendiri') + button('appinfo', '', `Buka ${SETTINGS}`, true));
    if (h.lat == null) return app.sheet('Lokasi belum terbaca', line('Periksa apakah lokasi ponselmu menyala, lalu coba lagi. Kamu juga bisa memilih kota dari daftar.') + button('citylist', '', 'Pilih kota sendiri'));
    const n = nearest(CITIES, h, zone());
    n ? offer(n) : app.sheet('Kotamu belum ada di daftar', line('Saat ini tersedia kota di Indonesia, serta Makkah dan Madinah. Pilih kota sendiri dari daftar.') + button('citylist', '', 'Pilih kota sendiri'));
  },
  // On a small phone the explanation and the location button leave room for one city only: put the search box and the list on top.
  citylist() {
    app.close(); const box = document.getElementById('cari'); if (!box) return;
    scrollTo(0, scrollY + box.getBoundingClientRect().top - 12 - (parseFloat(getComputedStyle(document.body, '::before').height) || 0));
  },
  usecity(v) { P.auto = true; P.notCity = null; app.useCity(v); },
  keepcity(v) { P.notCity = v; app.save(); app.close(); },
  async legal(v) {
    if (!['privasi', 'ketentuan'].includes(v)) return;
    const t = await (await fetch(v + '.txt')).text(), title = /<h1>(.*?)<\/h1>/.exec(t)[1];
    app.sheet(title, `<div class="legal">${t.replace(/<h1>.*?<\/h1>/, '').replace(/<a [^>]*>(.*?)<\/a>/g, '$1')}</div>`);
  }
};

/* ---------- life of the app ---------- */
async function awake() {
  const abroad = [diLuarIndonesia(), jamSaudi()].join(), other = wasAbroad !== null && wasAbroad !== abroad; wasAbroad = abroad;
  await allowed(); await collect(); await reschedule(); update(); checkMoved(); if (app.view() === 'atur' || other && app.view() === 'beranda') app.redraw();
}
// "buka": a reminder that was tapped on the umrah page (src/umrah-native.js), which then went to Beranda.
const fromUmrah = () => { try { const o = sessionStorage.getItem('buka'); sessionStorage.removeItem('buka'); return o; } catch { return null; } };
function openFrom(e) { const o = e?.notification?.extra?.open || 'pagi'; if (!app) pendingOpen = o; else if (o === 'malam') app.openMalam(); else app.openPagi(); }
const bars = () => quiet(SystemBars.setStyle({ style: document.documentElement.dataset.sky === 'malam' ? 'DARK' : 'LIGHT' }));

quiet(LN.addListener('localNotificationActionPerformed', openFrom));
quiet(LN.createChannel({ id: CHANNEL, name: 'Pengingat dzikir', description: 'Pengingat dzikir pagi dan sepuluh malam terakhir', importance: 3, visibility: 1 }));
quiet(App.addListener('backButton', () => { if (!app || !app.back()) quiet(App.minimizeApp()); }));
// An iPhone has no back button: a swipe from the left edge does the same.
if (IOS) {
  let from = null;
  addEventListener('touchstart', e => { const t = e.touches[0]; from = e.touches.length === 1 && t.clientX < 24 ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
  addEventListener('touchcancel', () => { from = null; }, { passive: true });
  addEventListener('touchend', e => { const t = e.changedTouches[0]; if (app && from && t.clientX - from.x > 70 && Math.abs(t.clientY - from.y) < 60) app.back(); from = null; }, { passive: true });
}
addEventListener('scroll', () => document.documentElement.toggleAttribute('data-scrolled', scrollY > 8), { passive: true });
// Searching for a city: hide the explanation, so the keyboard does not cover the box. It comes back only after a tap is handled.
addEventListener('focusin', e => { if (e.target.id === 'cari') e.target.closest('.page').classList.add('search'); });
addEventListener('focusout', e => { const t = e.target; if (t.id === 'cari') setTimeout(() => { if (!t.value && document.activeElement !== t) t.closest('.page')?.classList.remove('search'); }, 400); });
quiet(App.addListener('resume', () => { if (app) awake(); }));
new MutationObserver(bars).observe(document.documentElement, { attributes: true, attributeFilter: ['data-sky'] });

window.Native = {
  content, settings, nightOffer, logText, share, actions, ...(RELEASE && { report }),
  locateButton: '<button class="btn quiet" data-a="locate">Pakai lokasi saya</button><p class="c" style="margin-top:-8px">Hanya lokasi perkiraan, dipakai di ponselmu untuk mencari kota terdekat.</p>',
  attach(api) { app = api; P = api.prefs(); awake(); pendingOpen ||= fromUmrah(); if (pendingOpen) { const open = pendingOpen; pendingOpen = false; openFrom({ notification: { extra: { open } } }); } },
  changed(prefs) { P = prefs; if (app) { clearTimeout(timer); timer = setTimeout(() => reschedule(), 600); } },
  wipe(prefs) { P = prefs; try { localStorage.removeItem(LOGKEY); } catch {} quiet(ReminderLog.forget({})); quiet(LN.cancel({ notifications: [{ id: TEST_ID }] })); if (app) reschedule(true); }
};

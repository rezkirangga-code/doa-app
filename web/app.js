// Test app. Content comes only from content.json; correcting a text there corrects it on every screen.
{
const app = document.getElementById('app'), layer = document.getElementById('layer'), say = document.getElementById('say');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { MIN, DAY } = Engine;
let C; // content pack

/* ---------- state, kept on this device only ---------- */
const clone = x => JSON.parse(JSON.stringify(x));
const KEY = 'doa-uji-1';
const FRESH = { onboarded: false, latin: true, ar: 'sedang', level: 'Ringkas', city: 'Jakarta Selatan', topics: [], done: {}, resume: null, notes: [], started: false };
// A city saved before the full list came ("Bogor") moves to its new name ("Kota Bogor").
const knownCity = n => [n, 'Kota ' + n, FRESH.city].find(x => CITIES.some(c => c.name === x));
const load = () => { let p; try { p = Object.assign(clone(FRESH), JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { p = clone(FRESH); } p.city = knownCity(p.city); return p; };
let P = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch {} };
let V = { view: 'beranda', shift: 0 }; // what is on screen
const now = () => Date.now() + V.shift;
const city = () => CITIES.find(c => c.name === P.city) || CITIES.find(c => c.name === FRESH.city);
// The way back: the last Indonesian city is remembered as soon as Makkah or Madinah is chosen, in whatever way.
const setCity = v => { if (P.onboarded && diTanahSuci(v) && !diTanahSuci(P.city)) P.home = P.city; P.city = v; delete P.homeAsked; };
const M = () => Engine.moment(city(), now());

/* ---------- words and small parts ---------- */
const NAME = { subuh: 'Subuh', terbit: 'Terbit', dhuha: 'Dhuha', dzuhur: 'Dzuhur', ashar: 'Ashar', maghrib: 'Maghrib', isya: 'Isya', tengah: 'Tengah malam', sepertiga: '1/3 malam', imsak: 'Imsak', batasMakan: 'batas makan' };
const PRAYERS = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];
const local = t => new Date(t + city().tz * 3600000);
const hm = t => local(t).toISOString().slice(11, 16).replace(':', '.');
const date = t => local(t).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const left = ms => { const m = Math.max(1, Math.ceil(ms / MIN)), h = Math.floor(m / 60); return h ? `${h} jam${m % 60 ? ` ${m % 60} mnt` : ''}` : `${m} menit`; };
const I = (d, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICO = { back: 'M15 6l-6 6 6 6', close: 'M6 6l12 12M18 6L6 18', go: 'M5 12h14M13 6l6 6-6 6', pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', book: 'M4 5.5C6.5 4.5 9.5 4.5 12 6c2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5zM12 6v13.5', set: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0M6 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0', pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', home: 'M4 11l8-7 8 7v9H4z', list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', tick: 'M5 12.5l4.5 4.5L19 7.5' };
const SEAL = 'M12 2l2.4 1.8 3-.2.9 2.9 2.4 1.8-1 2.8 1 2.8-2.4 1.8-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.4-1.8 1-2.8-1-2.8 2.4-1.8.9-2.9 3 .2z';
const timeIcon = (k, s = 26) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${TIME_ICONS[k]}</svg>`;
// A report of a Companion (atsar) is not a hadith of the Prophet: a book instead of the seal, and it says so.
const mark18 = p => p.type === 'atsar' ? `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO.book}" fill="none" stroke="var(--sl)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>` : `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="${SEAL}" fill="var(--sl)"/><path d="M8.5 12.2l2.3 2.3 4.7-4.7" fill="none" stroke="var(--tick)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const pill = p => `<span class="pill ${esc(p.type)}">${mark18(p)}<span>${p.type === 'atsar' ? 'Atsar sahabat · ' : ''}<b>${esc(p.grade)}</b>${p.grader ? ` (${esc(p.grader)})` : ''}</span></span>`;
const source = (p, tap = true) => !p ? '' : `<${tap ? 'button class="src" data-a="source"' : 'div class="src"'}>${p.type === 'ulama' ? 'Doa ulama · ' : pill(p)}<${tap ? 'u' : 'span'}>${esc(p.ref)}</${tap ? 'u' : 'span'}></${tap ? 'button' : 'div'}>`;
const round = (a, icon, label) => `<button class="round" data-a="${a}" aria-label="${label}">${I(ICO[icon])}</button>`;
const seg = (label, a, opts, val) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${v === val}">${t}</button>`).join('')}</div>`;
const nav = on => `<nav aria-label="Navigasi utama">${[['beranda', 'Beranda', 'home'], ['harian', 'Harian', 'list'], ['doa', 'Doa', 'heart']].map(([v, t, i]) => `<button data-a="go" data-v="${v}" ${v === on ? 'aria-current="page"' : ''}>${I(ICO[i])}${t}</button>`).join('')}</nav>`;
const SIZES = [['kecil', '<b>ع</b>Kecil'], ['sedang', '<b>ع</b>Sedang'], ['besar', '<b>ع</b>Besar']];
const latinSwitch = () => `<button class="switch" role="switch" aria-checked="${P.latin}" data-a="latin">Tampilkan bacaan Latin</button>`;

/* ---------- Ramadan: only while the pack says so ---------- */
// The dates come from the calendar the reader follows (kalender in the pack; Kemenag unless another is chosen). fast = fasting day. night = night number, only from Maghrib until Subuh.
const NIGHT = ['maghrib', 'isya', 'tengah', 'sepertiga'], FASTING = ['ramsahur', 'puasa', 'berbuka'];
// Imsak already has the margin in it. Never use Subuh here: its extra minute is safe for praying, not for eating.
const eatingLimit = t => t.imsak + 10 * MIN;
const calendars = () => C.kalender || [{ id: 'kemenag', nama: 'Kemenag', ...C.ramadan }], cal = () => calendars().find(k => k.id === P.kalender) || calendars()[0];
const starts = () => Date.parse(cal().awal) / DAY, lastDay = () => cal().akhir ? Date.parse(cal().akhir) / DAY - starts() + 1 : 30; // never longer than 30 days
// The day this night began. The app's own day changes at the last third of the night, the night itself does not.
const nightDay = m => NIGHT.includes(m.cur.k) ? m.cur.d : m.day;
function ramadan(m) {
  if (!C.ramadan) return null;
  const first = starts(), last = lastDay(), fast = m.day - first + 1, night = NIGHT.includes(m.cur.k) ? m.cur.d - first + 2 : 0;
  // On the last day Berbuka stays until Isya; the rest of Ramadan ends at Maghrib.
  const over = night > last;
  if (fast < 1 || fast > last || over && now() >= m.times.isya) return null;
  // Day 30 without an announcement may be 1 Syawal: show no fasting items for it.
  const open = !cal().akhir, unknown = open && fast === 30, skip = P.skip?.day === m.day ? P.skip : null;
  return { fast, night, last, over, unknown, wait: open && (night || fast) === 30, skip, fasting: !unknown && !(skip && now() < skip.until) };
}
function ramadanItems(m) {
  const r = ramadan(m), t = m.times, L = {}; if (!r) return L;
  const item = (id, w, open, x) => ({ id, t: C.flows[id].name, s: C.flows[id].desc, flow: id, w, open, ...x });
  if (r.fasting) {
    const end = eatingLimit(t);
    L.ramsahur = item('ramsahur', [m.nightStart, end], [m.nightStart, end], { when: `Imsak ${hm(t.imsak)} · batas makan ${hm(end)}` });
    L.puasa = item('puasa', [t.subuh, t.maghrib], [t.subuh, t.maghrib], { when: 'Subuh sampai Maghrib', calm: 1 });
    L.berbuka = item('berbuka', [t.maghrib - 10 * MIN, t.isya], [t.ashar, t.isya], { when: `Maghrib ${hm(t.maghrib)}` });
  }
  const d = nightDay(m), n = d - starts() + 2;
  if (n >= 21 && n <= r.last) { const w = [Engine.milestones(city(), d).isya, Engine.milestones(city(), d + 1).subuh]; L.qadar = item('qadar', w, w, { t: 'Mencari Lailatul Qadar', s: tonight(d) ? `Doa malam ini: ${lc(tonight(d).fokus)}` : C.flows.qadar.desc, when: `Malam ke-${n}${n % 2 ? ' · malam ganjil' : ''}`, d }); }
  return L;
}
// Last ten nights: the reader picks how much for each night; every choice counts as the same night.
const QADAR = { ringan: 'qadar', sedang: 'qadarsedang', penuh: 'qadarpenuh', dzikir: 'qadardzikir' }, isQ = f => /^qadar/.test(f || '');
const nightNo = d => d - starts() + 2, tonight = d => (C.malam || []).find(x => x.n === nightNo(d));
const lc = x => x.charAt(0).toLowerCase() + x.slice(1);
// A screen with "malam" takes tonight's du'a. The night is the one the flow was started in.
const scr = () => { const s = C.flows[V.flow].screens[V.idx], n = s.malam && tonight(V.qd ?? nightDay(M())); return n ? { ...s, title: `${s.title}: ${lc(n.fokus)}`, text: n.text, pill: n.pill, sheet: n.sheet } : s; };
const STAR = '<svg width="9" height="9" viewBox="-4 -4 8 8" aria-hidden="true"><path d="M0-3.2L.9-.9L3.2 0L.9.9L0 3.2L-.9.9L-3.2 0L-.9-.9Z" fill="currentColor"/></svg>';
function nights(r, n, head) {
  const lit = k => P.qadar?.[starts() + k - 2], L = Array.from({ length: r.last - 20 }, (_, i) => 21 + i);
  return `<div class="ten" role="img" aria-label="${head}Malam yang sudah kamu isi: ${L.filter(lit).join(', ') || 'belum ada'}.">${L.map(k => `<i class="${lit(k) ? 'lit' : ''} ${n === k ? 'tonight' : ''}">${k % 2 ? STAR : ''}${k}</i>`).join('')}</div>`;
}
// For the reminder of the phone app. Night 30 only once it is announced: that evening may already be 1 Syawal.
const nightList = () => !C.ramadan || !C.malam ? [] : C.malam.filter(x => x.n <= (cal().akhir ? lastDay() : 29)).map(x => ({ d: starts() + x.n - 2, n: x.n, fokus: lc(x.fokus) }));
function nightCard(m) {
  const r = ramadan(m), d = nightDay(m), n = nightNo(d); if (!r || !C.malam || n < 19 || n > r.last) return '';
  const dark = n >= 21 && now() >= Engine.milestones(city(), d).maghrib, f = tonight(d);
  const head = n < 21 ? `${21 - n} hari lagi` : dark ? `Malam ke-${n}${n % 2 ? ' · malam ganjil' : ''}` : `Nanti malam: malam ke-${n}${n % 2 ? ' · malam ganjil' : ''}`;
  return `<section class="card malam10"><span class="row"><h3>Sepuluh malam terakhir</h3></span><span class="l" style="font-size:14px">${head}</span>
    ${nights(r, n, head + '. ')}
    <p class="s">${f ? `Doa malam ini: ${esc(lc(f.fokus))}. ` : ''}Bintang menandai malam ganjil. Tidak ada malam yang dipastikan.</p>
    ${n < 21 || !dark && n === 21 ? `<button class="btn quiet" data-a="open" data-v="siapqadar">Bersiap dulu · ± 3 menit</button>` : ''}${window.Native?.nightOffer?.() || ''}</section>`;
}
/* ---------- Idulfitri, by the same calendar ---------- */
// 1 Syawal is the day after the last fasting day; without an announcement that is day 31, for a Ramadan is never longer than 30 days.
// A night belongs to the day after it, a day to itself.
const EID = ['zakatfitrah', 'takbiran', 'pagiid', 'syawal'];
const eid = () => starts() + lastDay(), hijriDay = m => NIGHT.includes(m.cur.k) ? m.cur.d + 1 : m.day;
function eidItems(m) {
  const L = {}; if (!C.ramadan || !C.flows.takbiran) return L;
  const e = eid(), d = hijriDay(m), T = k => Engine.milestones(city(), k), dzuhur = T(e).dzuhur;
  const item = (id, from, to, x) => { L[id] = { id, t: C.flows[id].name, s: C.flows[id].desc, flow: id, w: [from, to], open: [from, to], ...x }; };
  if (d >= starts() + 20 && d <= e) item('zakatfitrah', T(starts() + 19).maghrib, dzuhur, { did: P.zakat === starts() });
  if (nightDay(m) === e - 1 || m.day === e) item('takbiran', T(e - 1).maghrib, T(e).subuh, { when: 'Malam Idulfitri, sampai Subuh', did: !!P.done[e]?.takbiran, d: e });
  if (m.day === e) item('pagiid', T(e).subuh, dzuhur, { when: 'Sebelum dan sesudah shalat Id', did: !!P.done[e]?.pagiid });
  if (d > e && d <= e + 28) item('syawal', T(e).maghrib, T(e + 28).maghrib); // 29 days: a longer month would need its own announcement
  return L;
}
// On the morning of Id the Prophet prayed nothing else before or after shalat Id: the times stay as they are and Dhuha stays in Harian, but shalat Dhuha is not suggested until Dzuhur.
const idMorning = m => { const x = eidItems(m).pagiid; return !!x && now() < x.w[1]; };
// Zakat fitrah is no sunnah and has no hour of its own, and Syawal is not counted: both are a card, not a step of the day.
const zakatCard = m => { const x = eidItems(m).zakatfitrah; return !x || now() >= x.w[1] ? '' : `<section class="card"><h3>${esc(x.t)}</h3><p class="s">${x.did ? 'Sudah ditunaikan. Semoga Allah menerimanya.' : esc(x.s)}</p>${x.did ? '' : `<button class="btn quiet" data-a="open" data-v="zakatfitrah">Baca panduannya · ± ${C.flows.zakatfitrah.minutes} menit</button>`}<button class="link" style="margin-bottom:-12px" data-a="zakat">${x.did ? 'Belum? Tampilkan lagi' : 'Sudah kutunaikan'}</button></section>`; };
// On Beranda in the last two days of fasting. While the last day is not announced, day 29 may be it.
const zakatNow = m => m.day >= starts() + (cal()?.akhir ? lastDay() : 29) - 2 && !eidItems(m).zakatfitrah?.did ? zakatCard(m) : '';
const syawalCard = m => { const x = eidItems(m).syawal; return !x ? '' : `<button class="strip" data-a="open" data-v="syawal"><span>${esc(x.t)}<br><span class="c">${esc(x.s)}</span></span>${I(ICO.go, 18)}</button>`; };
const eidLine = m => !eidItems(m).takbiran || hijriDay(m) !== eid() ? '' : `<p class="ram">${m.day === eid() && !NIGHT.includes(m.cur.k) ? 'Idulfitri' : 'Malam Idulfitri'}<span>${cal().pasti ? `Kalender ${esc(cal().nama)}` : `Perkiraan, menurut kalender ${esc(cal().nama)}`}</span></p>`;
// '' = may be opened now; otherwise what to say instead.
function closedNow(o, m = M()) {
  if (EID.includes(o)) { const x = eidItems(m)[o]; return !x ? 'Belum waktunya' : now() < x.open[0] ? `Bisa dibuka mulai pukul ${hm(x.open[0])}` : now() >= x.open[1] ? 'Waktunya sudah lewat' : ''; }
  if (isQ(o)) o = 'qadar';
  if (!['tuanrumah', 'qadar', ...FASTING].includes(o)) return '';
  if (!ramadan(m)) return 'Belum waktunya';
  if (o === 'tuanrumah') return '';
  if (o === 'ramsahur' && now() >= eatingLimit(m.times) && now() < m.times.maghrib) return now() < m.times.subuh ? LIMIT : DAWN;
  const x = ramadanItems(m)[o]; if (!x) return 'Belum waktunya';
  return now() < x.open[0] ? `Bisa dibuka mulai pukul ${hm(x.open[0])}` : now() >= x.open[1] ? 'Waktunya sudah lewat' : '';
}
// The eating limit comes a few minutes before the Subuh the app shows; until then it does not say that Subuh is in.
const LIMIT = 'Batas makan sudah lewat. Selamat berpuasa.', DAWN = 'Subuh sudah masuk. Selamat berpuasa.', sahurOver = t => t === LIMIT || t === DAWN;
// Sahur closes by itself when the eating limit passes.
function endSahur() { const t = closedNow('ramsahur'); P.resume = null; save(); go('beranda'); sheet('Sahur', `<p>${t}</p><button class="btn" data-a="close">Tutup</button>`); }

/* ---------- the day ---------- */
// flow: which guided steps an item opens. "soon": its page is not ready, so the app shows no claim for it.
function harian(m) {
  const t = m.times, end = Engine.milestones(city(), m.day).sepertiga, d = P.done[m.day] || {};
  const p = PRAYERS.filter(k => t[k] <= now()).pop(), R = ramadanItems(m), E = eidItems(m), late = m.cur.k === 'sepertiga';
  const takbir = E.takbiran && now() < E.takbiran.w[1] ? [E.takbiran] : [], qadar = R.qadar ? [R.qadar] : takbir; // the nights of Ramadan, then the night of Id
  const L = [
    ...(late ? qadar : []),
    { id: 'tahajud', t: 'Tahajud & witir', w: [m.nightStart, t.subuh], when: 'Sepertiga malam terakhir', s: 'Shalat malam, witir, lalu doamu', flow: 'tahajud' },
    { id: 'sahur', t: 'Istighfar waktu sahur', w: [m.nightStart, t.subuh], when: 'Menjelang Subuh', s: 'Istighfar, lalu dua doa ampunan', flow: 'sahur' },
    ...(R.ramsahur ? [R.ramsahur] : []),
    ...(E.pagiid && (E.pagiid.did || now() < E.pagiid.w[1]) ? [E.pagiid] : []),
    { id: 'fajar', t: '2 rakaat sebelum Subuh', w: [t.subuh, t.terbit], when: 'Sebelum shalat Subuh', flow: 'fajar' },
    { id: 'shalat', t: 'Dzikir setelah shalat', w: [t.subuh, end], when: p ? `Setelah shalat fardhu · sekarang ${NAME[p]}` : 'Setelah shalat fardhu', s: 'Istighfar, Ayat Kursi, tasbih', flow: 'h04' },
    { id: 'pagi', t: 'Dzikir pagi', w: [t.subuh, t.terbit], s: 'Termasuk Sayyidul Istighfar', flow: 'pagi' },
    ...(R.puasa ? [R.puasa] : []),
    { id: 'dhuha', t: 'Shalat Dhuha', w: [t.dhuha, t.dhuhaEnd], s: 'Shalat, lalu istighfar 100×', flow: 'dhuha' },
    { id: 'rawatib', t: 'Shalat rawatib', w: [t.dzuhur, end], when: 'Bersama shalat fardhu', s: '12 rakaat, bertahap sepanjang hari', flow: 'rawatib', calm: 1 },
    { id: 'petang', t: 'Dzikir petang', w: [t.ashar, t.maghrib], s: 'Sebelum matahari terbenam', flow: 'petang' },
    ...(m.friday ? [{ id: 'jumat', t: 'Doa hari Jumat', w: [t.maghrib - 60 * MIN, t.maghrib], when: 'Menjelang Maghrib', s: 'Saat terakhir setelah Ashar', flow: 'jumat' }] : []),
    ...(R.berbuka ? [R.berbuka] : []),
    ...(late ? [] : qadar),
    { id: 'iqamah', t: 'Doa antara adzan & iqamah', w: [t.subuh, end], when: 'Setiap shalat', s: 'Doa yang tidak ditolak', flow: 'iqamah', calm: 1 },
    { id: 'tidur', t: 'Sebelum tidur', w: [t.isya, end], s: 'Ayat Kursi, 3 Qul, takbir, tahmid, tasbih', flow: 'tidur', when: 'Setelah Isya, sampai tidur' }
  ];
  for (const x of L) {
    x.when ||= `${hm(x.w[0])}–${hm(x.w[1])}`;
    const did = x.id === 'qadar' ? P.qadar?.[x.d] : 'did' in x ? x.did : d[x.id];
    x.did = x.id === 'shalat' ? !!(did && did.length) : !!did;
    if (x.id === 'shalat' && did && did.length) x.s = `Sudah: ${did.map(k => NAME[k]).join(', ')}`;
    const doneNow = x.id === 'shalat' ? !!(did && p && did.includes(p)) : x.did;
    x.st = doneNow ? 'done' : now() < x.w[0] ? 'later' : now() < x.w[1] ? 'now' : 'missed';
  }
  return L;
}
function mark(id, on = true) {
  const m = M(), d = P.done[m.day] ||= {};
  // By the night, not by the app's day: that one changes at the last third of the same night.
  if (id === 'qadar') { const q = V.view === 'langkah' && V.qd || nightDay(m); P.qadar = on ? { ...P.qadar, [q]: 1 } : { ...P.qadar, [q]: 0 }; for (const k of Object.keys(P.qadar)) if (k < q - 12) delete P.qadar[k]; }
  else if (id === 'shalat') { const p = V.prayer || PRAYERS.filter(k => m.times[k] <= now()).pop() || 'subuh'; const a = d.shalat || []; d.shalat = on ? [...new Set([...a, p])] : a.filter(x => x !== p); }
  else (EID.includes(id) ? P.done[eid()] ||= {} : d)[id] = on ? 1 : 0; // the night of Id begins on the day before
  for (const k of Object.keys(P.done)) if (k < m.day - 7) delete P.done[k];
  save();
}
// The one thing to do now.
const FLOWINFO = {
  pagi: { t: 'Dzikir pagi', time: 'waktu dzikir pagi', cta: 'Mulai dzikir pagi', ref: ['pr', 4], q: null },
  petang: { t: 'Dzikir petang', time: 'waktu dzikir petang', cta: 'Mulai dzikir petang', ref: ['er', 0] },
  h04: { t: 'Dzikir setelah shalat', cta: 'Mulai dzikir', ref: ['h04r', 2] },
  dhuha: { t: 'Shalat Dhuha', time: 'waktu Dhuha', cta: 'Mulai Dhuha', ref: ['dhuha', 0] },
  tidur: { t: 'Sebelum tidur', time: 'menutup hari', cta: 'Mulai', ref: ['tidur', 0] },
  tahajud: { t: 'Tahajud & witir', time: 'sepertiga malam terakhir', cta: 'Mulai', ref: ['tahajud', 0], q: '“Siapa yang meminta kepada-Ku, Aku beri. Siapa yang memohon ampun kepada-Ku, Aku ampuni.”' },
  sahur: { t: 'Istighfar waktu sahur', time: 'akhir malam', cta: 'Mulai istighfar', ref: ['sahur', 0] },
  fajar: { t: '2 rakaat sebelum Subuh', time: 'sebelum shalat Subuh', cta: 'Mulai', ref: ['fajar', 0] },
  jumat: { t: 'Doa hari Jumat', time: 'saat terakhir setelah Ashar', cta: 'Mulai berdoa', ref: ['jumat', 0], q: '“…Maka carilah ia di saat terakhir setelah Ashar.”' },
  ramsahur: { t: 'Sahur', cta: 'Mulai', ref: ['ramsahur', 0] },
  berbuka: { t: 'Berbuka', cta: 'Mulai', ref: ['berbuka', 0] },
  qadar: { t: 'Mencari Lailatul Qadar', cta: 'Mulai', ref: ['qadar', 0] },
  takbiran: { t: 'Takbir Idulfitri', time: 'malam Idulfitri', cta: 'Mulai takbir', ref: ['takbiran', 0] },
  pagiid: { t: 'Pagi Idulfitri', time: 'hari Idulfitri', cta: 'Mulai', ref: ['pagiid', 1] },
  sendiri: { t: 'Doa dengan bahasamu', cta: 'Mulai berdoa' },
  istikharah: { t: 'Mengambil keputusan', cta: 'Mulai' }
};
const MINUTES = { pr: 5, pl: 13, er: 5, el: 13, h04r: 3, h04l: 7, h04l7: 7, dhuha: 8, tidur: 6, sendiri: 5, tr: 6, tl: 9, tg: 2 };
function pickNow(m) {
  const st = Object.fromEntries(harian(m).map(x => [x.id, x.st])), k = m.cur.k, dhuhaEnd = m.times.dhuhaEnd;
  const own = time => ({ f: 'sendiri', time });
  const R = ramadanItems(m), r = ramadan(m), t = m.times, end = eatingLimit(t);
  if (R.ramsahur && !r.skip && st.ramsahur !== 'done' && now() >= end - 75 * MIN && now() < end) return { f: 'ramsahur', time: `batas makan ${hm(end)}` };
  if (R.berbuka && !r.skip && st.berbuka !== 'done' && now() >= t.maghrib - 10 * MIN && now() < t.maghrib + 20 * MIN) return { f: 'berbuka', time: `Maghrib ${hm(t.maghrib)}` };
  if (st.qadar === 'now') return { f: 'qadar', label: R.qadar.when };
  if (st.takbiran === 'now' && now() >= Engine.milestones(city(), nightDay(m)).isya) return { f: 'takbiran' };
  if (st.pagiid === 'now') return { f: 'pagiid' };
  if (k === 'sepertiga') return st.tahajud !== 'done' ? { f: 'tahajud' } : st.sahur !== 'done' ? { f: 'sahur' } : own('sepertiga malam terakhir');
  if (k === 'subuh' && st.fajar !== 'done' && now() < m.times.subuh + 20 * MIN) return { f: 'fajar' };
  if (k === 'ashar' && st.jumat === 'now') return { f: 'jumat' };
  if (k === 'subuh') return st.pagi !== 'done' ? { f: 'pagi' } : st.shalat !== 'done' ? { f: 'h04', time: 'setelah Subuh' } : own('menunggu Terbit');
  if (['terbit', 'dhuha'].includes(k) && idMorning(m)) return own('hari Idulfitri');
  if (k === 'terbit') return own('menunggu waktu Dhuha');
  if (k === 'dhuha') return now() < dhuhaEnd && st.dhuha !== 'done' ? { f: 'dhuha' } : own('menjelang Dzuhur');
  if (k === 'ashar') return st.petang !== 'done' ? { f: 'petang' } : st.shalat !== 'done' ? { f: 'h04', time: 'setelah Ashar' } : own('menjelang Maghrib');
  if (k === 'dzuhur' || k === 'maghrib') return st.shalat !== 'done' ? { f: 'h04', time: `setelah ${NAME[k]}` } : own(`menuju ${NAME[m.next.k]}`);
  return st.tidur !== 'done' ? { f: 'tidur' } : own('malam yang tenang');
}

/* ---------- screens ---------- */
const views = {
  mulai() { return `<main class="page start">
    <p class="s">Versi uji · Desember 2026</p>
    <svg class="arc" viewBox="0 0 240 118" aria-hidden="true"><path d="M16 104 A104 104 0 0 1 224 104" fill="none" stroke="#3C4231" stroke-opacity=".3" stroke-width="1.5" stroke-dasharray="3 6"/><circle cx="31" cy="54" r="5" fill="#9C98BD"/><circle cx="190" cy="31" r="5" fill="#F2A541"/><circle cx="221" cy="80" r="5" fill="#C47F2E"/><circle cx="62" cy="22" r="22" fill="#F2D49B" fill-opacity=".35"/><circle cx="62" cy="22" r="14" fill="#F2D49B"/><path d="M6 104h228" stroke="#3C4231" stroke-opacity=".4" stroke-width="1.5"/></svg>
    <h1 tabindex="-1">Doa yang tepat, di waktu yang tepat</h1><p>Dipandu langkah demi langkah, dari Subuh sampai sepertiga malam terakhir.</p>
    <ul class="facts"><li>${I(ICO.book)}Setiap bacaan menyebut sumber dan derajatnya</li><li>${I(ICO.clock)}Mengikuti waktu shalat di kotamu</li><li>${I(ICO.lock)}Tanpa akun. Semuanya tersimpan di perangkatmu</li></ul>
    <button class="btn" data-a="onb" data-v="bacaan">Mulai</button></main>`; },
  bacaan() { const t = C.texts[C.flows.h04r.screens[0].text]; return `<main class="page low start">
    <div class="row">${round('onb:mulai', 'back', 'Kembali')}<span class="s">1 dari 3</span><span class="round" style="visibility:hidden"></span></div>
    <h2 tabindex="-1">Cara kamu membaca</h2><p class="s">Contohnya langsung terlihat di bawah. Bisa diubah kapan saja.</p>
    <div class="card" style="padding-block:8px">${latinSwitch()}</div>
    <div class="col"><span class="c">Ukuran tulisan Arab</span>${seg('Ukuran tulisan Arab', 'size', SIZES, P.ar)}</div>
    <div class="card read"><span class="l">Contoh · istighfar</span><p class="ar" lang="ar" dir="rtl">${esc(t.ar)}</p>${P.latin ? `<p class="tr">${esc(t.tr)}</p>` : ''}<p class="arti">${esc(t.arti)}</p>${source(C.flows.h04r.screens[0].pill, false)}</div>
    <button class="btn" data-a="onb" data-v="kota">Lanjut</button></main>`; },
  kota() { return `<main class="page low start">
    <div class="row">${round(P.onboarded ? 'back' : 'onb:bacaan', 'back', 'Kembali')}<span class="s">${P.onboarded ? 'Lokasi' : '2 dari 3'}</span><span class="round" style="visibility:hidden"></span></div>
    <h2 tabindex="-1">Waktu shalat untuk tempatmu</h2><p class="s">Waktu shalat dan momen doa dihitung dari kota yang kamu pilih. Di versi uji ini kota dipilih sendiri, belum otomatis.</p>
    <label class="hide" for="cari">Cari kota</label><input id="cari" type="search" placeholder="Cari kabupaten atau kota" autocomplete="off" value="${esc(V.q || '')}">
    ${P.onboarded && city().early ? `<div class="note" style="margin:0">${esc(P.city)}: ${EARLY}</div>` : ''}
    <ul class="card list" id="kota">${cityRows()}</ul></main>`; },
  topik() { return `<main class="page low start">
    <div class="row">${round(P.onboarded ? 'back' : 'onb:kota', 'back', 'Kembali')}<span class="s">${P.onboarded ? 'Topik doa' : '3 dari 3'}</span><span class="round" style="visibility:hidden"></span></div>
    <h2 tabindex="-1">Apa yang sedang kamu doakan?</h2><p class="s">Doa yang sesuai akan tampil lebih dulu di halaman Doa. Boleh dilewati.</p>
    <div class="chips">${GROUPS.map(g => `<button class="chip" data-a="topic" data-v="${esc(g[0])}" aria-pressed="${P.topics.includes(g[0])}">${esc(g[0])}</button>`).join('')}</div>
    <p class="s">Yang tersimpan hanya topiknya, di perangkat ini. Hajatmu sendiri tidak pernah ditulis atau disimpan.</p>
    <div class="foot2">${P.onboarded ? '' : '<button class="btn quiet" data-a="skip">Lewati</button>'}<button class="btn" data-a="finishonb">Selesai</button></div></main>`; },

  beranda() {
    const m = M(), t = now(), ram = ramadan(m);
    // Before a fasting day the last third of the night counts down to Imsak, then to the eating limit.
    let a = m.cur, b = m.next; const eat = eatingLimit(m.times);
    if (ram?.fasting && !ram.skip && a.k === 'sepertiga' && t < eat) { if (t < m.times.imsak) b = { k: 'imsak', t: m.times.imsak }; else { a = { k: 'imsak', t: m.times.imsak }; b = { k: 'batasMakan', t: eat }; } }
    const span = b.t - a.t, gone = (t - a.t) / span, rest = b.t - t;
    const hot = rest <= 20 * MIN || rest / span <= .2, n = pickNow(m), f = FLOWINFO[n.f], L = harian(m), did = L.filter(x => x.did).length;
    const s = f.ref && C.flows[f.ref[0]].screens[f.ref[1]], next = L.find(x => x.st === 'later' && !(x.id === 'dhuha' && idMorning(m)));
    const tn = n.f === 'qadar' && tonight(nightDay(m));
    const quote = tn ? tn.kutipan : n.f === 'sendiri' ? `“…sesungguhnya Aku dekat. Aku mengabulkan permohonan orang yang berdoa apabila dia berdoa kepada-Ku.”` : n.f === 'pagi' ? '“Siapa membaca Sayyidul Istighfar di siang hari dengan yakin, lalu wafat sebelum sore, ia termasuk penghuni surga.”' : f.q || s.ilmu;
    const p = tn ? tn.kutipanPill : n.f === 'sendiri' ? { type: 'quran', grade: "Qur'an", ref: 'QS. Al-Baqarah 186' } : s.ilmuPill;
    const r = P.resume && (isQ(P.resume.flow) ? P.resume.qd === nightDay(m) : P.resume.day === m.day) && C.flows[P.resume.flow] && !closedNow(P.resume.flow, m) ? P.resume : null, key = flowKey(n.f);
    const line = m.line.slice(Math.max(0, m.i - 1), m.i + 9), after = PRAYERS.includes(m.cur.k) || m.cur.k === 'tengah';
    return `<main class="page">
      <div class="row">${V.shift ? `<button class="chip" data-a="time" data-v="asli">Waktu contoh · akhiri</button>` : '<span class="s">Versi uji</span>'}<span class="row">${round('note', 'pen', 'Tulis catatan uji')}${round('atur', 'set', 'Pengaturan')}</span></div>
      <h1 class="hide" tabindex="-1">Beranda</h1>
      <button class="where" data-a="city">${I(ICO.pin, 17)}${esc(P.city)}, ${diTanahSuci(P.city) ? esc(city().prov) : 'Indonesia'}</button>
      ${diTanahSuci(P.city) ? `<p class="s khusus">Khusus untuk ${P.city}. Ikuti adzan masjid.</p>` : ''}${placeNote()}
      <p class="clock" id="clock">${date(t)} · ${hm(t)}</p>
      ${ram && !ram.over ? `<p class="ram">${ram.unknown ? '' : ram.night >= 21 && ram.night <= ram.last ? `Ramadan · malam ke-${ram.night}` : `Ramadan · hari ke-${ram.fast}`}${ram.wait ? `<span>Menunggu pengumuman 1 Syawal</span>` : `<span>${cal().pasti ? `Kalender ${esc(cal().nama)}` : guess()}</span>`}</p>` : eidLine(m)}
      <div class="count ${hot ? 'urgent' : ''}" id="count"><b>${left(rest)}</b><span>menuju ${NAME[b.k]}</span></div>
      <div class="meter ${hot ? 'hot' : ''}" id="meter" role="img" aria-label="${left(rest)} lagi menuju ${NAME[b.k]}"><div class="bar">${['subuh', 'sepertiga', 'ashar'].includes(a.k) ? '<span class="win"></span>' : ''}<span class="fill" style="width:${gone * 100}%"></span><span class="dot" style="left:${5 + gone * 90}%">${timeIcon(a.k === 'imsak' ? 'sepertiga' : a.k, 20)}</span></div><div class="row"><span>${NAME[a.k]} ${hm(a.t)}</span><span>${b.k === 'batasMakan' ? 'Batas makan' : NAME[b.k]} ${hm(b.t)}</span></div></div>
      <section class="card nowcard"><span class="l" style="font-size:14px"><i class="live"></i>${n.label || `Sekarang · ${n.time || f.time}`}</span><h2>${f.t}</h2>
        <button class="btn" data-a="open" data-v="${n.f}">${f.cta} <i>· ${key === 'qadarpenuh' ? 'sampai Subuh' : `± ${MINUTES[key] || C.flows[key].minutes} menit`}</i> ${I(ICO.go, 17)}</button>
        <q>${esc(quote)}</q>${source(p, false)}
        ${n.f !== 'h04' && after ? `<button class="link" data-a="open" data-v="h04" style="margin-bottom:-12px">Baru selesai shalat ${NAME[prayerNow(m)]}? Buka dzikir setelah shalat</button>` : ''}
        ${['ramsahur', 'berbuka'].includes(n.f) ? '<button class="link" data-a="nofast" style="margin-bottom:-12px">Tidak puasa hari ini</button>' : ''}
        ${P.started ? '' : '<p class="note" style="margin:0">Mulai dari kartu ini saja. Yang lain menyusul pelan-pelan.</p>'}</section>
      ${umrahStrip()}${r ? `<button class="strip" data-a="resume"><span><b style="font-weight:500">Lanjutkan ${esc(C.flows[r.flow].name.split(' · ')[0].toLowerCase())}</b><br><span class="s">Langkah ${C.flows[r.flow].screens[r.idx].stepNo} dari ${C.flows[r.flow].screens[r.idx].stepTotal}</span></span>${I(ICO.go)}</button>` : ''}
      <ul class="times" id="times" tabindex="0" aria-label="Jadwal waktu, geser untuk melihat yang lain">${line.map(x => `<li class="${x === m.cur ? 'on' : x.t < m.cur.t ? 'past' : ''}"><span>${timeIcon(x.k)}</span>${NAME[x.k]}<b>${hm(x.t)}</b><em>${x === m.cur ? 'Sekarang' : x === m.next ? 'Berikutnya' : x.t < m.cur.t ? 'Lewat' : ''}</em></li>`).join('')}</ul>
      ${diTanahSuci(P.city) && jamSaudi() ? TANAH_SUCI.filter(k => k !== P.city).map(k => `<button class="btn quiet" data-a="tanahsuci" data-v="${k}">Pindah ke ${k}</button>`).join('') : ''}
      ${nightCard(m)}${zakatNow(m)}
      <button class="card" data-a="go" data-v="harian"><span class="row" style="width:100%"><h3>Harimu, langkah demi langkah</h3>${I(ICO.go, 18)}</span><span class="s">${did === L.length ? 'Alhamdulillah, semua sunnah hari ini sudah.' : did ? `${did} dari ${L.length} sunnah hari ini sudah, sisanya pelan-pelan saja.` : `${L.length} sunnah dari malam hingga tidur. Ambil yang mudah dulu.`}</span><span class="prog" style="width:100%" aria-hidden="true">${L.map(x => `<i class="${x.did ? 'done' : x.st === 'now' && (x.flow !== n.f || x.calm) ? '' : x.st}"></i>`).join('')}</span>${next ? `<span class="s">Berikutnya: ${esc(next.t)} · ${hm(next.w[0])}</span>` : ''}</button>
      <section class="col" style="gap:10px"><span class="row"><h3>Doa sesuai keadaan</h3><button class="link" data-a="go" data-v="doa">Lihat semua</button></span><div class="chips"><button class="chip" data-a="open" data-v="istikharah">Mengambil keputusan</button><button class="chip" data-a="open" data-v="sendiri">Doa dengan bahasaku</button></div></section>
      <section class="card"><span class="l">Ayat hari ini</span><p style="font:300 20px/1.65 var(--read);color:var(--quote)">“${esc(C.ayat.selesai.arti)}”</p><span class="c">${esc(C.ayat.selesai.ref)} · Qur'an Kemenag</span></section>
    </main>${nav('beranda')}`;
  },

  harian() {
    const m = M(), L = harian(m), did = L.filter(x => x.did).length;
    return `<main class="page low"><div class="col"><span class="s">${esc(P.city)} · ${date(m.day * DAY - city().tz * 3600000)}</span><h1 tabindex="-1">Sunnah harian</h1><p class="s">${did === L.length ? 'Alhamdulillah, semuanya sudah.' : `${did} dari ${L.length} sudah, sisanya pelan-pelan saja.`} Ketuk nama amalan untuk mulai, atau lingkarannya untuk menandai sudah.</p></div>
      ${zakatCard(m)}${syawalCard(m)}
      <ul class="path">${L.map(x => `<li class="${(x.soon || x.calm) && x.st === 'now' ? 'later' : x.st}"><button class="mark" data-a="tick" data-v="${x.id}" aria-pressed="${x.st === 'done'}" aria-label="Tandai ${esc(x.t)} sudah"><span>${x.st === 'done' ? I(ICO.tick, 14) : ''}</span></button>
        <${x.soon ? 'div' : `button data-a="open" data-v="${x.flow}"`} class="body"><span class="l">${x.st === 'now' && x.flow && !x.calm ? 'Sekarang · ' : ''}${esc(x.when)}</span><b>${esc(x.t)}</b>${x.s ? `<span class="s">${esc(x.s)}</span>` : ''}${x.soon ? '<span class="tag">Panduannya sedang disiapkan</span>' : ''}${x.st === 'missed' ? '<span class="tag">Belum sempat, tidak apa-apa.</span>' : ''}</${x.soon ? 'div' : 'button'}></li>`).join('')}</ul>
    </main>${nav('harian')}`;
  },

  doa() {
    const G = [...GROUPS].sort((a, b) => P.topics.includes(b[0]) - P.topics.includes(a[0]));
    return `<main class="page low"><div class="col"><h1 tabindex="-1">Doa sesuai keadaan</h1><p class="s">Pilih yang paling dekat dengan hatimu hari ini.</p></div>
      <button class="card nowcard" data-a="open" data-v="sendiri"><span class="l">Untuk hajat apa saja</span><h2 style="font-size:24px">Doa dengan bahasamu, terpandu</h2><span class="s">Siapkan hati, puji Allah, bershalawat, lalu sampaikan hajatmu sendiri. ± 5 menit.</span></button>
      ${G.map(([g, items]) => `<section class="col"><h3>${esc(g)}</h3><ul class="card list">${items.map(([t, f]) => f ? `<li><button data-a="open" data-v="${f}"><span>${esc(t)}<br><span class="c">${esc(f === 'istikharah' ? 'Shalat dan doa istikharah · Sahih · HR. Bukhari 1166' : C.flows[f].src)}</span></span>${I(ICO.go, 18)}</button></li>` : `<li><div>${esc(t)}<br><span class="c">Bacaannya sedang diperiksa</span></div></li>`).join('')}</ul></section>`).join('')}
    </main>${nav('doa')}`;
  },

  atur() {
    const T = [['asli', 'Waktu asli'], ['subuh', 'Subuh'], ['dhuha', 'Dhuha'], ['dzuhur', 'Dzuhur'], ['ashar', 'Ashar'], ['maghrib', 'Maghrib'], ['isya', 'Isya'], ['sepertiga', '1/3 malam'], ['jumat', 'Jumat sore'], ['hot', '10 menit lagi']];
    return `<main class="page low" style="padding-bottom:32px"><div class="row">${round('back', 'back', 'Kembali')}<span class="s">Versi uji</span><span class="round" style="visibility:hidden"></span></div><h1 tabindex="-1">Pengaturan</h1>
      <section class="card"><h3>Coba waktu lain</h3><p class="s">Khusus versi uji. Pindah ke waktu lain untuk melihat layar yang belum waktunya.</p><div class="chips">${T.map(([v, t]) => `<button class="chip" data-a="time" data-v="${v}" aria-pressed="${(V.shift ? V.sim : 'asli') === v}">${t}</button>`).join('')}</div></section>
      <section class="card"><h3>Bacaan</h3>${latinSwitch()}<span class="c">Ukuran tulisan Arab</span>${seg('Ukuran tulisan Arab', 'size', SIZES, P.ar)}<span class="c">Mode bawaan</span>${seg('Mode bawaan', 'level', [['Ringkas', 'Ringkas'], ['Lengkap', 'Lengkap']], P.level)}</section>
      ${ramadanCard()}
      <ul class="card list"><li><button data-a="city"><span>Lokasi<br><span class="c">${esc(P.city)}</span></span>${I(ICO.go, 18)}</button></li><li><button data-a="topics"><span>Topik doa<br><span class="c">${P.topics.length ? esc(P.topics.join(', ')) : 'Belum dipilih'}</span></span>${I(ICO.go, 18)}</button></li><li><button data-a="note"><span>Catatan uji<br><span class="c">${P.notes.length ? `${P.notes.length} catatan tersimpan` : 'Tulis yang membingungkan atau salah'}</span></span>${I(ICO.go, 18)}</button></li></ul>
      <section class="card"><h3>Umrah</h3><button class="switch" role="switch" aria-checked="${!!P.umrah}" data-a="umrahswitch">Aku akan umrah</button><p class="s">${P.umrah ? '“Umrahku” sekarang ada di Beranda.' : 'Tambahkan “Umrahku” di Beranda: kumpulkan titipan doa, lalu dipandu dari miqat sampai tahallul, juga tanpa sinyal.'}</p>${P.umrah ? '<button class="btn quiet" data-a="umrah">Buka Umrahku</button><label class="s" for="berangkat">Tanggal berangkat (boleh dikosongkan)</label><input id="berangkat" type="date" value="' + esc(P.berangkat || '') + '"><p class="c">Mulai tanggal itu, pengingat untuk kota di Indonesia tidak dijadwalkan, supaya tidak berbunyi tengah malam di sana.</p>' : ''}</section>
      <section class="card"><h3>Tentang waktu shalat</h3><p class="s">${diTanahSuci(P.city) ? 'Dihitung di perangkatmu dengan kaidah Umm al-Qura, kalender resmi Arab Saudi, ditambah 1 menit agar tidak pernah lebih awal. Ini perkiraan; ikuti adzan masjid.' : 'Dihitung di perangkatmu dengan kaidah Kemenag, ditambah 1 menit agar tidak pernah lebih awal. Ini perkiraan; cocokkan dengan jadwal masjid di dekatmu.'}</p><h3>Tentang sumber</h3><p class="s">Bacaan diambil dari Al-Qur'an dan hadits Sahih atau Hasan, dan diperiksa ke kitabnya. Beberapa pengecualian selalu diberi label: doa ulama setelah Dhuha, satu lafal dzikir pagi yang disesuaikan ulama, dan amalan sahabat di Idulfitri dan sai. Terjemah hadits adalah terjemahan kami sendiri untuk sementara.</p><span class="c">Isi versi ${esc(C.version)}</span></section>
      <button class="btn quiet" data-a="wipe">${V.wipe ? 'Ketuk lagi untuk menghapus semuanya' : 'Hapus data di perangkat ini'}</button></main>`;
  },

  pilih() {
    const o = V.open, key = flowKey(o), F = C.flows[key], steps = []; F.screens.forEach(s => { if (!steps.length || steps[steps.length - 1][0] !== s.stepNo) steps.push([s.stepNo, s.stepName || s.title]); });
    const X = { pagi: ['Dzikir pagi', 'Waktunya dari Subuh sampai matahari terbit. Ulama berbeda soal batas akhirnya.'], petang: ['Dzikir petang', 'Waktunya dari Ashar sampai Maghrib. Ulama berbeda soal batas awal dan akhirnya.'], h04: ['Dzikir setelah shalat', 'Pilih Ringkas saat waktu sempit, Lengkap saat longgar.'], dhuha: ['Shalat Dhuha', 'Shalat, istighfar 100×, lalu doa ulama yang boleh dilewati.'], tidur: ['Sebelum tidur', 'Tiga amalan yang diajarkan Nabi ﷺ untuk menutup hari.'], sendiri: ['Doa dengan bahasamu', 'Untuk hajat apa saja. Kamu dipandu sampai siap, lalu berdoa dengan kata-katamu sendiri.'], istikharah: ['Mengambil keputusan', 'Doa istikharah dibaca setelah shalat 2 rakaat selain fardhu.'], ...(o === 'qadar' ? { qadar: [`Malam ke-${nightNo(nightDay(M()))}`, 'Pilih yang sanggup malam ini. Besok boleh berbeda.'] } : {}) }[o] || [F.name, F.desc];
    return `<main class="page low" style="padding-bottom:24px"><div class="row">${round('back', 'back', 'Kembali')}<span class="s">${key === 'qadarpenuh' ? 'Sepanjang malam' : `± ${MINUTES[key] || F.minutes} menit`}</span>${round('look', 'set', 'Tampilan bacaan')}</div>
      <h1 tabindex="-1" style="font-size:30px">${X[0]}</h1><p class="s" style="font-size:15px">${X[1]}</p>
      ${o === 'qadar' && C.flows.qadarsedang ? `<div class="levels" role="group" aria-label="Pilihan malam ini">${Object.entries(QADAR).map(([k, f]) => `<button data-a="ql" data-v="${k}" aria-pressed="${(V.ql || P.ql || 'ringan') === k}"><b>${esc(C.flows[f].name.split(' · ')[1])}</b><span class="c">${k === 'penuh' ? 'dua bagian' : `± ${C.flows[f].minutes} menit`}</span><span class="s">${esc(C.flows[f].desc)}</span></button>`).join('')}</div>` : ''}
      ${o === 'istikharah' ? seg('Cara berdoa', 'mode', [['Terpandu', 'Terpandu'], ['Langsung', 'Langsung ke doanya']], V.mode) : ''}
      ${['pagi', 'petang', 'h04'].includes(o) || o === 'istikharah' && V.mode === 'Terpandu' ? seg('Ringkas atau Lengkap', 'lvl', [['Ringkas', 'Ringkas'], ['Lengkap', 'Lengkap']], V.level) : ''}
      ${o === 'h04' ? `<div class="col"><span class="c">Shalat yang baru selesai</span><div class="chips">${PRAYERS.map(k => `<button class="chip" data-a="prayer" data-v="${k}" aria-pressed="${V.prayer === k}">${NAME[k]}</button>`).join('')}</div></div>` : ''}
      <section class="card" style="gap:6px"><span class="c">Yang akan kamu lalui · ${steps.length === 1 ? `${F.screens.length} bagian` : `${steps.length} langkah`}</span><ol class="steps">${steps.map(([n, t]) => `<li><i>${n}</i>${esc(t)}</li>`).join('')}</ol></section>
      ${o === 'qadar' && C.flows.itikaf ? `<button class="strip" data-a="open" data-v="itikaf"><span>Ingin i'tikaf di masjid?<br><span class="c">Bisa satu malam atau lebih</span></span>${I(ICO.go, 18)}</button>` : ''}
      <button class="btn" data-a="begin" style="position:sticky;bottom:16px">Mulai</button></main>`;
  },

  langkah() {
    const F = C.flows[V.flow], s = scr(), t = s.text && C.texts[s.text], last = V.idx === F.screens.length - 1, met = !s.target || V.count >= s.target;
    const mini = s.ilmu && s.first && s.target >= 10 && s.ilmuShort && !V.ilmu, m = M();
    const hold = s.tunggu && now() < at(m, s.tunggu);
    const nextLabel = hold ? `Tunggu ${NAME[s.tunggu]} · ${hm(at(m, s.tunggu))}` : last ? 'Selesai' : s.info ? s.info.next || 'Lanjut' : s.kind === 'amalan' ? 'Sudah shalat, lanjut' : s.kind === 'adab' ? 'Saya siap' : 'Lanjut';
    return `<main class="page low flow">
      <div class="row">${round('exit', 'close', 'Berhenti')}<span class="col mid" style="gap:0"><span class="c">${esc(F.name)}</span><span class="l" style="font-size:14px">Langkah ${s.stepNo} dari ${s.stepTotal}${s.partLabel ? ` · ${esc(s.partLabel)}` : ''}</span></span><button class="round" data-a="look" aria-label="Tampilan bacaan">Aa</button></div>
      <div class="prog" role="progressbar" aria-label="Kemajuan" aria-valuemin="1" aria-valuemax="${s.stepTotal}" aria-valuenow="${s.stepNo}">${Array.from({ length: s.stepTotal }, (_, i) => `<i class="${i < s.stepNo - 1 ? 'done' : i === s.stepNo - 1 ? 'on' : ''}"></i>`).join('')}</div>
      ${mini ? `<button class="strip" data-a="ilmu" aria-expanded="false"><span><span class="l">Ilmunya dulu · ${esc(s.ilmuKind)}</span><br>${esc(s.ilmuShort)}</span><span class="l">Baca</span></button>` : s.ilmu && s.first ? `<section class="card ilmu"><span class="l">Ilmunya dulu · ${esc(s.ilmuKind)}</span><p>${esc(s.ilmu)}</p>${source(s.ilmuPill, false)}</section>` : ''}
      <div class="col"><h2 tabindex="-1">${esc(s.title)}</h2>${s.sub ? `<p class="s" style="font-size:15px">${esc(s.sub)}</p>` : ''}</div>
      ${t ? `<section class="card read"><p class="ar" lang="ar" dir="rtl">${esc(t.ar)}${t.arD ? `<span>${esc(t.arD)}</span>${esc(t.ar2)}` : ''}${s.target > 1 ? `<span class="x" dir="ltr" aria-hidden="true">${s.target}×</span>` : ''}</p>${s.target > 1 ? `<span class="hide">Dibaca ${s.target} kali</span>` : ''}
        ${P.latin ? `<p class="tr">${esc(t.tr)}${t.trD ? `<span>${esc(t.trD)}</span>${esc(t.tr2)}` : ''}</p>` : ''}<p class="arti">${esc(t.arti)}</p>${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
        ${source(s.pill)}${s.target > 1 ? `<button class="tap" data-a="tap" id="tap" style="--p:${Math.min(100, V.count / s.target * 100)}%" aria-label="Ketuk untuk menghitung. ${V.count} dari ${s.target}."><b id="n">${V.count}</b><span>dari ${s.target}</span></button><p class="c hint" id="hint">${hint(s)}</p>` : ''}</section>` : ''}
      ${s.lebih ? `<details class="card lebih"><summary>${esc(s.lebih.judul)}</summary><p>${esc(s.lebih.ringkas)}</p>${s.lebih.isi.map(x => `<h3>${esc(x.t)}</h3><p>${esc(x.d)}</p>`).join('')}</details>` : ''}
      ${s.info ? infoCard(s, m) : s.kind === 'amalan' ? `<section class="card"><span class="c">Waktu Dhuha hari ini · ${esc(P.city)}</span><div class="three"><div><span class="c">Mulai</span><b>${hm(m.times.dhuha)}</b></div><div style="background:var(--soft)"><span class="c">Utama</span><b>${hm(m.times.dhuhaUtama)}</b></div><div><span class="c">Berakhir</span><b>${hm(m.times.dhuhaEnd)}</b></div></div><p>Shalat Dhuha minimal 2 rakaat. Setelah salam, lanjut istighfar.</p><p class="s">Kerjakan shalatnya dulu. Layar ini menunggu, tidak ada hitung mundur.</p>${source(s.pill)}</section>` : ''}
      ${s.kind === 'adab' ? C.adab.map(a => `<section class="card adab" style="gap:4px"><b>${esc(a.t)}</b><span class="s">${esc(a.d)}</span><span class="l">${esc(a.ref)}</span></section>`).join('') : ''}
      ${s.kind === 'divider' ? `<section class="card ilmu mid"><span style="color:var(--primary)">${I(ICO.tick, 34)}</span><p class="s" style="font:inherit;font-size:15px">Shalat Dhuha dan istighfar sudah kamu kerjakan, sesuai amalan Nabi ﷺ.</p></section><h3 style="font-size:22px">Doa tambahan dari ulama</h3><p class="s" style="font-size:15px">Bukan dari hadits. Boleh dibaca sebagai doa. Dua bagian, dari kitab I‘ānatuṭ-Ṭālibīn.</p>` : ''}
      ${s.kind === 'hajat' ? `<section class="card"><p style="font:300 19px/1.55 var(--display)">“…sesungguhnya Aku dekat. Aku mengabulkan permohonan orang yang berdoa apabila dia berdoa kepada-Ku.”</p><span class="c">QS. Al-Baqarah 186 · terjemah Kemenag</span></section><ul class="soft"><li>Tidak perlu kata-kata indah.</li><li>Tidak perlu ditulis.</li><li>Pelan saja, tidak terburu-buru.</li></ul><p class="s" style="padding:0 6px">Doakan juga saudaramu tanpa sepengetahuannya. Malaikat berkata: “Dan untukmu yang serupa.” · Sahih · HR. Muslim 2732</p>` : ''}
      ${s.kind === 'closing' && F.repeatFrom != null && V.rep < 3 ? `<button class="strip" data-a="repeat"><span>Ulangi doanya tiga kali · sudah ${V.rep} dari 3<br><span class="c">Nabi ﷺ biasa mengulang doanya tiga kali · Sahih · HR. Muslim 1794</span></span>${I(ICO.go, 18)}</button>` : ''}
      <div class="foot">${round('prev', 'back', 'Sebelumnya')}${s.kind === 'divider' ? '<button class="btn quiet" data-a="done">Lewati, selesai</button><button class="btn" data-a="next">Baca doanya</button>' : `${s.skippable && !last ? '<button class="btn quiet" data-a="done">Lewati</button>' : ''}<button class="btn ${met && !hold ? '' : 'quiet'}" data-a="next" id="next" ${hold ? 'disabled' : ''}>${nextLabel}</button>`}</div></main>`;
  },

  selesai() {
    const m = M(), id = idMorning(m), L = harian(m).filter(x => !(id && x.id === 'dhuha')), nx = V.was === 'ramsahur' && L.find(x => x.id === 'sahur' && x.st === 'now') || L.find(x => x.flow && x.st === 'now' && !x.calm && x.id !== V.was) || L.find(x => x.flow && x.st === 'later' && x.w[0] > now()), q = C.ayat.selesai;
    return `<main class="page mid" style="padding:64px 22px 28px"><span style="color:var(--on-primary);background:var(--primary);border-radius:50%;width:56px;height:56px;display:grid;place-items:center">${I(ICO.tick, 30)}</span><h1 tabindex="-1">Alhamdulillah</h1><p class="s" style="font-size:15px">${isQ(V.flow) ? `Malam ke-${nightNo(V.qd)} sudah kamu isi. Semoga Allah menerimanya.` : ['zakatfitrah', 'syawal'].includes(V.flow) ? 'Panduannya sudah kamu baca. Semoga Allah memudahkan.' : `${esc(C.flows[V.flow].name)} selesai`}</p>
      <section class="card mid" style="width:100%"><p class="ar" lang="ar" dir="rtl" style="text-align:center">${esc(q.ar)}</p>${P.latin ? `<p class="tr" style="margin:0">${esc(q.tr)}</p>` : ''}<p style="font:300 17px/1.6 var(--read);color:var(--quote)">“${esc(q.arti)}”</p><span class="c">${esc(q.ref)} · Qur'an Kemenag</span></section>
      ${nx ? nx.st === 'now' ? `<button class="strip" data-a="open" data-v="${nx.flow}"><span><span class="l">Bila masih sempat</span><br>${esc(nx.t)}</span>${I(ICO.go)}</button>` : `<p class="s">Berikutnya di harimu: ${esc(nx.t)}, pukul ${hm(nx.w[0])}.</p>` : ''}
      ${isQ(V.flow) ? besok() : ''}
      ${V.flow === 'berbuka' ? `<button class="strip" data-a="open" data-v="tuanrumah"><span>Berbuka di rumah orang lain? Doakan tuan rumah</span>${I(ICO.go)}</button>` : ''}
      <button class="strip" data-a="guide"><span>Kenapa doa terasa belum dijawab?</span>${I(ICO.go)}</button>
      <button class="btn" data-a="go" data-v="beranda">Kembali ke Beranda</button><button class="link" data-a="note">Ada yang membingungkan? Tulis catatan</button></main>`;
  },
  panduan() { const q = C.ayat.dekat; return `<main class="page low" style="padding-bottom:28px"><div class="row">${round('back', 'back', 'Kembali')}<button class="round" data-a="look" aria-label="Tampilan bacaan">Aa</button></div><h2 tabindex="-1">Kenapa doa terasa belum dijawab?</h2><p class="s" style="font-size:15px">Bukan untuk menyalahkan diri. Ini yang diajarkan Al-Qur'an dan hadits tentang doa yang belum terlihat jawabannya.</p>
      <section class="card read"><p class="ar" lang="ar" dir="rtl">${esc(q.ar)}</p>${P.latin ? `<p class="tr">${esc(q.tr)}</p>` : ''}<p class="arti">${esc(q.arti)}</p><span class="c" style="margin-top:10px">${esc(q.ref)} · Qur'an Kemenag</span></section>
      ${C.guide.map(g => `<section class="card" style="gap:6px"><h3>${esc(g.t)}</h3><p style="font-size:15px;color:var(--quote)">${esc(g.d)}</p><span class="c">${esc(g.ref)}</span></section>`).join('')}
      <p class="hint" style="font:300 18px/1.6 var(--read)">Teruslah berdoa. Jawabannya bisa datang dalam bentuk yang tidak kamu duga.</p><button class="btn" data-a="back">Kembali</button></main>`; }
};
const GROUPS = [['Hati & perasaan', [['Gelisah & sedih', 'gelisah'], ['Takut & cemas', 'takut'], ['Saat marah', 'marah']]], ['Rezeki & utang', [['Terlilit utang', 'utang'], ['Rezeki yang baik', 'rezeki']]], ['Kesehatan', [['Saat sakit', 'sakit'], ['Mendoakan yang sakit', 'jenguk']]], ['Keputusan & ujian', [['Mengambil keputusan', 'istikharah'], ['Ditimpa musibah', 'musibah']]], ['Keluarga', [['Untuk orang tua', 'ortu'], ['Untuk pasangan & anak', 'keluarga']]], ['Syukur', [['Saat mendapat nikmat', 'nikmat']]]];
// An act without a recitation: its times today, how to do it, or a short table.
const at = (m, k) => k === 'malam' ? m.nightStart : k === 'batasMakan' ? eatingLimit(m.times) : m.times[k];
const infoCard = (s, m) => { const f = s.info, T = k => at(m, k); return `<section class="card">${f.times ? `<span class="c">Hari ini · ${esc(P.city)}</span><div class="three" style="grid-template-columns:repeat(${f.times.length},1fr)">${f.times.map(([t, k]) => `<div><span class="c">${esc(t)}</span><b>${hm(T(k))}</b></div>`).join('')}</div>` : ''}${f.rows ? `<ul class="rak">${f.rows.map(([t, n]) => `<li><span>${esc(t)}</span><b>${esc(n)}</b></li>`).join('')}</ul>` : ''}${(f.lines || []).map(x => `<p class="s" style="font-size:15px">${esc(x)}</p>`).join('')}${source(s.pill)}</section>`; };
// After a night: what tomorrow brings. Nothing is said about nights that were missed.
function besok() { const r = ramadan(M()), n = nightNo(V.qd) + 1, x = tonight(V.qd + 1); return !r ? '' : `<div style="width:100%">${nights(r, n - 1, '')}</div>` + (n > r.last || !x ? '' : `<p class="s">Besok malam: malam ke-${n}${n % 2 ? ', malam ganjil' : ''}${n === 30 ? ', bila Ramadan 30 hari' : ''}.<br>Doanya: ${esc(lc(x.fokus))}.</p>`); }
// Pengaturan: which calendar the dates follow. Shown until Ramadan, and Syawal after it, are over in every calendar.
const guess = () => `Perkiraan. Menunggu pengumuman ${esc(cal().nama)}.`;
function ramadanCard() {
  if (!C.ramadan || M().day > Math.max(...calendars().map(k => Date.parse(k.akhir || k.awal) / DAY + (k.akhir ? 0 : 29))) + (C.flows.syawal ? 29 : 0)) return '';
  const r = ramadan(M()), k = cal(), K = calendars(), say = d => date(d * DAY - city().tz * 3600000);
  return `<section class="card"><h3>Kalender Hijriah</h3><p class="s">Untuk tanggal Ramadan dan Idulfitri. Pilih yang kamu ikuti.</p>
    ${K.length > 1 ? `<div class="chips" role="group" aria-label="Kalender Hijriah">${K.map((x, i) => `<button class="chip" data-a="kalender" data-v="${esc(x.id)}" aria-pressed="${x === k}">${esc(x.nama)}${i ? '' : ' (bawaan)'}</button>`).join('')}</div>` : ''}
    <p class="s">1 Ramadan: ${say(starts())}${k.pasti ? '' : ' (perkiraan)'}.<br>1 Syawal: ${k.akhir ? say(starts() + lastDay()) : `menunggu pengumuman ${esc(k.nama)}, paling lambat ${say(starts() + 30)}`}.</p>
    ${r?.skip ? '<button class="btn quiet" data-a="fast">Tampilkan lagi amalan puasa hari ini</button>' : ''}</section>`;
}
const EARLY = 'Jadwal resmi di sini tampak beberapa menit lebih awal dari matahari. Kami memakai waktu yang lebih hati-hati.';
const cityRows = () => { const q = (V.q || '').trim().toLowerCase(), r = CITIES.filter(c => (c.name + ' ' + c.prov + ' ' + c.seat).toLowerCase().includes(q)); return r.length ? r.map(c => `<li><button data-a="pickcity" data-v="${esc(c.name)}"><span>${esc(c.name)}<br><span class="c">${esc(c.prov)}${c.early ? `<br>${EARLY}` : ''}</span></span>${c.name === P.city ? I(ICO.tick, 18) : ''}</button></li>`).join('') : '<li><div>Tidak ditemukan. Coba nama kabupaten atau kotanya.</div></li>'; };
const hint = s => V.count >= s.target ? 'Sudah cukup. Boleh lanjut, atau terus berdzikir.' : 'Ketuk lingkaran. Boleh berhenti kapan saja.';
const prayerNow = m => PRAYERS.filter(k => m.times[k] <= now()).pop() || 'isya';
function flowKey(o) {
  const long = (V.view === 'pilih' ? V.level : P.level) === 'Lengkap';
  if (o === 'pagi') return long ? 'pl' : 'pr';
  if (o === 'petang') return long ? 'el' : 'er';
  if (o === 'h04') return !long ? 'h04r' : (V.prayer || prayerNow(M())) === 'subuh' ? 'h04l' : 'h04l7';
  if (o === 'qadar') { const k = QADAR[V.view === 'pilih' && V.ql || P.ql || 'ringan']; return C.flows[k] ? k : 'qadar'; }
  if (o === 'istikharah') return V.mode === 'Langsung' ? 'tg' : long ? 'tl' : 'tr';
  return o;
}

/* ---------- drawing ---------- */
// Drawing replaces every button, and a button that is replaced under a finger loses its tap. So whatever draws by itself
// goes through whenFree: it waits until the finger is lifted and the tap is handled. Drawing after a tap needs no waiting.
let finger = false, freeing = 0;
const later = new Set();
const whenFree = f => { if (finger) later.add(f); else f(); };
const free = () => { clearTimeout(freeing); finger = false; const all = [...later]; later.clear(); all.forEach(f => f()); };
const press = () => { clearTimeout(freeing); finger = true; };
const lift = () => { clearTimeout(freeing); freeing = setTimeout(free, 500); }; // the tap follows at once; a scroll or long press has none
addEventListener('touchstart', e => {
  press(); const up = x => { if (!x.touches.length) lift(); };
  for (const k of ['touchend', 'touchcancel']) e.target.addEventListener(k, up, { once: true }); // on the target: it may be gone from the page by then
}, { passive: true, capture: true });
addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') press(); }, true);
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (e.pointerType !== 'touch') lift(); }, true);
addEventListener('click', free); // runs last, after the tap is handled

let drawn = 0; // the minute the screen shows
function draw(focus) {
  drawn = Math.floor(now() / MIN);
  const k = M().cur.k, root = document.documentElement;
  root.dataset.sky = ['isya', 'tengah', 'sepertiga'].includes(k) ? 'malam' : k === 'maghrib' ? 'maghrib' : k === 'ashar' ? 'ashar' : k === 'subuh' ? 'subuh' : 'siang';
  if (!P.onboarded) root.dataset.sky = 'subuh';
  root.dataset.musim = P.onboarded && root.dataset.sky === 'malam' && ramadanItems(M()).qadar ? 'qadar' : '';
  root.dataset.ar = P.ar;
  app.innerHTML = (views[V.view] || views.beranda)();
  const times = document.getElementById('times'); if (times) { const on = times.querySelector('.on'); times.scrollLeft = on.offsetLeft - times.firstElementChild.offsetLeft; }
  if (focus) { scrollTo(0, 0); app.querySelector('h1,h2')?.focus({ preventScroll: true }); }
}
function go(view, extra) { V = Object.assign(V, { from: V.view, view, wipe: false }, extra); draw(true); if (['beranda', 'harian', 'doa'].includes(view)) try { history.replaceState(null, '', '#' + view); } catch {} }
function sheet(title, html) { layer.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="row"><h2 tabindex="-1">${esc(title)}</h2>${round('close', 'close', 'Tutup')}</div>${html}</div>`; app.inert = true; layer.querySelector('h2').focus(); }
function close() { layer.innerHTML = ''; app.inert = false; }
function toast(t) { document.querySelector('.toast')?.remove(); const d = document.createElement('div'); d.className = 'toast'; d.role = 'status'; d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 2600); }
const lookSheet = () => sheet('Tampilan bacaan', `${latinSwitch()}<span class="c">Ukuran tulisan Arab</span>${seg('Ukuran tulisan Arab', 'size', SIZES, P.ar)}<button class="btn" data-a="close">Selesai</button>`);
function sourceSheet() {
  const s = scr();
  sheet('Sumber dan derajat', `${source(s.pill, false)}<p class="s">${esc(s.sheet.book)}</p><dl class="layers">${[['Teks', s.sheet.text], ['Waktu', s.sheet.timing], ['Keutamaan', s.sheet.virtue], ['Urutan', s.sheet.order]].filter(x => x[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><p class="c">“Tidak diklaim” berarti aplikasi tidak menyatakan ada dalil khusus untuk hal itu.</p><button class="strip" data-a="note"><span>Laporkan kesalahan<br><span class="c">Teks, Latin, arti, nomor atau derajat keliru?</span></span>${I(ICO.go, 18)}</button>`);
}
const CATS = ['Teks Arab', 'Latin', 'Arti', 'Sumber', 'Sulit dibaca', 'Bingung', 'Lainnya'];
function noteSheet() {
  sheet('Catatan uji', `${V.where ? `<p class="s">Tentang: ${esc(V.where)}</p>` : ''}<div class="chips">${CATS.map(c => `<button class="chip" data-a="cat" data-v="${c}" aria-pressed="${V.cat === c}">${c}</button>`).join('')}</div>
    <label class="c" for="isi">Di mana kamu terhenti, apa yang sulit dibaca, atau apa yang salah?</label><textarea id="isi">${esc(V.draft || '')}</textarea><button class="btn" data-a="savenote">Simpan catatan</button>
    ${P.notes.length ? `<button class="btn quiet" data-a="copy">Salin ${P.notes.length} catatan untuk dikirim</button><ul class="col">${P.notes.map((n, i) => `<li class="row"><span class="s">${esc(n.cat)} · ${esc(n.where)}<br>${esc(n.text)}</span><button class="link" style="flex:none" data-a="delnote" data-v="${i}">Hapus</button></li>`).join('')}</ul>` : '<p class="c">Catatan disimpan di perangkat ini dan tidak terkirim otomatis. Nanti bisa disalin lalu dikirim, misalnya lewat WhatsApp.</p>'}`);
}
function whereAmI() { if (V.view === 'langkah') { const F = C.flows[V.flow], s = F.screens[V.idx]; return `${F.name}, langkah ${s.stepNo}${s.partLabel ? ` ${s.partLabel}` : ''}: ${s.title}${s.pill ? ` (${s.pill.ref})` : ''}`; } return { beranda: 'Beranda', harian: 'Harian', doa: 'Doa', atur: 'Pengaturan', selesai: 'Halaman selesai' }[V.view] || V.view; }
const keep = () => { P.resume = { flow: V.flow, open: V.open, prayer: V.prayer, idx: V.idx, count: V.count, day: M().day, qd: V.qd }; save(); };
const step = i => { V.idx = i; V.count = 0; V.ilmu = false; keep(); draw(true); };
function finish() { const id = { pagi: 'pagi', petang: 'petang', h04: 'shalat', dhuha: 'dhuha', tidur: 'tidur', tahajud: 'tahajud', sahur: 'sahur', fajar: 'fajar', rawatib: 'rawatib', jumat: 'jumat', iqamah: 'iqamah', ramsahur: 'ramsahur', puasa: 'puasa', berbuka: 'berbuka', qadar: 'qadar', siapqadar: 'siapqadar', takbiran: 'takbiran', pagiid: 'pagiid' }[V.open]; if (id) mark(id); P.resume = null; save(); go('selesai', { was: id }); }

/* ---------- actions ---------- */
const A = {
  go: v => go(v), onb: v => go(v), back: () => go(V.view === 'panduan' ? 'selesai' : V.view === 'pilih' ? V.home : V.view === 'kota' || V.view === 'topik' ? V.home2 || 'atur' : 'beranda'),
  latin() { P.latin = !P.latin; save(); refresh(); }, size(v) { P.ar = v; save(); refresh(); }, level(v) { P.level = v; save(); draw(); },
  topic(v) { P.topics = P.topics.includes(v) ? P.topics.filter(x => x !== v) : [...P.topics, v]; save(); draw(); },
  skip() { P.topics = []; A.finishonb(); }, finishonb() { const first = !P.onboarded; P.onboarded = true; save(); go(first ? 'beranda' : V.home2 || 'atur'); },
  pickcity(v) { setCity(v); save(); V.q = ''; P.onboarded ? go(V.home2 || 'beranda') : go('topik'); },
  city: () => go('kota', { home2: V.view, q: '' }), topics: () => go('topik', { home2: V.view }), atur: () => go('atur'),
  time(v) { V.shift = 0; if (v !== 'asli') { const m = M(), t = { ...m.times }; V.shift = (v === 'jumat' ? Engine.milestones(city(), m.day + (12 - new Date(m.day * DAY).getUTCDay()) % 7).maghrib - 30 * MIN : v === 'hot' ? m.next.t - 10 * MIN : v === 'sepertiga' ? m.nightStart + 15 * MIN : t[v] + 15 * MIN) - Date.now(); V.sim = v; toast(v === 'hot' ? '10 menit sebelum waktu berikutnya' : `Sekarang seolah-olah ${NAME[v] || 'Jumat sore'}`); } go('beranda'); },
  zakat() { P.zakat = P.zakat === starts() ? 0 : starts(); save(); draw(); },
  tick(v) { const x = harian(M()).find(y => y.id === v); if (!x) return draw(); V.prayer = null; mark(v, x.st !== 'done'); draw(); },
  open(v) { const no = closedNow(v); if (no) return toast(no); const home = ['beranda', 'harian', 'doa'].includes(V.view) ? V.view : 'beranda'; go('pilih', { open: v, home, level: P.level, ql: P.ql || 'ringan', mode: 'Terpandu', prayer: v === 'h04' ? prayerNow(M()) : null }); },
  lvl(v) { V.level = v; draw(); }, ql(v) { V.ql = v; draw(); }, mode(v) { V.mode = v; draw(); }, prayer(v) { V.prayer = v; draw(); },
  begin() { const f = flowKey(V.open), no = closedNow(f); if (no) return sahurOver(no) ? endSahur() : toast(no); P.started = true; if (V.open === 'qadar') P.ql = V.ql || P.ql; go('langkah', { flow: f, idx: 0, count: 0, rep: 1, ilmu: false, qd: isQ(f) ? nightDay(M()) : null }); keep(); },
  resume() { const r = P.resume; go('langkah', { flow: r.flow, open: r.open, prayer: r.prayer, idx: r.idx, count: r.count || 0, rep: 1, home: 'beranda', ilmu: false, qd: r.qd }); },
  nofast() { const m = M(); P.skip = { day: m.day, until: m.times.maghrib }; if (FASTING.includes(P.resume?.flow)) P.resume = null; save(); draw(true); }, fast() { P.skip = null; save(); draw(); },
  kalender(v) { P.kalender = v; save(); draw(); },
  tanahsuci(v) { if (diTanahSuci(v) || v === P.home) { setCity(v); save(); go('beranda'); } },
  umrahswitch() { P.umrah = !P.umrah; save(); draw(); }, umrah() { location.replace('umrah.html'); },
  next() { if (V.flow === 'ramsahur' && closedNow('ramsahur')) return endSahur();  V.idx === C.flows[V.flow].screens.length - 1 ? finish() : step(V.idx + 1); },
  prev() { if (V.idx) step(V.idx - 1); else { P.resume = null; save(); go('pilih', { level: /l7?$/.test(V.flow) && V.flow !== 'sendiri' ? 'Lengkap' : 'Ringkas' }); } },
  done: finish, repeat() { V.rep++; step(C.flows[V.flow].repeatFrom); }, ilmu() { V.ilmu = true; draw(); },
  tap() {
    const s = C.flows[V.flow].screens[V.idx], b = document.getElementById('tap'); V.count++;
    document.getElementById('n').textContent = V.count; b.style.setProperty('--p', Math.min(100, V.count / s.target * 100) + '%'); b.setAttribute('aria-label', `Ketuk untuk menghitung. ${V.count} dari ${s.target}.`);
    const full = V.count === s.target; try { navigator.vibrate?.(full ? [30, 60, 30] : 10); } catch {}
    if (full) { document.getElementById('next').classList.remove('quiet'); document.getElementById('hint').textContent = hint(s); say.textContent = `Selesai, ${s.target} kali.`; } else if (V.count % 10 === 0) say.textContent = V.count;
    keep();
  },
  exit: () => sheet('Berhenti di sini?', `<p class="s" style="font-size:15px">Belum sempat selesai, tidak apa-apa. Langkahmu tersimpan hari ini, dan bisa dilanjutkan dari Beranda.</p><button class="btn" data-a="close">Lanjutkan</button><button class="btn quiet" data-a="leave">Berhenti di sini</button>`),
  leave() { close(); go(V.home || 'beranda'); }, look: lookSheet, source: sourceSheet, close, guide: () => go('panduan'),
  note() { V.where = whereAmI(); V.cat = V.view === 'langkah' ? 'Teks Arab' : 'Bingung'; noteSheet(); },
  cat(v) { V.draft = document.getElementById('isi').value; V.cat = v; noteSheet(); },
  savenote() { const text = document.getElementById('isi').value.trim(); if (!text && V.cat === 'Lainnya') return toast('Tulis catatannya dulu'); P.notes.push({ cat: V.cat, where: V.where, text, at: Date.now() }); save(); V.draft = ''; close(); toast('Catatan tersimpan di perangkat ini'); if (V.view === 'atur') draw(); },
  delnote(v) { P.notes.splice(+v, 1); save(); noteSheet(); },
  async copy() { const txt = `Catatan uji (isi ${C.version})\n` + P.notes.map((n, i) => `${i + 1}. [${n.cat}] ${n.where}\n   ${n.text || '-'}`).join('\n'); try { await navigator.clipboard.writeText(txt); toast('Tersalin. Tempel di WhatsApp.'); } catch { const t = document.getElementById('isi'); t.value = txt; t.select(); toast('Tekan lama teksnya, lalu salin'); } },
  wipe() { if (!V.wipe) { V.wipe = true; return draw(); } try { localStorage.removeItem(KEY); } catch {} UmrahSimpan.hapus().catch(() => toast('Data umrah belum terhapus. Coba sekali lagi.')); umrah = null; P = clone(FRESH); V.shift = 0; go('mulai'); }
};
const refresh = () => { draw(); if (layer.innerHTML) lookSheet(); };
document.addEventListener('click', e => { if (e.target === layer) return close(); const b = e.target.closest('[data-a]'); if (!b) return; const [a, v] = b.dataset.a.split(':'); A[a]?.(b.dataset.v ?? v); });
document.addEventListener('change', e => { if (e.target.id === 'berangkat') { if (/^\d{4}-\d\d-\d\d$/.test(e.target.value)) P.berangkat = e.target.value; else delete P.berangkat; save(); } });
document.addEventListener('input', e => { if (e.target.id === 'cari') { V.q = e.target.value; document.getElementById('kota').innerHTML = cityRows(); } if (e.target.id === 'isi') V.draft = e.target.value; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && layer.innerHTML) close(); });
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (P.onboarded && ['beranda', 'harian', 'doa'].includes(h) && h !== V.view) go(h); });
// Keep the clock honest without disturbing someone who is reading.
function tick() {
  // Sahur ends at the eating limit; "Tunggu Maghrib" opens at Maghrib.
  if (C && V.view === 'langkah') { if (V.flow === 'ramsahur' && sahurOver(closedNow('ramsahur'))) { close(); endSahur(); } else { const s = C.flows[V.flow].screens[V.idx]; if (s.tunggu && document.getElementById('next')?.disabled && now() >= at(M(), s.tunggu)) draw(); } }
  if (C && V.view === 'beranda' && !layer.innerHTML && Math.floor(now() / MIN) !== drawn) { const y = document.getElementById('times')?.scrollLeft; draw(); const t = document.getElementById('times'); if (t && y != null) t.scrollLeft = y; }
}
setInterval(() => whenFree(tick), 5000);
document.addEventListener('visibilitychange', () => { free(); tick(); });

/* ---------- umrah: its own page (umrah.html) with its own data; here only the way in ---------- */
let umrah = null; // what is saved there, read once when the app opens
const onUmrah = () => !!umrah?.run && umrah.tahap < 7;
function umrahStrip() {
  if (!P.umrah) return '';
  const u = umrah || {}, names = (u.items || []).filter(i => i.k === 'tit'), left = names.filter(i => !i.dr && !i.sd).length;
  const [t, s] = !u.run ? ['Umrahku', names.length ? `${names.length} titipan doa. Siapkan umrahmu.` : 'Siapkan titipan dan doamu.']
    : u.tahap === 7 ? ['Umrahmu selesai', left ? `Masih ada ${left} titipan.` : 'Lihat lagi doa-doamu.']
    : ['Lanjutkan umrahmu', u.tiba && u.tahap === 2 && u.sub ? `Tawaf, putaran ${u.taw.r} dari 7` : u.tiba && u.tahap === 5 && u.sub >= 2 ? `Sai, lintasan ${u.sai.l} dari 7` : ['Miqat', 'Masuk Masjidil Haram', 'Tawaf', 'Maqam Ibrahim', 'Zamzam', 'Safa dan Marwah', 'Tahallul'][u.tahap]];
  return `<button class="strip" data-a="umrah"><span><b style="font-weight:500">${t}</b><br><span class="s">${s}</span></span>${I(ICO.go)}</button>`;
}

/* ---------- the schedule and the place of the phone do not fit: said right under the city. Never switches by itself. ---------- */
function placeNote() {
  if (waktuCocok(P.city)) return '';
  const card = (t, s, buttons, foot = '') => `<section class="card luar tanya"><h3>${t}</h3><p class="s">${s}</p><div class="duo">${buttons}</div>${foot}</section>`;
  const b = (v, t, soft) => `<button class="btn${soft ? ' quiet' : ''}" data-a="${v ? 'tanahsuci' : 'city'}"${v ? ` data-v="${esc(v)}"` : ''}>${esc(t)}</button>`;
  if (diTanahSuci(P.city) && !diLuarIndonesia()) {
    const home = CITIES.some(c => c.name === P.home) && P.home;
    return card('Sudah kembali ke Indonesia?', `Waktu ini masih untuk ${P.city}.`, (home ? b(home, `Pakai jadwal ${home}`) : '') + b('', 'Pilih kota lain', !!home));
  }
  if (!diTanahSuci(P.city) && jamSaudi()) return card('Kamu sedang di Tanah Suci?', `Waktu ini masih untuk ${esc(P.city)}. Pilih tempatmu sekarang.`, TANAH_SUCI.map(k => b(k, k)).join(''), '<p class="s">Di kota lain, ikuti adzan dan jadwal masjid di sana.</p>');
  return `<p class="note luar">Waktu ini untuk ${esc(P.city)}, bukan untuk tempatmu sekarang. Ikuti adzan dan jadwal masjid di sana.</p>`;
}

async function boot(old) {
  if (P.umrah) {
    umrah = await UmrahSimpan.baca().catch(() => null);
    // In the middle of an umrah the app opens where the pilgrim was, unless they left it with "Ke beranda", or is back in Indonesia:
    // then Beranda opens once, because that brings the paused reminders back.
    let home = false; try { home = !!localStorage.getItem('doa-jeda') && !diLuarIndonesia() && waktuCocok(P.city); } catch {}
    // Back with Makkah still chosen: Beranda asks. Also once, because a phone in Makkah may be kept on Indonesian time.
    if (diTanahSuci(P.city) && !diLuarIndonesia() && !P.homeAsked) { home = true; P.homeAsked = true; save(); }
    if (onUmrah() && !umrah.luar && !home) { location.replace('umrah.html'); return; }
  }
  try { const r = await fetch('content.json'); if (!r.ok) throw r.status; C = await r.json(); }
  catch { app.innerHTML = '<p class="wait">Isi doa belum bisa dimuat. Periksa koneksi, lalu buka lagi halaman ini.</p>'; return; }
  const h = location.hash.slice(1);
  if (old && old.V) { V = old.V; if (old.P) P = old.P; } else V.view = P.onboarded ? (['beranda', 'harian', 'doa'].includes(h) ? h : 'beranda') : 'mulai';
  if (V.flow && !C.flows[V.flow]?.screens[V.idx]) V.view = 'beranda';
  if (P.resume && !C.flows[P.resume.flow]?.screens[P.resume.idx]) P.resume = null;
  // The nights that were filled are forgotten after twelve days (see the privacy page).
  if (P.qadar) { for (const k of Object.keys(P.qadar)) if (+k < M().day - 12) delete P.qadar[k]; if (!Object.keys(P.qadar).length) delete P.qadar; save(); }
  if (P.zakat && C.ramadan && M().day > eid()) { delete P.zakat; save(); }
  draw();
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ V, P }));
hot?.ready ? hot.ready(boot) : boot(hot?.data);
}

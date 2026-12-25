// The check every content pack must pass: before it is published, and again on the phone before it is used.
// If anything is missing, the pack is refused and the app keeps the texts it already has.
export const FORMAT = 1;

const KINDS = ['read', 'adab', 'hajat', 'closing', 'amalan', 'divider'];
const PILLS = ['sahih', 'hasan', 'quran', 'ulama', 'atsar'];
// Flows the app opens by name.
const FLOWS = ['h04r', 'h04l', 'h04l7', 'dhuha', 'pr', 'pl', 'er', 'el', 'tr', 'tl', 'tg', 'sendiri', 'tidur', 'gelisah', 'takut', 'marah', 'utang', 'rezeki', 'sakit', 'jenguk', 'musibah', 'ortu', 'keluarga', 'nikmat', 'tahajud', 'sahur', 'fajar', 'rawatib', 'jumat', 'iqamah'];
// Screens quoted on the "Sekarang" card (FLOWINFO in app.js).
const QUOTED = [['pr', 4], ['er', 0], ['h04r', 2], ['dhuha', 0], ['tidur', 0], ['tahajud', 0], ['sahur', 0], ['fajar', 0], ['jumat', 0]];
const TIMES = ['malam', 'subuh', 'terbit', 'dhuha', 'dhuhaUtama', 'dhuhaEnd', 'dzuhur', 'ashar', 'maghrib', 'isya', 'tengah', 'sepertiga', 'imsak', 'batasMakan'];
// Ramadan is optional. A pack that has it must have all of it.
const EID = ['zakatfitrah', 'takbiran', 'pagiid', 'syawal'], EID_QUOTED = [['takbiran', 0], ['pagiid', 1]];
const RAMADAN = ['ramsahur', 'puasa', 'berbuka', 'tuanrumah', 'qadar'], TEN = ['qadarsedang', 'qadarpenuh', 'qadardzikir', 'itikaf', 'siapqadar'], RAMADAN_QUOTED = ['ramsahur', 'berbuka', 'qadar'];

const filled = v => typeof v === 'string' && v.trim() !== '';
const obj = v => v && typeof v === 'object' && !Array.isArray(v);
// A real date as day number, or NaN.
const dayOf = v => { const t = /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(v) : NaN; return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === v ? t / 86400000 : NaN; };
const arabic = v => filled(v) && /[\u0621-\u064A]/.test(v);

// The recitations of the umrah page (web/umrah-isi.json). Checked by the build only: they come with the app, not over the air.
export function checkUmrah(d) {
  const bad = [], need = (ok, msg) => { if (!ok) bad.push('umrah: ' + msg); };
  if (!obj(d) || !Array.isArray(d.putaran) || !Array.isArray(d.lintasan) || !obj(d.texts) || !obj(d.hadis) || !Array.isArray(d.themes)) return ['umrah: bukan isi umrah'];
  const pill = (p, at) => { need(['quran', 'sahih', 'hasan', 'atsar'].includes(p?.t), `${at}: derajat tidak dikenal`); need(filled(p?.ref), `${at}: rujukan kosong`); };
  const recite = (x, at) => { need(arabic(x?.ar), `${at}: teks Arab kosong`); need(filled(x?.tr), `${at}: Latin kosong`); need(filled(x?.arti), `${at}: arti kosong`); pill(x?.pill, at); };
  need(d.putaran.length === 7 && d.lintasan.length === 7, 'harus tujuh putaran dan tujuh lintasan');
  for (const k of ['putaran', 'lintasan']) d[k].forEach((x, i) => { recite(x, `${k} ${i + 1}`); need(filled(x?.n) && /^\d+(–\d+)?$/.test(x?.hal), `${k} ${i + 1}: nama atau halaman kosong`); });
  recite(d.hijau, 'hijau'); need(filled(d.hijau?.asal), 'hijau: asal kosong');
  for (const k of ['talbiyah', 'masuk', 'maqam', 'safa1', 'safa2', 'bukit', 'rabbana', 'takbir', 'baqi', 'keluar']) need(!!d.texts[k], `texts.${k}: tidak ada`);
  for (const [k, x] of Object.entries(d.texts)) recite(x, `texts.${k}`);
  for (const [k, x] of Object.entries(d.hadis)) { need(filled(x?.arti), `hadis.${k}: arti kosong`); pill(x?.pill, `hadis.${k}`); }
  for (const t of d.themes) { need(filled(t?.id) && filled(t.n) && filled(t.contoh), `themes.${t?.id}: tidak lengkap`); need(!t?.x || !!d.texts[t.x], `themes.${t?.id}: bacaan "${t?.x}" tidak ada`); }
  return bad;
}

export function checkPack(p) {
  const bad = [], need = (ok, msg) => { if (!ok) bad.push(msg); };
  if (!obj(p)) return ['bukan paket isi'];
  need(/^\d{4}-\d{2}-\d{2}(\.\d+)?$/.test(p.version || ''), 'version: bentuknya harus seperti 2026-12-24.2');
  need((p.format ?? 1) <= FORMAT, `format ${p.format}: butuh versi aplikasi yang lebih baru`);
  if (!obj(p.texts) || !obj(p.flows)) return [...bad, 'texts atau flows tidak ada'];

  for (const [k, t] of Object.entries(p.texts)) {
    need(arabic(t?.ar), `texts.${k}: teks Arab kosong`);
    need(filled(t?.tr), `texts.${k}: Latin kosong`);
    need(filled(t?.arti), `texts.${k}: arti kosong`);
    if (t?.arD) need(filled(t.ar2), `texts.${k}: ar2 kosong`);
    if (t?.trD) need(filled(t.tr2), `texts.${k}: tr2 kosong`);
  }
  const pill = (v, at) => {
    if (!obj(v) || !PILLS.includes(v.type)) return bad.push(`${at}: derajat tidak dikenal`);
    need(filled(v.ref), `${at}: rujukan kosong`);
    if (v.type !== 'ulama') need(filled(v.grade), `${at}: derajat kosong`);
    if (v.type === 'atsar') need(filled(v.grader), `${at}: penilai kosong`);
  };
  for (const k of FLOWS) need(Array.isArray(p.flows[k]?.screens) && p.flows[k].screens.length > 0, `flows.${k}: tidak ada`);
  for (const [k, f] of Object.entries(p.flows)) {
    need(filled(f?.name), `flows.${k}: nama kosong`);
    if (!Array.isArray(f?.screens)) { bad.push(`flows.${k}: screens tidak ada`); continue; }
    if (f.repeatFrom != null) need(!!f.screens[f.repeatFrom], `flows.${k}: repeatFrom salah`);
    f.screens.forEach((s, i) => {
      const at = `flows.${k}[${i}]`;
      need(KINDS.includes(s?.kind), `${at}: jenis layar tidak dikenal`);
      need(filled(s?.title), `${at}: judul kosong`);
      need(s?.stepNo >= 1 && s.stepNo <= s.stepTotal, `${at}: nomor langkah salah`);
      if (s?.malam) need(p.malam != null, `${at}: isi malam tidak ada`);
      else if (s?.kind === 'read') {
        need(!!p.texts[s.text], `${at}: bacaan "${s.text}" tidak ada`);
        pill(s.pill, `${at}.pill`);
      }
      if (s?.pill) need(filled(s.sheet?.text) && filled(s.sheet?.book), `${at}: lembar sumber tidak lengkap`);
      if (s?.info) {
        const n = s.info;
        pill(s.pill, `${at}.pill`);
        need((n.times || []).every(x => filled(x?.[0]) && TIMES.includes(x[1])), `${at}: waktu tidak dikenal`);
        need((n.rows || []).every(x => filled(x?.[0]) && filled(x[1])), `${at}: tabel tidak lengkap`);
        need((n.lines || []).every(filled), `${at}: keterangan kosong`);
      }
      if (s?.ilmuPill) pill(s.ilmuPill, `${at}.ilmuPill`);
      if (s?.tunggu != null) need(TIMES.includes(s.tunggu), `${at}: waktu tunggu tidak dikenal`);
      if (s?.lebih != null) { const l = s.lebih; need(filled(l?.judul) && filled(l?.ringkas) && Array.isArray(l?.isi) && l.isi.length > 0 && l.isi.every(x => filled(x?.t) && filled(x?.d)), `${at}: penjelasan tambahan tidak lengkap`); }
      if (s?.target != null) need(Number.isInteger(s.target) && s.target > 0, `${at}: hitungan salah`);
    });
  }
  const dates = (r, at) => {
    const awal = dayOf(r?.awal), n = r?.akhir == null ? 30 : dayOf(r.akhir) - awal + 1;
    need(!isNaN(awal), `${at}.awal: tanggal salah`);
    need(n === 29 || n === 30, `${at}.akhir: harus hari ke-29 atau ke-30`);
    need(typeof r?.pasti === 'boolean', `${at}.pasti: harus true atau false`);
  };
  if (p.ramadan != null) {
    dates(p.ramadan, 'ramadan');
    for (const k of RAMADAN) need(Array.isArray(p.flows[k]?.screens) && p.flows[k].screens.length > 0, `flows.${k}: tidak ada`);
  }
  // The calendars to choose from. The first is the one the app starts with, and must say the same as "ramadan".
  if (p.kalender != null) {
    const K = Array.isArray(p.kalender) ? p.kalender : [];
    need(K.length > 0 && K.every(k => filled(k?.id) && filled(k.nama)) && new Set(K.map(k => k?.id)).size === K.length, 'kalender: nama kosong atau dobel');
    K.forEach(k => dates(k, `kalender.${k?.id}`));
    need(['awal', 'akhir', 'pasti'].every(x => (K[0]?.[x] ?? null) === (p.ramadan?.[x] ?? null)), `kalender.${K[0]?.id}: harus sama dengan "ramadan"`);
  }
  if (p.malam != null) {
    need(Array.isArray(p.malam) && p.malam.length === 10 && p.malam.every((x, i) => x?.n === 21 + i), 'malam: harus sepuluh, urut dari 21');
    for (const x of Array.isArray(p.malam) ? p.malam : []) { const at = `malam.${x?.n}`; need(filled(x?.fokus) && filled(x?.kutipan), `${at}: judul atau kutipan kosong`); need(!!p.texts[x?.text], `${at}: bacaan "${x?.text}" tidak ada`); pill(x?.pill, `${at}.pill`); pill(x?.kutipanPill, `${at}.kutipanPill`); need(filled(x?.sheet?.text) && filled(x?.sheet?.book), `${at}: lembar sumber tidak lengkap`); }
    for (const k of TEN) need(Array.isArray(p.flows[k]?.screens) && p.flows[k].screens.length > 0, `flows.${k}: tidak ada`);
  }
  // Idulfitri: all four, or none; its date follows Ramadan's.
  const id = EID.some(k => p.flows[k]);
  if (id) { need(p.ramadan != null, 'Idulfitri: tanggal Ramadan tidak ada'); for (const k of EID) need(Array.isArray(p.flows[k]?.screens) && p.flows[k].screens.length > 0 && filled(p.flows[k].desc), `flows.${k}: tidak lengkap`); }
  for (const [k, i] of [...QUOTED, ...(p.ramadan != null ? RAMADAN_QUOTED.map(k => [k, 0]) : []), ...(id ? EID_QUOTED : [])]) { const s = p.flows[k]?.screens?.[i]; need(filled(s?.ilmu) && obj(s?.ilmuPill), `flows.${k}[${i}]: kutipan untuk Beranda tidak ada`); }
  for (const k of ['selesai', 'dekat']) { const a = p.ayat?.[k]; need(arabic(a?.ar) && filled(a?.tr) && filled(a?.arti) && filled(a?.ref), `ayat.${k}: tidak lengkap`); }
  for (const k of ['guide', 'adab']) need(Array.isArray(p[k]) && p[k].length > 0 && p[k].every(g => filled(g.t) && filled(g.d) && filled(g.ref)), `${k}: tidak lengkap`);
  return bad;
}

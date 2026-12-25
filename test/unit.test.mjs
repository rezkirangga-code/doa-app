import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { checkPack } from '../src/pack.js';
import { contentStore } from '../src/update.js';
import { planPagi, planMalam, FIRST_ID } from '../src/plan.js';

import { nearest, moved } from '../src/location.js';

const text = readFileSync(new URL('../web/content.json', import.meta.url), 'utf8'), pack = () => JSON.parse(text);
const sha = async t => createHash('sha256').update(t).digest('hex');
execFileSync('node', ['scripts/build.mjs', '--fake'], { stdio: 'pipe' });
const { Engine, CITIES } = vm.runInThisContext(['adhan.umd.min.js', 'engine.js'].map(f => readFileSync('www-test/' + f, 'utf8')).join('\n;') + '\n;({ Engine, CITIES })');

test('the current texts pass the check', () => assert.deepEqual(checkPack(pack()), []));
test('a pack with something missing is refused', () => {
  const cases = [p => { p.texts['ayat-kursi'].ar = ' '; }, p => { p.texts.tasbih.tr = ''; }, p => { p.texts.tahmid.arti = ''; }, p => { p.flows.pr.screens.find(s => s.pill).pill.ref = ''; }, p => { p.flows.pr.screens.find(s => s.pill).pill.grade = ''; }, p => { delete p.texts.istighfar; }, p => { delete p.flows.tidur; }, p => { delete p.flows.iqamah; }, p => { p.flows.fajar.screens[0].pill.ref = ''; }, p => { p.flows.tahajud.screens[0].info.times = [['Mulai', 'siang']]; }, p => { p.format = 2; }, p => { p.version = 'baru'; }, p => { p.flows.pr.screens[4].ilmu = ''; }];
  cases.forEach((f, i) => { const p = pack(); f(p); assert.ok(checkPack(p).length, 'case ' + i); });
  for (const x of [null, [], {}, 'x']) assert.ok(checkPack(x).length);
});

test('Ramadan in a pack is optional, but never half', () => {
  const plain = p => { for (const k of ['ramsahur', 'puasa', 'berbuka', 'tuanrumah', 'qadar', 'zakatfitrah', 'takbiran', 'pagiid', 'syawal']) delete p.flows[k]; delete p.ramadan; delete p.kalender; return p; };
  assert.deepEqual(checkPack(plain(pack())), []);
  const screen = (o = {}) => ({ kind: 'amalan', title: 'x', ilmu: 'x', ilmuPill: { type: 'sahih', grade: 'Sahih', ref: 'x 1' }, pill: { type: 'sahih', grade: 'Sahih', ref: 'x 1' }, info: { times: [['Imsak', 'imsak'], ['Batas makan', 'batasMakan']], lines: ['x'] }, sheet: { text: 'x', book: 'x' }, stepNo: 1, stepTotal: 1, ...o });
  const full = (f = () => {}) => { const p = plain(pack()); p.ramadan = { awal: '2027-02-08', akhir: null, pasti: false }; for (const k of ['ramsahur', 'puasa', 'berbuka', 'tuanrumah', 'qadar']) p.flows[k] = { name: k, screens: [screen()] }; f(p); return checkPack(p); };
  assert.deepEqual(full(), []);
  for (const akhir of ['2027-03-08', '2027-03-09']) assert.deepEqual(full(p => { p.ramadan = { awal: '2027-02-08', akhir, pasti: true }; }), []);
  const bad = [p => { p.ramadan.awal = '2027-02-30'; }, p => { p.ramadan.awal = '8 Feb'; }, p => { p.ramadan.akhir = '2027-03-07'; }, p => { p.ramadan.akhir = '2027-03-10'; }, p => { p.ramadan.akhir = 'nanti'; }, p => { delete p.ramadan.pasti; }, p => { delete p.flows.qadar; }, p => { delete p.flows.berbuka.screens[0].ilmu; }, p => { p.flows.berbuka.screens[0].tunggu = 'buka'; }, p => { p.flows.berbuka.screens[0].lebih = { judul: 'x', ringkas: 'x', isi: [] }; }, p => { p.flows.berbuka.screens[0].lebih = { judul: '', ringkas: 'x', isi: [{ t: 'x', d: 'x' }] }; }];
  bad.forEach((f, i) => assert.ok(full(f).length, 'case ' + i));
});
test('Idulfitri in a pack: all four flows or none, and a report of a Companion names who judged it', () => {
  const try_ = f => { const p = pack(); f(p); return checkPack(p); }, eid = ['zakatfitrah', 'takbiran', 'pagiid', 'syawal'];
  assert.deepEqual(try_(p => eid.forEach(k => delete p.flows[k])), []);
  for (const k of eid) { assert.ok(try_(p => { delete p.flows[k]; }).length, k); assert.ok(try_(p => { p.flows[k].screens = []; }).length, k); }
  for (const f of [p => { p.flows.takbiran.screens[0].pill.grader = null; }, p => { p.flows.takbiran.screens[0].pill.grade = ''; }, p => { delete p.texts['takbir-hari-raya']; }, p => { delete p.flows.pagiid.screens[1].ilmuPill; }]) assert.ok(try_(f).length);
  const pills = eid.flatMap(k => pack().flows[k].screens.flatMap(s => [s.pill, s.ilmuPill])).filter(x => x?.type === 'atsar'); assert.equal(pills.length, 5);
});
test('the calendars in a pack: real dates, 29 or 30 days or still open, and Kemenag the same as "ramadan"', () => {
  const try_ = f => { const p = pack(); f(p); return checkPack(p); }, both = (p, x) => { Object.assign(p.ramadan, x); Object.assign(p.kalender[0], x); };
  assert.deepEqual(pack().kalender.map(k => [k.id, k.awal, k.akhir]), [['kemenag', '2027-02-08', null], ['muhammadiyah', '2027-02-08', '2027-03-08']]);
  for (const akhir of ['2027-03-08', '2027-03-09', null]) assert.deepEqual(try_(p => both(p, { akhir, pasti: true })), []);
  assert.deepEqual(try_(p => { delete p.kalender; }), []);
  const bad = [p => { p.kalender = []; }, p => { p.kalender = {}; }, p => { p.kalender[1].id = 'kemenag'; }, p => { p.kalender[1].nama = ''; }, p => { p.kalender[1].akhir = '2027-03-10'; }, p => { p.kalender[1].akhir = '2027-03-07'; }, p => { p.kalender[1].awal = '2027-02-30'; }, p => { delete p.kalender[1].pasti; }, p => { p.ramadan.akhir = '2027-03-09'; }, p => { p.kalender[0].akhir = '2027-03-09'; }, p => { p.kalender[0].pasti = true; }, p => { p.kalender.reverse(); }, p => { delete p.ramadan; }, p => { p.kalender[0] = null; }];
  bad.forEach((f, i) => assert.ok(try_(f).length, 'case ' + i));
});

const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m }; };
const next = (version, change = () => {}) => { const p = pack(); p.version = version; change(p); return JSON.stringify(p); };
async function setup({ serial = 1 } = {}) {
  const files = {}, storage = memory();
  const publish = async (serial, t, extra = {}) => { const v = JSON.parse(t).version; files[v + '.json'] = t; files['manifest.json'] = JSON.stringify({ serial, version: v, file: v + '.json', sha256: await sha(t), ...extra }); };
  const fetch = async u => { const f = u.split('/').pop(); return { ok: f in files, status: 404, text: async () => files[f] }; };
  const make = (bundledSerial = serial, f = fetch) => contentStore({ storage, fetch: f, sha256: sha, base: 'https://x.test/content/', bundled: { pack: pack(), release: { serial: bundledSerial } } });
  return { files, storage, publish, make };
}
test('a corrected word reaches the app and survives a restart', async () => {
  const s = await setup(), a = s.make(); await a.active();
  await s.publish(2, next('2026-12-25', p => { p.texts.istighfar.arti = 'Diperbaiki.'; }));
  assert.equal((await a.check()).status, 'updated');
  assert.equal((await s.make().active()).texts.istighfar.arti, 'Diperbaiki.');
  assert.equal((await a.check()).status, 'current');
});
test('rollback to an older version works', async () => {
  const s = await setup(), a = s.make(); await a.active();
  await s.publish(2, next('2026-12-26')); await a.check();
  await s.publish(3, text);
  assert.equal((await a.check()).version, pack().version);
  assert.equal((await s.make().active()).version, pack().version);
});
test('a damaged, incomplete or missing download changes nothing', async () => {
  const s = await setup(), a = s.make(); await a.active();
  await s.publish(2, next('2026-12-25'), { sha256: '0'.repeat(64) }); assert.equal((await a.check()).status, 'rejected');
  await s.publish(2, next('2026-12-25', p => { p.texts.istighfar.ar = ''; })); assert.equal((await a.check()).status, 'rejected');
  s.files['manifest.json'] = '<html>login wifi</html>'; assert.equal((await a.check()).status, 'rejected');
  await s.publish(2, next('2026-12-25')); delete s.files['2026-12-25.json']; assert.equal((await a.check()).status, 'offline');
  const off = s.make(1, async () => { throw new TypeError('no network'); }); await off.active(); assert.equal((await off.check()).status, 'offline');
  assert.equal((await s.make().active()).version, pack().version); assert.equal(s.storage.m.size, 0);
});
test('texts damaged in storage fall back to the bundled ones', async () => {
  const s = await setup(), a = s.make(); await a.active(); await s.publish(2, next('2026-12-25')); await a.check();
  const v = JSON.parse(s.storage.getItem('doa-isi')); v.text = v.text.replace('أَ', 'إِ'); s.storage.setItem('doa-isi', JSON.stringify(v));
  assert.equal((await s.make().active()).version, pack().version);
});
test('a newer app replaces an older download', async () => {
  const s = await setup(), a = s.make(); await a.active(); await s.publish(2, next('2026-12-25')); await a.check();
  assert.equal((await s.make(5).active()).version, pack().version);
});

test('reminders fall between Subuh and sunrise, in all 514 places, in every month', () => {
  assert.equal(CITIES.length, 514); assert.equal(new Set(CITIES.map(c => c.name)).size, 514);
  for (const city of CITIES) for (let m = 0; m < 12; m++) for (const after of [15, 30, 45]) {
    const [x] = planPagi({ engine: Engine, city, now: Date.UTC(2027, m, 20, 12), after, days: 2 }), t = Engine.milestones(city, x.day);
    assert.ok(x.at > t.subuh && x.at <= t.terbit - 15 * 60000, city.name);
    for (let i = 1; i < 7; i++) { const o = ['subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya']; assert.ok(t[o[i]] > t[o[i - 1]], city.name); }
  }
});
test('no prayer starts earlier than Kemenag, all 514 places', () => {
  const kota = JSON.parse(readFileSync('kota/kota.json', 'utf8')).kota, keys = ['subuh', 'terbit', 'dhuha', 'dzuhur', 'ashar', 'maghrib', 'isya'], rows = [];
  for (const l of readFileSync('kota/uji-solstis.csv', 'utf8').trim().split('\n').slice(1)) { const [, kode, date, , ...t] = l.trim().split(','); rows.push([kota.find(k => k[0] === kode)[1], date, t.map(x => x.replace(':', ''))]); }
  for (const l of readFileSync('kota/uji-5-maret.txt', 'utf8').trim().split('\n')) { const [n, t] = l.trim().split('|'); rows.push([n.replace('Kab Administrasi', 'Kab').replace(/^Kab /, 'Kab. '), '2026-03-05', t.split(' ')]); }
  const N = s => s.toUpperCase().replace(/[^A-Z]/g, ''), other = { 'KAB. KEPULAUAN SIAU TAGULANDANG BIARO': 'KAB. KEP. SIAU TAGULANDANG BIARO', 'KAB. OGAN KOMERING ILIR': 'KAB. OGAN KOMERING', 'KAB. MALUKU TENGGARA BARAT': 'KAB. KEPULAUAN TANIMBAR', 'KAB. MAMUJU UTARA': 'KAB. PASANGKAYU', 'KOTA JAKARTA': 'JAKARTA PUSAT' };
  for (const l of readFileSync('kota/uji-20-feb-2027.txt', 'utf8').trim().split('\n')) { const [n, t] = l.split('|'), k = kota.find(k => N(k[1]) === N(other[n] || n)); assert.ok(k, n); rows.push([k[1], '2027-02-20', t.split(' ')]); }
  assert.equal(new Set(rows.map(r => r[0])).size, 514);
  const late = []; let checks = 0, widest = 0;
  for (const [name, date, times] of rows) {
    const city = CITIES.find(c => c.name === name); assert.ok(city, name); assert.equal(times.length, 7);
    const got = Engine.kemenagDay(city, Date.parse(date) / 86400000);
    const limit = Math.round(((got.imsak + 10 * Engine.MIN) / 60000 + city.tz * 60) % 1440) - (+times[0].slice(0, 2) * 60 + +times[0].slice(2));
    assert.ok(limit <= 0, `${name} ${date} eating limit ${limit}`); widest = Math.min(widest, limit);
    keys.forEach((k, i) => { const min = Math.round((got[k] / 60000 + city.tz * 60) % 1440), d = min - (+times[i].slice(0, 2) * 60 + +times[i].slice(2)); checks++; if (k === 'terbit') assert.ok(d <= 0, `${name} ${date} terbit ${d}`); else assert.ok(d >= 0, `${name} ${date} ${k} ${d}`); if (Math.abs(d) > 2) late.push(name); });
  }
   console.log(rows.length, 'daily schedules,', checks, 'times checked; eating limit 0 to', -widest, 'minutes before the official Subuh; more than 2 minutes off:', [...new Set(late)].join(', ') || 'none');
  // Known: the official times here fit a point further east. Our prayer starts stay 4 to 6 minutes later on purpose, never early.
  assert.deepEqual([...new Set(late)].sort(), ['Kab. Empat Lawang', 'Kab. Konawe Kepulauan', 'Kab. Nias Utara']);
});
test('no reminder for a day already done, or a time already past', () => {
  const city = CITIES.find(c => c.name === 'Jakarta Selatan'), day = Math.floor((Date.UTC(2026, 11, 24, 0) + city.tz * 3600000) / Engine.DAY), sub = Engine.milestones(city, day).subuh;
  const p = (now, done) => planPagi({ engine: Engine, city, now, after: 30, done })[0].id - FIRST_ID - day;
  assert.equal(p(sub - 60000), 0); assert.equal(p(sub - 60000, { [day]: { pagi: 1 } }), 1); assert.equal(p(sub + 40 * 60000), 1);
});

test('iPhone keeps at most 64 waiting notifications: the plan and the trial reminder fit, in every place and month', () => {
  for (const city of CITIES) for (let m = 0; m < 12; m++) {
    const plan = planPagi({ engine: Engine, city, now: Date.UTC(2027, m, 1, 12), after: 30 });
    assert.ok(plan.length + 1 <= 64, city.name); assert.equal(new Set(plan.map(x => x.id)).size, plan.length);
  }
});

test('last ten nights: before Isya but after Maghrib, or well before Subuh; filled nights skipped; all fits on an iPhone', () => {
  const first = Date.UTC(2027, 1, 27) / Engine.DAY, nights = Array.from({ length: 10 }, (_, i) => ({ d: first + i, n: 21 + i, fokus: 'x' })), now = Date.UTC(2027, 1, 26);
  for (const city of CITIES) for (const at of ['isya', 'tarawih']) {
    const plan = planMalam({ engine: Engine, city, now, nights, at }); assert.equal(plan.length, 10, city.name);
    for (const x of plan) { const t = Engine.milestones(city, x.d); assert.ok(at === 'isya' ? x.at > t.maghrib && x.at < t.isya : x.at > t.isya && x.at < Engine.milestones(city, x.d + 1).subuh - 4 * 3600000, `${city.name} ${at}`); }
    const pagi = planPagi({ engine: Engine, city, now, after: 30 }); assert.ok(plan.length + pagi.length + 1 <= 64); assert.equal(new Set([...plan, ...pagi].map(x => x.id)).size, plan.length + pagi.length);
    assert.deepEqual(planMalam({ engine: Engine, city, now, nights, at, done: { [first + 2]: 1 } }).map(x => x.n), [21, 22, 24, 25, 26, 27, 28, 29, 30]);
  }
});

test('location: nearest city in the phone\'s time zone, never a wrong zone', () => {
  const n = (lat, lon, tz) => nearest(CITIES, { lat, lon }, tz);
  for (const c of CITIES) { const x = n(c.lat + .003, c.lon - .003, c.tz); assert.ok([x.city, ...x.others].some(o => o.name === c.name), c.name); }
  assert.equal(n(3.14, 101.69, 8), null, 'Kuala Lumpur'); assert.equal(n(1.35, 103.82, 8), null, 'Singapura'); assert.equal(n(21.4, 39.8, 3), null, 'Makkah');
  assert.ok([n(-6.36, 106.83, 7).city, ...n(-6.36, 106.83, 7).others].some(c => c.name === 'Kota Depok'), 'Jagakarsa border');
  const m = (lat, lon, cur, no) => moved(CITIES, { lat, lon }, 7, cur, no)?.city.name;
  assert.equal(m(-6.92, 107.61, 'Jakarta Selatan'), 'Kota Bandung'); assert.equal(m(-6.92, 107.61, 'Jakarta Selatan', 'Kota Bandung'), undefined);
  assert.equal(m(-6.19, 106.82, 'Jakarta Selatan'), undefined, 'neighbouring city: no question'); assert.equal(m(-6.92, 107.61, 'Kota Bandung'), undefined);
});

test('publishing: version must change, bad texts stop, rollback raises the serial', () => {
  const root = mkdtempSync(join(tmpdir(), 'doa-')); mkdirSync(join(root, 'web'));
  const put = t => writeFileSync(join(root, 'web/content.json'), t), man = () => JSON.parse(readFileSync(join(root, 'public/content/manifest.json'), 'utf8'));
  const run = (...a) => execFileSync('node', ['scripts/publish-content.mjs', ...a], { env: { ...process.env, DOA_ROOT: root }, stdio: 'pipe' });
  put(text); run(); run(); assert.equal(man().serial, 1);
  put(next(pack().version, p => { p.texts.istighfar.arti = 'x'; })); assert.throws(() => run());
  put(next('2026-12-25', p => { p.texts.istighfar.ar = ''; })); assert.throws(() => run());
  put(next('2026-12-25')); run(); assert.deepEqual([man().serial, man().version], [2, '2026-12-25']);
  run('--use', pack().version); assert.deepEqual([man().serial, man().version], [3, pack().version]);
});

test('every letter and mark is covered by a bundled font range', () => {
  execFileSync('node', ['scripts/build.mjs', '--fake'], { stdio: 'pipe' });
  const css = readFileSync('www-test/fonts.css', 'utf8'), ranges = {};
  for (const m of css.matchAll(/family: '([^']+)'[\s\S]*?unicode-range: ([^;]+);/g)) (ranges[m[1]] ||= []).push(...m[2].split(',').map(r => r.trim().slice(2).split('-').map(h => parseInt(h, 16))));
  const has = (f, c) => ranges[f].some(([a, b = a]) => c >= a && c <= b), miss = new Set();
  const see = (s, f) => { for (const ch of s || '') { const c = ch.codePointAt(0); if (c > 32 && !has(f, c) && !has('Amiri', c)) miss.add(f + ' ' + ch + ' U+' + c.toString(16)); } };
  for (const t of Object.values(pack().texts)) { see(t.ar + (t.arD || '') + (t.ar2 || ''), 'Amiri'); see(t.tr + (t.trD || '') + (t.tr2 || ''), 'Literata'); see(t.arti, 'Source Sans 3'); }
  assert.deepEqual([...miss], []);
});

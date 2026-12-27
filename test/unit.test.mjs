import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { checkPack, checkUmrah } from '../src/pack.js';
import { contentStore } from '../src/update.js';
import { planPagi, planMalam, FIRST_ID } from '../src/plan.js';

import { nearest, moved } from '../src/location.js';

const text = readFileSync(new URL('../web/content.json', import.meta.url), 'utf8'), pack = () => JSON.parse(text);
const sha = async t => createHash('sha256').update(t).digest('hex');
execFileSync('node', ['scripts/build.mjs', '--fake'], { stdio: 'pipe' });
execFileSync('node', ['scripts/build.mjs', '--fake', '--release'], { stdio: 'pipe', env: { ...process.env, TEST_CONTACT: 'uji@example.com' } });
const { Engine, CITIES } = vm.runInThisContext(['adhan.umd.min.js', 'engine.js'].map(f => readFileSync('www-test/' + f, 'utf8')).join('\n;') + '\n;({ Engine, CITIES })');

const all = dir => Object.fromEntries(readdirSync(dir, { withFileTypes: true }).filter(f => f.isFile()).map(f => [f.name, readFileSync(join(dir, f.name), 'utf8')]));
test('a test build has every test tool, a release build has none', () => {
  const uji = all('www-test'), rilis = all('www-test-rilis'), has = (www, w) => Object.keys(www).filter(f => www[f].includes(w));
  assert.deepEqual(Object.keys(rilis), Object.keys(uji));
  for (const w of ['Versi uji', 'versi uji', 'Coba waktu lain', 'Waktu contoh', 'atatan uji', 'Tulis catatan', 'Simpan catatan', 'Coba, muncul 1 menit lagi', 'Percobaan pengingat', 'Catatan pengingat', 'catatan pengingat', 'kemunculannya', 'remindtest', 'copylog', 'noteSheet', 'savenote', 'data-a="note"', 'data-a="time"', "round('note'"]) {
    assert.ok(has(uji, w).length, `the test build lost: ${w}`); assert.deepEqual(has(rilis, w), [], `the release still has: ${w}`);
  }
  assert.ok(uji['privasi.txt'].includes('catatan kapan pengingat muncul') && !rilis['privasi.txt'].includes('kapan pengingat muncul'));
  assert.ok(rilis['privasi.txt'].includes('“Laporkan kesalahan” membuka aplikasi email') && !uji['privasi.txt'].includes('Laporkan kesalahan'));
  for (const www of [uji, rilis]) assert.ok(!/<!--|\{\{/.test(www['privasi.txt'] + www['ketentuan.txt']));
  // What the umrah part keeps on the phone, and whose words are said between the green lights: the owner's own sentences.
  for (const www of [uji, rilis]) {
    assert.ok(www['privasi.txt'].includes('<li>Jika kamu menyalakan “Aku akan umrah”: titipan doa (nama dan isinya), tanggal berangkat (jika diisi), doa yang kamu tulis, serta hitungan putaran dan lintasan beserta waktunya. Semuanya hanya di ponsel ini (dan di cadangan iPhone-mu, jika dinyalakan), sampai kamu menghapusnya.</li>'));
    assert.ok(www['privasi.txt'].includes('<p>Di luar bagian umrah, doa dan hajat yang kamu sampaikan sendiri tidak pernah diminta untuk ditulis dan tidak disimpan.'));
    assert.ok(www['ketentuan.txt'].includes('ditambah 1 menit untuk kehati-hatian. Untuk Makkah dan Madinah kami memakai kaidah Umm al-Qura, kalender resmi Arab Saudi.'));
    assert.ok(www['ketentuan.txt'].includes("Doa di antara lampu hijau saat sai juga berasal dari sahabat, Ibnu Mas'ud, bukan sabda Nabi ﷺ, dan diberi label yang sama."));
    assert.ok(www['app.js'].includes('dan amalan sahabat di Idulfitri dan sai.'));
  }
  assert.ok(rilis['privasi.txt'].includes('mailto:uji@example.com'));
  // Nothing else may disappear with them: every other action and screen of the app is still there, and the texts are the same.
  const actions = t => Object.keys(new Function('s', `with (s) { return (${/const A = (\{[^]*?\n\});\n/.exec(t)[1]}); }`)(new Proxy({}, { has: () => true, get: (_, k) => k === Symbol.unscopables ? undefined : () => {} })));
  const a = actions(uji['app.js']), b = actions(rilis['app.js']); assert.ok(a.length > 40);
  assert.deepEqual(a.filter(x => !b.includes(x)), ['time', 'note', 'cat', 'savenote', 'delnote', 'copy']); assert.deepEqual(b.filter(x => !a.includes(x)), ['report']);
  const names = t => [...t.matchAll(/^(?:async )?(?:function |const |let )(\w+)/gm)].map(x => x[1]); assert.ok(names(uji['app.js']).length > 60);
  assert.deepEqual(names(uji['app.js']).filter(x => !names(rilis['app.js']).includes(x)), ['CATS', 'noteSheet']);
  const plain = t => t.replaceAll('<a href="mailto:uji@example.com">uji@example.com</a>', '<mark>[email kontak, diisi sebelum rilis]</mark>');
  for (const f of ['content.json', 'engine.js', 'app.css', 'native.css', 'icons.js', 'fonts.css', 'ketentuan.txt']) assert.equal(plain(rilis[f]), uji[f], f);
  assert.equal(JSON.parse(rilis['config.json']).release, true); assert.equal(JSON.parse(uji['config.json']).release, undefined);
});
test('a release build stops without a contact address, a test build goes on', () => {
  // In a copy, so the real settings and the real www/ stay as they are.
  const dir = mkdtempSync(join(tmpdir(), 'rilis-')); for (const d of ['web', 'src', 'scripts', 'legal', 'public', 'test', 'package.json', 'app.config.json']) cpSync(d, join(dir, d), { recursive: true }); symlinkSync(join(process.cwd(), 'node_modules'), join(dir, 'node_modules'));
  const cfg = JSON.parse(readFileSync('app.config.json', 'utf8')), run = (contact, args = ['--release'], env = {}) => {
    writeFileSync(join(dir, 'app.config.json'), JSON.stringify({ ...cfg, contact }));
    const r = spawnSync('node', ['scripts/build.mjs', ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, TEST_CONTACT: '', ...env } }); return { code: r.status, out: r.stdout + r.stderr };
  };
  for (const c of ['', ' ', 'belum ada', 'nama@', undefined]) { const r = run(c); assert.equal(r.code, 1, c); assert.match(r.out, /"contact" di app\.config\.json belum diisi/); assert.ok(!existsSync(join(dir, 'www'))); }
  assert.equal(run('', ['--release'], { TEST_CONTACT: 'uji@example.com' }).code, 1, 'the address of the tests must never reach a real release');
  assert.equal(run('', []).code, 0); assert.ok(readFileSync(join(dir, 'www/app.js'), 'utf8').includes('Versi uji'));
  assert.equal(run('uji@example.com').code, 0); const www = all(join(dir, 'www')); assert.ok(!www['app.js'].includes('Versi uji') && www['native.js'].includes('uji@example.com'));
  assert.ok(!readFileSync(join(dir, 'public/privasi.html'), 'utf8').includes('atatan uji'));
});
test('App Store: the privacy manifest and the answer about encryption are in the project, and still true', () => {
  const ios = f => readFileSync('ios/App/' + f, 'utf8'), manifest = ios('App/PrivacyInfo.xcprivacy'), project = ios('App.xcodeproj/project.pbxproj');
  assert.match(manifest, /<key>NSPrivacyTracking<\/key>\s*<false\/>/); assert.match(manifest, /<key>NSPrivacyCollectedDataTypes<\/key>\s*<array\/>/);
  assert.deepEqual([...manifest.matchAll(/<string>(.*?)<\/string>/g)].map(x => x[1]), ['NSPrivacyAccessedAPICategoryUserDefaults', 'CA92.1']);
  const id = /(\w{24}) \/\* PrivacyInfo\.xcprivacy in Resources \*\/ = /.exec(project)[1], resources = /504EC3021FED79650016851F \/\* Resources \*\/ = \{[^}]*\}/.exec(project)[0]; assert.ok(resources.includes(id));
  assert.match(ios('App/Info.plist'), /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
  // The functions Apple wants a reason for, and encryption other than the system's HTTPS and a checksum: in our own code and in every plugin that goes into the app.
  const files = (dir, ok) => readdirSync(dir, { withFileTypes: true, recursive: true }).filter(f => f.isFile() && ok.test(f.name) && !/\/[Tt]ests?\b|\/androidTest\b|\w+Tests\b/.test(f.parentPath)).map(f => [join(f.parentPath, f.name), readFileSync(join(f.parentPath, f.name), 'utf8')]);
  const REASON = { UserDefaults: /UserDefaults/, boot: /systemUptime|mach_absolute_time/, files: /creationDate|modificationDate|contentModificationDate|NSFileCreationDate|NSFileModificationDate|\b[fl]?stat(at)?\(|getattrlist/, disk: /volumeAvailableCapacity|systemFreeSize|systemSize|statv?fs/, keyboard: /activeInputModes/ };
  const CRYPTO = /CCCrypt|CCHmac|CryptoKit|SecKey|SecEncrypt|javax\.crypto|java\.security\.(Key|Signature)|subtle\.(encrypt|decrypt|sign|verify|importKey|deriveKey|deriveBits|generateKey|wrapKey)|crypto-js|libsodium|openssl/i;
  const uses = src => Object.keys(REASON).filter(k => src.some(([, t]) => REASON[k].test(t)));
  const own = files('ios/App/App', /\.swift$/); assert.deepEqual(uses(own), ['UserDefaults']);
  const parts = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies), code = [...files('src', /\.js$/), ...files('web', /\.(js|html)$/), ...own, ...files('android/app/src/main', /\.java$/)];
  for (const p of parts) {
    const src = files('node_modules/' + p, /\.(swift|m|mm|h|java|kt)$/), has = files('node_modules/' + p, /\.xcprivacy$/).length; code.push(...src);
    if (/\/(android|core)$/.test(p)) continue;
    assert.ok(src.some(([f]) => f.endsWith('.swift')), p); if (p === '@capacitor/ios') assert.ok(has >= 2, 'Capacitor and Cordova bring their own manifest'); else if (uses(src.filter(([f]) => !/\.(java|kt)$/.test(f))).length) assert.ok(has, `${p} needs a manifest`);
  }
  assert.ok(code.length > 100); assert.deepEqual(code.filter(([, t]) => CRYPTO.test(t)).map(x => x[0]), []);
});

test('App Store: the check on the built iPhone app finds what is missing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'app-')), app = join(dir, 'App.app'), src = join(dir, 'paket'), manifest = readFileSync('ios/App/App/PrivacyInfo.xcprivacy', 'utf8'), info = readFileSync('ios/App/App/Info.plist', 'utf8');
  const good = () => { for (const f of ['Capacitor', 'Cordova']) { mkdirSync(join(app, `Frameworks/${f}.framework`), { recursive: true }); writeFileSync(join(app, `Frameworks/${f}.framework/PrivacyInfo.xcprivacy`), manifest); }
    writeFileSync(join(app, 'PrivacyInfo.xcprivacy'), manifest); writeFileSync(join(app, 'Info.plist'), info); mkdirSync(join(src, 'lokasi'), { recursive: true }); writeFileSync(join(src, 'lokasi/a.swift'), 'let x = 1'); };
  const run = () => spawnSync('python3', ['scripts/ios-toko.py', app, src], { encoding: 'utf8' });
  good(); assert.equal(run().status, 0, run().stdout);
  const wrong = { 'manifest is inside': () => rmSync(join(app, 'PrivacyInfo.xcprivacy')), 'the same as in the project': () => writeFileSync(join(app, 'PrivacyInfo.xcprivacy'), manifest.replace('<false/>', '<true/>')), 'CA92.1': () => writeFileSync(join(app, 'PrivacyInfo.xcprivacy'), manifest.replace('CA92.1', '1C8F.1')),
    'answer about encryption': () => writeFileSync(join(app, 'Info.plist'), info.replace('ITSAppUsesNonExemptEncryption', 'X')), 'Cordova brings': () => rmSync(join(app, 'Frameworks/Cordova.framework/PrivacyInfo.xcprivacy')), 'needs a manifest for UserDefaults': () => writeFileSync(join(src, 'lokasi/a.swift'), 'UserDefaults.standard') };
  for (const [say, f] of Object.entries(wrong)) { good(); f(); const r = run(); assert.equal(r.status, 1, say); assert.ok(r.stdout.split('\n').some(l => l.startsWith('error:') && l.includes(say)), say + '\n' + r.stdout + r.stderr); }
});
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
  assert.equal(CITIES.length, 516); assert.equal(new Set(CITIES.map(c => c.name)).size, 516); assert.equal(CITIES.filter(c => c.metode).length, 2);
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
  assert.equal(n(3.14, 101.69, 8), null, 'Kuala Lumpur'); assert.equal(n(1.35, 103.82, 8), null, 'Singapura'); assert.equal(n(21.4, 39.8, 3).city.name, 'Makkah');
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

test('umrah: a recitation without Arabic, Latin, meaning, source or grade stops the build', () => {
  const now = JSON.parse(readFileSync('web/umrah-isi.json', 'utf8')), bad = f => { const d = structuredClone(now); f(d); return checkUmrah(d); };
  assert.deepEqual(checkUmrah(now), []);
  const all = d => [...d.putaran, ...d.lintasan, d.hijau, ...Object.values(d.texts)]; assert.ok(all(now).length > 25);
  all(now).forEach((_, i) => {
    for (const k of ['ar', 'tr', 'arti', 'pill']) { assert.ok(bad(d => { delete all(d)[i][k]; }).length, `${i} ${k}`); assert.ok(bad(d => { all(d)[i][k] = ''; }).length, `${i} ${k} empty`); }
    for (const k of ['t', 'ref']) assert.ok(bad(d => { all(d)[i].pill[k] = ''; }).length, `${i} pill.${k}`);
  });
  for (const k of Object.keys(now.hadis)) { assert.ok(bad(d => { d.hadis[k].arti = ''; }).length); assert.ok(bad(d => { d.hadis[k].pill.ref = ''; }).length); }
  assert.ok(bad(d => d.putaran.pop()).length); assert.ok(bad(d => { delete d.texts.talbiyah; }).length); assert.ok(checkUmrah(null).length);
  const dir = mkdtempSync(join(tmpdir(), 'umrah-')); for (const d of ['web', 'src', 'scripts', 'legal', 'public', 'test', 'package.json', 'app.config.json']) cpSync(d, join(dir, d), { recursive: true }); symlinkSync(join(process.cwd(), 'node_modules'), join(dir, 'node_modules'));
  const d = structuredClone(now); d.texts.rabbana.arti = ' '; writeFileSync(join(dir, 'web/umrah-isi.json'), JSON.stringify(d));
  const r = spawnSync('node', ['scripts/build.mjs'], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 1); assert.match(r.stderr, /umrah-isi\.json ditolak:\numrah: texts\.rabbana: arti kosong/);
});
test('umrah: no recitation is typed in the page, the quotes have a source, nothing of the prototype is left', () => {
  const js = readFileSync('web/umrah.js', 'utf8') + readFileSync('web/umrah-gambar.js', 'utf8') + readFileSync('web/umrah.html', 'utf8');
  assert.deepEqual([...new Set(js.match(/[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/g))].sort(), ['\u06DA', 'ﷺ']); // the pause mark is only looked for, to give it room
  for (const [, x] of js.matchAll(/pil\(\{([^}]*)\}\)/g)) assert.match(x, /t:'(sahih|hasan|quran|atsar)'.*ref:'[^']+'|by:'[^']+',ref:'[^']+'/, x);
  assert.equal(js.match(/pil\(\{/g).length, 8);
  for (const w of ['Uji:', 'rototipe', 'hanya contoh', 'window.claude', 'Nadia', 'Undang', 'Kabari', 'Akun', 'localStorage', 'http://', 'navigator.geolocation', 'innerHTML=S']) assert.ok(!js.includes(w), w);
  assert.equal(js.match(/CEPAT\s*=/g).length, 1); // the limit of 60 seconds is in one place
});
test('umrah: in the app with its own fonts and phone layer, the same in a test build and a release', () => {
  const uji = all('www-test'), rilis = all('www-test-rilis');
  for (const f of ['umrah.html', 'umrah.js', 'umrah-gambar.js', 'umrah-simpan.js', 'umrah.css', 'umrah-isi.json']) assert.equal(rilis[f], uji[f], f);
  assert.equal(uji['umrah-isi.json'], readFileSync('web/umrah-isi.json', 'utf8')); assert.ok(uji['umrah-native.js'] && rilis['umrah-native.js']);
  assert.ok(!/https?:\/\/\w/.test(uji['umrah.html'] + uji['umrah.css'] + uji['umrah.js'])); assert.match(uji['umrah.html'], /fonts\.css.*\n.*umrah\.css/);
  // Nothing heavier than 500, and no weight that the bundled fonts do not have.
  assert.ok(!uji['umrah-fonts.css'] && !/font-weight: [6-9]00/.test(uji['fonts.css']) && uji['fonts.css'].includes('font-weight: 500')); assert.ok(!/font-weight:\s*(bold|[6-9]00)|[6-9]00 1\dpx/.test(uji['umrah.css'] + uji['umrah.js'] + uji['umrah-gambar.js']));
  for (const [, f] of uji['fonts.css'].matchAll(/url\(([^)]+)\)/g)) assert.ok(existsSync(join('www-test', f)), f);
});
test('every letter and mark is covered by a bundled font range', () => {
  execFileSync('node', ['scripts/build.mjs', '--fake'], { stdio: 'pipe' });
  const css = readFileSync('www-test/fonts.css', 'utf8'), ranges = {};
  for (const m of css.matchAll(/family: '([^']+)'[\s\S]*?unicode-range: ([^;]+);/g)) (ranges[m[1]] ||= []).push(...m[2].split(',').map(r => r.trim().slice(2).split('-').map(h => parseInt(h, 16))));
  const has = (f, c) => ranges[f].some(([a, b = a]) => c >= a && c <= b), miss = new Set();
  const see = (s, f) => { for (const ch of s || '') { const c = ch.codePointAt(0); if (c > 32 && !has(f, c) && !has('Amiri', c)) miss.add(f + ' ' + ch + ' U+' + c.toString(16)); } };
  for (const t of Object.values(pack().texts)) { see(t.ar + (t.arD || '') + (t.ar2 || ''), 'Amiri'); see(t.tr + (t.trD || '') + (t.tr2 || ''), 'Literata'); see(t.arti, 'Source Sans 3'); }
  const u = JSON.parse(readFileSync('web/umrah-isi.json', 'utf8'));
  for (const t of [...u.putaran, ...u.lintasan, u.hijau, ...Object.values(u.texts)]) { see(t.ar, 'Amiri'); see(t.tr, 'Literata'); see(t.arti + t.pill.ref + (t.pill.by || '') + (t.asal || ''), 'Source Sans 3'); }
  for (const t of u.themes) { see(t.n, 'Literata'); see(t.contoh, 'Newsreader'); see(t.asal, 'Source Sans 3'); }
  assert.deepEqual([...miss], []);
});

test('Makkah and Madinah: never before the official Umm al-Qura time, at most two minutes after; Terbit and the eating limit never after', () => {
  const official = JSON.parse(readFileSync('test/haramain.json', 'utf8')), key = ['subuh', 'terbit', 'dzuhur', 'ashar', 'maghrib', 'isya']; let n = 0;
  for (const name of ['Makkah', 'Madinah']) {
    const c = CITIES.find(x => x.name === name);
    for (const [date, times] of Object.entries(official[name])) {
      const day = Date.parse(date) / Engine.DAY, t = Engine.milestones(c, day), m = k => (t[k] + 3 * 3600000 - day * Engine.DAY) / 60000;
      key.forEach((k, i) => { const late = (m(k) - times[i]) * (k === 'terbit' ? -1 : 1); n++; assert.ok(late >= 0 && late <= 2, `${name} ${date} ${k}: ${late}`); });
      assert.ok(m('imsak') + 10 <= times[0], `${name} ${date}: eating limit after Fajr`);
      const order = ['imsak', 'subuh', 'terbit', 'dhuha', 'dhuhaEnd', 'dzuhur', 'ashar', 'maghrib', 'isya', 'tengah', 'sepertiga'].map(k => t[k]); assert.ok(order.every((x, i) => !i || x > order[i - 1]), `${name} ${date}: order`);
    }
  }
  assert.ok(n > 400);
});

test('Makkah and Madinah: found by location in the Saudi time zone only', () => {
  const at = (lat, lon, tz) => nearest(CITIES, { lat, lon }, tz)?.city.name;
  assert.equal(at(21.42, 39.83, 3), 'Makkah'); assert.equal(at(24.47, 39.61, 3), 'Madinah');
  assert.equal(at(21.355, 39.984, 3), 'Makkah', 'Arafah'); assert.equal(at(24.414, 39.543, 3), 'Madinah', 'Bir Ali');
  for (const [name, lat, lon] of [['Jeddah', 21.54, 39.17], ['Jeddah airport', 21.68, 39.16], ['Taif', 21.27, 40.42], ['Riyadh', 24.71, 46.67], ['Istanbul', 41.01, 28.98]]) assert.equal(at(lat, lon, 3), undefined, name);
  assert.equal(at(21.42, 39.83, 7), undefined, 'phone still on Indonesian time');
  const go = (lat, lon, tz, now) => moved(CITIES, { lat, lon }, tz, now)?.city.name;
  assert.equal(go(24.47, 39.61, 3, 'Kota Bandung'), 'Madinah'); assert.equal(go(21.42, 39.83, 3, 'Madinah'), 'Makkah'); assert.equal(go(-6.92, 107.61, 7, 'Makkah'), 'Kota Bandung');
});
test('iPhone: the splash picture is under the limit of iOS (25 MB unpacked); above it the phone shows a black screen instead', () => {
  const dir = 'ios/App/App/Assets.xcassets/Splash.imageset/', name = JSON.parse(readFileSync(dir + 'Contents.json', 'utf8')).images[0].filename, png = readFileSync(dir + name);
  assert.ok(png.readUInt32BE(16) * png.readUInt32BE(20) * 4 < 25000000, name); assert.match(readFileSync('ios/App/App/Base.lproj/LaunchScreen.storyboard', 'utf8'), /image="Splash"/);
});

// web/ (the test app, unchanged) + src/ (phone app layer) -> www/
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPack, checkUmrah } from '../src/pack.js';
import { LEGAL, legal, writePages, CONTACT, APPNAME } from './pages.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// --fake: with the simulated phone, for the tests. --release: the version for the stores, without the test tools.
const fake = process.argv.includes('--fake'), release = process.argv.includes('--release'), out = join(root, fake ? release ? 'www-test-rilis' : 'www-test' : 'www');
if (release && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(CONTACT)) { console.error('Berhenti: "contact" di app.config.json belum diisi. Versi rilis harus punya alamat email untuk laporan dan kebijakan privasi.'); process.exit(1); }
const read = f => readFileSync(join(root, f), 'utf8'), write = (f, t) => writeFileSync(join(out, f), t);
// Each hook must match exactly once. If the test app changed there, the build stops instead of guessing.
const hook = (name, text, pairs) => pairs.reduce((t, [from, to]) => {
  const n = t.split(from).length - 1;
  if (n !== 1) throw new Error(`${name}: sambungan ditemukan ${n} kali, seharusnya 1:\n${from}`);
  return t.replace(from, () => to);
}, text);
// Leaves out everything from `from` up to `until`, also only if it is there exactly once.
const cut = (text, parts) => parts.reduce((t, [from, until, to = '']) => {
  const n = t.split(from).length - 1, a = t.indexOf(from), b = t.indexOf(until, a + from.length);
  if (n !== 1 || b < 0) throw new Error(`versi rilis: bagian uji ditemukan ${n} kali, seharusnya 1:\n${from}`);
  return t.slice(0, a) + to + t.slice(b);
}, text);
// The test tools in the test app. A store version has none of them; "Laporkan kesalahan" opens an email instead of Catatan uji.
const withoutTools = t => cut(t, [
  ['    <p class="s">Versi uji · Desember 2026</p>\n', '    <svg class="arc"'],
  ["${V.shift ? `<button class=\"chip\" data-a=\"time\"", '<span class="row">', '<span></span>'],
  ["${round('note', 'pen', 'Tulis catatan uji')}", "${round('atur'"],
  ['<span class="s">Versi uji</span>', '<span class="round" style="visibility:hidden"></span></div><h1 tabindex="-1">Pengaturan', '<span></span>'],
  ["    const T = [['asli', 'Waktu asli']", '    return `<main'],
  ['      <section class="card"><h3>Coba waktu lain</h3>', '      <section class="card"><h3>Bacaan</h3>'],
  ['<li><button data-a="note"><span>Catatan uji', '</ul>'],
  ['<button class="link" data-a="note">Ada yang membingungkan? Tulis catatan</button>', '</main>'],
  ['data-a="note"', '><span>Laporkan kesalahan', 'data-a="report"'],
  ["const CATS = ['Teks Arab'", 'function whereAmI()'],
  ["  time(v) { V.shift = 0; if (v !== 'asli')", '  zakat()'],
  ['  note() { V.where = whereAmI();', '  wipe()', '  report() { Native.report(whereAmI(), C.version); },\n']
]);

rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'fonts'), { recursive: true });
for (const f of ['app.css', 'engine.js', 'LISENSI-wilayah.txt', 'icons.js', 'adhan.umd.min.js', 'content.json', 'zona.js', 'umrah-simpan.js', 'umrah-gambar.js', 'umrah.js', 'umrah.css', 'umrah-isi.json']) cpSync(join(root, 'web', f), join(out, f));

const app = hook('app.js', read('web/app.js'), [
  [`localStorage.setItem(KEY, JSON.stringify(P)); } catch {} };`, `localStorage.setItem(KEY, JSON.stringify(P)); } catch {} Native.changed(P); };`],
  [`const r = await fetch('content.json'); if (!r.ok) throw r.status; C = await r.json();`, `C = await Native.content();`],
  [`<ul class="card list"><li><button data-a="city"><span>Lokasi`, `\${Native.settings(C.version)}\n      <ul class="card list"><li><button data-a="city"><span>Lokasi`],
  ["${n.text || '-'}`).join('\\n'); try", "${n.text || '-'}`).join('\\n') + Native.logText(); if (await Native.share(txt)) return; try"],
  ['Salin ${P.notes.length} catatan untuk dikirim', 'Kirim ${P.notes.length} catatan'],
  [' Di versi uji ini kota dipilih sendiri, belum otomatis.</p>', '</p>${Native.locateButton}'],
  // A city picked by hand stays: no more questions about moving until "Pakai lokasi saya" is used again.
  ['pickcity(v) { P.city = v; save();', 'pickcity(v, byLocation) { P.city = v; if (!byLocation) P.auto = false; save();'],
  [`P = clone(FRESH); V.shift = 0; go('mulai'); }\n};`, `P = clone(FRESH); V.shift = 0; Native.wipe(P); go('mulai'); }\n};\nObject.assign(A, Native.actions);`],
  [`  draw();\n}\nconst hot =`, `  const redraw = () => { if (!layer.innerHTML) { const y = scrollY; draw(); scrollTo(0, y); } };
  Native.attach({
    prefs: () => P, save, city, hm, toast, sheet, close, idle: () => !layer.innerHTML && ['beranda', 'harian', 'doa', 'atur'].includes(V.view),
    useCity(v) { close(); if (V.view === 'kota') A.pickcity(v, true); else { P.city = v; save(); draw(); } }, view: () => V.view,
    dayName: t => local(t).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
    redraw: () => whenFree(redraw),
    // Never swap texts under someone who is reading; then the new pack waits for the next start.
    setContent(c) { if (layer.innerHTML || !['beranda', 'harian', 'doa', 'atur'].includes(V.view)) return false; C = c; if (P.resume && !C.flows[P.resume.flow]?.screens[P.resume.idx]) P.resume = null; whenFree(draw); return true; },
    openPagi() { if (!P.onboarded || V.view === 'langkah') return; close(); V.shift = 0; A.open('pagi'); },
    nights: nightList,
    openMalam() { if (!P.onboarded || V.view === 'langkah') return; close(); V.shift = 0; closedNow('qadar') ? go('beranda') : A.open('qadar'); },
    // Android back button and the iPhone's edge swipe. false = nothing left to go back to.
    back() {
      if (layer.innerHTML) close(); else if (V.view === 'langkah') A.exit(); else if (V.view === 'beranda' || V.view === 'mulai') return false;
      else if (!P.onboarded) go({ bacaan: 'mulai', kota: 'bacaan', topik: 'kota' }[V.view]); else if (['harian', 'doa', 'selesai'].includes(V.view)) go('beranda'); else A.back();
      return true;
    }
  });
  draw(); // after attach: the first screen may hold parts of the phone layer
}
const hot =`]
]);
write('app.js', release ? withoutTools(app) : app);

write('index.html', hook('index.html', read('web/index.html'), [
  ...(release ? [['<title>Doa harian, versi uji</title>', `<title>${APPNAME}</title>`], [/<meta name="claude:search"[^>]*>\n/.exec(read('web/index.html'))[0], '']] : []),
  [/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/.exec(read('web/index.html'))[0], '<link rel="stylesheet" href="fonts.css">'],
  ['<link rel="stylesheet" href="app.css">', '<link rel="stylesheet" href="app.css">\n<link rel="stylesheet" href="native.css">'],
  ['initial-scale=1"', 'initial-scale=1,viewport-fit=cover"'],
  ['<script src="app.js"></script>', '<script src="native.js"></script>\n<script src="app.js"></script>']
]));
writeFileSync(join(out, 'native.css'), read('src/native.css'));

// The umrah page: its own files and its own small phone layer.
write('umrah.html', hook('umrah.html', read('web/umrah.html'), [
  [/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/.exec(read('web/umrah.html'))[0], '<link rel="stylesheet" href="fonts.css">\n<link rel="stylesheet" href="umrah-fonts.css">'],
  ['<script src="umrah.js"></script>', '<script src="umrah-native.js"></script>\n<script src="umrah.js"></script>']
]));

if (!(fake && release)) writePages();
for (const n of LEGAL) write(n + '.txt', legal(n));

// Fonts inside the app: same families as the test app, Latin and Arabic parts only.
const faces = list => {
  let css = '';
  for (const [pkg, file, family] of list) {
    const dir = join(root, 'node_modules', pkg);
    for (const [face] of readFileSync(join(dir, file + '.css'), 'utf8').matchAll(/@font-face\s*{[^}]*}/g)) {
      const woff = /url\(\.\/files\/([^)]+\.woff2)\)/.exec(face)?.[1];
      if (!woff || !/-(latin|latin-ext|arabic)-(400|500|600|opsz)/.test(woff)) continue;
      copyFileSync(join(dir, 'files', woff), join(out, 'fonts', woff));
      css += face.replace(/font-family:[^;]+/, `font-family: '${family}'`).replace(/src:[^;]+/, `src: url(fonts/${woff}) format('woff2')`).replace('font-display: swap', 'font-display: block') + '\n';
    }
  }
  return css;
};
write('fonts.css', faces([['@fontsource/amiri', '400', 'Amiri'], ['@fontsource/source-sans-3', '400', 'Source Sans 3'], ['@fontsource/source-sans-3', '500', 'Source Sans 3'], ['@fontsource-variable/literata', 'opsz', 'Literata'], ['@fontsource-variable/literata', 'opsz-italic', 'Literata'], ['@fontsource-variable/newsreader', 'opsz', 'Newsreader']]));
// 600 is used by the umrah page only.
write('umrah-fonts.css', faces([['@fontsource/source-sans-3', '600', 'Source Sans 3']]));

const text = read('web/content.json'), bad = checkPack(JSON.parse(text));
if (bad.length) throw new Error('content.json ditolak:\n' + bad.join('\n'));
const badUmrah = checkUmrah(JSON.parse(read('web/umrah-isi.json')));
if (badUmrah.length) throw new Error('umrah-isi.json ditolak:\n' + badUmrah.join('\n'));
const sha256 = createHash('sha256').update(text).digest('hex'), mf = join(root, 'public/content/manifest.json');
const latest = existsSync(mf) ? JSON.parse(readFileSync(mf, 'utf8')) : { serial: 0 };
write('release.json', JSON.stringify({ serial: latest.serial, version: JSON.parse(text).version, sha256 }));
let base = process.env.CONTENT_BASE || JSON.parse(read('app.config.json')).contentBase || '';
if (base && !base.endsWith('/')) base += '/';
if (base && !fake && !base.startsWith('https://')) throw new Error('contentBase harus https');
write('config.json', JSON.stringify({ contentBase: base, ...(release && { release }) })); // the native reminder log reads "release" too

for (const f of ['native.js', 'umrah-native.js']) await build({ entryPoints: [join(root, 'src', f)], outfile: join(out, f), bundle: true, format: 'iife', minify: !fake || release, define: { RELEASE: String(release), CONTACT: JSON.stringify(release ? CONTACT : '') }, target: ['chrome100', 'safari16'], legalComments: 'none',
  alias: fake ? Object.fromEntries(['core', 'app', 'local-notifications', 'geolocation', 'share', 'haptics'].map(p => [`@capacitor/${p}`, join(root, 'test/fakes.js')])) : {} });
console.log(`${out.slice(root.length + 1)} siap${release ? ' untuk rilis, tanpa alat uji' : ''} · isi ${JSON.parse(text).version} · pembaruan ${base || '(belum dipasang)'}`);

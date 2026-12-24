// Publish web/content.json for installed apps:   npm run publish-content
// Go back to an earlier version:                 npm run publish-content -- --use 2026-12-24.2
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPack } from '../src/pack.js';

const root = process.env.DOA_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..'), dir = join(root, 'public/content'), mf = join(dir, 'manifest.json');
const stop = m => { console.error(m); process.exit(1); };
const i = process.argv.indexOf('--use'), use = i > 0 ? process.argv[i + 1] : null;
if (i > 0 && !/^[\d.-]+$/.test(use || '')) stop('Tulis versinya, misalnya --use 2026-12-24.2');
const src = use ? join(dir, use + '.json') : join(root, 'web/content.json');
if (!existsSync(src)) stop(`Versi ${use} tidak ada di public/content`);

const text = readFileSync(src, 'utf8'), pack = JSON.parse(text), bad = checkPack(pack);
if (bad.length) stop(`Tidak diterbitkan. ${bad.length} masalah:\n- ${bad.join('\n- ')}`);
const old = existsSync(mf) ? JSON.parse(readFileSync(mf, 'utf8')) : { serial: 0 }, sha256 = createHash('sha256').update(text).digest('hex');
if (old.sha256 === sha256) { console.log(`Versi ${pack.version} sudah terbit, tidak ada yang berubah.`); process.exit(0); }
const file = pack.version + '.json', dest = join(dir, file);
if (existsSync(dest) && readFileSync(dest, 'utf8') !== text) stop(`Isi berubah tapi versinya masih ${pack.version}. Naikkan "version" dulu.`);
mkdirSync(dir, { recursive: true });
writeFileSync(dest, text);
writeFileSync(mf, JSON.stringify({ serial: old.serial + 1, version: pack.version, file, sha256 }, null, 2) + '\n');
console.log(`Terbit: isi ${pack.version}, nomor urut ${old.serial + 1}.`);

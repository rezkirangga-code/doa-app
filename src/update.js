// Which texts the app uses: the pack shipped inside the app, or a newer one downloaded earlier.
// "serial" always goes up, also for a rollback, so pointing back to an older version reaches every phone.
import { checkPack } from './pack.js';

const KEY = 'doa-isi';
const MAX = 5_000_000;

export function contentStore({ storage, fetch, sha256, bundled, base }) {
  let serial = bundled.release.serial, version = bundled.pack.version;

  async function read(text, release) {
    if (await sha256(text) !== release.sha256) throw 'sidik isi tidak cocok';
    const pack = JSON.parse(text), bad = checkPack(pack);
    if (bad.length) throw bad[0];
    if (pack.version !== release.version) throw 'nomor versi tidak cocok';
    return pack;
  }
  // The texts to start with. Never fails: the bundled pack is always there.
  async function active() {
    try {
      const saved = JSON.parse(storage.getItem(KEY) || 'null');
      if (saved && saved.release.serial > bundled.release.serial) {
        const pack = await read(saved.text, saved.release);
        serial = saved.release.serial; version = pack.version;
        return pack;
      }
    } catch {}
    try { storage.removeItem(KEY); } catch {}
    return bundled.pack;
  }
  // status: updated | current | offline | rejected | off
  async function check() {
    if (!base) return { status: 'off' };
    const get = async name => { const r = await fetch(new URL(name, base).href, { cache: 'no-store', signal: AbortSignal.timeout(20000) }); if (!r.ok) throw r.status; const t = await r.text(); if (t.length > MAX) throw 'terlalu besar'; return t; };
    let text, release;
    try {
      release = JSON.parse(await get('manifest.json'));
      if (!Number.isInteger(release.serial) || !/^[\w.-]+\.json$/.test(release.file || '')) return { status: 'rejected', why: 'daftar isi rusak' };
      if (release.serial <= serial) return { status: 'current', version };
      text = await get(release.file);
    } catch (e) { return e instanceof SyntaxError ? { status: 'rejected', why: 'daftar isi rusak' } : { status: 'offline' }; }
    try {
      const pack = await read(text, release);
      storage.setItem(KEY, JSON.stringify({ release, text }));
      serial = release.serial; version = pack.version;
      return { status: 'updated', version, pack };
    } catch (e) { return { status: 'rejected', why: String(e?.message || e) }; }
  }
  return { active, check };
}

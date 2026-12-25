/* Catatan umrah: titipan, doa, dan hitungan putaran. Disimpan di ponsel ini saja, terpisah dari data dzikir harian (doa-uji-1).
   Di IndexedDB, bukan localStorage: kalau ponsel mematikan aplikasi mendadak, tulisan terakhir di localStorage bisa hilang, padahal
   hitungan putaran tidak boleh mundur. localStorage hanya cadangan kalau IndexedDB menolak menulis. Dipakai umrah.js dan app.js. */
const UmrahSimpan = (() => {
  const NAMA = 'umrah', RAK = 'sesi', CADANGAN = 'umrah-cadangan', BATAS = 3000;
  let db = null, no = 0, antre = null, jalan = null;
  const waktu = p => { let t; return Promise.race([p, new Promise((_, gagal) => { t = setTimeout(() => gagal(new Error('terlalu lama')), BATAS); })]).finally(() => clearTimeout(t)); };
  const janji = r => new Promise((ok, gagal) => { r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => gagal(r.error || new Error('terhalang')); });
  async function buka() {
    if (db) return db;
    const r = indexedDB.open(NAMA, 1); r.onupgradeneeded = () => r.result.createObjectStore(RAK);
    db = await janji(r); db.onclose = db.onversionchange = tutup;
    return db;
  }
  function tutup() { try { db?.close(); } catch {} db = null; }
  // Selesai baru dianggap selesai setelah benar-benar ditulis ke penyimpanan ponsel ("strict").
  const tulisSekali = (isi) => waktu(buka().then(d => new Promise((ok, gagal) => {
    const t = d.transaction(RAK, 'readwrite', { durability: 'strict' }), rak = t.objectStore(RAK);
    isi ? rak.put(isi, 'sesi') : rak.clear();
    t.oncomplete = ok; t.onerror = t.onabort = () => gagal(t.error || new Error('batal'));
  })));
  // Sambungan ke penyimpanan bisa putus, misalnya setelah aplikasi lama di belakang. Sambung lagi, lalu coba sekali lagi.
  const duaKali = f => f().catch(() => { tutup(); return f(); });
  const cadangan = () => { try { return JSON.parse(localStorage.getItem(CADANGAN)); } catch { return null; } };
  const lepasCadangan = () => { try { localStorage.removeItem(CADANGAN); } catch {} };

  async function kerja() {
    while (antre) {
      const { teks, tunggu } = antre, isi = { no: ++no, s: teks }; antre = null;
      try { await duaKali(() => tulisSekali(isi)); lepasCadangan(); tunggu.forEach(x => x.ok()); }
      catch (e) { try { localStorage.setItem(CADANGAN, JSON.stringify(isi)); } catch {} tunggu.forEach(x => x.gagal(e)); }
    }
    jalan = null;
  }
  return {
    // Yang menunggu giliran diganti yang terbaru; janjinya selesai setelah yang terbaru tersimpan.
    tulis: teks => new Promise((ok, gagal) => { antre = { teks, tunggu: [...antre?.tunggu || [], { ok, gagal }] }; jalan ||= kerja(); }),
    selesai: () => jalan || Promise.resolve(),
    // null: belum pernah ada. Gagal membaca: melempar kesalahan, supaya tidak ada yang mulai dari nol lalu menimpa catatan lama.
    async baca() {
      const c = cadangan(); let isi;
      try { isi = await duaKali(() => waktu(buka().then(d => janji(d.transaction(RAK).objectStore(RAK).get('sesi'))))); }
      catch (e) { if (!c) throw e; }
      if (c && !(isi?.no >= c.no)) isi = c;
      no = isi?.no || 0;
      return isi ? JSON.parse(isi.s) : null;
    },
    async hapus() { lepasCadangan(); no = 0; await duaKali(() => tulisSekali(null)); }
  };
})();

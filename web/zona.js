/* Apakah ponsel ini di luar Indonesia? Dilihat dari zona waktunya saja, tanpa lokasi: selain WIB, WITA, dan WIT berarti di luar.
   Singapura atau Bangkok jamnya sama dengan WITA atau WIB, tetapi nama zonanya lain. Kalau ponsel hanya menyebut selisih jam, jamnya yang dipakai. */
function diLuarIndonesia() {
  let z = ''; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  if (/^[A-Z][a-z]+\//.test(z) && !z.startsWith('Etc/')) return !['Asia/Jakarta', 'Asia/Pontianak', 'Asia/Makassar', 'Asia/Ujung_Pandang', 'Asia/Jayapura'].includes(z);
  return ![7, 8, 9].includes(-new Date().getTimezoneOffset() / 60);
}
/* Makkah dan Madinah punya jadwalnya sendiri. Jamnya +3, tanpa jam musim panas; Istanbul dan Qatar juga +3, jadi ini hanya alasan untuk bertanya. */
const TANAH_SUCI = ['Makkah', 'Madinah'];
const diTanahSuci = kota => TANAH_SUCI.includes(kota);
const jamSaudi = () => new Date().getTimezoneOffset() === -180;
/* Satu aturan untuk peringatan dan pengingat: apakah jadwal kota ini cocok dengan tempat ponselnya sekarang? */
const waktuCocok = kota => diTanahSuci(kota) ? jamSaudi() : !diLuarIndonesia();

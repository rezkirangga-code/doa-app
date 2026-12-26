# Jalur Langit, Android and iPhone test app

The web test app, wrapped for Android and iPhone with Capacitor 8. Works offline, updates its texts without a new release, and has one dzikir pagi reminder.

- `web/`: the web test app's files. Edited here on purpose for Ramadan and the prayer-time corrections (24 Dec 2026): `app.js`, `app.css`, `engine.js`, `content.json`. Bring those changes to the web test app before copying its files over this folder again.
- `src/`: what the phone app adds. `scripts/build.mjs` joins the two into `www/` and stops if the test app changed at a joining point.
- `ios/`: the iPhone project (Swift Package Manager, iOS 16.4 or later, iPhone only). It runs only in the simulator for now: a real iPhone needs signing with an Apple account.
- `android/`: the Android project. App ID `id.doaharian.uji` is for tests only; choose the real one before Play Store.

## First-time setup on GitHub
1. Create a **public** repository (free GitHub Pages needs public) and push this folder to branch `main`.
2. Settings > Pages > Source: **GitHub Actions**.
3. Actions > "Terbitkan isi doa" > Run workflow (publishes the texts).
4. Actions > "Aplikasi Android (uji)" > open the finished run > download `doa-uji-…` > unzip > install the APK.

## Correct a text
Edit `web/content.json`, raise `version`, commit to `main`. It is checked and published by itself; phones pick it up when the app is opened (at most once an hour) or with Pengaturan > Periksa pembaruan isi. Make the same correction in the Sheet and in the web test app.
Roll back: Actions > "Terbitkan isi doa" > Run workflow > write the older version.

## Location and legal pages
- "Pakai lokasi saya" asks for approximate location only and picks the nearest city from the list in the phone's own time zone. The three closest are offered, because distance is measured to each capital.
- `kota/`: all 514 kabupaten/kota and the prayer-time engine tuned to Kemenag (project doc `claude/kota-data.md`). The same data and engine are already inside `web/engine.js`; change both together. `npm test` compares all 514 places with 3,745 official times and fails if any prayer starts early, or if Terbit or the eating limit comes late. Nias Utara, Konawe Kepulauan and Empat Lawang: the official times there are too early for the sun, so prayer starts use our own point, and Terbit and Imsak the earlier of the two. Ship `LISENSI-wilayah.txt` with the data.
- `legal/` holds the privacy page and terms. App name, developer and contact email come from `app.config.json`. They are shown inside Pengaturan and published as `privasi.html` and `ketentuan.html` on GitHub Pages; Play Store needs the first address.

## Commands
`npm ci` · `npm test` · `python3 test/walk.py` (browser walk) · `python3 test/tap.py` (a redraw never swallows a tap) · `python3 test/menu.py` (the menu never covers the main button, larger text, the phone on its side) · `python3 test/ramadan.py` (Ramadan, hour by hour) · `python3 test/luar.py` (a phone abroad) · `python3 test/tanahsuci.py` (Makkah and Madinah) · `python3 test/idulfitri.py` (every calendar from 7 Feb to 13 March, about two minutes) · `python3 test/rilis.py` (the store version, and someone abroad) · `python3 test/umrah.py` (the umrah page, about two minutes) · `npm run sync` (build + copy into android/) · `npm run sync:ios` (the same for ios/)

## Version for the stores
- `npm run sync:rilis` builds without the test tools ("Versi uji", "Coba waktu lain", "Catatan uji", the trial reminder, the log of reminders). It stops while `contact` in `app.config.json` is empty. Android refuses to build a release from anything else.
- In that version "Laporkan kesalahan" opens an email to `contact`, and the privacy page has its own words: `<!--uji-->` and `<!--rilis-->` in `legal/privasi.html`.
- The page on GitHub Pages still describes the test app. Before the first release, change `node scripts/pages.mjs` in `content.yml` to `node scripts/pages.mjs --release`.
- iPhone: `PrivacyInfo.xcprivacy` and the answer about encryption are in the project. `scripts/ios-toko.py` checks that they are inside the built app; `npm test` stops when a new plugin needs a manifest or brings encryption.

## iPhone
- Actions > "Aplikasi iPhone (simulator)" builds without signing and uses the app like a person would, in three parts at the same time. Download `iphone-…` from the finished run for the pictures. The tests are in `ios/App/AppUITests/`, started by `scripts/ios-check.sh`.
- On a Mac: `npm ci && npm run sync:ios`, then open `ios/App/App.xcodeproj`.
- `ios/App/App/ReminderLog.swift` is the twin of the Android reminder log. iOS allows 64 waiting notifications; the app plans 30 plus one trial.
- A swipe from the left edge does what Android's back button does.

## Ramadan
- Everything follows the calendar the reader chose in Pengaturan ("Kalender Hijriah"): `kalender` in `web/content.json`, each with `awal`, `akhir` (last fasting day, `null` until it is announced) and `pasti`. The first one, Kemenag, is where the app starts; `ramadan` must say the same (the check refuses a pack where they differ). After the announcement: correct the date in both places, set `pasti: true`, raise `version`, publish.
- The eating limit is Imsak + 10 minutes. Never show Subuh for eating: it has a minute added, which is safe for praying only.
- An app without the times `imsak` and `batasMakan` refuses a pack with Ramadan and keeps its old texts. Release the new app first, publish the texts after.
- Idulfitri (`zakatfitrah`, `takbiran`, `pagiid`, `syawal`) is the day after the last fasting day of the chosen calendar. Not announced: day 30 shows no fasting items, and day 31 is Eid. Syawal is shown for 29 days. On the morning of Eid all times are shown as always; only the suggestion of shalat Dhuha waits until Dzuhur.
- The label `atsar` (a report of a Companion) is new. An app that does not know it refuses the whole pack: release the app first here too.

## Umrah (branch `umrah`, step 1: without a server)
- A page of its own: `web/umrah.html`, `umrah.js`, `umrah-gambar.js` (drawings only), `umrah.css`, with its own small phone layer `src/umrah-native.js` (vibration, Android back button, colour of the clock). `app.js` only has the way in: "Aku akan umrah" in Pengaturan and "Umrahku" on Beranda.
- All recitations are in `web/umrah-isi.json`, copied from the owner's package. Never type Arabic in `umrah.js`. The build stops if a recitation lacks Arabic, Latin, meaning, source or grade. This file comes with the app; it is not part of "Terbitkan isi doa".
- What the pilgrim enters and the count of the rounds are kept in IndexedDB by `web/umrah-simpan.js`, not in localStorage: when the phone kills the app, the last seconds written to localStorage can be gone. "Hapus data di perangkat ini" clears both.
- The count changes only by holding the button, or in "Ragu sudah berapa kali?". A round or leg shorter than `CEPAT` (60 seconds, our guess, one place in `umrah.js`) is asked about first.
- While an umrah is running the app opens on the umrah page, and reminders do not interrupt it. "Ke beranda" in Pilihan leaves it for a while.
- The look (owner's package of 26 December 2026): teal for the umrah part only, daylight unless "Layar gelap" is chosen in Pilihan; a session saved before keeps its own choice. Nothing heavier than 500 and nothing smaller than 14px. Tawaf is drawn anticlockwise seen from above: `test/umrah.py` (part `turn`) reads it from the drawing. `test/umrah-lama.json` holds sessions saved by the version before this look; they must open in the same round.
- "Aku di lampu hijau" stands above the button that counts, never among the text: it must be on the screen without scrolling, also with large letters and a request of 240 characters.
- Hidden until the server is there: Undangan, Titipan baru, Akun, Kabari.

## Abroad
- `web/zona.js` looks at the phone's time zone only, by name: anything else than Asia/Jakarta, Pontianak, Makassar or Jayapura is abroad, also Singapore and Bangkok, where the clock is the same as in WITA or WIB. No location is used.
- Abroad Beranda says that the times are not for here, and every waiting reminder is taken back (`src/pause.js`) as soon as the app or the umrah page opens or comes to the front there. The switches in Pengaturan stay as they were. At home `native.js` plans everything again when the app opens.
- Makkah and Madinah have their own times (Umm al-Qura; `test/haramain.json` holds official ones). `waktuCocok()` in `web/zona.js` is the one rule for the warning and the reminders: these two fit when the phone's clock is at +3, every other city when the phone is in Indonesia. `SAUDI_RAMADAN` in `web/engine.js` (Isya 120 instead of 90 minutes after Maghrib) ends in January 2031.
- "Khusus untuk Makkah. Ikuti adzan masjid." stands directly under the city and is always visible; "Pindah ke Madinah" stays with the time cards.
- When it does not fit, Beranda asks; it never switches by itself. The Indonesian city is kept as `home`.
- From "Tanggal berangkat" on, no reminder is planned with an Indonesian city. Opened in Indonesia on a later day, the date no longer counts.
- A reminder that was planned at home still comes if neither page is opened abroad: the app does nothing while it is closed.

## Beranda and the menu
- The "Sekarang" card comes first, with its button directly under the title, so that it can be touched as soon as the app opens. Anything new on Beranda goes below that card. Only a question that must be answered first, because the times are wrong until then, may stand above it.
- On its side (up to 500 px high) the menu stands at the left edge, clear of the camera; the page moves over where the screen is narrow.
- Android makes the text larger with the phone's setting; an iPhone leaves it as it is.

## Good to know
- Reminders use inexact alarms on purpose. They are planned 30 days ahead and renewed each time the app opens.
- If the phone was off at reminder time, Android may show it shortly after the phone starts.
- An arrival is recorded only if the reminder is still in the notification shade when the app opens (or is tapped). Swiped away = "tidak tercatat".
- Every GitHub test build is signed with one test key, so it installs over the previous build and keeps the data. The key lives only in the Actions secrets `UJI_KEYSTORE_BASE64` and `UJI_KEYSTORE_PASSWORD`; the build stops if they are missing or if the certificate is a different one. Never use this key for a store release.
- The checksum protects against damaged downloads, not against someone taking over the GitHub account: turn on two-factor login.

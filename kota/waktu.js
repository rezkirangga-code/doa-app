// Prayer times for the 514 kabupaten/kota, tuned to Kemenag's published schedule. Needs adhan-js 4.4.3 as global `adhan`.
// city = { lat, lon, tz, band }. band 0 = ordinary, 1 = highland (sunrise/sunset 1 degree lower), 2 = very high (Subuh and Isya too).
// day = whole days since 1970 of the civil date in the city. safety = minutes added to every start (Terbit and Imsak: subtracted).
const Waktu = (() => {
  const { Coordinates, CalculationParameters, PrayerTimes, Madhab, Rounding } = adhan;
  const MIN = 60000, DAY = 86400000, HORIZON = -1.02, DIP = 1;
  const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  function declination(ms) {
    const T = (ms / DAY + 2440587.5 - 2451545) / 36525;
    const L0 = (280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360, M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const C = Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T) + Math.sin(rad(3 * M)) * 0.000289;
    const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * T));
    const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(rad(125.04 - 1934.136 * T));
    return deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda))));
  }
  function atAltitude(lat, transit, alt, sign) {
    let t = transit;
    for (let i = 0; i < 3; i++) {
      const d = rad(declination(t));
      const c = (Math.sin(rad(alt)) - Math.sin(rad(lat)) * Math.sin(d)) / (Math.cos(rad(lat)) * Math.cos(d));
      t = transit + sign * deg(Math.acos(Math.max(-1, Math.min(1, c)))) * 4 * MIN;
    }
    return t;
  }
  const up = ms => Math.ceil(ms / MIN) * MIN, down = ms => Math.floor(ms / MIN) * MIN;
  // Here the official times fit a point 0.8 to 1 degree further east, so they come before the sun does. Our own point is right.
  // What starts something keeps our point; what ends something (Terbit, Imsak and the eating limit) takes the earlier of the two.
  const OFFICIAL = { 'Kab. Nias Utara': [1.389, 98.341], 'Kab. Konawe Kepulauan': [-3.994, 124.018], 'Kab. Empat Lawang': [-3.49, 103.923] };
  function kemenagDay(city, day, safety = 1) {
    const t = atPoint(city, day, safety), o = OFFICIAL[city.name || city.nama];
    t.terbitDiSini = t.terbit;
    if (o) { const e = atPoint({ ...city, lat: o[0], lon: o[1] }, day, safety); t.terbit = Math.min(t.terbit, e.terbit); t.imsak = Math.min(t.imsak, e.imsak); }
    return t;
  }
  function atPoint(city, day, safety) {
    const band = city.band || 0, u = new Date(day * DAY), dip = band === 2 ? DIP : 0;
    const p = new CalculationParameters('Other', 20 + dip, 18 + dip);
    p.madhab = Madhab.Shafi; p.rounding = Rounding.None;
    const raw = new PrayerTimes(new Coordinates(city.lat, city.lon), new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()), p);
    const transit = raw.dhuhr.getTime(), horizon = HORIZON - (band ? DIP : 0), s = safety * MIN;
    const subuh = up(raw.fajr.getTime() + 2 * MIN);
    return {
      imsak: subuh - 10 * MIN - s, subuh: subuh + s,
      terbit: down(atAltitude(city.lat, transit, horizon, -1) - 2 * MIN) - s,
      dhuha: up(atAltitude(city.lat, transit, 4.5, -1) + 2 * MIN) + s,
      dhuhaEnd: down(transit - 5 * MIN), dzuhur: up(transit + 3 * MIN) + s,
      ashar: up(raw.asr.getTime() + 2 * MIN) + s,
      maghrib: up(atAltitude(city.lat, transit, horizon, 1) + 2 * MIN) + s,
      isya: up(raw.isha.getTime() + 2 * MIN) + s
    };
  }
  const load = d => d.kota.map(r => ({ ...Object.fromEntries(d.kolom.map((k, i) => [k, r[i]])), provinsi: d.prov[r[2]] }));
  return { kemenagDay, load, DAY, MIN, OFFICIAL };
})();
if (typeof module !== 'undefined') module.exports = Waktu;

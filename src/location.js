// From an approximate position to a city in the list. Only cities in the phone's own time zone count,
// so someone abroad or near a zone border never gets a schedule that is an hour off.
const NEAR = 75, MAX = 400, HARAM = 25; // km. Makkah and Madinah only close by: in Jeddah the sun sets more than two minutes later.
const rad = d => d * Math.PI / 180;
export const km = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2));

export function nearest(cities, here, offsetHours) {
  const near = cities.filter(c => c.tz === offsetHours).map(city => ({ city, km: km(here, city) })).filter(x => !x.city.metode || x.km <= HARAM).sort((a, b) => a.km - b.km), best = near[0];
  if (!best || best.km > MAX) return null;
  // Distance is measured to each regency's capital, so near a border the right one may be second or third: offer those too.
  return { ...best, far: best.km > NEAR, others: near.slice(1, 3).filter(x => x.km < best.km + 40).map(x => x.city) };
}
// Ask about another city only when it is clearly closer than the chosen one, and not again after "no".
export function moved(cities, here, offsetHours, current, refused) {
  const n = nearest(cities, here, offsetHours), now = cities.find(c => c.name === current);
  if (!n || n.city.name === current || n.city.name === refused) return null;
  return now && km(here, now) - n.km < 15 ? null : n;
}

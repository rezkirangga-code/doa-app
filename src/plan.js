// When the dzikir pagi reminder should ring: some minutes after Subuh, always well before sunrise.
// Each day has its own id, so rescheduling never touches a reminder that is already on the screen.
export const FIRST_ID = 100000; // + day number since 1970
export const NIGHT_ID = 200000; // + day number on which the night begins
export const TEST_ID = 900;
const MIN = 60000;

export function planPagi({ engine, city, now, after, done = {}, days = 30 }) {
  const today = Math.floor((now + city.tz * 3600000) / engine.DAY), out = [];
  for (let d = today; d < today + days; d++) {
    if (done[d]?.pagi) continue;
    const t = engine.milestones(city, d), at = Math.min(t.subuh + after * MIN, t.terbit - 15 * MIN);
    if (at > now + MIN) out.push({ id: FIRST_ID + d, day: d, at, terbit: t.terbit });
  }
  return out;
}

// Last ten nights: one a night, before Isya or after tarawih. A night that is already filled is skipped.
export const NIGHT_AT = { isya: -30, tarawih: 90 }; // minutes from Isya
export function planMalam({ engine, city, now, nights, at = 'tarawih', done = {} }) {
  return nights.filter(x => !done[x.d]).map(x => ({ ...x, id: NIGHT_ID + x.d, at: engine.milestones(city, x.d).isya + NIGHT_AT[at] * MIN })).filter(x => x.at > now + MIN);
}

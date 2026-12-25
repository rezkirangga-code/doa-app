// Abroad (web/zona.js) every reminder is paused: the times belong to a city in Indonesia. Used by both pages, whichever opens there first.
// Back in Indonesia native.js plans them again; PAUSED tells the app that this is still to be done.
export const PAUSED = 'doa-jeda', LOGKEY = 'doa-pengingat';
export async function pause(LN) {
  try { localStorage.setItem(PAUSED, '1'); } catch {}
  const waiting = (await LN.getPending())?.notifications || [];
  if (waiting.length) await LN.cancel({ notifications: waiting.map(n => ({ id: n.id })) });
  // What will not come is not planned any more either.
  try {
    const log = JSON.parse(localStorage.getItem(LOGKEY) || 'null'); if (!log?.plan) return;
    for (const [id, at] of Object.entries(log.plan)) if (at > Date.now()) { delete log.plan[id]; delete log.arrived?.[id]; }
    localStorage.setItem(LOGKEY, JSON.stringify(log));
  } catch {}
}

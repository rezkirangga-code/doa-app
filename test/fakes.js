// Stand-ins for the phone, used only by the browser test (build --fake).
const T = window.__phone ||= { scheduled: [], calls: [], listeners: {}, granted: 'granted', arrivals: [], min: 0 };
const on = async (n, f) => { T.listeners[n] = f; };
export const Capacitor = { getPlatform: () => new URLSearchParams(location.search).get('hp') || 'android' };
export const SystemBars = { setStyle: async o => { T.bars = o.style; } };
export const App = { addListener: on, minimizeApp: async () => { T.min++; } };
export const registerPlugin = () => ({ arrivals: async () => ({ items: T.arrivals }), forget: async () => {}, openAppInfo: async () => { T.calls.push('appinfo'); } });
export const LocalNotifications = {
  addListener: on, createChannel: async c => { T.channel = c; },
  checkPermissions: async () => ({ display: T.granted }), requestPermissions: async () => ({ display: T.granted }),
  getPending: async () => ({ notifications: T.scheduled.map(n => ({ id: n.id })) }),
  cancel: async ({ notifications }) => { const ids = notifications.map(n => n.id); T.scheduled = T.scheduled.filter(n => !ids.includes(n.id)); },
  schedule: async ({ notifications }) => { T.scheduled.push(...notifications.map(n => ({ ...n, at: +n.schedule.at }))); return { notifications }; }
};
export const Geolocation = {
  checkPermissions: async () => ({ coarseLocation: T.loc || 'prompt' }), requestPermissions: async o => { T.asked = o; return { coarseLocation: T.loc = T.answer || 'granted' }; },
  getCurrentPosition: async () => { if (!T.at) throw new Error('off'); return { coords: { latitude: T.at[0], longitude: T.at[1] } }; }
};
export const Share = { share: async o => { if (T.noShare) throw new Error('no share'); T.shared = o.text; } };
export const Haptics = { impact: async () => { T.calls.push('ketuk'); }, vibrate: async o => { T.calls.push('getar' + o.duration); } };

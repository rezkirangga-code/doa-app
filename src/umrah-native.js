// The phone layer of the umrah page (web/umrah.html): vibration, the Android back button, the colour of the clock, a tapped reminder.
// Separate from native.js, which belongs to index.html. No location here: never during worship.
import { SystemBars } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics } from '@capacitor/haptics';
import { LocalNotifications as LN } from '@capacitor/local-notifications';
import { pause } from './pause.js';

const quiet = p => Promise.resolve(p).catch(() => null);
let hooks, waiting, style, timers = [];

quiet(LN.addListener('localNotificationActionPerformed', e => { const o = e?.notification?.extra?.open || 'pagi'; hooks ? hooks.pengingat(o) : waiting = o; }));
// The reminders are paused where the chosen city does not fit, also when only this page is opened there. In Makkah with Makkah chosen they stay.
const chosen = () => { try { return JSON.parse(localStorage.getItem('doa-uji-1')).city; } catch { return ''; } };
const abroad = () => { if (!waktuCocok(chosen())) quiet(pause(LN)); };
abroad(); quiet(App.addListener('resume', abroad));
// Never closes the session by itself: umrah.js decides, and if there is nothing to close the app only goes to the background.
quiet(App.addListener('backButton', () => { if (!hooks?.kembali()) quiet(App.minimizeApp()); }));

window.NativeUmrah = {
  pasang(h) { hooks = h; if (waiting) { const o = waiting; waiting = null; h.pengingat(o); } },
  bar(light) { const s = light ? 'LIGHT' : 'DARK'; if (s !== style) quiet(SystemBars.setStyle({ style: style = s })); },
  // A number: one vibration. A list, as in navigator.vibrate: vibration, pause, vibration, ... The number of the round is felt this way.
  getar(n) {
    timers.forEach(clearTimeout); timers = [];
    if (!Array.isArray(n)) return void quiet(n < 30 ? Haptics.impact({ style: 'LIGHT' }) : Haptics.vibrate({ duration: n }));
    let at = 0;
    n.forEach((ms, i) => { if (i % 2 === 0) timers.push(setTimeout(() => quiet(Haptics.vibrate({ duration: ms })), at)); at += ms; });
  }
};

// The 🔔 bell in the Exchange header: opt in or out of the daily haiku push, and choose when it arrives.
import { element } from './exchange-ui.mjs';
import { DAILY_TIMES, bellState, keyBytes } from './push-core.mjs';

const LABELS = {
  on: ['🔔', 'Your daily haiku is on. Tap to turn it off.'],
  off: ['🔕', 'Tap to get your haiku as a notification, once a day.'],
  denied: ['🔕', 'Notifications are blocked for this site. Allow them in your phone settings, then tap again.'],
  install: ['🔕', 'On iPhone: Share → Add to Home Screen, then open the app from there to turn on notifications.'],
};

function features(subscribed) {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return {
    serviceWorker: 'serviceWorker' in navigator, pushManager: 'PushManager' in window, notification: 'Notification' in window,
    ios, standalone: window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true,
    permission: 'Notification' in window ? Notification.permission : 'default', subscribed,
  };
}

async function currentSubscription() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}

const labelFor = (value) => DAILY_TIMES.find(([option]) => option === value)?.[1] ?? value;

/** Returns the bell node. It keeps its own state, so the header can re-append it on every render. */
export function createBell(api) {
  const button = element('button', { type: 'button', className: 'sound-toggle push-toggle' });
  const hint = element('p', { className: 'push-hint', hidden: true });
  const time = element('select', { className: 'push-time', title: 'When your daily haiku arrives', ariaLabel: 'When your daily haiku arrives' },
    ...DAILY_TIMES.map(([value, label]) => element('option', { value, textContent: `🕗 ${label}` })));
  time.value = '08:00';
  const bell = element('span', { className: 'push-bell' }, time, button, hint);
  let state = bellState(features(false));
  let busy = false;

  const paint = () => {
    bell.hidden = state === 'none';
    time.hidden = state !== 'on';
    const [icon, title] = LABELS[state] ?? LABELS.off;
    button.textContent = icon;
    button.title = title;
    button.ariaLabel = title;
    button.ariaPressed = String(state === 'on');
  };
  const say = (text) => { hint.textContent = text; hint.hidden = !text; };

  async function turnOn() {
    const permission = await Notification.requestPermission(); // first await, so iOS still sees the tap
    if (permission !== 'granted') {
      state = permission === 'denied' ? 'denied' : 'off';
      say(state === 'denied' ? LABELS.denied[1] : 'No problem. Tap the bell any time to turn nudges on.');
      return;
    }
    const [{ publicKey, dailyAt }, registration] = await Promise.all([api.pushKey(), navigator.serviceWorker.ready]);
    if (!publicKey) throw new Error('notifications are not set up yet');
    const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    await api.subscribe(subscription.toJSON());
    state = 'on';
    if (dailyAt) time.value = dailyAt;
    say(`You're on. Your haiku arrives once a day around ${labelFor(time.value)}. Change the time here any time. 🔔`);
  }

  async function turnOff() {
    const subscription = await currentSubscription();
    if (subscription) {
      await api.unsubscribe(subscription.endpoint).catch(() => undefined);
      await subscription.unsubscribe();
    }
    state = 'off';
    say('Notifications off.');
  }

  time.addEventListener('change', async () => {
    try {
      await api.pushTime(time.value);
      say(`Saved. Your haiku arrives around ${labelFor(time.value)}.`);
    } catch (error) { say(`Couldn't save the time: ${error.message}`); }
  });

  button.addEventListener('click', async () => {
    if (busy) return;
    if (state === 'install' || state === 'denied') { say(hint.hidden ? LABELS[state][1] : ''); return; }
    busy = true;
    say('');
    try { await (state === 'on' ? turnOff() : turnOn()); } catch (error) {
      say(`Couldn't change notifications: ${error.message}`);
    } finally { busy = false; paint(); }
  });

  // On open: reflect an existing subscription and re-send it, so the server always has the current one.
  currentSubscription().then(async (subscription) => {
    state = bellState(features(Boolean(subscription)));
    paint();
    if (subscription && state === 'on') {
      await api.subscribe(subscription.toJSON()).catch(() => undefined);
      const { dailyAt } = await api.pushKey().catch(() => ({}));
      if (dailyAt) time.value = dailyAt;
    }
  }).catch(() => undefined);

  paint();
  return bell;
}

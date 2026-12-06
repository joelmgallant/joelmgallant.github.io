// Pure helpers for the notification bell. No DOM, so they can be tested in Node.

/**
 * on | off | denied | install (iPhone Safari: needs the home-screen app) | none (no push here).
 * features: { serviceWorker, pushManager, notification, ios, standalone, permission, subscribed }
 */
export function bellState({ serviceWorker, pushManager, notification, ios, standalone, permission, subscribed }) {
  if (!serviceWorker || !pushManager || !notification) return ios && !standalone ? 'install' : 'none';
  if (permission === 'denied') return 'denied';
  return permission === 'granted' && subscribed ? 'on' : 'off';
}

/** A base64url VAPID public key as the bytes pushManager.subscribe wants. */
export function keyBytes(base64url) {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=');
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

/** The daily haiku times on offer, [HH:MM, label]. Must match DAILY_TIMES in the Lambda (src/daily.mjs). */
export const DAILY_TIMES = [['07:00', '7 am'], ['08:00', '8 am'], ['09:00', '9 am'], ['12:00', 'noon'], ['18:00', '6 pm'], ['20:00', '8 pm']];

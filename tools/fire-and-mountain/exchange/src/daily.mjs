// The daily push: an EventBridge rule invokes the Lambda every 15 minutes with { fmDaily: true }. Each subscribed
// person gets one notification a day carrying their own haiku (or the day's title on long-form days), from the
// time they chose until three hours after it. push.notify keeps it to once per person per day.
import { PEOPLE, halifaxToday } from './core.mjs';

export const DAILY_TIMES = ['07:00', '08:00', '09:00', '12:00', '18:00', '20:00'];
export const DEFAULT_DAILY_AT = '08:00';
const WINDOW_MINUTES = 180;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ICONS = { joel: '🔥', nancy: '🏔️' };

const halifaxTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Halifax', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** The time in Halifax as HH:MM (24-hour). */
export const halifaxClock = (now) => halifaxTime.format(now);

const minutes = (clock) => {
  const [hours, mins] = clock.split(':').map(Number);
  return hours * 60 + mins;
};

/** True from the chosen time until three hours after it. */
export function isDue(clock, dailyAt) {
  const since = minutes(clock) - minutes(dailyAt);
  return since >= 0 && since < WINDOW_MINUTES;
}

/** The notification for one person and day. summary = daily.json's { title, joel?, nancy? }. */
export function dailyMessage(summary, person, date) {
  const [, month, day] = date.split('-').map(Number);
  const lines = summary?.[person];
  const body = lines ? lines.join('\n') : summary?.title ? `Today: ${summary.title} ✨` : "Today's reading is ready ✨";
  return { kind: 'daily', title: `${ICONS[person]} Fire & Mountain · ${MONTHS[month - 1]} ${day}`, body, url: './' };
}

export function createDaily({ store, push, daily, batch, now = () => new Date() }) {
  /** One scheduled tick. With dryRun, reports what it would send and sends nothing. */
  return async function runDaily({ dryRun = false } = {}) {
    const date = halifaxToday(now());
    const clock = halifaxClock(now());
    if (date < batch.firstDay || date > batch.lastDay) return { date, clock, results: [] };
    const results = [];
    for (const person of PEOPLE) {
      const prefs = await store.get(`push#${person}`);
      const dailyAt = prefs?.dailyAt ?? DEFAULT_DAILY_AT;
      if (!prefs?.subs?.length) { results.push({ person, skipped: 'no subscription' }); continue; }
      if (!isDue(clock, dailyAt)) { results.push({ person, skipped: `not due (chosen ${dailyAt})` }); continue; }
      const message = dailyMessage(daily[date], person, date);
      const sent = dryRun ? false : await push.notify(person, date, message);
      results.push({ person, dryRun, sent, message });
    }
    return { date, clock, results };
  };
}

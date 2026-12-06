// The weekly rhythm (rhythm.json): which dates use the haiku format and which weekdays show the Bonus Round.
// Rules are date ranges (inclusive); a date no rule covers keeps the default (long-form, Bonus Round daily).
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const covering = (date, rules = []) => rules.find(({ from, to }) => date >= from && date <= to);
const weekday = (date) => WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()];

export const isHaikuDay = (date, rhythm) => Boolean(covering(date, rhythm.haiku));

export function bonusRoundOn(date, rhythm) {
  const rule = covering(date, rhythm.bonusRound);
  return !rule || rule.days.includes(weekday(date));
}

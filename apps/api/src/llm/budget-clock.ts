const madrid = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Madrid',
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
});

/** When the current day and month began in Madrid. */
export function budgetPeriod(now: Date): { dayStart: Date; monthStart: Date } {
  const { year, month, day } = madridTime(now);
  return { dayStart: midnight(year, month, day), monthStart: midnight(year, month, 1) };
}

function midnight(year: number, month: number, day: number): Date {
  // Clocks change at 01:00 UTC, so at 00:00 UTC Madrid is still as far ahead as at its midnight.
  const utcMidnight = Date.UTC(year, month - 1, day);
  const hoursAhead = madridTime(new Date(utcMidnight)).hour;
  return new Date(utcMidnight - hoursAhead * 60 * 60 * 1000);
}

function madridTime(date: Date) {
  const parts = madrid.formatToParts(date);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return { year: read('year'), month: read('month'), day: read('day'), hour: read('hour') };
}

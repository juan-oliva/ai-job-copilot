import { budgetPeriod } from './budget-clock.js';

const period = (now: string) => {
  const { dayStart, monthStart } = budgetPeriod(new Date(now));
  return { day: dayStart.toISOString(), month: monthStart.toISOString() };
};

describe('budgetPeriod', () => {
  it('starts a new day at midnight in Madrid, while the month continues', () => {
    const month = '2026-12-31T23:00:00.000Z';
    expect(period('2027-01-14T22:59:59Z')).toEqual({ day: '2027-01-13T23:00:00.000Z', month });
    expect(period('2027-01-14T23:00:00Z')).toEqual({ day: '2027-01-14T23:00:00.000Z', month });
  });

  it('starts a new month at midnight in Madrid', () => {
    expect(period('2027-01-31T22:59:59Z').month).toBe('2026-12-31T23:00:00.000Z');
    expect(period('2027-01-31T23:00:00Z').month).toBe('2027-01-31T23:00:00.000Z');
  });

  it.each([
    ['in summer', '2027-07-15T12:00:00Z', '2027-07-14T22:00:00.000Z', '2027-06-30T22:00:00.000Z'],
    [
      'on the day clocks go forward',
      '2027-03-28T12:00:00Z',
      '2027-03-27T23:00:00.000Z',
      '2027-02-28T23:00:00.000Z',
    ],
    [
      'on the day clocks go back',
      '2027-10-31T12:00:00Z',
      '2027-10-30T22:00:00.000Z',
      '2027-09-30T22:00:00.000Z',
    ],
  ])('is right %s', (_, now, day, month) => {
    expect(period(now)).toEqual({ day, month });
  });
});

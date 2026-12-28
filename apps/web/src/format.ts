import type { OfferSummary } from '@copilot/shared';

const regions = new Intl.DisplayNames('en', { type: 'region' });
const dates = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });
const times = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const PERIODS = {
  hourly: 'an hour',
  weekly: 'a week',
  fortnightly: 'every two weeks',
  monthly: 'a month',
  annual: 'a year',
};

export const countryName = (code: string) => regions.of(code) ?? code;
export const countryNames = (codes: readonly string[]) => codes.map(countryName).sort();
export const formatDate = (iso: string) => dates.format(new Date(iso));
export const formatTime = (iso: string) => times.format(new Date(iso));

/** Names up to three countries, starting with the ones the visitor chose. */
export function shortLocation(codes: string[], chosen: string[]): string {
  if (codes.length === 0) return 'Anywhere';
  if (codes.length <= 3) return countryNames(codes).join(', ');
  const first = countryNames(codes.filter((code) => chosen.includes(code))).slice(0, 3);
  if (first.length === 0) return `${codes.length} countries`;
  const others = codes.length - first.length;
  return `${first.join(', ')} and ${others} more ${others === 1 ? 'country' : 'countries'}`;
}

export function formatSalary(offer: OfferSummary): string | null {
  const { salaryMin, salaryMax, salaryCurrency, salaryPeriod } = offer;
  const low = salaryMin ?? salaryMax;
  const high = salaryMax ?? salaryMin;
  if (low === null || high === null) return null;

  const isCode = /^[A-Z]{3}$/.test(salaryCurrency ?? '');
  const format = new Intl.NumberFormat('en', {
    maximumFractionDigits: 0,
    ...(isCode && { style: 'currency', currency: salaryCurrency! }),
  });
  let amount = low < high ? `${format.format(low)}–${format.format(high)}` : format.format(low);
  if (salaryMax === null) amount = `From ${amount}`;
  if (salaryMin === null) amount = `Up to ${amount}`;
  return salaryPeriod ? `${amount} ${PERIODS[salaryPeriod]}` : amount;
}

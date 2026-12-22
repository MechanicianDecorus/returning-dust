/** Time is an integer count of watches since the first day of the campaign. */
export const DAY = 4;
export const MONTH = 30 * DAY;
export const YEAR = 12 * MONTH;

export const WATCHES = ['dawn', 'midday', 'dusk', 'night'] as const;
export type Watch = (typeof WATCHES)[number];
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

export interface Moment { year: number; month: number; day: number; watch: Watch; season: Season }

export function moment(t: number): Moment {
  const year = Math.floor(t / YEAR);
  const month = Math.floor((t % YEAR) / MONTH);
  const day = Math.floor((t % MONTH) / DAY);
  return {
    year, month: month + 1, day: day + 1,
    watch: WATCHES[t % DAY] as Watch,
    season: SEASONS[Math.floor(month / 3)] as Season,
  };
}
export const yearOf = (t: number): number => Math.floor(t / YEAR);
export const monthIndex = (t: number): number => Math.floor(t / MONTH);
export const dayIndex = (t: number): number => Math.floor(t / DAY);
export const isNight = (t: number): boolean => t % DAY >= 2;

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export function words(n: number): string {
  if (n === 0) return 'no';
  if (n < 0 || n >= 1000 || !Number.isInteger(n)) return String(n);
  if (n < 20) return ONES[n] as string;
  if (n < 100) return (TENS[Math.floor(n / 10)] as string) + (n % 10 ? `-${ONES[n % 10]}` : '');
  const rest = n % 100;
  return `${ONES[Math.floor(n / 100)]} hundred${rest ? ` and ${words(rest)}` : ''}`;
}
export function ordinal(n: number): string {
  const irregular: Record<number, string> = { 1: 'first', 2: 'second', 3: 'third', 5: 'fifth', 8: 'eighth', 9: 'ninth', 12: 'twelfth' };
  const known = irregular[n];
  if (known) return known;
  if (n > 20 && n < 100 && n % 10) return `${TENS[Math.floor(n / 10)]}-${ordinal(n % 10)}`;
  const w = words(n);
  return w.endsWith('y') ? `${w.slice(0, -1)}ieth` : `${w}th`;
}
export function span(watches: number): string {
  if (watches < DAY) return watches <= 1 ? 'a watch' : `${words(watches)} watches`;
  if (watches < MONTH) { const d = Math.round(watches / DAY); return d === 1 ? 'a day' : `${words(d)} days`; }
  if (watches < YEAR) { const m = Math.round(watches / MONTH); return m === 1 ? 'a month' : `${words(m)} months`; }
  const y = Math.round(watches / YEAR);
  return y === 1 ? 'a year' : `${words(y)} years`;
}

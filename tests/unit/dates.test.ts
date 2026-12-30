import { describe, expect, it } from 'vitest';
import { dialSegments, diff, isDate, plus, summarize, weekdayOf } from '../../src/lib/dates';

const rana = { start: '2026-12-17', end: '2027-01-15' };
/** A period of N days ends start + N - 1. */
const period = (start: string, days: number) => ({ start, end: plus(start, days - 1) });

describe('B01 calendar arithmetic', () => {
  it('counts both ends of a 30-day period', () => {
    expect(period('2026-12-17', 30)).toEqual(rana);
  });
  it('is valid on the last day with 1 day left, and expired the next day with 0', () => {
    expect(summarize([rana], '2027-01-15')).toMatchObject({ active: true, status: 'soon', remaining: 1 });
    expect(summarize([rana], '2027-01-16')).toMatchObject({ active: false, status: 'expired', remaining: 0, end: '2027-01-15' });
  });
  it('crosses leap and non-leap February, months and years', () => {
    expect(plus('2028-02-28', 1)).toBe('2028-02-29');
    expect(plus('2027-02-28', 1)).toBe('2027-03-01');
    expect(period('2028-02-01', 30).end).toBe('2028-03-01');
    expect(plus('2026-12-31', 1)).toBe('2027-01-01');
    expect(diff('2027-01-01', '2026-12-31')).toBe(1);
    expect(diff('2028-03-01', '2028-02-28')).toBe(2);
  });
  it('rejects impossible dates', () => {
    expect(isDate('2027-02-29')).toBe(false);
    expect(isDate('2028-02-29')).toBe(true);
    expect(isDate('15-01-2027')).toBe(false);
  });
  it('numbers weekdays from Monday: Jan 10 2027 is Sunday, Jan 11 Monday', () => {
    expect(weekdayOf('2027-01-10')).toBe(7);
    expect(weekdayOf('2027-01-11')).toBe(1);
  });
});

describe('coverage status', () => {
  it('shows 36 inclusive days after the early renewal of Rana', () => {
    const renewal = period(plus(rana.end, 1), 30);
    expect(renewal).toEqual({ start: '2027-01-16', end: '2027-02-14' });
    expect(summarize([rana, renewal], '2027-01-10')).toMatchObject({ remaining: 36, end: '2027-02-14', status: 'active' });
  });
  it('is expiring soon from 7 days before the last day', () => {
    expect(summarize([rana], '2027-01-07').status).toBe('active');
    expect(summarize([rana], '2027-01-08').status).toBe('soon');
  });
  it('B09 keeps a future period with a gap out of the active coverage', () => {
    const later = period('2027-03-01', 30);
    expect(summarize([rana, later], '2027-01-10')).toMatchObject({ end: '2027-01-15', latestEnd: later.end, status: 'soon' });
    expect(summarize([rana, later], '2027-02-01')).toMatchObject({ status: 'scheduled', active: false, remaining: 0, start: '2027-03-01' });
  });
  it('fills the 48-part dial from the actual remaining share', () => {
    expect(dialSegments(summarize([rana], '2026-12-17')).count).toBe(48);
    expect(dialSegments(summarize([rana], '2027-01-15')).count).toBe(2);
    expect(dialSegments(summarize([rana], '2027-01-16')).count).toBe(0);
    expect(dialSegments(summarize([period('2027-03-01', 30)], '2027-01-10')).count).toBe(0);
  });
});

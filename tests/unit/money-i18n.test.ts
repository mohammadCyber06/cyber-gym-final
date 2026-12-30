import { describe, expect, it } from 'vitest';
import { ar } from '../../src/i18n/ar';
import { en } from '../../src/i18n/en';
import { formatters, type PluralBase } from '../../src/i18n';
import { amountText, parseAmount, sumCents, toCents } from '../../src/lib/money';

describe('money', () => {
  it('adds in integer cents without floating point drift', () => {
    expect(sumCents([0.1, 0.2])).toBe(30);
    expect(toCents('35.00') - toCents('29.75')).toBe(525);
    expect(toCents(35) - toCents(27.99)).toBe(701);
  });
  it('B02 accepts at most two decimals and no sign, exponent or blank', () => {
    expect(parseAmount('0.01')).toBe(1);
    expect(parseAmount(' 20 ')).toBe(2000);
    expect(parseAmount('29.75')).toBe(2975);
    for (const bad of ['', '-1', '1.001', '1e2', '20,5', '.5', 'abc', '12345678']) expect(parseAmount(bad)).toBeNull();
    expect(amountText(2975)).toBe('29.75');
  });
  it('shows one signed balance and Western digits in both languages', () => {
    const english = formatters('en');
    const arabic = formatters('ar');
    expect(english.balance(3000)).toBe('\u221230.00 JOD');
    expect(english.balance(0)).toBe('0.00 JOD');
    expect(english.money(2975)).toBe('29.75 JOD');
    expect(english.money(13000)).toBe('130 JOD');
    expect(english.date('2027-01-15')).toBe('15 Jan 2027');
    expect(arabic.money(13000)).toBe('130 د.أ');
    expect(arabic.date('2027-01-15')).toMatch(/15.*2027/);
    expect(arabic.date('2027-01-15')).not.toMatch(/[\u0660-\u0669]/);
  });
});

describe('D06a dictionaries', () => {
  it('has the same keys and the same placeholders in English and Arabic', () => {
    expect(Object.keys(ar).sort()).toEqual(Object.keys(en).sort());
    const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(ar[key].trim(), key).not.toBe('');
      // singular and dual Arabic forms spell the number out
      if (!/\.(zero|one|two)$/.test(key)) expect(holes(ar[key]), key).toEqual(holes(en[key]));
    }
  });
  it('has a text for every plural category of both languages, including zero', () => {
    for (const locale of ['en', 'ar'] as const) {
      const { plural } = formatters(locale);
      for (const base of ['days', 'exercises', 'machinesAssigned', 'renewalsNeeded'] satisfies PluralBase[]) {
        for (const n of [0, 1, 2, 3, 11, 36, 100, 102]) expect(plural(base, n)).toBeTruthy();
      }
    }
  });
});

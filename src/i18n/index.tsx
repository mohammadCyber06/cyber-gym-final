import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ar } from './ar';
import { en, type Key } from './en';

export type { Key };
export type Locale = 'en' | 'ar';
type Vars = Record<string, string | number>;

const STORE = 'cyber-gym-lang';

export function translate(locale: Locale, key: Key, vars?: Vars): string {
  const text: string = (locale === 'ar' ? ar : en)[key];
  return vars ? text.replace(/\{(\w+)\}/g, (all, name: string) => String(vars[name] ?? all)) : text;
}

export type PluralBase = 'days' | 'exercises' | 'machinesAssigned' | 'renewalsNeeded';

export function formatters(locale: Locale) {
  // Western digits in both locales; Arabic month and weekday names in Arabic.
  const dateFormat = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-JO-u-nu-latn' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const monthFormat = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-JO-u-nu-latn' : 'en', {
    month: 'short',
    timeZone: 'UTC',
  });
  const rules = new Intl.PluralRules(locale === 'ar' ? 'ar' : 'en');
  const unit = locale === 'ar' ? 'د.أ' : 'JOD';
  const t = (key: Key, vars?: Vars) => translate(locale, key, vars);
  return {
    t,
    date: (s: string | null | undefined) => (s ? dateFormat.format(new Date(`${s}T00:00:00Z`)) : '—'),
    month: (s: string) => monthFormat.format(new Date(`${s}-01T00:00:00Z`)),
    /** Amount given in integer cents; decimals only when there is a fraction. */
    money: (cents: number) =>
      `${(cents / 100).toLocaleString('en-US', {
        minimumFractionDigits: cents % 100 ? 2 : 0,
        maximumFractionDigits: 2,
      })} ${unit}`,
    /** The single signed member balance: −30.00 JOD when owed, 0.00 JOD when clear. */
    balance: (owedCents: number) => `${owedCents > 0 ? '\u2212' : ''}${(owedCents / 100).toFixed(2)} ${unit}`,
    plural: (base: PluralBase, n: number) => t(`${base}.${rules.select(n)}` as Key, { n }),
  };
}

type I18n = ReturnType<typeof formatters> & { locale: Locale; toggleLocale: () => void };

const Context = createContext<I18n | null>(null);

function initialLocale(): Locale {
  try {
    return localStorage.getItem(STORE) === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(STORE, locale);
    } catch {
      /* preference only */
    }
  }, [locale]);
  const value = useMemo<I18n>(
    () => ({ ...formatters(locale), locale, toggleLocale: () => setLocale((l) => (l === 'en' ? 'ar' : 'en')) }),
    [locale],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useI18n() {
  const value = useContext(Context);
  if (!value) throw new Error('I18nProvider missing');
  return value;
}

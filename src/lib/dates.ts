/** Calendar-date arithmetic on YYYY-MM-DD strings, ported from the V5 logic.js. No time zones, no clocks. */
export interface Period {
  start: string;
  end: string;
}

export type MemberStatus = 'active' | 'soon' | 'expired' | 'scheduled';

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const; // 1 = Monday

const utc = (s: string) => Date.parse(`${s}T00:00:00Z`);

export const plus = (s: string, n: number) => new Date(utc(s) + n * 86_400_000).toISOString().slice(0, 10);

export const diff = (a: string, b: string) => Math.round((utc(a) - utc(b)) / 86_400_000);

export const isDate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(utc(s)) && new Date(utc(s)).toISOString().slice(0, 10) === s;

export const weekdayOf = (s: string) => ((new Date(utc(s)).getUTCDay() + 6) % 7) + 1;

export interface Summary {
  status: MemberStatus;
  active: boolean;
  start: string | null;
  end: string | null;
  remaining: number;
  latestEnd: string | null;
}

/** Adjacent periods count as one continuous coverage; gaps do not. */
export function summarize(periods: Period[], today: string): Summary {
  const sorted = [...periods].sort((a, b) => a.start.localeCompare(b.start));
  const merged: Period[] = [];
  for (const p of sorted) {
    const last = merged.at(-1);
    if (last && p.start <= plus(last.end, 1)) {
      if (p.end > last.end) last.end = p.end;
    } else merged.push({ start: p.start, end: p.end });
  }
  const current = merged.find((p) => p.start <= today && today <= p.end);
  const future = merged.find((p) => p.start > today);
  const recent = merged.filter((p) => p.end < today).at(-1);
  return {
    status: current ? (diff(current.end, today) <= 7 ? 'soon' : 'active') : future ? 'scheduled' : 'expired',
    active: !!current,
    start: current?.start ?? future?.start ?? recent?.start ?? null,
    end: current?.end ?? future?.end ?? recent?.end ?? null,
    remaining: current ? diff(current.end, today) + 1 : 0,
    latestEnd: merged.at(-1)?.end ?? null,
  };
}

/** Lit segments of the 48-part membership dial. */
export function dialSegments(s: Summary) {
  const total = s.active && s.start && s.end ? Math.max(1, diff(s.end, s.start) + 1) : 1;
  const fraction = s.active ? Math.min(1, s.remaining / total) : 0;
  return { fraction, count: Math.max(s.remaining > 0 ? 1 : 0, Math.round(48 * fraction)) };
}

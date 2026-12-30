/** JOD with two decimals, held as integer cents so sums never drift. */
export const toCents = (v: string | number) => Math.round(Number(v) * 100);

export const sumCents = (values: (string | number)[]) => values.reduce<number>((a, v) => a + toCents(v), 0);

/** Accepts only a plain positive-or-zero amount with at most two decimals. */
export function parseAmount(raw: string): number | null {
  const s = raw.trim();
  return /^\d{1,7}(\.\d{1,2})?$/.test(s) ? toCents(s) : null;
}

export const amountText = (cents: number) => (cents / 100).toFixed(2);

/**
 * One operation ID per user intent. Only the opaque ID is kept in sessionStorage, so a reload
 * during an unknown outcome asks the server instead of creating a second payment.
 */
import { AppError, isNetworkError } from './errors';
import { supabase } from './supabase';

const KEY = 'cg-pending-ops';

export function pendingOps(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
const save = (ids: string[]) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* storage unavailable: recovery after reload is not possible, the server stays authoritative */
  }
};
export const trackOp = (id: string) => save([...new Set([...pendingOps(), id])]);
export const forgetOp = (id: string) => save(pendingOps().filter((x) => x !== id));
export const clearOps = () => {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
};

export const newOpId = () => crypto.randomUUID();

export interface OpStatus {
  status: 'committed' | 'pending' | 'not_found';
  result?: Record<string, unknown>;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Keeps asking until the server answers. */
export async function checkStatus(op: string): Promise<OpStatus> {
  for (;;) {
    if (navigator.onLine) {
      const { data, error } = await supabase.rpc('operation_status', { p_op: op });
      if (!error) return data as OpStatus;
      if (!isNetworkError(error)) throw new AppError(error.message);
    }
    await wait(1500);
  }
}

/**
 * Runs a mutation once. On a lost connection it reconciles with the server:
 * committed returns the stored result, otherwise 'not_saved' so the same ID can be retried.
 */
export async function runOperation<T>(
  op: string,
  send: () => PromiseLike<{ data: unknown; error: unknown }>,
  onUnknown: () => void,
): Promise<T> {
  if (!navigator.onLine) throw new AppError('offline');
  trackOp(op);
  let failure: unknown;
  try {
    const { data, error } = await send();
    if (!error) {
      forgetOp(op);
      return data as T;
    }
    failure = error;
  } catch (e) {
    failure = e;
  }
  if (!isNetworkError(failure)) {
    forgetOp(op);
    throw new AppError((failure as { message?: string }).message ?? 'failed');
  }
  onUnknown();
  const res = await checkStatus(op);
  forgetOp(op);
  if (res.status === 'committed') return res.result as T;
  throw new AppError('not_saved');
}

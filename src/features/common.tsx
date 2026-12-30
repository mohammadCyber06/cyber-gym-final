import { useEffect, useRef, useState } from 'react';
import { useToast } from '../components/feedback';
import { Icon } from '../components/Icon';
import { translate, useI18n, type Key } from '../i18n';
import { en } from '../i18n/en';
import { AppError } from '../lib/errors';
import { newOpId, runOperation } from '../lib/operations';

export function errorKey(e: unknown): Key {
  const code = e instanceof AppError ? e.code : String((e as { message?: string })?.message ?? '');
  const key = `err.${code}`;
  return key in en ? (key as Key) : 'err.failed';
}

/**
 * One operation ID per intent: kept across failed or unknown attempts, replaced only after success.
 * A second click while a request is running does nothing.
 */
export function useSubmit() {
  const op = useRef<string | null>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(false);
  const notify = useToast();
  const { locale } = useI18n();

  async function run<T>(
    send: (op: string) => PromiseLike<{ data: unknown; error: unknown }>,
    onError?: (key: Key) => void,
  ): Promise<T | undefined> {
    if (busy.current) return undefined;
    busy.current = true;
    op.current ??= newOpId();
    const id = op.current;
    setPending(true);
    try {
      const result = await runOperation<T>(id, () => send(id), () => setChecking(true));
      op.current = null;
      return result;
    } catch (e) {
      const key = errorKey(e);
      notify(translate(locale, key), 'error');
      onError?.(key);
      return undefined;
    } finally {
      busy.current = false;
      setPending(false);
      setChecking(false);
    }
  }
  return { run, pending, checking };
}

export function Checking({ show }: { show: boolean }) {
  const { t } = useI18n();
  return show ? (
    <div className="notice warning-notice" role="status">
      <Icon name="clock" />
      <span>{t('state.checking')}</span>
    </div>
  ) : null;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Number counts up once on entry; reduced motion shows the final value immediately. */
export function CountUp({ value, format = String, ms = 650 }: { value: number; format?: (n: number) => string; ms?: number }) {
  const [progress, setProgress] = useState(() => (reducedMotion() ? 1 : 0));
  useEffect(() => {
    if (progress === 1) return;
    let frame = 0;
    let start = 0;
    const step = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / ms);
      setProgress(t);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // animate once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const eased = 1 - Math.pow(1 - progress, 3);
  return <>{format(progress === 1 ? value : Math.round(value * eased))}</>;
}

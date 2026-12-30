export class AppError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

interface Failure {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

/** True when we cannot know whether the server received or committed the request. */
export function isNetworkError(e: unknown): boolean {
  const f = (e ?? {}) as Failure;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (f.name === 'AuthRetryableFetchError') return true;
  return !f.code && !f.status && /fetch|network|load failed|abort|timed? ?out/i.test(f.message ?? '');
}

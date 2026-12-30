import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { Icon } from './Icon';
import { Button } from './ui';

// ---------------------------------------------------------------- toast

type Kind = 'success' | 'error';
type Notify = (message: string, kind?: Kind) => void;
const ToastContext = createContext<Notify>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; kind: Kind; visible: boolean }>({ message: '', kind: 'success', visible: false });
  const timer = useRef(0);
  const notify = useCallback<Notify>((message, kind = 'success') => {
    window.clearTimeout(timer.current);
    setToast({ message, kind, visible: true });
    timer.current = window.setTimeout(() => setToast((t) => ({ ...t, visible: false })), 3600);
  }, []);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div id="toast" className={`toast ${toast.kind} ${toast.visible ? 'visible' : ''}`} role="status" aria-live="polite">
        {toast.message && (
          <>
            <Icon name={toast.kind === 'error' ? 'warning' : 'check'} />
            <span>{toast.message}</span>
          </>
        )}
      </div>
    </ToastContext.Provider>
  );
}

// ---------------------------------------------------------------- connection

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};
export const useOnline = () => useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

export function OfflineBanner() {
  const online = useOnline();
  const { t } = useI18n();
  return online ? null : (
    <div id="offline" role="status">
      {t('state.offline')}
    </div>
  );
}

// ---------------------------------------------------------------- modal

interface ModalProps {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  confirmDisabled?: boolean;
  hideCancel?: boolean;
}

/** Accessible dialog: focus stays inside, Escape and backdrop cancel, focus returns afterwards. */
export function Modal({ title, children, confirmLabel, onConfirm, onClose, confirmDisabled, hideCancel }: ModalProps) {
  const { t } = useI18n();
  const box = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () =>
      Array.from(box.current?.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href]') ?? []).filter(
        (el) => !el.hasAttribute('disabled'),
      );
    (box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? focusable().at(-1))?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab') return;
      const items = focusable();
      const first = items[0];
      const last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-title" ref={box}>
        <div className="panel-head">
          <h2 id="modal-title">{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('common.close')}>
            <Icon name="close" />
          </button>
        </div>
        {children}
        <div className="form-footer">
          {!hideCancel && (
            <Button variant="quiet" onClick={onClose}>
              {t('common.cancel')}
            </Button>
          )}
          <Button icon="check" onClick={onConfirm} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </div>
      </section>
    </div>
  );
}

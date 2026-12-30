import { useState, useSyncExternalStore } from 'react';
import { useI18n } from '../i18n';
import { Modal } from './feedback';

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

let deferred: InstallPrompt | null = null;
const listeners = new Set<() => void>();
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallPrompt;
  listeners.forEach((l) => l());
});

export function useInstall() {
  const prompt = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => deferred,
  );
  const [help, setHelp] = useState(false);
  const { t } = useI18n();
  const install = async () => {
    if (prompt) {
      await prompt.prompt();
      deferred = null;
    } else setHelp(true);
  };
  const dialog = help ? (
    <Modal title={t('install.title')} confirmLabel={t('common.gotIt')} hideCancel onConfirm={() => setHelp(false)} onClose={() => setHelp(false)}>
      <p>{t('install.ios')}</p>
      <p>{t('install.android')}</p>
    </Modal>
  ) : null;
  return { install, dialog };
}

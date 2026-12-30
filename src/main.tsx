import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { router } from './app/router';
import { AuthProvider } from './auth/AuthProvider';
import { OfflineBanner, ToastProvider } from './components/feedback';
import { I18nProvider, useI18n } from './i18n';
import { ThemeProvider } from './theme';
import './styles/v5.css';
import './styles/tailwind.css';
import './styles/app.css';

function Crashed() {
  const { t } = useI18n();
  return (
    <div className="public-layout">
      <main>
        <section className="panel">
          <p>{t('state.crash')}</p>
          <button type="button" className="btn primary" onClick={() => window.location.reload()}>
            {t('state.reload')}
          </button>
        </section>
      </main>
    </div>
  );
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Crashed /> : this.props.children;
  }
}

createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <I18nProvider>
      <ThemeProvider>
        <Boundary>
          <ToastProvider>
            <AuthProvider>
              <OfflineBanner />
              <RouterProvider router={router} />
            </AuthProvider>
          </ToastProvider>
        </Boundary>
      </ThemeProvider>
    </I18nProvider>
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

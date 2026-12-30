import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../i18n';
import type { MemberStatus } from '../lib/dates';
import { useTheme } from '../theme';
import { Icon, type IconName } from './Icon';

export function Logo() {
  return (
    <div className="brand" dir="ltr">
      <span className="brand-icon">
        <img src="/assets/icon-192.png" alt="" />
      </span>
      <span>
        CYBER<span className="brand-accent">GYM</span>
        <small>STRENGTH / SYSTEMS</small>
      </span>
    </div>
  );
}

export function LinkButton({ to, icon = 'arrow', variant = 'primary', children }: { to: string; icon?: IconName; variant?: string; children: ReactNode }) {
  return (
    <Link className={`btn ${variant}`} to={to}>
      <Icon name={icon} size={18} />
      {children}
    </Link>
  );
}

export function Button({
  icon,
  variant = 'primary',
  children,
  ...rest
}: { icon?: IconName; variant?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`btn ${variant}`} {...rest}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

export function PageHead({ title, sub, actions }: { title: string; sub: string; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="head-actions">{actions}</div>
    </div>
  );
}

export function Empty({ title, desc, children }: { title: string; desc?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name="search" size={28} />
      </span>
      <h3>{title}</h3>
      {desc && <p>{desc}</p>}
      {children}
    </div>
  );
}

export function Field({ label, help, error, children }: { label: string; help?: string; error?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {help && <small>{help}</small>}
      {error && (
        <small className="field-error" role="alert">
          {error}
        </small>
      )}
    </label>
  );
}

export function Status({ status }: { status: MemberStatus }) {
  const { t } = useI18n();
  return (
    <span className={`status ${status}`}>
      <span />
      {t(`status.${status}`)}
    </span>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0] ?? '')
    .join('')
    .toUpperCase();

export function Avatar({ name, number }: { name: string; number: string }) {
  return (
    <span className={`avatar a${number.charCodeAt(number.length - 1) % 4}`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function ThemeButton({ wide = false }: { wide?: boolean }) {
  const { theme, toggle } = useTheme();
  const { t } = useI18n();
  const label = t(theme === 'dark' ? 'common.switchLight' : 'common.switchDark');
  return (
    <button
      type="button"
      className={`icon-btn theme-toggle ${wide ? 'theme-wide' : ''}`}
      onClick={toggle}
      aria-label={label}
      title={label}
      aria-pressed={theme === 'dark'}
      data-theme-toggle
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
      {wide && <span>{t(theme === 'dark' ? 'common.lightMode' : 'common.darkMode')}</span>}
    </button>
  );
}

export function LanguageButton({ wide = false }: { wide?: boolean }) {
  const { t, locale, toggleLocale } = useI18n();
  return (
    <button
      type="button"
      className={`icon-btn lang-toggle ${wide ? 'theme-wide' : ''}`}
      onClick={toggleLocale}
      aria-label={`${t('common.language')}: ${t('common.otherLanguage')}`}
      title={t('common.otherLanguage')}
      data-lang-toggle
    >
      <span lang={locale === 'en' ? 'ar' : 'en'}>{t(wide ? 'common.otherLanguage' : 'common.otherLanguageShort')}</span>
    </button>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="skeleton" role="status" aria-label={t('common.loading')}>
      <span />
      <span />
      <span />
    </div>
  );
}

export function LoadError({ retry }: { retry: () => void }) {
  const { t } = useI18n();
  return (
    <section className="panel">
      <Empty title={t('state.loadFailed')} desc={t('state.offline')}>
        <Button icon="refresh" onClick={() => retry()}>
          {t('common.retry')}
        </Button>
      </Empty>
    </section>
  );
}

export function Missing({ back, message }: { back: string; message?: string }) {
  const { t } = useI18n();
  return (
    <section className="panel">
      <Empty title={t('state.unavailableTitle')} desc={message ?? t('state.notFound')}>
        <LinkButton to={back} icon="back">
          {t('common.goBack')}
        </LinkButton>
      </Empty>
    </section>
  );
}

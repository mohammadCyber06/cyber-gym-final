import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { useToast } from '../../components/feedback';
import { Icon } from '../../components/Icon';
import { LanguageButton, Logo, ThemeButton } from '../../components/ui';
import { useI18n, type Key } from '../../i18n';
import { isNetworkError } from '../../lib/errors';
import { useTheme } from '../../theme';

export function LoginPage({ which }: { which: 'staff' | 'member' }) {
  const { t } = useI18n();
  const { state, signIn } = useAuth();
  const navigate = useNavigate();
  const notify = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [pending, setPending] = useState(false);
  useTheme(which);

  if (state.status === 'in' && !pending) return <Navigate to={state.role === 'reception' ? '/admin' : '/me'} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (!email.trim() || !password) return setError('login.required');
    setPending(true);
    setError(null);
    try {
      const who = await signIn(email.trim(), password);
      notify(who.member ? t('toast.welcomeMember', { name: who.member.full_name.split(' ')[0]! }) : t('toast.welcomeStaff'));
      void navigate(who.role === 'reception' ? '/admin' : '/me', { replace: true });
    } catch (err) {
      const message = (err as Error).message;
      setError(isNetworkError(err) ? 'login.network' : message === 'no_role' ? 'login.noRole' : 'login.invalid');
      setPending(false);
    }
  }

  return (
    <div className={`login-layout login-${which}`}>
      <div className="login-visual">
        <Logo />
        <div className="login-copy">
          <span className="overline">
            <span /> {t('brand.purpose')}
          </span>
          <h1>
            {t('login.headline1')}
            <br />
            {t('login.headline2')}
            <br />
            <em>{t('login.headline3')}</em>
          </h1>
          <p>{t('login.lead')}</p>
        </div>
      </div>
      <main className="login-main">
        <div className="login-inner">
          <div className="login-tools">
            <ThemeButton />
            <LanguageButton />
          </div>
          <div className="mobile-logo">
            <Logo />
          </div>
          {which === 'member' && (
            <div className="login-member-banner">
              <div>
                <h2>{t('login.bannerTitle')}</h2>
                <p>{t('login.bannerSub')}</p>
              </div>
            </div>
          )}
          <div className="role-switch">
            <Link className={which === 'staff' ? 'selected' : ''} to="/login/reception" replace>
              <Icon name="dashboard" size={17} />
              {t('common.reception')}
            </Link>
            <Link className={which === 'member' ? 'selected' : ''} to="/login/member" replace>
              <Icon name="user" size={17} />
              {t('common.member')}
            </Link>
          </div>
          <h1>{t(which === 'staff' ? 'login.welcome' : 'login.ready')}</h1>
          <p className="login-sub">{t(which === 'staff' ? 'login.staffSub' : 'login.memberSub')}</p>
          <form className="login-form" onSubmit={(e) => void submit(e)} noValidate>
            <label className="field">
              <span>{t('login.email')}</span>
              <input name="email" type="email" dir="ltr" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="field">
              <span>{t('login.password')}</span>
              <div className="password-field" dir="ltr">
                <input
                  name="password"
                  type={visible ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder={t('login.passwordPlaceholder')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button type="button" className="icon-btn" aria-label={t('login.togglePassword')} aria-pressed={visible} onClick={() => setVisible((v) => !v)}>
                  <Icon name="eye" />
                </button>
              </div>
            </label>
            <div className="error-text" role="alert">
              {error && t(error)}
            </div>
            <button className="btn primary login-submit" type="submit" disabled={pending}>
              {t(pending ? 'login.pending' : 'common.signIn')} <Icon name="arrow" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

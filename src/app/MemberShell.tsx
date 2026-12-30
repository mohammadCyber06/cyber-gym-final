import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { useToast } from '../components/feedback';
import { Icon, type IconName } from '../components/Icon';
import { Avatar, LanguageButton, Logo, ThemeButton } from '../components/ui';
import { useI18n, type Key } from '../i18n';
import type { Member } from '../lib/data';
import { useTheme } from '../theme';
import { ClockProvider } from './clock';

const nav: [string, Key, IconName][] = [
  ['/me', 'nav.home', 'card'],
  ['/me/workout', 'nav.workout', 'dumbbell'],
  ['/me/guide', 'nav.machines', 'search'],
  ['/me/profile', 'nav.profile', 'user'],
];

let entryShown = false;

/** Short cinematic entrance, once per sign-in. Skipped for reduced motion. */
function Entry() {
  const [visible, setVisible] = useState(() => !entryShown && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    entryShown = true;
    if (!visible) return;
    const timer = window.setTimeout(() => setVisible(false), 1020);
    return () => window.clearTimeout(timer);
  }, [visible]);
  return visible ? (
    <div id="entry-layer" className="entering" aria-hidden="true">
      <div className="entry-sweep" />
      <div className="entry-brand" dir="ltr">
        <img src="/assets/icon-192.png" alt="" />
        <strong>
          CYBER<span>GYM</span>
        </strong>
        <div className="entry-line" />
      </div>
    </div>
  ) : null;
}

export function MemberShell({ member }: { member: Member }) {
  const { t } = useI18n();
  const { signOut } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useTheme('member');
  useEffect(() => {
    document.body.dataset.section = 'member';
    return () => {
      delete document.body.dataset.section;
    };
  }, []);
  // braces matter: scrollTo can return a promise, which is not a cleanup function
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="member-layout">
      <Entry />
      <header className="member-header">
        <Logo />
        <div className="member-header-actions">
          <ThemeButton />
          <LanguageButton />
          <Link to="/me/profile" className="member-avatar-link" aria-label={t('my.avatar')}>
            <Avatar name={member.full_name} number={member.member_number} />
          </Link>
          <button
            type="button"
            className="icon-btn"
            id="logout"
            aria-label={t('common.signOut')}
            title={t('common.signOut')}
            onClick={() => {
              entryShown = false;
              void signOut().then(() => {
                notify(t('toast.signedOut'));
                void navigate('/login/member');
              });
            }}
          >
            <Icon name="logout" />
          </button>
        </div>
      </header>
      <main className="member-content" key={pathname}>
        <ClockProvider>
          <Outlet context={member} />
        </ClockProvider>
      </main>
      <nav className="member-nav" aria-label={t('nav.member')}>
        {nav.map(([to, key, icon]) => (
          <NavLink key={to} to={to} end={to === '/me'} className={({ isActive }) => (isActive ? 'selected' : '')}>
            <span className="nav-icon">
              <Icon name={icon} size={23} />
            </span>
            <span>{t(key)}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

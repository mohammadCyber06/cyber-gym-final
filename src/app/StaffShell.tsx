import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { Modal, useToast } from '../components/feedback';
import { Icon, type IconName } from '../components/Icon';
import { useInstall } from '../components/install';
import { LanguageButton, Logo, ThemeButton } from '../components/ui';
import { hasUnsaved } from '../features/workouts/unsaved';
import { useI18n, type Key } from '../i18n';
import { checkStatus, forgetOp, pendingOps } from '../lib/operations';
import { useTheme } from '../theme';
import { ClockProvider, useClock } from './clock';

const nav: [string, Key, IconName][] = [
  ['/admin', 'nav.overview', 'dashboard'],
  ['/admin/members', 'nav.members', 'users'],
  ['/admin/renew', 'nav.renewals', 'refresh'],
  ['/admin/machines', 'nav.equipment', 'dumbbell'],
  ['/admin/workouts', 'nav.workouts', 'list'],
  ['/admin/qr', 'nav.qr', 'qr'],
];

/** Soft green glow that follows a real mouse. Never for touch; hidden by CSS for reduced motion. */
function useCursorGlow() {
  useEffect(() => {
    let frame = 0;
    let x = 0;
    let y = 0;
    const paint = () => {
      frame = 0;
      document.body.style.setProperty('--cursor-x', `${x}px`);
      document.body.style.setProperty('--cursor-y', `${y}px`);
      document.body.classList.add('cursor-lit');
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX;
      y = e.clientY;
      frame ||= requestAnimationFrame(paint);
    };
    const clear = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      document.body.classList.remove('cursor-lit');
    };
    const out = (e: MouseEvent) => {
      if (!e.relatedTarget) clear();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('blur', clear);
    window.addEventListener('mouseout', out);
    return () => {
      clear();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('blur', clear);
      window.removeEventListener('mouseout', out);
    };
  }, []);
}

/** After a reload, ask the server what happened to any unfinished change before new ones are made. */
function useRecovery() {
  const notify = useToast();
  const { t } = useI18n();
  const [checking, setChecking] = useState(() => pendingOps().length > 0);
  const started = useRef(false);
  const tr = useRef(t);
  useEffect(() => {
    tr.current = t;
  });
  useEffect(() => {
    if (started.current || !pendingOps().length) return;
    started.current = true;
    void (async () => {
      for (const id of pendingOps()) {
        try {
          const res = await checkStatus(id);
          forgetOp(id);
          notify(tr.current(res.status === 'committed' ? 'state.saved' : 'state.notSaved'), res.status === 'committed' ? 'success' : 'error');
        } catch {
          forgetOp(id);
        }
      }
      setChecking(false);
    })();
  }, [notify]);
  return checking;
}

function TopDate() {
  const { t, date } = useI18n();
  const { today, simulated } = useClock();
  return (
    <div className="demo-date">
      <Icon name="calendar" size={17} />
      <span className="date-label">{t('common.today')}</span>
      <b data-testid="effective-date">{date(today)}</b>
      {simulated && <em className="sim-badge">{t('common.simulation')}</em>}
    </div>
  );
}

export function StaffShell() {
  const { t } = useI18n();
  const { signOut } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const { install, dialog } = useInstall();
  const checking = useRecovery();
  const [leaving, setLeaving] = useState(false);
  const leave = () => {
    void signOut().then(() => {
      notify(t('toast.signedOut'));
      void navigate('/login/reception');
    });
  };
  useTheme('staff');
  useCursorGlow();

  useEffect(() => {
    document.body.dataset.section = 'staff';
    return () => {
      delete document.body.dataset.section;
    };
  }, []);

  // close the drawer and start at the top on each page
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }
  // braces matter: scrollTo can return a promise, which is not a cleanup function
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const current = nav.filter(([to]) => (to === '/admin' ? pathname === to : pathname.startsWith(to))).at(-1) ?? nav[0]!;

  return (
    <ClockProvider>
      <div className="staff-layout">
        <aside className={`sidebar ${open ? 'open' : ''}`}>
          <Logo />
          <div className="side-label">{t('nav.management')}</div>
          <nav>
            {nav.map(([to, key, icon]) => (
              <NavLink key={to} to={to} end={to === '/admin'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                <Icon name={icon} />
                <span>{t(key)}</span>
                {current[0] === to && <i />}
              </NavLink>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <button type="button" className="nav-link" onClick={() => void install()}>
              <Icon name="install" />
              {t('common.installApp')}
            </button>
            <button
              type="button"
              id="logout"
              className="nav-link logout"
              onClick={() => (hasUnsaved() ? setLeaving(true) : leave())}
            >
              <Icon name="logout" />
              {t('common.signOut')}
            </button>
          </div>
        </aside>
        {open && <button type="button" className="scrim" aria-label={t('common.close')} onClick={() => setOpen(false)} />}
        <div className="workspace">
          <header className="topbar">
            <div className="top-left">
              <button type="button" id="menu-toggle" className="icon-btn menu-toggle" aria-label={t('nav.open')} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                <Icon name="menu" />
              </button>
              <span className="breadcrumb">
                {t('nav.workspace')} <span>/</span> <b>{t(current[1])}</b>
              </span>
            </div>
            <div className="top-right">
              <ThemeButton />
              <LanguageButton />
              <TopDate />
              <Link className="admin-avatar" to="/admin" aria-label={t('common.reception')}>
                RA
              </Link>
            </div>
          </header>
          <main className="main-content" key={pathname}>
            {checking ? (
              <div className="notice warning-notice" role="status">
                <Icon name="clock" />
                <span>{t('state.checking')}</span>
              </div>
            ) : (
              <Outlet />
            )}
          </main>
        </div>
      </div>
      {dialog}
      {leaving && (
        <Modal title={t('workouts.leaveTitle')} confirmLabel={t('workouts.leave')} onConfirm={leave} onClose={() => setLeaving(false)}>
          <p>{t('workouts.leaveBody')}</p>
        </Modal>
      )}
    </ClockProvider>
  );
}

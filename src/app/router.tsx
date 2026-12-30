import type { ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { useAuth, type Role } from '../auth/AuthProvider';
import { Button, Empty, LanguageButton, LinkButton, Loading, Logo, ThemeButton } from '../components/ui';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { LoginPage } from '../features/login/LoginPage';
import { MachineEditPage, MachineNewPage } from '../features/machines/MachineFormPage';
import { MachineListPage } from '../features/machines/MachineListPage';
import { StaffMachinePage } from '../features/machines/StaffMachinePage';
import { MemberGuidePage } from '../features/member/MemberGuidePage';
import { MemberHomePage } from '../features/member/MemberHomePage';
import { MemberSelfPage } from '../features/member/MemberSelfPage';
import { MemberWorkoutPage } from '../features/member/MemberWorkoutPage';
import { MemberEditPage, MemberNewPage } from '../features/members/MemberFormPage';
import { MemberListPage } from '../features/members/MemberListPage';
import { MemberProfilePage } from '../features/members/MemberProfilePage';
import { PublicMachinePage } from '../features/public/PublicMachinePage';
import { QrPage } from '../features/qr/QrPage';
import { RenewPage } from '../features/renewal/RenewPage';
import { WorkoutPage } from '../features/workouts/WorkoutPage';
import { useI18n, type Key } from '../i18n';
import { MemberShell } from './MemberShell';
import { StaffShell } from './StaffShell';

const home = (role: Role) => (role === 'reception' ? '/admin' : '/me');
/** V5 rule: phones start at the member login, wider screens at reception. */
const defaultLogin = () => (window.matchMedia('(max-width: 760px)').matches ? '/login/member' : '/login/reception');

function Notice({ title, desc, children }: { title: Key; desc?: Key; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="public-layout">
      <header className="public-header">
        <Logo />
        <div className="public-tools">
          <ThemeButton />
          <LanguageButton />
        </div>
      </header>
      <main>
        <section className="panel">
          <Empty title={t(title)} desc={desc ? t(desc) : undefined}>
            {children}
          </Empty>
        </section>
      </main>
    </div>
  );
}

function Neutral() {
  return (
    <div className="public-layout">
      <main>
        <Loading />
      </main>
    </div>
  );
}

/** Nothing private renders until the session and trusted role are known. */
function RequireRole({ role }: { role: Role }) {
  const { state, retry } = useAuth();
  const { t } = useI18n();
  if (state.status === 'loading') return <Neutral />;
  if (state.status === 'error') {
    return (
      <Notice title="state.loadFailed" desc="state.offline">
        <Button icon="refresh" onClick={retry}>
          {t('common.retry')}
        </Button>
      </Notice>
    );
  }
  if (state.status === 'out') return <Navigate to={role === 'reception' ? '/login/reception' : '/login/member'} replace />;
  if (state.role !== role) {
    return (
      <Notice title="state.denied">
        <LinkButton to={home(state.role)} icon="back">
          {t('common.goHome')}
        </LinkButton>
      </Notice>
    );
  }
  return role === 'reception' ? <StaffShell /> : <MemberShell member={state.member!} />;
}

function Start() {
  const { state } = useAuth();
  if (state.status === 'loading') return <Neutral />;
  return <Navigate to={state.status === 'in' ? home(state.role) : defaultLogin()} replace />;
}

function NotFound() {
  const { t } = useI18n();
  return (
    <Notice title="state.unavailableTitle" desc="state.notFound">
      <LinkButton to="/" icon="back">
        {t('common.goBack')}
      </LinkButton>
    </Notice>
  );
}

export const router = createBrowserRouter([
  { path: '/', element: <Start /> },
  { path: '/login', element: <Start /> },
  { path: '/login/reception', element: <LoginPage key="staff" which="staff" /> },
  { path: '/login/member', element: <LoginPage key="member" which="member" /> },
  {
    path: '/admin',
    element: <RequireRole role="reception" />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'members', element: <MemberListPage /> },
      { path: 'members/new', element: <MemberNewPage /> },
      { path: 'members/:number', element: <MemberProfilePage /> },
      { path: 'members/:number/edit', element: <MemberEditPage /> },
      { path: 'renew', element: <RenewPage /> },
      { path: 'renew/:number', element: <RenewPage /> },
      { path: 'machines', element: <MachineListPage /> },
      { path: 'machines/new', element: <MachineNewPage /> },
      { path: 'machines/:number', element: <StaffMachinePage /> },
      { path: 'machines/:number/edit', element: <MachineEditPage /> },
      { path: 'workouts', element: <WorkoutPage /> },
      { path: 'workouts/:number', element: <WorkoutPage /> },
      { path: 'qr', element: <QrPage /> },
      { path: 'qr/:number', element: <QrPage /> },
      { path: '*', element: <StaffMissing /> },
    ],
  },
  {
    path: '/me',
    element: <RequireRole role="member" />,
    children: [
      { index: true, element: <MemberHomePage /> },
      { path: 'workout', element: <MemberWorkoutPage /> },
      { path: 'guide', element: <MemberGuidePage /> },
      { path: 'profile', element: <MemberSelfPage /> },
      { path: '*', element: <MemberMissing /> },
    ],
  },
  { path: '/machines/:slug', element: <PublicMachinePage /> },
  { path: '*', element: <NotFound /> },
]);

function StaffMissing() {
  const { t } = useI18n();
  return (
    <section className="panel">
      <Empty title={t('state.unavailableTitle')} desc={t('state.notFound')}>
        <LinkButton to="/admin" icon="back">
          {t('common.goBack')}
        </LinkButton>
      </Empty>
    </section>
  );
}

function MemberMissing() {
  const { t } = useI18n();
  return (
    <section className="panel">
      <Empty title={t('state.unavailableTitle')} desc={t('state.notFound')}>
        <LinkButton to="/me" icon="back">
          {t('common.goBack')}
        </LinkButton>
      </Empty>
    </section>
  );
}

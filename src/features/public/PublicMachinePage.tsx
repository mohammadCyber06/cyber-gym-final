import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { Icon } from '../../components/Icon';
import { Empty, LanguageButton, LoadError, Loading, Logo, ThemeButton } from '../../components/ui';
import { useI18n } from '../../i18n';
import { loadPublicMachine } from '../../lib/data';
import { useLoad } from '../../lib/useLoad';
import { useTheme } from '../../theme';
import { MachineDetail } from '../machines/MachineDetail';

export function PublicMachinePage() {
  const { slug = '' } = useParams();
  const { t } = useI18n();
  const { state } = useAuth();
  const role = state.status === 'in' ? state.role : null;
  useTheme(role === 'reception' ? 'staff' : 'member');
  const { data, error, reload } = useLoad(() => loadPublicMachine(slug), `public-${slug}`);
  useEffect(() => {
    document.body.dataset.section = 'public';
    window.scrollTo(0, 0);
    return () => {
      delete document.body.dataset.section;
    };
  }, []);
  const back = role === 'member' ? '/me/guide' : role === 'reception' ? '/admin/machines' : '/login/member';

  return (
    <div className="public-layout">
      <header className="public-header">
        <Logo />
        <div className="public-tools">
          <span>{t('detail.guideHeader')}</span>
          <ThemeButton />
          <LanguageButton />
        </div>
      </header>
      <main>
        <Link className="back-link" to={back}>
          <Icon name="back" /> {t(role ? 'detail.backEquipment' : 'detail.backLogin')}
        </Link>
        {data === undefined ? (
          error ? <LoadError retry={reload} /> : <Loading />
        ) : data ? (
          <MachineDetail machine={data} />
        ) : (
          <section className="panel">
            <Empty title={t('detail.notFound')} desc={t('machines.noneSub')} />
          </section>
        )}
      </main>
    </div>
  );
}

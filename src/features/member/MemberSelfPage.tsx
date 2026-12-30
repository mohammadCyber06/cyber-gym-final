import { useNavigate } from 'react-router';
import { useAuth } from '../../auth/AuthProvider';
import { useToast } from '../../components/feedback';
import { useInstall } from '../../components/install';
import { Avatar, Button, LanguageButton, PageHead, ThemeButton } from '../../components/ui';
import { useI18n } from '../../i18n';
import { useMember } from './data';

export function MemberSelfPage() {
  const member = useMember();
  const { t } = useI18n();
  const { state, signOut } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const { install, dialog } = useInstall();
  return (
    <>
      <PageHead title={t('my.profileTitle')} sub={t('my.profileSub')} />
      <section className="panel">
        <div className="person large-person">
          <Avatar name={member.full_name} number={member.member_number} />
          <div>
            <b>{member.full_name}</b>
            <small>
              <bdi>{member.member_number}</bdi>
            </small>
          </div>
        </div>
        <dl>
          <dt>{t('my.email')}</dt>
          <dd>
            <bdi dir="ltr" data-private="email">
              {state.status === 'in' ? state.email : ''}
            </bdi>
          </dd>
          <dt>{t('form.contactEmail')}</dt>
          <dd>
            <bdi dir="ltr">{member.contact_email}</bdi>
          </dd>
          <dt>{t('my.phone')}</dt>
          <dd>
            <bdi dir="ltr">{member.phone}</bdi>
          </dd>
        </dl>
        <Button icon="install" variant="quiet" id="install-secondary" onClick={() => void install()}>
          {t('common.installApp')}
        </Button>
        <div className="appearance-row">
          <div>
            <b>{t('my.appearance')}</b>
            <small>{t('my.appearanceSub')}</small>
          </div>
          <ThemeButton wide />
        </div>
        <div className="appearance-row">
          <div>
            <b>{t('common.language')}</b>
            <small>{t('my.languageSub')}</small>
          </div>
          <LanguageButton wide />
        </div>
        <Button
          icon="logout"
          variant="quiet"
          onClick={() => {
            void signOut().then(() => {
              notify(t('toast.signedOut'));
              void navigate('/login/member');
            });
          }}
        >
          {t('common.signOut')}
        </Button>
      </section>
      {dialog}
    </>
  );
}

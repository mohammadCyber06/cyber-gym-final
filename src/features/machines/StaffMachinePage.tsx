import { useParams } from 'react-router';
import { useMachineText } from '../../components/machines';
import { LinkButton, LoadError, Loading, Missing, PageHead } from '../../components/ui';
import { useI18n } from '../../i18n';
import { loadMachines } from '../../lib/data';
import { useLoad } from '../../lib/useLoad';
import { MachineDetail } from './MachineDetail';

export function StaffMachinePage() {
  const { number } = useParams();
  const { t } = useI18n();
  const text = useMachineText();
  const { data, error, reload } = useLoad(async () => (await loadMachines()).find((m) => m.number === number) ?? null, `machine-${number}`);
  if (data === undefined) return error ? <LoadError retry={reload} /> : <Loading />;
  if (!data) return <Missing back="/admin/machines" message={t('detail.notFound')} />;
  return (
    <>
      <PageHead
        title={text.name(data)}
        sub={t('detail.staffSub')}
        actions={
          <>
            <LinkButton to="/admin/machines" icon="back" variant="quiet">{t('common.back')}</LinkButton>
            <LinkButton to={`/admin/machines/${data.number}/edit`} icon="edit" variant="quiet">{t('common.edit')}</LinkButton>
            <LinkButton to={`/admin/qr/${data.number}`} icon="qr">{t('detail.printQr')}</LinkButton>
          </>
        }
      />
      <MachineDetail machine={data} />
    </>
  );
}

import { useState } from 'react';
import { LibraryToolbar } from '../../components/LibraryToolbar';
import { filterMachines, MachineCard } from '../../components/machines';
import { Empty, LoadError, Loading, PageHead } from '../../components/ui';
import { useI18n } from '../../i18n';
import { loadMachines } from '../../lib/data';
import { useLoad } from '../../lib/useLoad';

export function MemberGuidePage() {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const { data, error, reload } = useLoad(loadMachines, 'machines');
  const rows = data ? filterMachines(data, query, category) : [];
  return (
    <>
      <PageHead title={t('my.guideTitle')} sub={t('my.guideSub')} />
      <LibraryToolbar query={query} category={category} placeholder="my.guideSearch" onQuery={setQuery} onCategory={setCategory} />
      {!data ? (
        error ? <LoadError retry={reload} /> : <Loading />
      ) : (
        <div className="member-equipment" id="machine-results">
          {rows.length ? rows.map((m) => <MachineCard machine={m} key={m.id} />) : <Empty title={t('machines.none')} desc={t('machines.noneSub')} />}
        </div>
      )}
    </>
  );
}

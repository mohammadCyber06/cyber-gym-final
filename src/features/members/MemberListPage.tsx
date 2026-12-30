import { useState } from 'react';
import { useClock } from '../../app/clock';
import { Icon } from '../../components/Icon';
import { LinkButton, LoadError, Loading, PageHead } from '../../components/ui';
import { useI18n } from '../../i18n';
import { loadClub } from '../../lib/data';
import { useLoad } from '../../lib/useLoad';
import { MemberTable, memberRows } from './MemberTable';

export function MemberListPage() {
  const { t } = useI18n();
  const { today } = useClock();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const { data, error, reload } = useLoad(loadClub, 'club');
  if (!data) return error ? <LoadError retry={reload} /> : <Loading />;

  const q = query.trim().toLowerCase();
  const rows = memberRows(data.members, data.periods, today).filter(
    ({ member: m, summary: s }) =>
      `${m.full_name} ${m.member_number}`.toLowerCase().includes(q) &&
      (filter === 'all' || (filter === 'active' ? s.active : s.status === filter)),
  );

  return (
    <>
      <PageHead title={t('members.title')} sub={t('members.sub')} actions={<LinkButton to="/admin/members/new" icon="plus">{t('members.new')}</LinkButton>} />
      <section className="panel">
        <div className="panel-head wrap">
          <div>
            <h2>
              {t('members.all')} <span className="count">{data.members.length}</span>
            </h2>
            <p>{t('members.searchHint')}</p>
          </div>
          <div className="controls">
            <div className="search">
              <Icon name="search" />
              <input id="member-search" dir="auto" aria-label={t('common.search')} placeholder={t('members.searchPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)} />
              {query && (
                <button type="button" className="clear-search" aria-label={t('common.clear')} onClick={() => setQuery('')}>
                  <Icon name="close" size={16} />
                </button>
              )}
            </div>
            <select id="member-filter" aria-label={t('members.filter')} value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">{t('members.allStatuses')}</option>
              <option value="active">{t('status.active')}</option>
              <option value="soon">{t('status.soon')}</option>
              <option value="expired">{t('status.expired')}</option>
              <option value="scheduled">{t('status.scheduled')}</option>
            </select>
          </div>
        </div>
        <div id="member-results">
          <MemberTable rows={rows} label={t('members.table')} />
        </div>
      </section>
    </>
  );
}

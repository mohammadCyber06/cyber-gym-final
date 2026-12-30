import { Link } from 'react-router';
import { Icon } from '../../components/Icon';
import { Avatar, Empty, Status } from '../../components/ui';
import { useI18n } from '../../i18n';
import type { Member, Purchase } from '../../lib/data';
import { summarize, type Summary } from '../../lib/dates';

export interface Row {
  member: Member;
  summary: Summary;
}

export const memberRows = (members: Member[], periods: Purchase[], today: string): Row[] =>
  members.map((member) => ({ member, summary: summarize(periods.filter((p) => p.member_id === member.id), today) }));

export function MemberTable({ rows, label }: { rows: Row[]; label: string }) {
  const { t, date, plural } = useI18n();
  if (!rows.length) return <Empty title={t('members.none')} desc={t('members.noneSub')} />;
  return (
    <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th>{t('members.colMember')}</th>
            <th>{t('members.colNumber')}</th>
            <th>{t('members.colValid')}</th>
            <th>{t('members.colStatus')}</th>
            <th>{t('members.colRemaining')}</th>
            <th>
              <span className="sr-only">{t('members.renew')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ member: m, summary: s }) => (
            <tr key={m.id} data-member={m.member_number}>
              <td>
                <Link className="person" to={`/admin/members/${m.member_number}`}>
                  <Avatar name={m.full_name} number={m.member_number} />
                  <span>
                    <b>{m.full_name}</b>
                    <small dir="ltr">{m.contact_email}</small>
                  </span>
                </Link>
              </td>
              <td className="mono">
                <bdi>{m.member_number}</bdi>
              </td>
              <td>{date(s.end)}</td>
              <td>
                <Status status={s.status} />
              </td>
              <td>{plural('days', s.remaining)}</td>
              <td>
                <Link className="table-action" to={`/admin/renew/${m.member_number}`}>
                  {t('members.renew')} <Icon name="arrow" size={14} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

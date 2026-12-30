import { useState } from 'react';
import { useParams } from 'react-router';
import { useClock } from '../../app/clock';
import { WorkoutRow } from '../../components/machines';
import { Avatar, Button, Empty, LinkButton, LoadError, Loading, Missing, PageHead, Status } from '../../components/ui';
import { useI18n } from '../../i18n';
import { loadClub, loadMachines, loadOverrides, loadWorkoutItems, memberDebt, weekPlan, type Club, type Receipt } from '../../lib/data';
import { summarize } from '../../lib/dates';
import { toCents } from '../../lib/money';
import { useLoad } from '../../lib/useLoad';
import { SettleModal } from './SettleModal';

async function load(number: string) {
  const club = await loadClub();
  const member = club.members.find((m) => m.member_number === number);
  if (!member) return null;
  const [overrides, items, machines] = await Promise.all([loadOverrides(), loadWorkoutItems(member.id), loadMachines()]);
  return { club, member, overrides, plan: weekPlan(items, machines) };
}

/** Receipt date of the oldest purchase that is still unpaid: a settlement cannot be dated earlier. */
export function oldestUnpaidReceipt(club: Club, memberId: string) {
  const unpaid = club.periods.filter((p) => p.member_id === memberId && (club.debts.get(p.id) ?? 0) > 0).sort((a, b) => a.start.localeCompare(b.start))[0];
  return unpaid && club.receipts.find((r) => r.period_id === unpaid.id)?.receipt_date;
}

export function MemberProfilePage() {
  const { number = '' } = useParams();
  const { t, date, money, balance, plural, locale } = useI18n();
  const { today } = useClock();
  const [settling, setSettling] = useState(false);
  const { data, error, reload } = useLoad(() => load(number), `profile-${number}`);
  if (data === undefined) return error ? <LoadError retry={reload} /> : <Loading />;
  if (!data) return <Missing back="/admin/members" />;

  const { club, member: m, overrides, plan } = data;
  const periods = club.periods.filter((p) => p.member_id === m.id);
  const receipts = club.receipts.filter((r) => r.member_id === m.id);
  const s = summarize(periods, today);
  const owed = memberDebt(m.id, club.periods, club.debts);
  const assigned = [1, 2, 3, 4, 5, 6, 7].filter((d) => plan[d]!.length);
  const packageName = (id: string) => {
    const p = club.packages.find((k) => k.id === id);
    return p ? (locale === 'ar' ? p.name_ar : p.name_en) : id;
  };
  const range = (id: string) => {
    const p = periods.find((x) => x.id === id);
    return p ? `${date(p.start)} – ${date(p.end)}` : '—';
  };
  const appliedTo = (r: Receipt) =>
    r.period_id ? range(r.period_id) : club.allocations.filter((a) => a.receipt_id === r.id).map((a) => `${range(a.period_id)}: ${money(toCents(a.amount))}`).join(' · ');

  return (
    <>
      <PageHead
        title={t('profile.title')}
        sub={t('profile.sub')}
        actions={
          <>
            <LinkButton to="/admin/members" icon="back" variant="quiet">{t('common.back')}</LinkButton>
            <LinkButton to={`/admin/members/${m.member_number}/edit`} icon="edit" variant="quiet">{t('common.edit')}</LinkButton>
            <LinkButton to={`/admin/renew/${m.member_number}`} icon="refresh">{t('profile.renew')}</LinkButton>
          </>
        }
      />
      <section className="profile-banner">
        <Avatar name={m.full_name} number={m.member_number} />
        <div>
          <h2>{m.full_name}</h2>
          <p>
            <bdi>{m.member_number}</bdi> · {t('profile.joined', { date: date(m.joined_on) })}
          </p>
        </div>
        <Status status={s.status} />
      </section>
      <div className="profile-stats">
        <div>
          <small>{t('profile.validThrough')}</small>
          <b data-testid="valid-through">{date(s.end)}</b>
          {s.status === 'scheduled' && <span className="muted">{t('home.scheduledAlert', { date: date(s.start) })}</span>}
        </div>
        <div>
          <small>{t('profile.daysRemaining')}</small>
          <b data-testid="days-remaining">{s.remaining}</b>
        </div>
        <div>
          <small>{t('profile.balance')}</small>
          <b data-testid="balance" className={owed > 0 ? 'owed' : 'clear'}>
            <bdi>{balance(owed)}</bdi>
          </b>
          {owed > 0 && (
            <Button icon="wallet" variant="quiet" onClick={() => setSettling(true)}>
              {t('profile.recordDebt')}
            </Button>
          )}
        </div>
      </div>
      <div className="detail-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>{t('profile.payments')}</h2>
              <p>{t('profile.paymentsSub')}</p>
            </div>
          </div>
          {receipts.length ? (
            <div className="table-scroll" role="region" aria-label={t('profile.payments')} tabIndex={0}>
              <table id="receipts">
                <thead>
                  <tr>
                    <th>{t('profile.colReceipt')}</th>
                    <th>{t('profile.colPurpose')}</th>
                    <th>{t('profile.colApplied')}</th>
                    <th>{t('profile.colReceived')}</th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((r) => (
                    <tr key={r.id} data-receipt={r.purpose}>
                      <td>{date(r.receipt_date)}</td>
                      <td>{t(`purpose.${r.purpose}`)}</td>
                      <td>{appliedTo(r)}</td>
                      <td>
                        <strong>{money(toCents(r.amount))}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title={t('profile.noPayments')} desc={t('profile.noPaymentsSub')} />
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2>{t('profile.contact')}</h2>
            <LinkButton to={`/admin/members/${m.member_number}/edit`} icon="edit" variant="ghost">{t('common.edit')}</LinkButton>
          </div>
          <dl>
            <dt>{t('my.phone')}</dt>
            <dd>
              <bdi dir="ltr">{m.phone}</bdi>
            </dd>
            <dt>{t('form.contactEmail')}</dt>
            <dd>
              <bdi dir="ltr">{m.contact_email}</bdi>
            </dd>
            <dt>{t('form.loginEmail')}</dt>
            <dd>{m.login_email ? <bdi dir="ltr" data-private="email">{m.login_email}</bdi> : t('form.noLogin')}</dd>
            <dt>{t('my.number')}</dt>
            <dd>
              <bdi dir="ltr">{m.member_number}</bdi>
            </dd>
          </dl>
        </section>
      </div>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>{t('profile.timeline')}</h2>
            <p>{t('profile.timelineSub')}</p>
          </div>
        </div>
        <div className="table-scroll" role="region" aria-label={t('profile.timeline')} tabIndex={0}>
          <table id="periods">
            <thead>
              <tr>
                <th>{t('profile.colPackage')}</th>
                <th>{t('profile.colStart')}</th>
                <th>{t('profile.colEnd')}</th>
                <th>{t('profile.colPrice')}</th>
                <th>{t('profile.colBalance')}</th>
              </tr>
            </thead>
            <tbody>
              {periods.map((p) => {
                const override = overrides.find((o) => o.period_id === p.id);
                return (
                  <tr key={p.id}>
                    <td>
                      {packageName(p.package_id)} · {plural('days', p.days)}
                      {override && <small className="override-note">{t('profile.override', { reason: override.reason })}</small>}
                    </td>
                    <td>{date(p.start)}</td>
                    <td>{date(p.end)}</td>
                    <td>{money(toCents(p.price))}</td>
                    <td>
                      <bdi>{balance(club.debts.get(p.id) ?? 0)}</bdi>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>{t('profile.workouts')}</h2>
          </div>
          <LinkButton to={`/admin/workouts/${m.member_number}`} icon="list" variant="ghost">{t('profile.assign')}</LinkButton>
        </div>
        {assigned.length ? (
          assigned.map((d) => (
            <section className="week-card" key={d}>
              <div className="week-heading">
                <h3>{t(`week.${d as 1}`)}</h3>
                <span>{plural('exercises', plan[d]!.length)}</span>
              </div>
              {plan[d]!.map((x) => (
                <WorkoutRow machine={x} key={x.id} />
              ))}
            </section>
          ))
        ) : (
          <Empty title={t('profile.noWorkouts')} desc={t('profile.noWorkoutsSub')} />
        )}
      </section>
      {settling && (
        <SettleModal
          member={m}
          owed={owed}
          oldestUnpaidReceipt={oldestUnpaidReceipt(club, m.id)}
          onClose={() => setSettling(false)}
          onSaved={() => {
            setSettling(false);
            void reload();
          }}
          onStale={() => void reload()}
        />
      )}
    </>
  );
}

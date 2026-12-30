import { Link } from 'react-router';
import { useClock } from '../../app/clock';
import { Icon, type IconName } from '../../components/Icon';
import { Empty, LinkButton, LoadError, Loading, PageHead } from '../../components/ui';
import { useI18n } from '../../i18n';
import { loadClub, type Receipt } from '../../lib/data';
import { sumCents, toCents } from '../../lib/money';
import { useLoad } from '../../lib/useLoad';
import { CountUp } from '../common';
import { MemberTable, memberRows } from '../members/MemberTable';

function Stat({ label, value, format, icon, tone, note }: { label: string; value: number; format?: (n: number) => string; icon: IconName; tone: string; note: string }) {
  return (
    <article className={`stat ${tone}`}>
      <div className="stat-top">
        <span>{label}</span>
        <span className="stat-icon">
          <Icon name={icon} />
        </span>
      </div>
      <div className="stat-num" data-value={value}>
        <CountUp value={value} format={format} />
      </div>
      <small>{note}</small>
    </article>
  );
}

/** Six months ending with the effective month, from actual receipts only. */
export function monthlyReceipts(receipts: Receipt[], today: string) {
  const first = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  return [5, 4, 3, 2, 1, 0].map((back) => {
    const d = new Date(first);
    d.setUTCMonth(first.getUTCMonth() - back);
    const month = d.toISOString().slice(0, 7);
    const cents = sumCents(receipts.filter((r) => r.receipt_date.startsWith(month) && r.receipt_date <= today).map((r) => r.amount));
    return { month, cents };
  });
}

function RevenueChart({ receipts, today }: { receipts: Receipt[]; today: string }) {
  const { t, money, month } = useI18n();
  const months = monthlyReceipts(receipts, today);
  const max = Math.max(100, ...months.map((m) => m.cents));
  return (
    <section className="panel revenue-panel">
      <div className="panel-head">
        <div>
          <h2>{t('dash.revenue')}</h2>
          <p>{t('dash.revenueSub')}</p>
        </div>
        <strong>{money(months.at(-1)!.cents)}</strong>
      </div>
      <div className="revenue-chart">
        {months.map((m, i) => (
          <div className={`chart-column ${m.cents === max ? 'peak' : ''}`} tabIndex={0} aria-label={`${month(m.month)}: ${money(m.cents)}`} key={m.month} data-month={m.month} data-cents={m.cents}>
            <div className="bar-track">
              <span className="bar" style={{ '--bar-height': `${Math.max(2, (m.cents / max) * 100)}%`, '--bar-delay': `${i * 60}ms` } as React.CSSProperties} />
              <b>{money(m.cents)}</b>
            </div>
            <small>{month(m.month)}</small>
          </div>
        ))}
      </div>
    </section>
  );
}

export function DashboardPage() {
  const { t, date, money, plural } = useI18n();
  const { today } = useClock();
  const { data, error, reload } = useLoad(loadClub, 'club');
  if (!data) return error ? <LoadError retry={reload} /> : <Loading />;

  const rows = memberRows(data.members, data.periods, today);
  const active = rows.filter((r) => r.summary.active);
  const soon = active
    .filter((r) => r.summary.status === 'soon')
    .sort((a, b) => a.summary.remaining - b.summary.remaining || a.member.full_name.localeCompare(b.member.full_name));
  const next = [...active].sort((a, b) => a.summary.remaining - b.summary.remaining || a.member.full_name.localeCompare(b.member.full_name))[0];
  const expired = rows.filter((r) => r.summary.status === 'expired');
  const collected = sumCents(data.receipts.filter((r) => r.receipt_date.startsWith(today.slice(0, 7)) && r.receipt_date <= today).map((r) => r.amount));
  const outstanding = [...data.debts.values()].reduce((a, b) => a + b, 0);
  const recent = data.receipts.filter((r) => r.receipt_date <= today).slice(0, 4);

  return (
    <>
      <PageHead title={t('dash.title')} sub={t('dash.sub')} actions={<LinkButton to="/admin/members/new" icon="plus">{t('dash.addMember')}</LinkButton>} />
      <div className="stats">
        <Stat label={t('dash.active')} value={active.length} icon="users" tone="green" note={t('dash.activeSub')} />
        <Stat label={t('dash.expiring')} value={soon.length} icon="clock" tone="amber" note={t('dash.expiringSub')} />
        <Stat label={t('dash.expired')} value={expired.length} icon="warning" tone="rose" note={t('dash.expiredSub')} />
        <Stat label={t('dash.collected')} value={collected} format={money} icon="wallet" tone="neutral" note={t('dash.outstanding', { amount: money(outstanding) })} />
      </div>
      <div className="overview-grid">
        <section className="panel expiring-panel">
          <div className="panel-head">
            <div>
              <h2>{t('dash.due')}</h2>
              <p>{t('dash.dueSub')}</p>
            </div>
            <LinkButton to="/admin/members" variant="ghost">{t('dash.allMembers')}</LinkButton>
          </div>
          {soon.length ? (
            <MemberTable rows={soon} label={t('dash.due')} />
          ) : (
            <Empty title={t('dash.noneExpiring')}>
              {next && <p>{t('dash.nextToExpire', { name: next.member.full_name, number: next.member.member_number, date: date(next.summary.end) })}</p>}
            </Empty>
          )}
        </section>
        <section className="panel activity">
          <div className="panel-head">
            <div>
              <h2>{t('dash.recent')}</h2>
              <p>{t('dash.recentSub')}</p>
            </div>
            <Icon name="wallet" />
          </div>
          {recent.length ? (
            recent.map((p) => {
              const member = data.members.find((m) => m.id === p.member_id);
              return (
                <Link className="payment-line" to={`/admin/members/${member?.member_number}`} key={p.id}>
                  <span className="pay-icon">
                    <Icon name="check" size={16} />
                  </span>
                  <span>
                    <b>{member?.full_name}</b>
                    <small>{date(p.receipt_date)}</small>
                  </span>
                  <strong>
                    <bdi>+{money(toCents(p.amount))}</bdi>
                  </strong>
                </Link>
              );
            })
          ) : (
            <Empty title={t('dash.noPayments')} desc={t('dash.noPaymentsSub')} />
          )}
        </section>
      </div>
      <section className="hero dashboard-hero">
        <div className="hero-copy">
          <span className="overline">
            <span /> CYBER GYM
          </span>
          <h2>
            {t('dash.heroLine1')}
            <br />
            {t('dash.heroLine2')}
            <span>.</span>
          </h2>
          <p>{plural('renewalsNeeded', soon.length)}</p>
          <LinkButton to="/admin/renew" variant="lime">{t('dash.process')}</LinkButton>
        </div>
        <div className="hero-date">
          <span>{t('common.clubDate')}</span>
          <b>{date(today)}</b>
        </div>
      </section>
      <RevenueChart receipts={data.receipts} today={today} />
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>{t('dash.directory')}</h2>
            <p>{t('dash.directorySub')}</p>
          </div>
          <LinkButton to="/admin/members" variant="ghost">{t('dash.viewDirectory')}</LinkButton>
        </div>
        <MemberTable rows={rows.slice(0, 5)} label={t('dash.directory')} />
      </section>
    </>
  );
}

import { Fragment } from 'react';
import { Link } from 'react-router';
import { useClock } from '../../app/clock';
import { Icon } from '../../components/Icon';
import { WorkoutRow } from '../../components/machines';
import { Empty, LinkButton, LoadError, Loading, Status } from '../../components/ui';
import { useI18n } from '../../i18n';
import { summarize, weekdayOf } from '../../lib/dates';
import { useMember, useMembership, usePlan } from './data';
import { MemberDial } from './MemberDial';

export function MemberHomePage() {
  const member = useMember();
  const { t, date, balance, plural } = useI18n();
  const { today } = useClock();
  const membership = useMembership(member);
  const plan = usePlan(member);
  if (!membership.data || !plan.data) {
    return membership.error || plan.error ? (
      <LoadError
        retry={() => {
          void membership.reload();
          void plan.reload();
        }}
      />
    ) : (
      <Loading />
    );
  }

  const s = summarize(membership.data.periods, today);
  const { owed } = membership.data;
  const weekday = weekdayOf(today);
  const todays = plan.data[weekday]!;
  const title = t(s.active ? 'home.move' : s.status === 'scheduled' ? 'home.ready' : 'home.going').split('\n');

  return (
    <>
      <section className="member-hero cyber-hero">
        <div className="hero-athlete" />
        <div className="hero-lines" aria-hidden="true" />
        <div className="member-hero-content">
          <p className="hero-kicker">
            <Icon name="zap" size={16} /> {date(today)}
          </p>
          <h1>
            {title.map((line, i) => (
              <Fragment key={line}>
                {i > 0 && <br />}
                {line}
              </Fragment>
            ))}{' '}
            <em>
              <bdi>{member.full_name.split(' ')[0]}</bdi>.
            </em>
          </h1>
          <Link className="hero-link" to="/me/workout">
            {t('home.myWorkout')} <Icon name="arrow" size={18} />
          </Link>
        </div>
      </section>
      <section className={`membership-hub ${s.status}`}>
        <div className="hub-top">
          <div>
            <h2>{t('home.membership')}</h2>
            <p>
              <bdi>{member.member_number}</bdi>
            </p>
          </div>
          <Status status={s.status} />
        </div>
        <div className="hub-body">
          <MemberDial summary={s} />
          <div className="hub-info">
            <div className="hub-date">
              <span>
                <Icon name="calendar" size={18} />
              </span>
              <div>
                <small>{t('home.lastValid')}</small>
                <strong data-testid="last-valid">{date(s.end)}</strong>
              </div>
            </div>
            <div className="hub-date hub-secondary">
              <span>
                <Icon name={s.active ? 'check' : 'clock'} size={18} />
              </span>
              <div>
                <small>{t(s.status === 'scheduled' ? 'home.startDate' : s.active ? 'home.validity' : 'home.memberStatus')}</small>
                <strong>{s.status === 'scheduled' ? date(s.start) : t(s.active ? 'home.lastIncluded' : 'home.notActive')}</strong>
              </div>
            </div>
          </div>
        </div>
        {s.status !== 'active' && (
          <div className="hub-alert">
            <Icon name={s.status === 'expired' ? 'warning' : s.status === 'scheduled' ? 'calendar' : 'clock'} size={20} />
            <span>
              {s.status === 'expired' ? t('home.expiredAlert') : s.status === 'scheduled' ? t('home.scheduledAlert', { date: date(s.start) }) : t('home.soonAlert')}
            </span>
          </div>
        )}
        {owed > 0 && (
          <div className="hub-alert debt-alert" data-testid="debt-notice">
            <Icon name="wallet" size={20} />
            <span>{t('home.debtAlert', { amount: `\u2066${balance(owed)}\u2069` })}</span>
          </div>
        )}
      </section>
      <div className="quick-grid member-quick-grid">
        <Link to="/me/workout" className="quick-card">
          <span>
            <Icon name="dumbbell" size={23} />
          </span>
          <div>
            <b>{t('home.myWorkout')}</b>
            <small>{plural('machinesAssigned', todays.length)}</small>
          </div>
          <Icon name="chevron" size={18} />
        </Link>
        <Link to="/me/guide" className="quick-card">
          <span>
            <Icon name="search" size={23} />
          </span>
          <div>
            <b>{t('home.guide')}</b>
            <small>{t('home.guideSub')}</small>
          </div>
          <Icon name="chevron" size={18} />
        </Link>
      </div>
      <div className="section-title">
        <h2>{t('home.todayWorkout', { day: t(`week.${weekday as 1}`) })}</h2>
        <Link to="/me/workout">
          {t('home.viewPlan')} <Icon name="arrow" size={16} />
        </Link>
      </div>
      {todays.length ? (
        <div className="member-workout-preview">
          {todays.map((m) => (
            <WorkoutRow machine={m} key={m.id} />
          ))}
        </div>
      ) : (
        <Empty title={t('home.restToday')} desc={t('home.restTodaySub')}>
          <LinkButton to="/me/guide" icon="search" variant="quiet">{t('home.browse')}</LinkButton>
        </Empty>
      )}
    </>
  );
}

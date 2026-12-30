import { useState } from 'react';
import { useClock } from '../../app/clock';
import { Icon } from '../../components/Icon';
import { WeekCards, WorkoutRow } from '../../components/machines';
import { Empty, LoadError, Loading, PageHead } from '../../components/ui';
import { useI18n } from '../../i18n';
import { weekdayOf, WEEKDAYS } from '../../lib/dates';
import { useMember, usePlan } from './data';

export function MemberWorkoutPage() {
  const member = useMember();
  const { t, plural } = useI18n();
  const { today } = useClock();
  const todayDay = weekdayOf(today);
  const [picked, setPicked] = useState<number | null>(null);
  const plan = usePlan(member);
  const day = picked ?? todayDay;
  const head = <PageHead title={t('my.workoutTitle')} sub={t('my.workoutSub')} />;
  if (!plan.data) return plan.error ? <LoadError retry={plan.reload} /> : <Loading />;
  const trainingDays = WEEKDAYS.filter((d) => plan.data![d]!.length).length;
  if (!trainingDays) {
    return (
      <>
        {head}
        <section className="panel">
          <Empty title={t('my.noPlan')} />
        </section>
      </>
    );
  }
  const list = plan.data[day]!;
  return (
    <>
      {head}
      <div className="workout-summary">
        <div>
          <span>
            <Icon name="target" size={22} />
          </span>
          <div>
            <b>{trainingDays}</b>
            <small>{t('my.trainingDays')}</small>
          </div>
        </div>
        <p>{t('my.motto')}</p>
      </div>
      <div className="week-tabs member-week-tabs">
        {WEEKDAYS.map((d) => (
          <button type="button" key={d} data-member-day={d} aria-pressed={d === day} className={`${d === day ? 'selected' : ''} ${d === todayDay ? 'is-today' : ''}`} onClick={() => setPicked(d)}>
            <b>{t(`weekShort.${d as 1}`)}</b>
            <small>{d === todayDay ? t('common.today') : t('week.ex', { n: plan.data![d]!.length })}</small>
          </button>
        ))}
      </div>
      <div id="member-day-content">
        <section className="week-card selected-day" key={day}>
          <div className="week-heading">
            <h3>
              {t(`week.${day as 1}`)}
              {day === todayDay && ` · ${t('common.today')}`}
            </h3>
            <span>{list.length ? plural('exercises', list.length) : t('week.rest')}</span>
          </div>
          {list.length ? list.map((m) => <WorkoutRow machine={m} key={m.id} />) : <p className="week-rest">{t('week.restText')}</p>}
        </section>
      </div>
      <details className="full-week">
        <summary>{t('my.fullWeek')}</summary>
        <WeekCards plan={plan.data} />
      </details>
    </>
  );
}

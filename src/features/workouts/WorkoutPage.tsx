import { useEffect, useState, type FormEvent } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router';
import { useClock } from '../../app/clock';
import { Modal, useToast } from '../../components/feedback';
import { Icon } from '../../components/Icon';
import { MachinePhoto, useMachineText, WeekCards } from '../../components/machines';
import { Avatar, Button, Empty, Field, LinkButton, LoadError, Loading, PageHead } from '../../components/ui';
import { useI18n } from '../../i18n';
import { loadMachines, loadMembers, loadWorkoutDays, loadWorkoutItems, weekPlan, type Machine, type Member } from '../../lib/data';
import { weekdayOf, WEEKDAYS } from '../../lib/dates';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Checking, useSubmit } from '../common';
import { setUnsaved } from './unsaved';

export function WorkoutPage() {
  const { number } = useParams();
  const { t } = useI18n();
  const { data, error, reload } = useLoad(async () => ({ members: await loadMembers(), machines: await loadMachines() }), 'workout-directory');
  if (!data) return error ? <LoadError retry={reload} /> : <Loading />;
  const member = number ? data.members.find((m) => m.member_number === number) : data.members[0];
  if (!member) {
    return (
      <section className="panel">
        <Empty title={t('workouts.noMembers')}>
          <LinkButton to="/admin/members/new" icon="plus">{t('dash.addMember')}</LinkButton>
        </Empty>
      </section>
    );
  }
  return <Editor key={member.id} member={member} members={data.members} machines={data.machines} />;
}

/** A draft remembers the version it started from, so a change by someone else is never overwritten silently. */
interface Draft {
  ids: string[];
  base: number;
}

const same = (a: string[], b: string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

function Editor({ member, members, machines }: { member: Member; members: Member[]; machines: Machine[] }) {
  const { t, plural } = useI18n();
  const { today } = useClock();
  const text = useMachineText();
  const notify = useToast();
  const navigate = useNavigate();
  const [day, setDay] = useState(() => weekdayOf(today));
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [stale, setStale] = useState(false);
  const { run, pending, checking } = useSubmit();
  const server = useLoad(async () => {
    const [days, items] = await Promise.all([loadWorkoutDays(member.id), loadWorkoutItems(member.id)]);
    return { days, items };
  }, `plan-${member.id}`);

  const savedIds = (d: number) => server.data?.items.filter((i) => i.weekday === d).map((i) => i.machine_id) ?? [];
  const version = (d: number) => server.data?.days.find((x) => x.weekday === d)?.version ?? 0;
  const ids = (d: number) => drafts[d]?.ids ?? savedIds(d);
  const unsaved = WEEKDAYS.filter((d) => drafts[d] && !same(drafts[d]!.ids, savedIds(d)));
  const dirty = unsaved.length > 0;

  useEffect(() => {
    setUnsaved(dirty);
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      setUnsaved(false);
    };
  }, [dirty]);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname && !nextLocation.pathname.startsWith('/login'));

  if (!server.data) return server.error ? <LoadError retry={server.reload} /> : <Loading />;

  const change = (d: number, next: string[]) => setDrafts((all) => ({ ...all, [d]: { ids: next, base: all[d]?.base ?? version(d) } }));
  const drop = (days: readonly number[]) => setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([d]) => !days.includes(Number(d)))));
  const plan = weekPlan(
    WEEKDAYS.flatMap((d) => ids(d).map((machine_id) => ({ member_id: member.id, weekday: d, machine_id }))),
    machines,
  );

  async function save(days: readonly number[]) {
    const payload = days.map((d) => ({ weekday: d, expected_version: drafts[d]?.base ?? version(d), machines: ids(d) }));
    const res = await run(
      (op) => supabase.rpc('save_workout', { p_op: op, p_member: member.id, p_days: payload }),
      (key) => setStale(key === 'err.stale_preview'),
    );
    if (res) {
      await server.reload();
      drop(days);
      setStale(false);
      notify(days.length === 1 ? t('workouts.savedDay', { day: t(`week.${days[0] as 1}`) }) : t('workouts.savedAll'));
    }
  }

  /** Explicit reconciliation: take the newest versions, keep the unsaved choices as drafts. */
  async function loadLatest() {
    const [days] = await Promise.all([loadWorkoutDays(member.id), server.reload()]);
    setDrafts((all) => Object.fromEntries(Object.entries(all).map(([d, draft]) => [d, { ...draft, base: days.find((x) => x.weekday === Number(d))?.version ?? 0 }])));
    setStale(false);
  }

  const selected = ids(day);
  return (
    <>
      <PageHead title={t('workouts.title')} sub={t('workouts.sub')} />
      <div className="renew-grid">
        <form
          id="workout-form"
          className="panel"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void save(WEEKDAYS);
          }}
        >
          <div className="panel-head">
            <div>
              <h2>{t('workouts.schedule')}</h2>
              <p>{t('workouts.scheduleSub')}</p>
            </div>
          </div>
          <Field label={t('workouts.member')}>
            <select id="workout-member" value={member.member_number} onChange={(e) => void navigate(`/admin/workouts/${e.target.value}`)}>
              {members.map((x) => (
                <option key={x.id} value={x.member_number}>
                  {x.full_name} · {x.member_number}
                </option>
              ))}
            </select>
          </Field>
          <div className="week-tabs" id="week-tabs">
            {WEEKDAYS.map((d) => (
              <button type="button" key={d} data-day={d} className={day === d ? 'selected' : ''} aria-pressed={day === d} onClick={() => setDay(d)}>
                <b>{t(`weekShort.${d as 1}`)}</b>
                <small>{t('week.ex', { n: ids(d).length })}</small>
                {d === weekdayOf(today) && <small className="today-mark">{t('common.today')}</small>}
                {unsaved.includes(d) && <span className="unsaved-dot" role="img" aria-label={t('workouts.unsaved')} />}
              </button>
            ))}
          </div>
          <h3 id="day-title">{t('workouts.selected', { day: t(`week.${day as 1}`), count: plural('exercises', selected.length) })}</h3>
          {dirty && (
            <p className="unsaved-note" role="status">
              {t('workouts.unsaved')}: {unsaved.map((d) => t(`week.${d as 1}`)).join(' · ')}
            </p>
          )}
          <div className="assign-list">
            {machines.map((x) => (
              <label className="assign-item" key={x.id}>
                <MachinePhoto machine={x} />
                <span>
                  <b>{text.name(x)}</b>
                  <small>
                    <bdi>{text.otherName(x)}</bdi> · {text.category(x)}
                  </small>
                </span>
                <input
                  type="checkbox"
                  name="machine"
                  value={x.number}
                  checked={selected.includes(x.id)}
                  onChange={(e) => change(day, e.target.checked ? [...selected, x.id] : selected.filter((i) => i !== x.id))}
                />
              </label>
            ))}
          </div>
          {stale && (
            <div className="notice warning-notice" role="alert">
              <Icon name="warning" />
              <span>{t('workouts.stale')}</span>
              <Button variant="quiet" icon="refresh" onClick={() => void loadLatest()}>
                {t('workouts.loadLatest')}
              </Button>
            </div>
          )}
          <Checking show={checking} />
          <div className="workout-actions">
            <Button icon="check" id="save-day" disabled={pending} onClick={() => void save([day])}>
              {t('workouts.saveDay', { day: t(`week.${day as 1}`) })}
            </Button>
            <button className="btn primary" type="submit" id="save-week" disabled={pending}>
              <Icon name="calendar" />
              {t('workouts.saveAll')}
            </button>
            <Button variant="quiet" icon="close" id="clear-day" disabled={!selected.length} onClick={() => change(day, [])}>
              {t('workouts.clearDay', { day: t(`week.${day as 1}`) })}
            </Button>
            {dirty && (
              <Button
                variant="quiet"
                icon="refresh"
                onClick={() => {
                  setDrafts({});
                  setStale(false);
                }}
              >
                {t('workouts.discard')}
              </Button>
            )}
          </div>
        </form>
        <aside className="panel workout-preview">
          <div className="panel-head">
            <div>
              <h2>{t('workouts.preview')}</h2>
              <p>{t('workouts.previewSub')}</p>
            </div>
          </div>
          <div className="person">
            <Avatar name={member.full_name} number={member.member_number} />
            <div>
              <b>{member.full_name}</b>
              <small>
                <bdi>{member.member_number}</bdi>
              </small>
            </div>
          </div>
          <div id="assigned-preview">
            <WeekCards plan={plan} />
          </div>
        </aside>
      </div>
      {blocker.state === 'blocked' && (
        <Modal title={t('workouts.leaveTitle')} confirmLabel={t('workouts.leave')} onConfirm={() => blocker.proceed()} onClose={() => blocker.reset()}>
          <p>{t('workouts.leaveBody')}</p>
        </Modal>
      )}
    </>
  );
}

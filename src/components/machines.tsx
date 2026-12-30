import { Link } from 'react-router';
import { useI18n } from '../i18n';
import type { Machine } from '../lib/data';
import { imageUrl } from '../lib/supabase';
import { Icon } from './Icon';
import { LinkButton } from './ui';

export function useMachineText() {
  const { locale, t } = useI18n();
  const ar = locale === 'ar';
  return {
    name: (m: Machine) => (ar ? m.name_ar : m.name_en),
    otherName: (m: Machine) => (ar ? m.name_en : m.name_ar),
    zone: (m: Machine) => (ar ? m.zone_ar : m.zone_en),
    before: (m: Machine) => (ar ? m.before_ar : m.before_en),
    how: (m: Machine) => (ar ? m.how_ar : m.how_en),
    category: (m: Machine) => t(`cat.${m.category as 'Chest'}`),
    otherLang: ar ? 'en' : 'ar',
    otherDir: (ar ? 'ltr' : 'rtl') as 'ltr' | 'rtl',
  };
}

export function MachinePhoto({ machine, src, className = '' }: { machine?: Machine; src?: string; className?: string }) {
  const { t } = useI18n();
  const text = useMachineText();
  const url = src ?? (machine ? imageUrl(machine.image_path) : '');
  return (
    <div className={`machine-photo ${className}`}>
      {url && <img src={url} alt={machine ? t('machines.alt', { name: text.name(machine) }) : ''} />}
    </div>
  );
}

export function MachineCard({ machine, staff = false }: { machine: Machine; staff?: boolean }) {
  const { t } = useI18n();
  const text = useMachineText();
  const route = staff ? `/admin/machines/${machine.number}` : `/machines/${machine.slug}`;
  return (
    <article className="machine-card">
      <Link className="photo-link" to={route}>
        <MachinePhoto machine={machine} />
        <span className="category">{text.category(machine)}</span>
      </Link>
      <div className="machine-content">
        <div>
          <h3>{text.name(machine)}</h3>
          <p lang={text.otherLang} dir={text.otherDir}>
            {text.otherName(machine)}
          </p>
        </div>
        <span className="machine-id">{machine.number}</span>
      </div>
      <div className="machine-foot">
        <LinkButton to={route} variant="ghost">
          {t(staff ? 'machines.manage' : 'machines.viewGuide')}
        </LinkButton>
        {staff && (
          <LinkButton to={`/admin/qr/${machine.number}`} icon="qr" variant="quiet">
            {t('machines.qr')}
          </LinkButton>
        )}
      </div>
    </article>
  );
}

export function WorkoutRow({ machine }: { machine: Machine }) {
  const text = useMachineText();
  return (
    <Link className="workout-row" to={`/machines/${machine.slug}`}>
      <MachinePhoto machine={machine} />
      <span>
        <b>{text.name(machine)}</b>
        <small>
          <bdi>{text.otherName(machine)}</bdi> · {text.category(machine)}
        </small>
      </span>
      <Icon name="arrow" />
    </Link>
  );
}

/** Seven stacked day cards, used by the staff preview and the member full week. */
export function WeekCards({ plan }: { plan: Record<number, Machine[]> }) {
  const { t, plural } = useI18n();
  return (
    <>
      {[1, 2, 3, 4, 5, 6, 7].map((day) => {
        const list = plan[day] ?? [];
        return (
          <section className="week-card" key={day}>
            <div className="week-heading">
              <h3>{t(`week.${day as 1}`)}</h3>
              <span>{list.length ? plural('exercises', list.length) : t('week.rest')}</span>
            </div>
            {list.length ? list.map((m) => <WorkoutRow machine={m} key={m.id} />) : <p className="week-rest">{t('week.restText')}</p>}
          </section>
        );
      })}
    </>
  );
}

export function filterMachines(machines: Machine[], query: string, category: string) {
  const q = query.trim().toLowerCase();
  return machines.filter(
    (m) =>
      `${m.name_en} ${m.name_ar} ${m.number}`.toLowerCase().includes(q) && (category === 'All' || m.category === category),
  );
}

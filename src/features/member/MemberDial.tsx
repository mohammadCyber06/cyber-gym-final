import { Icon } from '../../components/Icon';
import { useI18n } from '../../i18n';
import { dialSegments, type Summary } from '../../lib/dates';
import { CountUp } from '../common';

/** 48 segments driven by the actual remaining share of continuous coverage. */
export function MemberDial({ summary: s }: { summary: Summary }) {
  const { t, plural } = useI18n();
  const { count } = dialSegments(s);
  return (
    <div className={`member-dial ${s.status}`} role="img" aria-label={`${t('dial.aria', { days: plural('days', s.remaining) })}, ${t(`status.${s.status}`)}`}>
      <div className="dial-orbit" />
      <div className="dial-ticks" aria-hidden="true">
        {Array.from({ length: 48 }, (_, i) => (
          <span key={i} className={`dial-tick ${i < count ? 'filled' : ''}`} style={{ '--i': i, '--d': `${Math.min(i * 22, 770)}ms` } as React.CSSProperties} />
        ))}
      </div>
      <div className="dial-core" aria-hidden="true">
        <div className="dial-heart">
          <Icon name={s.status === 'expired' ? 'warning' : s.status === 'scheduled' ? 'calendar' : 'zap'} size={17} />
        </div>
        <b className="dial-number" data-value={s.remaining}>
          <CountUp value={s.remaining} ms={1050} />
        </b>
        <span className="dial-label">{t('dial.label')}</span>
        <span className="dial-caption">{t(s.active ? 'dial.including' : s.status === 'scheduled' ? 'dial.notStarted' : 'dial.ended')}</span>
      </div>
    </div>
  );
}

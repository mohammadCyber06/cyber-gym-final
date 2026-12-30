import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { MachinePhoto, useMachineText } from '../../components/machines';
import { useI18n } from '../../i18n';
import type { Machine } from '../../lib/data';

/** Only HTTPS links are ever rendered or embedded. */
export function safeVideo(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    const host = url.hostname.replace(/^www\./, '');
    const id = host === 'youtube.com' ? url.searchParams.get('v') : host === 'youtu.be' ? url.pathname.slice(1) : null;
    return { href: url.href, youtube: id && /^[-_A-Za-z0-9]{11}$/.test(id) ? id : null };
  } catch {
    return null;
  }
}

function Video({ machine }: { machine: Machine }) {
  const { t } = useI18n();
  const [playing, setPlaying] = useState(false);
  const video = safeVideo(machine.video_url);
  return (
    <section className="panel video-panel">
      <h2>{t('detail.video')}</h2>
      <p dir="auto">{machine.video_source}</p>
      {!video ? (
        <p>{t('detail.videoUnavailable')}</p>
      ) : playing && video.youtube ? (
        <iframe
          className="video-iframe"
          src={`https://www.youtube-nocookie.com/embed/${video.youtube}?autoplay=1`}
          title={t('detail.videoTitle')}
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <>
          <a
            className="video-cover"
            href={video.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (!video.youtube || !navigator.onLine) return;
              e.preventDefault();
              setPlaying(true);
            }}
          >
            <MachinePhoto machine={machine} />
            <span className="play-button">
              <Icon name="play" size={26} />
            </span>
            <span className="video-caption">
              {t('detail.watch')} <Icon name="arrow" size={16} />
            </span>
          </a>
          <small>{t('detail.videoNote')}</small>
        </>
      )}
      {video && (
        <a className="back-link source-link" href={video.href} target="_blank" rel="noopener noreferrer">
          {t('detail.openOriginal')}
        </a>
      )}
    </section>
  );
}

export function MachineDetail({ machine }: { machine: Machine }) {
  const { t } = useI18n();
  const text = useMachineText();
  return (
    <div className="machine-detail-grid">
      <section className="machine-detail-visual">
        <MachinePhoto machine={machine} className="large-photo" />
        <div>
          <span className="category static">{text.category(machine)}</span>
          <h1>{text.name(machine)}</h1>
          <p lang={text.otherLang} dir={text.otherDir}>
            {text.otherName(machine)}
          </p>
          <p className="zone">{text.zone(machine)}</p>
          <span className="machine-id">
            <bdi>{machine.number}</bdi> · {t('detail.illustration')}
          </span>
        </div>
      </section>
      <div className="instruction-stack">
        <section className="panel instruction">
          <span className="instruction-icon">
            <Icon name="warning" />
          </span>
          <div>
            <h2>{t('detail.before')}</h2>
            <ul className="before-list">
              {text.before(machine).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </section>
        <section className="panel instruction">
          <span className="instruction-icon">
            <Icon name="list" />
          </span>
          <div>
            <h2>{t('detail.how')}</h2>
            <ol className="how-list">
              {text.how(machine).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          </div>
        </section>
        <Video machine={machine} />
        <p className="coach-note">{t('detail.coach')}</p>
      </div>
    </div>
  );
}

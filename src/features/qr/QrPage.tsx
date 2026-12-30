import QRCode from 'qrcode';
import { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router';
import { Icon } from '../../components/Icon';
import { MachinePhoto } from '../../components/machines';
import { Button, LinkButton, LoadError, Loading, Logo, Missing, PageHead } from '../../components/ui';
import { useI18n } from '../../i18n';
import { loadMachines, type Machine } from '../../lib/data';
import { useLoad } from '../../lib/useLoad';

/** Cards are deliverable only from a public HTTPS origin, never from a local or private address. */
export function isLiveOrigin(origin: string) {
  const { protocol, hostname } = new URL(origin);
  return protocol === 'https:' && !/^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(hostname) && hostname.includes('.') && !hostname.endsWith('.local');
}

function Code({ url, label }: { url: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) void QRCode.toCanvas(canvas.current, url, { margin: 4, width: 232, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });
  }, [url]);
  return <canvas ref={canvas} data-qr={url} role="img" aria-label={label} />;
}

function Card({ machine, origin, live }: { machine: Machine; origin: string; live: boolean }) {
  const { t } = useI18n();
  const url = `${origin}/machines/${machine.slug}`;
  return (
    <article className="qr-card" data-slug={machine.slug}>
      <Logo />
      <MachinePhoto machine={machine} />
      <h2 dir="ltr">{machine.name_en}</h2>
      <p lang="ar" dir="rtl">
        {machine.name_ar}
      </p>
      <Code url={url} label={t('qr.aria', { name: machine.name_en })} />
      <p className="scan-label">{t('qr.scan')}</p>
      <small>
        <bdi>{machine.number}</bdi>
      </small>
      {!live && <strong className="test-label">{t('qr.testLabel')}</strong>}
      <Link className="qr-link" dir="ltr" to={`/machines/${machine.slug}`}>
        {url}
      </Link>
    </article>
  );
}

export function QrPage() {
  const { number } = useParams();
  const { t } = useI18n();
  const { data, error, reload } = useLoad(loadMachines, 'machines');
  const origin = window.location.origin;
  const live = isLiveOrigin(origin);
  if (!data) return error ? <LoadError retry={reload} /> : <Loading />;
  const list = number ? data.filter((m) => m.number === number) : data;
  if (!list.length) return <Missing back="/admin/qr" message={t('detail.notFound')} />;
  return (
    <>
      <PageHead
        title={t('qr.title')}
        sub={t('qr.sub')}
        actions={
          <>
            <LinkButton to="/admin/qr" icon="qr" variant="quiet">{t('qr.allCards')}</LinkButton>
            <Button icon="print" id="print-qr" disabled={!live} onClick={() => window.print()}>
              {t(number ? 'qr.printOne' : 'qr.print')}
            </Button>
          </>
        }
      />
      <section className="panel qr-settings">
        <div>
          <h2>{t('qr.address')}</h2>
          <p>{t(live ? 'qr.addressLive' : 'qr.addressTest')}</p>
        </div>
        <output className="qr-origin" dir="ltr">
          {origin}
        </output>
        <Link to={`/machines/${list[0]!.slug}`} className="back-link">
          {t('qr.preview')} <Icon name="arrow" size={16} />
        </Link>
      </section>
      <div className="qr-grid">
        {list.map((m) => (
          <Card key={m.id} machine={m} origin={origin} live={live} />
        ))}
      </div>
    </>
  );
}

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useToast } from '../../components/feedback';
import { Icon } from '../../components/Icon';
import { MachinePhoto } from '../../components/machines';
import { Field, LinkButton, LoadError, Loading, Missing, PageHead } from '../../components/ui';
import { useI18n, type Key } from '../../i18n';
import { CATEGORIES, loadMachines, type Machine } from '../../lib/data';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Checking, useSubmit } from '../common';
import { safeVideo } from './MachineDetail';

const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export function MachineNewPage() {
  return <MachineForm />;
}

export function MachineEditPage() {
  const { number } = useParams();
  const { data, error, reload } = useLoad(async () => (await loadMachines()).find((m) => m.number === number) ?? null, `machine-edit-${number}`);
  if (data === undefined) return error ? <LoadError retry={reload} /> : <Loading />;
  if (!data) return <Missing back="/admin/machines" />;
  return <MachineForm key={`${data.id}-${data.version}`} machine={data} reload={reload} />;
}

const lines = (value: string) => value.split('\n').map((l) => l.trim()).filter(Boolean);

function MachineForm({ machine, reload }: { machine?: Machine; reload?: () => Promise<void> }) {
  const { t } = useI18n();
  const notify = useToast();
  const navigate = useNavigate();
  const [f, setForm] = useState({
    name_en: machine?.name_en ?? '',
    name_ar: machine?.name_ar ?? '',
    category: machine?.category ?? CATEGORIES[0],
    zone_en: machine?.zone_en ?? '',
    zone_ar: machine?.zone_ar ?? '',
    before_en: machine?.before_en.join('\n') ?? '',
    before_ar: machine?.before_ar.join('\n') ?? '',
    how_en: machine?.how_en.join('\n') ?? '',
    how_ar: machine?.how_ar.join('\n') ?? '',
    video_url: machine?.video_url ?? '',
    video_source: machine?.video_source ?? '',
  });
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [problem, setProblem] = useState<Key | null>(null);
  const [uploading, setUploading] = useState(false);
  const uploaded = useRef<{ file: File; path: string } | null>(null);
  const { run, pending, checking } = useSubmit();
  const set = (key: keyof typeof f) => (e: { target: { value: string } }) => setForm((v) => ({ ...v, [key]: e.target.value }));
  const back = machine ? `/admin/machines/${machine.number}` : '/admin/machines';

  useEffect(() => () => URL.revokeObjectURL(preview), [preview]);

  function choose(chosen: File | undefined) {
    setProblem(null);
    if (chosen && (!TYPES[chosen.type] || chosen.size > 2 * 1024 * 1024)) {
      setProblem('err.image_type');
      setFile(null);
      setPreview('');
      return;
    }
    setFile(chosen ?? null);
    setPreview(chosen ? URL.createObjectURL(chosen) : '');
  }

  function check(): Key | null {
    if (!f.name_en.trim() || !f.name_ar.trim() || !f.zone_en.trim() || !f.zone_ar.trim() || !f.video_source.trim()) return 'err.required_fields';
    if (![f.before_en, f.before_ar].every((v) => lines(v).length >= 1 && lines(v).length <= 2)) return 'err.before_lines';
    if (![f.how_en, f.how_ar].every((v) => lines(v).length === 3)) return 'err.how_steps';
    if (!safeVideo(f.video_url.trim())) return 'err.invalid_url';
    if (!file && !machine) return 'err.image_required';
    return null;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending || uploading) return;
    const issue = check();
    setProblem(issue);
    if (issue) return;
    if (!navigator.onLine) return setProblem('err.offline');

    let path = machine?.image_path ?? '';
    if (file) {
      if (uploaded.current?.file !== file) {
        setUploading(true);
        const next = `machines/${crypto.randomUUID()}.${TYPES[file.type]}`;
        const { error } = await supabase.storage.from('machine-images').upload(next, file, { contentType: file.type, cacheControl: '31536000' });
        setUploading(false);
        if (error) return setProblem('err.failed');
        uploaded.current = { file, path: next };
      }
      path = uploaded.current!.path;
    }

    const data = {
      ...f,
      before_en: lines(f.before_en),
      before_ar: lines(f.before_ar),
      how_en: lines(f.how_en),
      how_ar: lines(f.how_ar),
      video_url: f.video_url.trim(),
      image_path: path,
    };
    let rejected: Key | null = null;
    const res = await run<{ machine_id: string }>(
      (op) => supabase.rpc('save_machine', { p_op: op, p_id: machine?.id ?? null, p_data: data, p_expected_version: machine?.version ?? null }),
      (key) => {
        rejected = key;
        setProblem(key);
        if (key === 'err.stale_preview') void reload?.();
      },
    );
    if (res) {
      uploaded.current = null;
      notify(t('mform.saved'));
      const saved = (await loadMachines()).find((m) => m.id === res.machine_id);
      void navigate(saved ? `/admin/machines/${saved.number}` : '/admin/machines');
    } else if (rejected && rejected !== 'err.not_saved' && uploaded.current) {
      // the server refused the change: remove the upload nothing points to
      await supabase.storage.from('machine-images').remove([uploaded.current.path]);
      uploaded.current = null;
    }
  }

  const area = (key: 'before_en' | 'before_ar' | 'how_en' | 'how_ar', label: Key, help: Key, rows: number) => (
    <Field label={t(label)} help={t(help)}>
      <textarea name={key} rows={rows} required dir={key.endsWith('ar') ? 'rtl' : 'ltr'} lang={key.endsWith('ar') ? 'ar' : 'en'} value={f[key]} onChange={set(key)} />
    </Field>
  );
  const input = (key: 'name_en' | 'name_ar' | 'zone_en' | 'zone_ar' | 'video_url' | 'video_source', label: Key, dir: 'ltr' | 'rtl' | 'auto', type = 'text') => (
    <Field label={t(label)}>
      <input name={key} type={type} required dir={dir} value={f[key]} onChange={set(key)} />
    </Field>
  );

  return (
    <>
      <PageHead title={t(machine ? 'mform.editTitle' : 'mform.addTitle')} sub={t('mform.sub')} actions={<LinkButton to={back} icon="back" variant="quiet">{t('common.back')}</LinkButton>} />
      <form className="panel form-panel" id="machine-form" onSubmit={(e) => void submit(e)} noValidate>
        <div className="form-grid">
          {input('name_en', 'mform.nameEn', 'ltr')}
          {input('name_ar', 'mform.nameAr', 'rtl')}
          <Field label={t('mform.category')}>
            <select name="category" value={f.category} onChange={set('category')}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`cat.${c}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('mform.photo')} help={t('mform.photoHelp')}>
            <input type="file" name="image" accept="image/png,image/jpeg,image/webp" required={!machine} onChange={(e) => choose(e.target.files?.[0])} />
          </Field>
          {input('zone_en', 'mform.zoneEn', 'ltr')}
          {input('zone_ar', 'mform.zoneAr', 'rtl')}
          {area('before_en', 'mform.beforeEn', 'mform.beforeHelp', 3)}
          {area('before_ar', 'mform.beforeAr', 'mform.beforeHelp', 3)}
          {area('how_en', 'mform.howEn', 'mform.howHelp', 4)}
          {area('how_ar', 'mform.howAr', 'mform.howHelp', 4)}
          {input('video_url', 'mform.video', 'ltr', 'url')}
          {input('video_source', 'mform.source', 'auto')}
          {machine && (
            <Field label={t('mform.slug')}>
              <input name="slug" dir="ltr" readOnly value={`/machines/${machine.slug}`} />
            </Field>
          )}
        </div>
        {(preview || machine) && (
          <div className="form-photo">
            <MachinePhoto machine={preview ? undefined : machine} src={preview || undefined} />
          </div>
        )}
        <Checking show={checking} />
        <div className="error-text" role="alert">
          {problem && t(problem)}
        </div>
        <div className="form-footer">
          <button className="btn primary" type="submit" disabled={pending || uploading}>
            <Icon name="check" />
            {t(pending || uploading ? 'common.saving' : 'mform.save')}
          </button>
        </div>
      </form>
    </>
  );
}

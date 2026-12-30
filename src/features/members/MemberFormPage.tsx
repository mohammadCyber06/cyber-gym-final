import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useClock } from '../../app/clock';
import { useToast } from '../../components/feedback';
import { Icon } from '../../components/Icon';
import { Field, LinkButton, LoadError, Loading, Missing, PageHead } from '../../components/ui';
import { translate, useI18n, type Key } from '../../i18n';
import { loadMembers, loadPackages, type Member, type Package } from '../../lib/data';
import { AppError, isNetworkError } from '../../lib/errors';
import { amountText, parseAmount, toCents } from '../../lib/money';
import { checkStatus, forgetOp, newOpId, trackOp } from '../../lib/operations';
import { signupClient, supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Checking, errorKey, useSubmit } from '../common';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function MemberNewPage() {
  const { data, error, reload } = useLoad(async () => ({ members: await loadMembers(), packages: await loadPackages() }), 'new-member');
  if (!data) return error ? <LoadError retry={reload} /> : <Loading />;
  return <NewMemberForm members={data.members} packages={data.packages} />;
}

function suggestNumber(members: Member[]) {
  const taken = new Set(members.map((m) => m.member_number.toUpperCase()));
  let n = 1001;
  while (taken.has(`CG-${n}`)) n++;
  return `CG-${n}`;
}

function NewMemberForm({ members, packages }: { members: Member[]; packages: Package[] }) {
  const { t, locale, date, money, balance } = useI18n();
  const { today } = useClock();
  const notify = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    member_number: suggestNumber(members),
    email: '',
    password: '',
    package_id: packages[0]!.id,
    start: today,
    receipt: today,
    amount: '',
  });
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, Key>>>({});
  const [problem, setProblem] = useState<Key | null>(null);
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(false);
  // one operation ID for this intent, reused on retry so nothing is created twice
  const [op, setOp] = useState(newOpId);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const quote = useLoad(async () => {
    const { data, error } = await supabase.rpc('preview_new_member', { p_package: form.package_id, p_start: form.start || null, p_receipt: form.receipt || null });
    if (error) {
      if (isNetworkError(error)) throw error;
      return { ok: false as const, key: errorKey(error) };
    }
    return { ok: true as const, ...(data as { end: string; price: string }) };
  }, `${form.package_id}|${form.start}|${form.receipt}`);

  const q = quote.data;
  const cents = parseAmount(form.amount);
  const price = q?.ok ? toCents(q.price) : null;
  const amountValid = cents !== null && price !== null && cents > 0 && cents <= price;

  function validate() {
    const e: Partial<Record<keyof typeof form, Key>> = {};
    if (!form.full_name.trim()) e.full_name = 'err.name_required';
    if (!form.phone.trim()) e.phone = 'err.phone_required';
    if (!/^CG-[A-Za-z0-9]{1,20}$/i.test(form.member_number.trim())) e.member_number = 'err.invalid_number';
    if (!EMAIL.test(form.email.trim())) e.email = 'err.invalid_email';
    if (form.password.length < 8 || form.password.length > 72) e.password = 'err.password';
    setErrors(e);
    return !Object.keys(e).length;
  }

  function created() {
    forgetOp(op);
    notify(translate(locale, 'form.created'));
    void navigate(`/admin/members/${form.member_number.trim().toUpperCase()}`);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setProblem(null);
    if (!validate()) return;
    if (!q?.ok) {
      if (q) return setProblem(q.key);
      return setProblem(quote.error ? 'err.offline' : null); // still previewing
    }
    if (!amountValid) return setProblem('err.invalid_amount');
    if (!navigator.onLine) return setProblem('err.offline');
    setPending(true);
    trackOp(op);
    const fail = (key: Key) => {
      setProblem(key);
      notify(translate(locale, key), 'error');
    };
    /** After a lost or failed request the server is the only authority. */
    const reconcile = async () => {
      setChecking(true);
      const status = await checkStatus(op);
      setChecking(false);
      return status.status === 'committed';
    };
    try {
      const reserved = await supabase.rpc('reserve_member', {
        p_op: op,
        p_data: {
          full_name: form.full_name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          member_number: form.member_number.trim(),
          package_id: form.package_id,
          start: form.start,
          receipt: form.receipt,
          amount: amountText(cents!),
        },
      });
      if (reserved.error) {
        if (!isNetworkError(reserved.error)) throw new AppError(reserved.error.message);
        if (await reconcile()) return created();
        return fail('err.not_saved');
      }
      const gate = reserved.data as { status: 'reserved' | 'committed'; token: string; email: string };
      if (gate.status === 'committed') return created();

      // The password goes only to Supabase Auth, from a client that keeps no session.
      const signup = await signupClient().auth.signUp({
        email: gate.email,
        password: form.password,
        options: { data: { reservation: gate.token } },
      });
      if (!signup.error) return created();
      if (await reconcile()) return created();
      if (isNetworkError(signup.error)) return fail('err.not_saved');
      // nothing was saved; start a fresh authorization for the next attempt
      forgetOp(op);
      setOp(newOpId());
      const code = signup.error.code;
      fail(code === 'user_already_exists' ? 'err.duplicate_email' : code === 'weak_password' ? 'err.password' : 'err.account_rejected');
    } catch (e) {
      forgetOp(op);
      fail(errorKey(e));
    } finally {
      setChecking(false);
      setPending(false);
    }
  }

  const err = (key: keyof typeof form) => (errors[key] ? t(errors[key]!) : undefined);

  return (
    <>
      <PageHead title={t('form.addTitle')} sub={t('form.addSub')} actions={<LinkButton to="/admin/members" icon="back" variant="quiet">{t('common.back')}</LinkButton>} />
      <form id="member-form" className="panel form-panel" onSubmit={(e) => void submit(e)} noValidate autoComplete="off">
        <h2>{t('form.personal')}</h2>
        <div className="form-grid">
          <Field label={t('form.fullName')} error={err('full_name')}>
            <input name="full_name" dir="auto" required value={form.full_name} onChange={set('full_name')} />
          </Field>
          <Field label={t('form.phone')} error={err('phone')}>
            <input name="phone" type="tel" dir="ltr" required value={form.phone} onChange={set('phone')} placeholder="07x xxx xxxx" />
          </Field>
          <Field label={t('form.number')} help={t('form.numberHelp')} error={err('member_number')}>
            <input name="member_number" dir="ltr" required value={form.member_number} onChange={set('member_number')} />
          </Field>
          <Field label={t('form.loginEmail')} help={t('form.loginEmailHelp')} error={err('email')}>
            <input name="email" type="email" dir="ltr" required value={form.email} onChange={set('email')} autoComplete="off" />
          </Field>
          <Field label={t('form.password')} help={t('form.passwordHelp')} error={err('password')}>
            <span className="password-field" dir="ltr">
              <input name="password" type={visible ? 'text' : 'password'} required minLength={8} maxLength={72} value={form.password} onChange={set('password')} autoComplete="new-password" />
              <button type="button" className="icon-btn" aria-label={t('login.togglePassword')} aria-pressed={visible} onClick={() => setVisible((v) => !v)}>
                <Icon name="eye" />
              </button>
            </span>
          </Field>
        </div>
        <hr />
        <h2>{t('form.initial')}</h2>
        <div className="form-grid">
          <Field label={t('form.package')}>
            <select name="package_id" value={form.package_id} onChange={set('package_id')}>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {locale === 'ar' ? p.name_ar : p.name_en} · {t('days.other', { n: p.days })} · {money(toCents(p.price))}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('form.startDate')}>
            <input name="start" type="date" required min={today} value={form.start} onChange={set('start')} />
          </Field>
          <Field label={t('form.amount')}>
            <input name="amount" inputMode="decimal" dir="ltr" required value={form.amount} onChange={set('amount')} />
          </Field>
          <Field label={t('form.receiptDate')}>
            <input name="receipt" type="date" required max={today} value={form.receipt} onChange={set('receipt')} />
          </Field>
        </div>
        <div id="initial-preview" className="notice" aria-live="polite">
          {!q ? (
            <span>{t('common.loading')}</span>
          ) : !q.ok ? (
            <span className="error-text">{t(q.key)}</span>
          ) : amountValid ? (
            <span>{t('form.preview', { end: date(q.end), price: money(price!), paid: money(cents!), balance: balance(price! - cents!) })}</span>
          ) : (
            <span>
              {t('form.previewRange', { end: date(q.end), price: money(price!) })}
              {form.amount && <b className="error-text block">{t('err.range', { price: money(price!) })}</b>}
            </span>
          )}
        </div>
        <Checking show={checking} />
        <div className="error-text" role="alert">
          {problem && (problem === 'err.invalid_amount' && price !== null ? t('err.range', { price: money(price) }) : t(problem))}
        </div>
        <div className="form-footer">
          <button className="btn primary" type="submit" disabled={pending || (!q && !quote.error)}>
            <Icon name="check" />
            {t(pending ? 'form.creating' : 'form.create')}
          </button>
          <LinkButton to="/admin/members" icon="close" variant="quiet">{t('common.cancel')}</LinkButton>
        </div>
      </form>
    </>
  );
}

export function MemberEditPage() {
  const { number } = useParams();
  const { data, error, reload } = useLoad(async () => (await loadMembers()).find((m) => m.member_number === number) ?? null, `edit-${number}`);
  if (data === undefined) return error ? <LoadError retry={reload} /> : <Loading />;
  if (!data) return <Missing back="/admin/members" />;
  return <EditForm key={`${data.id}-${data.version}`} member={data} reload={reload} />;
}

function EditForm({ member, reload }: { member: Member; reload: () => Promise<void> }) {
  const { t } = useI18n();
  const notify = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState(member.full_name);
  const [phone, setPhone] = useState(member.phone);
  const [email, setEmail] = useState(member.contact_email);
  const { run, pending, checking } = useSubmit();
  const back = `/admin/members/${member.member_number}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const res = await run(
      (op) => supabase.rpc('update_member', { p_op: op, p_member: member.id, p_name: name, p_phone: phone, p_contact_email: email, p_expected_version: member.version }),
      (key) => {
        if (key === 'err.stale_preview') void reload();
      },
    );
    if (res) {
      notify(t('form.updated'));
      void navigate(back);
    }
  }

  return (
    <>
      <PageHead title={t('form.editTitle')} sub={t('form.editSub')} actions={<LinkButton to={back} icon="back" variant="quiet">{t('common.back')}</LinkButton>} />
      <form id="member-form" className="panel form-panel" onSubmit={(e) => void submit(e)} noValidate>
        <h2>{t('form.personal')}</h2>
        <div className="form-grid">
          <Field label={t('form.fullName')}>
            <input name="full_name" dir="auto" required value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t('form.phone')}>
            <input name="phone" type="tel" dir="ltr" required value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label={t('form.number')} help={t('form.numberHelp')}>
            <input name="member_number" dir="ltr" readOnly value={member.member_number} />
          </Field>
          <Field label={t('form.loginEmail')} help={member.login_email ? t('form.loginEmailHelp') : t('form.noLogin')}>
            <input name="login_email" dir="ltr" readOnly data-private="email" value={member.login_email ?? ''} />
          </Field>
          <Field label={t('form.contactEmail')} help={t('form.contactEmailHelp')}>
            <input name="contact_email" type="email" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
        </div>
        <Checking show={checking} />
        <div className="form-footer">
          <button className="btn primary" type="submit" disabled={pending}>
            <Icon name="check" />
            {t(pending ? 'common.saving' : 'common.save')}
          </button>
          <LinkButton to={back} icon="close" variant="quiet">{t('common.cancel')}</LinkButton>
        </div>
      </form>
    </>
  );
}

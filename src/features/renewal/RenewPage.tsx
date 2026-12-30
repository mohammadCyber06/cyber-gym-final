import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useClock } from '../../app/clock';
import { Modal, useToast } from '../../components/feedback';
import { Icon } from '../../components/Icon';
import { Avatar, Button, Empty, Field, LinkButton, LoadError, Loading, PageHead, Status } from '../../components/ui';
import { useI18n, type Key } from '../../i18n';
import { loadClub, memberDebt, type Club, type Member } from '../../lib/data';
import { summarize } from '../../lib/dates';
import { isNetworkError } from '../../lib/errors';
import { amountText, parseAmount, toCents } from '../../lib/money';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Checking, errorKey, useSubmit } from '../common';
import { oldestUnpaidReceipt } from '../members/MemberProfilePage';
import { SettleModal } from '../members/SettleModal';

interface Quote {
  early: boolean;
  start: string;
  end: string;
  price: string;
  balance: string;
  version: number;
}

export function RenewPage() {
  const { number } = useParams();
  const { t } = useI18n();
  const { data, error, reload } = useLoad(loadClub, 'club');
  if (!data) return error ? <LoadError retry={reload} /> : <Loading />;
  const member = number ? data.members.find((m) => m.member_number === number) : data.members[0];
  if (!member) {
    return (
      <section className="panel">
        <Empty title={t('renew.noMembers')} desc={t('renew.noMembersSub')}>
          <LinkButton to="/admin/members/new" icon="plus">{t('dash.addMember')}</LinkButton>
        </Empty>
      </section>
    );
  }
  return <RenewForm key={member.id} club={data} member={member} reload={reload} />;
}

function RenewForm({ club, member, reload }: { club: Club; member: Member; reload: () => Promise<void> }) {
  const { t, locale, date, money, balance, plural } = useI18n();
  const { today } = useClock();
  const navigate = useNavigate();
  const notify = useToast();
  const [pkg, setPkg] = useState(club.packages[0]!.id);
  const [receipt, setReceipt] = useState(today);
  const [start, setStart] = useState(today);
  const [amount, setAmount] = useState('');
  const [approve, setApprove] = useState(false);
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [settling, setSettling] = useState(false);
  const [problem, setProblem] = useState<Key | null>(null);
  const { run, pending, checking } = useSubmit();

  const preview = useLoad(async () => {
    const { data, error } = await supabase.rpc('preview_renewal', { p_member: member.id, p_package: pkg, p_receipt: receipt || null, p_start: start || null });
    if (error) {
      if (isNetworkError(error)) throw error;
      return { ok: false as const, key: errorKey(error) };
    }
    return { ok: true as const, quote: data as Quote };
  }, `${member.id}|${pkg}|${receipt}|${start}|${member.version}`);

  const quote = preview.data?.ok ? preview.data.quote : null;
  const periods = club.periods.filter((p) => p.member_id === member.id);
  const current = summarize(periods, today);
  const owed = quote ? toCents(quote.balance) : memberDebt(member.id, club.periods, club.debts);
  const price = quote ? toCents(quote.price) : null;
  const cents = parseAmount(amount);
  const inRange = cents !== null && price !== null && cents > 0 && cents <= price;
  const amountError = !amount || price === null ? null : !inRange ? t('err.range', { price: money(price) }) : owed > 0 && cents !== price ? t('renew.rangeFull', { price: money(price) }) : null;
  const ready = !!quote && inRange && (owed <= 0 || (approve && !!reason.trim() && cents === price));
  const newDebt = inRange ? price - cents : 0;
  const projected = quote ? summarize([...periods, { start: quote.start, end: quote.end }], today) : null;

  function review(e: FormEvent) {
    e.preventDefault();
    setProblem(null);
    if (ready) setConfirming(true);
  }

  async function commit() {
    setConfirming(false);
    const res = await run<{ balance: string }>(
      (op) =>
        supabase.rpc('commit_renewal', {
          p_op: op,
          p_member: member.id,
          p_package: pkg,
          p_receipt: receipt,
          p_start: quote!.start,
          p_amount: amountText(cents!),
          p_expected_version: quote!.version,
          p_override_reason: owed > 0 ? reason.trim() : null,
        }),
      (key) => {
        setProblem(key);
        if (key === 'err.stale_preview') {
          void reload();
          void preview.reload();
        }
      },
    );
    if (res) {
      notify(t('renew.done'));
      void navigate(`/admin/members/${member.member_number}`);
    }
  }

  return (
    <>
      <PageHead
        title={t('renew.title')}
        sub={t('renew.sub')}
        actions={<LinkButton to={`/admin/members/${member.member_number}`} icon="back" variant="quiet">{t('renew.memberProfile')}</LinkButton>}
      />
      <div className="renew-grid">
        <form id="renew-form" className="panel form-panel" onSubmit={review} noValidate>
          <h2>{t('renew.details')}</h2>
          <div className="form-grid">
            <Field label={t('renew.selectMember')}>
              <select name="member" value={member.member_number} onChange={(e) => void navigate(`/admin/renew/${e.target.value}`)}>
                {club.members.map((x) => (
                  <option key={x.id} value={x.member_number}>
                    {x.full_name} · {x.member_number}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('form.package')}>
              <select name="package" value={pkg} onChange={(e) => setPkg(e.target.value)}>
                {club.packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {locale === 'ar' ? p.name_ar : p.name_en} · {plural('days', p.days)} · {money(toCents(p.price))}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t('renew.dateReceived')} help={t('renew.dateReceivedHelp')}>
              <input name="receipt" type="date" required max={today} value={receipt} onChange={(e) => setReceipt(e.target.value)} />
            </Field>
            <Field label={t('form.startDate')} help={t(quote?.early ? 'renew.startLocked' : 'renew.startOpen')}>
              <input name="start" type="date" required min={today} readOnly={quote?.early ?? false} value={quote?.early ? quote.start : start} onChange={(e) => setStart(e.target.value)} />
            </Field>
            <Field label={t('form.amount')} help={price === null ? undefined : owed > 0 ? t('renew.rangeFull', { price: money(price) }) : t('renew.range', { price: money(price) })}>
              <input name="amount" inputMode="decimal" dir="ltr" required value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!amountError} />
            </Field>
          </div>
          {owed > 0 && (
            <div className="debt-block">
              <div className="notice warning-notice">
                <Icon name="warning" />
                <span>{t('renew.debtWarning', { amount: money(owed) })}</span>
              </div>
              <Button icon="wallet" variant="quiet" onClick={() => setSettling(true)}>
                {t('profile.recordDebt')}
              </Button>
              <label className="check-row">
                <input type="checkbox" name="approve" checked={approve} onChange={(e) => setApprove(e.target.checked)} />
                <span>{t('renew.approveDebt')}</span>
              </label>
              {approve && (
                <Field label={t('renew.reason')} error={reason.trim() ? undefined : t('err.required')}>
                  <textarea name="reason" dir="auto" maxLength={500} required value={reason} onChange={(e) => setReason(e.target.value)} />
                </Field>
              )}
            </div>
          )}
          <Checking show={checking} />
          <div id="renew-error" className="error-text" role="alert">
            {amountError ?? (preview.data && !preview.data.ok ? t(preview.data.key) : problem ? t(problem) : '')}
          </div>
          <div className="form-footer">
            <button className="btn primary" type="submit" disabled={!ready || pending}>
              <Icon name="check" />
              {t(pending ? 'common.saving' : 'renew.review')}
            </button>
          </div>
        </form>
        <div id="renew-preview" className="panel renew-preview">
          <div className="panel-head">
            <div>
              <h2>{t('renew.preview')}</h2>
              <p>{t('renew.previewSub')}</p>
            </div>
            <span className="status active">
              <span />
              {t('renew.live')}
            </span>
          </div>
          <div className="preview-member">
            <Avatar name={member.full_name} number={member.member_number} />
            <div>
              <b>{member.full_name}</b>
              <small>
                <bdi>{member.member_number}</bdi>
              </small>
            </div>
            <Status status={current.status} />
          </div>
          {!quote || !projected ? (
            preview.data && !preview.data.ok ? <p className="error-text">{t(preview.data.key)}</p> : <Loading />
          ) : (
            <>
              <div className="timeline">
                <div className="timeline-segment old">
                  <small>{t('renew.currentEnd')}</small>
                  <b data-testid="old-end">{date(current.latestEnd)}</b>
                  <span>{t('renew.daysLeftNow', { days: plural('days', current.remaining) })}</span>
                </div>
                <div className="timeline-arrow">
                  <Icon name="arrow" />
                </div>
                <div className="timeline-segment new">
                  <small>{t('renew.newPeriod')}</small>
                  <b data-testid="new-start">{date(quote.start)}</b>
                  <span data-testid="new-end">{t('renew.through', { date: date(quote.end) })}</span>
                </div>
              </div>
              <div className={`notice ${quote.early ? 'success-notice' : ''}`}>
                <Icon name={quote.early ? 'check' : 'calendar'} />
                <span>{t(quote.early ? 'renew.early' : 'renew.expired')}</span>
              </div>
              <div className="preview-total">
                <span>{t('renew.daysAfter')}</span>
                <b data-testid="projected-days">{projected.remaining}</b>
              </div>
              <div className="amount-list">
                <div>
                  <span>{t('renew.price')}</span>
                  <b>{money(price!)}</b>
                </div>
                <div>
                  <span>{t('renew.paid')}</span>
                  <b>{inRange ? money(cents) : '—'}</b>
                </div>
                <div>
                  <span>{t('renew.previousDebt')}</span>
                  <b>
                    <bdi>{balance(owed)}</bdi>
                  </b>
                </div>
                <div>
                  <span>{t('renew.newDebt')}</span>
                  <b data-testid="new-debt">
                    <bdi>{inRange ? balance(newDebt) : '—'}</bdi>
                  </b>
                </div>
                <div>
                  <span>{t('renew.totalDebt')}</span>
                  <b data-testid="total-debt">
                    <bdi>{inRange ? balance(Math.max(0, owed) + newDebt) : '—'}</bdi>
                  </b>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {confirming && quote && (
        <Modal title={t('renew.confirmTitle')} confirmLabel={t('renew.confirmButton')} onConfirm={() => void commit()} onClose={() => setConfirming(false)}>
          <div className="confirm-details">
            <p>
              <b>{member.full_name}</b> · <bdi>{member.member_number}</bdi>
            </p>
            <p>
              {date(quote.start)} – {date(quote.end)}
            </p>
            <p>
              {t('renew.paid')}: <b>{money(cents!)}</b>
            </p>
            <p>
              {t('renew.totalDebt')}: <bdi>{balance(Math.max(0, owed) + newDebt)}</bdi>
            </p>
            {owed > 0 && (
              <p className="notice warning-notice">
                {t('renew.confirmOverride')} <br />
                {t('renew.reason')}: {reason.trim()}
              </p>
            )}
          </div>
        </Modal>
      )}
      {settling && (
        <SettleModal
          member={member}
          owed={owed}
          oldestUnpaidReceipt={oldestUnpaidReceipt(club, member.id)}
          onClose={() => setSettling(false)}
          onSaved={() => {
            setSettling(false);
            setApprove(false);
            void reload();
          }}
          onStale={() => void reload()}
        />
      )}
    </>
  );
}

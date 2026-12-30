import { useState } from 'react';
import { useClock } from '../../app/clock';
import { Modal, useToast } from '../../components/feedback';
import { Field } from '../../components/ui';
import { useI18n, type Key } from '../../i18n';
import type { Member } from '../../lib/data';
import { amountText, parseAmount } from '../../lib/money';
import { supabase } from '../../lib/supabase';
import { Checking, useSubmit } from '../common';

interface Props {
  member: Member;
  owed: number;
  oldestUnpaidReceipt: string | undefined;
  onClose: () => void;
  onSaved: () => void;
  onStale: () => void;
}

/** One signed balance, one amount. The server applies it to the oldest unpaid periods. */
export function SettleModal({ member, owed, oldestUnpaidReceipt, onClose, onSaved, onStale }: Props) {
  const { t, balance, money } = useI18n();
  const { today } = useClock();
  const notify = useToast();
  const [amount, setAmount] = useState('');
  const [receipt, setReceipt] = useState(today);
  const [problem, setProblem] = useState<Key | null>(null);
  const { run, pending, checking } = useSubmit();
  const cents = parseAmount(amount);
  const amountValid = cents !== null && cents > 0 && cents <= owed;
  const dateProblem: Key | null = !receipt
    ? 'err.invalid_date'
    : receipt > today
      ? 'err.receipt_future'
      : oldestUnpaidReceipt && receipt < oldestUnpaidReceipt
        ? 'err.receipt_before_purchase'
        : null;

  async function confirm() {
    setProblem(null);
    const res = await run(
      (op) => supabase.rpc('commit_settlement', { p_op: op, p_member: member.id, p_amount: amountText(cents!), p_receipt: receipt, p_expected_version: member.version }),
      (key) => {
        setProblem(key);
        if (key === 'err.stale_preview') onStale();
      },
    );
    if (res) {
      notify(t('settle.done'));
      onSaved();
    }
  }

  return (
    <Modal title={t('settle.title')} confirmLabel={t(pending ? 'common.saving' : 'settle.confirm')} confirmDisabled={pending || !amountValid || !!dateProblem} onConfirm={() => void confirm()} onClose={onClose}>
      <p>{t('settle.lead')}</p>
      <div className="settle-balance">
        <small>{t('settle.balance')}</small>
        <b className="owed" data-testid="settle-owed">
          <bdi>{balance(owed)}</bdi>
        </b>
      </div>
      <div className="form-grid">
        <Field label={t('settle.amount')} error={amount && !amountValid ? t('err.range', { price: money(owed) }) : undefined}>
          <input name="settle_amount" inputMode="decimal" dir="ltr" data-autofocus value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label={t('form.receiptDate')} error={dateProblem ? t(dateProblem) : undefined}>
          <input name="settle_date" type="date" min={oldestUnpaidReceipt} max={today} value={receipt} onChange={(e) => setReceipt(e.target.value)} />
        </Field>
      </div>
      <div className="notice">
        <span>
          {t('settle.remaining')}:{' '}
          <b data-testid="settle-remaining">
            <bdi>{balance(owed - (amountValid ? cents : 0))}</bdi>
          </b>
          <br />
          {t('settle.noDates')}
        </span>
      </div>
      <Checking show={checking} />
      <div className="error-text" role="alert">
        {problem && t(problem)}
      </div>
    </Modal>
  );
}

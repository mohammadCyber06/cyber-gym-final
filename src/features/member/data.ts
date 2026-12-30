/** A member's own records only: row level security returns nothing else. */
import { useOutletContext } from 'react-router';
import { loadMachines, loadPeriods, loadWorkoutItems, weekPlan, type Member } from '../../lib/data';
import { toCents } from '../../lib/money';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';

export const useMember = () => useOutletContext<Member>();

export function useMembership(member: Member) {
  return useLoad(async () => {
    const [periods, balance] = await Promise.all([loadPeriods(), supabase.rpc('my_balance')]);
    if (balance.error) throw balance.error;
    return { periods: periods.filter((p) => p.member_id === member.id), owed: toCents(balance.data as number) };
  }, `membership-${member.id}`);
}

export function usePlan(member: Member) {
  return useLoad(async () => {
    const [items, machines] = await Promise.all([loadWorkoutItems(member.id), loadMachines()]);
    return weekPlan(items, machines);
  }, `my-plan-${member.id}`);
}

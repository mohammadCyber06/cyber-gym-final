/** Reads. Row level security decides what each role receives; nothing is filtered for privacy in the browser. */
import type { Period } from './dates';
import { toCents } from './money';
import { supabase } from './supabase';

export interface Member {
  id: string;
  member_number: string;
  full_name: string;
  phone: string;
  contact_email: string;
  login_email: string | null;
  joined_on: string;
  version: number;
}
export interface Package {
  id: string;
  name_en: string;
  name_ar: string;
  days: number;
  price: number;
  sort: number;
}
export interface Purchase extends Period {
  id: string;
  member_id: string;
  package_id: string;
  days: number;
  price: number;
}
export interface Receipt {
  id: string;
  member_id: string;
  period_id: string | null;
  purpose: 'initial' | 'renewal' | 'settlement';
  amount: number;
  receipt_date: string;
  created_at: string;
}
export interface Allocation {
  receipt_id: string;
  period_id: string;
  amount: number;
}
export interface Override {
  period_id: string;
  reason: string;
}
export interface Machine {
  id: string;
  number: string;
  slug: string;
  name_en: string;
  name_ar: string;
  category: string;
  zone_en: string;
  zone_ar: string;
  image_path: string;
  before_en: string[];
  before_ar: string[];
  how_en: string[];
  how_ar: string[];
  video_url: string;
  video_source: string;
  version?: number;
}
export interface WorkoutDay {
  member_id: string;
  weekday: number;
  version: number;
}
export interface WorkoutItem {
  member_id: string;
  weekday: number;
  machine_id: string;
}

export const CATEGORIES = ['Chest', 'Back', 'Legs', 'Shoulders', 'Cardio'] as const;

const PUBLIC_MACHINE =
  'id, number, slug, name_en, name_ar, category, zone_en, zone_ar, image_path, before_en, before_ar, how_en, how_ar, video_url, video_source';

async function all<T>(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw error;
  return data as T[];
}

interface PeriodRow {
  id: string;
  member_id: string;
  package_id: string;
  days: number;
  price: number;
  start_date: string;
  end_date: string;
}
const toPurchase = (r: PeriodRow): Purchase => ({
  id: r.id,
  member_id: r.member_id,
  package_id: r.package_id,
  days: r.days,
  price: r.price,
  start: r.start_date,
  end: r.end_date,
});

export const loadPackages = () => all<Package>(supabase.from('packages').select('*').order('sort'));
export const loadMembers = () => all<Member>(supabase.from('members').select('*').order('member_number'));
export const loadPeriods = async () =>
  (await all<PeriodRow>(supabase.from('periods').select('*').order('start_date'))).map(toPurchase);
export const loadReceipts = () =>
  all<Receipt>(
    supabase.from('receipts').select('*').order('receipt_date', { ascending: false }).order('created_at', { ascending: false }),
  );
export const loadAllocations = () => all<Allocation>(supabase.from('allocations').select('*'));
export const loadOverrides = () => all<Override>(supabase.from('override_audit').select('period_id, reason'));
export const loadMachines = () => all<Machine>(supabase.from('machines').select('*').order('number'));
export const loadWorkoutDays = (member: string) =>
  all<WorkoutDay>(supabase.from('workout_days').select('*').eq('member_id', member));
export const loadWorkoutItems = (member: string) =>
  all<WorkoutItem>(supabase.from('workout_items').select('*').eq('member_id', member));

export async function loadPublicMachine(slug: string): Promise<Machine | null> {
  const { data, error } = await supabase.from('machines').select(PUBLIC_MACHINE).eq('slug', slug).maybeSingle();
  if (error) throw error;
  return data as Machine | null;
}

/** Weekly plan as seven lists, always in machine-number order. */
export function weekPlan(items: WorkoutItem[], machines: Machine[]): Record<number, Machine[]> {
  const plan: Record<number, Machine[]> = {};
  for (let day = 1; day <= 7; day++) {
    const ids = new Set(items.filter((i) => i.weekday === day).map((i) => i.machine_id));
    plan[day] = machines.filter((m) => ids.has(m.id)).sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }));
  }
  return plan;
}

/** Outstanding amount per purchased period, in cents. */
export function periodDebts(periods: Purchase[], allocations: Allocation[]): Map<string, number> {
  const paid = new Map<string, number>();
  for (const a of allocations) paid.set(a.period_id, (paid.get(a.period_id) ?? 0) + toCents(a.amount));
  return new Map(periods.map((p) => [p.id, toCents(p.price) - (paid.get(p.id) ?? 0)]));
}

export function memberDebt(member: string, periods: Purchase[], debts: Map<string, number>) {
  return periods.filter((p) => p.member_id === member).reduce((a, p) => a + (debts.get(p.id) ?? 0), 0);
}

/** Everything reception screens derive status, cash and balances from. */
export async function loadClub() {
  const [members, periods, receipts, allocations, packages] = await Promise.all([
    loadMembers(),
    loadPeriods(),
    loadReceipts(),
    loadAllocations(),
    loadPackages(),
  ]);
  const debts = periodDebts(periods, allocations);
  return { members, periods, receipts, allocations, packages, debts };
}
export type Club = Awaited<ReturnType<typeof loadClub>>;

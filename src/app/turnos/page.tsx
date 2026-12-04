import { Suspense } from 'react';
import { connection } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getCurrentMember } from '@/lib/auth';
import {
  formatDateLabelEs,
  generateCycleSchedule,
  getCycleSlotInfo,
  getTodayLocalDate,
} from '@/lib/bible';
import Navbar, { DayOption } from '@/components/Navbar';
import TurnosScheduleList from '@/components/TurnosScheduleList';
import { Member } from '@/types/devotional';

async function TurnosContent() {
  await connection();

  const today = getTodayLocalDate();
  const currentSlot = getCycleSlotInfo(today);

  const [
    currentUser,
    { data: membersRaw },
    { data: recentHistoryRaw },
    { data: completedAssignments },
  ] = await Promise.all([
    getCurrentMember(),
    supabaseAdmin
      .from('members')
      .select('id, name, avatar_color, pin_hash, turn_order')
      .eq('is_active', true)
      .order('turn_order'),
    supabaseAdmin
      .from('assignments')
      .select('assigned_date, psalm_number, member:members(name)')
      .lte('assigned_date', today)
      .order('assigned_date', { ascending: false })
      .limit(45),
    supabaseAdmin
      .from('assignments')
      .select('assigned_date')
      .eq('status', 'completed'),
  ]);

  const members: Member[] = (membersRaw || []).map((m) => ({
    id: m.id,
    name: m.name,
    avatar_color: m.avatar_color,
    has_pin: Boolean(m.pin_hash),
  }));

  const activeMembersOrdered = (membersRaw || []).map((m) => ({
    id: m.id,
    name: m.name,
    avatar_color: m.avatar_color,
  }));

  const schedule = generateCycleSchedule(
    activeMembersOrdered,
    today,
    currentSlot.cycleNumber
  );

  const dayOptions: DayOption[] = (recentHistoryRaw || []).map((r: any) => ({
    assigned_date: r.assigned_date,
    psalm_number: r.psalm_number,
    member_name: Array.isArray(r.member) ? r.member[0]?.name : r.member?.name,
    label: formatDateLabelEs(r.assigned_date, today),
  }));

  const completedDates = (completedAssignments || []).map((a) => a.assigned_date);

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <Navbar
        currentUser={currentUser}
        members={members}
        dayOptions={dayOptions}
        selectedDate={today}
      />

      <main className="max-w-3xl mx-auto p-4 sm:p-6 md:p-10 pb-28 md:pb-12">
        <TurnosScheduleList
          schedule={schedule}
          members={members}
          currentUser={currentUser}
          completedDates={completedDates}
        />
      </main>
    </div>
  );
}

export default function TurnosPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-sm text-neutral-400">
          Cargando rol de turnos...
        </div>
      }
    >
      <TurnosContent />
    </Suspense>
  );
}
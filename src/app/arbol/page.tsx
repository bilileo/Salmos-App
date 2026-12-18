import { Suspense } from 'react';
import { supabaseAdmin } from '@/lib/supabase';
import { getCurrentMember } from '@/lib/auth';
import { Member } from '@/types/devotional';
import Navbar, { DayOption } from '@/components/Navbar';
import MiArbolView from '@/components/MiArbolView';
import ArbolTutorial from '@/components/ArbolTutorial';
import {
  addDaysUTC,
  buildAllTreeSummaries,
  getTijuanaDateString,
  RawAssignmentRow,
  RawMemberRow,
  RawReflectionRow,
  sortMembersByOrder,
} from '@/lib/tree';

export const instant = false;

function formatNavLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Hoy';
  if (dateStr === addDaysUTC(todayStr, 1)) return 'Mañana';
  if (dateStr === addDaysUTC(todayStr, -1)) return 'Ayer';

  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

function ArbolSkeleton() {
  return (
    <div className="min-h-screen bg-neutral-950">
      <div className="h-14 md:h-16 border-b border-neutral-800 bg-neutral-950" />
      <div className="max-w-3xl mx-auto px-3 sm:px-6 py-6 space-y-4 animate-pulse">
        <div className="h-96 rounded-2xl bg-neutral-900 border border-neutral-800" />
        <div className="h-32 rounded-2xl bg-neutral-900 border border-neutral-800" />
      </div>
    </div>
  );
}

async function ArbolContent() {
  const currentUser = await getCurrentMember();
  const todayStr = getTijuanaDateString();

  const [
    { data: membersRaw },
    { data: assignmentsRaw },
    { data: reflectionsRaw },
  ] = await Promise.all([
    supabaseAdmin
      .from('members')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: true }),
    supabaseAdmin
      .from('assignments')
      .select('id, psalm_number, assigned_date, status, member_id')
      .order('assigned_date', { ascending: true })
      .limit(2000),
    supabaseAdmin
      .from('reflections')
      .select('assignment_id, created_at, updated_at')
      .limit(2000),
  ]);

  const sortedMembers = sortMembersByOrder(
    (membersRaw ?? []) as (Member & RawMemberRow)[]
  );

  const { summaries, projectedSchedule } = buildAllTreeSummaries({
    members: sortedMembers,
    assignments: (assignmentsRaw ?? []) as RawAssignmentRow[],
    reflections: (reflectionsRaw ?? []) as RawReflectionRow[],
    todayStr,
  });

  const myTree = currentUser
    ? summaries.find((s) => s.memberId === currentUser.id) ?? null
    : null;

  const dayOptions: DayOption[] = projectedSchedule
    .filter((a) => a.assigned_date >= addDaysUTC(todayStr, -1))
    .map((a) => ({
      assigned_date: a.assigned_date,
      psalm_number: a.psalm_number,
      member_name: a.member_name,
      label: formatNavLabel(a.assigned_date, todayStr),
    }));

  return (
    <>
      <Navbar
        currentUser={currentUser}
        members={sortedMembers}
        dayOptions={dayOptions}
        selectedDate={todayStr}
      />

      <MiArbolView
        currentUserId={currentUser?.id ?? null}
        myTree={myTree}
        groupTrees={summaries}
        todayStr={todayStr}
      />

      <ArbolTutorial currentUserId={currentUser?.id ?? null} />
    </>
  );
}

export default function ArbolPage() {
  return (
    <Suspense fallback={<ArbolSkeleton />}>
      <ArbolContent />
    </Suspense>
  );
}
import { Suspense } from 'react';
import { supabaseAdmin } from '@/lib/supabase';
import { getCurrentMember } from '@/lib/auth';
import { Member } from '@/types/devotional';
import Navbar, { DayOption } from '@/components/Navbar';
import TurnosCalendarView, {
  TurnoItem,
  TurnoMember,
} from '@/components/TurnosCalendarView';

function getTodayDateString(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDaysUTC(dateStr: string, daysToAdd: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + daysToAdd, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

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

function TurnosSkeleton() {
  return (
    <div className="min-h-screen bg-neutral-950">
      <div className="h-14 md:h-16 border-b border-neutral-800 bg-neutral-950" />
      <div className="max-w-3xl mx-auto px-3 sm:px-6 py-6 space-y-4 animate-pulse">
        <div className="h-24 rounded-2xl bg-neutral-900 border border-neutral-800" />
        <div className="h-96 rounded-2xl bg-neutral-900 border border-neutral-800" />
      </div>
    </div>
  );
}

async function TurnosContent() {
  // Leer cookies primero para marcar la ejecución dinámica antes de usar new Date()
  const currentUser = await getCurrentMember();
  const todayStr = getTodayDateString();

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
    supabaseAdmin.from('reflections').select('assignment_id').limit(2000),
  ]);

  const allMembers = ([...(membersRaw ?? [])] as (Member & {
    rotation_order?: number | null;
  })[]).sort((a, b) => {
    if (
      typeof a.rotation_order === 'number' &&
      typeof b.rotation_order === 'number'
    ) {
      return a.rotation_order - b.rotation_order;
    }
    return 0;
  });

  const turnoMembers: TurnoMember[] = allMembers.map((m) => ({
    id: m.id,
    name: m.name,
    avatar_color: m.avatar_color,
  }));

  const memberById = new Map(turnoMembers.map((m) => [m.id, m]));
  const completedAssignmentIds = new Set(
    (reflectionsRaw ?? []).map((r) => r.assignment_id)
  );

  const dbRows = (assignmentsRaw ?? []).map((a) => ({
    ...a,
    assigned_date: String(a.assigned_date ?? '').trim().slice(0, 10),
  }));

  const dbByDate = new Map(dbRows.map((a) => [a.assigned_date, a]));
  const fullAssignments: TurnoItem[] = [];

  if (turnoMembers.length > 0) {
    const firstDb = dbRows[0];
    const startDate = firstDb?.assigned_date || '2026-11-16';
    const startPsalm = firstDb?.psalm_number ?? 1;
    const anchorIdx = firstDb
      ? Math.max(
          0,
          turnoMembers.findIndex((m) => m.id === firstDb.member_id)
        )
      : 0;

    let currentPsalm = startPsalm;
    let psalm119Part = 1;
    let dayOffset = 0;

    while (currentPsalm <= 150 && dayOffset < 400) {
      const dateStr = addDaysUTC(startDate, dayOffset);
      const existing = dbByDate.get(dateStr);
      const projectedMember =
        turnoMembers[(anchorIdx + dayOffset) % turnoMembers.length];

      if (existing) {
        const assignedMember =
          memberById.get(existing.member_id) ?? projectedMember;

        fullAssignments.push({
          id: existing.id,
          psalm_number: existing.psalm_number,
          assigned_date: dateStr,
          status: existing.status,
          hasReflection:
            completedAssignmentIds.has(existing.id) ||
            existing.status === 'completed',
          member: assignedMember,
        });

        if (existing.psalm_number !== currentPsalm) {
          currentPsalm = existing.psalm_number;
          psalm119Part = 1;
        }
      } else {
        fullAssignments.push({
          id: `projected-${dateStr}`,
          psalm_number: currentPsalm,
          assigned_date: dateStr,
          status: 'pending',
          hasReflection: false,
          member: projectedMember,
        });
      }

      if (currentPsalm === 119 && psalm119Part < 3) {
        psalm119Part += 1;
      } else {
        currentPsalm += 1;
        psalm119Part = 1;
      }

      dayOffset += 1;
    }
  }

  const dayOptions: DayOption[] = fullAssignments
    .filter((a) => a.assigned_date >= addDaysUTC(todayStr, -1))
    .map((a) => ({
      assigned_date: a.assigned_date,
      psalm_number: a.psalm_number,
      member_name: a.member.name,
      label: formatNavLabel(a.assigned_date, todayStr),
    }));

  return (
    <>
      <Navbar
        currentUser={currentUser}
        members={allMembers}
        dayOptions={dayOptions}
        selectedDate={todayStr}
      />

      <TurnosCalendarView
        assignments={fullAssignments}
        members={turnoMembers}
        currentUserId={currentUser?.id ?? null}
        todayStr={todayStr}
      />
    </>
  );
}

export default function TurnosPage() {
  return (
    <Suspense fallback={<TurnosSkeleton />}>
      <TurnosContent />
    </Suspense>
  );
}
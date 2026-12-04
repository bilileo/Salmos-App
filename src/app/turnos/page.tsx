import { Suspense } from 'react';
import { supabaseAdmin } from '@/lib/supabase';
import { getCurrentMember } from '@/lib/auth';
import { Member } from '@/types/devotional';
import Navbar, { DayOption } from '@/components/Navbar';
import TurnosCalendarView, {
  TurnoItem,
  TurnoMember,
} from '@/components/TurnosCalendarView';

export const instant = false;

const PSALM_119_PARTS: Record<number, string> = {
  1: 'Parte 1/3 • vv. 1–56',
  2: 'Parte 2/3 • vv. 57–112',
  3: 'Parte 3/3 • vv. 113–176',
};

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

function daysBetweenUTC(startStr: string, endStr: string): number {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd, 12, 0, 0);
  const endMs = Date.UTC(ey, em - 1, ed, 12, 0, 0);
  return Math.round((endMs - startMs) / 86_400_000);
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

  const rawMemberList = (membersRaw ?? []) as (Member & {
    rotation_order?: number | null;
    order_index?: number | null;
    turn_order?: number | null;
    position?: number | null;
  })[];

  // Ordenar por columna numérica si existe en la tabla members
  const sortedMembers = [...rawMemberList].sort((a, b) => {
    const orderA =
      a.rotation_order ?? a.order_index ?? a.turn_order ?? a.position ?? null;
    const orderB =
      b.rotation_order ?? b.order_index ?? b.turn_order ?? b.position ?? null;
    if (typeof orderA === 'number' && typeof orderB === 'number') {
      return orderA - orderB;
    }
    return 0;
  });

  const turnoMembers: TurnoMember[] = sortedMembers.map((m) => ({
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
    const cycleLen = turnoMembers.length;
    const firstDb = dbRows[0];
    const startDate = firstDb?.assigned_date || '2026-11-16';
    const startPsalm = firstDb?.psalm_number ?? 1;

    // Reconstruir el orden exacto de los N lugares del ciclo a partir de los turnos reales en BD
    const slotVotes = Array.from(
      { length: cycleLen },
      () => new Map<string, number>()
    );

    for (const row of dbRows) {
      if (!memberById.has(row.member_id)) continue;
      const diff = daysBetweenUTC(startDate, row.assigned_date);
      const slot = ((diff % cycleLen) + cycleLen) % cycleLen;
      const counts = slotVotes[slot];
      counts.set(row.member_id, (counts.get(row.member_id) ?? 0) + 1);
    }

    const usedMemberIds = new Set<string>();
    const slotToMember: (TurnoMember | null)[] = Array(cycleLen).fill(null);

    for (let slot = 0; slot < cycleLen; slot++) {
      let bestId: string | null = null;
      let bestCount = 0;
      for (const [memberId, count] of slotVotes[slot].entries()) {
        if (!usedMemberIds.has(memberId) && count > bestCount) {
          bestId = memberId;
          bestCount = count;
        }
      }
      if (bestId && memberById.has(bestId)) {
        slotToMember[slot] = memberById.get(bestId)!;
        usedMemberIds.add(bestId);
      }
    }

    // Completar cualquier posición que aún no tenga registro en BD
    const remainingMembers = turnoMembers.filter((m) => !usedMemberIds.has(m.id));
    let remIdx = 0;
    for (let slot = 0; slot < cycleLen; slot++) {
      if (!slotToMember[slot]) {
        slotToMember[slot] =
          remainingMembers[remIdx++] ?? turnoMembers[slot % cycleLen];
      }
    }

    let currentPsalm = startPsalm;
    let psalm119Part = 1;
    let dayOffset = 0;

    while (currentPsalm <= 150 && dayOffset < 400) {
      const dateStr = addDaysUTC(startDate, dayOffset);
      const existing = dbByDate.get(dateStr);
      const slot = ((dayOffset % cycleLen) + cycleLen) % cycleLen;
      const projectedMember = slotToMember[slot]!;

      const activePsalm = existing ? existing.psalm_number : currentPsalm;
      if (existing && existing.psalm_number !== currentPsalm) {
        currentPsalm = existing.psalm_number;
        psalm119Part = 1;
      }

      const partLabel =
        activePsalm === 119 ? PSALM_119_PARTS[psalm119Part] : undefined;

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
          partLabel,
          member: assignedMember,
        });
      } else {
        fullAssignments.push({
          id: `projected-${dateStr}`,
          psalm_number: currentPsalm,
          assigned_date: dateStr,
          status: 'pending',
          hasReflection: false,
          partLabel,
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

  // Reordenar los botones de filtro siguiendo el orden real del ciclo
  const orderedFilterMembers =
    fullAssignments.length > 0
      ? Array.from(
          new Map(
            fullAssignments
              .slice(0, turnoMembers.length)
              .map((a) => [a.member.id, a.member])
          ).values()
        )
      : turnoMembers;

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
        members={sortedMembers}
        dayOptions={dayOptions}
        selectedDate={todayStr}
      />

      <TurnosCalendarView
        assignments={fullAssignments}
        members={orderedFilterMembers}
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
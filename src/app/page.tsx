import { Suspense } from 'react';
import { connection } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getCurrentMember } from '@/lib/auth';
import {
  formatDateLabelEs,
  getPsalmNumberForDate,
  getPsalmVerses,
  getTodayLocalDate,
  parseBibleVersion,
  shiftDate,
} from '@/lib/bible';
import Navbar, { DayOption } from '@/components/Navbar';
import SalmoSplitView from '@/components/SalmoSplitView';
import { DailyAssignmentView, Member } from '@/types/devotional';

const ASSIGNMENT_SELECT = `
  id,
  psalm_number,
  assigned_date,
  cycle_number,
  status,
  member:members(id, name, avatar_color),
  reflection:reflections(
    id,
    content,
    prayer_request,
    published_at,
    reactions(id, emoji, member_id, member:members(name)),
    comments(id, content, created_at, member:members(id, name, avatar_color))
  )
`;

async function DailyDevotionalContent({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; version?: string }>;
}) {
  await connection();

  const params = await searchParams;
  const today = getTodayLocalDate();
  const targetDate = params.date || today;
  const version = parseBibleVersion(params.version);
  const expectedPsalm = getPsalmNumberForDate(targetDate);

  // Ejecuta TODAS las consultas independientes en una sola ronda paralela
  const [
    currentUser,
    { data: membersRaw },
    { data: existingAssignment },
    { data: historyRaw },
    prefetchedVerses,
  ] = await Promise.all([
    getCurrentMember(),
    supabaseAdmin
      .from('members')
      .select('id, name, avatar_color, pin_hash')
      .eq('is_active', true)
      .order('turn_order'),
    supabaseAdmin
      .from('assignments')
      .select(ASSIGNMENT_SELECT)
      .eq('assigned_date', targetDate)
      .maybeSingle(),
    supabaseAdmin
      .from('assignments')
      .select('assigned_date, psalm_number, member:members(name)')
      .lte('assigned_date', today)
      .order('assigned_date', { ascending: false })
      .limit(45),
    getPsalmVerses(expectedPsalm, version),
  ]);

  let assignmentRaw = existingAssignment;

  // Solo si es un día nuevo que aún no existe en la tabla, genera el turno
  if (!assignmentRaw) {
    const { data: createdId, error: rpcError } = await supabaseAdmin.rpc(
      'get_or_create_daily_assignment',
      { p_date: targetDate }
    );

    if (rpcError || !createdId) {
      return (
        <div className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full rounded-2xl bg-neutral-900 border border-red-500/40 p-6 space-y-2">
            <h2 className="text-lg font-bold text-red-400">
              No se pudo cargar el devocional
            </h2>
            <p className="text-sm text-neutral-300">
              {rpcError?.message || 'Error al generar la asignación del día.'}
            </p>
          </div>
        </div>
      );
    }

    const { data: createdRecord } = await supabaseAdmin
      .from('assignments')
      .select(ASSIGNMENT_SELECT)
      .eq('id', createdId)
      .single();

    assignmentRaw = createdRecord;
  }

  if (!assignmentRaw) {
    return (
      <div className="min-h-screen bg-neutral-950 text-neutral-100 flex items-center justify-center p-6">
        <p className="text-sm text-red-400">No se encontró la asignación.</p>
      </div>
    );
  }

  const members: Member[] = (membersRaw || []).map((m) => ({
    id: m.id,
    name: m.name,
    avatar_color: m.avatar_color,
    has_pin: Boolean(m.pin_hash),
  }));

  const rawRef = Array.isArray(assignmentRaw.reflection)
    ? assignmentRaw.reflection[0]
    : assignmentRaw.reflection;

  const memberObj = Array.isArray(assignmentRaw.member)
    ? assignmentRaw.member[0]
    : assignmentRaw.member;

  const assignment: DailyAssignmentView = {
    id: assignmentRaw.id,
    psalm_number: assignmentRaw.psalm_number,
    assigned_date: assignmentRaw.assigned_date,
    cycle_number: assignmentRaw.cycle_number,
    status: assignmentRaw.status,
    member: memberObj!,
    reflection: rawRef
      ? {
          id: rawRef.id,
          content: rawRef.content,
          prayer_request: rawRef.prayer_request,
          published_at: rawRef.published_at,
          reactions: (rawRef.reactions || []).map((r: any) => ({
            id: r.id,
            emoji: r.emoji,
            member_id: r.member_id,
            member_name: r.member?.name || '',
          })),
          comments: (rawRef.comments || []).map((c: any) => ({
            id: c.id,
            content: c.content,
            created_at: c.created_at,
            member: c.member,
          })),
        }
      : null,
  };

  const verses =
    assignment.psalm_number === expectedPsalm
      ? prefetchedVerses
      : await getPsalmVerses(assignment.psalm_number, version);

  const dayOptions: DayOption[] = (historyRaw || []).map((r: any) => ({
    assigned_date: r.assigned_date,
    psalm_number: r.psalm_number,
    member_name: Array.isArray(r.member) ? r.member[0]?.name : r.member?.name,
    label: formatDateLabelEs(r.assigned_date, today),
  }));

  const prevDate =
    assignment.assigned_date > '2026-11-16'
      ? shiftDate(assignment.assigned_date, -1)
      : null;

  const nextDate =
    assignment.assigned_date < today
      ? shiftDate(assignment.assigned_date, 1)
      : null;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        currentUser={currentUser}
        members={members}
        dayOptions={dayOptions}
        selectedDate={assignment.assigned_date}
      />
      <main className="flex-1">
        <SalmoSplitView
          assignment={assignment}
          verses={verses}
          version={version}
          currentUser={currentUser}
          prevDate={prevDate}
          nextDate={nextDate}
          dateLabel={formatDateLabelEs(assignment.assigned_date, today)}
        />
      </main>
    </div>
  );
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; version?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-sm text-neutral-400">
          Cargando salmo del día...
        </div>
      }
    >
      <DailyDevotionalContent searchParams={searchParams} />
    </Suspense>
  );
}
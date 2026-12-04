import { Suspense } from 'react';
import { connection } from 'next/server';
import Link from 'next/link';
import { supabaseAdmin } from '@/lib/supabase';
import { getCurrentMember } from '@/lib/auth';
import {
  formatDateLabelEs,
  getTodayLocalDate,
  getUpcomingTurnsForMember,
} from '@/lib/bible';
import Navbar, { DayOption } from '@/components/Navbar';
import { Member } from '@/types/devotional';

async function MisSalmosContent() {
  await connection();

  const today = getTodayLocalDate();
  const currentUser = await getCurrentMember();

  const [
    { data: membersRaw },
    { count: totalCompletedCount },
    { data: recentHistoryRaw },
    { data: todayRecord },
    { data: myPastAssignments },
  ] = await Promise.all([
    supabaseAdmin
      .from('members')
      .select('id, name, avatar_color, pin_hash, turn_order')
      .eq('is_active', true)
      .order('turn_order'),
    supabaseAdmin
      .from('assignments')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'completed'),
    supabaseAdmin
      .from('assignments')
      .select('assigned_date, psalm_number, member:members(name)')
      .lte('assigned_date', today)
      .order('assigned_date', { ascending: false })
      .limit(45),
    supabaseAdmin
      .from('assignments')
      .select('status')
      .eq('assigned_date', today)
      .maybeSingle(),
    currentUser
      ? supabaseAdmin
          .from('assignments')
          .select(`
            id,
            psalm_number,
            assigned_date,
            status,
            reflection:reflections(content)
          `)
          .eq('member_id', currentUser.id)
          .lte('assigned_date', today)
          .order('assigned_date', { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const members: Member[] = (membersRaw || []).map((m) => ({
    id: m.id,
    name: m.name,
    avatar_color: m.avatar_color,
    has_pin: Boolean(m.pin_hash),
  }));

  const dayOptions: DayOption[] = (recentHistoryRaw || []).map((r: any) => ({
    assigned_date: r.assigned_date,
    psalm_number: r.psalm_number,
    member_name: Array.isArray(r.member) ? r.member[0]?.name : r.member?.name,
    label: formatDateLabelEs(r.assigned_date, today),
  }));

  const totalCompleted = totalCompletedCount || 0;
  const todayCompleted = todayRecord?.status === 'completed';

  const upcomingTurns = currentUser
    ? getUpcomingTurnsForMember(
        (membersRaw || []).map((m) => ({ id: m.id, name: m.name })),
        currentUser.id,
        today,
        todayCompleted,
        2
      )
    : [];

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <Navbar
        currentUser={currentUser}
        members={members}
        dayOptions={dayOptions}
        selectedDate={today}
      />

      <main className="max-w-3xl mx-auto p-5 md:p-10 space-y-8">
        <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-6">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-bold text-white">Progreso del Grupo (150 Salmos)</h2>
            <span className="text-sm font-mono text-emerald-400">
              {totalCompleted % 150} / 150
            </span>
          </div>
          <div className="w-full h-2.5 bg-neutral-950 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${((totalCompleted % 150) / 150) * 100}%` }}
            />
          </div>
        </section>

        {currentUser && upcomingTurns.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-white">Tus próximos 2 salmos</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {upcomingTurns.map((turn, idx) => (
                <Link
                  key={turn.assigned_date}
                  href={`/?date=${turn.assigned_date}`}
                  className="rounded-2xl bg-emerald-500/5 border border-emerald-500/25 p-4 flex items-center justify-between"
                >
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                      {idx === 0 ? 'Siguiente turno' : 'En 2 vueltas'} •{' '}
                      {turn.days_until === 0
                        ? 'Hoy'
                        : turn.days_until === 1
                        ? 'Mañana'
                        : `En ${turn.days_until} días`}
                    </span>
                    <p className="text-xl font-bold text-white mt-0.5">
                      Salmo {turn.psalm_number}
                    </p>
                    <p className="text-xs text-neutral-400 capitalize mt-0.5">
                      {turn.formatted_date} ({turn.assigned_date})
                    </p>
                  </div>

                  <span className="text-xs font-semibold text-emerald-400 px-3 py-1.5 rounded-xl bg-emerald-500/10">
                    Leer →
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-4">
          <h1 className="text-2xl font-bold text-white">
            {currentUser ? `Salmos de ${currentUser.name}` : 'Identifícate para ver tus salmos'}
          </h1>

          {currentUser && (myPastAssignments || []).length === 0 && (
            <p className="text-sm text-neutral-400">
              Aún no tienes salmos anteriores registrados.
            </p>
          )}

          <div className="space-y-3">
            {(myPastAssignments || []).map((item: any) => {
              const ref = Array.isArray(item.reflection) ? item.reflection[0] : item.reflection;
              return (
                <Link
                  key={item.id}
                  href={`/?date=${item.assigned_date}`}
                  className="block rounded-xl bg-neutral-900/60 border border-neutral-800 p-4"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-white">Salmo {item.psalm_number}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-neutral-500">{item.assigned_date}</span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full ${
                          item.status === 'completed'
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-amber-500/10 text-amber-400'
                        }`}
                      >
                        {item.status === 'completed' ? 'Hecho' : 'Pendiente'}
                      </span>
                    </div>
                  </div>
                  {ref?.content && (
                    <p className="text-sm text-neutral-400 line-clamp-2 mt-1">{ref.content}</p>
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}

export default function MisSalmosPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-neutral-950 flex items-center justify-center text-sm text-neutral-400">
          Cargando tus salmos...
        </div>
      }
    >
      <MisSalmosContent />
    </Suspense>
  );
}
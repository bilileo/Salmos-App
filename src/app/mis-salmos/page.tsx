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
import AccountQuickCard from '@/components/AccountQuickCard';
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
  const cycleCompleted = totalCompleted % 150;
  const progressPercent = Math.round((cycleCompleted / 150) * 100);
  const todayCompleted = todayRecord?.status === 'completed';

  const myCompletedCount = (myPastAssignments || []).filter(
    (item: any) => item.status === 'completed'
  ).length;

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

      <main className="max-w-3xl mx-auto p-4 sm:p-6 md:p-10 pb-28 md:pb-12 space-y-6">
        {/* Perfil activo + cambio rápido de sesión */}
        <AccountQuickCard
          currentUser={currentUser}
          completedCount={myCompletedCount}
        />

        {/* Progreso Global del Grupo */}
        <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-5">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <h2 className="text-sm font-bold text-white">Progreso del Grupo</h2>
              <p className="text-xs text-neutral-400">Meta de los 150 Salmos</p>
            </div>
            <div className="text-right">
              <span className="text-sm font-mono font-bold text-emerald-400">
                {cycleCompleted} / 150
              </span>
              <p className="text-[11px] font-mono text-neutral-500">{progressPercent}%</p>
            </div>
          </div>
          <div className="w-full h-2.5 bg-neutral-950 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${(cycleCompleted / 150) * 100}%` }}
            />
          </div>
        </section>

        {/* Próximos 2 salmos asignados al usuario */}
        {currentUser && upcomingTurns.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-bold text-white px-0.5">
              Tus próximos 2 turnos
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {upcomingTurns.map((turn, idx) => (
                <Link
                  key={turn.assigned_date}
                  href={`/?date=${turn.assigned_date}`}
                  className="rounded-2xl bg-emerald-500/5 border border-emerald-500/25 p-4 flex items-center justify-between"
                >
                  <div>
                    <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                      {idx === 0 ? 'Siguiente' : 'En 2 vueltas'} •{' '}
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
                      {turn.formatted_date} • {turn.assigned_date}
                    </p>
                  </div>

                  <span className="text-xs font-semibold text-emerald-400 px-3 py-2 rounded-xl bg-emerald-500/10">
                    Leer →
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Historial personal */}
        {currentUser && (
          <section className="space-y-3">
            <h2 className="text-base font-bold text-white px-0.5">
              Historial de {currentUser.name}
            </h2>

            {(myPastAssignments || []).length === 0 && (
              <div className="rounded-2xl border border-dashed border-neutral-800 p-6 text-center text-xs text-neutral-400">
                Aún no tienes salmos anteriores registrados.
              </div>
            )}

            <div className="space-y-2.5">
              {(myPastAssignments || []).map((item: any) => {
                const ref = Array.isArray(item.reflection) ? item.reflection[0] : item.reflection;
                return (
                  <Link
                    key={item.id}
                    href={`/?date=${item.assigned_date}`}
                    className="block rounded-2xl bg-neutral-900/70 border border-neutral-800 p-4"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-bold text-white">Salmo {item.psalm_number}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-neutral-500">{item.assigned_date}</span>
                        <span
                          className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full ${
                            item.status === 'completed'
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-amber-500/10 text-amber-400'
                          }`}
                        >
                          {item.status === 'completed' ? 'Hecho' : 'Pendiente'}
                        </span>
                      </div>
                    </div>
                    {ref?.content ? (
                      <p className="text-sm text-neutral-400 line-clamp-2 leading-relaxed">
                        {ref.content}
                      </p>
                    ) : (
                      <p className="text-xs text-neutral-500 italic">
                        Toca para escribir tu reflexión de este día →
                      </p>
                    )}
                  </Link>
                );
              })}
            </div>
          </section>
        )}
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
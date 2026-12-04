'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ScheduleItem } from '@/lib/bible';
import { Member } from '@/types/devotional';

interface Props {
  schedule: ScheduleItem[];
  members: Member[];
  currentUser: Member | null;
  completedDates: string[];
}

type FilterMode = 'upcoming' | 'mine' | 'all';

export default function TurnosScheduleList({
  schedule,
  members,
  currentUser,
  completedDates,
}: Props) {
  const [filterMode, setFilterMode] = useState<FilterMode>('upcoming');
  const [highlightedMemberId, setHighlightedMemberId] = useState<string>(
    currentUser?.id ?? 'all'
  );

  const completedSet = useMemo(() => new Set(completedDates), [completedDates]);

  const activeHighlightId =
    highlightedMemberId === 'all' ? null : highlightedMemberId;

  const remainingSchedule = useMemo(
    () => schedule.filter((item) => !item.is_past),
    [schedule]
  );

  const myRemainingCount = useMemo(() => {
    if (!activeHighlightId) return 0;
    return remainingSchedule.filter((item) => item.member.id === activeHighlightId)
      .length;
  }, [remainingSchedule, activeHighlightId]);

  const filteredItems = useMemo(() => {
    if (filterMode === 'mine' && activeHighlightId) {
      return remainingSchedule.filter(
        (item) => item.member.id === activeHighlightId
      );
    }
    if (filterMode === 'all') {
      return schedule;
    }
    return remainingSchedule;
  }, [filterMode, activeHighlightId, remainingSchedule, schedule]);

  // Agrupar por mes para facilitar lectura rápida
  const groupedByMonth = useMemo(() => {
    const groups: { month: string; items: ScheduleItem[] }[] = [];
    for (const item of filteredItems) {
      const last = groups[groups.length - 1];
      if (!last || last.month !== item.month_label) {
        groups.push({ month: item.month_label, items: [item] });
      } else {
        last.items.push(item);
      }
    }
    return groups;
  }, [filteredItems]);

  const lastDayItem = schedule[schedule.length - 1];
  const highlightedMember = members.find((m) => m.id === activeHighlightId) || null;

  return (
    <div className="space-y-6">
      {/* Encabezado resumen del ciclo */}
      <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
              Ciclo #{schedule[0]?.cycle_number ?? 1} • Salmo 1 al 150
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
              Rol completo de turnos
            </h1>
            <p className="text-xs text-neutral-400 mt-1">
              El libro termina en el <strong className="text-neutral-200">Salmo 150</strong> el{' '}
              <span className="text-neutral-200 font-medium">
                {lastDayItem?.assigned_date}
              </span>{' '}
              ({remainingSchedule.length} días restantes).
            </p>
          </div>

          {highlightedMember && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3.5 py-2.5 text-right">
              <p className="text-[11px] text-emerald-300 font-medium">
                {highlightedMember.id === currentUser?.id
                  ? 'Tus turnos restantes'
                  : `Turnos de ${highlightedMember.name}`}
              </p>
              <p className="text-lg font-mono font-bold text-emerald-400">
                {myRemainingCount} {myRemainingCount === 1 ? 'salmo' : 'salmos'}
              </p>
            </div>
          )}
        </div>

        {/* Pestañas de vista */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-neutral-950 border border-neutral-800">
          <button
            type="button"
            onClick={() => setFilterMode('upcoming')}
            className={`min-h-9 py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              filterMode === 'upcoming'
                ? 'bg-neutral-800 text-emerald-400'
                : 'text-neutral-400'
            }`}
          >
            Próximos ({remainingSchedule.length})
          </button>

          <button
            type="button"
            disabled={!activeHighlightId}
            onClick={() => setFilterMode('mine')}
            className={`min-h-9 py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors disabled:opacity-40 ${
              filterMode === 'mine'
                ? 'bg-neutral-800 text-emerald-400'
                : 'text-neutral-400'
            }`}
          >
            {highlightedMember
              ? highlightedMember.id === currentUser?.id
                ? `Solo míos (${myRemainingCount})`
                : `${highlightedMember.name} (${myRemainingCount})`
              : 'Solo míos'}
          </button>

          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`min-h-9 py-2 px-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              filterMode === 'all'
                ? 'bg-neutral-800 text-emerald-400'
                : 'text-neutral-400'
            }`}
          >
            Todos ({schedule.length})
          </button>
        </div>

        {/* Selector de persona a alumbrar */}
        <div className="space-y-2">
          <p className="text-[11px] text-neutral-500">
            Resaltar turnos de:
          </p>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setHighlightedMemberId('all');
                if (filterMode === 'mine') setFilterMode('upcoming');
              }}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                highlightedMemberId === 'all'
                  ? 'bg-neutral-800 border-neutral-600 text-white'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-400'
              }`}
            >
              Ninguno
            </button>

            {members.map((m) => {
              const isSelected = highlightedMemberId === m.id;
              const isMe = currentUser?.id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setHighlightedMemberId(m.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300 font-semibold'
                      : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: m.avatar_color }}
                  />
                  <span>{isMe ? `${m.name} (Tú)` : m.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Listado agrupado por mes */}
      <div className="space-y-6">
        {groupedByMonth.map((group) => (
          <section key={group.month} className="space-y-2.5">
            <div className="sticky top-14 z-20 bg-neutral-950/95 backdrop-blur-sm py-2 px-1 flex items-center justify-between border-b border-neutral-900">
              <h2 className="text-xs font-mono uppercase tracking-wider text-neutral-400 capitalize">
                {group.month}
              </h2>
              <span className="text-[11px] font-mono text-neutral-600">
                {group.items.length} {group.items.length === 1 ? 'día' : 'días'}
              </span>
            </div>

            <div className="space-y-2">
              {group.items.map((item) => {
                const isHighlighted = activeHighlightId === item.member.id;
                const isMyRow = currentUser?.id === item.member.id;
                const isCompleted = completedSet.has(item.assigned_date);
                const isPsalm119 = item.psalm_number === 119;

                return (
                  <Link
                    key={item.assigned_date}
                    href={`/?date=${item.assigned_date}`}
                    className={`block rounded-2xl p-3.5 sm:p-4 border transition-colors ${
                      isHighlighted
                        ? 'bg-emerald-500/10 border-emerald-500/50 shadow-[0_0_25px_-10px_rgba(16,185,129,0.55)]'
                        : item.is_today
                        ? 'bg-neutral-900 border-emerald-500/35'
                        : item.is_past
                        ? 'bg-neutral-900/30 border-neutral-800/60 opacity-65'
                        : 'bg-neutral-900/70 border-neutral-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      {/* Izquierda: Salmo + Fecha */}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-base font-bold ${
                              isHighlighted ? 'text-white' : 'text-neutral-100'
                            }`}
                          >
                            Salmo {item.psalm_number}
                          </span>

                          {item.verseRange && (
                            <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30">
                              Parte {item.verseRange.part}/3 • {item.verseRange.label}
                            </span>
                          )}

                          {item.is_today && (
                            <span className="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded-full bg-emerald-500 text-neutral-950">
                              Hoy
                            </span>
                          )}

                          {isCompleted && (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                              ✓ Publicado
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-neutral-400 capitalize mt-1">
                          {item.date_label} • {item.assigned_date}
                          {isPsalm119 && (
                            <span className="text-neutral-500"> • Salmo largo dividido</span>
                          )}
                        </p>
                      </div>

                      {/* Derecha: Persona asignada */}
                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right">
                          <p
                            className={`text-sm font-bold ${
                              isHighlighted ? 'text-emerald-300' : 'text-neutral-200'
                            }`}
                          >
                            {item.member.name}
                          </p>
                          {isHighlighted && (
                            <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                              {isMyRow ? '★ Te toca' : '★ Seleccionado'}
                            </p>
                          )}
                        </div>

                        <span
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-neutral-950 shrink-0 ${
                            isHighlighted ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-neutral-950' : ''
                          }`}
                          style={{ backgroundColor: item.member.avatar_color }}
                        >
                          {item.member.name[0].toUpperCase()}
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';

export interface TurnoItem {
  id: string;
  psalm_number: number;
  assigned_date: string; // YYYY-MM-DD
  status: string;
  hasReflection: boolean;
  partLabel?: string;
  member: {
    id: string;
    name: string;
    avatar_color: string;
  };
}

export interface TurnoMember {
  id: string;
  name: string;
  avatar_color: string;
}

interface Props {
  assignments?: TurnoItem[];
  members?: TurnoMember[];
  currentUserId?: string | null;
  todayStr?: string;
}

const WEEKDAYS = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];
const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function getTodayTijuana(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function normalizeDateKey(raw: string): string {
  return String(raw ?? '').trim().slice(0, 10);
}

function parseYearMonth(dateStr: string): { year: number; month: number } {
  const clean = normalizeDateKey(dateStr);
  const [y, m] = clean.split('-').map(Number);
  if (!y || !m) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }
  return { year: y, month: m - 1 };
}

function formatFullSpanishDate(dateStr: string): string {
  const [year, month, day] = normalizeDateKey(dateStr).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function formatShortSpanishDate(dateStr: string): string {
  const [year, month, day] = normalizeDateKey(dateStr).split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(date);
}

export default function TurnosCalendarView({
  assignments = [],
  members = [],
  currentUserId = null,
  todayStr,
}: Props) {
  const resolvedToday = todayStr || getTodayTijuana();
  const safeAssignments = Array.isArray(assignments) ? assignments : [];
  const safeMembers = Array.isArray(members) ? members : [];

  const normalizedAssignments = useMemo(
    () =>
      safeAssignments.map((item) => ({
        ...item,
        assigned_date: normalizeDateKey(item.assigned_date),
      })),
    [safeAssignments]
  );

  const byDate = useMemo(() => {
    const map = new Map<string, TurnoItem>();
    for (const item of normalizedAssignments) {
      map.set(item.assigned_date, item);
    }
    return map;
  }, [normalizedAssignments]);

  const initialDate = useMemo(() => {
    if (byDate.has(resolvedToday)) return resolvedToday;
    const upcoming = normalizedAssignments.find(
      (a) => a.assigned_date >= resolvedToday
    );
    return (
      upcoming?.assigned_date ||
      normalizedAssignments[0]?.assigned_date ||
      resolvedToday
    );
  }, [normalizedAssignments, byDate, resolvedToday]);

  const initialYM = parseYearMonth(initialDate);

  const [viewMode, setViewMode] = useState<'calendar' | 'list'>('calendar');
  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [filterMemberId, setFilterMemberId] = useState<string>('all');

  const touchStartXRef = useRef<number | null>(null);

  const { minMonthKey, maxMonthKey } = useMemo(() => {
    if (normalizedAssignments.length === 0) {
      return { minMonthKey: '0000-00', maxMonthKey: '9999-12' };
    }
    return {
      minMonthKey: normalizedAssignments[0].assigned_date.slice(0, 7),
      maxMonthKey:
        normalizedAssignments[
          normalizedAssignments.length - 1
        ].assigned_date.slice(0, 7),
    };
  }, [normalizedAssignments]);

  const stats = useMemo(() => {
    const lastItem = normalizedAssignments[normalizedAssignments.length - 1];
    const remainingTotal = normalizedAssignments.filter(
      (a) => a.assigned_date >= resolvedToday
    ).length;
    const myRemaining = currentUserId
      ? normalizedAssignments.filter(
          (a) =>
            a.member.id === currentUserId &&
            a.assigned_date >= resolvedToday &&
            !a.hasReflection
        ).length
      : 0;
    const nextMyTurn = currentUserId
      ? normalizedAssignments.find(
          (a) =>
            a.member.id === currentUserId &&
            a.assigned_date >= resolvedToday &&
            !a.hasReflection
        ) ?? null
      : null;

    return {
      endDate: lastItem?.assigned_date ?? '',
      lastPsalm: lastItem?.psalm_number ?? 150,
      remainingTotal,
      myRemaining,
      nextMyTurn,
    };
  }, [normalizedAssignments, currentUserId, resolvedToday]);

  const currentMonthKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const canGoPrev = currentMonthKey > minMonthKey;
  const canGoNext = currentMonthKey < maxMonthKey;

  const goToDate = (dateStr: string) => {
    const { year, month } = parseYearMonth(dateStr);
    setViewYear(year);
    setViewMonth(month);
    setSelectedDate(dateStr);
  };

  const handlePrevMonth = () => {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (!canGoNext) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    touchStartXRef.current = null;

    if (Math.abs(deltaX) < 55) return;
    if (deltaX > 0 && canGoPrev) {
      handlePrevMonth();
    } else if (deltaX < 0 && canGoNext) {
      handleNextMonth();
    }
  };

  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const calendarCells: (number | null)[] = [
    ...Array.from({ length: firstDayOfWeek }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const monthAssignments = useMemo(
    () =>
      normalizedAssignments.filter((a) =>
        a.assigned_date.startsWith(currentMonthKey)
      ),
    [normalizedAssignments, currentMonthKey]
  );

  const selectedMemberFilter = useMemo(
    () => safeMembers.find((m) => m.id === filterMemberId) ?? null,
    [safeMembers, filterMemberId]
  );

  const filteredMonthCount =
    filterMemberId === 'all'
      ? monthAssignments.length
      : monthAssignments.filter((a) => a.member.id === filterMemberId).length;

  const selectedTurn = byDate.get(selectedDate) ?? null;

  const filteredListAssignments = useMemo(() => {
    return filterMemberId === 'all'
      ? normalizedAssignments
      : normalizedAssignments.filter((a) => a.member.id === filterMemberId);
  }, [normalizedAssignments, filterMemberId]);

  const groupedByMonth = useMemo(() => {
    const groups = new Map<string, TurnoItem[]>();
    for (const item of filteredListAssignments) {
      const key = item.assigned_date.slice(0, 7);
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [filteredListAssignments]);

  const hasMemberFilter = filterMemberId !== 'all';

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-neutral-950 px-3 sm:px-6 py-5 md:py-8 pb-28 md:pb-12">
      <div className="max-w-3xl mx-auto space-y-4">
        {/* 1. ENCABEZADO DEL CICLO */}
        <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
              Salmo 1 al {stats.lastPsalm}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
              Rol de turnos
            </h1>
            {stats.endDate && (
              <p className="text-xs text-neutral-400 mt-1">
                Termina el{' '}
                <span className="text-neutral-200 font-medium">
                  {stats.endDate}
                </span>{' '}
                ({stats.remainingTotal} días restantes)
              </p>
            )}
          </div>

          {currentUserId && (
            <div className="flex sm:flex-col items-center sm:items-end justify-between rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 shrink-0">
              <span className="text-[11px] text-emerald-300/80">
                Tus turnos restantes
              </span>
              <span className="text-base sm:text-lg font-mono font-bold text-emerald-400">
                {stats.myRemaining}{' '}
                {stats.myRemaining === 1 ? 'salmo' : 'salmos'}
              </span>
            </div>
          )}
        </section>

        {/* 2. CONTROLES RÁPIDOS */}
        <section className="flex flex-wrap items-center justify-between gap-2">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-neutral-900 border border-neutral-800 gap-1">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'calendar'
                  ? 'bg-neutral-800 text-emerald-400'
                  : 'text-neutral-400'
              }`}
            >
              Calendario
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'list'
                  ? 'bg-neutral-800 text-emerald-400'
                  : 'text-neutral-400'
              }`}
            >
              Lista
            </button>
          </div>

          <div className="flex items-center gap-2">
            {byDate.has(resolvedToday) && (
              <button
                type="button"
                onClick={() => goToDate(resolvedToday)}
                className="px-3 py-2 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-emerald-500/40 text-xs font-semibold text-neutral-200 cursor-pointer"
              >
                Hoy
              </button>
            )}

            {stats.nextMyTurn && (
              <button
                type="button"
                onClick={() => goToDate(stats.nextMyTurn!.assigned_date)}
                className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-300 cursor-pointer"
              >
                Mi próximo (S.{stats.nextMyTurn.psalm_number})
              </button>
            )}
          </div>
        </section>

        {/* 3. FILTRO POR INTEGRANTE */}
        {safeMembers.length > 0 && (
          <section className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <p className="text-[11px] text-neutral-400">
                Resaltar turnos de:
              </p>
              {hasMemberFilter && (
                <button
                  type="button"
                  onClick={() => setFilterMemberId('all')}
                  className="text-[11px] text-emerald-400 hover:underline cursor-pointer"
                >
                  Mostrar todos
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setFilterMemberId('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border shrink-0 cursor-pointer transition-all ${
                  filterMemberId === 'all'
                    ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-300'
                    : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Todos
              </button>

              {safeMembers.map((m) => {
                const active = filterMemberId === m.id;
                const dimmedPill = hasMemberFilter && !active;
                const isMe = m.id === currentUserId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setFilterMemberId((prev) => (prev === m.id ? 'all' : m.id))
                    }
                    style={
                      active
                        ? {
                            backgroundColor: `${m.avatar_color}26`,
                            borderColor: m.avatar_color,
                          }
                        : undefined
                    }
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-2 shrink-0 cursor-pointer transition-all ${
                      active
                        ? 'text-white shadow-sm'
                        : dimmedPill
                        ? 'bg-neutral-900/60 border-neutral-800/80 text-neutral-500'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-300'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: m.avatar_color }}
                    />
                    <span>{isMe ? `${m.name} (Tú)` : m.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {viewMode === 'calendar' ? (
          <>
            {/* 4. CUADRÍCULA DE CALENDARIO MENSUAL */}
            <section
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className="rounded-2xl bg-neutral-900 border border-neutral-800 p-2.5 sm:p-5 space-y-3 select-none"
            >
              <div className="flex items-center justify-between gap-2 pb-1">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  disabled={!canGoPrev}
                  aria-label="Mes anterior"
                  className="w-10 h-10 rounded-xl bg-neutral-950 border border-neutral-800 text-neutral-200 font-bold flex items-center justify-center disabled:opacity-30 cursor-pointer active:scale-95"
                >
                  ←
                </button>

                <div className="text-center">
                  <h2 className="text-base sm:text-lg font-bold text-white">
                    {MONTHS_ES[viewMonth]} {viewYear}
                  </h2>
                  <p className="text-[11px] text-neutral-400">
                    {monthAssignments.length}{' '}
                    {monthAssignments.length === 1 ? 'turno' : 'turnos'} en el
                    mes
                    {selectedMemberFilter
                      ? ` • ${filteredMonthCount} de ${selectedMemberFilter.name}`
                      : ''}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleNextMonth}
                  disabled={!canGoNext}
                  aria-label="Mes siguiente"
                  className="w-10 h-10 rounded-xl bg-neutral-950 border border-neutral-800 text-neutral-200 font-bold flex items-center justify-center disabled:opacity-30 cursor-pointer active:scale-95"
                >
                  →
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAYS.map((day) => (
                  <div
                    key={day}
                    className="text-[11px] font-mono font-semibold text-neutral-400 py-1"
                  >
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {calendarCells.map((dayNum, idx) => {
                  if (!dayNum) {
                    return (
                      <div
                        key={`blank-${idx}`}
                        className="min-h-[66px] sm:min-h-[76px]"
                      />
                    );
                  }

                  const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(
                    2,
                    '0'
                  )}-${String(dayNum).padStart(2, '0')}`;
                  const turn = byDate.get(dateStr);
                  const isToday = dateStr === resolvedToday;

                  if (!turn) {
                    return (
                      <div
                        key={dateStr}
                        className={`min-h-[66px] sm:min-h-[76px] rounded-xl border p-1 sm:p-1.5 flex flex-col items-center justify-between bg-neutral-950/70 transition-opacity ${
                          isToday
                            ? 'border-emerald-500/60'
                            : 'border-neutral-800/80'
                        } ${hasMemberFilter ? 'opacity-25' : 'opacity-100'}`}
                      >
                        <div className="w-full flex items-center justify-start px-0.5 leading-none">
                          <span
                            className={`text-[11px] font-bold ${
                              isToday ? 'text-emerald-400' : 'text-neutral-300'
                            }`}
                          >
                            {dayNum}
                          </span>
                        </div>

                        <span className="text-[10px] font-mono text-neutral-500">
                          —
                        </span>

                        <span className="text-[9px] text-neutral-500 leading-none">
                          Sin turno
                        </span>
                      </div>
                    );
                  }

                  const isSelected = dateStr === selectedDate;
                  const isMyTurn = turn.member.id === currentUserId;
                  const isHighlighted =
                    hasMemberFilter && turn.member.id === filterMemberId;
                  const isDimmed =
                    hasMemberFilter && turn.member.id !== filterMemberId;

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => setSelectedDate(dateStr)}
                      style={
                        isHighlighted
                          ? {
                              backgroundColor: `${turn.member.avatar_color}24`,
                              borderColor: turn.member.avatar_color,
                              boxShadow: isSelected
                                ? '0 0 0 2px #10b981'
                                : `0 0 0 1px ${turn.member.avatar_color}66`,
                            }
                          : isSelected
                          ? {
                              borderColor: '#10b981',
                            }
                          : undefined
                      }
                      className={`min-h-[66px] sm:min-h-[76px] rounded-xl border p-1 sm:p-1.5 flex flex-col items-center justify-between transition-all duration-200 cursor-pointer active:scale-95 ${
                        isHighlighted
                          ? 'scale-[1.02] z-10'
                          : isSelected
                          ? 'bg-emerald-500/15 ring-1 ring-emerald-400 shadow-sm'
                          : isToday
                          ? 'bg-neutral-950 border-emerald-500/60'
                          : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                      } ${isDimmed ? 'opacity-25 grayscale' : 'opacity-100'}`}
                    >
                      <div className="w-full flex items-center justify-between px-0.5 leading-none">
                        <span
                          className={`text-[11px] font-bold ${
                            isToday
                              ? 'text-emerald-400'
                              : isSelected || isHighlighted
                              ? 'text-white'
                              : 'text-neutral-200'
                          }`}
                        >
                          {dayNum}
                        </span>

                        {turn.hasReflection ? (
                          <span
                            title="Publicado"
                            className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                          />
                        ) : isMyTurn ? (
                          <span
                            title="Tu turno"
                            className="w-1.5 h-1.5 rounded-full bg-amber-400"
                          />
                        ) : null}
                      </div>

                      <span className="text-[11px] sm:text-xs font-mono font-extrabold text-white leading-none">
                        S.{turn.psalm_number}
                      </span>

                      <span
                        style={{
                          backgroundColor: isHighlighted
                            ? `${turn.member.avatar_color}45`
                            : `${turn.member.avatar_color}29`,
                          color: isHighlighted
                            ? '#ffffff'
                            : turn.member.avatar_color,
                        }}
                        className="w-full px-1 py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold leading-none truncate text-center"
                      >
                        {turn.member.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-800 text-[11px] text-neutral-400">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span>Publicado</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span>Tu turno</span>
                  </span>
                </div>
                <span>Toca un día para ver detalle</span>
              </div>
            </section>

            {/* 5. TARJETA DE DETALLE DEL DÍA SELECCIONADO */}
            {selectedTurn ? (
              <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold text-neutral-950 shrink-0"
                    style={{ backgroundColor: selectedTurn.member.avatar_color }}
                  >
                    {selectedTurn.member.name[0].toUpperCase()}
                  </span>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-white">
                        Salmo {selectedTurn.psalm_number}
                      </h3>

                      {selectedTurn.partLabel && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          {selectedTurn.partLabel}
                        </span>
                      )}

                      {selectedTurn.assigned_date === resolvedToday && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500 text-neutral-950">
                          HOY
                        </span>
                      )}

                      {selectedTurn.member.id === currentUserId && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          TE TOCA
                        </span>
                      )}

                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                          selectedTurn.hasReflection
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : 'bg-neutral-950 text-neutral-400 border border-neutral-800'
                        }`}
                      >
                        {selectedTurn.hasReflection ? 'Publicado' : 'Pendiente'}
                      </span>
                    </div>

                    <p className="text-xs text-neutral-300 font-medium mt-0.5">
                      Le toca a{' '}
                      <span className="font-bold text-white">
                        {selectedTurn.member.name}
                      </span>
                    </p>
                    <p className="text-xs text-neutral-400 capitalize">
                      {formatFullSpanishDate(selectedTurn.assigned_date)}
                    </p>
                  </div>
                </div>

                <Link
                  href={`/?date=${selectedTurn.assigned_date}`}
                  className="min-h-11 px-4 py-2.5 rounded-xl bg-emerald-500 text-neutral-950 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shrink-0 active:scale-[0.98] transition-transform"
                >
                  <span>
                    {selectedTurn.member.id === currentUserId &&
                    !selectedTurn.hasReflection
                      ? 'Escribir mi reflexión'
                      : `Abrir Salmo ${selectedTurn.psalm_number}`}
                  </span>
                  <span>→</span>
                </Link>
              </section>
            ) : (
              <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 text-center text-xs text-neutral-400">
                No hay turno asignado para el{' '}
                <span className="text-neutral-200 font-semibold capitalize">
                  {formatFullSpanishDate(selectedDate)}
                </span>
                .
              </section>
            )}
          </>
        ) : (
          /* VISTA DE LISTA COMPACTA */
          <section className="space-y-5">
            {groupedByMonth.map(([monthKey, items]) => {
              const { year, month } = parseYearMonth(`${monthKey}-01`);
              return (
                <div key={monthKey} className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                      {MONTHS_ES[month]} de {year}
                    </h2>
                    <span className="text-xs font-mono text-neutral-500">
                      {items.length} {items.length === 1 ? 'día' : 'días'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {items.map((item) => {
                      const isToday = item.assigned_date === resolvedToday;
                      const isMe = item.member.id === currentUserId;
                      return (
                        <Link
                          key={item.id}
                          href={`/?date=${item.assigned_date}`}
                          className={`rounded-2xl border px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                            isToday
                              ? 'bg-emerald-500/10 border-emerald-500/50'
                              : 'bg-neutral-900 border-neutral-800 hover:border-neutral-700'
                          }`}
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-bold text-white">
                                Salmo {item.psalm_number}
                              </span>
                              {item.partLabel && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                  {item.partLabel}
                                </span>
                              )}
                              {isToday && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500 text-neutral-950">
                                  HOY
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-neutral-400 capitalize mt-0.5">
                              {formatShortSpanishDate(item.assigned_date)} •{' '}
                              {item.assigned_date}
                              {item.partLabel ? ' • Salmo Largo Dividido' : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <div className="text-right">
                              <p className="text-sm font-bold text-white">
                                {item.member.name}
                              </p>
                              {isMe && (
                                <p className="text-[10px] font-mono text-emerald-400">
                                  • TE TOCA
                                </p>
                              )}
                            </div>
                            <span
                              className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-neutral-950 shrink-0"
                              style={{ backgroundColor: item.member.avatar_color }}
                            >
                              {item.member.name[0].toUpperCase()}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
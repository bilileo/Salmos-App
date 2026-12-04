'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Member } from '@/types/devotional';
import { logoutAction } from '@/app/actions';
import ProfileGate from './ProfileGate';

export interface DayOption {
  assigned_date: string;
  psalm_number: number;
  member_name: string;
  label: string;
}

interface Props {
  currentUser: Member | null;
  members: Member[];
  dayOptions?: DayOption[];
  selectedDate?: string;
}

export default function Navbar({
  currentUser,
  members,
  dayOptions = [],
  selectedDate,
}: Props) {
  const router = useRouter();
  const [gateOpen, setGateOpen] = useState(!currentUser);
  const [isPending, startTransition] = useTransition();

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction();
      setGateOpen(true);
    });
  };

  const handleDayChange = (dateValue: string) => {
    if (!dateValue) return;
    router.push(`/?date=${dateValue}`);
  };

  return (
    <>
      <header className="h-16 border-b border-neutral-800 bg-neutral-950 sticky top-0 z-40 px-3 sm:px-8 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-5 min-w-0">
          <Link
            href="/"
            className="font-bold tracking-tight text-white flex items-center gap-2 py-2 shrink-0"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="hidden xs:inline sm:inline">
              Salmos<span className="text-neutral-500 font-normal">Diarios</span>
            </span>
          </Link>

          <nav className="flex items-center gap-1 text-xs sm:text-sm shrink-0">
            <Link
              href="/"
              className="px-2.5 py-2 rounded-xl text-neutral-200 cursor-pointer"
            >
              Hoy
            </Link>
            <Link
              href="/mis-salmos"
              className="px-2.5 py-2 rounded-xl text-neutral-400 cursor-pointer"
            >
              Mis Salmos
            </Link>
          </nav>

          {/* Selector de días anteriores */}
          {dayOptions.length > 0 && (
            <select
              aria-label="Seleccionar día anterior"
              value={selectedDate || dayOptions[0]?.assigned_date || ''}
              onChange={(e) => handleDayChange(e.target.value)}
              className="max-w-[145px] sm:max-w-[210px] min-h-9 rounded-xl bg-neutral-900 border border-neutral-800 px-2.5 py-1.5 text-base sm:text-xs text-neutral-200 focus:outline-none focus:border-emerald-500 truncate cursor-pointer"
            >
              {dayOptions.map((d) => (
                <option key={d.assigned_date} value={d.assigned_date}>
                  {d.label} • Salmo {d.psalm_number} ({d.member_name})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center shrink-0">
          {currentUser ? (
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-2 px-1.5 py-1.5">
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-neutral-950 shrink-0"
                  style={{ backgroundColor: currentUser.avatar_color }}
                >
                  {currentUser.name[0].toUpperCase()}
                </span>
                <span className="text-sm font-medium text-neutral-200 hidden md:inline">
                  {currentUser.name}
                </span>
              </div>
              <button
                type="button"
                disabled={isPending}
                onClick={handleLogout}
                className="min-h-9 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-medium text-neutral-300 cursor-pointer disabled:opacity-50"
              >
                {isPending ? '...' : 'Cambiar'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setGateOpen(true)}
              className="min-h-9 text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-500 text-neutral-950 cursor-pointer"
            >
              ¿Quién eres?
            </button>
          )}
        </div>
      </header>

      <ProfileGate
        members={members}
        isOpen={gateOpen}
        onClose={() => setGateOpen(false)}
      />
    </>
  );
}
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Member } from '@/types/devotional';
import { applyThemeToDocument, getUserPreferences } from '@/lib/preferences';
import ProfileGate from './ProfileGate';
import AccountSettingsModal from './AccountSettingsModal';
import BrowserPushPrompt from './BrowserPushPrompt';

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
  const pathname = usePathname();

  const [gateOpen, setGateOpen] = useState(!currentUser);
  const [accountOpen, setAccountOpen] = useState(false);

  // Aplica el tema elegido por el usuario al cargar cualquier página
  useEffect(() => {
    const prefs = getUserPreferences();
    applyThemeToDocument(prefs.theme);
  }, []);

  useEffect(() => {
    const handleOpenAccount = () => {
      if (currentUser) {
        setAccountOpen(true);
      } else {
        setGateOpen(true);
      }
    };
    window.addEventListener('open-account-sheet', handleOpenAccount);
    return () => window.removeEventListener('open-account-sheet', handleOpenAccount);
  }, [currentUser]);

  const handleDayChange = (dateValue: string) => {
    if (!dateValue) return;
    router.push(`/?date=${dateValue}`);
  };

  const isHoy = pathname === '/';
  const isTurnos = pathname === '/turnos';
  const isMisSalmos = pathname === '/mis-salmos';
  const isArbol = pathname === '/arbol';

  return (
    <>
      {/* ENCABEZADO SUPERIOR */}
      <header className="h-14 md:h-16 border-b border-neutral-800 bg-neutral-950 sticky top-0 z-40 px-3 sm:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-4 lg:gap-6 shrink-0">
          <Link
            href="/"
            className="flex items-center gap-2 py-1.5"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="flex flex-col leading-none">
              <span className="font-bold tracking-tight text-white leading-tight whitespace-nowrap">
                Salmos<span className="text-neutral-500 font-normal">LGC</span>
              </span>
              <span className="text-[9px] font-normal tracking-wide text-neutral-500 leading-none mt-0.5 whitespace-nowrap">
                Made by bili
              </span>
            </span>
          </Link>

          {/* Enlaces en escritorio */}
          <nav className="hidden md:flex items-center gap-1 lg:gap-1.5 text-sm">
            <Link
              href="/"
              className={`px-3 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${
                isHoy
                  ? 'bg-neutral-900 text-emerald-400'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Hoy
            </Link>
            <Link
              href="/mis-salmos"
              className={`px-3 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${
                isMisSalmos
                  ? 'bg-neutral-900 text-emerald-400'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Mis Salmos
            </Link>
            <Link
              href="/turnos"
              className={`px-3 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${
                isTurnos
                  ? 'bg-neutral-900 text-emerald-400'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Turnos
            </Link>
            <Link
              href="/arbol"
              className={`px-3 py-2 rounded-xl font-medium whitespace-nowrap transition-colors ${
                isArbol
                  ? 'bg-neutral-900 text-emerald-400'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Mi Árbol
            </Link>
          </nav>
        </div>

        {/* Selector de días */}
        <div className="flex items-center gap-3 flex-1 md:flex-initial justify-end min-w-0">
          {dayOptions.length > 0 && (
            <select
              aria-label="Seleccionar día"
              value={selectedDate || dayOptions[0]?.assigned_date || ''}
              onChange={(e) => handleDayChange(e.target.value)}
              className="w-full max-w-[230px] md:max-w-[210px] lg:max-w-[250px] min-h-9 rounded-xl bg-neutral-900 border border-neutral-800 px-3 py-1.5 text-base md:text-xs text-neutral-200 focus:outline-none focus:border-emerald-500 truncate cursor-pointer"
            >
              {dayOptions.map((d) => (
                <option key={d.assigned_date} value={d.assigned_date}>
                  {d.label} • Salmo {d.psalm_number} ({d.member_name})
                </option>
              ))}
            </select>
          )}

          {/* Perfil en escritorio */}
          <div className="hidden md:flex items-center">
            {currentUser ? (
              <button
                type="button"
                onClick={() => setAccountOpen(true)}
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-neutral-700 cursor-pointer shrink-0"
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-neutral-950 shrink-0"
                  style={{ backgroundColor: currentUser.avatar_color }}
                >
                  {currentUser.name[0].toUpperCase()}
                </span>
                <span className="text-xs font-semibold text-neutral-200">
                  {currentUser.name}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setGateOpen(true)}
                className="min-h-9 text-xs font-bold px-3.5 py-2 rounded-xl bg-emerald-500 text-neutral-950 cursor-pointer shrink-0 whitespace-nowrap"
              >
                ¿Quién eres?
              </button>
            )}
          </div>
        </div>
      </header>

      {/* BANNER Y POPUP NATIVO DE NOTIFICACIONES DEL NAVEGADOR */}
      <BrowserPushPrompt currentUser={currentUser} />

      {/* BARRA DE NAVEGACIÓN INFERIOR EN CELULAR */}
      <nav
        aria-label="Navegación principal móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-neutral-950/95 backdrop-blur-md border-t border-neutral-800 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          <Link
            href="/"
            className={`min-h-12 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-semibold whitespace-nowrap ${
              isHoy ? 'text-emerald-400 bg-emerald-500/10' : 'text-neutral-400'
            }`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
            <span>Hoy</span>
          </Link>

          <Link
            href="/mis-salmos"
            className={`min-h-12 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-semibold whitespace-nowrap ${
              isMisSalmos ? 'text-emerald-400 bg-emerald-500/10' : 'text-neutral-400'
            }`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
            </svg>
            <span>Mis Salmos</span>
          </Link>

          <Link
            href="/turnos"
            className={`min-h-12 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-semibold whitespace-nowrap ${
              isTurnos ? 'text-emerald-400 bg-emerald-500/10' : 'text-neutral-400'
            }`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <span>Turnos</span>
          </Link>

          <Link
            href="/arbol"
            className={`min-h-12 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-semibold whitespace-nowrap ${
              isArbol ? 'text-emerald-400 bg-emerald-500/10' : 'text-neutral-400'
            }`}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 14C8.2 14 5.5 11.8 5.5 8.8C5.5 6.6 7 4.9 9 4.5C9.6 3.2 10.7 2.5 12 2.5C13.3 2.5 14.4 3.2 15 4.5C17 4.9 18.5 6.6 18.5 8.8C18.5 11.8 15.8 14 12 14ZM12 14v7m-4 0h8"
              />
            </svg>
            <span>Mi Árbol</span>
          </Link>

          <button
            type="button"
            onClick={() => (currentUser ? setAccountOpen(true) : setGateOpen(true))}
            className={`min-h-12 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-semibold cursor-pointer ${
              accountOpen ? 'text-emerald-400 bg-emerald-500/10' : 'text-neutral-400'
            }`}
          >
            {currentUser ? (
              <>
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-neutral-950"
                  style={{ backgroundColor: currentUser.avatar_color }}
                >
                  {currentUser.name[0].toUpperCase()}
                </span>
                <span className="truncate max-w-[60px] text-neutral-200">
                  {currentUser.name}
                </span>
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
                <span className="text-emerald-400">Entrar</span>
              </>
            )}
          </button>
        </div>
      </nav>

      {/* MODAL DE CUENTA Y CONFIGURACIÓN */}
      {currentUser && (
        <AccountSettingsModal
          currentUser={currentUser}
          isOpen={accountOpen}
          onClose={() => setAccountOpen(false)}
          onSwitchUser={() => {
            setAccountOpen(false);
            setGateOpen(true);
          }}
        />
      )}

      <ProfileGate
        members={members}
        isOpen={gateOpen}
        onClose={() => setGateOpen(false)}
      />
    </>
  );
}
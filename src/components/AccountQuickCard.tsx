'use client';

import { Member } from '@/types/devotional';

interface Props {
  currentUser: Member | null;
  completedCount: number;
}

export default function AccountQuickCard({ currentUser, completedCount }: Props) {
  const openAccountMenu = () => {
    window.dispatchEvent(new Event('open-account-sheet'));
  };

  if (!currentUser) {
    return (
      <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-5 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-white">Modo lectura</h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Elige tu nombre para ver tus próximos turnos y reflexiones.
          </p>
        </div>
        <button
          type="button"
          onClick={openAccountMenu}
          className="min-h-11 px-4 py-2.5 rounded-xl bg-emerald-500 text-neutral-950 text-xs font-bold shrink-0 cursor-pointer"
        >
          Elegir mi perfil
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3.5 min-w-0">
        <span
          className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold text-neutral-950 shrink-0"
          style={{ backgroundColor: currentUser.avatar_color }}
        >
          {currentUser.name[0].toUpperCase()}
        </span>
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-white truncate">
            {currentUser.name}
          </h1>
          <p className="text-xs text-neutral-400">
            {completedCount === 1
              ? '1 salmo compartido'
              : `${completedCount} salmos compartidos`}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={openAccountMenu}
        className="min-h-10 px-3.5 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-semibold text-neutral-300 shrink-0 cursor-pointer"
      >
        Cambiar usuario
      </button>
    </section>
  );
}
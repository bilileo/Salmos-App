
'use client';

import { useState } from 'react';
import { Member } from '@/types/devotional';
import { loginOrRegisterPin } from '@/app/actions';

interface Props {
  members: Member[];
  isOpen: boolean;
  onClose?: () => void;
}

export default function ProfileGate({ members, isOpen, onClose }: Props) {
  const [selected, setSelected] = useState<Member | null>(null);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setLoading(true);
    setError('');

    const res = await loginOrRegisterPin(selected.id, pin);
    setLoading(false);

    if (res?.error) {
      setError(res.error);
      setPin('');
    } else {
      setSelected(null);
      setPin('');
      onClose?.();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-neutral-900 border-t sm:border border-neutral-800 p-6 pb-8 sm:pb-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        {!selected ? (
          <>
            <div className="w-10 h-1 rounded-full bg-neutral-700 mx-auto mb-4 sm:hidden" />

            <div className="flex items-center justify-between mb-1.5">
              <h2 className="text-xl font-bold text-white">¿Quién eres?</h2>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-9 text-xs px-3 py-1.5 rounded-lg bg-neutral-800 text-neutral-300 cursor-pointer"
                >
                  Solo leer
                </button>
              )}
            </div>
            <p className="text-xs text-neutral-400 mb-5">
              Toca tu nombre para marcar tus salmos y publicar. Tu sesión quedará guardada en tu celular.
            </p>

            <div className="grid grid-cols-2 gap-2.5">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelected(m);
                    setError('');
                    setPin('');
                  }}
                  className="flex items-center gap-3 p-3.5 min-h-14 rounded-2xl bg-neutral-950 border border-neutral-800 active:border-emerald-500 text-left cursor-pointer"
                >
                  <span
                    className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-neutral-950 shrink-0"
                    style={{ backgroundColor: m.avatar_color }}
                  >
                    {m.name[0].toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-neutral-100 text-sm truncate">
                      {m.name}
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      {m.has_pin ? 'Con PIN' : 'Nuevo PIN'}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-4">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="min-h-9 text-xs py-1.5 px-2 -ml-2 text-neutral-400 cursor-pointer"
            >
              ← Cambiar persona
            </button>

            <div className="flex items-center gap-3">
              <span
                className="w-11 h-11 rounded-full flex items-center justify-center font-bold text-neutral-950 shrink-0"
                style={{ backgroundColor: selected.avatar_color }}
              >
                {selected.name[0].toUpperCase()}
              </span>
              <div>
                <h3 className="text-lg font-bold text-white">Hola, {selected.name}</h3>
                <p className="text-xs text-neutral-400">
                  {selected.has_pin
                    ? 'Escribe tu PIN de 4 dígitos.'
                    : 'Primera vez: inventa un PIN de 4 números.'}
                </p>
              </div>
            </div>

            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="w-full text-center tracking-[0.75em] text-2xl font-mono py-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 text-white focus:outline-none focus:border-emerald-500"
            />

            {error && <p className="text-xs text-red-400 text-center">{error}</p>}

            <button
              type="submit"
              disabled={pin.length !== 4 || loading}
              className="w-full min-h-12 py-3.5 rounded-2xl bg-emerald-500 disabled:opacity-40 text-neutral-950 text-base font-bold cursor-pointer"
            >
              {loading
                ? 'Verificando...'
                : selected.has_pin
                ? `Entrar como ${selected.name}`
                : 'Guardar PIN y entrar'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
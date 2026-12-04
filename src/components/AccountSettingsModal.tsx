'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Member } from '@/types/devotional';
import { BIBLE_VERSIONS, BibleVersion } from '@/lib/bible';
import {
  getUserPreferences,
  ReadingTheme,
  saveUserPreferences,
} from '@/lib/preferences';
import { logoutAction, updateProfileSettingsAction } from '@/app/actions';

interface Props {
  currentUser: Member;
  isOpen: boolean;
  onClose: () => void;
  onSwitchUser: () => void;
}

const AVATAR_COLORS = [
  { hex: '#10b981', name: 'Esmeralda' },
  { hex: '#06b6d4', name: 'Cian' },
  { hex: '#3b82f6', name: 'Azul' },
  { hex: '#6366f1', name: 'Índigo' },
  { hex: '#8b5cf6', name: 'Violeta' },
  { hex: '#ec4899', name: 'Rosa' },
  { hex: '#f43f5e', name: 'Coral' },
  { hex: '#f97316', name: 'Naranja' },
  { hex: '#eab308', name: 'Ámbar' },
  { hex: '#84cc16', name: 'Lima' },
];

const THEME_OPTIONS: { id: ReadingTheme; label: string; desc: string; swatch: string }[] = [
  { id: 'light', label: 'Claro', desc: 'Día / Blanco', swatch: '#ffffff' },
  { id: 'dark', label: 'Oscuro', desc: 'Estándar', swatch: '#0a0a0a' },
  { id: 'warm', label: 'Noche Cálida', desc: 'Sepia suave', swatch: '#1f1b17' },
  { id: 'oled', label: 'Negro OLED', desc: 'Contraste puro', swatch: '#000000' },
];

export default function AccountSettingsModal({
  currentUser,
  isOpen,
  onClose,
  onSwitchUser,
}: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'account' | 'settings'>('account');
  const [isPending, startTransition] = useTransition();

  // Estado de perfil (Supabase)
  const [name, setName] = useState(currentUser.name);
  const [avatarColor, setAvatarColor] = useState(currentUser.avatar_color);
  const [showPinEditor, setShowPinEditor] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [removePin, setRemovePin] = useState(false);

  // Estado de estilo y lectura (Dispositivo)
  const [theme, setTheme] = useState<ReadingTheme>('dark');
  const [fontIdx, setFontIdx] = useState(1);
  const [defaultVersion, setDefaultVersion] = useState<BibleVersion>('RV1960');

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(currentUser.name);
    setAvatarColor(currentUser.avatar_color);
    setShowPinEditor(false);
    setCurrentPin('');
    setNewPin('');
    setRemovePin(false);
    setFeedback(null);

    const prefs = getUserPreferences();
    setTheme(prefs.theme);
    setFontIdx(prefs.fontIdx);
    setDefaultVersion(prefs.defaultVersion);
  }, [isOpen, currentUser]);

  if (!isOpen) return null;

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    saveUserPreferences({
      theme,
      fontIdx,
      defaultVersion,
    });

    startTransition(async () => {
      const res = await updateProfileSettingsAction({
        name,
        avatarColor,
        currentPin: showPinEditor ? currentPin : undefined,
        newPin: showPinEditor && !removePin ? newPin : undefined,
        removePin: showPinEditor && removePin,
      });

      if (res?.error) {
        setFeedback({ type: 'error', text: res.error });
        return;
      }

      setFeedback({ type: 'success', text: '¡Cambios guardados correctamente!' });
      setCurrentPin('');
      setNewPin('');
      setShowPinEditor(false);
      router.refresh();
    });
  };

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction();
      onSwitchUser();
    });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 flex items-end md:items-center justify-center md:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl md:rounded-2xl bg-neutral-900 border-t md:border border-neutral-800 p-5 sm:p-6 pb-8 md:pb-6 space-y-5 shadow-2xl"
      >
        <div className="w-10 h-1 rounded-full bg-neutral-700 mx-auto md:hidden" />

        {/* Cabecera con vista previa en vivo */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <span
              className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold text-neutral-950 shrink-0 transition-colors"
              style={{ backgroundColor: avatarColor }}
            >
              {(name.trim()[0] || currentUser.name[0]).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-white truncate">
                {name.trim() || currentUser.name}
              </h3>
              <p className="text-xs text-neutral-400">
                {currentUser.has_pin ? 'Cuenta Protegida con código' : 'Sin código PIN'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="w-9 h-9 rounded-full bg-neutral-950 border border-neutral-800 text-neutral-400 text-sm flex items-center justify-center cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Selector de pestaña: Mi Cuenta / Configuración */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-neutral-950 border border-neutral-800 gap-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('account');
              setFeedback(null);
            }}
            className={`min-h-10 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              activeTab === 'account'
                ? 'bg-neutral-800 text-emerald-400'
                : 'text-neutral-400'
            }`}
          >
            Mi Cuenta
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('settings');
              setFeedback(null);
            }}
            className={`min-h-10 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              activeTab === 'settings'
                ? 'bg-neutral-800 text-emerald-400'
                : 'text-neutral-400'
            }`}
          >
            Configuración
          </button>
        </div>

        {activeTab === 'account' ? (
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="w-full min-h-12 px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-sm font-semibold text-emerald-300 flex items-center justify-between cursor-pointer"
            >
              <span>Editar nombre, código o estilo</span>
              <span>→</span>
            </button>

            <Link
              href="/turnos"
              onClick={onClose}
              className="w-full min-h-12 px-4 py-3 rounded-2xl bg-neutral-950 border border-neutral-800 text-sm font-medium text-neutral-200 flex items-center justify-between"
            >
              <span>Ver rol completo de turnos (1–150)</span>
              <span className="text-neutral-500">→</span>
            </Link>

            <Link
              href="/mis-salmos"
              onClick={onClose}
              className="w-full min-h-12 px-4 py-3 rounded-2xl bg-neutral-950 border border-neutral-800 text-sm font-medium text-neutral-200 flex items-center justify-between"
            >
              <span>Ver mis salmos publicados</span>
              <span className="text-neutral-500">→</span>
            </Link>

            <button
              type="button"
              disabled={isPending}
              onClick={handleLogout}
              className="w-full min-h-12 px-4 py-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-sm font-semibold text-red-300 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-2"
            >
              <span>
                {isPending
                  ? 'Cerrando sesión...'
                  : 'Cambiar de integrante / Cerrar sesión'}
              </span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSaveSettings} className="space-y-5">
            {/* 1. NOMBRE */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-neutral-300">
                Tu nombre
              </label>
              <input
                type="text"
                maxLength={30}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Luis"
                className="w-full rounded-xl bg-neutral-950 border border-neutral-800 px-3.5 py-2.5 text-base text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            {/* 2. COLOR DE AVATAR */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-neutral-300">
                Color de tu perfil
              </label>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((c) => {
                  const selected = avatarColor.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.name}
                      onClick={() => setAvatarColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`w-8 h-8 rounded-full cursor-pointer transition-transform ${
                        selected
                          ? 'scale-110 ring-2 ring-emerald-500 ring-offset-2 ring-offset-neutral-900'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {/* 3. CÓDIGO PIN */}
            <div className="rounded-2xl bg-neutral-950 border border-neutral-800 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-neutral-200">
                    Código de acceso (4 dígitos)
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    {currentUser.has_pin
                      ? 'Evita que alguien más entre con tu nombre'
                      : 'Opcional para proteger tu perfil'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowPinEditor((v) => !v);
                    setRemovePin(false);
                    setCurrentPin('');
                    setNewPin('');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-700 text-xs font-semibold text-emerald-400 cursor-pointer shrink-0"
                >
                  {showPinEditor
                    ? 'Cancelar'
                    : currentUser.has_pin
                    ? 'Cambiar'
                    : 'Crear PIN'}
                </button>
              </div>

              {showPinEditor && (
                <div className="space-y-2.5 pt-2 border-t border-neutral-800">
                  {currentUser.has_pin && (
                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-1">
                        Código actual
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={currentPin}
                        onChange={(e) =>
                          setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="••••"
                        className="w-full rounded-xl bg-neutral-900 border border-neutral-800 px-3.5 py-2 text-base font-mono tracking-widest text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}

                  {!removePin && (
                    <div>
                      <label className="block text-[11px] text-neutral-400 mb-1">
                        Nuevo código (4 números)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={newPin}
                        onChange={(e) =>
                          setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="Ej. 1234"
                        className="w-full rounded-xl bg-neutral-900 border border-neutral-800 px-3.5 py-2 text-base font-mono tracking-widest text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  )}

                  {currentUser.has_pin && (
                    <label className="flex items-center gap-2 text-xs text-red-300 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={removePin}
                        onChange={(e) => setRemovePin(e.target.checked)}
                        className="rounded accent-red-500"
                      />
                      <span>Quitar código (entrar directo sin PIN)</span>
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* 4. ESTILO DE LA APP Y LECTURA */}
            <div className="space-y-3 pt-1 border-t border-neutral-800">
              <p className="text-xs font-semibold text-neutral-300">
                Estilo y lectura (este dispositivo)
              </p>

              {/* Tema visual (Cuadrícula 2x2) */}
              <div className="grid grid-cols-2 gap-2">
                {THEME_OPTIONS.map((opt) => {
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setTheme(opt.id);
                        saveUserPreferences({ theme: opt.id });
                      }}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-500/10 border-emerald-500/50'
                          : 'bg-neutral-950 border-neutral-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-0.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-neutral-400 shrink-0"
                          style={{ backgroundColor: opt.swatch }}
                        />
                        <span
                          className={`text-xs font-bold truncate ${
                            active ? 'text-emerald-300' : 'text-neutral-200'
                          }`}
                        >
                          {opt.label}
                        </span>
                      </div>
                      <p className="text-[10px] text-neutral-500 pl-5">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>

              {/* Tamaño de letra y versión favorita */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Tamaño de letra
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-neutral-950 border border-neutral-800">
                    {[
                      { idx: 0, label: 'A-' },
                      { idx: 1, label: 'A' },
                      { idx: 2, label: 'A+' },
                    ].map((s) => (
                      <button
                        key={s.idx}
                        type="button"
                        onClick={() => {
                          setFontIdx(s.idx);
                          saveUserPreferences({ fontIdx: s.idx });
                        }}
                        className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          fontIdx === s.idx
                            ? 'bg-neutral-800 text-emerald-400'
                            : 'text-neutral-400'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Versión favorita
                  </label>
                  <select
                    value={defaultVersion}
                    onChange={(e) => {
                      const ver = e.target.value as BibleVersion;
                      setDefaultVersion(ver);
                      saveUserPreferences({ defaultVersion: ver });
                    }}
                    className="w-full min-h-[38px] rounded-xl bg-neutral-950 border border-neutral-800 px-2.5 py-1.5 text-xs font-mono text-neutral-200 focus:outline-none focus:border-emerald-500"
                  >
                    {(Object.keys(BIBLE_VERSIONS) as BibleVersion[]).map((ver) => (
                      <option key={ver} value={ver}>
                        {ver}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {feedback && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                  feedback.type === 'success'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-red-500/15 text-red-300 border border-red-500/30'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={isPending || !name.trim()}
              className="w-full min-h-12 py-3 rounded-2xl bg-emerald-500 disabled:opacity-40 text-neutral-950 text-sm font-bold cursor-pointer"
            >
              {isPending ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DailyAssignmentView, Member, Verse } from '@/types/devotional';
import { BIBLE_VERSIONS, BibleVersion } from '@/lib/bible';
import {
  addCommentAction,
  publishReflectionAction,
  toggleReactionAction,
} from '@/app/actions';

interface Props {
  assignment: DailyAssignmentView;
  verses: Verse[];
  version: BibleVersion;
  currentUser: Member | null;
  prevDate: string | null;
  nextDate: string | null;
  dateLabel: string;
}

const EMOJIS = ['🙏', '❤️', '🔥'];
const FONT_SIZES = [
  'text-base leading-relaxed',
  'text-lg leading-[1.8]',
  'text-xl leading-[1.85]',
];

export default function SalmoSplitView({
  assignment,
  verses,
  version,
  currentUser,
  prevDate,
  nextDate,
  dateLabel,
}: Props) {
  const router = useRouter();
  const isMyTurn = currentUser?.id === assignment.member.id;

  const [mobileTab, setMobileTab] = useState<'psalm' | 'reflection'>('psalm');
  const [fontIdx, setFontIdx] = useState(1);
  const [copiedVerse, setCopiedVerse] = useState<number | null>(null);
  const [showQuickPsalm, setShowQuickPsalm] = useState(false);

  const [draft, setDraft] = useState(assignment.reflection?.content ?? '');
  const [prayer, setPrayer] = useState(assignment.reflection?.prayer_request ?? '');
  const [isEditing, setIsEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [isPending, startTransition] = useTransition();

  const psalmSectionRef = useRef<HTMLElement | null>(null);
  const reflectionSectionRef = useRef<HTMLElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);
  const [swipeHint, setSwipeHint] = useState<'prev' | 'next' | null>(null);

  const showEditor = isMyTurn && (!assignment.reflection || isEditing);

  const resetScrollToTop = () => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    psalmSectionRef.current?.scrollTo({ top: 0 });
    reflectionSectionRef.current?.scrollTo({ top: 0 });
  };

  const switchMobileTab = (tab: 'psalm' | 'reflection') => {
    setMobileTab(tab);
    requestAnimationFrame(() => {
      resetScrollToTop();
    });
  };

  // Garantiza que al cambiar de pestaña en móvil siempre inicie desde arriba
  useEffect(() => {
    resetScrollToTop();
  }, [mobileTab]);

  // Reinicia vista y scroll al deslizar hacia otro día
  useEffect(() => {
    setMobileTab('psalm');
    setIsEditing(false);
    setShowQuickPsalm(false);
    setDraft(assignment.reflection?.content ?? '');
    setPrayer(assignment.reflection?.prayer_request ?? '');
    resetScrollToTop();
  }, [assignment.id, assignment.reflection?.content, assignment.reflection?.prayer_request]);

  // Precarga páginas adyacentes para deslizamiento instantáneo
  useEffect(() => {
    if (prevDate) router.prefetch(`/?date=${prevDate}&version=${version}`);
    if (nextDate) router.prefetch(`/?date=${nextDate}&version=${version}`);
  }, [prevDate, nextDate, version, router]);

  const goToDate = (targetDate: string | null) => {
    if (!targetDate) return;
    router.push(`/?date=${targetDate}&version=${version}`);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement;
    const isInput =
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'INPUT' ||
      target.tagName === 'SELECT';

    const touch = e.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      ignore: isInput,
    };
    setSwipeHint(null);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || touchStartRef.current.ignore) return;
    const touch = e.touches[0];
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;

    if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.4) {
      if (deltaX > 0 && prevDate) {
        setSwipeHint('prev');
      } else if (deltaX < 0 && nextDate) {
        setSwipeHint('next');
      } else {
        setSwipeHint(null);
      }
    } else {
      setSwipeHint(null);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || touchStartRef.current.ignore) {
      setSwipeHint(null);
      return;
    }

    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - touchStartRef.current.x;
    const deltaY = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    setSwipeHint(null);

    if (Math.abs(deltaX) > 75 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
      if (deltaX > 0 && prevDate) {
        goToDate(prevDate);
      } else if (deltaX < 0 && nextDate) {
        goToDate(nextDate);
      }
    }
  };

  const handleVerseTap = async (v: Verse) => {
    if (showEditor) {
      setDraft(
        (prev) => `${prev}${prev.endsWith(' ') || prev === '' ? '' : ' '}(v. ${v.verse}) `
      );
      switchMobileTab('reflection');
      return;
    }

    const formatted = `Salmo ${assignment.psalm_number}:${v.verse} (${version}) — "${v.text}"`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedVerse(v.verse);
      setTimeout(() => setCopiedVerse(null), 1800);
    } catch {
      // Ignorar si no hay permisos de portapapeles
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await publishReflectionAction(assignment.id, draft, prayer);
    setSubmitting(false);
    if (res?.success) {
      setIsEditing(false);
      setShowQuickPsalm(false);
      resetScrollToTop();
    } else if (res?.error) {
      alert(res.error);
    }
  };

  const handleReaction = (reflectionId: string, emoji: string) => {
    startTransition(async () => {
      const res = await toggleReactionAction(reflectionId, emoji);
      if (res?.error) alert(res.error);
    });
  };

  const handleComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment.reflection || !commentText.trim()) return;
    const text = commentText;
    setCommentText('');
    startTransition(async () => {
      const res = await addCommentAction(assignment.reflection!.id, text);
      if (res?.error) alert(res.error);
    });
  };

  return (
    <div
      className="flex flex-col relative"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Indicador visual flotante al deslizar como libro */}
      {swipeHint && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-emerald-500 text-neutral-950 text-xs font-bold shadow-lg pointer-events-none">
          {swipeHint === 'prev' ? '← Página anterior' : 'Página siguiente →'}
        </div>
      )}

      {/* SELECTOR SEGMENTADO MÓVIL (SALMO / REFLEXIÓN) */}
      <div className="lg:hidden sticky top-14 z-30 bg-neutral-950/95 backdrop-blur-sm border-b border-neutral-800 px-3 py-2">
        <div className="grid grid-cols-2 p-1 rounded-xl bg-neutral-900 border border-neutral-800 gap-1">
          <button
            type="button"
            onClick={() => switchMobileTab('psalm')}
            className={`min-h-10 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              mobileTab === 'psalm'
                ? 'bg-neutral-800 text-emerald-400 shadow-sm'
                : 'text-neutral-400'
            }`}
          >
            <span>Salmo {assignment.psalm_number}</span>
            <span className="text-[10px] font-mono opacity-60">{version}</span>
          </button>

          <button
            type="button"
            onClick={() => switchMobileTab('reflection')}
            className={`min-h-10 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
              mobileTab === 'reflection'
                ? 'bg-neutral-800 text-emerald-400 shadow-sm'
                : 'text-neutral-400'
            }`}
          >
            <span className="truncate max-w-[125px]">
              {isMyTurn ? 'Tu Reflexión' : assignment.member.name}
            </span>
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                assignment.reflection
                  ? 'bg-emerald-400'
                  : isMyTurn
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-neutral-600'
              }`}
            />
          </button>
        </div>
      </div>

      {/* LAYOUT 50 / 50 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 min-h-[calc(100vh-7rem)] lg:min-h-[calc(100vh-4rem)]">
        {/* MITAD IZQUIERDA: VERSÍCULO / SALMO */}
        <section
          ref={psalmSectionRef}
          className={`${
            mobileTab === 'psalm' ? 'block' : 'hidden'
          } lg:block px-5 py-6 md:p-10 lg:border-r border-neutral-800 lg:h-[calc(100vh-4rem)] lg:overflow-y-auto bg-neutral-950 pb-32 lg:pb-10`}
        >
          <div className="max-w-xl mx-auto">
            {/* Barra superior de navegación tipo libro */}
            <div className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-neutral-900">
              {prevDate ? (
                <Link
                  href={`/?date=${prevDate}&version=${version}`}
                  className="px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-medium text-neutral-300 cursor-pointer"
                >
                  ← Anterior
                </Link>
              ) : (
                <span className="px-3 py-1.5 text-xs text-neutral-700">Inicio</span>
              )}

              <span className="text-xs font-medium text-neutral-400 capitalize">
                {dateLabel} • {assignment.assigned_date}
              </span>

              {nextDate ? (
                <Link
                  href={`/?date=${nextDate}&version=${version}`}
                  className="px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-medium text-neutral-300 cursor-pointer"
                >
                  Siguiente →
                </Link>
              ) : (
                <span className="px-3 py-1.5 text-xs text-emerald-500/70 font-medium">
                  Actual
                </span>
              )}
            </div>

            {/* Selector de versión bíblica y tamaño de letra */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-1.5">
                {(Object.keys(BIBLE_VERSIONS) as BibleVersion[]).map((ver) => (
                  <Link
                    key={ver}
                    href={`/?date=${assignment.assigned_date}&version=${ver}`}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold border ${
                      version === ver
                        ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400'
                        : 'bg-neutral-900 border-neutral-800 text-neutral-400'
                    }`}
                  >
                    {ver}
                  </Link>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFontIdx((i) => Math.max(0, i - 1))}
                  disabled={fontIdx === 0}
                  className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-300 disabled:opacity-30 cursor-pointer"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setFontIdx((i) => Math.min(FONT_SIZES.length - 1, i + 1))}
                  disabled={fontIdx === FONT_SIZES.length - 1}
                  className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-300 disabled:opacity-30 cursor-pointer"
                >
                  A+
                </button>
              </div>
            </div>

            <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight mb-1">
              Salmo {assignment.psalm_number}
            </h1>

            <p className="text-xs text-neutral-400 mb-6">
              {BIBLE_VERSIONS[version]} •{' '}
              <span className="text-emerald-400/90">
                {showEditor
                  ? 'Toca un versículo para citarlo'
                  : 'Desliza horizontalmente para cambiar de día'}
              </span>
            </p>

            {/* Versículos */}
            <div className={`space-y-4 text-neutral-200 ${FONT_SIZES[fontIdx]}`}>
              {verses.map((v) => (
                <p
                  key={v.verse}
                  onClick={() => handleVerseTap(v)}
                  className={`cursor-pointer rounded-xl px-2.5 py-1.5 -mx-2.5 ${
                    copiedVerse === v.verse
                      ? 'bg-emerald-500/15 text-emerald-200'
                      : 'active:bg-neutral-900'
                  }`}
                >
                  <sup className="text-xs font-mono text-emerald-500 mr-2 select-none">
                    {v.verse}
                  </sup>
                  <span>{v.text}</span>
                  {copiedVerse === v.verse && (
                    <span className="ml-2 text-[11px] font-mono text-emerald-400">
                      ¡Copiado!
                    </span>
                  )}
                </p>
              ))}
            </div>

            {/* Botón móvil al final de la lectura para subir directo a la reflexión */}
            <div className="mt-8 lg:hidden">
              <button
                type="button"
                onClick={() => switchMobileTab('reflection')}
                className="w-full min-h-12 py-3.5 px-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-sm font-semibold text-emerald-300 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {isMyTurn && !assignment.reflection
                    ? 'Escribir mi reflexión ↑'
                    : `Ir a la reflexión de ${assignment.member.name} ↑`}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* MITAD DERECHA: REFLEXIÓN + REACCIONES + COMENTARIOS */}
        <section
          ref={reflectionSectionRef}
          className={`${
            mobileTab === 'reflection' ? 'block' : 'hidden'
          } lg:block px-5 py-6 md:p-10 lg:h-[calc(100vh-4rem)] lg:overflow-y-auto bg-neutral-900/40 pb-32 lg:pb-10`}
        >
          <div className="max-w-xl mx-auto space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
              <div className="flex items-center gap-3">
                <span
                  className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-neutral-950 shrink-0"
                  style={{ backgroundColor: assignment.member.avatar_color }}
                >
                  {assignment.member.name[0].toUpperCase()}
                </span>
                <div>
                  <p className="text-xs text-neutral-400">Turno del día</p>
                  <p className="text-base font-bold text-white">{assignment.member.name}</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isMyTurn && assignment.reflection && !isEditing && (
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="min-h-10 text-xs px-3.5 py-2 rounded-xl border border-neutral-700 text-neutral-200 cursor-pointer"
                  >
                    Editar
                  </button>
                )}
                <span
                  className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                    assignment.reflection
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  }`}
                >
                  {assignment.reflection ? 'Publicado' : 'Pendiente'}
                </span>
              </div>
            </div>

            {showEditor ? (
              <form onSubmit={handlePublish} className="space-y-4">
                <div className="lg:hidden rounded-xl border border-neutral-800 bg-neutral-950 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowQuickPsalm((prev) => !prev)}
                    className="w-full min-h-11 px-4 py-3 text-xs font-semibold text-emerald-400 flex items-center justify-between cursor-pointer"
                  >
                    <span>📖 Consultar Salmo {assignment.psalm_number} mientras escribes</span>
                    <span>{showQuickPsalm ? 'Ocultar ▲' : 'Ver ▼'}</span>
                  </button>

                  {showQuickPsalm && (
                    <div className="max-h-52 overflow-y-auto px-4 pb-4 pt-2 border-t border-neutral-800 space-y-2 text-sm text-neutral-300 leading-relaxed">
                      <p className="text-[11px] text-neutral-500">
                        Toca un versículo para insertarlo en tu texto:
                      </p>
                      {verses.map((v) => (
                        <p
                          key={v.verse}
                          onClick={() => handleVerseTap(v)}
                          className="rounded p-1.5 active:bg-emerald-500/15 cursor-pointer"
                        >
                          <sup className="text-[11px] font-mono text-emerald-500 mr-1.5">
                            {v.verse}
                          </sup>
                          {v.text}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs text-neutral-400 mb-1.5">
                    Tu reflexión sobre el Salmo {assignment.psalm_number}
                  </label>
                  <textarea
                    rows={8}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Escribe aquí lo que Dios te habló hoy..."
                    className="w-full rounded-xl bg-neutral-950 border border-neutral-800 p-4 text-base text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500 leading-relaxed"
                  />
                </div>

                <div>
                  <label className="block text-xs text-neutral-400 mb-1.5">
                    Petición de oración (opcional)
                  </label>
                  <input
                    type="text"
                    value={prayer}
                    onChange={(e) => setPrayer(e.target.value)}
                    placeholder="Ej. Oremos por la semana de exámenes..."
                    className="w-full rounded-xl bg-neutral-950 border border-neutral-800 px-4 py-3 text-base text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={submitting || !draft.trim()}
                    className="flex-1 min-h-12 py-3.5 rounded-xl bg-emerald-500 disabled:opacity-40 text-neutral-950 text-base font-bold cursor-pointer"
                  >
                    {submitting ? 'Guardando...' : 'Publicar reflexión'}
                  </button>
                  {isEditing && (
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="min-h-12 px-4 py-3.5 rounded-xl border border-neutral-700 text-neutral-300 text-sm cursor-pointer"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </form>
            ) : assignment.reflection ? (
              <div className="space-y-6">
                <article className="whitespace-pre-line text-neutral-100 leading-[1.75] text-[16px]">
                  {assignment.reflection.content}
                </article>

                {assignment.reflection.prayer_request && (
                  <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-4">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400 mb-1">
                      Motivo de oración
                    </p>
                    <p className="text-sm text-neutral-200 leading-relaxed">
                      {assignment.reflection.prayer_request}
                    </p>
                  </div>
                )}

                {/* Reacciones */}
                <div className="flex items-center gap-2.5 pt-1">
                  {EMOJIS.map((emoji) => {
                    const list = assignment.reflection!.reactions.filter(
                      (r) => r.emoji === emoji
                    );
                    const reactedByMe = list.some((r) => r.member_id === currentUser?.id);
                    return (
                      <button
                        key={emoji}
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          handleReaction(assignment.reflection!.id, emoji)
                        }
                        className={`min-h-11 px-4 py-2 rounded-full text-base flex items-center gap-2 border disabled:opacity-60 cursor-pointer ${
                          reactedByMe
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400'
                        }`}
                      >
                        <span>{emoji}</span>
                        {list.length > 0 && (
                          <span className="text-xs font-mono font-semibold">
                            {list.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Comentarios */}
                <div className="pt-5 border-t border-neutral-800 space-y-4">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                    Comentarios ({assignment.reflection.comments.length})
                  </h3>

                  <div className="space-y-2.5">
                    {assignment.reflection.comments.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl bg-neutral-950 border border-neutral-800/80 p-3.5"
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span
                            className="w-5 h-5 rounded-full text-[10px] font-bold text-neutral-950 flex items-center justify-center"
                            style={{ backgroundColor: c.member.avatar_color }}
                          >
                            {c.member.name[0]}
                          </span>
                          <span className="text-xs font-semibold text-neutral-200">
                            {c.member.name}
                          </span>
                        </div>
                        <p className="text-sm text-neutral-300 leading-relaxed">
                          {c.content}
                        </p>
                      </div>
                    ))}
                  </div>

                  {currentUser && (
                    <form onSubmit={handleComment} className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder={`Comentar como ${currentUser.name}...`}
                        className="flex-1 rounded-xl bg-neutral-950 border border-neutral-800 px-3.5 py-3 text-base text-white placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="submit"
                        disabled={!commentText.trim() || isPending}
                        className="min-h-12 px-4 py-3 rounded-xl bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-500 text-neutral-950 text-sm font-bold cursor-pointer shrink-0"
                      >
                        {isPending ? '...' : 'Enviar'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-neutral-800 p-8 text-center space-y-2">
                <p className="text-neutral-200 font-medium text-sm">
                  Aún no se publica la reflexión de hoy
                </p>
                <p className="text-xs text-neutral-500">
                  Hoy le corresponde compartir a{' '}
                  <span className="text-neutral-300 font-semibold">
                    {assignment.member.name}
                  </span>
                  .
                </p>
              </div>
            )}

            {/* Navegación inferior entre páginas en móvil */}
            <div className="pt-4 border-t border-neutral-800 flex items-center justify-between gap-2 lg:hidden">
              {prevDate ? (
                <Link
                  href={`/?date=${prevDate}&version=${version}`}
                  className="flex-1 text-center py-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-medium text-neutral-300"
                >
                  ← Día anterior
                </Link>
              ) : (
                <div className="flex-1" />
              )}

              {nextDate ? (
                <Link
                  href={`/?date=${nextDate}&version=${version}`}
                  className="flex-1 text-center py-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-medium text-neutral-300"
                >
                  Día siguiente →
                </Link>
              ) : (
                <div className="flex-1" />
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
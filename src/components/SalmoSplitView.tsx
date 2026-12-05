'use client';

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { DailyAssignmentView, Member, Verse } from '@/types/devotional';
import { BIBLE_VERSIONS, BibleVersion } from '@/lib/bible';
import {
  applyThemeToDocument,
  getUserPreferences,
  saveUserPreferences,
} from '@/lib/preferences';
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
  verseRangeLabel?: string | null;
}

const EMOJIS = ['🙏', '❤️', '🔥'];
const FONT_SIZES = [
  'text-base leading-relaxed',
  'text-lg leading-[1.8]',
  'text-xl leading-[1.85]',
];

const TURN_STORAGE_KEY = 'salmos_page_turn_dir';

function triggerPushEvent(payload: {
  type: 'published' | 'comment' | 'reaction';
  psalmNumber: number;
  assignedDate: string;
  targetMemberId?: string;
  commentText?: string;
  emoji?: string;
}) {
  fetch('/api/push/event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

export default function SalmoSplitView({
  assignment,
  verses,
  version,
  currentUser,
  prevDate,
  nextDate,
  dateLabel,
  verseRangeLabel,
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

  // Refs para física de hoja a 60fps sin re-renders durante el arrastre
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const leftPeekRef = useRef<HTMLDivElement | null>(null);
  const rightPeekRef = useRef<HTMLDivElement | null>(null);
  const psalmSectionRef = useRef<HTMLElement | null>(null);
  const reflectionSectionRef = useRef<HTMLElement | null>(null);
  const isTurningRef = useRef(false);
  const prevDefaultVersionRef = useRef<BibleVersion | null>(null);

  const gestureRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    lastX: number;
    axis: 'horizontal' | 'vertical' | null;
    ignore: boolean;
  } | null>(null);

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

  // Aplica y sincroniza tema, tamaño de letra y versión favorita desde Configuración
  useEffect(() => {
    const initialPrefs = getUserPreferences();
    applyThemeToDocument(initialPrefs.theme);
    setFontIdx(initialPrefs.fontIdx);
    prevDefaultVersionRef.current = initialPrefs.defaultVersion;

    const urlParams = new URLSearchParams(window.location.search);
    if (!urlParams.has('version') && initialPrefs.defaultVersion !== version) {
      router.replace(
        `/?date=${assignment.assigned_date}&version=${initialPrefs.defaultVersion}`
      );
    }

    const handlePrefsChanged = () => {
      const updated = getUserPreferences();
      applyThemeToDocument(updated.theme);
      setFontIdx(updated.fontIdx);

      if (
        prevDefaultVersionRef.current !== updated.defaultVersion &&
        updated.defaultVersion !== version
      ) {
        prevDefaultVersionRef.current = updated.defaultVersion;
        router.replace(
          `/?date=${assignment.assigned_date}&version=${updated.defaultVersion}`
        );
      } else {
        prevDefaultVersionRef.current = updated.defaultVersion;
      }
    };

    window.addEventListener('salmos-prefs-changed', handlePrefsChanged);
    return () => window.removeEventListener('salmos-prefs-changed', handlePrefsChanged);
  }, [assignment.assigned_date, version, router]);

  useEffect(() => {
    resetScrollToTop();
  }, [mobileTab]);

  // Animación física de entrada cuando llega una hoja nueva
  useLayoutEffect(() => {
    isTurningRef.current = false;
    setMobileTab('psalm');
    setIsEditing(false);
    setShowQuickPsalm(false);
    setDraft(assignment.reflection?.content ?? '');
    setPrayer(assignment.reflection?.prayer_request ?? '');
    resetScrollToTop();

    const sheet = sheetRef.current;
    if (!sheet) return;

    let turnDir: string | null = null;
    try {
      turnDir = sessionStorage.getItem(TURN_STORAGE_KEY);
      sessionStorage.removeItem(TURN_STORAGE_KEY);
    } catch {
      // Ignorar si sessionStorage no está disponible
    }

    if (turnDir === 'prev' || turnDir === 'next') {
      const startOffset = turnDir === 'next' ? '36%' : '-36%';
      const startRotate = turnDir === 'next' ? '1.4deg' : '-1.4deg';

      sheet.style.transition = 'none';
      sheet.style.transform = `translate3d(${startOffset}, 0, 0) rotate(${startRotate})`;
      sheet.style.opacity = '0.35';
      sheet.style.boxShadow = '0 0 40px rgba(0, 0, 0, 0.85)';

      // Forzar reflow para que la transición de entrada se ejecute limpia
      void sheet.offsetWidth;

      sheet.style.transition =
        'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease-out, box-shadow 340ms ease';
      sheet.style.transform = 'translate3d(0px, 0, 0) rotate(0deg)';
      sheet.style.opacity = '1';

      const timer = setTimeout(() => {
        if (sheetRef.current) {
          sheetRef.current.style.transition = '';
          sheetRef.current.style.transform = '';
          sheetRef.current.style.boxShadow = '';
        }
      }, 360);

      return () => clearTimeout(timer);
    } else {
      sheet.style.transition = '';
      sheet.style.transform = '';
      sheet.style.opacity = '1';
      sheet.style.boxShadow = '';
    }
  }, [assignment.id, assignment.reflection?.content, assignment.reflection?.prayer_request]);

  // Precarga el día anterior y siguiente para que el cambio de hoja sea inmediato
  useEffect(() => {
    if (prevDate) router.prefetch(`/?date=${prevDate}&version=${version}`);
    if (nextDate) router.prefetch(`/?date=${nextDate}&version=${version}`);
  }, [prevDate, nextDate, version, router]);

  const handleFontChange = (delta: number) => {
    setFontIdx((prev) => {
      const next = Math.max(0, Math.min(FONT_SIZES.length - 1, prev + delta));
      saveUserPreferences({ fontIdx: next });
      return next;
    });
  };

  const updatePeekIndicators = (dragX: number) => {
    const threshold = 85;

    if (leftPeekRef.current) {
      if (dragX > 12 && prevDate) {
        const progress = Math.min(1, dragX / threshold);
        const ready = dragX >= threshold;
        leftPeekRef.current.style.opacity = `${progress}`;
        leftPeekRef.current.style.transform = `translate3d(${Math.min(16, progress * 16)}px, -50%, 0) scale(${ready ? 1.06 : 0.96})`;
        leftPeekRef.current.style.backgroundColor = ready ? '#10b981' : '#171717';
        leftPeekRef.current.style.color = ready ? '#09090b' : '#d4d4d4';
        leftPeekRef.current.style.borderColor = ready ? '#10b981' : '#262626';
      } else {
        leftPeekRef.current.style.opacity = '0';
      }
    }

    if (rightPeekRef.current) {
      if (dragX < -12 && nextDate) {
        const progress = Math.min(1, Math.abs(dragX) / threshold);
        const ready = Math.abs(dragX) >= threshold;
        rightPeekRef.current.style.opacity = `${progress}`;
        rightPeekRef.current.style.transform = `translate3d(${-Math.min(16, progress * 16)}px, -50%, 0) scale(${ready ? 1.06 : 0.96})`;
        rightPeekRef.current.style.backgroundColor = ready ? '#10b981' : '#171717';
        rightPeekRef.current.style.color = ready ? '#09090b' : '#d4d4d4';
        rightPeekRef.current.style.borderColor = ready ? '#10b981' : '#262626';
      } else {
        rightPeekRef.current.style.opacity = '0';
      }
    }
  };

  const resetSheetPosition = () => {
    updatePeekIndicators(0);
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.style.transition =
      'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 250ms ease, box-shadow 320ms ease';
    sheet.style.transform = 'translate3d(0px, 0, 0) rotate(0deg)';
    sheet.style.opacity = '1';
    sheet.style.boxShadow = '';
  };

  const turnPageWithAnimation = (direction: 'prev' | 'next', targetDate: string | null) => {
    if (!targetDate || isTurningRef.current) return;
    isTurningRef.current = true;
    updatePeekIndicators(0);

    try {
      sessionStorage.setItem(TURN_STORAGE_KEY, direction);
    } catch {
      // Ignorar
    }

    const sheet = sheetRef.current;
    const targetUrl = `/?date=${targetDate}&version=${version}`;

    if (sheet) {
      const exitX = direction === 'prev' ? '102%' : '-102%';
      const exitRotate = direction === 'prev' ? '3deg' : '-3deg';

      sheet.style.transition =
        'transform 210ms cubic-bezier(0.32, 0, 0.67, 0), opacity 190ms ease-in';
      sheet.style.transform = `translate3d(${exitX}, 0, 0) rotate(${exitRotate})`;
      sheet.style.opacity = '0.45';
      sheet.style.boxShadow = '0 0 45px rgba(0, 0, 0, 0.9)';

      setTimeout(() => {
        router.push(targetUrl);
      }, 175);
    } else {
      router.push(targetUrl);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (isTurningRef.current) return;

    const target = e.target as HTMLElement;
    const isFormControl =
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'INPUT' ||
      target.tagName === 'SELECT';

    const touch = e.touches[0];
    gestureRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: performance.now(),
      lastX: touch.clientX,
      axis: null,
      ignore: isFormControl,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (!g || g.ignore || isTurningRef.current) return;

    const touch = e.touches[0];
    const rawDeltaX = touch.clientX - g.startX;
    const rawDeltaY = touch.clientY - g.startY;
    g.lastX = touch.clientX;

    // Bloquear eje de gesto tras 10px para no interferir con el scroll vertical de lectura
    if (!g.axis) {
      if (Math.abs(rawDeltaX) < 10 && Math.abs(rawDeltaY) < 10) return;
      if (Math.abs(rawDeltaX) > Math.abs(rawDeltaY) * 1.2) {
        g.axis = 'horizontal';
      } else {
        g.axis = 'vertical';
        return;
      }
    }

    if (g.axis !== 'horizontal') return;

    // Aplicar resistencia elástica si ya no hay página anterior o siguiente
    const hasDestination =
      (rawDeltaX > 0 && Boolean(prevDate)) || (rawDeltaX < 0 && Boolean(nextDate));
    const effectiveX = hasDestination ? rawDeltaX : rawDeltaX * 0.2;
    const rotateDeg = effectiveX * 0.011;

    const sheet = sheetRef.current;
    if (sheet) {
      sheet.style.transition = 'none';
      sheet.style.transform = `translate3d(${effectiveX}px, 0, 0) rotate(${rotateDeg}deg)`;
      sheet.style.boxShadow = '0 0 36px rgba(0, 0, 0, 0.85)';
    }

    updatePeekIndicators(effectiveX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    gestureRef.current = null;

    if (!g || g.ignore || g.axis !== 'horizontal' || isTurningRef.current) {
      updatePeekIndicators(0);
      return;
    }

    const touch = e.changedTouches[0];
    const deltaX = touch.clientX - g.startX;
    const elapsed = Math.max(1, performance.now() - g.startTime);
    const velocity = Math.abs(deltaX) / elapsed; // px por ms

    const passedThreshold = Math.abs(deltaX) > 85 || (velocity > 0.45 && Math.abs(deltaX) > 42);

    if (passedThreshold && deltaX > 0 && prevDate) {
      turnPageWithAnimation('prev', prevDate);
    } else if (passedThreshold && deltaX < 0 && nextDate) {
      turnPageWithAnimation('next', nextDate);
    } else {
      resetSheetPosition();
    }
  };

  const handleVersionSwitch = (ver: BibleVersion) => {
    router.push(`/?date=${assignment.assigned_date}&version=${ver}`);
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
    const isFirstPublish = !assignment.reflection;
    setSubmitting(true);
    const res = await publishReflectionAction(assignment.id, draft, prayer);
    setSubmitting(false);
    if (res?.success) {
      if (isFirstPublish) {
        triggerPushEvent({
          type: 'published',
          psalmNumber: assignment.psalm_number,
          assignedDate: assignment.assigned_date,
        });
      }
      setIsEditing(false);
      setShowQuickPsalm(false);
      resetScrollToTop();
    } else if (res?.error) {
      alert(res.error);
    }
  };

  const handleReaction = (reflectionId: string, emoji: string) => {
    const alreadyReacted =
      assignment.reflection?.reactions.some(
        (r) => r.emoji === emoji && r.member_id === currentUser?.id
      ) ?? false;

    startTransition(async () => {
      const res = await toggleReactionAction(reflectionId, emoji);
      if (res?.error) {
        alert(res.error);
      } else if (!alreadyReacted) {
        triggerPushEvent({
          type: 'reaction',
          psalmNumber: assignment.psalm_number,
          assignedDate: assignment.assigned_date,
          targetMemberId: assignment.member.id,
          emoji,
        });
      }
    });
  };

  const handleComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment.reflection || !commentText.trim()) return;
    const text = commentText;
    setCommentText('');
    startTransition(async () => {
      const res = await addCommentAction(assignment.reflection!.id, text);
      if (res?.error) {
        alert(res.error);
      } else {
        triggerPushEvent({
          type: 'comment',
          psalmNumber: assignment.psalm_number,
          assignedDate: assignment.assigned_date,
          targetMemberId: assignment.member.id,
          commentText: text,
        });
      }
    });
  };

  return (
    <div
      className="relative overflow-x-clip bg-neutral-900/50"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Marcadores laterales que asoman al mover la hoja */}
      <div
        ref={leftPeekRef}
        style={{ opacity: 0 }}
        className="fixed left-2 top-1/2 -translate-y-1/2 z-50 px-3 py-2 rounded-full border border-neutral-800 bg-neutral-900 text-xs font-bold shadow-xl pointer-events-none transition-colors duration-150"
      >
        ← Anterior
      </div>

      <div
        ref={rightPeekRef}
        style={{ opacity: 0 }}
        className="fixed right-2 top-1/2 -translate-y-1/2 z-50 px-3 py-2 rounded-full border border-neutral-800 bg-neutral-900 text-xs font-bold shadow-xl pointer-events-none transition-colors duration-150"
      >
        Siguiente →
      </div>

      {/* HOJA FÍSICA QUE SE DESLIZA CON EL DEDO */}
      <div
        ref={sheetRef}
        style={{ transformOrigin: '50% 100%' }}
        className="flex flex-col bg-neutral-950 will-change-transform"
      >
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
              <span className="truncate">
                Salmo {assignment.psalm_number}
                {verseRangeLabel ? ` (${verseRangeLabel})` : ''}
              </span>
              <span className="text-[10px] font-mono opacity-60 shrink-0">{version}</span>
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
                  <button
                    type="button"
                    onClick={() => turnPageWithAnimation('prev', prevDate)}
                    className="px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-medium text-neutral-300 cursor-pointer"
                  >
                    ← Anterior
                  </button>
                ) : (
                  <span className="px-3 py-1.5 text-xs text-neutral-700">Inicio</span>
                )}

                <span className="text-xs font-medium text-neutral-400 capitalize">
                  {dateLabel} • {assignment.assigned_date}
                </span>

                {nextDate ? (
                  <button
                    type="button"
                    onClick={() => turnPageWithAnimation('next', nextDate)}
                    className="px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-medium text-neutral-300 cursor-pointer"
                  >
                    Siguiente →
                  </button>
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
                    <button
                      key={ver}
                      type="button"
                      onClick={() => handleVersionSwitch(ver)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold border cursor-pointer ${
                        version === ver
                          ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400'
                          : 'bg-neutral-900 border-neutral-800 text-neutral-400'
                      }`}
                    >
                      {ver}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleFontChange(-1)}
                    disabled={fontIdx === 0}
                    className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-300 disabled:opacity-30 cursor-pointer"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFontChange(1)}
                    disabled={fontIdx === FONT_SIZES.length - 1}
                    className="w-8 h-8 rounded-lg bg-neutral-900 border border-neutral-800 text-xs font-bold text-neutral-300 disabled:opacity-30 cursor-pointer"
                  >
                    A+
                  </button>
                </div>
              </div>

              <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight mb-1 flex flex-wrap items-baseline gap-2.5">
                <span>Salmo {assignment.psalm_number}</span>
                {verseRangeLabel && (
                  <span className="text-sm font-mono font-semibold px-2.5 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    {verseRangeLabel}
                  </span>
                )}
              </h1>

              <p className="text-xs text-neutral-400 mb-6">
                {BIBLE_VERSIONS[version]} •{' '}
                <span className="text-emerald-400/90">
                  {showEditor
                    ? 'Toca un versículo para citarlo'
                    : 'Desliza la hoja hacia un lado para cambiar de día'}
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
                      <span>
                        Consultar Salmo {assignment.psalm_number}
                        {verseRangeLabel ? ` (${verseRangeLabel})` : ''} mientras escribes
                      </span>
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
                      {verseRangeLabel ? ` (${verseRangeLabel})` : ''}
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
                    Aún no se publica la reflexión del Salmo {assignment.psalm_number}
                  </p>
                  <p className="text-xs text-neutral-500">
                    Le corresponde compartir a{' '}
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
                  <button
                    type="button"
                    onClick={() => turnPageWithAnimation('prev', prevDate)}
                    className="flex-1 text-center py-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-medium text-neutral-300 cursor-pointer"
                  >
                    ← Día anterior
                  </button>
                ) : (
                  <div className="flex-1" />
                )}

                {nextDate ? (
                  <button
                    type="button"
                    onClick={() => turnPageWithAnimation('next', nextDate)}
                    className="flex-1 text-center py-3 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-medium text-neutral-300 cursor-pointer"
                  >
                    Día siguiente →
                  </button>
                ) : (
                  <div className="flex-1" />
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
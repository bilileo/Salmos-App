'use client';

import { useCallback, useEffect, useState } from 'react';
import LivingTreeSvg, { type TreeSpecies } from './LivingTreeSvg';

interface Props {
  currentUserId: string | null;
}

const SPECIES_PREVIEW: { id: TreeSpecies; label: string; swatch: string }[] = [
  { id: 'olivo', label: 'Olivo', swatch: '#4d8267' },
  { id: 'roble', label: 'Roble', swatch: '#2e7d3c' },
  { id: 'cerezo', label: 'Cerezo', swatch: '#df729c' },
  { id: 'pino', label: 'Pino', swatch: '#226b5c' },
];

const TOTAL_STEPS = 4;

export default function ArbolTutorial({ currentUserId }: Props) {
  const storageKey = currentUserId
    ? `salmos_tree_tutorial_v1_${currentUserId}`
    : 'salmos_tree_tutorial_v1_guest';

  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [previewSpecies, setPreviewSpecies] = useState<TreeSpecies>('olivo');

  useEffect(() => {
    try {
      const seen = localStorage.getItem(storageKey);
      if (!seen) {
        setStep(0);
        setIsOpen(true);
      }
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }, [storageKey]);

  const closeTutorial = useCallback(() => {
    setIsOpen(false);
    try {
      localStorage.setItem(storageKey, '1');
    } catch {
      // Ignorar
    }
  }, [storageKey]);

  const reopenTutorial = () => {
    setStep(0);
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTutorial();
      if (e.key === 'ArrowRight') {
        setStep((s) => Math.min(TOTAL_STEPS - 1, s + 1));
      }
      if (e.key === 'ArrowLeft') {
        setStep((s) => Math.max(0, s - 1));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, closeTutorial]);

  const handleNext = () => {
    if (step >= TOTAL_STEPS - 1) {
      closeTutorial();
    } else {
      setStep((s) => s + 1);
    }
  };

  return (
    <>
      {/* Botón discreto para volver a abrir la guía (despeja la barra inferior móvil) */}
      {!isOpen && (
        <button
          type="button"
          onClick={reopenTutorial}
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 px-3 py-2 rounded-full bg-neutral-900/95 border border-neutral-700 text-xs font-medium text-neutral-200 hover:border-emerald-500/60 hover:text-white shadow-lg backdrop-blur cursor-pointer transition-colors"
          aria-label="Abrir guía de Mi Árbol"
        >
          ? Guía
        </button>
      )}

      {/* Modal del tutorial */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeTutorial();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="arbol-tutorial-title"
            className="w-full max-w-md rounded-2xl bg-neutral-900 border border-neutral-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            {/* Cabecera */}
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                Guía rápida • {step + 1}/{TOTAL_STEPS}
              </span>
              <button
                type="button"
                onClick={closeTutorial}
                className="text-xs text-neutral-400 hover:text-white cursor-pointer"
              >
                Saltar
              </button>
            </div>

            {/* Contenido del paso */}
            <div className="px-5 py-3 overflow-y-auto space-y-4">
              {step === 0 && (
                <div className="space-y-4 text-center">
                  <div className="w-40 mx-auto">
                    <LivingTreeSvg
                      stage={3}
                      species={previewSpecies}
                      healthPercent={95}
                      overdueCount={0}
                    />
                  </div>

                  <div className="flex justify-center gap-1.5 flex-wrap">
                    {SPECIES_PREVIEW.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setPreviewSpecies(sp.id)}
                        className={`px-2.5 py-1 rounded-full text-[11px] border flex items-center gap-1.5 cursor-pointer transition-colors ${
                          previewSpecies === sp.id
                            ? 'bg-emerald-500/15 border-emerald-500/60 text-white'
                            : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: sp.swatch }}
                        />
                        {sp.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <h2
                      id="arbol-tutorial-title"
                      className="text-lg font-bold text-white"
                    >
                      Planta tu árbol de devocionales
                    </h2>
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      Elige tu especie favorita y ponle un nombre. Tu árbol
                      avanza a lo largo de <strong className="text-neutral-200">5 etapas</strong>{' '}
                      con cada Salmo que publicas, incluyendo los que ya habías
                      entregado antes.
                    </p>
                  </div>
                </div>
              )}

              {step === 1 && (
                <div key="step-water" className="space-y-4 text-center">
                  <div className="w-40 mx-auto">
                    <LivingTreeSvg
                      stage={4}
                      species={previewSpecies}
                      healthPercent={95}
                      overdueCount={0}
                      isWatering
                    />
                  </div>

                  <div className="space-y-1.5">
                    <h2
                      id="arbol-tutorial-title"
                      className="text-lg font-bold text-white"
                    >
                      Cada Salmo riega tu árbol
                    </h2>
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      Entregar en tu fecha asignada da el riego completo; si
                      publicas tarde, sigue creciendo pero suma menos puntos:
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-left">
                    <div className="rounded-xl bg-neutral-950 border border-emerald-500/30 p-2.5">
                      <p className="font-bold text-emerald-400">En tiempo</p>
                      <p className="text-[11px] text-neutral-300 font-mono">
                        +100 pts • 💧💧💧
                      </p>
                    </div>
                    <div className="rounded-xl bg-neutral-950 border border-amber-500/30 p-2.5">
                      <p className="font-bold text-amber-400">1 día tarde</p>
                      <p className="text-[11px] text-neutral-300 font-mono">
                        +65 pts • 💧💧
                      </p>
                    </div>
                    <div className="rounded-xl bg-neutral-950 border border-orange-500/30 p-2.5">
                      <p className="font-bold text-orange-400">2 días tarde</p>
                      <p className="text-[11px] text-neutral-300 font-mono">
                        +45 pts • 💧
                      </p>
                    </div>
                    <div className="rounded-xl bg-neutral-950 border border-rose-500/30 p-2.5">
                      <p className="font-bold text-rose-400">3+ días tarde</p>
                      <p className="text-[11px] text-neutral-300 font-mono">
                        +25 pts • 💧
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4 text-center">
                  <div className="flex items-center justify-center gap-4">
                    <div className="space-y-1">
                      <div className="w-28 mx-auto">
                        <LivingTreeSvg
                          stage={4}
                          species={previewSpecies}
                          healthPercent={95}
                          overdueCount={0}
                        />
                      </div>
                      <p className="text-[11px] font-mono text-emerald-400">
                        Constante
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="w-28 mx-auto">
                        <LivingTreeSvg
                          stage={4}
                          species={previewSpecies}
                          healthPercent={42}
                          overdueCount={2}
                        />
                      </div>
                      <p className="text-[11px] font-mono text-amber-400">
                        Con atraso
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <h2
                      id="arbol-tutorial-title"
                      className="text-lg font-bold text-white"
                    >
                      Vitalidad, racha y cielo vivo
                    </h2>
                    <div className="text-xs text-neutral-400 text-left space-y-2 bg-neutral-950 border border-neutral-800 rounded-xl p-3">
                      <p>
                        <strong className="text-neutral-200">Vitalidad:</strong>{' '}
                        refleja la calidad de tus riegos. Si dejas turnos
                        pendientes, el árbol muestra sed y sequía.
                      </p>
                      <p>
                        <strong className="text-neutral-200">Barra punteada:</strong>{' '}
                        marca el crecimiento no obtenido por retrasos.
                      </p>
                      <p>
                        <strong className="text-neutral-200">Cielo automático:</strong>{' '}
                        cambia entre amanecer, día, atardecer y noche según la
                        hora de tu dispositivo.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4 text-center">
                  <div className="w-40 mx-auto">
                    <LivingTreeSvg
                      stage={5}
                      species={previewSpecies}
                      healthPercent={100}
                      overdueCount={0}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <h2
                      id="arbol-tutorial-title"
                      className="text-lg font-bold text-white"
                    >
                      Tu historial y el jardín del grupo
                    </h2>
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      Abajo verás tu <strong className="text-neutral-200">historial de riegos</strong>,{' '}
                      el acceso directo a tu próximo Salmo y el{' '}
                      <strong className="text-neutral-200">Jardín del grupo</strong>{' '}
                      para seguir el avance de todos. Cuando quieras repasar
                      esta guía, toca el botón <strong className="text-neutral-200">? Guía</strong>.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Indicadores y controles */}
            <div className="px-5 pt-2 pb-5 space-y-3 border-t border-neutral-800/80">
              <div className="flex items-center justify-center gap-1.5">
                {Array.from({ length: TOTAL_STEPS }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setStep(idx)}
                    aria-label={`Ir al paso ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === step
                        ? 'w-6 bg-emerald-500'
                        : 'w-1.5 bg-neutral-700 hover:bg-neutral-500'
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-2">
                {step > 0 && (
                  <button
                    type="button"
                    onClick={() => setStep((s) => s - 1)}
                    className="px-4 py-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-medium text-neutral-300 hover:border-neutral-700 cursor-pointer"
                  >
                    Atrás
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleNext}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-bold cursor-pointer transition-colors"
                >
                  {step === TOTAL_STEPS - 1 ? '¡Entendido!' : 'Siguiente'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  MemberTreeSummary,
  TreeTurnDetail,
  TreeTurnStatus,
} from '@/lib/tree';
import LivingTreeSvg, { type TreeSpecies } from './LivingTreeSvg';

export type { TreeSpecies };

interface LocalTreePrefs {
  planted: boolean;
  species: TreeSpecies;
  treeName: string;
}

interface Props {
  currentUserId: string | null;
  myTree: MemberTreeSummary | null;
  groupTrees: MemberTreeSummary[];
  todayStr: string;
}

const SPECIES_CONFIG: Record<
  TreeSpecies,
  {
    label: string;
    desc: string;
    swatch: string;
  }
> = {
  olivo: {
    label: 'Olivo',
    desc: 'Hojas plateadas y frutos oscuros',
    swatch: '#4d8267',
  },
  roble: {
    label: 'Roble',
    desc: 'Copa firme de bosque profundo',
    swatch: '#2e7d3c',
  },
  cerezo: {
    label: 'Cerezo',
    desc: 'Flores suaves que brotan con tu constancia',
    swatch: '#df729c',
  },
  pino: {
    label: 'Pino',
    desc: 'Firme y siempre verde todo el año',
    swatch: '#226b5c',
  },
};

function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

function getStatusBadge(turn: TreeTurnDetail): {
  label: string;
  className: string;
  drops: string;
} {
  const map: Record<
    TreeTurnStatus,
    { label: string; className: string; drops: string }
  > = {
    on_time: {
      label: 'En tiempo (+100)',
      className:
        'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35',
      drops: '💧💧💧',
    },
    late_1: {
      label: '1d tarde (+65)',
      className: 'bg-amber-500/15 text-amber-300 border border-amber-500/30',
      drops: '💧💧',
    },
    late_2: {
      label: '2d tarde (+45)',
      className: 'bg-orange-500/15 text-orange-300 border border-orange-500/30',
      drops: '💧',
    },
    late_3: {
      label: `${turn.delay_days}d tarde (+25)`,
      className: 'bg-rose-500/15 text-rose-300 border border-rose-500/30',
      drops: '💧',
    },
    overdue: {
      label: `Sin regar • ${turn.delay_days}d`,
      className: 'bg-rose-500/15 text-rose-300 border border-rose-500/40',
      drops: '🥀',
    },
    due_today: {
      label: 'Toca hoy',
      className: 'bg-emerald-500 text-neutral-950 font-bold',
      drops: '⏳',
    },
    upcoming: {
      label: 'Próximo',
      className: 'bg-neutral-950 text-neutral-500 border border-neutral-800',
      drops: '—',
    },
  };
  return map[turn.status];
}

export default function MiArbolView({
  currentUserId,
  myTree,
  groupTrees,
  todayStr,
}: Props) {
  const storageKey = currentUserId
    ? `salmos_tree_prefs_${currentUserId}`
    : 'salmos_tree_prefs_guest';

  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [planted, setPlanted] = useState(false);
  const [species, setSpecies] = useState<TreeSpecies>('olivo');
  const [treeName, setTreeName] = useState('');
  const [isWatering, setIsWatering] = useState(false);
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalTreePrefs>;
        if (parsed.planted) setPlanted(true);
        if (parsed.species && parsed.species in SPECIES_CONFIG) {
          setSpecies(parsed.species);
        }
        if (typeof parsed.treeName === 'string') setTreeName(parsed.treeName);
      }
    } catch {
      // Ignorar si localStorage no está disponible
    } finally {
      setPrefsLoaded(true);
    }
  }, [storageKey]);

  const savePrefs = (next: LocalTreePrefs) => {
    setPlanted(next.planted);
    setSpecies(next.species);
    setTreeName(next.treeName);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignorar
    }
  };

  const triggerWaterAnimation = () => {
    setIsWatering(false);
    requestAnimationFrame(() => {
      setIsWatering(true);
      setTimeout(() => setIsWatering(false), 1900);
    });
  };

  const handlePlant = (e: React.FormEvent) => {
    e.preventDefault();
    savePrefs({
      planted: true,
      species,
      treeName: treeName.trim() || `${SPECIES_CONFIG[species].label} de Salmos`,
    });
    setShowPicker(false);
    triggerWaterAnimation();
  };

  const pastAndCurrentTurns = myTree
    ? myTree.turns
        .filter((t) => t.status !== 'upcoming')
        .sort((a, b) => b.assigned_date.localeCompare(a.assigned_date))
    : [];

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-neutral-950 px-3 sm:px-6 py-5 md:py-8 pb-28 md:pb-12">
      <div className="max-w-3xl mx-auto space-y-4">
        {!currentUserId || !myTree ? (
          <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-8 text-center space-y-3">
            <div className="text-4xl">🌱</div>
            <h1 className="text-lg font-bold text-white">
              Identifícate para plantar tu árbol
            </h1>
            <p className="text-sm text-neutral-400">
              Selecciona tu perfil en la barra de navegación para ver tu árbol y
              cómo crece con cada Salmo.
            </p>
          </section>
        ) : !prefsLoaded ? (
          <div className="h-96 rounded-2xl bg-neutral-900 border border-neutral-800 animate-pulse" />
        ) : !planted || showPicker ? (
          /* PANTALLA PARA PLANTAR / CAMBIAR ESPECIE */
          <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                  {planted ? 'Personalizar especie' : 'Paso 1 • Planta tu semilla'}
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
                  {planted ? 'Cambia tu árbol' : 'Planta tu árbol de devocionales'}
                </h1>
                <p className="text-xs text-neutral-400 mt-1">
                  {myTree.completedTurns > 0
                    ? `Ya tienes ${myTree.completedTurns} ${
                        myTree.completedTurns === 1
                          ? 'salmo publicado'
                          : 'salmos publicados'
                      } listos para regarlo apenas lo plantes.`
                    : 'Cada vez que entregues tu Salmo a tiempo recibirá riego completo; con retraso crecerá menos.'}
                </p>
              </div>
              {planted && (
                <button
                  type="button"
                  onClick={() => setShowPicker(false)}
                  className="text-xs text-neutral-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
              )}
            </div>

            <div className="flex justify-center py-2">
              <LivingTreeSvg
                stage={Math.max(3, myTree.stageInfo.stage)}
                species={species}
                healthPercent={myTree.healthPercent}
                overdueCount={myTree.overdueCount}
              />
            </div>

            <form onSubmit={handlePlant} className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(Object.keys(SPECIES_CONFIG) as TreeSpecies[]).map((key) => {
                  const cfg = SPECIES_CONFIG[key];
                  const active = species === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSpecies(key)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-emerald-500/10 border-emerald-500/60 text-white'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-400 hover:border-neutral-700'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full block mb-2"
                        style={{ backgroundColor: cfg.swatch }}
                      />
                      <p className="text-xs font-bold">{cfg.label}</p>
                      <p className="text-[10px] text-neutral-500 mt-0.5 leading-snug">
                        {cfg.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs text-neutral-400 mb-1.5">
                  Nombre de tu árbol (opcional)
                </label>
                <input
                  type="text"
                  maxLength={28}
                  value={treeName}
                  onChange={(e) => setTreeName(e.target.value)}
                  placeholder={`Ej. ${SPECIES_CONFIG[species].label} de ${myTree.memberName}`}
                  className="w-full rounded-xl bg-neutral-950 border border-neutral-800 px-4 py-3 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-12 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-sm font-bold cursor-pointer transition-colors"
              >
                {planted ? 'Guardar cambios' : '🌱 Plantar mi árbol'}
              </button>
            </form>
          </section>
        ) : (
          <>
            {/* 1. TARJETA PRINCIPAL DEL ÁRBOL */}
            <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-400">
                    {SPECIES_CONFIG[species].label} • Etapa {myTree.stageInfo.stage}/5
                  </p>
                  <h1 className="text-xl sm:text-2xl font-bold text-white mt-0.5">
                    {treeName || `${SPECIES_CONFIG[species].label} de ${myTree.memberName}`}
                  </h1>
                  <p className="text-xs text-neutral-400 mt-1">
                    {myTree.stageInfo.name} — {myTree.stageInfo.description}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={triggerWaterAnimation}
                    className="px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/35 text-xs font-semibold text-sky-300 cursor-pointer active:scale-95"
                  >
                    💧 Ver riego
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPicker(true)}
                    className="px-3 py-1.5 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-medium text-neutral-300 hover:border-neutral-700 cursor-pointer"
                  >
                    Cambiar
                  </button>
                </div>
              </div>

              {/* Aviso si tiene un turno vencido sin regar */}
              {myTree.overdueCount > 0 && myTree.nextActionTurn && (
                <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-rose-200 leading-relaxed">
                    <strong>Tu árbol tiene sed:</strong> tienes{' '}
                    {myTree.overdueCount}{' '}
                    {myTree.overdueCount === 1
                      ? 'devocional atrasado'
                      : 'devocionales atrasados'}
                    . Publicarlo ahora evita que se seque, aunque sumará menos crecimiento.
                  </p>
                  <Link
                    href={`/?date=${myTree.nextActionTurn.assigned_date}`}
                    className="px-3.5 py-2 rounded-xl bg-rose-500 text-neutral-950 text-xs font-bold text-center shrink-0"
                  >
                    Ir a Salmo {myTree.nextActionTurn.psalm_number} →
                  </Link>
                </div>
              )}

              {/* Escenario SVG */}
              <div className="rounded-2xl bg-neutral-950 border border-neutral-800/80 py-6 px-4 flex flex-col items-center gap-4">
                <LivingTreeSvg
                  stage={myTree.stageInfo.stage}
                  species={species}
                  healthPercent={myTree.healthPercent}
                  overdueCount={myTree.overdueCount}
                  isWatering={isWatering}
                />

                {/* Barra de crecimiento real vs potencial perdido por retraso */}
                <div className="w-full max-w-md space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-neutral-300 font-semibold">
                      Crecimiento: {myTree.growthPercent}%
                    </span>
                    <span className="font-mono text-neutral-400">
                      {myTree.totalPoints} / {myTree.maxPossiblePoints} pts
                    </span>
                  </div>

                  <div className="relative w-full h-3 rounded-full bg-neutral-900 overflow-hidden border border-neutral-800">
                    {myTree.potentialPercent > myTree.growthPercent && (
                      <div
                        title="Crecimiento perdido por retraso"
                        className="absolute inset-y-0 left-0 bg-amber-500/25 border-r border-dashed border-amber-400/70 transition-all duration-500"
                        style={{ width: `${myTree.potentialPercent}%` }}
                      />
                    )}
                    <div
                      className={`relative h-full rounded-full transition-all duration-700 ${
                        myTree.healthPercent >= 75
                          ? 'bg-emerald-500'
                          : myTree.healthPercent >= 50
                          ? 'bg-lime-500'
                          : 'bg-amber-500'
                      }`}
                      style={{ width: `${myTree.growthPercent}%` }}
                    />
                  </div>

                  {myTree.missedPoints > 0 && (
                    <p className="text-[11px] text-amber-300/85">
                      La franja punteada muestra{' '}
                      <span className="font-mono font-bold">
                        {myTree.missedPoints} pts
                      </span>{' '}
                      de crecimiento no obtenido por retrasos.
                    </p>
                  )}
                </div>
              </div>

              {/* 4 Métricas clave */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-3.5">
                  <p className="text-[11px] text-neutral-400">Vitalidad</p>
                  <p
                    className={`text-lg font-bold mt-0.5 ${
                      myTree.healthPercent >= 80
                        ? 'text-emerald-400'
                        : myTree.healthPercent >= 55
                        ? 'text-lime-400'
                        : 'text-amber-400'
                    }`}
                  >
                    {myTree.healthPercent}%
                  </p>
                  <p className="text-[10px] text-neutral-500">
                    Calidad de riego
                  </p>
                </div>

                <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-3.5">
                  <p className="text-[11px] text-neutral-400">En tiempo</p>
                  <p className="text-lg font-bold text-white mt-0.5">
                    {myTree.onTimeCount}
                  </p>
                  <p className="text-[10px] text-neutral-500">
                    de {myTree.completedTurns} publicados
                  </p>
                </div>

                <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-3.5">
                  <p className="text-[11px] text-neutral-400">Con retraso</p>
                  <p className="text-lg font-bold text-amber-400 mt-0.5">
                    {myTree.lateCount}
                  </p>
                  <p className="text-[10px] text-neutral-500">
                    recompensa menor
                  </p>
                </div>

                <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-3.5">
                  <p className="text-[11px] text-neutral-400">Racha exacta</p>
                  <p className="text-lg font-bold text-emerald-400 mt-0.5">
                    {myTree.onTimeStreak}
                  </p>
                  <p className="text-[10px] text-neutral-500">
                    turnos seguidos
                  </p>
                </div>
              </div>

              {/* Próximo riego */}
              {myTree.nextActionTurn && myTree.overdueCount === 0 && (
                <Link
                  href={`/?date=${myTree.nextActionTurn.assigned_date}`}
                  className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 flex items-center justify-between gap-3 hover:border-emerald-500/50 transition-colors"
                >
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                      {myTree.nextActionTurn.assigned_date === todayStr
                        ? 'Riego disponible hoy'
                        : 'Tu próximo riego'}
                    </p>
                    <p className="text-sm font-bold text-white">
                      Salmo {myTree.nextActionTurn.psalm_number}
                      {myTree.nextActionTurn.partLabel
                        ? ` (${myTree.nextActionTurn.partLabel})`
                        : ''}{' '}
                      <span className="text-xs font-normal text-neutral-400 capitalize">
                        • {formatShortDate(myTree.nextActionTurn.assigned_date)}
                      </span>
                    </p>
                  </div>
                  <span className="text-emerald-400 text-sm font-bold shrink-0">
                    Abrir →
                  </span>
                </Link>
              )}
            </section>

            {/* 2. REGLAS DE CRECIMIENTO */}
            <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 sm:p-5">
              <h2 className="text-xs font-mono uppercase tracking-wider text-neutral-400 mb-3">
                Escala de riego por Salmo
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-xl bg-neutral-950 border border-emerald-500/25 p-2.5">
                  <p className="font-bold text-emerald-400">En tiempo</p>
                  <p className="text-[11px] text-neutral-300 font-mono">+100 pts</p>
                </div>
                <div className="rounded-xl bg-neutral-950 border border-amber-500/25 p-2.5">
                  <p className="font-bold text-amber-400">1 día tarde</p>
                  <p className="text-[11px] text-neutral-300 font-mono">+65 pts</p>
                </div>
                <div className="rounded-xl bg-neutral-950 border border-orange-500/25 p-2.5">
                  <p className="font-bold text-orange-400">2 días tarde</p>
                  <p className="text-[11px] text-neutral-300 font-mono">+45 pts</p>
                </div>
                <div className="rounded-xl bg-neutral-950 border border-rose-500/25 p-2.5">
                  <p className="font-bold text-rose-400">3+ días tarde</p>
                  <p className="text-[11px] text-neutral-300 font-mono">+25 pts</p>
                </div>
              </div>
            </section>

            {/* 3. HISTORIAL DE RIEGOS DEL USUARIO */}
            <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                  Historial de riegos ({pastAndCurrentTurns.length})
                </h2>
              </div>

              {pastAndCurrentTurns.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4 text-center">
                  Cuando llegue tu primer turno, aquí verás cuánto creció tu árbol con cada Salmo.
                </p>
              ) : (
                <div className="space-y-2">
                  {pastAndCurrentTurns.map((turn) => {
                    const badge = getStatusBadge(turn);
                    return (
                      <Link
                        key={turn.id}
                        href={`/?date=${turn.assigned_date}`}
                        className="rounded-xl bg-neutral-950 border border-neutral-800 hover:border-neutral-700 px-3.5 py-3 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">
                              Salmo {turn.psalm_number}
                            </span>
                            <span className="text-xs">{badge.drops}</span>
                          </div>
                          <p className="text-[11px] text-neutral-400 capitalize truncate">
                            Turno: {formatShortDate(turn.assigned_date)}
                            {turn.published_date
                              ? ` • Publicado: ${formatShortDate(turn.published_date)}`
                              : ''}
                          </p>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-semibold shrink-0 ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 4. JARDÍN DEL GRUPO */}
            <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-mono uppercase tracking-wider text-neutral-400">
                  Jardín del grupo
                </h2>
                <span className="text-[11px] text-neutral-500">
                  {groupTrees.length} árboles
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {groupTrees.map((g) => {
                  const isMe = g.memberId === currentUserId;
                  return (
                    <div
                      key={g.memberId}
                      className={`rounded-xl border p-3 flex items-center gap-3 ${
                        isMe
                          ? 'bg-emerald-500/5 border-emerald-500/35'
                          : 'bg-neutral-950 border-neutral-800'
                      }`}
                    >
                      <div className="shrink-0 rounded-xl overflow-hidden border border-neutral-800">
                        <LivingTreeSvg
                          stage={g.stageInfo.stage}
                          species={isMe ? species : 'olivo'}
                          healthPercent={g.healthPercent}
                          overdueCount={g.overdueCount}
                          compact
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-white truncate">
                            {g.memberName}
                            {isMe ? ' (Tú)' : ''}
                          </p>
                          <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                            {g.growthPercent}%
                          </span>
                        </div>
                        <p className="text-[10px] text-neutral-400">
                          {g.stageInfo.name} • {g.onTimeCount} en tiempo
                          {g.lateCount > 0 ? ` • ${g.lateCount} tarde` : ''}
                        </p>
                        <div className="w-full h-1.5 rounded-full bg-neutral-900 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              g.healthPercent >= 75
                                ? 'bg-emerald-500'
                                : g.healthPercent >= 50
                                ? 'bg-lime-500'
                                : 'bg-amber-500'
                            }`}
                            style={{ width: `${g.growthPercent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
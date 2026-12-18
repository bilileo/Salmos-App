'use client';

import { useEffect, useId, useMemo, useState } from 'react';

export type TreeSpecies = 'olivo' | 'roble' | 'cerezo' | 'pino';

interface Props {
  stage: number; // 0 a 5
  species: TreeSpecies;
  healthPercent: number; // 0 a 100
  overdueCount: number;
  isWatering?: boolean;
  compact?: boolean;
}

type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';

interface Palette {
  deep: string;
  dark: string;
  main: string;
  light: string;
  rim: string;
  accent: string;
  accentShade: string;
  trunkDark: string;
  trunkMid: string;
  trunkLight: string;
  trunkLine: string;
  soilDark: string;
  soilMid: string;
  soilTop: string;
  grassDark: string;
  grassLight: string;
  fallenLeaf: string;
}

interface LeafSpec {
  x: number;
  y: number;
  rot: number;
  scale: number;
  tone: 'light' | 'main' | 'dark' | 'rim';
}

interface BlossomSpec {
  x: number;
  y: number;
  scale: number;
  rot: number;
}

interface SkyVisual {
  phase: SkyPhase;
  isDay: boolean;
  topColor: string;
  midColor: string;
  horizonColor: string;
  glowColor: string;
  celestialX: number;
  celestialY: number;
  windColor: string;
  shadeOpacity: number;
  nightTint: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function mixHex(a: string, b: string, t: number): string {
  const k = clamp(t, 0, 1);
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - k) + ((pb >> 16) & 255) * k);
  const g = Math.round(((pa >> 8) & 255) * (1 - k) + ((pb >> 8) & 255) * k);
  const bl = Math.round((pa & 255) * (1 - k) + (pb & 255) * k);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

// PRNG determinista (idéntico en SSR y cliente)
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function getLocalHourDecimal(): number {
  const now = new Date();
  return now.getHours() + now.getMinutes() / 60;
}

function computeSkyVisual(hourDecimal: number): SkyVisual {
  const h = ((hourDecimal % 24) + 24) % 24;
  // Día entre 6:00 y 18:30; noche el resto (coherente con Baja California)
  const isDay = h >= 6 && h < 18.5;

  if (isDay) {
    const progress = clamp((h - 6) / 12.5, 0, 1);
    const arc = Math.sin(progress * Math.PI);
    const celestialX = 46 + progress * 228;
    const celestialY = 74 - arc * 42;

    if (h < 7.5) {
      // Amanecer
      const t = (h - 6) / 1.5;
      return {
        phase: 'dawn',
        isDay: true,
        topColor: mixHex('#1e293b', '#1e405e', t),
        midColor: mixHex('#4c3f59', '#3b6a88', t),
        horizonColor: mixHex('#c27d5a', '#7aa1b0', t),
        glowColor: '#fdba74',
        celestialX,
        celestialY,
        windColor: '#fde68a',
        shadeOpacity: 0.08,
        nightTint: 0.14 * (1 - t),
      };
    }

    if (h >= 17.0) {
      // Atardecer
      const t = (h - 17.0) / 1.5;
      return {
        phase: 'dusk',
        isDay: true,
        topColor: mixHex('#1e405e', '#1a2038', t),
        midColor: mixHex('#4a6982', '#5b3c52', t),
        horizonColor: mixHex('#d98a55', '#994c4c', t),
        glowColor: '#fb923c',
        celestialX,
        celestialY,
        windColor: '#fed7aa',
        shadeOpacity: 0.12,
        nightTint: 0.2 * t,
      };
    }

    // Día despejado
    return {
      phase: 'day',
      isDay: true,
      topColor: '#193b56',
      midColor: '#255a78',
      horizonColor: '#4c8899',
      glowColor: '#fde68a',
      celestialX,
      celestialY,
      windColor: '#e0f2fe',
      shadeOpacity: 0.0,
      nightTint: 0,
    };
  }

  // Noche (18:30 -> 6:00)
  const nightHour = h < 6 ? h + 24 : h;
  const progress = clamp((nightHour - 18.5) / 11.5, 0, 1);
  const arc = Math.sin(progress * Math.PI);
  const celestialX = 52 + progress * 216;
  const celestialY = 72 - arc * 40;

  return {
    phase: 'night',
    isDay: false,
    topColor: '#070b14',
    midColor: '#0e172a',
    horizonColor: '#1a2740',
    glowColor: '#cbd5e1',
    celestialX,
    celestialY,
    windColor: '#bae6fd',
    shadeOpacity: 0.24,
    nightTint: 0.22,
  };
}

function getSpeciesPalette(
  species: TreeSpecies,
  healthPercent: number,
  overdueCount: number,
  nightTint: number
): Palette {
  const droughtBase = clamp((92 - healthPercent) / 62, 0, 1);
  const drought = clamp(droughtBase + (overdueCount > 0 ? 0.14 : 0), 0, 1);

  const barkBySpecies = {
    olivo: {
      trunkDark: '#3f372f',
      trunkMid: '#685d50',
      trunkLight: '#8a7d6c',
      trunkLine: '#2d261f',
    },
    roble: {
      trunkDark: '#352216',
      trunkMid: '#593b25',
      trunkLight: '#7d5639',
      trunkLine: '#26170e',
    },
    cerezo: {
      trunkDark: '#382426',
      trunkMid: '#5e3f42',
      trunkLight: '#845b5f',
      trunkLine: '#29181a',
    },
    pino: {
      trunkDark: '#3a2216',
      trunkMid: '#683f2a',
      trunkLight: '#915c3f',
      trunkLine: '#27150c',
    },
  }[species];

  const leafBySpecies = {
    olivo: {
      deep: '#1e3b2f',
      dark: '#2f5d48',
      main: '#4d8267',
      light: '#86b599',
      rim: '#b6d6c2',
      accent: '#4a3554',
      accentShade: '#281a2e',
      fallenLeaf: '#7b8059',
    },
    roble: {
      deep: '#10331e',
      dark: '#19542d',
      main: '#2e7d3c',
      light: '#64b04e',
      rim: '#a6dc6f',
      accent: '#c28135',
      accentShade: '#6e451b',
      fallenLeaf: '#996b2f',
    },
    cerezo: {
      deep: '#6b2243',
      dark: '#a83b68',
      main: '#df729c',
      light: '#f7b2cd',
      rim: '#ffe1ed',
      accent: '#fff5f8',
      accentShade: '#f5b8cf',
      fallenLeaf: '#e59ab8',
    },
    pino: {
      deep: '#0e2d28',
      dark: '#15473e',
      main: '#226b5c',
      light: '#459c87',
      rim: '#7ccab5',
      accent: '#7c4c28',
      accentShade: '#422510',
      fallenLeaf: '#6b5535',
    },
  }[species];

  const base = leafBySpecies;
  const coolNight = '#101d33';
  const moonHighlight = '#a8c3e6';

  const applyMood = (hex: string, dryHex: string, dryAmt: number, nightAmt: number) =>
    mixHex(mixHex(hex, dryHex, dryAmt), coolNight, nightAmt);

  return {
    deep: applyMood(base.deep, '#3d3017', drought * 0.8, nightTint * 0.85),
    dark: applyMood(base.dark, '#614a1f', drought * 0.78, nightTint * 0.7),
    main: applyMood(base.main, '#8c6d2c', drought * 0.76, nightTint * 0.55),
    light: mixHex(
      mixHex(base.light, '#b89448', drought * 0.72),
      moonHighlight,
      nightTint * 0.35
    ),
    rim: mixHex(
      mixHex(base.rim, '#d4b872', drought * 0.65),
      '#d8e7f8',
      nightTint * 0.5
    ),
    accent: applyMood(base.accent, '#805a2f', drought * 0.6, nightTint * 0.28),
    accentShade: applyMood(base.accentShade, '#4a3217', drought * 0.6, nightTint * 0.4),
    trunkDark: mixHex(barkBySpecies.trunkDark, coolNight, nightTint * 0.65),
    trunkMid: mixHex(barkBySpecies.trunkMid, coolNight, nightTint * 0.48),
    trunkLight: mixHex(barkBySpecies.trunkLight, moonHighlight, nightTint * 0.22),
    trunkLine: mixHex(barkBySpecies.trunkLine, '#0b1120', nightTint * 0.6),
    soilDark: mixHex(mixHex('#2b1e15', '#33281e', drought * 0.6), coolNight, nightTint * 0.7),
    soilMid: mixHex(mixHex('#432f20', '#54412e', drought * 0.7), coolNight, nightTint * 0.58),
    soilTop: mixHex(mixHex('#5b412d', '#735a40', drought * 0.75), coolNight, nightTint * 0.45),
    grassDark: applyMood('#1e4229', '#5a4e26', drought * 0.85, nightTint * 0.62),
    grassLight: applyMood('#3c7840', '#8b7738', drought * 0.85, nightTint * 0.5),
    fallenLeaf: applyMood(base.fallenLeaf, '#91632c', drought * 0.7, nightTint * 0.45),
  };
}

function buildCloudPath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  lobes: number,
  seed: number,
  roughness = 0.2
): string {
  const rng = createRng(seed);
  const count = lobes * 2;
  const pts: { x: number; y: number }[] = [];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const isPeak = i % 2 === 0;
    const factor = isPeak
      ? 0.96 + rng() * roughness
      : 0.78 + rng() * (roughness * 0.45);
    const angleJitter = (rng() - 0.5) * 0.1;
    const x = cx + Math.cos(angle + angleJitter) * rx * factor;
    const y = cy + Math.sin(angle + angleJitter) * ry * factor;
    pts.push({ x, y });
  }

  const startX = (pts[count - 1].x + pts[0].x) / 2;
  const startY = (pts[count - 1].y + pts[0].y) / 2;
  let d = `M ${startX.toFixed(1)} ${startY.toFixed(1)}`;

  for (let i = 0; i < count; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % count];
    const mx = (curr.x + next.x) / 2;
    const my = (curr.y + next.y) / 2;
    d += ` Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }

  return `${d} Z`;
}

function buildPineBoughPath(
  cx: number,
  yTop: number,
  yBottom: number,
  halfW: number,
  notches: number,
  seed: number
): string {
  const rng = createRng(seed);
  const leftTipX = cx - halfW * (0.94 + rng() * 0.12);
  const rightTipX = cx + halfW * (0.94 + rng() * 0.12);
  const tipY = yBottom - 4;
  const h = yBottom - yTop;

  let d = `M ${cx.toFixed(1)} ${yTop.toFixed(1)}`;
  d += ` Q ${(cx + halfW * 0.34).toFixed(1)} ${(yTop + h * 0.58).toFixed(1)} ${rightTipX.toFixed(1)} ${tipY.toFixed(1)}`;

  const totalW = rightTipX - leftTipX;
  for (let i = 1; i <= notches; i++) {
    const frac = i / notches;
    const xEnd = rightTipX - totalW * frac;
    const archDrop = Math.sin(frac * Math.PI) * 9;
    const peakX = xEnd + (totalW / notches) * 0.45;
    const peakY = tipY + archDrop + 5 + rng() * 4;
    const valleyY = tipY + archDrop - 3 + rng() * 3;
    d += ` Q ${peakX.toFixed(1)} ${peakY.toFixed(1)} ${xEnd.toFixed(1)} ${(i === notches ? tipY : valleyY).toFixed(1)}`;
  }

  d += ` Q ${(cx - halfW * 0.34).toFixed(1)} ${(yTop + h * 0.58).toFixed(1)} ${cx.toFixed(1)} ${yTop.toFixed(1)} Z`;
  return d;
}

function buildPerimeterLeaves(
  centers: { cx: number; cy: number; rx: number; ry: number }[],
  perCenter: number,
  seed: number
): LeafSpec[] {
  const rng = createRng(seed);
  const out: LeafSpec[] = [];

  for (const c of centers) {
    for (let i = 0; i < perCenter; i++) {
      const a = (i / perCenter) * Math.PI * 2 + (rng() - 0.5) * 0.45;
      const dist = 0.8 + rng() * 0.25;
      const x = c.cx + Math.cos(a) * c.rx * dist;
      const y = c.cy + Math.sin(a) * c.ry * dist;
      const rot = (a * 180) / Math.PI + 90 + (rng() - 0.5) * 28;
      const scale = 0.72 + rng() * 0.55;
      const topLeft = Math.sin(a) < 0.05 && Math.cos(a) < 0.35;
      const tone: LeafSpec['tone'] = topLeft
        ? rng() > 0.45
          ? 'rim'
          : 'light'
        : Math.sin(a) > 0.42
        ? 'dark'
        : 'main';
      out.push({ x, y, rot, scale, tone });
    }
  }

  return out;
}

function LeafGlyph({
  species,
  spec,
  palette,
}: {
  species: TreeSpecies;
  spec: LeafSpec;
  palette: Palette;
}) {
  const fill =
    spec.tone === 'rim'
      ? palette.rim
      : spec.tone === 'light'
      ? palette.light
      : spec.tone === 'dark'
      ? palette.dark
      : palette.main;

  if (species === 'olivo') {
    return (
      <g
        transform={`translate(${spec.x.toFixed(1)} ${spec.y.toFixed(1)}) rotate(${spec.rot.toFixed(0)}) scale(${spec.scale.toFixed(2)})`}
      >
        <path d="M0,0 C-2.6,-3.8 -2.3,-9.8 0,-13.5 C2.3,-9.8 2.6,-3.8 0,0 Z" fill={fill} />
        <path d="M-3.5,-2 C-5.8,-5 -6,-9.5 -4.2,-11.8 C-2.5,-8.8 -2.2,-5 -3.5,-2 Z" fill={palette.light} opacity="0.65" />
      </g>
    );
  }

  if (species === 'pino') {
    return (
      <g
        transform={`translate(${spec.x.toFixed(1)} ${spec.y.toFixed(1)}) rotate(${spec.rot.toFixed(0)}) scale(${spec.scale.toFixed(2)})`}
        stroke={fill}
        strokeWidth="1.4"
        strokeLinecap="round"
      >
        <line x1="0" y1="0" x2="-6" y2="-9" />
        <line x1="0" y1="0" x2="-2.5" y2="-11" />
        <line x1="0" y1="0" x2="1.5" y2="-11.5" />
        <line x1="0" y1="0" x2="5.5" y2="-9" />
      </g>
    );
  }

  if (species === 'cerezo') {
    return (
      <g
        transform={`translate(${spec.x.toFixed(1)} ${spec.y.toFixed(1)}) rotate(${spec.rot.toFixed(0)}) scale(${spec.scale.toFixed(2)})`}
      >
        <path d="M0,0 C-3.4,-2.8 -3.6,-8.2 0,-11 C3.6,-8.2 3.4,-2.8 0,0 Z" fill={fill} />
      </g>
    );
  }

  return (
    <g
      transform={`translate(${spec.x.toFixed(1)} ${spec.y.toFixed(1)}) rotate(${spec.rot.toFixed(0)}) scale(${spec.scale.toFixed(2)})`}
    >
      <path
        d="M0,0 C-4,-2.5 -5.8,-6 -3.6,-8.4 C-5.1,-10.2 -2.6,-12.8 0,-13.6 C2.6,-12.8 5.1,-10.2 3.6,-8.4 C5.8,-6 4,-2.5 0,0 Z"
        fill={fill}
      />
    </g>
  );
}

function SakuraBlossom({
  x,
  y,
  scale,
  rot,
  color,
  center,
}: BlossomSpec & { color: string; center: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse
          key={a}
          cx="0"
          cy="-4.2"
          rx="2.3"
          ry="3.6"
          fill={color}
          transform={`rotate(${a})`}
        />
      ))}
      <circle cx="0" cy="0" r="1.4" fill={center} />
    </g>
  );
}

function SpeciesFruit({
  species,
  x,
  y,
  palette,
}: {
  species: TreeSpecies;
  x: number;
  y: number;
  palette: Palette;
}) {
  if (species === 'cerezo') {
    return (
      <SakuraBlossom
        x={x}
        y={y}
        scale={0.95}
        rot={(x + y) % 72}
        color={palette.accent}
        center="#f59e0b"
      />
    );
  }

  if (species === 'pino') {
    return (
      <g transform={`translate(${x} ${y}) rotate(${x > 160 ? -10 : 10})`}>
        <ellipse cx="0" cy="0" rx="3.4" ry="5.6" fill={palette.accent} />
        <path
          d="M-2.6,-2 L2.6,-1 M-3,0.5 L3,1.5 M-2.2,3 L2.2,3.8"
          stroke={palette.accentShade}
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </g>
    );
  }

  if (species === 'roble') {
    return (
      <g transform={`translate(${x} ${y}) rotate(${x > 160 ? 14 : -14})`}>
        <ellipse cx="0" cy="1.8" rx="3" ry="3.8" fill={palette.accent} />
        <path d="M-3.5,0 Q0,-3.2 3.5,0 Z" fill={palette.accentShade} />
        <circle cx="-1" cy="2" r="0.8" fill="#fef3c7" opacity="0.5" />
      </g>
    );
  }

  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0,-6 Q-1,-2 -2,0 M0,-6 Q2,-2 2.6,1.2" stroke={palette.dark} strokeWidth="0.9" fill="none" />
      <ellipse cx="-2" cy="1" rx="2.6" ry="3.4" fill={palette.accent} transform="rotate(-14 -2 1)" />
      <circle cx="-2.9" cy="-0.2" r="0.7" fill="#e9d5ff" opacity="0.55" />
      <ellipse cx="2.6" cy="2.2" rx="2.4" ry="3.1" fill={palette.accentShade} transform="rotate(12 2.6 2.2)" />
    </g>
  );
}

const STARS = [
  { x: 34, y: 30, r: 1.1, d: '0s' },
  { x: 74, y: 58, r: 0.9, d: '1.2s' },
  { x: 112, y: 24, r: 1.25, d: '2.4s' },
  { x: 148, y: 42, r: 0.85, d: '0.6s' },
  { x: 204, y: 28, r: 1.15, d: '1.9s' },
  { x: 242, y: 56, r: 0.95, d: '3.1s' },
  { x: 284, y: 36, r: 1.2, d: '0.9s' },
  { x: 266, y: 88, r: 0.85, d: '2.7s' },
  { x: 48, y: 98, r: 0.9, d: '1.6s' },
  { x: 96, y: 78, r: 0.75, d: '0.3s' },
  { x: 222, y: 74, r: 0.8, d: '2.1s' },
  { x: 294, y: 112, r: 0.9, d: '1.4s' },
];

export default function LivingTreeSvg({
  stage,
  species,
  healthPercent,
  overdueCount,
  isWatering = false,
  compact = false,
}: Props) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

  const [liveHour, setLiveHour] = useState<number | null>(null);

  useEffect(() => {
    const syncHour = () => setLiveHour(getLocalHourDecimal());
    const onVisibility = () => {
      if (!document.hidden) syncHour();
    };

    syncHour();
    const timer = window.setInterval(syncHour, 60_000);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const sky = computeSkyVisual(liveHour ?? 13);

  const p = getSpeciesPalette(
    species,
    healthPercent,
    overdueCount,
    sky.nightTint
  );
  const drought = clamp((92 - healthPercent) / 62, 0, 1);
  const showFruits = stage >= 4 && healthPercent >= 62;
  const showExtraFruits = stage === 5 && healthPercent >= 78;
  const isPine = species === 'pino';

  const shapes = useMemo(() => {
    const cloud3 = [
      { cx: 112, cy: 158, rx: 36, ry: 27, lobes: 7, seed: 101 },
      { cx: 208, cy: 152, rx: 37, ry: 26, lobes: 7, seed: 202 },
      { cx: 160, cy: 132, rx: 50, ry: 37, lobes: 9, seed: 303 },
      { cx: 142, cy: 114, rx: 33, ry: 24, lobes: 7, seed: 404 },
    ];

    const cloud4 =
      species === 'olivo'
        ? [
            { cx: 88, cy: 146, rx: 40, ry: 24, lobes: 8, seed: 11 },
            { cx: 230, cy: 138, rx: 42, ry: 24, lobes: 8, seed: 22 },
            { cx: 158, cy: 142, rx: 48, ry: 28, lobes: 9, seed: 33 },
            { cx: 124, cy: 112, rx: 42, ry: 25, lobes: 8, seed: 44 },
            { cx: 196, cy: 108, rx: 40, ry: 24, lobes: 8, seed: 55 },
            { cx: 160, cy: 90, rx: 38, ry: 24, lobes: 7, seed: 66 },
          ]
        : [
            { cx: 92, cy: 146, rx: 43, ry: 32, lobes: 8, seed: 11 },
            { cx: 226, cy: 142, rx: 43, ry: 31, lobes: 8, seed: 22 },
            { cx: 160, cy: 148, rx: 54, ry: 34, lobes: 9, seed: 33 },
            { cx: 118, cy: 114, rx: 46, ry: 35, lobes: 9, seed: 44 },
            { cx: 204, cy: 112, rx: 45, ry: 34, lobes: 9, seed: 55 },
            { cx: 160, cy: 88, rx: 50, ry: 36, lobes: 10, seed: 66 },
          ];

    const cloud5 =
      species === 'olivo'
        ? [
            { cx: 78, cy: 146, rx: 44, ry: 26, lobes: 8, seed: 71 },
            { cx: 242, cy: 138, rx: 44, ry: 26, lobes: 8, seed: 72 },
            { cx: 158, cy: 146, rx: 56, ry: 31, lobes: 9, seed: 73 },
            { cx: 116, cy: 112, rx: 48, ry: 28, lobes: 8, seed: 74 },
            { cx: 206, cy: 108, rx: 46, ry: 28, lobes: 8, seed: 75 },
            { cx: 160, cy: 86, rx: 48, ry: 29, lobes: 9, seed: 76 },
            { cx: 136, cy: 76, rx: 32, ry: 20, lobes: 7, seed: 77 },
          ]
        : [
            { cx: 80, cy: 148, rx: 47, ry: 35, lobes: 8, seed: 81 },
            { cx: 240, cy: 142, rx: 47, ry: 34, lobes: 8, seed: 82 },
            { cx: 160, cy: 150, rx: 60, ry: 36, lobes: 10, seed: 83 },
            { cx: 112, cy: 114, rx: 50, ry: 38, lobes: 9, seed: 84 },
            { cx: 210, cy: 112, rx: 50, ry: 37, lobes: 9, seed: 85 },
            { cx: 160, cy: 86, rx: 56, ry: 40, lobes: 10, seed: 86 },
            { cx: 134, cy: 72, rx: 34, ry: 26, lobes: 7, seed: 87 },
          ];

    const cloud2 = [
      { cx: 132, cy: 176, rx: 24, ry: 18, lobes: 6, seed: 501 },
      { cx: 188, cy: 168, rx: 25, ry: 18, lobes: 6, seed: 502 },
      { cx: 160, cy: 154, rx: 33, ry: 24, lobes: 8, seed: 503 },
    ];

    const rough = species === 'olivo' ? 0.26 : species === 'cerezo' ? 0.22 : 0.19;

    const mapPaths = (list: typeof cloud3) =>
      list.map((c) => ({
        ...c,
        d: buildCloudPath(c.cx, c.cy, c.rx, c.ry, c.lobes, c.seed, rough),
      }));

    return {
      c2: mapPaths(cloud2),
      c3: mapPaths(cloud3),
      c4: mapPaths(cloud4),
      c5: mapPaths(cloud5),
      leaves2: buildPerimeterLeaves(cloud2, 5, 610),
      leaves3: buildPerimeterLeaves(cloud3, 6, 620),
      leaves4: buildPerimeterLeaves(cloud4, 7, 630),
      leaves5: buildPerimeterLeaves(cloud5, 8, 640),
      pine2: [
        buildPineBoughPath(160, 128, 188, 38, 6, 701),
        buildPineBoughPath(160, 108, 160, 27, 5, 702),
      ],
      pine3: [
        buildPineBoughPath(160, 126, 198, 56, 8, 711),
        buildPineBoughPath(160, 98, 166, 46, 7, 712),
        buildPineBoughPath(160, 72, 134, 34, 6, 713),
      ],
      pine4: [
        buildPineBoughPath(160, 136, 208, 74, 10, 721),
        buildPineBoughPath(160, 102, 174, 62, 8, 722),
        buildPineBoughPath(160, 72, 140, 48, 7, 723),
        buildPineBoughPath(160, 44, 106, 33, 6, 724),
      ],
      pine5: [
        buildPineBoughPath(160, 140, 214, 88, 11, 731),
        buildPineBoughPath(160, 108, 180, 76, 10, 732),
        buildPineBoughPath(160, 78, 146, 62, 8, 733),
        buildPineBoughPath(160, 50, 114, 46, 7, 734),
        buildPineBoughPath(160, 28, 84, 31, 6, 735),
      ],
    };
  }, [species]);

  const activeClouds =
    stage === 5 ? shapes.c5 : stage === 4 ? shapes.c4 : stage === 3 ? shapes.c3 : shapes.c2;
  const activeLeaves =
    stage === 5 ? shapes.leaves5 : stage === 4 ? shapes.leaves4 : stage === 3 ? shapes.leaves3 : shapes.leaves2;
  const leafStride = drought > 0.55 ? 2 : 1;

  const barkGradId = `${uid}-bark`;
  const soilGradId = `${uid}-soil`;
  const shadowGradId = `${uid}-shadow`;
  const canopyGradId = `${uid}-canopy`;
  const skyGradId = `${uid}-sky`;
  const celestialGlowId = `${uid}-cglow`;
  const skyClipId = `${uid}-clip`;
  const moonMaskId = `${uid}-moon`;

  const fruitCoords =
    stage === 5
      ? [
          { x: 98, y: 146 },
          { x: 132, y: 112 },
          { x: 168, y: 92 },
          { x: 204, y: 120 },
          { x: 230, y: 148 },
          { x: 152, y: 142 },
          { x: 186, y: 150 },
          { x: 114, y: 88 },
          { x: 196, y: 80 },
        ]
      : [
          { x: 108, y: 140 },
          { x: 146, y: 116 },
          { x: 176, y: 92 },
          { x: 206, y: 128 },
          { x: 158, y: 146 },
        ];

  const pineFruitCoords =
    stage === 5
      ? [
          { x: 118, y: 182 },
          { x: 196, y: 176 },
          { x: 136, y: 146 },
          { x: 186, y: 138 },
          { x: 146, y: 110 },
          { x: 176, y: 98 },
        ]
      : [
          { x: 124, y: 172 },
          { x: 192, y: 168 },
          { x: 142, y: 134 },
          { x: 176, y: 122 },
        ];

  const blossomScatter = [
    { x: 108, y: 124, scale: 0.9, rot: 12 },
    { x: 140, y: 92, scale: 1.0, rot: 40 },
    { x: 174, y: 78, scale: 0.85, rot: 68 },
    { x: 212, y: 112, scale: 0.95, rot: 24 },
    { x: 92, y: 152, scale: 0.8, rot: 52 },
    { x: 228, y: 146, scale: 0.85, rot: 30 },
    { x: 158, y: 132, scale: 0.9, rot: 15 },
    { x: 192, y: 142, scale: 0.78, rot: 60 },
  ];

  const fallenCoords = [
    { x: 102, y: 254, r: -18 },
    { x: 128, y: 261, r: 22 },
    { x: 196, y: 257, r: -28 },
    { x: 222, y: 251, r: 14 },
    { x: 148, y: 266, r: 8 },
    { x: 178, y: 263, r: -12 },
  ];

  // Dirección de la luz coherente con la posición del sol/luna
  const canopyGradX1 = sky.celestialX < 160 ? '14%' : '86%';
  const canopyGradX2 = sky.celestialX < 160 ? '86%' : '14%';

  if (liveHour === null) {
    return (
      <div
        className={`${
          compact ? 'w-20 h-20' : 'w-full max-w-[348px] aspect-[320/314]'
        } rounded-2xl bg-neutral-900/60`}
        aria-hidden="true"
      />
    );
  }

  return (
    <>
      {!compact && (
        <style>{`
          @keyframes salmos-trunk-wind {
            0% { transform: rotate(0deg); }
            24% { transform: rotate(1.15deg); }
            48% { transform: rotate(-0.35deg); }
            72% { transform: rotate(1.55deg); }
            100% { transform: rotate(0deg); }
          }
          @keyframes salmos-canopy-wind {
            0% { transform: rotate(0deg) skewX(0deg); }
            22% { transform: rotate(1.8deg) skewX(-2.2deg); }
            45% { transform: rotate(-0.5deg) skewX(0.9deg); }
            68% { transform: rotate(2.7deg) skewX(-3.4deg); }
            84% { transform: rotate(0.9deg) skewX(-1.1deg); }
            100% { transform: rotate(0deg) skewX(0deg); }
          }
          @keyframes salmos-grass-wind {
            0%, 100% { transform: skewX(0deg); }
            35% { transform: skewX(-11deg); }
            65% { transform: skewX(-4deg); }
            82% { transform: skewX(-14deg); }
          }
          @keyframes salmos-wind-streak {
            0% { transform: translateX(-110px); opacity: 0; }
            20% { opacity: 0.42; }
            70% { opacity: 0.25; }
            100% { transform: translateX(350px); opacity: 0; }
          }
          @keyframes salmos-sun-spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
          @keyframes salmos-star-twinkle {
            0%, 100% { opacity: 0.28; }
            50% { opacity: 0.95; }
          }
          @keyframes salmos-water-drop {
            0% { transform: translateY(0px) scaleY(0.8); opacity: 0; }
            18% { opacity: 0.9; }
            100% { transform: translateY(158px) scaleY(1.15); opacity: 0; }
          }
          @keyframes salmos-water-ripple {
            0% { rx: 6; ry: 2; opacity: 0.75; }
            100% { rx: 38; ry: 8; opacity: 0; }
          }
          @keyframes salmos-leaf-drift {
            0% { transform: translate(-10px, 0px) rotate(0deg); opacity: 0; }
            14% { opacity: 0.88; }
            78% { opacity: 0.72; }
            100% { transform: translate(86px, 84px) rotate(185deg); opacity: 0; }
          }
          @media (prefers-reduced-motion: reduce) {
            .salmos-anim { animation: none !important; }
          }
        `}</style>
      )}

      <svg
        viewBox="0 0 320 314"
        className={`${
          compact ? 'w-20 h-20' : 'w-full max-w-[348px] h-auto'
        } select-none rounded-2xl`}
        aria-label={`Árbol ${species} en etapa ${stage} de ${sky.isDay ? 'día' : 'noche'}`}
      >
        <defs>
          <clipPath id={skyClipId}>
            <rect x="0" y="0" width="320" height="314" rx={compact ? 42 : 18} />
          </clipPath>

          <linearGradient id={skyGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={sky.topColor} />
            <stop offset="62%" stopColor={sky.midColor} />
            <stop offset="100%" stopColor={sky.horizonColor} />
          </linearGradient>

          <radialGradient id={celestialGlowId} cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              stopColor={sky.glowColor}
              stopOpacity={sky.isDay ? '0.62' : '0.4'}
            />
            <stop
              offset="42%"
              stopColor={sky.glowColor}
              stopOpacity={sky.isDay ? '0.2' : '0.12'}
            />
            <stop offset="100%" stopColor={sky.glowColor} stopOpacity="0" />
          </radialGradient>

          <mask id={moonMaskId}>
            <rect x="0" y="0" width="320" height="314" fill="black" />
            <circle cx={sky.celestialX} cy={sky.celestialY} r="13.5" fill="white" />
            <circle
              cx={sky.celestialX + 6}
              cy={sky.celestialY - 4}
              r="11.5"
              fill="black"
            />
          </mask>

          <linearGradient id={barkGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={p.trunkLight} />
            <stop offset="38%" stopColor={p.trunkMid} />
            <stop offset="100%" stopColor={p.trunkDark} />
          </linearGradient>

          <radialGradient id={soilGradId} cx="46%" cy="32%" r="62%">
            <stop offset="0%" stopColor={p.soilTop} />
            <stop offset="55%" stopColor={p.soilMid} />
            <stop offset="100%" stopColor={p.soilDark} />
          </radialGradient>

          <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.58" />
            <stop offset="65%" stopColor="#000000" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>

          <linearGradient
            id={canopyGradId}
            x1={canopyGradX1}
            y1="8%"
            x2={canopyGradX2}
            y2="95%"
          >
            <stop offset="0%" stopColor={p.light} />
            <stop offset="48%" stopColor={p.main} />
            <stop offset="100%" stopColor={p.dark} />
          </linearGradient>
        </defs>

        <g clipPath={`url(#${skyClipId})`}>
          {/* FONDO DE CIELO DINÁMICO SEGÚN LA HORA */}
          <rect x="0" y="0" width="320" height="314" fill={`url(#${skyGradId})`} />

          {/* Horizonte suave oscuro en la base para encajar con la interfaz */}
          <rect
            x="0"
            y="246"
            width="320"
            height="68"
            fill="#0a0a0a"
            opacity={sky.isDay ? 0.25 : 0.4}
          />

          {/* ESTRELLAS EN LA NOCHE */}
          {!sky.isDay && (
            <g>
              {STARS.slice(0, compact ? 5 : STARS.length).map((st, i) => (
                <circle
                  key={`st-${i}`}
                  cx={st.x}
                  cy={st.y}
                  r={compact ? st.r * 1.4 : st.r}
                  fill="#f8fafc"
                  className="salmos-anim"
                  style={
                    compact
                      ? { opacity: 0.75 }
                      : {
                          animation: `salmos-star-twinkle ${3.2 + (i % 3) * 0.9}s ease-in-out ${st.d} infinite`,
                        }
                  }
                />
              ))}
            </g>
          )}

          {/* SOL (DÍA) O LUNA (NOCHE) */}
          <g>
            <circle
              cx={sky.celestialX}
              cy={sky.celestialY}
              r={sky.isDay ? 46 : 38}
              fill={`url(#${celestialGlowId})`}
            />

            {sky.isDay ? (
              <g>
                {!compact && (
                  <g
                    className="salmos-anim"
                    style={{
                      transformBox: 'view-box',
                      transformOrigin: `${sky.celestialX}px ${sky.celestialY}px`,
                      animation: 'salmos-sun-spin 55s linear infinite',
                    }}
                  >
                    {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                      <line
                        key={deg}
                        x1={sky.celestialX}
                        y1={sky.celestialY - 21}
                        x2={sky.celestialX}
                        y2={sky.celestialY - 15}
                        stroke={sky.phase === 'day' ? '#fef08a' : '#fdba74'}
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        opacity="0.65"
                        transform={`rotate(${deg} ${sky.celestialX} ${sky.celestialY})`}
                      />
                    ))}
                  </g>
                )}
                <circle
                  cx={sky.celestialX}
                  cy={sky.celestialY}
                  r={compact ? 14 : 12.5}
                  fill={sky.phase === 'day' ? '#fde047' : '#fb923c'}
                />
                <circle
                  cx={sky.celestialX - 3}
                  cy={sky.celestialY - 3}
                  r={compact ? 7 : 6}
                  fill="#fef9c3"
                  opacity="0.55"
                />
              </g>
            ) : (
              <g mask={`url(#${moonMaskId})`}>
                <circle
                  cx={sky.celestialX}
                  cy={sky.celestialY}
                  r={compact ? 15 : 13.5}
                  fill="#e2e8f0"
                />
                <circle
                  cx={sky.celestialX - 5}
                  cy={sky.celestialY + 4}
                  r="2.6"
                  fill="#cbd5e1"
                  opacity="0.55"
                />
                <circle
                  cx={sky.celestialX - 7}
                  cy={sky.celestialY - 3}
                  r="1.7"
                  fill="#cbd5e1"
                  opacity="0.45"
                />
              </g>
            )}
          </g>

          {/* RÁFAGAS DE VIENTO SUTILES (solo vista principal) */}
          {!compact && (
            <g fill="none" stroke={sky.windColor} strokeLinecap="round">
              <path
                d="M-30,96 Q16,88 54,96 T128,94"
                strokeWidth="1.4"
                className="salmos-anim"
                style={{ animation: 'salmos-wind-streak 7.2s ease-in-out 0s infinite' }}
              />
              <path
                d="M-40,148 Q12,138 62,148 T140,144"
                strokeWidth="1.2"
                className="salmos-anim"
                style={{ animation: 'salmos-wind-streak 8.6s ease-in-out 2.5s infinite' }}
              />
              <path
                d="M-20,210 Q18,203 52,211"
                strokeWidth="1.1"
                className="salmos-anim"
                style={{ animation: 'salmos-wind-streak 6.4s ease-in-out 4.3s infinite' }}
              />
            </g>
          )}

          {/* ESCENA DE SUELO Y ÁRBOL (desplazada 18px abajo para aire en el cielo) */}
          <g transform="translate(0 18)">
            {/* Montículo de tierra con relieve */}
            <ellipse cx="160" cy="256" rx="108" ry="23" fill={`url(#${soilGradId})`} />
            <ellipse
              cx="160"
              cy="251"
              rx="92"
              ry="15"
              fill={p.grassDark}
              opacity={stage >= 1 ? 0.56 : 0.16}
            />
            <ellipse
              cx="154"
              cy="249"
              rx="68"
              ry="10"
              fill={p.grassLight}
              opacity={stage >= 2 ? 0.36 : 0.1}
            />

            {/* Sombra de contacto de la copa y tronco */}
            <ellipse
              cx="168"
              cy="252"
              rx={stage === 0 ? 18 : stage === 1 ? 26 : 36 + stage * 11}
              ry={stage <= 1 ? 6 : 11}
              fill={`url(#${shadowGradId})`}
            />

            {/* Rocas pequeñas y grietas por sequía */}
            {!compact && (
              <g>
                <ellipse cx="118" cy="260" rx="5.5" ry="2.8" fill="#57534e" opacity="0.65" />
                <ellipse cx="123" cy="262" rx="3.2" ry="1.8" fill="#78716c" opacity="0.55" />
                <ellipse cx="204" cy="258" rx="4.8" ry="2.4" fill="#44403c" opacity="0.65" />
                {overdueCount > 0 && (
                  <g
                    stroke="#261c14"
                    strokeWidth="1.2"
                    fill="none"
                    strokeLinecap="round"
                    opacity="0.7"
                  >
                    <path d="M98,256 L112,259 L106,264" />
                    <path d="M214,254 L203,259 L210,265" />
                    <path d="M168,263 L179,265 L186,269" />
                  </g>
                )}
              </g>
            )}

            {/* ÁRBOL PRINCIPAL CON VAIVÉN DE TRONCO POR EL VIENTO */}
            <g
              className={compact ? undefined : 'salmos-anim'}
              style={
                compact
                  ? undefined
                  : {
                      transformBox: 'view-box',
                      transformOrigin: '160px 249px',
                      animation: 'salmos-trunk-wind 6.8s ease-in-out infinite',
                    }
              }
            >
              {/* ETAPA 0: SEMILLA */}
              {stage === 0 && (
                <g>
                  <ellipse cx="160" cy="248" rx="22" ry="6.5" fill={p.soilDark} />
                  <g transform="translate(160 241) rotate(-18)">
                    <path
                      d="M0,-12 C8,-9 10,4 0,11 C-10,4 -8,-9 0,-12 Z"
                      fill="#8c5a2b"
                      stroke="#4a2c12"
                      strokeWidth="1.4"
                    />
                    <path d="M-2,-9 C-4,-3 -3,3 0,8" stroke="#c08e57" strokeWidth="1.3" fill="none" opacity="0.7" />
                    <path d="M1,-10 C3,-4 2,2 0,8" stroke="#3b220d" strokeWidth="0.9" fill="none" opacity="0.75" />
                  </g>
                  <path
                    d="M158,230 Q162,220 169,223"
                    stroke="#86efac"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    fill="none"
                  />
                  {!compact && <circle cx="169" cy="223" r="1.8" fill="#dcfce7" opacity="0.85" />}
                </g>
              )}

              {/* ETAPA 1: BROTE */}
              {stage === 1 && (
                <g>
                  <ellipse cx="151" cy="247" rx="5.5" ry="3.2" fill="#6b4423" transform="rotate(-16 151 247)" />
                  <path
                    d="M160,249 C156,232 162,212 160,194"
                    stroke={p.dark}
                    strokeWidth="5.2"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M159,247 C155,231 160,213 159,196"
                    stroke={p.light}
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.55"
                  />
                  <g
                    className={compact ? undefined : 'salmos-anim'}
                    style={
                      compact
                        ? undefined
                        : {
                            transformBox: 'view-box',
                            transformOrigin: '160px 218px',
                            animation: 'salmos-canopy-wind 4.8s ease-in-out infinite',
                          }
                    }
                  >
                    <g transform="translate(159 221) rotate(-18)">
                      <path d="M0,0 C-14,-4 -24,-18 -19,-26 C-8,-26 -1,-12 0,0 Z" fill={p.main} />
                      <path d="M0,0 Q-9,-12 -16,-22" stroke={p.light} strokeWidth="1.2" fill="none" opacity="0.65" />
                    </g>
                    <g transform="translate(160 212) rotate(14)">
                      <path d="M0,0 C14,-4 24,-18 19,-26 C8,-26 1,-12 0,0 Z" fill={p.light} />
                      <path d="M0,0 Q9,-12 16,-22" stroke={p.rim} strokeWidth="1.1" fill="none" opacity="0.65" />
                    </g>
                    <path d="M160,196 C156,188 158,181 161,181 C164,183 163,190 160,196 Z" fill={p.rim} />
                  </g>
                </g>
              )}

              {/* ETAPA 2: PLÁNTULA */}
              {stage === 2 && (
                <g>
                  <path
                    d="M155,250 Q157,210 158,166 L162,166 Q164,210 167,250 Z"
                    fill={`url(#${barkGradId})`}
                  />
                  <path d="M159,208 Q144,196 132,182" stroke={p.trunkDark} strokeWidth="3.8" strokeLinecap="round" fill="none" />
                  <path d="M161,196 Q178,184 190,172" stroke={p.trunkMid} strokeWidth="3.6" strokeLinecap="round" fill="none" />

                  <g
                    className={compact ? undefined : 'salmos-anim'}
                    style={
                      compact
                        ? undefined
                        : {
                            transformBox: 'view-box',
                            transformOrigin: '160px 186px',
                            animation: 'salmos-canopy-wind 5.2s ease-in-out infinite',
                          }
                    }
                  >
                    {isPine ? (
                      <>
                        <path d={shapes.pine2[0]} fill={p.deep} />
                        <path
                          d={shapes.pine2[0]}
                          fill={`url(#${canopyGradId})`}
                          opacity="0.88"
                          transform="translate(-2 -2) scale(0.98 0.96)"
                          style={{ transformOrigin: '160px 160px' }}
                        />
                        <path d={shapes.pine2[1]} fill={`url(#${canopyGradId})`} />
                      </>
                    ) : (
                      <>
                        {shapes.c2.map((c, idx) => (
                          <path key={`s2d-${idx}`} d={c.d} fill={idx === 2 ? p.main : p.dark} />
                        ))}
                        {shapes.c2.map((c, idx) => (
                          <path
                            key={`s2l-${idx}`}
                            d={c.d}
                            fill={`url(#${canopyGradId})`}
                            transform={`translate(${idx === 0 ? -2 : 0} -3) scale(0.84)`}
                            style={{ transformOrigin: `${c.cx}px ${c.cy}px` }}
                            opacity="0.88"
                          />
                        ))}
                      </>
                    )}

                    {!compact &&
                      shapes.leaves2
                        .filter((_, i) => i % leafStride === 0)
                        .map((spec, i) => (
                          <LeafGlyph key={`l2-${i}`} species={species} spec={spec} palette={p} />
                        ))}
                  </g>
                </g>
              )}

              {/* ETAPA 3, 4 y 5 */}
              {stage >= 3 && (
                <g>
                  {/* Capa 1: Follaje trasero profundo (con vaivén propio) */}
                  {!isPine && (
                    <g
                      className={compact ? undefined : 'salmos-anim'}
                      style={
                        compact
                          ? { opacity: 0.96 }
                          : {
                              opacity: 0.96,
                              transformBox: 'view-box',
                              transformOrigin: '160px 176px',
                              animation: 'salmos-canopy-wind 5.9s ease-in-out -0.6s infinite',
                            }
                      }
                    >
                      {activeClouds.slice(0, 3).map((c, idx) => (
                        <path
                          key={`bg-${idx}`}
                          d={c.d}
                          fill={p.deep}
                          transform="translate(2 7) scale(1.03)"
                          style={{ transformOrigin: `${c.cx}px ${c.cy}px` }}
                        />
                      ))}
                    </g>
                  )}

                  {/* Capa 2: Raíces, tronco orgánico, corteza y ramas */}
                  {stage === 3 ? (
                    <g>
                      <path
                        d="M148,251 Q153,204 155,152 L166,152 Q168,204 174,251 Z"
                        fill={`url(#${barkGradId})`}
                      />
                      <path d="M150,248 Q137,249 128,255" stroke={p.trunkDark} strokeWidth="4.8" strokeLinecap="round" fill="none" />
                      <path d="M171,248 Q185,249 194,255" stroke={p.trunkMid} strokeWidth="4.8" strokeLinecap="round" fill="none" />
                      <path d="M156,194 Q136,178 118,164" stroke={p.trunkDark} strokeWidth="6" strokeLinecap="round" fill="none" />
                      <path d="M164,186 Q186,170 206,158" stroke={p.trunkMid} strokeWidth="5.8" strokeLinecap="round" fill="none" />
                      <path d="M159,168 L156,144" stroke={p.trunkDark} strokeWidth="4.2" strokeLinecap="round" fill="none" />
                    </g>
                  ) : (
                    <g>
                      <path
                        d="M142,248 C126,247 110,251 98,258"
                        stroke={`url(#${barkGradId})`}
                        strokeWidth={stage === 5 ? 9 : 7}
                        strokeLinecap="round"
                        fill="none"
                      />
                      <path
                        d="M152,250 C145,254 139,259 135,263"
                        stroke={p.trunkMid}
                        strokeWidth="4.5"
                        strokeLinecap="round"
                        fill="none"
                      />
                      <path
                        d="M179,248 C196,247 212,251 224,258"
                        stroke={p.trunkDark}
                        strokeWidth={stage === 5 ? 9 : 7}
                        strokeLinecap="round"
                        fill="none"
                      />

                      {species === 'olivo' ? (
                        <path
                          d="M138,252 C146,220 142,190 148,148 L173,148 C172,188 181,222 186,252 Z"
                          fill={`url(#${barkGradId})`}
                        />
                      ) : species === 'cerezo' ? (
                        <path
                          d="M142,252 C152,216 146,184 150,146 L172,146 C171,182 178,218 182,252 Z"
                          fill={`url(#${barkGradId})`}
                        />
                      ) : isPine ? (
                        <path
                          d="M146,252 C151,210 153,168 156,92 L164,92 C167,168 170,210 176,252 Z"
                          fill={`url(#${barkGradId})`}
                        />
                      ) : (
                        <path
                          d="M138,253 C147,214 148,180 149,142 L174,142 C175,180 177,214 186,253 Z"
                          fill={`url(#${barkGradId})`}
                        />
                      )}

                      {!compact && (
                        <g stroke={p.trunkLine} strokeLinecap="round" fill="none" opacity="0.42">
                          {species === 'cerezo' ? (
                            <>
                              <line x1="152" y1="226" x2="164" y2="226" strokeWidth="1.4" />
                              <line x1="156" y1="208" x2="169" y2="208" strokeWidth="1.3" />
                              <line x1="153" y1="190" x2="163" y2="190" strokeWidth="1.2" />
                              <line x1="159" y1="172" x2="170" y2="172" strokeWidth="1.2" />
                            </>
                          ) : (
                            <>
                              <path d="M153,245 C155,215 154,186 156,158" strokeWidth="1.5" />
                              <path d="M161,247 C160,214 163,190 162,155" strokeWidth="1.8" />
                              <path d="M169,244 C168,216 167,192 169,162" strokeWidth="1.3" />
                              <ellipse cx="158" cy="204" rx="2.6" ry="4.5" strokeWidth="1.2" />
                            </>
                          )}
                        </g>
                      )}

                      {!isPine && (
                        <g strokeLinecap="round" fill="none">
                          <path
                            d="M150,188 C128,176 108,162 88,148"
                            stroke={`url(#${barkGradId})`}
                            strokeWidth={stage === 5 ? 10 : 8.5}
                          />
                          <path d="M118,168 Q106,152 96,136" stroke={p.trunkDark} strokeWidth="4.2" />
                          <path
                            d="M170,180 C196,168 216,154 236,142"
                            stroke={p.trunkDark}
                            strokeWidth={stage === 5 ? 9.5 : 8}
                          />
                          <path d="M202,162 Q212,146 220,128" stroke={p.trunkDark} strokeWidth="4" />
                          <path d="M158,158 Q144,132 134,116" stroke={p.trunkMid} strokeWidth="5.4" />
                          <path d="M164,154 Q178,128 188,112" stroke={p.trunkDark} strokeWidth="5" />
                        </g>
                      )}
                    </g>
                  )}

                  {/* Capa 3+: Follaje frontal con ondeo de viento independiente */}
                  <g
                    className={compact ? undefined : 'salmos-anim'}
                    style={
                      compact
                        ? undefined
                        : {
                            transformBox: 'view-box',
                            transformOrigin: isPine ? '160px 210px' : '160px 168px',
                            animation: 'salmos-canopy-wind 5.4s ease-in-out infinite',
                          }
                    }
                  >
                    {isPine ? (
                      <g>
                        {(stage === 5 ? shapes.pine5 : stage === 4 ? shapes.pine4 : shapes.pine3).map(
                          (boughD, idx, arr) => (
                            <g key={`pb-${idx}`}>
                              <path d={boughD} fill={p.deep} transform="translate(1 5)" />
                              <path
                                d={boughD}
                                fill={idx === arr.length - 1 ? p.light : `url(#${canopyGradId})`}
                              />
                              <path
                                d={boughD}
                                fill={p.rim}
                                opacity={0.18 + (idx / arr.length) * 0.16}
                                transform="translate(-3 -3) scale(0.84 0.72)"
                                style={{ transformOrigin: `160px ${160 - idx * 24}px` }}
                              />
                            </g>
                          )
                        )}

                        {!compact &&
                          shapes.leaves3
                            .filter((_, i) => i % (leafStride === 2 ? 3 : 2) === 0)
                            .map((spec, i) => (
                              <LeafGlyph
                                key={`pl-${i}`}
                                species="pino"
                                spec={{ ...spec, y: spec.y + 8 }}
                                palette={p}
                              />
                            ))}

                        {showFruits &&
                          pineFruitCoords
                            .slice(0, showExtraFruits ? pineFruitCoords.length : 4)
                            .map((pt, i) => (
                              <SpeciesFruit key={`pf-${i}`} species="pino" x={pt.x} y={pt.y} palette={p} />
                            ))}
                      </g>
                    ) : (
                      <g>
                        {activeClouds.map((c, idx) => (
                          <path key={`cm-${idx}`} d={c.d} fill={idx < 3 ? p.dark : p.main} />
                        ))}

                        {activeClouds.map((c, idx) => (
                          <path
                            key={`cl-${idx}`}
                            d={c.d}
                            fill={`url(#${canopyGradId})`}
                            transform="translate(-2.5 -4) scale(0.86)"
                            style={{ transformOrigin: `${c.cx}px ${c.cy}px` }}
                            opacity={idx < 2 ? 0.76 : 0.94}
                          />
                        ))}

                        {activeClouds.slice(3).map((c, idx) => (
                          <path
                            key={`cr-${idx}`}
                            d={c.d}
                            fill={p.rim}
                            transform="translate(-4 -7) scale(0.58)"
                            style={{ transformOrigin: `${c.cx}px ${c.cy}px` }}
                            opacity={0.28 * (1 - drought * 0.6)}
                          />
                        ))}

                        {!compact &&
                          activeLeaves
                            .filter((_, i) => i % leafStride === 0)
                            .map((spec, i) => (
                              <LeafGlyph key={`lf-${i}`} species={species} spec={spec} palette={p} />
                            ))}

                        {species === 'cerezo' && stage >= 3 && healthPercent >= 65 && !compact && (
                          <g>
                            {blossomScatter
                              .slice(0, stage === 3 ? 4 : blossomScatter.length)
                              .map((b, i) => (
                                <SakuraBlossom
                                  key={`sb-${i}`}
                                  {...b}
                                  color={p.accent}
                                  center="#f59e0b"
                                />
                              ))}
                          </g>
                        )}

                        {showFruits &&
                          fruitCoords
                            .slice(0, showExtraFruits ? fruitCoords.length : 5)
                            .map((pt, i) => (
                              <SpeciesFruit key={`fr-${i}`} species={species} x={pt.x} y={pt.y} palette={p} />
                            ))}
                      </g>
                    )}
                  </g>
                </g>
              )}
            </g>

            {/* Briznas de hierba ondeando en la base */}
            {!compact && stage >= 2 && (
              <g
                fill="none"
                strokeLinecap="round"
                strokeWidth="2"
                className="salmos-anim"
                style={{
                  transformBox: 'view-box',
                  transformOrigin: '160px 252px',
                  animation: 'salmos-grass-wind 4.4s ease-in-out infinite',
                }}
              >
                <path d="M104,252 Q100,242 96,238" stroke={p.grassLight} />
                <path d="M108,252 Q110,240 113,237" stroke={p.grassDark} />
                <path d="M210,250 Q212,240 216,237" stroke={p.grassLight} />
                <path d="M215,252 Q220,243 224,241" stroke={p.grassDark} />
                {healthPercent >= 82 && stage >= 4 && (
                  <>
                    <circle cx="96" cy="238" r="1.8" fill={species === 'cerezo' ? '#fbcfe8' : '#fef08a'} stroke="none" />
                    <circle cx="216" cy="237" r="1.6" fill={species === 'cerezo' ? '#fbcfe8' : '#fef08a'} stroke="none" />
                  </>
                )}
              </g>
            )}

            {/* Hojas secas o pétalos en el suelo */}
            {!compact && stage >= 3 && (species === 'cerezo' || drought > 0.35 || overdueCount > 0) && (
              <g opacity={species === 'cerezo' ? 0.85 : 0.72}>
                {fallenCoords.slice(0, overdueCount > 0 ? 6 : 4).map((fl, i) => (
                  <ellipse
                    key={`fl-${i}`}
                    cx={fl.x}
                    cy={fl.y}
                    rx="3.8"
                    ry="1.8"
                    fill={p.fallenLeaf}
                    transform={`rotate(${fl.r} ${fl.x} ${fl.y})`}
                  />
                ))}
              </g>
            )}

            {/* Hojas / pétalos llevados por el viento */}
            {!compact && stage >= 3 && (
              <g>
                {[
                  { x: 118, y: 152, delay: '0s', dur: '6.4s' },
                  { x: 172, y: 138, delay: '2.2s', dur: '7.1s' },
                  { x: 146, y: 168, delay: '4.1s', dur: '6.8s' },
                ].map((pt, i) => (
                  <ellipse
                    key={`dp-${i}`}
                    cx={pt.x}
                    cy={pt.y}
                    rx={species === 'cerezo' ? 2.6 : 2.9}
                    ry={species === 'cerezo' ? 1.5 : 1.3}
                    fill={species === 'cerezo' ? p.accent : p.light}
                    className="salmos-anim"
                    style={{
                      animation: `salmos-leaf-drift ${pt.dur} linear ${pt.delay} infinite`,
                    }}
                  />
                ))}
              </g>
            )}

            {/* Animación de riego */}
            {isWatering && (
              <g>
                {[116, 138, 156, 174, 192, 210].map((x, idx) => (
                  <path
                    key={`wd-${x}`}
                    d={`M${x},86 C${x - 3},92 ${x - 3.5},96 ${x},98 C${x + 3.5},96 ${x + 3},92 ${x},86 Z`}
                    fill="#38bdf8"
                    style={{
                      animation: `salmos-water-drop 860ms ease-in ${idx * 85}ms forwards`,
                    }}
                  />
                ))}
                <ellipse
                  cx="160"
                  cy="251"
                  rx="6"
                  ry="2"
                  fill="none"
                  stroke="#7dd3fc"
                  strokeWidth="1.6"
                  style={{ animation: 'salmos-water-ripple 900ms ease-out 700ms forwards' }}
                />
                <ellipse
                  cx="160"
                  cy="251"
                  rx="6"
                  ry="2"
                  fill="none"
                  stroke="#bae6fd"
                  strokeWidth="1.2"
                  style={{ animation: 'salmos-water-ripple 950ms ease-out 880ms forwards' }}
                />
              </g>
            )}
          </g>
        </g>
      </svg>
    </>
  );
}
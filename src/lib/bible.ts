import { Verse } from '@/types/devotional';

export const BIBLE_VERSIONS = {
  RV1960: 'Reina-Valera 1960',
  NTV: 'Nueva Traducción Viviente',
  LBLA: 'La Biblia de las Américas',
  DHH: 'Dios Habla Hoy',
} as const;

export type BibleVersion = keyof typeof BIBLE_VERSIONS;

const START_DATE = '2026-11-16'; // Lunes 16/11/2026 = Salmo 1 (Luis)
const MS_PER_DAY = 86_400_000;

function parseUTCDate(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function getPsalmNumberForDate(dateStr: string): number {
  const daysElapsed = Math.round(
    (parseUTCDate(dateStr) - parseUTCDate(START_DATE)) / MS_PER_DAY
  );
  return (((daysElapsed % 150) + 150) % 150) + 1;
}

export function shiftDate(dateStr: string, deltaDays: number): string {
  const shifted = new Date(parseUTCDate(dateStr) + deltaDays * MS_PER_DAY);
  return shifted.toISOString().slice(0, 10);
}

export function formatDateLabelEs(dateStr: string, todayStr?: string): string {
  if (todayStr) {
    if (dateStr === todayStr) return 'Hoy';
    if (dateStr === shiftDate(todayStr, -1)) return 'Ayer';
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return dateObj.toLocaleDateString('es-MX', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export interface UpcomingTurn {
  psalm_number: number;
  assigned_date: string;
  formatted_date: string;
  days_until: number;
}

export function getUpcomingTurnsForMember(
  activeMembersOrdered: { id: string; name: string }[],
  targetMemberId: string,
  todayStr: string,
  todayCompleted: boolean,
  count = 2
): UpcomingTurn[] {
  const total = activeMembersOrdered.length;
  if (total === 0) return [];

  const startMs = parseUTCDate(START_DATE);
  const todayMs = parseUTCDate(todayStr);
  const startOffset = todayCompleted ? 1 : 0;
  const upcoming: UpcomingTurn[] = [];

  for (let offset = startOffset; offset <= 90 && upcoming.length < count; offset++) {
    const currentMs = todayMs + offset * MS_PER_DAY;
    const daysElapsed = Math.round((currentMs - startMs) / MS_PER_DAY);
    const memberIndex = ((daysElapsed % total) + total) % total;

    if (activeMembersOrdered[memberIndex]?.id === targetMemberId) {
      const dateStr = new Date(currentMs).toISOString().slice(0, 10);
      const psalmNumber = (((daysElapsed % 150) + 150) % 150) + 1;

      upcoming.push({
        psalm_number: psalmNumber,
        assigned_date: dateStr,
        formatted_date: formatDateLabelEs(dateStr, todayStr),
        days_until: offset,
      });
    }
  }

  return upcoming;
}

export function parseBibleVersion(raw?: string): BibleVersion {
  if (raw === 'RVR1960') return 'RV1960';
  if (raw && raw in BIBLE_VERSIONS) {
    return raw as BibleVersion;
  }
  return 'RV1960';
}

async function fetchFromBolls(
  version: BibleVersion,
  psalmNumber: number
): Promise<Verse[]> {
  const res = await fetch(
    `https://bolls.life/get-text/${version}/19/${psalmNumber}/`,
    {
      next: { revalidate: 60 * 60 * 24 * 30 },
    }
  );

  if (!res.ok) return [];

  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return [];

  return data.map((item: { verse: number; text: string }) => ({
    verse: item.verse,
    text: item.text
      .replace(/<S>\d+<\/S>/gi, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  }));
}

export async function getPsalmVerses(
  psalmNumber: number,
  version: BibleVersion = 'RV1960'
): Promise<Verse[]> {
  try {
    const verses = await fetchFromBolls(version, psalmNumber);
    if (verses.length > 0) return verses;

    if (version !== 'RV1960') {
      const fallback = await fetchFromBolls('RV1960', psalmNumber);
      if (fallback.length > 0) return fallback;
    }

    throw new Error('Sin resultados');
  } catch {
    return [
      {
        verse: 1,
        text: 'No se pudo cargar el texto bíblico en este momento. Verifica tu conexión e intenta de nuevo.',
      },
    ];
  }
}

export function getTodayLocalDate(): string {
  return new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/Tijuana',
  });
}
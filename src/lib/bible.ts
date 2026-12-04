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
export const DAYS_PER_CYCLE = 152; // 150 Salmos + 2 días extra por dividir el Salmo 119 en 3 partes

export interface VerseRange {
  start: number;
  end: number;
  part: number;
  totalParts: number;
  label: string;
}

export interface CycleSlotInfo {
  dayIndexInCycle: number; // 0 a 151
  cycleNumber: number;
  psalm_number: number;
  verseRange: VerseRange | null;
}

export interface ScheduleItem {
  assigned_date: string;
  day_number: number; // 1 a 152
  cycle_number: number;
  psalm_number: number;
  verseRange: VerseRange | null;
  member: {
    id: string;
    name: string;
    avatar_color: string;
  };
  date_label: string;
  month_label: string;
  is_today: boolean;
  is_past: boolean;
}

function parseUTCDate(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function shiftDate(dateStr: string, deltaDays: number): string {
  const shifted = new Date(parseUTCDate(dateStr) + deltaDays * MS_PER_DAY);
  return shifted.toISOString().slice(0, 10);
}

export function getCycleSlotInfo(dateStr: string): CycleSlotInfo {
  const daysElapsed = Math.round(
    (parseUTCDate(dateStr) - parseUTCDate(START_DATE)) / MS_PER_DAY
  );
  const dayIndexInCycle =
    ((daysElapsed % DAYS_PER_CYCLE) + DAYS_PER_CYCLE) % DAYS_PER_CYCLE;
  const cycleNumber = Math.max(1, Math.floor(daysElapsed / DAYS_PER_CYCLE) + 1);

  if (dayIndexInCycle < 118) {
    return {
      dayIndexInCycle,
      cycleNumber,
      psalm_number: dayIndexInCycle + 1,
      verseRange: null,
    };
  }

  if (dayIndexInCycle === 118) {
    return {
      dayIndexInCycle,
      cycleNumber,
      psalm_number: 119,
      verseRange: { start: 1, end: 56, part: 1, totalParts: 3, label: 'vv. 1–56' },
    };
  }

  if (dayIndexInCycle === 119) {
    return {
      dayIndexInCycle,
      cycleNumber,
      psalm_number: 119,
      verseRange: { start: 57, end: 112, part: 2, totalParts: 3, label: 'vv. 57–112' },
    };
  }

  if (dayIndexInCycle === 120) {
    return {
      dayIndexInCycle,
      cycleNumber,
      psalm_number: 119,
      verseRange: { start: 113, end: 176, part: 3, totalParts: 3, label: 'vv. 113–176' },
    };
  }

  return {
    dayIndexInCycle,
    cycleNumber,
    psalm_number: dayIndexInCycle - 1, // Salmos 120 al 150
    verseRange: null,
  };
}

export function getPsalmNumberForDate(dateStr: string): number {
  return getCycleSlotInfo(dateStr).psalm_number;
}

export function formatDateLabelEs(dateStr: string, todayStr?: string): string {
  if (todayStr) {
    if (dateStr === todayStr) return 'Hoy';
    if (dateStr === shiftDate(todayStr, -1)) return 'Ayer';
    if (dateStr === shiftDate(todayStr, 1)) return 'Mañana';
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

function formatMonthLabelEs(dateStr: string): string {
  const [y, m] = dateStr.split('-').map(Number);
  const dateObj = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  return dateObj.toLocaleDateString('es-MX', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
}

export function generateCycleSchedule(
  activeMembersOrdered: { id: string; name: string; avatar_color: string }[],
  todayStr: string,
  cycleNumber = 1
): ScheduleItem[] {
  const totalMembers = activeMembersOrdered.length;
  if (totalMembers === 0) return [];

  const cycleStartOffset = (cycleNumber - 1) * DAYS_PER_CYCLE;
  const items: ScheduleItem[] = [];

  for (let i = 0; i < DAYS_PER_CYCLE; i++) {
    const totalDaysFromStart = cycleStartOffset + i;
    const assignedDate = shiftDate(START_DATE, totalDaysFromStart);
    const slot = getCycleSlotInfo(assignedDate);
    const memberIndex =
      ((totalDaysFromStart % totalMembers) + totalMembers) % totalMembers;

    items.push({
      assigned_date: assignedDate,
      day_number: i + 1,
      cycle_number: cycleNumber,
      psalm_number: slot.psalm_number,
      verseRange: slot.verseRange,
      member: activeMembersOrdered[memberIndex],
      date_label: formatDateLabelEs(assignedDate, todayStr),
      month_label: formatMonthLabelEs(assignedDate),
      is_today: assignedDate === todayStr,
      is_past: assignedDate < todayStr,
    });
  }

  return items;
}

export interface UpcomingTurn {
  psalm_number: number;
  verse_label: string | null;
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
      const slot = getCycleSlotInfo(dateStr);

      upcoming.push({
        psalm_number: slot.psalm_number,
        verse_label: slot.verseRange?.label ?? null,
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
  version: BibleVersion = 'RV1960',
  verseRange?: VerseRange | null
): Promise<Verse[]> {
  try {
    let verses = await fetchFromBolls(version, psalmNumber);
    if (verses.length === 0 && version !== 'RV1960') {
      verses = await fetchFromBolls('RV1960', psalmNumber);
    }

    if (verses.length === 0) {
      throw new Error('Sin resultados');
    }

    if (verseRange) {
      return verses.filter(
        (v) => v.verse >= verseRange.start && v.verse <= verseRange.end
      );
    }

    return verses;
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
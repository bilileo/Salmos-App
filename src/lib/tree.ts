export type TreeTurnStatus =
  | 'on_time'
  | 'late_1'
  | 'late_2'
  | 'late_3'
  | 'overdue'
  | 'due_today'
  | 'upcoming';

export interface TreeTurnDetail {
  id: string;
  psalm_number: number;
  assigned_date: string;
  published_date: string | null;
  delay_days: number;
  status: TreeTurnStatus;
  points: number;
  max_points: number;
  partLabel?: string;
}

export interface TreeStageInfo {
  stage: number; // 0 a 5
  name: string;
  description: string;
  minPercent: number;
  nextPercent: number | null;
}

export interface MemberTreeSummary {
  memberId: string;
  memberName: string;
  avatarColor: string;
  totalTurns: number;
  completedTurns: number;
  onTimeCount: number;
  lateCount: number;
  overdueCount: number;
  totalPoints: number;
  maxPossiblePoints: number;
  growthPercent: number;
  potentialPercent: number;
  missedPoints: number;
  healthPercent: number;
  onTimeStreak: number;
  stageInfo: TreeStageInfo;
  turns: TreeTurnDetail[];
  nextActionTurn: TreeTurnDetail | null;
}

export interface RawMemberRow {
  id: string;
  name: string;
  avatar_color: string;
  rotation_order?: number | null;
  order_index?: number | null;
  turn_order?: number | null;
  position?: number | null;
}

export interface RawAssignmentRow {
  id: string;
  psalm_number: number;
  assigned_date: string;
  status: string;
  member_id: string;
}

export interface RawReflectionRow {
  assignment_id: string;
  created_at?: string | null;
  updated_at?: string | null;
}

export const REWARD_POINTS = {
  on_time: 100,
  late_1: 65,
  late_2: 45,
  late_3: 25,
  overdue: 0,
} as const;

const PSALM_119_PARTS: Record<number, string> = {
  1: 'Parte 1/3',
  2: 'Parte 2/3',
  3: 'Parte 3/3',
};

export function getTijuanaDateString(input?: string | Date | null): string {
  const date = input ? new Date(input) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Tijuana',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function addDaysUTC(dateStr: string, daysToAdd: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + daysToAdd, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

export function daysBetweenUTC(startStr: string, endStr: string): number {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd, 12, 0, 0);
  const endMs = Date.UTC(ey, em - 1, ed, 12, 0, 0);
  return Math.round((endMs - startMs) / 86_400_000);
}

export function getTreeStageInfo(
  totalPoints: number,
  growthPercent: number
): TreeStageInfo {
  if (totalPoints === 0) {
    return {
      stage: 0,
      name: 'Semilla',
      description: 'Lista para recibir tu primer riego al publicar tu Salmo.',
      minPercent: 0,
      nextPercent: 1,
    };
  }
  if (growthPercent < 20) {
    return {
      stage: 1,
      name: 'Brote',
      description: 'Ya germinó; mantén tus turnos en tiempo para darle fuerza.',
      minPercent: 1,
      nextPercent: 20,
    };
  }
  if (growthPercent < 40) {
    return {
      stage: 2,
      name: 'Plántula',
      description: 'Sus primeras ramas empiezan a formarse.',
      minPercent: 20,
      nextPercent: 40,
    };
  }
  if (growthPercent < 65) {
    return {
      stage: 3,
      name: 'Árbol Joven',
      description: 'El tronco ya se sostiene firme y gana follaje.',
      minPercent: 40,
      nextPercent: 65,
    };
  }
  if (growthPercent < 90) {
    return {
      stage: 4,
      name: 'Árbol Fuerte',
      description: 'Copa amplia y sana fruto de tu constancia.',
      minPercent: 65,
      nextPercent: 90,
    };
  }
  return {
    stage: 5,
    name: 'Árbol en Plenitud',
    description: 'Frondoso y dando fruto por cumplir en tiempo y forma.',
    minPercent: 90,
    nextPercent: null,
  };
}

export function sortMembersByOrder<T extends RawMemberRow>(members: T[]): T[] {
  return [...members].sort((a, b) => {
    const orderA =
      a.rotation_order ?? a.order_index ?? a.turn_order ?? a.position ?? null;
    const orderB =
      b.rotation_order ?? b.order_index ?? b.turn_order ?? b.position ?? null;
    if (typeof orderA === 'number' && typeof orderB === 'number') {
      return orderA - orderB;
    }
    return 0;
  });
}

export function buildAllTreeSummaries(params: {
  members: RawMemberRow[];
  assignments: RawAssignmentRow[];
  reflections: RawReflectionRow[];
  todayStr: string;
}): {
  summaries: MemberTreeSummary[];
  projectedSchedule: {
    assigned_date: string;
    psalm_number: number;
    member_name: string;
  }[];
} {
  const { members, assignments, reflections, todayStr } = params;
  if (members.length === 0) {
    return { summaries: [], projectedSchedule: [] };
  }

  const memberById = new Map(members.map((m) => [m.id, m]));
  const reflectionByAssignmentId = new Map(
    reflections.map((r) => [r.assignment_id, r])
  );

  const dbRows = assignments
    .map((a) => ({
      ...a,
      assigned_date: String(a.assigned_date ?? '').trim().slice(0, 10),
    }))
    .sort((a, b) => a.assigned_date.localeCompare(b.assigned_date));

  const dbByDate = new Map(dbRows.map((a) => [a.assigned_date, a]));

  // Reconstrucción de la rotación exacta de los N lugares
  const cycleLen = members.length;
  const firstDb = dbRows[0];
  const startDate = firstDb?.assigned_date || todayStr;
  const startPsalm = firstDb?.psalm_number ?? 1;

  const slotVotes = Array.from(
    { length: cycleLen },
    () => new Map<string, number>()
  );

  for (const row of dbRows) {
    if (!memberById.has(row.member_id)) continue;
    const diff = daysBetweenUTC(startDate, row.assigned_date);
    const slot = ((diff % cycleLen) + cycleLen) % cycleLen;
    const counts = slotVotes[slot];
    counts.set(row.member_id, (counts.get(row.member_id) ?? 0) + 1);
  }

  const usedMemberIds = new Set<string>();
  const slotToMember: (RawMemberRow | null)[] = Array(cycleLen).fill(null);

  for (let slot = 0; slot < cycleLen; slot++) {
    let bestId: string | null = null;
    let bestCount = 0;
    for (const [memberId, count] of slotVotes[slot].entries()) {
      if (!usedMemberIds.has(memberId) && count > bestCount) {
        bestId = memberId;
        bestCount = count;
      }
    }
    if (bestId && memberById.has(bestId)) {
      slotToMember[slot] = memberById.get(bestId)!;
      usedMemberIds.add(bestId);
    }
  }

  const remainingMembers = members.filter((m) => !usedMemberIds.has(m.id));
  let remIdx = 0;
  for (let slot = 0; slot < cycleLen; slot++) {
    if (!slotToMember[slot]) {
      slotToMember[slot] = remainingMembers[remIdx++] ?? members[slot % cycleLen];
    }
  }

  const turnsByMember = new Map<string, TreeTurnDetail[]>();
  for (const m of members) {
    turnsByMember.set(m.id, []);
  }

  const projectedSchedule: {
    assigned_date: string;
    psalm_number: number;
    member_name: string;
  }[] = [];

  let currentPsalm = startPsalm;
  let psalm119Part = 1;
  let dayOffset = 0;

  while (currentPsalm <= 150 && dayOffset < 400) {
    const dateStr = addDaysUTC(startDate, dayOffset);
    const existing = dbByDate.get(dateStr);
    const slot = ((dayOffset % cycleLen) + cycleLen) % cycleLen;
    const projectedMember = slotToMember[slot]!;

    const activePsalm = existing ? existing.psalm_number : currentPsalm;
    if (existing && existing.psalm_number !== currentPsalm) {
      currentPsalm = existing.psalm_number;
      psalm119Part = 1;
    }

    const assignedMember = existing
      ? memberById.get(existing.member_id) ?? projectedMember
      : projectedMember;

    projectedSchedule.push({
      assigned_date: dateStr,
      psalm_number: activePsalm,
      member_name: assignedMember.name,
    });

    const reflection = existing
      ? reflectionByAssignmentId.get(existing.id)
      : undefined;
    const completedWithoutRow = existing?.status === 'completed' && !reflection;

    let status: TreeTurnStatus;
    let publishedDate: string | null = null;
    let delayDays = 0;
    let points = 0;

    if (reflection || completedWithoutRow) {
      publishedDate = reflection
        ? getTijuanaDateString(
            reflection.created_at || reflection.updated_at || dateStr
          )
        : dateStr;
      delayDays = Math.max(0, daysBetweenUTC(dateStr, publishedDate));

      if (delayDays === 0) {
        status = 'on_time';
        points = REWARD_POINTS.on_time;
      } else if (delayDays === 1) {
        status = 'late_1';
        points = REWARD_POINTS.late_1;
      } else if (delayDays === 2) {
        status = 'late_2';
        points = REWARD_POINTS.late_2;
      } else {
        status = 'late_3';
        points = REWARD_POINTS.late_3;
      }
    } else if (dateStr < todayStr) {
      status = 'overdue';
      delayDays = daysBetweenUTC(dateStr, todayStr);
      points = REWARD_POINTS.overdue;
    } else if (dateStr === todayStr) {
      status = 'due_today';
      points = 0;
    } else {
      status = 'upcoming';
      points = 0;
    }

    const partLabel =
      activePsalm === 119 ? PSALM_119_PARTS[psalm119Part] : undefined;

    const list = turnsByMember.get(assignedMember.id) ?? [];
    list.push({
      id: existing?.id ?? `projected-${dateStr}`,
      psalm_number: activePsalm,
      assigned_date: dateStr,
      published_date: publishedDate,
      delay_days: delayDays,
      status,
      points,
      max_points: REWARD_POINTS.on_time,
      partLabel,
    });
    turnsByMember.set(assignedMember.id, list);

    if (currentPsalm === 119 && psalm119Part < 3) {
      psalm119Part += 1;
    } else {
      currentPsalm += 1;
      psalm119Part = 1;
    }

    dayOffset += 1;
  }

  const summaries: MemberTreeSummary[] = members.map((member) => {
    const turns = turnsByMember.get(member.id) ?? [];
    const totalTurns = turns.length;
    const maxPossiblePoints = Math.max(100, totalTurns * REWARD_POINTS.on_time);

    let completedTurns = 0;
    let onTimeCount = 0;
    let lateCount = 0;
    let overdueCount = 0;
    let totalPoints = 0;
    let settledCount = 0;

    for (const t of turns) {
      totalPoints += t.points;
      if (t.status === 'on_time') {
        completedTurns += 1;
        onTimeCount += 1;
        settledCount += 1;
      } else if (
        t.status === 'late_1' ||
        t.status === 'late_2' ||
        t.status === 'late_3'
      ) {
        completedTurns += 1;
        lateCount += 1;
        settledCount += 1;
      } else if (t.status === 'overdue') {
        overdueCount += 1;
        settledCount += 1;
      }
    }

    const growthPercent = Math.min(
      100,
      Math.round((totalPoints / maxPossiblePoints) * 100)
    );
    const potentialPercent =
      totalTurns > 0
        ? Math.min(100, Math.round((settledCount / totalTurns) * 100))
        : 0;
    const missedPoints = Math.max(
      0,
      settledCount * REWARD_POINTS.on_time - totalPoints
    );
    const healthPercent =
      settledCount > 0
        ? Math.min(
            100,
            Math.round((totalPoints / (settledCount * REWARD_POINTS.on_time)) * 100)
          )
        : 100;

    // Racha actual de salmos cumplidos en tiempo y forma
    let onTimeStreak = 0;
    const settledTurns = turns.filter(
      (t) => t.status !== 'upcoming' && t.status !== 'due_today'
    );
    for (let i = settledTurns.length - 1; i >= 0; i--) {
      if (settledTurns[i].status === 'on_time') {
        onTimeStreak += 1;
      } else {
        break;
      }
    }

    const nextActionTurn =
      turns.find((t) => t.status === 'overdue') ??
      turns.find((t) => t.status === 'due_today') ??
      turns.find((t) => t.status === 'upcoming') ??
      null;

    return {
      memberId: member.id,
      memberName: member.name,
      avatarColor: member.avatar_color,
      totalTurns,
      completedTurns,
      onTimeCount,
      lateCount,
      overdueCount,
      totalPoints,
      maxPossiblePoints: totalTurns * REWARD_POINTS.on_time,
      growthPercent,
      potentialPercent,
      missedPoints,
      healthPercent,
      onTimeStreak,
      stageInfo: getTreeStageInfo(totalPoints, growthPercent),
      turns,
      nextActionTurn,
    };
  });

  // Ordena el jardín del grupo por puntaje y vitalidad
  summaries.sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    return b.healthPercent - a.healthPercent;
  });

  return { summaries, projectedSchedule };
}
import { setVapidDetails, sendNotification } from 'web-push';
import { supabaseAdmin } from '@/lib/supabase';

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
  renotify?: boolean;
}

interface StoredSubscription {
  id: string;
  member_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface RawMember {
  id: string;
  name: string;
  rotation_order?: number | null;
  order_index?: number | null;
  turn_order?: number | null;
  position?: number | null;
}

interface NormalizedAssignment {
  id: string;
  psalm_number: number;
  assigned_date: string;
  status: string | null;
  member_id: string;
}

interface ResolvedTurn {
  memberId: string;
  psalmNumber: number;
  assignmentId: string | null;
}

export type CronSlot =
  | 'turn_morning'
  | 'group_morning'
  | 'overdue_morning'
  | 'turn_midday'
  | 'turn_evening'
  | 'group_evening'
  | 'turn_tomorrow'
  | 'turn_last_call';

const SLOT_WINDOWS: Record<
  CronSlot,
  { start: number; end: number; exact: number }
> = {
  turn_morning: { start: 8, end: 12, exact: 8 },
  group_morning: { start: 8, end: 12, exact: 8 },
  overdue_morning: { start: 8, end: 12, exact: 8 },
  turn_midday: { start: 13, end: 16, exact: 13 },
  turn_evening: { start: 18, end: 20, exact: 18 },
  group_evening: { start: 20, end: 22, exact: 20 },
  turn_tomorrow: { start: 20, end: 22, exact: 20 },
  turn_last_call: { start: 21, end: 23, exact: 21 },
};

const MAX_OVERDUE_REMINDER_DAYS = 7;

export function isValidCronSlot(value: string): value is CronSlot {
  return Object.prototype.hasOwnProperty.call(SLOT_WINDOWS, value);
}

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:admin@salmoslgc.app';

  if (!publicKey || !privateKey) {
    console.warn('Faltan llaves VAPID en las variables de entorno.');
    return false;
  }

  setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

export async function sendPushToSubscriptions(
  subscriptions: StoredSubscription[],
  payload: PushPayload
): Promise<{ sent: number; removed: number }> {
  if (!ensureVapidConfigured() || subscriptions.length === 0) {
    return { sent: 0, removed: 0 };
  }

  const bodyString = JSON.stringify({
    ...payload,
    renotify: payload.renotify ?? true,
  });
  const expiredIds: string[] = [];
  let sent = 0;

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          bodyString,
          {
            urgency: 'high',
            TTL: 60 * 60 * 24,
          }
        );
        sent += 1;
      } catch (err: unknown) {
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;

        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        } else {
          console.error('Error enviando push:', err);
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await supabaseAdmin
      .from('push_subscriptions')
      .delete()
      .in('id', expiredIds);
  }

  return { sent, removed: expiredIds.length };
}

export async function notifyDevotionalPublished(params: {
  authorId: string;
  authorName: string;
  psalmNumber: number;
  assignedDate: string;
}) {
  const { authorId, authorName, psalmNumber, assignedDate } = params;

  const { data: subs } = await supabaseAdmin
    .from('push_subscriptions')
    .select('id, member_id, endpoint, p256dh, auth')
    .neq('member_id', authorId);

  return sendPushToSubscriptions((subs ?? []) as StoredSubscription[], {
    title: `📖 Nuevo devocional • Salmo ${psalmNumber}`,
    body: `${authorName} ya compartió su reflexión del día. Toca para leerla.`,
    url: `/?date=${assignedDate}`,
    tag: `published-${assignedDate}`,
    renotify: true,
  });
}

export async function notifyNewComment(params: {
  actorId: string;
  actorName: string;
  targetMemberId: string;
  psalmNumber: number;
  assignedDate: string;
  commentText: string;
}) {
  const {
    actorId,
    actorName,
    targetMemberId,
    psalmNumber,
    assignedDate,
    commentText,
  } = params;

  if (actorId === targetMemberId) return { sent: 0, removed: 0 };

  const { data: subs } = await supabaseAdmin
    .from('push_subscriptions')
    .select('id, member_id, endpoint, p256dh, auth')
    .eq('member_id', targetMemberId);

  const snippet =
    commentText.length > 75 ? `${commentText.slice(0, 75)}...` : commentText;

  return sendPushToSubscriptions((subs ?? []) as StoredSubscription[], {
    title: `💬 ${actorName} comentó en tu Salmo ${psalmNumber}`,
    body: `"${snippet}"`,
    url: `/?date=${assignedDate}`,
    tag: `comment-${assignedDate}-${actorId}`,
    renotify: true,
  });
}

export async function notifyNewReaction(params: {
  actorId: string;
  actorName: string;
  targetMemberId: string;
  psalmNumber: number;
  assignedDate: string;
  emoji: string;
}) {
  const {
    actorId,
    actorName,
    targetMemberId,
    psalmNumber,
    assignedDate,
    emoji,
  } = params;

  if (actorId === targetMemberId) return { sent: 0, removed: 0 };

  const { data: subs } = await supabaseAdmin
    .from('push_subscriptions')
    .select('id, member_id, endpoint, p256dh, auth')
    .eq('member_id', targetMemberId);

  return sendPushToSubscriptions((subs ?? []) as StoredSubscription[], {
    title: `${emoji} Nueva reacción en tu Salmo ${psalmNumber}`,
    body: `A ${actorName} le gustó tu reflexión del día.`,
    url: `/?date=${assignedDate}`,
    tag: `reaction-${assignedDate}-${actorId}`,
    renotify: true,
  });
}

export function getNowInTijuana(): { dateStr: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(new Date());

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  const dateStr = `${get('year')}-${get('month')}-${get('day')}`;
  const rawHour = Number(get('hour'));
  const hour = rawHour === 24 ? 0 : rawHour;

  return { dateStr, hour };
}

function daysBetweenUTC(startStr: string, endStr: string): number {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd, 12, 0, 0);
  const endMs = Date.UTC(ey, em - 1, ed, 12, 0, 0);
  return Math.round((endMs - startMs) / 86_400_000);
}

function addDaysUTC(dateStr: string, daysToAdd: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + daysToAdd, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function getPointsForDelay(daysLate: number): number {
  if (daysLate <= 0) return 100;
  if (daysLate === 1) return 65;
  if (daysLate === 2) return 45;
  return 25;
}

function buildRotationSlots(
  members: RawMember[],
  dbRows: NormalizedAssignment[]
): string[] {
  const cycleLen = members.length;
  const startDate = dbRows[0].assigned_date;
  const memberById = new Map(members.map((m) => [m.id, m]));

  const slotVotes = Array.from(
    { length: cycleLen },
    () => new Map<string, number>()
  );

  for (const row of dbRows) {
    if (!memberById.has(row.member_id)) continue;
    const diff = daysBetweenUTC(startDate, row.assigned_date);
    const slot = ((diff % cycleLen) + cycleLen) % cycleLen;
    slotVotes[slot].set(
      row.member_id,
      (slotVotes[slot].get(row.member_id) ?? 0) + 1
    );
  }

  const usedIds = new Set<string>();
  const slotToMemberId: (string | null)[] = Array(cycleLen).fill(null);

  for (let slot = 0; slot < cycleLen; slot++) {
    let bestId: string | null = null;
    let bestCount = 0;
    for (const [mId, count] of slotVotes[slot].entries()) {
      if (!usedIds.has(mId) && count > bestCount) {
        bestId = mId;
        bestCount = count;
      }
    }
    if (bestId) {
      slotToMemberId[slot] = bestId;
      usedIds.add(bestId);
    }
  }

  const remaining = members.filter((m) => !usedIds.has(m.id));
  let remIdx = 0;
  for (let slot = 0; slot < cycleLen; slot++) {
    if (!slotToMemberId[slot]) {
      slotToMemberId[slot] =
        remaining[remIdx++]?.id ?? members[slot % cycleLen].id;
    }
  }

  return slotToMemberId as string[];
}

function resolveTurnForDate(
  targetDateStr: string,
  members: RawMember[],
  dbRows: NormalizedAssignment[],
  rowByDate: Map<string, NormalizedAssignment>,
  slotToMemberId: string[] | null
): ResolvedTurn | null {
  const existing = rowByDate.get(targetDateStr);
  if (existing) {
    return {
      memberId: existing.member_id,
      psalmNumber: existing.psalm_number,
      assignmentId: existing.id,
    };
  }

  if (dbRows.length === 0 || !slotToMemberId) return null;

  const startDate = dbRows[0].assigned_date;
  const targetDiff = daysBetweenUTC(startDate, targetDateStr);
  if (targetDiff < 0) return null;

  const cycleLen = members.length;
  const slot = ((targetDiff % cycleLen) + cycleLen) % cycleLen;
  const memberId = slotToMemberId[slot];

  let currentPsalm = dbRows[0].psalm_number;
  let part119 = 1;
  for (let d = 0; d < targetDiff; d++) {
    const dStr = addDaysUTC(startDate, d);
    const found = rowByDate.get(dStr);
    if (found && found.psalm_number !== currentPsalm) {
      currentPsalm = found.psalm_number;
      part119 = 1;
    }
    if (currentPsalm === 119 && part119 < 3) {
      part119 += 1;
    } else {
      currentPsalm += 1;
      part119 = 1;
    }
  }

  if (currentPsalm > 150) return null;

  return {
    memberId,
    psalmNumber: currentPsalm,
    assignmentId: null,
  };
}

async function canSendSlot(params: {
  logKey: string;
  exactHour: number;
  currentHour: number;
  force: boolean;
  bypassExactHour: boolean;
}): Promise<boolean> {
  if (params.force) return true;

  const { error } = await supabaseAdmin
    .from('notification_logs')
    .insert({ log_key: params.logKey });

  if (!error) return true;

  // Ya se envió este aviso hoy
  if (error.code === '23505') return false;

  // Si aún no se crea la tabla, usa la hora exacta para no repetir
  if (error.code === '42P01' || error.code === 'PGRST205') {
    console.warn(
      'Tabla notification_logs no encontrada; usando hora exacta como respaldo.'
    );
    return params.bypassExactHour || params.currentHour === params.exactHour;
  }

  console.error('Error registrando notification_logs:', error);
  return false;
}

export async function runScheduledNotifications(params: {
  dateStr: string;
  hour: number;
  requestedSlot?: CronSlot | 'all';
  force?: boolean;
}) {
  const { dateStr, hour, requestedSlot, force = false } = params;
  const bypassExactHour = Boolean(requestedSlot);

  const slotsToRun: CronSlot[] =
    requestedSlot === 'all'
      ? (Object.keys(SLOT_WINDOWS) as CronSlot[])
      : requestedSlot
      ? [requestedSlot]
      : (Object.keys(SLOT_WINDOWS) as CronSlot[]).filter((slot) => {
          const w = SLOT_WINDOWS[slot];
          return hour >= w.start && hour < w.end;
        });

  if (slotsToRun.length === 0) {
    return {
      hour,
      executedSlots: [],
      results: [],
      reason: 'Sin avisos programados para esta hora',
    };
  }

  const [{ data: membersRaw }, { data: assignmentsRaw }, { data: subsRaw }] =
    await Promise.all([
      supabaseAdmin
        .from('members')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('assignments')
        .select('id, psalm_number, assigned_date, status, member_id')
        .order('assigned_date', { ascending: true })
        .limit(2000),
      supabaseAdmin
        .from('push_subscriptions')
        .select('id, member_id, endpoint, p256dh, auth'),
    ]);

  const members = [...((membersRaw ?? []) as RawMember[])].sort((a, b) => {
    const orderA =
      a.rotation_order ?? a.order_index ?? a.turn_order ?? a.position ?? null;
    const orderB =
      b.rotation_order ?? b.order_index ?? b.turn_order ?? b.position ?? null;
    if (typeof orderA === 'number' && typeof orderB === 'number') {
      return orderA - orderB;
    }
    return 0;
  });

  if (members.length === 0) {
    return {
      hour,
      executedSlots: [],
      results: [],
      reason: 'No hay miembros activos',
    };
  }

  const dbRows: NormalizedAssignment[] = (assignmentsRaw ?? []).map((a) => ({
    ...a,
    assigned_date: String(a.assigned_date ?? '').trim().slice(0, 10),
  }));

  const rowByDate = new Map<string, NormalizedAssignment>();
  for (const row of dbRows) {
    if (!rowByDate.has(row.assigned_date)) {
      rowByDate.set(row.assigned_date, row);
    }
  }

  const slotToMemberId =
    dbRows.length > 0 ? buildRotationSlots(members, dbRows) : null;
  const memberById = new Map(members.map((m) => [m.id, m]));

  const allSubs = (subsRaw ?? []) as StoredSubscription[];
  const subsByMemberId = new Map<string, StoredSubscription[]>();
  for (const sub of allSubs) {
    const list = subsByMemberId.get(sub.member_id) ?? [];
    list.push(sub);
    subsByMemberId.set(sub.member_id, list);
  }

  const tomorrowStr = addDaysUTC(dateStr, 1);
  const todayTurn = resolveTurnForDate(
    dateStr,
    members,
    dbRows,
    rowByDate,
    slotToMemberId
  );
  const tomorrowTurn = resolveTurnForDate(
    tomorrowStr,
    members,
    dbRows,
    rowByDate,
    slotToMemberId
  );

  const overdueCandidates = dbRows.filter((row) => {
    if (row.assigned_date >= dateStr) return false;
    const daysLate = daysBetweenUTC(row.assigned_date, dateStr);
    return daysLate >= 1 && daysLate <= MAX_OVERDUE_REMINDER_DAYS;
  });

  const idsToCheck = Array.from(
    new Set(
      [
        todayTurn?.assignmentId,
        tomorrowTurn?.assignmentId,
        ...overdueCandidates.map((r) => r.id),
      ].filter((id): id is string => Boolean(id))
    )
  );

  const reflectedIds = new Set<string>();
  if (idsToCheck.length > 0) {
    const { data: reflectionsRaw } = await supabaseAdmin
      .from('reflections')
      .select('assignment_id')
      .in('assignment_id', idsToCheck);

    for (const r of reflectionsRaw ?? []) {
      reflectedIds.add(r.assignment_id);
    }
  }

  const todayPublished = todayTurn?.assignmentId
    ? reflectedIds.has(todayTurn.assignmentId)
    : false;
  const tomorrowPublished = tomorrowTurn?.assignmentId
    ? reflectedIds.has(tomorrowTurn.assignmentId)
    : false;

  const todayMember = todayTurn ? memberById.get(todayTurn.memberId) : null;
  const tomorrowMember = tomorrowTurn
    ? memberById.get(tomorrowTurn.memberId)
    : null;

  const results: {
    slot: CronSlot;
    status: 'sent' | 'skipped';
    reason?: string;
    sent?: number;
    removed?: number;
    target?: string;
  }[] = [];

  for (const slot of slotsToRun) {
    const exactHour = SLOT_WINDOWS[slot].exact;

    // 1. RECORDATORIOS AL TURNO DE HOY (4 al día si no ha publicado)
    if (
      slot === 'turn_morning' ||
      slot === 'turn_midday' ||
      slot === 'turn_evening' ||
      slot === 'turn_last_call'
    ) {
      if (!todayTurn || !todayMember) {
        results.push({ slot, status: 'skipped', reason: 'Sin turno hoy' });
        continue;
      }
      if (todayPublished) {
        results.push({ slot, status: 'skipped', reason: 'Ya publicó hoy' });
        continue;
      }

      const allowed = await canSendSlot({
        logKey: `${dateStr}:${slot}:${todayTurn.memberId}`,
        exactHour,
        currentHour: hour,
        force,
        bypassExactHour,
      });

      if (!allowed) {
        results.push({ slot, status: 'skipped', reason: 'Ya enviado antes' });
        continue;
      }

      const copyBySlot = {
        turn_morning: {
          title: `🌅 Hoy te toca el Salmo ${todayTurn.psalmNumber}`,
          body: `Buenos días ${todayMember.name}, hoy es tu turno. Publicarlo hoy riega tu árbol con +100 pts.`,
        },
        turn_midday: {
          title: `☀️ Recordatorio • Salmo ${todayTurn.psalmNumber}`,
          body: `¿Cómo va tu lectura, ${todayMember.name}? Tu grupo espera tu reflexión de hoy.`,
        },
        turn_evening: {
          title: `🌇 Aún estás a tiempo • Salmo ${todayTurn.psalmNumber}`,
          body: `Publica tu reflexión del Salmo ${todayTurn.psalmNumber} antes de medianoche para sumar +100 pts.`,
        },
        turn_last_call: {
          title: `⏳ Últimas horas • Salmo ${todayTurn.psalmNumber}`,
          body: `El día está por cerrar. Sube el Salmo ${todayTurn.psalmNumber} para cuidar tu racha y tu árbol.`,
        },
      }[slot];

      const pushRes = await sendPushToSubscriptions(
        subsByMemberId.get(todayTurn.memberId) ?? [],
        {
          ...copyBySlot,
          url: `/?date=${dateStr}`,
          tag: `${slot}-${dateStr}`,
          renotify: true,
        }
      );

      results.push({
        slot,
        status: 'sent',
        target: todayMember.name,
        ...pushRes,
      });
      continue;
    }

    // 2. AVISO MATUTINO AL RESTO DEL GRUPO
    if (slot === 'group_morning') {
      if (!todayTurn || !todayMember) {
        results.push({ slot, status: 'skipped', reason: 'Sin turno hoy' });
        continue;
      }
      if (todayPublished) {
        results.push({ slot, status: 'skipped', reason: 'Ya publicó hoy' });
        continue;
      }

      const allowed = await canSendSlot({
        logKey: `${dateStr}:group_morning`,
        exactHour,
        currentHour: hour,
        force,
        bypassExactHour,
      });

      if (!allowed) {
        results.push({ slot, status: 'skipped', reason: 'Ya enviado antes' });
        continue;
      }

      const restSubs = allSubs.filter(
        (s) => s.member_id !== todayTurn.memberId
      );
      const pushRes = await sendPushToSubscriptions(restSubs, {
        title: `📖 Turno de hoy • Salmo ${todayTurn.psalmNumber}`,
        body: `Hoy comparte ${todayMember.name} su reflexión del Salmo ${todayTurn.psalmNumber}. Mantente atento.`,
        url: `/?date=${dateStr}`,
        tag: `group-morning-${dateStr}`,
        renotify: true,
      });

      results.push({
        slot,
        status: 'sent',
        target: 'grupo',
        ...pushRes,
      });
      continue;
    }

    // 3. RECORDATORIO NOCTURNO AL GRUPO (solo si ya se publicó hoy)
    if (slot === 'group_evening') {
      if (!todayTurn || !todayMember || !todayPublished) {
        results.push({
          slot,
          status: 'skipped',
          reason: 'El devocional de hoy aún no se publica',
        });
        continue;
      }

      const allowed = await canSendSlot({
        logKey: `${dateStr}:group_evening`,
        exactHour,
        currentHour: hour,
        force,
        bypassExactHour,
      });

      if (!allowed) {
        results.push({ slot, status: 'skipped', reason: 'Ya enviado antes' });
        continue;
      }

      const restSubs = allSubs.filter(
        (s) => s.member_id !== todayTurn.memberId
      );
      const pushRes = await sendPushToSubscriptions(restSubs, {
        title: `✨ Ya está listo el Salmo ${todayTurn.psalmNumber}`,
        body: `${todayMember.name} ya compartió su reflexión. Date 2 min para leerla y dejar tu reacción.`,
        url: `/?date=${dateStr}`,
        tag: `group-evening-${dateStr}`,
        renotify: true,
      });

      results.push({
        slot,
        status: 'sent',
        target: 'grupo',
        ...pushRes,
      });
      continue;
    }

    // 4. AVISO PREVIO A QUIEN LE TOCA MAÑANA (8:00 PM)
    if (slot === 'turn_tomorrow') {
      if (
        !tomorrowTurn ||
        !tomorrowMember ||
        tomorrowPublished ||
        tomorrowTurn.memberId === todayTurn?.memberId
      ) {
        results.push({
          slot,
          status: 'skipped',
          reason: 'Sin aviso previo aplicable',
        });
        continue;
      }

      const allowed = await canSendSlot({
        logKey: `${dateStr}:turn_tomorrow:${tomorrowTurn.memberId}`,
        exactHour,
        currentHour: hour,
        force,
        bypassExactHour,
      });

      if (!allowed) {
        results.push({ slot, status: 'skipped', reason: 'Ya enviado antes' });
        continue;
      }

      const pushRes = await sendPushToSubscriptions(
        subsByMemberId.get(tomorrowTurn.memberId) ?? [],
        {
          title: `📅 Mañana te toca el Salmo ${tomorrowTurn.psalmNumber}`,
          body: `Hola ${tomorrowMember.name}, mañana es tu turno. Puedes ir leyéndolo desde hoy.`,
          url: `/?date=${tomorrowStr}`,
          tag: `turn-tomorrow-${tomorrowStr}`,
          renotify: true,
        }
      );

      results.push({
        slot,
        status: 'sent',
        target: tomorrowMember.name,
        ...pushRes,
      });
      continue;
    }

    // 5. RECORDATORIO DE SALMOS ATRASADOS (8:00 AM)
    if (slot === 'overdue_morning') {
      const overdueByMember = new Map<string, NormalizedAssignment[]>();
      for (const row of overdueCandidates) {
        if (reflectedIds.has(row.id)) continue;
        const list = overdueByMember.get(row.member_id) ?? [];
        list.push(row);
        overdueByMember.set(row.member_id, list);
      }

      if (overdueByMember.size === 0) {
        results.push({
          slot,
          status: 'skipped',
          reason: 'Sin turnos atrasados recientes',
        });
        continue;
      }

      let totalSent = 0;
      let totalRemoved = 0;

      for (const [memberId, list] of overdueByMember.entries()) {
        const member = memberById.get(memberId);
        if (!member) continue;

        const allowed = await canSendSlot({
          logKey: `${dateStr}:overdue_morning:${memberId}`,
          exactHour,
          currentHour: hour,
          force,
          bypassExactHour,
        });
        if (!allowed) continue;

        const sorted = [...list].sort((a, b) =>
          b.assigned_date.localeCompare(a.assigned_date)
        );
        const latest = sorted[0];
        const daysLate = daysBetweenUTC(latest.assigned_date, dateStr);
        const pts = getPointsForDelay(daysLate);

        const title =
          sorted.length === 1
            ? `💧 Tu Salmo ${latest.psalm_number} sigue pendiente`
            : `💧 Tienes ${sorted.length} Salmos pendientes`;

        const body =
          sorted.length === 1
            ? `Lleva ${daysLate} ${daysLate === 1 ? 'día' : 'días'} de atraso. Publícalo hoy y suma +${pts} pts para tu árbol.`
            : `El más reciente es el Salmo ${latest.psalm_number} (${daysLate}d). Ponte al día hoy para cuidar tu árbol.`;

        const pushRes = await sendPushToSubscriptions(
          subsByMemberId.get(memberId) ?? [],
          {
            title,
            body,
            url: `/?date=${latest.assigned_date}`,
            tag: `overdue-${dateStr}-${memberId}`,
            renotify: true,
          }
        );

        totalSent += pushRes.sent;
        totalRemoved += pushRes.removed;
      }

      results.push({
        slot,
        status: 'sent',
        target: `${overdueByMember.size} con atraso`,
        sent: totalSent,
        removed: totalRemoved,
      });
    }
  }

  return {
    hour,
    executedSlots: slotsToRun,
    todayMember: todayMember?.name ?? null,
    todayPsalm: todayTurn?.psalmNumber ?? null,
    todayPublished,
    results,
  };
}

// Compatibilidad con llamadas previas
export async function notifyDailyTurn(todayStr: string) {
  return runScheduledNotifications({ dateStr: todayStr, hour: 8 });
}
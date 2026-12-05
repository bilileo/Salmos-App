import { setVapidDetails, sendNotification } from 'web-push';
import { supabaseAdmin } from '@/lib/supabase';

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

interface StoredSubscription {
  id: string;
  member_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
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

  const bodyString = JSON.stringify(payload);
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
  });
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

export async function notifyDailyTurn(todayStr: string) {
  const [{ data: membersRaw }, { data: assignmentsRaw }] = await Promise.all([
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
  ]);

  const rawMembers = (membersRaw ?? []) as {
    id: string;
    name: string;
    rotation_order?: number | null;
    order_index?: number | null;
    turn_order?: number | null;
    position?: number | null;
  }[];

  const members = [...rawMembers].sort((a, b) => {
    const orderA =
      a.rotation_order ?? a.order_index ?? a.turn_order ?? a.position ?? null;
    const orderB =
      b.rotation_order ?? b.order_index ?? b.turn_order ?? b.position ?? null;
    if (typeof orderA === 'number' && typeof orderB === 'number') {
      return orderA - orderB;
    }
    return 0;
  });

  const dbRows = (assignmentsRaw ?? []).map((a) => ({
    ...a,
    assigned_date: String(a.assigned_date ?? '').trim().slice(0, 10),
  }));

  if (members.length === 0) {
    return { notified: false, reason: 'No hay miembros activos' };
  }

  let targetMemberId: string | null = null;
  let targetPsalmNumber: number | null = null;
  let existingAssignmentId: string | null = null;

  const todayRow = dbRows.find((r) => r.assigned_date === todayStr);

  if (todayRow) {
    targetMemberId = todayRow.member_id;
    targetPsalmNumber = todayRow.psalm_number;
    existingAssignmentId = todayRow.id;
  } else if (dbRows.length > 0) {
    const cycleLen = members.length;
    const firstDb = dbRows[0];
    const startDate = firstDb.assigned_date;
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

    const targetDiff = daysBetweenUTC(startDate, todayStr);
    if (targetDiff >= 0) {
      const slot = ((targetDiff % cycleLen) + cycleLen) % cycleLen;
      targetMemberId = slotToMemberId[slot];

      let currentPsalm = firstDb.psalm_number;
      let part119 = 1;
      for (let d = 0; d < targetDiff; d++) {
        const dStr = addDaysUTC(startDate, d);
        const found = dbRows.find((r) => r.assigned_date === dStr);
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
      targetPsalmNumber = currentPsalm <= 150 ? currentPsalm : null;
    }
  }

  if (!targetMemberId || !targetPsalmNumber) {
    return { notified: false, reason: 'Sin turno programado para hoy' };
  }

  if (existingAssignmentId) {
    const { count } = await supabaseAdmin
      .from('reflections')
      .select('id', { count: 'exact', head: true })
      .eq('assignment_id', existingAssignmentId);

    if ((count ?? 0) > 0) {
      return {
        notified: false,
        reason: 'El integrante ya publicó su devocional',
      };
    }
  }

  const targetMember = members.find((m) => m.id === targetMemberId);
  const { data: subs } = await supabaseAdmin
    .from('push_subscriptions')
    .select('id, member_id, endpoint, p256dh, auth')
    .eq('member_id', targetMemberId);

  const result = await sendPushToSubscriptions(
    (subs ?? []) as StoredSubscription[],
    {
      title: `🌅 Hoy te toca el Salmo ${targetPsalmNumber}`,
      body: `Buenos días ${targetMember?.name ?? ''}, hoy es tu turno de compartir tu reflexión con el grupo.`,
      url: `/?date=${todayStr}`,
      tag: `daily-turn-${todayStr}`,
    }
  );

  return {
    notified: true,
    member: targetMember?.name,
    psalmNumber: targetPsalmNumber,
    ...result,
  };
}
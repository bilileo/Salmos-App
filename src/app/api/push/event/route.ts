import { NextResponse } from 'next/server';
import { getCurrentMember } from '@/lib/auth';
import {
  notifyDevotionalPublished,
  notifyNewComment,
  notifyNewReaction,
} from '@/lib/push';

export async function POST(request: Request) {
  const currentUser = await getCurrentMember();
  if (!currentUser) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const body = await request.json();
  const {
    type,
    psalmNumber,
    assignedDate,
    targetMemberId,
    commentText,
    emoji,
  } = body as {
    type: 'published' | 'comment' | 'reaction';
    psalmNumber: number;
    assignedDate: string;
    targetMemberId?: string;
    commentText?: string;
    emoji?: string;
  };

  if (!type || !psalmNumber || !assignedDate) {
    return NextResponse.json({ error: 'Datos incompletos' }, { status: 400 });
  }

  if (type === 'published') {
    const result = await notifyDevotionalPublished({
      authorId: currentUser.id,
      authorName: currentUser.name,
      psalmNumber,
      assignedDate,
    });
    return NextResponse.json({ ok: true, ...result });
  }

  if (type === 'comment' && targetMemberId && commentText) {
    const result = await notifyNewComment({
      actorId: currentUser.id,
      actorName: currentUser.name,
      targetMemberId,
      psalmNumber,
      assignedDate,
      commentText,
    });
    return NextResponse.json({ ok: true, ...result });
  }

  if (type === 'reaction' && targetMemberId && emoji) {
    const result = await notifyNewReaction({
      actorId: currentUser.id,
      actorName: currentUser.name,
      targetMemberId,
      psalmNumber,
      assignedDate,
      emoji,
    });
    return NextResponse.json({ ok: true, ...result });
  }

  return NextResponse.json({ ok: false, reason: 'Evento no procesado' });
}
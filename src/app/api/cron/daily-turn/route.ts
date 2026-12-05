import { NextResponse } from 'next/server';
import { notifyDailyTurn } from '@/lib/push';

function getTodayTijuana(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Tijuana',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const todayStr = getTodayTijuana();
  const result = await notifyDailyTurn(todayStr);

  return NextResponse.json({ ok: true, date: todayStr, ...result });
}
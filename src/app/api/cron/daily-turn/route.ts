import { NextResponse } from 'next/server';
import {
  CronSlot,
  getNowInTijuana,
  isValidCronSlot,
  runScheduledNotifications,
} from '@/lib/push';

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const slotParam = searchParams.get('slot');
  const force = searchParams.get('force') === '1';

  let requestedSlot: CronSlot | 'all' | undefined;
  if (slotParam === 'all') {
    requestedSlot = 'all';
  } else if (slotParam && isValidCronSlot(slotParam)) {
    requestedSlot = slotParam;
  } else if (slotParam) {
    return NextResponse.json(
      { error: `Slot inválido: ${slotParam}` },
      { status: 400 }
    );
  }

  const { dateStr, hour } = getNowInTijuana();
  const result = await runScheduledNotifications({
    dateStr,
    hour,
    requestedSlot,
    force,
  });

  return NextResponse.json({ ok: true, date: dateStr, ...result });
}
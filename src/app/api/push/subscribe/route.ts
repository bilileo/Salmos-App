import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase';
import { getCurrentMember } from '@/lib/auth';
import { sendPushToSubscriptions } from '@/lib/push';

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentMember();
    if (!currentUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const { subscription, sendTest } = body as {
      subscription?: {
        endpoint: string;
        keys?: { p256dh?: string; auth?: string };
      };
      sendTest?: boolean;
    };

    if (
      !subscription?.endpoint ||
      !subscription.keys?.p256dh ||
      !subscription.keys?.auth
    ) {
      return NextResponse.json(
        { error: 'Suscripción inválida' },
        { status: 400 }
      );
    }

    const userAgent = request.headers.get('user-agent') || null;

    const { data, error } = await supabaseAdmin
      .from('push_subscriptions')
      .upsert(
        {
          member_id: currentUser.id,
          endpoint: subscription.endpoint,
          p256dh: subscription.keys.p256dh,
          auth: subscription.keys.auth,
          user_agent: userAgent,
        },
        { onConflict: 'endpoint' }
      )
      .select('id, member_id, endpoint, p256dh, auth')
      .single();

    if (error) {
      console.error('❌ Error Supabase en /api/push/subscribe:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (sendTest && data) {
      await sendPushToSubscriptions([data], {
        title: '🔔 ¡Alertas activadas en SalmosLGC!',
        body: `Hola ${currentUser.name}, te avisaremos cuando te toque turno o publiquen un devocional.`,
        url: '/',
        tag: 'test-push',
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('❌ Error inesperado en /api/push/subscribe:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error interno' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const body = await request.json().catch(() => ({}));
  const endpoint = body?.endpoint as string | undefined;

  if (endpoint) {
    await supabaseAdmin
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', endpoint);
  }

  return NextResponse.json({ ok: true });
}
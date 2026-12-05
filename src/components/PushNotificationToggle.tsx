'use client';

import { useEffect, useState } from 'react';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function PushNotificationToggle() {
  const [supported, setSupported] = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isIOSNotInstalled, setIsIOSNotInstalled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const isIOS =
      /iPad|iPhone|iPod/.test(navigator.userAgent) &&
      !('MSStream' in window);
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      ('standalone' in navigator &&
        Boolean((navigator as { standalone?: boolean }).standalone));

    if (isIOS && !isStandalone) {
      setIsIOSNotInstalled(true);
      return;
    }

    if ('serviceWorker' in navigator && 'PushManager' in window) {
      setSupported(true);
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setIsSubscribed(Boolean(sub)))
        .catch(() => {});
    }
  }, []);

  const handleEnable = async (sendTest = true) => {
    setLoading(true);
    setFeedback(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setFeedback('Permiso bloqueado. Actívalo en los ajustes de tu navegador.');
        return;
      }

      const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!publicKey) {
        setFeedback('Falta configurar NEXT_PUBLIC_VAPID_PUBLIC_KEY.');
        return;
      }

      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
        });
      }

      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          sendTest,
        }),
      });

      if (!res.ok) throw new Error('Error guardando suscripción');

      setIsSubscribed(true);
      setFeedback('Notificaciones activadas en este dispositivo.');
    } catch {
      setFeedback('No se pudieron activar las alertas en este navegador.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisable = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const registration = await navigator.serviceWorker.getRegistration('/sw.js');
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await fetch('/api/push/subscribe', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setIsSubscribed(false);
      setFeedback('Alertas desactivadas en este dispositivo.');
    } finally {
      setLoading(false);
    }
  };

  if (isIOSNotInstalled) {
    return (
      <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 text-xs text-amber-200 space-y-1">
        <p className="font-bold">📲 Activar alertas en iPhone</p>
        <p className="text-amber-300/80 leading-relaxed">
          En Safari toca <strong>Compartir</strong> y luego{' '}
          <strong>Agregar a pantalla de inicio</strong>. Abre la app desde ahí para activar notificaciones.
        </p>
      </div>
    );
  }

  if (!supported) return null;

  return (
    <div className="rounded-xl bg-neutral-950 border border-neutral-800 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-white">
            Alertas en este dispositivo
          </p>
          <p className="text-[11px] text-neutral-400">
            Aviso cuando te toque turno o publiquen un Salmo
          </p>
        </div>

        {isSubscribed ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleEnable(true)}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-[11px] font-semibold text-emerald-400 cursor-pointer"
            >
              Probar
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleDisable}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-[11px] font-semibold text-neutral-400 cursor-pointer"
            >
              Apagar
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={() => handleEnable(true)}
            className="px-3 py-1.5 rounded-lg bg-emerald-500 text-neutral-950 text-xs font-bold shrink-0 cursor-pointer"
          >
            {loading ? 'Activando...' : 'Activar'}
          </button>
        )}
      </div>

      {feedback && (
        <p className="text-[11px] text-emerald-400">{feedback}</p>
      )}
    </div>
  );
}
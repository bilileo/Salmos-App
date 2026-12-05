'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Member } from '@/types/devotional';

interface Props {
  currentUser: Member | null;
}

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

export default function BrowserPushPrompt({ currentUser }: Props) {
  const [showBanner, setShowBanner] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const attemptedAutoRef = useRef(false);

  const registerAndSaveSubscription = useCallback(async (sendTest: boolean) => {
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!publicKey) return;

    const registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      });
    }

    await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        sendTest,
      }),
    });
  }, []);

  const triggerBrowserPermission = useCallback(
    async (sendTest = true) => {
      if (requesting) return;
      setRequesting(true);
      try {
        const permission = await Notification.requestPermission();
        if (permission === 'granted') {
          await registerAndSaveSubscription(sendTest);
          setShowBanner(false);
        } else if (permission === 'denied') {
          setShowBanner(false);
        }
      } catch {
        // Ignorar si el navegador requiere otro gesto
      } finally {
        setRequesting(false);
      }
    },
    [registerAndSaveSubscription, requesting]
  );

  useEffect(() => {
    if (!currentUser) return;
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      return;
    }

    if (Notification.permission === 'granted') {
      registerAndSaveSubscription(false).catch(() => {});
      return;
    }

    if (Notification.permission === 'default') {
      const dismissed = sessionStorage.getItem('salmos_push_dismissed');
      if (!dismissed) {
        setShowBanner(true);
      }

      const handleFirstInteraction = () => {
        if (attemptedAutoRef.current || Notification.permission !== 'default') {
          return;
        }
        attemptedAutoRef.current = true;
        triggerBrowserPermission(true);
      };

      window.addEventListener('pointerdown', handleFirstInteraction, {
        once: true,
      });
      return () => {
        window.removeEventListener('pointerdown', handleFirstInteraction);
      };
    }
  }, [currentUser, registerAndSaveSubscription, triggerBrowserPermission]);

  if (!currentUser || !showBanner) return null;

  return (
    <div className="bg-emerald-500/10 border-b border-emerald-500/25 px-3 sm:px-8 py-2.5">
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
        <p className="text-xs text-neutral-200 leading-snug">
          <span className="font-bold text-emerald-400">Avisos del grupo:</span>{' '}
          Activa las notificaciones del navegador para saber cuando publiquen un Salmo, comenten o te toque turno.
        </p>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={requesting}
            onClick={() => triggerBrowserPermission(true)}
            className="px-3 py-1.5 rounded-lg bg-emerald-500 text-neutral-950 text-xs font-bold cursor-pointer hover:bg-emerald-400"
          >
            {requesting ? 'Abriendo...' : 'Permitir'}
          </button>
          <button
            type="button"
            onClick={() => {
              sessionStorage.setItem('salmos_push_dismissed', '1');
              setShowBanner(false);
            }}
            aria-label="Cerrar aviso"
            className="px-2 py-1 text-xs text-neutral-400 hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
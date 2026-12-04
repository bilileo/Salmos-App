import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Salmos Diarios | Devocional del Grupo',
  description: 'Lectura diaria de Salmos RVR1960 y reflexiones compartidas',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Salmos',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#09090b',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className="dark">
      <body className="min-h-screen bg-neutral-950 text-neutral-100 antialiased selection:bg-emerald-500/30">
        {children}
      </body>
    </html>
  );
}
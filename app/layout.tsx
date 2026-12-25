import './globals.css';
import type { Metadata } from 'next';
import { AuthProvider } from '../lib/auth';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL; // p. ej. https://formularios.gecoas.com — necesaria para que la vista previa salga en redes sociales

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: 'COAS · Formularios',
  applicationName: 'Formularios COAS',
  description: 'Formularios de los colegios del Grupo Educativo COAS para sus familias.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/icon-192.png',
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    title: 'Formularios COAS',
    statusBarStyle: 'default',
  },
  openGraph: {
    title: 'COAS · Formularios',
    description: 'Formularios de los colegios del Grupo Educativo COAS para sus familias.',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'COAS · Formularios' }],
    type: 'website',
    locale: 'es_ES',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'COAS · Formularios',
    description: 'Formularios de los colegios del Grupo Educativo COAS para sus familias.',
    images: ['/og-image.png'],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}

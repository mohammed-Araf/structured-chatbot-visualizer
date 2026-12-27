import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Structured chatbot visualizer — AI request observatory',
  description:
    'An animated, zoomable canvas that visualises the full lifecycle of an AI request: role-scoped sessions, RBAC, Excel-style database fetches, PII redaction, Flash/Pro model routing and real Gemini calls — with transparent simulation fallback.',
  applicationName: 'Structured chatbot visualizer',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#ffb3d1',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

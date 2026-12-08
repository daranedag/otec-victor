import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'VYRCAP - OTEC - Formando Talento para Construir el Futuro',
  description: 'Cursos técnicos profesionales con aula virtual, pagos en línea e integración Moodle.',
  icons: { icon: '/assets/VYRCAP_logo.png' },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="es-CL"><body>{children}</body></html>;
}

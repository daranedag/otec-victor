import Site from '@/components/Site';
import { homepage } from '@/server/content';
export const dynamic = 'force-dynamic';
export default async function Page() {
  try { return <Site initialData={await homepage()} />; }
  catch(error) {
    console.error('Unable to load public site', (error as Error).name);
    return <main className="loading"><section><h1>VYRCAP - OTEC</h1><p>La plataforma no está disponible temporalmente. Intenta nuevamente en unos minutos.</p><a href="/">Volver a intentar</a></section></main>;
  }
}

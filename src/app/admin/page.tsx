import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { readSession,SESSION_COOKIE } from '@/server/auth';
import AdminPanel from '@/components/AdminPanel';
export const dynamic='force-dynamic';
export default async function AdminPage(){
  const user=await readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if(!user) redirect('/?login=1');
  if(user.role!=='admin') return <main className="loading"><section><h1>Acceso restringido</h1><p>Esta página requiere permisos administrativos.</p><a href="/">Volver al sitio</a></section></main>;
  return <AdminPanel email={user.email} />;
}

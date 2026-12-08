'use client';
import {useState} from 'react';
import {api} from '@/lib/api';
export default function AccountAction({token,mode}:{token:string;mode:'verify'|'reset'}){
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [done,setDone]=useState(false);
  return <main className="document-page"><a className="ghost-button" href="/">← Volver al sitio</a><h1>{mode==='verify'?'Confirma tu correo':'Recupera tu contraseña'}</h1>
    {!done?<form className="profile-form" onSubmit={async e=>{e.preventDefault();const form=new FormData(e.currentTarget);setBusy(true);try{await api('/api/auth/'+(mode==='verify'?'verify-email':'reset-password'),{method:'POST',body:JSON.stringify({token,...(mode==='reset'?{password:form.get('password')}: {})})});setDone(true);setStatus(mode==='verify'?'Correo confirmado. Ya puedes ingresar y comprar cursos.':'Contraseña restablecida. Inicia sesión con la nueva contraseña.');}catch(err){setStatus((err as Error).message);}finally{setBusy(false);}}}>
      {mode==='reset'&&<label>Nueva contraseña<input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128}/></label>}
      <button className="primary-button compact" disabled={busy||!token}>{busy?'Procesando...':mode==='verify'?'Confirmar correo':'Cambiar contraseña'}</button>
    </form>:<a className="primary-button compact" href="/?login=1">Mi cuenta</a>}
    {status&&<p role="status">{status}</p>}
  </main>;
}

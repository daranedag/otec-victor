'use client';
import {useState} from 'react';
export default function CertificateSearch(){
  const [code,setCode]=useState('');
  return <main className="document-page"><a href="/" className="ghost-button">← Volver a VYRCAP</a><h1>Validar certificado</h1><p>Ingresa el código único del certificado emitido por VYRCAP.</p><form className="profile-form" onSubmit={e=>{e.preventDefault();window.location.assign('/certificados/'+encodeURIComponent(code.trim().toLowerCase()));}}><label>Código<input value={code} onChange={e=>setCode(e.target.value)} required pattern="[a-fA-F0-9]{32}"/></label><button className="primary-button compact">Verificar</button></form></main>;
}

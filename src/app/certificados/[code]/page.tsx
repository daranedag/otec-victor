import {getCertificate} from '@/server/certificates';
export const dynamic='force-dynamic';
export const metadata={title:'Validación de certificado | VYRCAP',robots:{index:false,follow:false}};
export default async function VerifyCertificate({params}:{params:Promise<{code:string}>}){
  const {code}=await params;
  const cert=await getCertificate(code);
  return <main className="document-page"><a href="/certificados" className="ghost-button">← Validar otro certificado</a><h1>Validación de certificado VYRCAP</h1>
    {!cert?<p>No se encontró un certificado con ese código.</p>:<article className="certificate-card"><img src="/assets/VYRCAP_logo.png" alt="VYRCAP"/><p className="section-kicker">{cert.revoked_at?'Certificado revocado':'Certificado válido'}</p><h2>{cert.student_name}</h2><p>{cert.course_title}</p><p>Fecha de emisión: {new Intl.DateTimeFormat('es-CL',{dateStyle:'long',timeZone:'America/Santiago'}).format(new Date(cert.issued_at))}</p><p>Código de validación: <code>{cert.code}</code></p></article>}
  </main>;
}

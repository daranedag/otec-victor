import {publicLegal} from '@/server/legal';
export const dynamic='force-dynamic';
const labels:Record<string,string>={terms:'Términos y condiciones de uso',privacy:'Política de privacidad y tratamiento de datos personales',purchase_terms:'Términos de compra',refund_policy:'Política de cancelaciones y devoluciones',support:'Política de soporte y atención al alumno',certification:'Condiciones de aprobación y certificación'};
export default async function LegalPage({params}:{params:Promise<{kind:string}>}){
  const {kind}=await params;
  const docs=await publicLegal().catch(()=>[]);
  const document=docs.find(d=>d.kind===kind);
  return <main className="document-page"><a href="/" className="ghost-button">← Volver a VYRCAP</a><h1>{document?.title??labels[kind]??'Documento legal'}</h1>{document?<><p className="section-kicker">Versión {document.version}</p><article className="legal-body">{document.body}</article></>:<p>Este documento todavía no está disponible. Será publicado por VYRCAP cuando se encuentre aprobado.</p>}</main>;
}

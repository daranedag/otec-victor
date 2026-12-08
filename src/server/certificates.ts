import 'server-only';
import { query,transaction } from './db';
import { ApiError } from './http';
import { enqueue,publicSite } from './notifications';
export async function getCertificate(code:string){
  if(!/^[a-f0-9]{32}$/i.test(code))return null;
  const [certificate]=await query<{code:string;student_name:string;course_title:string;issued_at:string;revoked_at:string|null}>('select code,student_name,course_title,issued_at,revoked_at from certificates where code=$1',[code.toLowerCase()]);
  return certificate??null;
}
export async function ownCertificates(userId:string){
  return query("select c.code,c.course_title,c.issued_at,c.revoked_at from certificates c join enrollments e on e.id=c.enrollment_id where e.user_id=$1 order by c.issued_at desc",[userId]);
}
export async function issueCertificate(enrollmentId:string){
  return transaction(async client=>{
    const {rows:[enrollment]}=await client.query<{status:string;full_name:string;email:string;title:string}>('select e.status,p.full_name,a.email,c.title from enrollments e join accounts a on a.id=e.user_id join profiles p on p.user_id=a.id join courses c on c.id=e.course_id where e.id=$1 for update of e',[enrollmentId]);
    if(!enrollment||enrollment.status!=='completed')throw new ApiError(409,'El curso debe estar completado y los requisitos de certificación validados por la OTEC.');
    const {rows:[cert]}=await client.query<{code:string}>('insert into certificates(enrollment_id,student_name,course_title) values($1,$2,$3) on conflict(enrollment_id) do nothing returning code',[enrollmentId,enrollment.full_name,enrollment.title]);
    if(!cert)throw new ApiError(409,'Esta matrícula ya tiene un certificado emitido.');
    await enqueue(client,'certificate_available',enrollment.email,{course:enrollment.title,certificate_url:publicSite()+'/certificados/'+cert.code},'certificate:'+enrollmentId);
    return cert;
  });
}
export async function revokeCertificate(id:string){
  const [row]=await query("update certificates set revoked_at=coalesce(revoked_at,now()) where id=$1 returning code",[id]);
  if(!row)throw new ApiError(404,'Certificado no encontrado.');
  return row;
}

export async function completeEnrollment(id:string){
  return transaction(async client=>{
    const {rows:[row]}=await client.query<{user_id:string;course_id:string}>("update enrollments set status='completed',completed_at=now() where id=$1 and status='active' returning user_id,course_id",[id]);
    if(!row)throw new ApiError(409,'Matrícula no activa.');
    const {rows:[info]}=await client.query<{email:string;title:string}>('select a.email,c.title from accounts a,courses c where a.id=$1 and c.id=$2',[row.user_id,row.course_id]);
    await enqueue(client,'course_completed',info.email,{course:info.title},'completed:'+id);
    return {ok:true};
  });
}

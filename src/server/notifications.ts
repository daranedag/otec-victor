import 'server-only';
import { query,transaction } from './db';
import type { PoolClient } from 'pg';
import { randomBytes,randomUUID } from 'node:crypto';
import { tokenHash,hashPassword } from './password';
import { ApiError } from './http';

type Variables=Record<string,string>;
export const publicSite=()=>process.env.PUBLIC_SITE_URL?.replace(/\/$/,'')||'http://localhost:3000';
export async function enqueue(client:PoolClient,key:string,email:string,variables:Variables,dedupe?:string){
  await client.query(`insert into notification_outbox(template_key,recipient,variables,dedupe_key)
    select key,$2,$3,$4 from notification_templates where key=$1 and enabled on conflict(dedupe_key) do nothing`,[key,email,JSON.stringify({site_url:publicSite(),...variables}),dedupe??null]);
}
export async function enqueueNotice(key:string,email:string,variables:Variables,dedupe?:string){
  await transaction(client=>enqueue(client,key,email,variables,dedupe));
}
export async function issueAccountToken(client:PoolClient,user:{id:string;email:string},purpose:'verify_email'|'reset_password'){
  const token=randomBytes(32).toString('base64url');
  const duration=purpose==='verify_email'?86400:1800;
  await client.query("update notification_outbox set status='cancelled',variables='{}' where recipient=$1 and template_key=$2 and status in ('pending','failed')",[user.email,purpose]);
  await client.query('update account_tokens set used_at=now() where user_id=$1 and purpose=$2 and used_at is null',[user.id,purpose]);
  await client.query("insert into account_tokens(token_hash,user_id,purpose,expires_at) values($1,$2,$3,now()+$4*interval '1 second')",[tokenHash(token),user.id,purpose,duration]);
  await enqueue(client,purpose,user.email,{name:user.email,link:publicSite()+'/cuenta/'+(purpose==='verify_email'?'verificar':'recuperar')+'?token='+encodeURIComponent(token)});
}
export async function requestAccountToken(email:string,purpose:'verify_email'|'reset_password'){
  await transaction(async client=>{
    const {rows:[account]}=await client.query<{id:string;email:string;email_verified_at:string|null}>('select id,email,email_verified_at from accounts where email=$1 for update',[email]);
    if(account&&(purpose==='reset_password'||!account.email_verified_at))await issueAccountToken(client,account,purpose);
  });
  return {ok:true};
}
export async function consumeAccountToken(token:string,purpose:'verify_email'|'reset_password',newPassword?:string){
  if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw new ApiError(400,'El enlace no es válido.');
  const hash=newPassword?await hashPassword(newPassword):null;
  await transaction(async client=>{
    const {rows:[record]}=await client.query<{user_id:string}>(`update account_tokens set used_at=now() where token_hash=$1 and purpose=$2 and used_at is null and expires_at>now() returning user_id`,[tokenHash(token),purpose]);
    if(!record)throw new ApiError(400,'El enlace es inválido o ha vencido.');
    if(purpose==='verify_email')await client.query('update accounts set email_verified_at=now() where id=$1',[record.user_id]);
    else {
      await client.query('update accounts set password_hash=$2 where id=$1',[record.user_id,hash]);
      await client.query('delete from sessions where user_id=$1',[record.user_id]);
    }
  });
  return {ok:true};
}
export function interpolate(template:string,variables:Variables){
  return template.replace(/\{\{([a-z_]+)\}\}/g,(_,key)=>variables[key]??'');
}
export function emailStatus(){
  const sender=process.env.EMAIL_FROM?.trim()||null;
  return {configured:!!(process.env.RESEND_API_KEY&&sender),enabled:process.env.EMAIL_NOTIFICATIONS_ENABLED==='true',sender};
}
async function sendResendEmail(recipient:string,subject:string,message:string,idempotencyKey:string){
  const {configured,sender}=emailStatus();
  if(!configured)throw new ApiError(503,'Falta configurar Resend y el remitente.');
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},body:JSON.stringify({
    from:sender,to:[recipient],subject,text:message
  }),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new Error('Proveedor de correo respondió '+r.status);
  const result=await r.json();
  if(typeof result.id!=='string'||!result.id)throw new Error('El proveedor no devolvió un identificador de envío.');
  return result.id as string;
}
// Solo invocado por una ruta administrativa autenticada y limitada. No libera la cola.
export async function sendTestEmail(adminEmail:string){
  if(!emailStatus().configured)throw new ApiError(503,'Falta configurar Resend y el remitente.');
  try{
    const messageId=await sendResendEmail(adminEmail,'VYRCAP — Correo de prueba de integración',
      'Este mensaje confirma la conexión de correo de VYRCAP con Resend. Es una prueba técnica enviada desde Next.js; no corresponde a una compra ni a una matrícula.\n\n'+publicSite(),
      'email-test:'+randomUUID());
    return {ok:true,recipient:adminEmail,messageId};
  }catch{throw new ApiError(502,'No fue posible enviar la prueba via Resend. Revisa la clave, el dominio y los registros del proveedor.');}
}
export async function sendNotifications(){
  if(process.env.EMAIL_NOTIFICATIONS_ENABLED!=='true'||!process.env.RESEND_API_KEY||!process.env.EMAIL_FROM)return {enabled:false,processed:0};
  await query("update notification_outbox set status='cancelled',variables='{}' where status in ('pending','failed') and (template_key='reset_password' and created_at<now()-interval '30 minutes' or template_key='verify_email' and created_at<now()-interval '24 hours')");
  const items=await query<{id:string;template_key:string;recipient:string;variables:Variables;subject:string;body:string}>(`
    with batch as(select o.id from notification_outbox o join notification_templates t on t.key=o.template_key where t.enabled and o.attempts<5 and
      ((o.status in ('pending','failed') and o.available_at<=now()) or (o.status='sending' and o.updated_at<now()-interval '10 minutes'))
      order by case when o.template_key in ('verify_email','reset_password') then 0 else 1 end,o.created_at limit 15 for update of o skip locked),
    claimed as(update notification_outbox set status='sending',attempts=attempts+1 where id in(select id from batch) returning *)
    select c.id,c.template_key,c.recipient,c.variables,t.subject,t.body from claimed c join notification_templates t on t.key=c.template_key`);
  const results=await Promise.all(items.map(async item=>{
    try{
      const messageId=await sendResendEmail(item.recipient,interpolate(item.subject,item.variables),interpolate(item.body,item.variables),item.id);
      await query("update notification_outbox set status='sent',sent_at=now(),provider_message_id=$2,variables='{}',last_error=null where id=$1",[item.id,messageId]);
      return true;
    }catch(e){
      await query("update notification_outbox set status='failed',last_error=$2,available_at=now()+interval '10 minutes' where id=$1",[item.id,(e as Error).message.slice(0,200)]);
      return false;
    }
  }));
  return {enabled:true,processed:items.length,sent:results.filter(Boolean).length};
}
export async function scheduleNotifications(){
  // Deduplicated date-based events, based on the cohort and actual access expiration.
  await query(`insert into notification_outbox(template_key,recipient,variables,dedupe_key)
    select 'course_start',a.email,jsonb_build_object('course',c.title,'start_date',s.start_date::text,'site_url',$1),'start:'||e.id||':'||s.start_date
    from enrollments e join accounts a on a.id=e.user_id join courses c on c.id=e.course_id join course_schedules s on s.id=e.schedule_id
    where e.status='active' and s.start_date between timezone('America/Santiago',now())::date and timezone('America/Santiago',now())::date+3 on conflict(dedupe_key) do nothing`,[publicSite()]);
  await query(`insert into notification_outbox(template_key,recipient,variables,dedupe_key)
    select 'access_expiring',a.email,jsonb_build_object('course',c.title,'expiry_date',timezone('America/Santiago',e.access_expires_at)::date::text,'site_url',$1),'expiry:'||e.id||':'||e.access_expires_at
    from enrollments e join accounts a on a.id=e.user_id join courses c on c.id=e.course_id where e.status in ('active','completed') and e.access_expires_at between now() and now()+interval '3 days' on conflict(dedupe_key) do nothing`,[publicSite()]);
  return sendNotifications();
}


import 'server-only';
import { query } from './db';
import { ApiError } from './http';
import { enqueueNotice } from './notifications';
import { moodleBaseUrl, moodleCourseLink, positiveRoleId, requiredMoodleFunctions, resolveMoodleCourseId, type MoodleConnectionStatus } from '@/lib/moodle-config';

async function moodle<T>(functionName: string, params: Record<string,string>) {
  const base = moodleBaseUrl(process.env.MOODLE_BASE_URL);
  const token = process.env.MOODLE_TOKEN;
  if(!base || !token) throw new ApiError(503,'La API de Moodle no está configurada.');
  const url = new URL(base+'/webservice/rest/server.php');
  const response = await fetch(url,{method:'POST',body:new URLSearchParams({
    wstoken:token, wsfunction:functionName,moodlewsrestformat:'json',...params
  }),signal:AbortSignal.timeout(10000),cache:'no-store',redirect:'error'});
  const result = await response.json();
  if(!response.ok || result?.exception || result?.errorcode) {
    // The upstream message can contain personal data or credentials; expose only a safe error code.
    const code=typeof result?.errorcode==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(result.errorcode)?` (${result.errorcode})`:'';
    throw new Error('Moodle rechazó '+functionName+code);
  }
  return result as T;
}

export async function moodleConnectionStatus():Promise<MoodleConnectionStatus>{
  const baseUrl=moodleBaseUrl(process.env.MOODLE_BASE_URL);
  const tokenConfigured=!!process.env.MOODLE_TOKEN;
  const roleId=positiveRoleId(process.env.MOODLE_ROLE_ID);
  const result:MoodleConnectionStatus={baseUrl,tokenConfigured,roleId,status:'not_configured',missingFunctions:[],courses:[],message:'Configura la URL HTTPS y el token técnico de Moodle en Vercel.'};
  if(!baseUrl||!tokenConfigured)return result;
  try{
    const site=await moodle<{functions?:{name:string}[]}>('core_webservice_get_site_info',{});
    const allowed=new Set(Array.isArray(site.functions)?site.functions.map(f=>f.name):[]);
    result.missingFunctions=requiredMoodleFunctions.filter(name=>!allowed.has(name));
    if(allowed.has('core_course_get_courses')){
      const courses=await moodle<{id:number;fullname:string;visible?:number|boolean}[]>('core_course_get_courses',{});
      if(!Array.isArray(courses))throw new Error('Moodle no devolvió una lista válida de cursos.');
      result.courses=courses.filter(c=>Number.isSafeInteger(c.id)&&c.id>1&&typeof c.fullname==='string').map(c=>({id:c.id,name:c.fullname,url:moodleCourseLink(baseUrl,c.id),visible:c.visible!==0&&c.visible!==false}));
    }
    result.status=result.missingFunctions.length||!roleId?'incomplete':'connected';
    result.message=result.status==='connected'?'Conexión REST verificada. Asocia los cursos del catálogo con los cursos reales de Moodle y prueba una matrícula.':'La API respondió, pero faltan funciones autorizadas o el rol de estudiante confirmado.';
  }catch{
    result.status='error';
    result.message='No se pudo verificar la conexión REST. Revisa HTTPS, el token, el servicio y los permisos de Moodle.';
  }
  return result;
}

export async function syncMoodle(enrollmentId:string) {
  // Atomic claim; a timeout can be retried after five minutes.
  const [item]=await query<{
    id:string; user_id:string; email:string; full_name:string|null; moodle_course_url:string|null;
    metadata:Record<string,unknown>; moodle_user_id:string|null; status:string; access_expires_at:Date|null;
  }>(`with claimed as (
     update enrollments set moodle_sync_status='syncing',moodle_sync_at=now(),moodle_sync_attempts=moodle_sync_attempts+1
     where id=$1 and status in ('active','completed','cancelled') and
       (moodle_sync_status in ('pending','failed','disabled') or (moodle_sync_status='syncing' and moodle_sync_at < now()-interval '5 minutes'))
     returning *
   ) select e.id,e.user_id,e.moodle_user_id,e.status,e.access_expires_at,a.email,p.full_name,c.moodle_course_url,c.metadata
     from claimed e join accounts a on a.id=e.user_id join profiles p on p.user_id=e.user_id join courses c on c.id=e.course_id`,[enrollmentId]);
  if(!item) return {status:'skipped'};
  const base=moodleBaseUrl(process.env.MOODLE_BASE_URL);
  const roleId=positiveRoleId(process.env.MOODLE_ROLE_ID);
  if(!base || !process.env.MOODLE_TOKEN || !roleId) {
    await query("update enrollments set moodle_sync_status='disabled',moodle_sync_error=null where id=$1",[enrollmentId]);
    return {status:'disabled'};
  }
  try {
    const courseId=resolveMoodleCourseId(base,item.moodle_course_url,item.metadata);
    if(!courseId) throw new Error('Asocia este curso a un curso real de Moodle: revisa su enlace e identificador.');
    let userId=Number(item.moodle_user_id);
    if(!userId) {
      const users=await moodle<{id:number}[]>('core_user_get_users_by_field', {'field':'email','values[0]':item.email});
      if(users.length>1) throw new Error('Hay más de una cuenta Moodle con ese correo.');
      userId=users[0]?.id;
      if(!userId && item.status!=='cancelled') {
        const [first,...last]=(item.full_name || item.email.split('@')[0]).split(/\s+/);
        const created=await moodle<{id:number}[]>('core_user_create_users',{
          'users[0][username]':'vyrcap_'+item.user_id.replace(/-/g,'').toLowerCase(),
          'users[0][email]':item.email,'users[0][firstname]':first,'users[0][lastname]':last.join(' ')||'Estudiante',
          'users[0][createpassword]':'1','users[0][auth]':'manual'
        });
        userId=created[0]?.id;
      }
    }
    if(userId) {
      const input:Record<string,string>={'enrolments[0][courseid]':String(courseId),'enrolments[0][userid]':String(userId)};
      if(item.status==='cancelled') await moodle('enrol_manual_unenrol_users',input);
      else {
        input['enrolments[0][roleid]']=String(roleId);
        if(item.access_expires_at) input['enrolments[0][timeend]']=String(Math.floor(new Date(item.access_expires_at).getTime()/1000));
        await moodle('enrol_manual_enrol_users',input);
      }
    } else if(item.status!=='cancelled') throw new Error('No se pudo resolver el usuario de Moodle.');
    await query("update enrollments set moodle_user_id=coalesce($2,moodle_user_id),moodle_sync_status='synced',moodle_sync_error=null,moodle_sync_at=now() where id=$1 and status=$3",[enrollmentId,userId?String(userId):null,item.status]);
    if(item.status!=='cancelled') {
      const [c]=await query<{title:string}>("select c.title from courses c join enrollments e on e.course_id=c.id where e.id=$1",[enrollmentId]);
      await enqueueNotice('moodle_access',item.email,{course:c?.title??'Curso',moodle_url:moodleCourseLink(base,courseId)},'moodle:'+enrollmentId);
    }
    return {status:'synced'};
  } catch(e){
    const message=e instanceof Error ? e.message.slice(0,250):'Error Moodle';
    await query("update enrollments set moodle_sync_status='failed',moodle_sync_error=$2,moodle_sync_at=now() where id=$1 and status=$3",[enrollmentId,message,item.status]);
    return {status:'failed'};
  }
}
export async function retryMoodle() {
  if(!moodleBaseUrl(process.env.MOODLE_BASE_URL)||!process.env.MOODLE_TOKEN||!positiveRoleId(process.env.MOODLE_ROLE_ID))return {processed:0,results:[],status:'disabled'};
  const pending=await query<{id:string}>(`select id from enrollments where status in ('active','completed','cancelled') and (
    moodle_sync_status in ('pending','disabled') or (moodle_sync_status in ('failed','syncing') and moodle_sync_at < now()-interval '5 minutes'))
    order by coalesce(moodle_sync_at,created_at) limit 10`);
  const results=await Promise.all(pending.map(p=>syncMoodle(p.id)));
  return {processed:pending.length,results};
}


export async function syncProgress(userId?:string){
  const base=moodleBaseUrl(process.env.MOODLE_BASE_URL);
  if(!base||!process.env.MOODLE_TOKEN)return {status:'disabled'};
  const items=await query<{id:string;user_id:string;email:string;title:string;moodle_user_id:string;metadata:Record<string,unknown>;moodle_course_url:string|null;status:string}>(`select e.id,e.user_id,a.email,c.title,e.moodle_user_id,c.metadata,c.moodle_course_url,e.status from enrollments e join accounts a on a.id=e.user_id join courses c on c.id=e.course_id
    where e.status in ('active','completed') and e.moodle_user_id is not null and ($1::text is null or e.user_id=$1) order by e.progress_synced_at nulls first limit 5`,[userId??null]);
  let synced=0;
  await Promise.all(items.map(async item=>{
    try{
      const courseId=resolveMoodleCourseId(base,item.moodle_course_url,item.metadata);
      if(!courseId)return;
      const courses=await moodle<Array<{id:number;progress?:number|null;completed?:boolean}>>('core_enrol_get_users_courses',{userid:item.moodle_user_id});
      const course=courses.find(c=>c.id===courseId);
      if(!course)return;
      const progress=typeof course.progress==='number'?Math.min(100,Math.max(0,course.progress)):null;
      let grade:string|null=null;
      try{
        const report=await moodle<{usergrades?:Array<{gradeitems?:Array<{itemtype?:string;gradeformatted?:string}>}>}>('gradereport_user_get_grade_items',{courseid:String(courseId),userid:item.moodle_user_id});
        grade=report.usergrades?.[0]?.gradeitems?.find(i=>i.itemtype==='course')?.gradeformatted?.slice(0,150)??null;
      }catch{/* Some Moodle hosts do not grant grade-report web service access. */}
      const completed=course.completed===true;
      await query(`update enrollments set progress_percent=coalesce($2,progress_percent),grade_display=coalesce($3,grade_display),progress_synced_at=now(),
        status=case when $4 then 'completed' else status end,completed_at=case when $4 then coalesce(completed_at,now()) else completed_at end where id=$1 and status in ('active','completed')`,[item.id,progress,grade,completed]);
      if(completed)await enqueueNotice('course_completed',item.email,{course:item.title},'completed:'+item.id);
      else if(progress!==null&&progress<100){
        try{
          const activities=await moodle<{statuses?:Array<{state:number;tracking?:number}>}>('core_completion_get_activities_completion_status',{courseid:String(courseId),userid:item.moodle_user_id});
          if(!activities.statuses?.some(a=>a.state===0&&a.tracking!==0)){synced++;return;}
        const week=Math.floor(Date.now()/(7*24*60*60*1000));
        await enqueueNotice('activity_reminder',item.email,{course:item.title},'activity:'+item.id+':'+week);
        }catch{/* No reminder unless pending tracked activities are confirmed. */}
      }
      synced++;
    }catch{/* Keep existing data when the upstream function is unavailable. */}
  }));
  return {status:'ok',synced,total:items.length};
}




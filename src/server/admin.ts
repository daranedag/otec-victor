import 'server-only';
import { query } from './db';
import { ApiError } from './http';
import { adminSchemas } from './admin-schemas';

const resources = {
  courses:{key:'id',order:'display_order,id',schema:adminSchemas.courses,create:true},
  course_schedules:{key:'id',order:'start_date,id',schema:adminSchemas.course_schedules,create:true},
  testimonials:{key:'id',order:'display_order,id',schema:adminSchemas.testimonials,create:true},
  site_blocks:{key:'id',order:'display_order,id',schema:adminSchemas.site_blocks,create:true},
  site_settings:{key:'key',order:'key',schema:adminSchemas.site_settings,create:true},
  integration_settings:{key:'id',order:'id',schema:adminSchemas.integration_settings,create:false},
  payment_providers:{key:'id',order:'id',schema:adminSchemas.payment_providers,create:false},
  contact_messages:{key:'id',order:'created_at desc,id',schema:adminSchemas.contact_messages,create:false},
  legal_documents:{key:'id',order:'created_at desc,id',schema:adminSchemas.legal_documents,create:true},
  coupons:{key:'id',order:'created_at desc,id',schema:adminSchemas.coupons,create:true},
  promotions:{key:'id',order:'created_at desc,id',schema:adminSchemas.promotions,create:true},
  invoice_requests:{key:'id',order:'created_at desc,id',schema:adminSchemas.invoice_requests,create:false},
  certificates:{key:'id',order:'created_at desc,id',schema:null,create:false},
  group_seats:{key:'id',order:'created_at desc,id',schema:null,create:false},
  notification_templates:{key:'key',order:'key',schema:adminSchemas.notification_templates,create:false},
  notification_outbox:{key:'id',order:'created_at desc,id',schema:null,create:false},
  profiles:{key:'user_id',order:'created_at desc,user_id',schema:null,create:false},
  enrollments:{key:'id',order:'created_at desc,id',schema:null,create:false},
  payment_orders:{key:'id',order:'created_at desc,id',schema:null,create:false},
} as const;
type Resource=keyof typeof resources;
function resource(name:string) {
  if(!Object.hasOwn(resources,name)) throw new ApiError(404,'Recurso no encontrado.');
  const table=name as Resource;
  return {table,...resources[table]};
}
const selectColumns:Partial<Record<Resource,string>>={
  profiles:'p.*, (select email from accounts where id=p.user_id) as email',
  payment_orders:'id,provider_id,provider_order_id,provider_payment_id,user_id,course_id,schedule_id,amount_clp,status,quantity,discount_clp,fulfillment_status,fulfillment_error,checkout_url,created_at,updated_at',
  notification_outbox:'id,template_key,recipient,status,attempts,available_at,sent_at,last_error,created_at'
};
export async function listResource(name:string,offset:number){
  const r=resource(name);
  const cols=selectColumns[r.table]??'*';
  const condition=r.table==='site_settings'?"where key='public_site'":'';
  return query(`select ${cols} from ${r.table} p ${condition} order by ${r.order} limit 50 offset $1`,[offset]);
}
export async function saveResource(name:string,id:string|null,input:unknown){
  const r=resource(name);
  if(!r.schema || (!id && !r.create)) throw new ApiError(405,'Operación no permitida.');
  const data=r.schema.parse(input);
  if(r.table==='site_settings' && id && id!=='public_site') throw new ApiError(403,'Configuración no editable.');
  // Columns are derived exclusively from the trusted Zod schemas above.
  const entries=Object.entries(data);
  const jsonFields=['metadata','content','public_config','value'];
  const values=entries.map(([k,v])=>jsonFields.includes(k)?JSON.stringify(v):v);
  const editCondition=r.table==='legal_documents'? " and status='draft'":'';
  const sql=id?
    `update ${r.table} set ${entries.map(([k],i)=>k+'=$'+(i+1)).join(',')} where ${r.key}=$${values.length+1}${editCondition} returning *`:
    `insert into ${r.table}(${entries.map(([k])=>k).join(',')}) values(${values.map((_,i)=>'$'+(i+1)).join(',')}) returning *`;
  const [row]=await query(sql,id?[...values,id]:values);
  if(!row) throw new ApiError(404,'Registro no encontrado.');
  return row;
}
export async function dashboard(){
  const [row]=await query(`select
    (select count(*)::int from courses where status='published') as courses,
    (select count(*)::int from profiles where role='student') as students,
    (select count(*)::int from enrollments where status='active') as enrollments,
    (select count(*)::int from contact_messages where status='new') as contacts,
    (select coalesce(sum(amount_clp),0)::text from payment_orders where status='approved') as revenue_clp`);
  return row;
}


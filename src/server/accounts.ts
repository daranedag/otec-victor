import 'server-only';
import { query } from './db';
import { ApiError } from './http';
import { enqueueNotice } from './notifications';
import type { z } from 'zod';
import type { contactSchema, profileSchema } from './validation';
export async function profile(userId: string) {
  const [row] = await query('select p.*,a.email,a.email_verified_at from profiles p join accounts a on a.id=p.user_id where p.user_id=$1', [userId]);
  if (!row) throw new ApiError(404, 'Perfil no encontrado.');
  return row;
}
export async function updateProfile(userId: string, value: z.infer<typeof profileSchema>) {
  await query('update profiles set full_name=coalesce($2,full_name), phone=coalesce($3,phone),metadata=coalesce($4::jsonb,metadata) where user_id=$1',
    [userId,value.fullName ?? null,value.phone ?? null,value.metadata ? JSON.stringify(value.metadata):null]);
  await query('update profiles set occupation=coalesce($2,occupation),region=coalesce($3,region),commune=coalesce($4,commune) where user_id=$1',[userId,value.occupation??null,value.region??null,value.commune??null]);
  return profile(userId);
}
export async function contact(input: z.infer<typeof contactSchema>) {
  await query('insert into contact_messages(full_name,email,phone,message) values($1,$2,$3,$4)', [input.name,input.email,input.phone || null,input.message]);
  await enqueueNotice('support_received',input.email,{name:input.name});
  return {ok:true};
}
export async function enrollments(id: string) {
  return query(`select e.id,e.status,e.enrolled_at as "enrolledAt",e.course_id as "courseId", e.moodle_sync_status,
    e.created_at as "createdAt",e.updated_at as "updatedAt",e.progress_percent,e.grade_display,e.progress_synced_at,e.completed_at,e.access_expires_at,
    jsonb_build_object('id',c.id,'slug',c.slug,'title',c.title,'moodleCourseUrl',case when e.status in ('active','completed') and (e.access_expires_at is null or e.access_expires_at>now()) then c.moodle_course_url end) as course
    from enrollments e join courses c on c.id=e.course_id where e.user_id=$1 order by e.created_at desc`, [id]);
}
export async function orders(id: string) {
  return query(`select p.id,p.course_id,c.title as course_title,p.provider_id,p.amount_clp,p.status,p.quantity,p.discount_clp,p.fulfillment_status,p.fulfillment_error,case when p.status in ('created','pending') and p.reserved_until>now() then p.checkout_url end as checkout_url,p.reserved_until,i.status as invoice_status,p.created_at,p.updated_at
    from payment_orders p join courses c on c.id=p.course_id left join invoice_requests i on i.payment_order_id=p.id where p.user_id=$1 order by p.created_at desc`,[id]);
}





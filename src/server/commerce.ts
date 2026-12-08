import 'server-only';
import type { PoolClient } from 'pg';
import { query,transaction } from './db';
import { ApiError } from './http';
import type { User } from './auth';
import { acceptLegal,requiredPurchase } from './legal';
import { enqueue } from './notifications';
import { calculateAmount,discountAmount,type Discount,type QuoteInput,type PurchaseInput } from '@/lib/commerce';

type Course={id:string;title:string;price_clp:number;delivery_mode:string;access_days:number|null};
type Schedule={id:string;capacity:number|null;start_date:string};
type DiscountRow=Discount&{id:string;name?:string;code?:string;max_uses?:number|null};
export type CommerceQuote={course:Course;schedule:Schedule|null;quantity:number;subtotalClp:number;discountClp:number;totalClp:number;couponId:string|null;promotionId:string|null;discountLabel:string|null;remaining:number|null};
const reserved="(status='approved' and fulfillment_status='fulfilled' or status in ('created','pending') and reserved_until>now())";
export async function calculateQuote(client:PoolClient,input:QuoteInput,user?:User|null,lock=false):Promise<CommerceQuote>{
  const {rows:[course]}=await client.query<Course>("select id,title,price_clp,delivery_mode,access_days from courses where id=$1 and status='published'",[input.courseId]);
  if(!course)throw new ApiError(404,'Curso no encontrado.');
  if(course.price_clp<=0)throw new ApiError(400,'Consulta a VYRCAP la inscripción a este curso.');
  let schedule:Schedule|null=null,remaining:number|null=null;
  if(input.scheduleId){
    const {rows:[selected]}=await client.query<Schedule>(`select id,capacity,start_date::text from course_schedules where id=$1 and course_id=$2 and status='published' and start_date>=timezone('America/Santiago',now())::date and (enrollment_deadline is null or enrollment_deadline>now())${lock?' for update':''}`,[input.scheduleId,course.id]);
    if(!selected)throw new ApiError(400,'La fecha seleccionada no está disponible.');
    schedule=selected;
    if(selected.capacity!==null){
      const {rows:[count]}=await client.query<{used:number}>(`select coalesce(sum(quantity),0)::int as used from payment_orders where schedule_id=$1 and ${reserved}`,[selected.id]);
      remaining=selected.capacity-count.used;
      if(input.quantity>remaining)throw new ApiError(409,'No hay cupos suficientes para esta fecha.');
    }
  }else if(course.delivery_mode!=='asynchronous')throw new ApiError(400,'Selecciona una fecha de inicio disponible.');
  const subtotal=course.price_clp*input.quantity;
  if(subtotal>2147483647)throw new ApiError(400,'El importe supera el máximo permitido.');
  const {rows:[alumni]}=user?await client.query<{eligible:boolean}>("select exists(select 1 from enrollments where user_id=$1 and status='completed') as eligible",[user.id]):{rows:[{eligible:false}]};
  let selected:DiscountRow|null=null,couponId:string|null=null,promotionId:string|null=null;
  if(input.coupon){
    const {rows:[coupon]}=await client.query<DiscountRow>(`select id,code,discount_type,discount_value,max_uses from coupons where code=$1 and active and (course_id is null or course_id=$2) and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now())${lock?' for update':''}`,[input.coupon.toUpperCase(),course.id]);
    if(!coupon)throw new ApiError(400,'Cupón inválido o vencido.');
    if(coupon.max_uses!==null&&coupon.max_uses!==undefined){
      const {rows:[count]}=await client.query<{used:number}>(`select count(*)::int as used from payment_orders where coupon_id=$1 and (status='approved' or (status in ('pending','created') and reserved_until>now()))`,[coupon.id]);
      if(count.used>=coupon.max_uses)throw new ApiError(409,'El cupón alcanzó su límite de usos.');
    }
    couponId=coupon.id; selected=coupon;
  }else{
    const {rows:promotions}=await client.query<DiscountRow>("select id,name,discount_type,discount_value from promotions where active and (course_id is null or course_id=$1) and minimum_quantity<=$2 and ((audience='group' and $2>=2) or (audience='alumni' and $3)) and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now())",[course.id,input.quantity,alumni.eligible]);
    selected=promotions.sort((a,b)=>discountAmount(subtotal,b,input.quantity)-discountAmount(subtotal,a,input.quantity))[0]??null;
    promotionId=selected?.id??null;
  }
  const amounts=calculateAmount(course.price_clp,input.quantity,selected??undefined);
  if(amounts.totalClp<1)throw new ApiError(400,'La inscripción gratuita requiere coordinación directa con VYRCAP.');
  return {course,schedule,quantity:input.quantity,...amounts,couponId,promotionId,discountLabel:selected?.code??selected?.name??null,remaining};
}
export async function quote(input:QuoteInput,user?:User|null){return transaction(c=>calculateQuote(c,input,user));}
export type Order={id:string;user_id:string|null;course_id:string;amount_clp:number;status:string;provider_payment_id:string|null;provider_updated_at:Date|null;checkout_url:string|null;schedule_id:string|null;quantity:number;reserved_until:Date|null;fulfillment_status:string};
export async function createOrder(input:PurchaseInput,user:User){
  if(user.role!=='student')throw new ApiError(403,'La compra requiere una cuenta de alumno.');
  if(!user.email_verified_at)throw new ApiError(403,'Confirma tu correo antes de realizar una compra.');
  return transaction(async client=>{
    await client.query('select pg_advisory_xact_lock(hashtext($1))',[user.id+':'+input.courseId]);
    await acceptLegal(client,user.id,input.legalAcceptanceIds,requiredPurchase);
    const {rows:[enrolled]}=await client.query("select id from enrollments where user_id=$1 and course_id=$2 and status in ('active','completed')",[user.id,input.courseId]);
    if(enrolled)throw new ApiError(409,'Ya tienes una matrícula para este curso.');
    const {rows:[recent]}=await client.query<Order>("select * from payment_orders where user_id=$1 and course_id=$2 and status in ('created','pending') and reserved_until>now() order by created_at desc limit 1",[user.id,input.courseId]);
    if(recent){
      if(recent.checkout_url&&recent.amount_clp===input.expectedTotal&&recent.quantity===input.quantity&&recent.schedule_id===(input.scheduleId??null))return {order:recent,reused:true,courseTitle:''};
      throw new ApiError(409,'Ya tienes una solicitud de pago en curso.');
    }
    const q=await calculateQuote(client,input,user,true);
    if(q.totalClp!==input.expectedTotal)throw new ApiError(409,"El precio cambió. Calcula el total nuevamente.");
    const {rows:[order]}=await client.query<Order>(`insert into payment_orders(provider_id,user_id,course_id,schedule_id,amount_clp,quantity,subtotal_clp,discount_clp,coupon_id,promotion_id,reserved_until,raw_request)
    values('mercadopago',$1,$2,$3,$4,$5,$6,$7,$8,$9,now()+interval '30 minutes',$10) returning *`,
    [user.id,q.course.id,q.schedule?.id??null,q.totalClp,q.quantity,q.subtotalClp,q.discountClp,q.couponId,q.promotionId,JSON.stringify({courseId:q.course.id,quantity:q.quantity,scheduleId:q.schedule?.id})]);
    if(input.invoice){const i=input.invoice;await client.query(`insert into invoice_requests(payment_order_id,user_id,company_name,company_document,activity,address,contact_email) values($1,$2,$3,$4,$5,$6,$7)`,[order.id,user.id,i.companyName,i.companyDocument,i.activity,i.address,i.contactEmail]);}
    return {order,reused:false,courseTitle:q.course.title};
  });
}
async function activateEnrollment(client:PoolClient,order:Order,userId:string){
  const {rows:[row]}=await client.query<{id:string}>(`insert into enrollments(user_id,course_id,schedule_id,payment_order_id,status,enrolled_at,access_expires_at)
    select $1,c.id,$3,$4,'active',now(),case when c.access_days is not null then now()+c.access_days*interval '1 day' end from courses c where c.id=$2
    on conflict(user_id,course_id) do update set status='active',schedule_id=excluded.schedule_id,payment_order_id=excluded.payment_order_id,
    enrolled_at=now(),access_expires_at=excluded.access_expires_at,moodle_sync_status='pending'
    where enrollments.status in ('pending','cancelled') returning id`,[userId,order.course_id,order.schedule_id,order.id]);
  if(!row)throw new ApiError(409,'El alumno ya posee una matrícula activa o completada para este curso.');
  const {rows:[info]}=await client.query<{email:string;title:string}>("select a.email,c.title from accounts a,courses c where a.id=$1 and c.id=$2",[userId,order.course_id]);
  await enqueue(client,'enrollment_created',info.email,{course:info.title},'enrollment:'+row.id+':'+order.id);
  return row.id;
}
export async function fulfillOrder(client:PoolClient,order:Order):Promise<string|null>{
  if(!order.user_id)return null;
  if(order.fulfillment_status==='fulfilled'){
    const {rows:[e]}=await client.query<{id:string}>("select id from enrollments where payment_order_id=$1 and user_id=$2",[order.id,order.user_id]);return e?.id??null;
  }
  const {rows:[account]}=await client.query<{email:string;title:string}>('select a.email,c.title from accounts a,courses c where a.id=$1 and c.id=$2',[order.user_id,order.course_id]);
  await enqueue(client,'payment_approved',account.email,{course:account.title},'payment:'+order.id);
  if(order.schedule_id){
    const {rows:[schedule]}=await client.query<{capacity:number|null}>('select capacity from course_schedules where id=$1 for update',[order.schedule_id]);
    if(schedule?.capacity!==null&&schedule?.capacity!==undefined){
      const {rows:[used]}=await client.query<{used:number}>(`select coalesce(sum(quantity),0)::int as used from payment_orders where schedule_id=$1 and id<>$2 and ${reserved}`,[order.schedule_id,order.id]);
      if(used.used+order.quantity>schedule.capacity){await client.query("update payment_orders set fulfillment_status='requires_review',fulfillment_error='Pago recibido sin cupos suficientes; revisar manualmente' where id=$1",[order.id]);return null;}
    }
  }

  const {rows:[existing]}=await client.query<{id:string;payment_order_id:string|null}>("select id,payment_order_id from enrollments where user_id=$1 and course_id=$2 and status in ('active','completed')",[order.user_id,order.course_id]);
  if(existing&&existing.payment_order_id!==order.id){
    await client.query("update payment_orders set fulfillment_status='requires_review',fulfillment_error='Alumno ya tiene una matrícula; revisar pago duplicado' where id=$1",[order.id]);return null;
  }
  const enrollmentId=existing?.id??await activateEnrollment(client,order,order.user_id);
  if(order.quantity>1)await client.query("insert into group_seats(payment_order_id) select $1 from generate_series(1,$2::int-1) where not exists(select 1 from group_seats where payment_order_id=$1)",[order.id,order.quantity]);
  await client.query("update payment_orders set fulfillment_status='fulfilled',fulfillment_error=null where id=$1",[order.id]);
  return enrollmentId;
}
export async function refundEnrollment(client:PoolClient,order:Order){
  await client.query("update payment_orders set fulfillment_status='cancelled' where id=$1",[order.id]);
  await client.query('update group_seats set revoked_at=now() where payment_order_id=$1 and revoked_at is null',[order.id]);
  const {rows}=await client.query<{id:string}>("update enrollments set status='cancelled',moodle_sync_status='pending' where payment_order_id=$1 and status='active' returning id",[order.id]);
  return rows.map(row=>row.id);
}
export async function ownGroupSeats(userId:string){
  return query(`select g.code,g.redeemed_at,g.revoked_at,c.title as course_title from group_seats g join payment_orders o on o.id=g.payment_order_id join courses c on c.id=o.course_id
    where o.user_id=$1 and o.status='approved' and o.fulfillment_status='fulfilled' order by g.created_at`,[userId]);
}
export async function redeemSeat(user:User,code:string){
  if(user.role!=='student')throw new ApiError(403,'El canje requiere una cuenta de alumno.');
  if(!user.email_verified_at)throw new ApiError(403,'Confirma tu correo antes de canjear el cupo.');
  return transaction(async client=>{
    const {rows:[seat]}=await client.query<Order&{seat_id:string}>(`select o.*,g.id as seat_id from group_seats g join payment_orders o on o.id=g.payment_order_id
      where g.code=$1 and g.redeemed_by is null and g.revoked_at is null and o.status='approved' and o.fulfillment_status='fulfilled' for update of g,o`,[code]);
    if(!seat)throw new ApiError(404,'El código no está disponible.');
    const enrollmentId=await activateEnrollment(client,seat,user.id);
    await client.query("update group_seats set redeemed_by=$2,redeemed_at=now() where id=$1",[seat.seat_id,user.id]);
    return enrollmentId;
  });
}





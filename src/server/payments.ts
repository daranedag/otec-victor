import 'server-only';
import { z } from 'zod';
import { query,transaction } from './db';
import { ApiError } from './http';
import { paymentStatus,paymentMatchesOrder,verifyWebhookSignature } from './payment-rules';
import { syncMoodle } from './moodle';
import type { User } from './auth';
import { createOrder,fulfillOrder,refundEnrollment,type Order } from './commerce';
import type { PurchaseInput } from '@/lib/commerce';

async function mercadoPago<T>(path: string, method='GET', payload?: Record<string,unknown>, idempotencyKey?: string):Promise<T> {
  const token=process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if(!token) throw new ApiError(503,'Mercado Pago aún no está configurado.');
  const response=await fetch('https://api.mercadopago.com'+path,{
    method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(idempotencyKey?{'X-Idempotency-Key':idempotencyKey}:{})},
    body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(12000),cache:'no-store'
  });
  if(!response.ok) throw new ApiError(502,'Mercado Pago no pudo completar la solicitud.');
  return response.json();
}
type Payment = {id:number|string;status:string;external_reference:string;currency_id:string;transaction_amount:number;date_last_updated?:string};
export async function checkout(input:PurchaseInput,user:User){
  const base=process.env.PUBLIC_SITE_URL;
  if(!base || !process.env.MERCADO_PAGO_ACCESS_TOKEN || !process.env.MERCADO_PAGO_WEBHOOK_SECRET) throw new ApiError(503,'El pago en línea aún no está disponible.');
  const provider=(await query<{status:string}>("select status from payment_providers where id='mercadopago'"))[0];
  if(!provider || provider.status==='inactive') throw new ApiError(503,'Mercado Pago no está habilitado.');
  const {order,reused,courseTitle}=await createOrder(input,user);
  if(reused) return {order_id:order.id,init_point:order.checkout_url,checkout_url:order.checkout_url,reused:true};
  try {
    const site=base.replace(/\/$/,'');
    const preference=await mercadoPago<{id:string;init_point?:string;sandbox_init_point?:string}>('/checkout/preferences','POST',{
      items:[{id:input.courseId,title:courseTitle+(order.quantity>1?' · '+order.quantity+' cupos':''),quantity:1,unit_price:order.amount_clp,currency_id:'CLP'}],
      payer:{email:user.email},expires:true,expiration_date_to:order.reserved_until?.toISOString(),
      external_reference:order.id,notification_url:process.env.MERCADO_PAGO_WEBHOOK_URL || site+'/api/payments/mercadopago/webhook',
      back_urls:{success:site+'/?payment=success',failure:site+'/?payment=failure',pending:site+'/?payment=pending'},
      metadata:{course_id:input.courseId,payment_order_id:order.id},
    },order.id);
    const url=provider.status==='sandbox' || process.env.MERCADO_PAGO_SANDBOX==='true'? preference.sandbox_init_point : preference.init_point;
    if(!url || new URL(url).protocol!=='https:') throw new ApiError(502,'No se recibió una URL válida de pago.');
    await query("update payment_orders set provider_order_id=$2,checkout_url=$3,status=case when status='created' then 'pending' else status end,raw_response=case when status='created' then $4::jsonb else raw_response end where id=$1",[order.id,preference.id,url,JSON.stringify(preference)]);
    return {order_id:order.id,preference_id:preference.id,init_point:preference.init_point,sandbox_init_point:preference.sandbox_init_point,checkout_url:url};
  }catch(e){await query("update payment_orders set status='rejected' where id=$1 and status='created'",[order.id]);throw e;}
}
export async function reconcilePayment(paymentId:string){
  if(!/^\d{1,30}$/.test(paymentId)) throw new ApiError(400,'ID de pago inválido.');
  const payment=await mercadoPago<Payment>('/v1/payments/'+paymentId);
  const reference=payment.external_reference;
  if(!z.string().uuid().safeParse(reference).success) return {ok:true,ignored:true};
  const enrollmentIds=await transaction(async client=>{
    const {rows:[order]}=await client.query<Order>("select * from payment_orders where provider_id='mercadopago' and id=$1 for update",[reference]);
    if(!order) return null;
    if(!paymentMatchesOrder(payment,order) || String(payment.id)!==paymentId) throw new ApiError(409,'El pago no corresponde a la orden registrada.');
    if(order.provider_payment_id && order.provider_payment_id!==paymentId && ['approved','refunded'].includes(order.status)) throw new ApiError(409,'La orden ya fue conciliada con otro pago.');
    const status=paymentStatus(payment.status);
    const updatedAt=payment.date_last_updated ? new Date(payment.date_last_updated) : null;
    if(updatedAt && order.provider_updated_at && updatedAt<order.provider_updated_at) return null;
    if(order.status==='approved' && !['approved','refunded'].includes(status)) return null;
    if(order.status==='refunded' && status!=='refunded') return null;
    await client.query("update payment_orders set provider_payment_id=$2,status=$3,raw_response=$4,provider_updated_at=$5 where id=$1",[order.id,paymentId,status,JSON.stringify(payment),updatedAt]);
    if(!order.user_id) return [];
    if(status==='approved'){const id=await fulfillOrder(client,order);return id?[id]:[];}
    if(status==='refunded')return refundEnrollment(client,order);
    return [];
  });
  if(enrollmentIds?.length) await Promise.allSettled(enrollmentIds.map(id=>syncMoodle(id)));
  return {ok:true};
}
export async function webhook(request:Request){
  const url=new URL(request.url);
  const dataId=url.searchParams.get('data.id') ?? url.searchParams.get('id');
  const secret=process.env.MERCADO_PAGO_WEBHOOK_SECRET;
  if(!secret) throw new ApiError(503,'Webhook no configurado.');
  if(!verifyWebhookSignature(secret,request.headers.get('x-signature'),request.headers.get('x-request-id'),dataId)) throw new ApiError(401,'Firma inválida.');
  const payload=request.method==='POST'?await request.json():null;
  const type=payload?.type ?? url.searchParams.get('type') ?? url.searchParams.get('topic');
  if(type && type!=='payment') return {ok:true,ignored:true};
  if(!dataId) throw new ApiError(400,'Falta ID de pago.');
  if(payload?.data?.id && String(payload.data.id)!==dataId) throw new ApiError(400,'ID de webhook inconsistente.');
  return reconcilePayment(dataId);
}

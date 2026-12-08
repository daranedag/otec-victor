import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyWebhookSignature(secret: string, signature: string | null, requestId: string | null, dataId: string | null) {
  if (!secret || !signature || !requestId || !dataId) return false;
  const fields = Object.fromEntries(signature.split(',').map(part=>part.trim().split('=',2)));
  if (!/^\d+$/.test(fields.ts ?? '') || !/^[0-9a-f]{64}$/i.test(fields.v1 ?? '')) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${fields.ts};`;
  const expected = createHmac('sha256',secret).update(manifest).digest();
  return timingSafeEqual(expected,Buffer.from(fields.v1,'hex'));
}
export function paymentStatus(status: string) {
  if (['approved','rejected','cancelled','refunded'].includes(status)) return status;
  if(status==='charged_back') return 'refunded';
  return 'pending';
}
export function paymentMatchesOrder(payment: {transaction_amount?:number;currency_id?:string;external_reference?:string}, order:{id:string;amount_clp:number}) {
  return payment.external_reference===order.id && payment.currency_id==='CLP' && Number(payment.transaction_amount)===order.amount_clp;
}

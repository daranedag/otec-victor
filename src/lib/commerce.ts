import { z } from 'zod';
export const quoteInput=z.object({
  courseId:z.string().uuid(),scheduleId:z.string().uuid().nullable().optional(),quantity:z.number().int().min(1).max(50).default(1),coupon:z.string().trim().max(60).optional()
});
export const invoiceInput=z.object({companyName:z.string().trim().min(2).max(180),companyDocument:z.string().trim().min(3).max(40),activity:z.string().trim().min(2).max(180),address:z.string().trim().min(2).max(250),contactEmail:z.string().email().max(160)});
export const purchaseInput=quoteInput.extend({expectedTotal:z.number().int().positive(),legalAcceptanceIds:z.array(z.string().uuid()).min(2).max(12).refine(v=>new Set(v).size===v.length),invoice:invoiceInput.optional(),userId:z.string().optional()});
export type QuoteInput=z.infer<typeof quoteInput>;
export type PurchaseInput=z.infer<typeof purchaseInput>;
export type Discount={discount_type:'percent'|'fixed';discount_value:number};
export function discountAmount(subtotal:number,discount:Discount,quantity:number){
  return Math.min(subtotal,discount.discount_type==='percent'?Math.floor(subtotal*discount.discount_value/100):discount.discount_value*quantity);
}
export function calculateAmount(unit:number,quantity:number,discount?:Discount){
  const subtotal=unit*quantity;
  const savings=discount?discountAmount(subtotal,discount,quantity):0;
  return {subtotalClp:subtotal,discountClp:savings,totalClp:subtotal-savings};
}



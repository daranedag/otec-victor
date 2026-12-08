import { z } from 'zod';
const text=z.string().trim().min(1).max(10000);
const short=z.string().trim().min(1).max(240);
const slug=z.string().trim().regex(/^[a-z0-9][a-z0-9-]*$/).max(120);
const nullable=z.string().max(10000).nullable();
const url=z.string().url().refine(v=>/^https?:\/\//i.test(v),'URL HTTP/HTTPS requerida').nullable();
const status=z.enum(['draft','published','archived']);
const integrationStatus=z.enum(['active','inactive','sandbox']);
const order=z.number().int().min(0).max(100000);
const config=z.record(z.string(),z.unknown());
export const adminSchemas = {
  courses:z.object({slug,title:short,short_description:text,description:text,objective:text,contents:z.array(short),audience:text,modality:short,price_clp:z.number().int().nonnegative().max(2147483647),duration_hours:z.number().int().nonnegative(),delivery_mode:z.enum(['synchronous','asynchronous','mixed']),access_days:z.number().int().positive().nullable(),thumbnail_url:url,moodle_course_url:url,status,display_order:order,metadata:config}),
  course_schedules:z.object({slug,course_id:z.string().uuid().nullable(),course_title:short,start_date:z.iso.date(),end_date:z.iso.date().nullable(),capacity:z.number().int().positive().nullable(),enrollment_deadline:z.string().datetime({offset:true}).nullable(),time_label:nullable,modality:short,note:nullable,status,display_order:order,metadata:config}).refine(v=>!v.end_date||v.end_date>=v.start_date,'La fecha final debe ser posterior o igual al inicio.'),
  testimonials:z.object({slug,quote:text,author_name:short,author_role:short,photo_url:url.transform(v=>v??''),status,display_order:order,metadata:config}),
  site_blocks:z.object({slug,section:short,title:short,eyebrow:nullable,body:nullable,content:config,status,display_order:order}),
  site_settings:z.object({key:z.literal('public_site'),value:z.record(z.string(),z.string().max(10000))}),
  integration_settings:z.object({name:short,provider:short,status:integrationStatus,public_config:config,notes:nullable}),
  payment_providers:z.object({name:short,status:integrationStatus,public_config:config}),
  legal_documents:z.object({kind:z.enum(['terms','privacy','purchase_terms','refund_policy','support','certification']),version:short,title:short,body:text}),
  coupons:z.object({code:z.string().trim().min(2).max(60).transform(v=>v.toUpperCase()),description:nullable,discount_type:z.enum(['percent','fixed']),discount_value:z.number().int().positive(),course_id:z.string().uuid().nullable(),starts_at:z.string().datetime({offset:true}).nullable(),ends_at:z.string().datetime({offset:true}).nullable(),max_uses:z.number().int().positive().nullable(),active:z.boolean()}).refine(v=>v.discount_type!=='percent'||v.discount_value<=99,'El porcentaje debe ser menor a 100.'),
  promotions:z.object({name:short,audience:z.enum(['alumni','group']),minimum_quantity:z.number().int().positive().max(50),discount_type:z.enum(['percent','fixed']),discount_value:z.number().int().positive(),course_id:z.string().uuid().nullable(),starts_at:z.string().datetime({offset:true}).nullable(),ends_at:z.string().datetime({offset:true}).nullable(),active:z.boolean()}).refine(v=>v.discount_type!=='percent'||v.discount_value<=99,'El porcentaje debe ser menor a 100.'),
  invoice_requests:z.object({status:z.enum(['pending','issued','rejected','cancelled']),notes:nullable}),
  notification_templates:z.object({name:short,subject:short,body:text,enabled:z.boolean()}),
  contact_messages:z.object({status:z.enum(['new','read','resolved','archived'])}),
} as const;


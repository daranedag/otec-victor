import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { hashPassword,verifyPassword,tokenHash } from '../src/server/password';
import { verifyWebhookSignature,paymentStatus,paymentMatchesOrder } from '../src/server/payment-rules';
import { checkoutSchema,contactSchema,profileSchema } from '../src/server/validation';
import { adminSchemas } from '../src/server/admin-schemas';

test('passwords use a different random salt and can be verified without storing the password',async()=>{
  const a=await hashPassword('a-strong-test-password');
  const b=await hashPassword('a-strong-test-password');
  assert.notEqual(a,b);
  assert.equal(await verifyPassword('a-strong-test-password',a),true);
  assert.equal(await verifyPassword('incorrect-pass',a),false);
  assert.equal(await verifyPassword('incorrect-pass','invalid'),false);
  assert.equal(tokenHash('session-token').length,64);
});
test('Mercado Pago valid signature, invalid signature and changed resource ID',()=>{
  const secret='test-secret';
  const signature=createHmac('sha256',secret).update('id:123;request-id:req;ts:123456;').digest('hex');
  assert.equal(verifyWebhookSignature(secret,'ts=123456,v1='+signature,'req','123'),true);
  assert.equal(verifyWebhookSignature(secret,'ts=123456,v1='+signature,'req','124'),false);
  assert.equal(verifyWebhookSignature(secret,'ts=123456,v1=invalid','req','123'),false);
  assert.equal(verifyWebhookSignature('','ts=123456,v1='+signature,'req','123'),false);
});
test('reconciliation compares ID, price and currency',()=>{
  const order={id:'order',amount_clp:120000};
  const pay={external_reference:'order',transaction_amount:120000,currency_id:'CLP'};
  assert.equal(paymentMatchesOrder(pay,order),true);
  assert.equal(paymentMatchesOrder({...pay,transaction_amount:90000},order),false);
  assert.equal(paymentMatchesOrder({...pay,currency_id:'USD'},order),false);
  assert.equal(paymentMatchesOrder({...pay,external_reference:'other'},order),false);
});
test('payment status handles refunds and processing',()=>{
  assert.equal(paymentStatus('approved'),'approved');
  assert.equal(paymentStatus('in_process'),'pending');
  assert.equal(paymentStatus('charged_back'),'refunded');
  assert.equal(paymentStatus('refunded'),'refunded');
  assert.equal(paymentStatus('rejected'),'rejected');
});
test('contact validation rejects incomplete contacts',()=>{
  assert.equal(contactSchema.safeParse({name:'A',email:'invalid',message:'hola'}).success,false);
  assert.equal(contactSchema.safeParse({name:'Estudiante',email:'student@example.com',phone:'',message:'Consulta acerca de cursos'}).success,true);
});
test('profile updates cannot edit the account ID or role',()=>{
  assert.equal(profileSchema.safeParse({role:'admin'}).success,false);
  assert.equal(profileSchema.safeParse({user_id:'other'}).success,false);
  assert.equal(profileSchema.safeParse({fullName:'Alumno de prueba',phone:'123456789'}).success,true);
});
test('checkout requires a valid UUID and does not accept other amounts',()=>{
  assert.equal(checkoutSchema.safeParse({courseId:'fake'}).success,false);
  const validated=checkoutSchema.parse({courseId:'380379a2-6d80-4a5d-9d6f-6e71a7f092bd',amount_clp:1});
  assert.equal('amount_clp' in validated,false);
});
test('calendar rejects dates out of order and accepts ISO date ranges',()=>{
  const schedule={slug:'prueba',course_id:null,course_title:'Prueba',start_date:'2027-01-01',end_date:'2027-01-31',capacity:10,enrollment_deadline:null,time_label:null,modality:'Online',note:null,status:'published',display_order:0,metadata:{}};
  assert.equal(adminSchemas.course_schedules.safeParse(schedule).success,true);
  assert.equal(adminSchemas.course_schedules.safeParse({...schedule,end_date:'2026-12-31'}).success,false);
});
test('admin schema filters database identity and rejects invalid URLs',()=>{
  const block={slug:'home',section:'home',title:'Home',eyebrow:null,body:null,content:{},status:'draft',display_order:0,id:'injected'};
  assert.equal('id' in adminSchemas.site_blocks.parse(block),false);
  const course={slug:'test',title:'Test',short_description:'Resumen',description:'Descripción',objective:'Objetivo',contents:[],audience:'A',modality:'Online',price_clp:1,duration_hours:1,delivery_mode:'asynchronous',access_days:null,thumbnail_url:null,moodle_course_url:'javascript:alert(1)',status:'draft',display_order:0,metadata:{}};
  assert.equal(adminSchemas.courses.safeParse(course).success,false);
});


import {validRut,normalizeRut} from '../src/lib/student';
import {calculateAmount,purchaseInput,quoteInput} from '../src/lib/commerce';
test('Chile RUT check digit is validated and formatting is normalized',()=>{
  assert.equal(validRut('12.345.678-5'),true);
  assert.equal(validRut('12.345.678-9'),false);
  assert.equal(normalizeRut('12.345.678-5'),'12345678-5');
});
test('group and alumni discount arithmetic stays in integer CLP',()=>{
  assert.deepEqual(calculateAmount(120000,3,{discount_type:'percent',discount_value:15}),{subtotalClp:360000,discountClp:54000,totalClp:306000});
  assert.deepEqual(calculateAmount(120000,2,{discount_type:'fixed',discount_value:15000}),{subtotalClp:240000,discountClp:30000,totalClp:210000});
  assert.equal(calculateAmount(100,1,{discount_type:'fixed',discount_value:200}).totalClp,0);
});
test('quotes cap quantity and purchases require approved price and legal versions',()=>{
  const courseId='380379a2-6d80-4a5d-9d6f-6e71a7f092bd';
  assert.equal(quoteInput.safeParse({courseId,quantity:0}).success,false);
  assert.equal(quoteInput.safeParse({courseId,quantity:51}).success,false);
  assert.equal(purchaseInput.safeParse({courseId,quantity:1,expectedTotal:120000,legalAcceptanceIds:[]}).success,false);
  const doc='380379a2-6d80-4a5d-9d6f-6e71a7f092bd';
  assert.equal(purchaseInput.safeParse({courseId,quantity:1,expectedTotal:120000,legalAcceptanceIds:[doc,doc]}).success,false);
  assert.equal(purchaseInput.safeParse({courseId,quantity:1,expectedTotal:120000,legalAcceptanceIds:[doc,"380379a2-6d80-4a5d-9d6f-6e71a7f092be"]}).success,true);
});


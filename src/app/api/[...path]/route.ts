import { NextRequest,after } from 'next/server';
import { z } from 'zod';
import { body, json, errorResponse, ApiError, requireSameOrigin } from '@/server/http';
import { getUser, requireUser, signup, login, loginSchema, signupSchema, setSession, revokeSession, rateLimit, requestIp, changePassword, passwordChangeSchema } from '@/server/auth';
import { blocks, siteSettings, publicCourses, courseBySlug, testimonials, schedules, homepage, paymentProviders } from '@/server/content';
import { profile, updateProfile, contact, enrollments, orders } from '@/server/accounts';
import { contactSchema, profileSchema, checkoutSchema } from '@/server/validation';
import { checkout, webhook, reconcilePayment } from '@/server/payments';
import { dashboard, listResource, saveResource } from '@/server/admin';
import { moodleConnectionStatus,retryMoodle, syncMoodle,syncProgress } from '@/server/moodle';
import { publicLegal,publishLegal } from '@/server/legal';
import { quote,ownGroupSeats,redeemSeat } from '@/server/commerce';
import { quoteInput,purchaseInput } from '@/lib/commerce';
import { requestAccountToken,consumeAccountToken,scheduleNotifications,sendNotifications,emailStatus,sendTestEmail } from '@/server/notifications';
import { getCertificate,ownCertificates,issueCertificate,revokeCertificate,completeEnrollment } from '@/server/certificates';
import { query } from '@/server/db';
import { timingSafeEqual } from 'node:crypto';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
type Context={params:Promise<{path:string[]}>};

async function dispatch(request:NextRequest,ctx:Context){
  try{
    const path=(await ctx.params).path;
    const endpoint=path.join('/');
    const method=request.method;
    if(endpoint==='payments/mercadopago/webhook' && ['GET','POST'].includes(method)){
      const result=await webhook(request);after(()=>sendNotifications().catch(()=>{}));return json(result);
    }
    if(['jobs/moodle','jobs/moodle-progress','jobs/notifications'].includes(endpoint) && ['GET','POST'].includes(method)){
      const actual=request.headers.get('authorization')??'';
      const expected='Bearer '+(process.env.CRON_SECRET??'');
      if(!process.env.CRON_SECRET || Buffer.byteLength(actual)!==Buffer.byteLength(expected) || !timingSafeEqual(Buffer.from(actual),Buffer.from(expected))) throw new ApiError(401,'No autorizado.');
      await query('delete from sessions where expires_at<=now()');
      await query('delete from rate_limits where expires_at<=now()');
      await query('delete from account_tokens where expires_at<=now()');
      if(endpoint==='jobs/notifications') return json(await scheduleNotifications());
      if(endpoint==='jobs/moodle-progress')return json(await syncProgress());
      return json(await retryMoodle());
    }
    if(method!=='GET') requireSameOrigin(request);
    if(method==='GET'){
      if(endpoint==='health'){if(process.env.DATABASE_URL) await query('select 1'); return json({ok:true,service:'vyrcap-next',database:process.env.DATABASE_URL?'connected':'not_configured'});}
      if(endpoint==='content/homepage') return json(await homepage());
      if(endpoint==='content/site') return json(await siteSettings());
      if(endpoint==='content/blocks') return json(await blocks());
      if(endpoint==='courses') return json(await publicCourses());
      if(path[0]==='courses' && path.length===2) return json(await courseBySlug(path[1]));
      if(endpoint==='testimonials') return json(await testimonials());
      if(endpoint==='course-schedules') return json(await schedules());
      if(endpoint==='legal') return json(await publicLegal());
      if(path[0]==='certificates'&&path.length===2) return json(await getCertificate(path[1]));
      if(endpoint==='payment-providers') return json(await paymentProviders());
      if(endpoint==='auth/session') return json({user:await getUser(request)});
      if(endpoint.startsWith('me/')){
        const user=await requireUser(request);
        if(endpoint==='me/profile') return json(await profile(user.id));
        if(endpoint==='me/enrollments') return json(await enrollments(user.id));
        if(endpoint==='me/payment-orders') return json(await orders(user.id));
        if(endpoint==='me/group-seats') return json(await ownGroupSeats(user.id));
        if(endpoint==='me/certificates') return json(await ownCertificates(user.id));
      }
    }
    if(method==='POST'){
      if(endpoint==='auth/signup' || endpoint==='auth/login'){
        await rateLimit('auth:ip:'+requestIp(request),20);
        const input=await body(request);
        const parsed=loginSchema.parse(input);
        await rateLimit('auth:email:'+parsed.email,8,300);
        const user=endpoint==='auth/signup'?await signup(signupSchema.parse(input)):await login(parsed);
        const response=json({user},endpoint==='auth/signup'?201:200);
        await revokeSession(request,response);
        await setSession(response,user);
        if(endpoint==='auth/signup')after(()=>sendNotifications().catch(()=>{}));
        return response;
      }
      if(endpoint==='auth/logout'){
        const response=json({ok:true}); await revokeSession(request,response); return response;
      }
      if(['auth/recover','auth/resend-verification'].includes(endpoint)){
        await rateLimit('account-token:'+requestIp(request),10,300);
        const input=z.object({email:z.string().trim().email().max(160).transform(v=>v.toLowerCase())}).parse(await body(request));
        await rateLimit('account-email:'+input.email,3,600);
        const result=await requestAccountToken(input.email,endpoint==='auth/recover'?'reset_password':'verify_email');
        after(()=>sendNotifications().catch(()=>{}));return json(result);
      }
      if(endpoint==='auth/verify-email'){
        await rateLimit('verify:'+requestIp(request),20,300);
        const input=z.object({token:z.string().max(100)}).parse(await body(request));
        return json(await consumeAccountToken(input.token,'verify_email'));
      }
      if(endpoint==='auth/reset-password'){
        await rateLimit('reset:'+requestIp(request),10,300);
        const input=z.object({token:z.string().max(100),password:z.string().min(12).max(128)}).parse(await body(request));
        return json(await consumeAccountToken(input.token,'reset_password',input.password));
      }
      if(endpoint==='commerce/quote'){
        await rateLimit('quote:'+requestIp(request),30);
        return json(await quote(quoteInput.parse(await body(request)),await getUser(request)));
      }
      if(endpoint==='me/redeem-seat'){
        const user=await requireUser(request);
        await rateLimit('redeem:'+user.id,15);
        const input=z.object({code:z.string().trim().regex(/^[a-f0-9]{32}$/i).transform(v=>v.toLowerCase())}).parse(await body(request));
        const id=await redeemSeat(user,input.code);
        await syncMoodle(id);after(()=>sendNotifications().catch(()=>{}));
        return json({ok:true});
      }
      if(endpoint==='me/progress'){
        const user=await requireUser(request);
        await rateLimit('progress:'+user.id,2,300);
        const result=await syncProgress(user.id);after(()=>sendNotifications().catch(()=>{}));return json(result);
      }
      if(endpoint==='contact'){
        await rateLimit('contact:'+requestIp(request),10,300);
        const result=await contact(contactSchema.parse(await body(request)));after(()=>sendNotifications().catch(()=>{}));return json(result,201);
      }
      if(endpoint==='payments/mercadopago/create-preference'){
        const user=await requireUser(request);
        await rateLimit('payment:'+user.id,10);
        const input=purchaseInput.parse(await body(request));
        if(input.userId && input.userId!==user.id) throw new ApiError(403,'Identidad no autorizada.');
        return json(await checkout(input,user));
      }
    }
    if(method==='PUT' && endpoint==='me/password'){
      const user=await requireUser(request);
      await rateLimit('password:'+user.id,5,300);
      await changePassword(user.id,passwordChangeSchema.parse(await body(request)));
      const response=json({ok:true});
      await setSession(response,user);
      return response;
    }
    if(method==='PUT' && endpoint==='me/profile'){
      const user=await requireUser(request);
      return json(await updateProfile(user.id,profileSchema.parse(await body(request))));
    }
    if(path[0]==='admin'){
      const admin=await requireUser(request,true);
      if(method==='GET' && endpoint==='admin/dashboard') return json(await dashboard());
      if(method==='GET' && endpoint==='admin/moodle-status') return json(await moodleConnectionStatus());
      if(method==='GET' && endpoint==='admin/email-status') return json(emailStatus());
      if(method==='POST' && endpoint==='admin/test-email'){
        await rateLimit('admin-test-email:'+admin.id,1,300);
        return json(await sendTestEmail(admin.email));
      }
      if(method==='GET' && path.length===2){
        const page=z.coerce.number().int().min(0).max(10000).parse(request.nextUrl.searchParams.get('page')??0);
        return json(await listResource(path[1],page*50));
      }
      if(method==='POST'&&['admin/publish-legal','admin/issue-certificate','admin/revoke-certificate','admin/complete-enrollment'].includes(endpoint)){
        const input=z.object({id:z.string().uuid()}).parse(await body(request));
        const result=await (endpoint==='admin/publish-legal'?publishLegal(input.id):endpoint==='admin/issue-certificate'?issueCertificate(input.id):endpoint==='admin/complete-enrollment'?completeEnrollment(input.id):revokeCertificate(input.id));after(()=>sendNotifications().catch(()=>{}));return json(result);
      }
      if(method==='POST' && endpoint==='admin/reconcile-payment'){
        const input=z.object({paymentId:z.string().regex(/^\d{1,30}$/)}).parse(await body(request));
        const result=await reconcilePayment(input.paymentId);after(()=>sendNotifications().catch(()=>{}));return json(result);
      }
      if(method==='POST' && endpoint==='admin/retry-moodle'){
        const input=z.object({enrollmentId:z.string().uuid()}).parse(await body(request));
        const result=await syncMoodle(input.enrollmentId);after(()=>sendNotifications().catch(()=>{}));return json(result);
      }
      if(method==='POST' && path.length===2) return json(await saveResource(path[1],null,await body(request)),201);
      if(method==='PUT' && path.length===3) return json(await saveResource(path[1],path[2],await body(request)));
    }
    throw new ApiError(404,'Ruta no encontrada.');
  }catch(error){return errorResponse(error);}
}
export const GET=dispatch;
export const POST=dispatch;
export const PUT=dispatch;






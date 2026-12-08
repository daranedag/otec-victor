import 'server-only';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { NextRequest, NextResponse } from 'next/server';
import { query, transaction } from './db';
import { ApiError } from './http';
import { hashPassword, verifyPassword, tokenHash } from './password';
import { acceptLegal, requiredRegistration } from './legal';
import { enqueue,issueAccountToken } from './notifications';
import { validRut,normalizeRut } from '@/lib/student';

export const SESSION_COOKIE = 'vyrcap_session';
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const credentials = z.object({ email: z.string().trim().email().max(160).transform(v => v.toLowerCase()), password: z.string().min(8).max(128) });
export const loginSchema = credentials;
export const signupSchema=credentials.extend({
  firstNames:z.string().trim().min(2).max(100),
  lastNames:z.string().trim().min(2).max(100),
  documentType:z.enum(['rut','passport','other']),
  documentNumber:z.string().trim().min(3).max(40),
  phone:z.string().trim().min(7).max(40),
  occupation:z.string().trim().max(120).optional(),
  region:z.string().trim().min(2).max(80),
  commune:z.string().trim().min(2).max(80),
  legalAcceptanceIds:z.array(z.string().uuid()).min(2).max(12).refine(v=>new Set(v).size===v.length)
}).refine(v=>v.documentType!=='rut'||validRut(v.documentNumber),{message:'RUT inválido.',path:['documentNumber']});
export type User = { id: string; email: string; role: 'student' | 'admin' | 'instructor'; email_verified_at?: string | null };
export async function rateLimit(key: string, max: number, seconds = 60) {
  const [row] = await query<{ hits: number }>(`
    insert into rate_limits(key,hits,expires_at) values($1,1,now()+$2*interval '1 second')
    on conflict(key) do update set hits=case when rate_limits.expires_at <= now() then 1 else rate_limits.hits+1 end,
      expires_at=case when rate_limits.expires_at <= now() then excluded.expires_at else rate_limits.expires_at end
    returning hits`, [tokenHash(key), seconds]);
  if (row.hits > max) throw new ApiError(429, 'Demasiadas solicitudes. Intenta más tarde.');
}
export function requestIp(request: Request) {
  return request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
}
export async function signup(input: z.infer<typeof signupSchema>) {
  const password = await hashPassword(input.password);
  try {
    return await transaction(async client => {
      const { rows: [account] } = await client.query<{id:string;email:string}>('insert into accounts(email,password_hash) values($1,$2) returning id,email', [input.email, password]);
      const doc=input.documentType==='rut'?normalizeRut(input.documentNumber):input.documentNumber;
      const fullName=input.firstNames+' '+input.lastNames;
      await client.query('insert into profiles(user_id,full_name,first_names,last_names,document_type,document_number,rut,phone,occupation,region,commune) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
        [account.id,fullName,input.firstNames,input.lastNames,input.documentType,doc,input.documentType==='rut'?doc:null,input.phone,input.occupation||null,input.region,input.commune]);
      await acceptLegal(client,account.id,input.legalAcceptanceIds,requiredRegistration);
      await enqueue(client,'welcome',account.email,{name:fullName},'welcome:'+account.id);
      await issueAccountToken(client,account,'verify_email');
      return { ...account, role: 'student' as const };
    });
  } catch (e) {
    if ((e as {code?:string}).code === '23505') throw new ApiError(409, 'No fue posible registrar esos datos; verifica que el correo o documento no esté registrado.');
    throw e;
  }
}
export async function login(input: z.infer<typeof loginSchema>): Promise<User> {
  const [account] = await query<User & { password_hash: string }>('select a.id,a.email,a.password_hash,a.email_verified_at,p.role from accounts a join profiles p on p.user_id=a.id where a.email=$1', [input.email]);
  const valid = await verifyPassword(input.password, account?.password_hash ?? 'scrypt:' + '0'.repeat(32) + ':' + '0'.repeat(128));
  if (!account || !valid) throw new ApiError(401, 'Correo o contraseña incorrectos.');
  return { id: account.id, email: account.email, role: account.role,email_verified_at:account.email_verified_at };
}
export async function setSession(response: NextResponse, user: User) {
  const token = randomBytes(32).toString('base64url');
  await query('insert into sessions(token_hash,user_id,expires_at) values($1,$2,now()+$3*interval \'1 second\')', [tokenHash(token), user.id, SESSION_SECONDS]);
  response.cookies.set(SESSION_COOKIE, token, { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:'lax', path:'/', maxAge: SESSION_SECONDS });
}
export async function readSession(token?: string): Promise<User | null> {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [user] = await query<User>('select a.id,a.email,a.email_verified_at,p.role from sessions s join accounts a on a.id=s.user_id join profiles p on p.user_id=a.id where token_hash=$1 and expires_at>now()', [tokenHash(token)]);
  return user ?? null;
}
export async function getUser(request: NextRequest) { return readSession(request.cookies.get(SESSION_COOKIE)?.value); }
export async function requireUser(request: NextRequest, admin = false) {
  const user = await getUser(request);
  if (!user) throw new ApiError(401, 'Inicia sesión para continuar.');
  if (admin && user.role !== 'admin') throw new ApiError(403, 'Acceso administrativo requerido.');
  return user;
}
export async function revokeSession(request: NextRequest, response: NextResponse) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) await query('delete from sessions where token_hash=$1', [tokenHash(token)]);
  response.cookies.set(SESSION_COOKIE, '', {httpOnly:true, sameSite:'lax', secure:process.env.NODE_ENV==='production', path:'/', maxAge:0});
}


export const passwordChangeSchema=z.object({currentPassword:z.string().min(8).max(128),newPassword:z.string().min(12).max(128)});
export async function changePassword(userId:string, input:z.infer<typeof passwordChangeSchema>) {
  const [account]=await query<{password_hash:string}>('select password_hash from accounts where id=$1',[userId]);
  if(!account || !(await verifyPassword(input.currentPassword,account.password_hash))) throw new ApiError(401,'La contraseña actual no es correcta.');
  const hash=await hashPassword(input.newPassword);
  await transaction(async client=>{
    // Avoid concurrent password changes using a compare-and-set update.
    const result=await client.query('update accounts set password_hash=$2 where id=$1 and password_hash=$3',[userId,hash,account.password_hash]);
    if(!result.rowCount) throw new ApiError(409,'La contraseña fue modificada. Inicia sesión nuevamente.');
    await client.query('delete from sessions where user_id=$1',[userId]);
  });
}




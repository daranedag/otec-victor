import test from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {GET,POST,PUT} from '../src/app/api/[...path]/route';

const ctx=(...parts:string[])=>({params:Promise.resolve({path:parts})});
test('public health and catalog work in explicit local demo mode',async()=>{
  const previous=process.env.DATABASE_URL;
  const prevEnv=process.env.NODE_ENV;
  const prevDemo=process.env.DEMO_MODE;
  delete process.env.DATABASE_URL;
  (process.env as Record<string,string|undefined>).NODE_ENV='test';
  process.env.DEMO_MODE='true';
  try{
    const health=await GET(new NextRequest('http://localhost:3000/api/health'),ctx('health'));
    assert.equal(health.status,200);
    assert.equal((await health.json()).database,'not_configured');
    const courses=await GET(new NextRequest('http://localhost:3000/api/courses'),ctx('courses'));
    assert.equal(courses.status,200);
    assert.ok((await courses.json()).length>0);
    const missing=await GET(new NextRequest('http://localhost:3000/api/courses/not-found'),ctx('courses','not-found'));
    assert.equal(missing.status,404);
  }finally{
    if(previous!==undefined)process.env.DATABASE_URL=previous;
    if(prevEnv!==undefined)(process.env as Record<string,string|undefined>).NODE_ENV=prevEnv;
    if(prevDemo!==undefined)process.env.DEMO_MODE=prevDemo;
  }
});
test('profile, student purchase and admin endpoints require a valid session',async()=>{
  const profile=await GET(new NextRequest('http://localhost:3000/api/me/profile'),ctx('me','profile'));
  assert.equal(profile.status,401);
  const purchase=await POST(new NextRequest('http://localhost:3000/api/payments/mercadopago/create-preference',{method:'POST',headers:{'content-type':'application/json'},body:'{}'}),ctx('payments','mercadopago','create-preference'));
  assert.equal(purchase.status,401);
  const admin=await GET(new NextRequest('http://localhost:3000/api/admin/dashboard'),ctx('admin','dashboard'));
  assert.equal(admin.status,401);
  const emailStatus=await GET(new NextRequest('http://localhost:3000/api/admin/email-status'),ctx('admin','email-status'));
  assert.equal(emailStatus.status,401);
  const emailTest=await POST(new NextRequest('http://localhost:3000/api/admin/test-email',{method:'POST'}),ctx('admin','test-email'));
  assert.equal(emailTest.status,401);
});
test('cross-site mutation is rejected before reading credentials',async()=>{
  const r=await PUT(new NextRequest('http://localhost:3000/api/me/profile',{method:'PUT',headers:{origin:'https://another.example','content-type':'application/json'},body:'{}'}),ctx('me','profile'));
  assert.equal(r.status,403);
});

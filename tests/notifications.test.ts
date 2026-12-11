import test from 'node:test';
import assert from 'node:assert/strict';
import {emailStatus,sendNotifications,sendTestEmail} from '../src/server/notifications';

test('Resend test sends only to the selected administrator without enabling the queue',async()=>{
  const names=['RESEND_API_KEY','EMAIL_FROM','EMAIL_NOTIFICATIONS_ENABLED'] as const;
  const previous=names.map(name=>process.env[name]);
  const originalFetch=globalThis.fetch;
  let calls=0;
  try{
    process.env.RESEND_API_KEY='fake-test-key';
    process.env.EMAIL_FROM='VYRCAP <notificaciones@example.invalid>';
    process.env.EMAIL_NOTIFICATIONS_ENABLED='false';
    globalThis.fetch=async(input,init)=>{
      calls++;
      assert.equal(String(input),'https://api.resend.com/emails');
      assert.equal(init?.method,'POST');
      const payload=JSON.parse(String(init?.body));
      assert.deepEqual(payload.to,['admin@example.invalid']);
      assert.equal(payload.from,process.env.EMAIL_FROM);
      assert.match(payload.subject,/prueba/);
      return Response.json({id:'mock-message-id'});
    };
    assert.deepEqual(emailStatus(),{configured:true,enabled:false,sender:process.env.EMAIL_FROM});
    assert.deepEqual(await sendNotifications(),{enabled:false,processed:0});
    assert.equal(calls,0);
    assert.deepEqual(await sendTestEmail('admin@example.invalid'),{ok:true,recipient:'admin@example.invalid',messageId:'mock-message-id'});
    assert.equal(calls,1);
    assert.equal(emailStatus().enabled,false);
  }finally{
    globalThis.fetch=originalFetch;
    names.forEach((name,i)=>{if(previous[i]===undefined)delete process.env[name];else process.env[name]=previous[i];});
  }
});

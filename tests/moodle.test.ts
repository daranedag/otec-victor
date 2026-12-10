import test from 'node:test';
import assert from 'node:assert/strict';
import { moodleBaseUrl, positiveRoleId, resolveMoodleCourseId, requiredMoodleFunctions } from '../src/lib/moodle-config';
import { moodleConnectionStatus } from '../src/server/moodle';
import { GET } from '../src/app/api/[...path]/route';
import { NextRequest } from 'next/server';

const base='https://aula.vyrcap.cl';
test('Moodle course mapping requires a real course id in the correct installation',()=>{
  assert.equal(moodleBaseUrl(base+'/'),base);
  assert.equal(moodleBaseUrl('http://aula.vyrcap.cl'),null);
  assert.equal(moodleBaseUrl('https://user:password@aula.vyrcap.cl'),null);
  assert.equal(positiveRoleId('7'),7);
  assert.equal(positiveRoleId('0'),null);
  assert.equal(positiveRoleId(true),null);
  assert.equal(positiveRoleId('1e2'),null);
  assert.equal(resolveMoodleCourseId(base,base+'/course/view.php?id=23',{}),23);
  assert.equal(resolveMoodleCourseId(base,base,{moodle_course_id:'23'}),23);
  assert.equal(resolveMoodleCourseId(base,base,{}),null);
  assert.equal(resolveMoodleCourseId(base,base+'/course/view.php?id=1',{}),null);
  assert.equal(resolveMoodleCourseId(base,'https://moodle.example.com/course/view.php?id=23',{}),null);
  assert.equal(resolveMoodleCourseId(base,base+'/course/view.php?id=23',{moodle_course_id:24}),null);
  assert.equal(resolveMoodleCourseId(base,base+'/course/view.php?id=invalid',{moodle_course_id:23}),null);
});

test('Moodle connection diagnostics only expose safe status and accessible real courses',async()=>{
  const keys=['MOODLE_BASE_URL','MOODLE_TOKEN','MOODLE_ROLE_ID'];
  const previous=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
  const originalFetch=globalThis.fetch;
  const fakeToken='not-a-real-secret-token';
  try{
    process.env.MOODLE_BASE_URL=base;
    delete process.env.MOODLE_TOKEN;
    delete process.env.MOODLE_ROLE_ID;
    assert.equal((await moodleConnectionStatus()).status,'not_configured');
    process.env.MOODLE_TOKEN=fakeToken;
    process.env.MOODLE_ROLE_ID='7';
    globalThis.fetch=async (input,init)=>{
      assert.equal(String(input),base+'/webservice/rest/server.php');
      assert.equal(init?.redirect,'error');
      assert.equal(init?.method,'POST');
      const body=init?.body as URLSearchParams;
      assert.equal(body.get('wstoken'),fakeToken);
      if(body.get('wsfunction')==='core_webservice_get_site_info')return Response.json({functions:requiredMoodleFunctions.map(name=>({name}))});
      assert.equal(body.get('wsfunction'),'core_course_get_courses');
      return Response.json([{id:1,fullname:'Inicio'},{id:23,fullname:'Prueba',visible:1}]);
    };
    const connected=await moodleConnectionStatus();
    assert.equal(connected.status,'connected');
    assert.deepEqual(connected.courses,[{id:23,name:'Prueba',url:base+'/course/view.php?id=23',visible:true}]);
    assert.equal(JSON.stringify(connected).includes(fakeToken),false);
    globalThis.fetch=async()=>Response.json({functions:[{name:'core_webservice_get_site_info'}]});
    const incomplete=await moodleConnectionStatus();
    assert.equal(incomplete.status,'incomplete');
    assert.equal(incomplete.missingFunctions.length,8);
    globalThis.fetch=async()=>Response.json({exception:'webservice_access_exception',message:fakeToken,errorcode:'accessexception'});
    const failed=await moodleConnectionStatus();
    assert.equal(failed.status,'error');
    assert.equal(JSON.stringify(failed).includes(fakeToken),false);
  }finally{
    globalThis.fetch=originalFetch;
    for(const key of keys)if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];
  }
});

test('Moodle diagnostic endpoint is inaccessible without an administrator session',async()=>{
  const response=await GET(new NextRequest('http://localhost:3000/api/admin/moodle-status'),{params:Promise.resolve({path:['admin','moodle-status']})});
  assert.equal(response.status,401);
});

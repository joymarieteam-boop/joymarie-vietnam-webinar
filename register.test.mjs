import test from 'node:test';
import assert from 'node:assert/strict';
import endpoint from './register.js';

// All requests use synthetic input and a mock upstream. No network calls.
test('registration contract and failure paths', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-29T12:00:00Z') });
  const origin = 'https://www.joymariellc.com';
  const testWebhook = 'https://services.leadconnectorhq.com/hooks/test-location/webhook-trigger/test-only';
  const original = Object.fromEntries(['GHL_WEBHOOK_URL','REGISTRATION_ENABLED','ALLOWED_ORIGINS'].map(k => [k,process.env[k]]));
  const realFetch = globalThis.fetch;
  const sent = [];
  let upstreamStatus = 200;
  let upstreamThrows = false;
  process.env.GHL_WEBHOOK_URL = testWebhook;
  process.env.REGISTRATION_ENABLED = 'true';
  delete process.env.ALLOWED_ORIGINS;
  globalThis.fetch = async (url, opts) => {
    assert.equal(url, testWebhook);
    assert.equal(opts.redirect, 'error');
    sent.push(JSON.parse(opts.body));
    if (upstreamThrows) throw new Error('mock upstream failure');
    return new Response('{}', {status: upstreamStatus});
  };
  const valid = {full_name:'Test Registrant',email:'test@example.invalid',phone:'+1 (202) 555-0147',webinar_datetime_utc:'2027-01-06T00:00:00.000Z',website:''};
  const request = ({body=valid, requestOrigin=origin, method='POST', contentType='application/json', path='/api/register'}={}) =>
    new Request('https://test.invalid' + path, {
      method,
      headers:{Origin:requestOrigin,'Content-Type':contentType},
      ...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{})
    });
  const check = async (status, opts) => {
    const response = await endpoint.fetch(request(opts));
    assert.equal(response.status,status);
    if (opts?.requestOrigin !== 'https://wrong.invalid') assert.equal(response.headers.get('Access-Control-Allow-Origin'), opts?.requestOrigin || origin);
    return response;
  };
  try {
    await check(204,{method:'OPTIONS'});
    await check(403,{requestOrigin:'https://wrong.invalid'});
    await check(405,{method:'GET'});
    await check(404,{path:'/api/wrong'});
    await check(415,{contentType:'text/plain'});
    await check(400,{body:'{broken'});
    await check(400,{body:'x'.repeat(9000)});
    await check(400,{body:{...valid,website:'bot'}});
    await check(400,{body:{...valid,email:'invalid'}});
    await check(400,{body:{...valid,phone:'12345'}});
    await check(409,{body:{...valid,webinar_datetime_utc:'2027-04-07T00:00:00.000Z'}});
    assert.equal(sent.length,0);
    process.env.REGISTRATION_ENABLED='false';
    await check(503);
    process.env.REGISTRATION_ENABLED='true';
    process.env.GHL_WEBHOOK_URL='https://example.invalid/hooks/test';
    await check(503);
    process.env.GHL_WEBHOOK_URL=testWebhook;
    assert.equal(sent.length,0);
    for(const date of ['2027-01-06','2027-02-03','2027-03-03']){
      const response=await check(200,{body:{...valid,webinar_datetime_utc:date+'T00:00:00.000Z'}});
      const result=await response.json();
      assert.equal(result.ok,true);
      const payload=sent.at(-1);
      assert.equal(payload.registration_id,result.registration_id);
      assert.equal(payload.webinar_schedule,date+' | 7:00 AM Vietnam time');
      assert.equal(payload.webinar_date,date);
      assert.equal(payload.webinar_datetime_utc,date+'T00:00:00.000Z');
      assert.equal(payload.webinar_timezone,'Asia/Ho_Chi_Minh');
      assert.equal(payload.phone,'+12025550147');
      assert.equal(payload.full_name,'Test Registrant');
      assert.equal(payload.first_name,'Test');
      assert.equal(payload.last_name,'Registrant');
      assert.equal(payload.lead_source,'Vietnam Webinar Website');
      assert.equal(payload.email,'test@example.invalid');
      assert.equal(payload.webinar_time_vietnam,'7:00 AM');
    }
    const blank={...valid};
    delete blank.phone;
    await check(200,{body:blank,requestOrigin:'https://joymariellc.com'});
    assert.equal(Object.hasOwn(sent.at(-1),'phone'),false);
    upstreamStatus=500;
    await check(502);
    upstreamThrows=true;
    await check(502);
    t.mock.timers.setTime(Date.parse('2027-01-06T00:00:00Z'));
    await check(409);
  } finally {
    globalThis.fetch=realFetch;
    for (const [k,v] of Object.entries(original)) { if(v===undefined)delete process.env[k]; else process.env[k]=v; }
    t.mock.timers.reset();
  }
});

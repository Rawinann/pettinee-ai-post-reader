import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createCloudAuth,digest,REMEMBER_SECONDS} from '../cloud/auth.mjs';
import {createCloudHTTP} from '../cloud/http.mjs';
import {takeTeamToken} from '../cloud/team-link-entry.mjs';

const token='X'.repeat(32),secret='synthetic-team-secret-'.repeat(3),origin='https://test.example';
function fixture(){let now=Date.now();const options={secret,origin,teamAccessHash:digest(token),store:{loginAttempt:async()=>true},clock:()=>now};return {auth:createCloudAuth(options),options,advance:n=>now+=n};}

test('a private link works without password users and issues a protected 30-day team session',async()=>{
 const f=fixture(),value=await f.auth.loginWithLink({headers:{}},{token});
 for(const flag of ['HttpOnly','Secure','SameSite=Strict','Max-Age=2592000'])assert.ok(value.cookie.includes(flag));
 const cookie=value.cookie.split(';')[0];assert.equal(f.auth.user({headers:{cookie}}).email,'team-link');
 f.advance(86400000);assert.equal(f.auth.user({headers:{cookie}}).access,'team-link');
 f.advance(REMEMBER_SECONDS*1000);assert.throws(()=>f.auth.user({headers:{cookie}}),e=>e.statusCode===401);
});

test('invalid, revoked and disabled links fail; tampered and rotated sessions fail',async()=>{
 const f=fixture();
 for(const value of ['',token+'x','Y'.repeat(32),null])await assert.rejects(f.auth.loginWithLink({headers:{}},{token:value}),e=>e.statusCode===401);
 const result=await f.auth.loginWithLink({headers:{}},{token}),cookie=result.cookie.split(';')[0];
 assert.throws(()=>f.auth.user({headers:{cookie:cookie+'x'}}),e=>e.statusCode===401);
 const rotated=createCloudAuth({...f.options,teamAccessHash:digest('Y'.repeat(32))});
 assert.throws(()=>rotated.user({headers:{cookie}}),e=>e.statusCode===401);
 assert.match(f.auth.logout(),/Max-Age=0;/);
 assert.throws(()=>createCloudAuth({...f.options,teamAccessHash:'wrong'}));
});

test('link attempts retain rate limiting and origin checks',async()=>{
 const f=fixture(),limited=createCloudAuth({...f.options,store:{loginAttempt:async()=>false}});
 await assert.rejects(limited.loginWithLink({headers:{}},{token}),e=>e.statusCode===429);
 assert.throws(()=>f.auth.checkOrigin({headers:{origin:'https://other.example'}}),e=>e.statusCode===403);
});

test('HTTP keeps anonymous workflow and worker access blocked; only link exchange creates session',async t=>{
 const f=fixture(),events=[];
 const store={authenticateWorker:async()=>{throw Object.assign(new Error('worker denied'),{statusCode:403});}};
 const service={status:async()=>{events.push('status');return {available:true};}};
 const server=createServer(createCloudHTTP({auth:f.auth,store,service}));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port;
 assert.equal((await fetch(base+'/api/workflow/status')).status,401);
 assert.equal((await fetch(base+'/api/auth/me')).status,401);
 const config=await (await fetch(base+'/api/config')).json();assert.equal(config.teamLinkEnabled,true);assert.ok(!JSON.stringify(config).includes(token));assert.ok(!JSON.stringify(config).includes(digest(token)));
 const post=(path,value,site=origin,type='application/json')=>fetch(base+path,{method:'POST',headers:{origin:site,'content-type':type},body:JSON.stringify(value)});
 assert.equal((await post('/api/auth/team-link',{token},'https://other.example')).status,403);
 assert.equal((await post('/api/auth/team-link',{token},origin,'text/plain')).status,415);
 const response=await post('/api/auth/team-link',{token});assert.equal(response.status,200);
 const cookie=response.headers.get('set-cookie').split(';')[0];
 const status=await fetch(base+'/api/workflow/status',{headers:{cookie}});assert.equal(status.status,200);assert.deepEqual(events,['status']);
 assert.equal((await post('/api/worker/claim',{})).status,403);
 assert.equal((await fetch(base+'/api/auth/logout',{method:'POST',headers:{cookie,origin}})).status,200);
});

test('entry removes token from URL before exchange and keeps ordinary URLs unchanged',()=>{
 const calls=[],history={replaceState:(...args)=>calls.push(args)},location={hash:'#t='+token,pathname:'/',search:'?a=1'};
 assert.equal(takeTeamToken(location,history),token);assert.equal(calls[0][2],'/?a=1');assert.ok(!JSON.stringify(calls).includes(token));
 assert.equal(takeTeamToken({...location,hash:'#other'},history),null);assert.equal(calls.length,1);
});

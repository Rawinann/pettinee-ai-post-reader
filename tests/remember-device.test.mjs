import test from 'node:test';
import assert from 'node:assert/strict';
import {createCloudAuth,passwordHash,SESSION_SECONDS,REMEMBER_SECONDS} from '../cloud/auth.mjs';
const origin='https://test.example',password='synthetic-password-only',req={headers:{origin}},secret='synthetic-secret-only-'.repeat(3);
function fixture(){let now=Date.now();const users=[{email:'qa@example.org',passwordHash:passwordHash(password)}],auth=createCloudAuth({origin,secret,users,store:{loginAttempt:async()=>true},clock:()=>now});return {auth,users,advance:ms=>now+=ms,body:remember=>({email:'qa@example.org',password,remember}),cookie:r=>r.cookie.split(';')[0]};}
test('remember-device login creates a persistent protected 30-day cookie and survives more than eight hours',async()=>{
 const f=fixture(),r=await f.auth.login(req,f.body(true)),cookie=f.cookie(r);assert.equal(REMEMBER_SECONDS,2592000);assert.match(r.cookie,/Max-Age=2592000/);assert.match(r.cookie,/Expires=/);for(const flag of ['HttpOnly','SameSite=Strict','Secure','Path=/'])assert.ok(r.cookie.includes(flag));
 f.advance(24*60*60*1000);assert.equal(f.auth.user({headers:{cookie}}).email,'qa@example.org');f.advance(29*24*60*60*1000);assert.throws(()=>f.auth.user({headers:{cookie}}),e=>e.statusCode===401);
});
test('unchecked, missing or non-boolean remember retains the existing eight-hour expiry',async()=>{
 for(const value of [false,undefined,'true',1,null]){const f=fixture(),r=await f.auth.login(req,f.body(value));assert.equal(SESSION_SECONDS,28800);assert.match(r.cookie,/Max-Age=28800;/);f.advance(SESSION_SECONDS*1000+1);assert.throws(()=>f.auth.user({headers:{cookie:f.cookie(r)}}),e=>e.statusCode===401);}
});
test('long-lived sessions still reject tampering, changed password and unauthorized origins; logout clears this device cookie',async()=>{
 const f=fixture(),r=await f.auth.login(req,f.body(true)),cookie=f.cookie(r);assert.throws(()=>f.auth.user({headers:{cookie:cookie+'x'}}),e=>e.statusCode===401);assert.throws(()=>f.auth.checkOrigin({headers:{origin:'https://other.example'}}),e=>e.statusCode===403);assert.match(f.auth.logout(),/Max-Age=0;/);assert.match(f.auth.logout(),/1970/);f.users[0].passwordHash=passwordHash('different-synthetic-password');assert.throws(()=>f.auth.user({headers:{cookie}}),e=>e.statusCode===401);
});
test('invalid credentials do not create a remembered session',async()=>{const f=fixture();await assert.rejects(f.auth.login(req,{...f.body(true),password:'wrong'}),e=>e.statusCode===401);});

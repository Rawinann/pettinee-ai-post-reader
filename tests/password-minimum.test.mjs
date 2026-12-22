import test from 'node:test';
import assert from 'node:assert/strict';
import {passwordHash,createCloudAuth} from '../cloud/auth.mjs';

test('password enrollment accepts 8 through 200 characters and rejects shorter or longer input',()=>{
  for(const value of ['', 'a'.repeat(7), 'a'.repeat(201), null]) assert.throws(()=>passwordHash(value),/8–200/);
  for(const value of ['a'.repeat(8),'a'.repeat(200)]) assert.match(passwordHash(value),/^[a-f0-9]{32}:[a-f0-9]{64}$/);
});

test('both configured admins can log in with short valid passwords, case-insensitive email and remembered sessions',async()=>{
  const origin='https://test.example',secret='test-only-secret-'.repeat(3);
  const accounts=[{email:'first@example.org',password:'Example8'},{email:'second@example.org',password:'Example9!'}];
  const users=accounts.map(({email,password})=>({email,passwordHash:passwordHash(password)}));
  const auth=createCloudAuth({origin,secret,users,store:{loginAttempt:async()=>true}});
  for(const row of accounts){
    const result=await auth.login({headers:{origin}},{email:row.email.toUpperCase(),password:row.password,remember:true});
    assert.equal(result.user.email,row.email);
    assert.match(result.cookie,/HttpOnly/);
    assert.match(result.cookie,/Max-Age=2592000/);
    await assert.rejects(auth.login({headers:{origin}},{email:row.email,password:'incorrect'}),e=>e.statusCode===401);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {trackedReplacement} from '../cloud/tracking-token.mjs';
import {checkReply} from '../lib/workflow-policy.mjs';
const guide={id:'test',url:'https://pettinee.meongsiljang.com/th/guide/qa/example'};
const post={draft:'อ่านคู่มือครับ '+guide.url,guides:[guide],safety:{}};
test('random link resembling a dose is regenerated without weakening dose guards',()=>{
 const values=['ab9mg_abcdef','SafeLinkAbCd'];let calls=0;
 const result=trackedReplacement(post,guide,[],'https://test.example',()=>values[calls++]);
 assert.equal(calls,2);assert.equal(result.token,'SafeLinkAbCd');assert.equal(result.draft,'อ่านคู่มือครับ https://test.example/g/SafeLinkAbCd');
 assert.ok(checkReply('ให้ 9mg',post).length);assert.ok(checkReply('อ่าน https://test.example/g/ab9mg_abcdef',{...post,replyMeta:{links:[{guideId:'test',url:'https://test.example/g/ab9mg_abcdef'}]}}).length);
});
test('regeneration is bounded and never removes unsafe prose or allows an unknown guide',()=>{
 let calls=0;assert.throws(()=>trackedReplacement({...post,draft:'ให้ 9mg '+guide.url},guide,[],'https://test.example',()=>{calls++;return 'SafeLinkAbCd';}));assert.equal(calls,32);
 assert.throws(()=>trackedReplacement({...post,guides:[]},guide,[],'https://test.example',()=> 'SafeLinkAbCd'));
});

import test from 'node:test';import assert from 'node:assert/strict';import {parseHTML} from 'linkedom';
import {collectionFeedback,queueHealthHTML,cloudWorkerHTML,workerDisplayName,cloudCollectionHTML} from '../lib/cloud-workspace-ui.mjs';
test('queued is not described as collecting, old waiting queue warns when its assigned worker is offline',()=>{
 assert.equal(collectionFeedback({state:'queued',workerOnline:false}).title,'รอเครื่องรับงาน');assert.match(collectionFeedback({state:'queued',workerOnline:false}).message,/ออฟไลน์/);assert.equal(collectionFeedback({state:'processing',workerOnline:true}).title,'กำลังดึงโพสต์');assert.equal(collectionFeedback({state:'idle'}).title,'ยังไม่ได้เริ่มดึง');
 const html=cloudCollectionHTML({state:'processing',running:true,available:true,workerOnline:true},'latest40','');assert.doesNotMatch(html,/data-collection-action="cancel"/);
});
test('page is initial sender, Beam display alias does not change Facebook identity',()=>{
 const workers=[{id:'owner',label:'เครื่องของผม',expectedAccount:'Beam Beam'},{id:'page',label:'เพจ Pettinee'}];const {document}=parseHTML(cloudWorkerHTML({workers}));assert.equal(document.querySelector('option[selected]').value,'page');assert.equal(workerDisplayName(workers[0]),'บัญชี Beam');assert.equal(workers[0].expectedAccount,'Beam Beam');
});
test('queue warnings use assigned worker and wait age; uncertain results request human verification',()=>{
 const now=Date.now(),s={workers:[{id:'page',online:true},{id:'owner',online:false}],queueHealth:{rows:[{kind:'publish',state:'queued',worker_id:'owner',count:2,oldest:new Date(now).toISOString()}]}};
 assert.match(queueHealthHTML(s,now),/เครื่องที่รับงานออฟไลน์/);s.queueHealth.rows[0].worker_id='page';s.queueHealth.rows[0].oldest=new Date(now-180000).toISOString();assert.match(queueHealthHTML(s,now),/รอเกิน 2 นาที/);s.queueHealth.rows[0].state='needs_verification';assert.match(queueHealthHTML(s,now),/ตรวจ Facebook ก่อนส่งซ้ำ/);assert.equal(queueHealthHTML({queueHealth:{rows:[]}}),'');
});

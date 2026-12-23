import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createCloudStore} from '../cloud/store.mjs';
import {isReadyReply,hasGuideLink} from '../lib/reply-ready.mjs';
import {queueReviewedBatch,batchReviewHTML} from '../lib/batch-review-ui.mjs';
import {parseHTML} from 'linkedom';
const guide={id:'guide-cat',url:'https://pettinee.meongsiljang.com/th/guide/qa/cat'};
const sample={status:'awaiting_review',draft:'คำอธิบาย '+guide.url,guides:[guide],safety:{urgent:false}};
test('ready status requires a guide URL still present in the actual draft, and excludes unsafe or already queued states',()=>{
 assert.equal(isReadyReply(sample),true);
 assert.equal(isReadyReply({...sample,draft:'อ่านที่ https://reader.example/g/abc',replyMeta:{links:[{guideId:guide.id,url:'https://reader.example/g/abc'}]}}),true);
 for(const p of [{...sample,draft:'ลบไกด์แล้ว'},{...sample,guides:[]},{...sample,safety:{urgent:true}},...['publishing','published','publish_unknown','queued'].map(status=>({...sample,status})),{...sample,draft:'https://other.example',guides:[null],replyMeta:{links:[{url:'https://other.example'}]}}])assert.equal(isReadyReply(p),false);
 assert.equal(isReadyReply({...sample,status:'needs_review',safety:{flags:[{code:'browser-source'},{code:'intent-review'}]}}),true);assert.equal(isReadyReply({...sample,status:'needs_review',safety:{flags:[{code:'medication'}]}}),false);assert.equal(isReadyReply({...sample,sourceMeta:{completeness:'partial'}}),false);assert.equal(hasGuideLink({...sample,status:'published'}),true);
});
test('SQL filtering, totals and pagination agree with readiness shown in UI; queued posts leave ready category',async t=>{
 const db=new PGlite();t.after(()=>db.close());for(const f of ['001-shared.sql','002-automation.sql'])await db.exec(await readFile(new URL('../cloud/migrations/'+f,import.meta.url),'utf8'));
 const pool={query:(...args)=>db.query(...args),connect:async()=>({query:(...args)=>db.query(...args),release(){}})},store=createCloudStore(pool,{origin:'https://test.example'});
 const posts=[...Array.from({length:29},(_,i)=>({...sample,id:randomUUID(),text:'แมว ตัวอย่าง '+i})),{...sample,id:randomUUID(),text:'หมา ไกด์ติดตาม',draft:'อ่าน https://reader.example/g/tracked',replyMeta:{links:[{guideId:guide.id,url:'https://reader.example/g/tracked'}]}},{...sample,id:randomUUID(),text:'ไม่มีไกด์',draft:'ลิงก์ถูกลบแล้ว'},...['needs_review','publishing','published','publish_unknown'].map(status=>({...sample,id:randomUUID(),text:'สถานะ '+status,status,safety:{flags:[{code:'topic-review'}]}})),{...sample,id:randomUUID(),text:'ฉุกเฉิน',safety:{urgent:true}},{...sample,id:randomUUID(),text:'จาก worker มีไกด์',status:'needs_review',safety:{flags:[{code:'browser-source'},{code:'intent-review'}]}}];
 for(const p of posts)await db.query('INSERT INTO pettinee_posts(id,source_type,source_key,status,doc) VALUES($1,\'group\',$2,$3,$4)',[p.id,p.id,p.status,p]);
 const first=await store.list({status:'ready',limit:25}),second=await store.list({status:'ready',limit:25,offset:25});assert.equal(first.total,31);assert.equal(first.posts.length,25);assert.equal(second.posts.length,6);assert.ok([...first.posts,...second.posts].every(isReadyReply));assert.equal(new Set([...first.posts,...second.posts].map(p=>p.id)).size,31);
 assert.equal((await store.list({status:'ready',query:'หมา'})).total,1);assert.equal((await store.list({status:'needs_guide'})).total,2);assert.equal((await store.stats()).counts.ready,31);
 const changed={...first.posts[0],status:'publishing'};await db.query('UPDATE pettinee_posts SET status=$2,doc=$3 WHERE id=$1',[changed.id,changed.status,changed]);assert.equal((await store.list({status:'ready'})).total,30);assert.equal((await store.stats()).counts.ready,30);
});
test('removing guide after selection blocks batch queue; preselected detail view keeps explicit selection',async()=>{
 const p={...sample,id:'post',revision:1};const calls=[];
 const result=await queueReviewedBatch({workerId:'page',items:[{id:p.id,revision:1,originalDraft:p.draft,text:'ไม่มีไกด์',requireGuide:true}],request:async(...args)=>{calls.push(args);return p;}});
 assert.equal(result[0].ok,false);assert.equal(calls.length,1);
 const {document}=parseHTML(batchReviewHTML([p],{label:'ทีม'},{preselected:true}));assert.equal(document.querySelectorAll('[data-batch-select]:checked').length,1);
});

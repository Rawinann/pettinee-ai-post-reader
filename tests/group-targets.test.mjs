import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {normalizeGroups,defaultGroups,groupPostId} from '../lib/group-targets.mjs';
import {selectGroups} from '../lib/group-targets.mjs';
import {createCloudStore} from '../cloud/store.mjs';
import {createCloudService,loadCloudCatalog} from '../cloud/service.mjs';
import {groupSettingsHTML} from '../lib/group-settings-ui.mjs';
import {collectGroups} from '../cloud/group-collector.mjs';
import {createCloudWorker} from '../cloud/worker.mjs';
import {createBrowserCommentPublisher} from '../automation/comment-driver.mjs';
import {parseHTML} from 'linkedom';
const groups=normalizeGroups(['1067156573375730','222','333','444','555'].map(id=>'https://web.facebook.com/groups/'+id+'/?ref=share'));
test('five group URLs normalize and duplicates, Pages, post links, aliases and untrusted hosts are rejected',()=>{
 assert.equal(groups.length,5);assert.equal(groups[1].id,'222');assert.equal(groups[1].url,'https://www.facebook.com/groups/222/');
 for(const bad of [[],[...groups,groups[0]],[groups[0],groups[0]],['https://facebook.com/SomePage'],['https://facebook.com/groups/cats'],['http://facebook.com/groups/123'],['https://facebook.com.evil.test/groups/123'],['https://user@facebook.com/groups/123'],['https://facebook.com/groups/123/posts/4/']])assert.throws(()=>normalizeGroups(bad));
 assert.equal(groupPostId({url:groups[1].url+'posts/77/'}),'222');
});
async function fixture(t){const db=new PGlite();for(const f of ['001-shared.sql','002-automation.sql'])await db.exec(await readFile(new URL('../cloud/migrations/'+f,import.meta.url),'utf8'));const pool={query:(...args)=>db.query(...args),connect:async()=>({query:(...args)=>db.query(...args),release(){}})};const store=createCloudStore(pool,{origin:'https://test.example'});t.after(()=>db.close());await store.provisionWorker({id:'a',label:'test',expectedAccount:'Test',tokenHash:'a'.repeat(64)});return {db,pool,store};}
test('more than five groups persist; only selected groups enter a manual collection; unknown or empty selection is rejected',async t=>{
 const {db,store}=await fixture(t),many=normalizeGroups(Array.from({length:25},(_,i)=>'https://facebook.com/groups/'+(i+100)+'/'));
 assert.equal(normalizeGroups(Array.from({length:1000},(_,i)=>'https://facebook.com/groups/'+(i+100)+'/')).length,1000);
 await store.configureGroups({groups:many,revision:0},'admin');await store.heartbeat('a',{groupSupport:true});assert.equal((await store.groupTargets()).groups.length,25);
 for(const ids of [[],['unknown'],[many[0].id,many[0].id]])await assert.rejects(store.collect('a','latest40','admin',ids),e=>e.statusCode===422);
 assert.equal((await db.query('SELECT count(*)::int n FROM pettinee_jobs')).rows[0].n,0);
 await store.collect('a','latest40','admin',[many[2].id,many[5].id]);const snapshot=(await db.query('SELECT snapshot FROM pettinee_jobs')).rows[0].snapshot;assert.deepEqual(snapshot.groups.map(g=>g.id),[many[2].id,many[5].id]);assert.equal((await store.groupTargets()).groups.length,25);
 assert.deepEqual(selectGroups(many,undefined),many);
});
test('automatic collection snapshots the selected subset with shared quota; invalid selection never activates',async t=>{
 const {db,store}=await fixture(t);await store.configureGroups({groups,revision:0},'admin');await store.heartbeat('a',{groupSupport:true});
 await assert.rejects(store.configureAutomation({enabled:true,workerId:'a',intervalMinutes:60,maxPerHour:6,selectedGroupIds:[]},'admin'),e=>e.statusCode===422);assert.equal((await store.automation()).enabled,false);
 await store.configureAutomation({enabled:true,workerId:'a',intervalMinutes:60,maxPerHour:6,selectedGroupIds:[groups[1].id]},'admin');const w=(await db.query("SELECT * FROM pettinee_workers WHERE id='a'")).rows[0],job=await store.claim(w);assert.deepEqual(job.snapshot.groups.map(g=>g.id),[groups[1].id]);assert.equal((await store.automation()).maxPerHour,6);
});
test('group settings persist with CAS/audit; save does not queue jobs or start automation',async t=>{
 const {db,store}=await fixture(t);assert.deepEqual((await store.groupTargets()).groups,defaultGroups());
 const saved=await store.configureGroups({groups,revision:0},'admin');assert.equal(saved.revision,1);assert.equal((await store.groupTargets()).groups.length,5);
 assert.equal((await store.automation()).enabled,false);assert.equal((await db.query('SELECT count(*)::int n FROM pettinee_jobs')).rows[0].n,0);
 assert.equal((await db.query("SELECT data FROM pettinee_audit WHERE kind='groups-configured'")).rows[0].data.after.length,5);
 await assert.rejects(store.configureGroups({groups,revision:0},'admin'),e=>e.statusCode===409);
 await assert.rejects(store.collect('a','latest40','admin'),/worker/);
 await store.heartbeat('a',{groupSupport:true});await store.collect('a','latest40','admin');
 const job=(await db.query('SELECT snapshot FROM pettinee_jobs')).rows[0];assert.equal(job.snapshot.groups.length,5);
 await assert.rejects(store.configureGroups({groups:groups.slice(0,1),revision:1},'admin'),e=>e.statusCode===409);
});
test('all five Groups may ingest; another group or forged source ID is refused; same post number in different groups stays distinct',async t=>{
 const {store}=await fixture(t);await store.configureGroups({groups,revision:0},'admin');const service=createCloudService({store,origin:'https://test.example',secret:'test'.repeat(12),catalog:await loadCloudCatalog()});
 const event=g=>({sourceType:'group',url:g.url+'posts/77/',externalId:g.id+':77',text:'แมวมีอาการคัน อยากสอบถามข้อมูล',authorized:true});
 for(const g of groups)await service.ingest(event(g),'a',{worker:true});assert.equal((await store.stats()).total,5);
 assert.equal((await service.ingest(event(groups[0]),'a')).duplicate,true);
 await assert.rejects(service.ingest(event({id:'999',url:'https://facebook.com/groups/999/'}),'a'),e=>e.statusCode===403);
 await assert.rejects(service.ingest({...event(groups[0]),externalId:'222:77'},'a'),e=>e.statusCode===403);
 assert.equal((await service.status()).groupTargets.groups.length,5);
});
test('automatic collection snapshots five targets and retains one shared hourly quota and settings across toggles',async t=>{
 const {db,store}=await fixture(t);await store.configureGroups({groups,revision:0},'admin');await store.heartbeat('a',{groupSupport:true});
 const a=await store.configureAutomation({enabled:true,workerId:'a',intervalMinutes:60,maxPerHour:6},'admin');assert.equal(a.groups.length,5);assert.equal(a.maxPerHour,6);
 const w=(await db.query("SELECT * FROM pettinee_workers WHERE id='a'")).rows[0],job=await store.claim(w);assert.equal(job.snapshot.groups.length,5);assert.equal(job.snapshot.automatic,true);
 await assert.rejects(store.configureGroups({groups:groups.slice(0,1),revision:1},'admin'),/หยุด/);
 await store.complete('a',job.id,job.lease_token,{status:'success',data:{state:'completed'}});
 await store.configureAutomation({enabled:false},'admin');assert.equal((await store.groupTargets()).groups.length,5);
});
test('collection processes five groups sequentially, totals receipts, closes each and stops on inaccessible group',async()=>{
 const order=[];let active=0;const make=fail=>g=>{let running=false;return {async start(){active++;assert.equal(active,1);order.push(g.id);running=true;},async status(){if(running){running=false;return {running:true};}return {running:false,last:{state:g.id===fail?'incomplete':'completed',read:40,new:2,seen:38,delivered:2,rounds:1,collectionComplete:false}};},async close(){active--;},async cancel(){}};};
 const result=await collectGroups({scope:'latest40',groups,createCollector:make(),delay:async()=>{}});assert.deepEqual(order,groups.map(g=>g.id));assert.equal(result.read,200);assert.equal(result.new,10);assert.equal(result.groups.length,5);assert.equal(result.collectionComplete,false);assert.equal(active,0);
 order.length=0;await assert.rejects(collectGroups({scope:'latest40',groups,createCollector:make('222'),delay:async()=>{}}),/222/);assert.deepEqual(order,[groups[0].id,'222']);assert.equal(active,0);
});
test('one Chrome publisher navigates selected allowed groups and rejects unknown group before navigation',async()=>{
 const visits=[];const page={isClosed:()=>false,setDefaultTimeout(){},goto:async url=>visits.push(url)};
 const publisher=createBrowserCommentPublisher({groupId:groups[0].id,profileDir:'tmp/group-test-browser',contextFactory:async()=>({pages:()=>[page],on(){},close:async()=>{}})});
 publisher.setGroups([...groups,...normalizeGroups(Array.from({length:20},(_,i)=>'https://facebook.com/groups/'+(i+1000)+'/'))]);for(const g of groups)await publisher.withCollection(async()=>{},g.id);
 assert.deepEqual(visits,groups.map(g=>g.url));await assert.rejects(publisher.withCollection(async()=>{},'999'));assert.equal(visits.length,5);await publisher.close();
});
test('worker receives shared targets before a collection and keeps result replay from repeating work',async()=>{
 let calls=0,collections=0,configured=0,pending=null,posted=0;const publisher={status:()=>({}),setGroups:g=>{configured=g.length;}};
 const worker=createCloudWorker({workerId:'a',expectedAccount:'Test',publisher,analyse:async()=>{},collect:async(scope,rows)=>{assert.equal(configured,5);assert.equal(rows.length,5);collections++;return {read:200};},journal:async p=>pending=p,request:async(path,body)=>{if(path.endsWith('/claim')){calls++;return {groupTargets:{groups},job:calls===1?{id:'job',kind:'collect',worker_id:'a',lease_token:'test',snapshot:{scope:'latest40',groups}}:null};}if(path.endsWith('/complete')){if(++posted===1)throw Error('lost response');return {};}}});
 await assert.rejects(worker.tick(),/lost response/);assert.ok(pending);await worker.tick();assert.equal(collections,1);assert.equal(posted,2);assert.equal(pending,null);
});
test('settings has dynamic rows and escapes names; saving is separate from automatic activation',()=>{
 const {document}=parseHTML(groupSettingsHTML({cloud:true,groupTargets:{groups:[{...groups[0],label:'<img src=x onerror=1>'}],revision:0},automation:{enabled:false}}));assert.equal(document.querySelectorAll('input[type=url]').length,1);assert.equal(document.querySelector('img'),null);assert.equal(document.querySelector('[data-wf-action="save-groups"]').dataset.wfAction,'save-groups');assert.equal(document.querySelectorAll('[data-group-slot]:not([hidden])').length,1);assert.match(document.textContent||document.toString(),/บันทึกกลุ่ม/);
});

test('collection-only automation does not authorize replies and supports the configured fallback group',async t=>{
 const {db,store}=await fixture(t);await store.configureGroups({groups,revision:0},'admin');await store.heartbeat('a',{groupSupport:true});
 const a=await store.configureAutomation({enabled:true,replyEnabled:false,workerId:'a',intervalMinutes:60,maxPerHour:6,selectedGroupIds:[groups[0].id]},'admin');assert.equal(a.replyEnabled,false);
 const {autoReplyReason}=await import('../cloud/automation.mjs');assert.match(autoReplyReason({automationRun:a.startedAt},a),/ดึงไว้ตรวจ/);
 const w=(await db.query("SELECT * FROM pettinee_workers WHERE id='a'")).rows[0],job=await store.claim(w);assert.equal(job.kind,'collect');assert.equal((await db.query("SELECT count(*)::int n FROM pettinee_jobs WHERE kind='publish'")).rows[0].n,0);
});

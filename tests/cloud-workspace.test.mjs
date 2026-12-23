import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {nextTask,cloudDashboardHTML,tidyCloudDetail} from '../lib/cloud-workspace-ui.mjs';
import {groupSettingsHTML} from '../lib/group-settings-ui.mjs';

test('uncertain or blocked work is prioritized, followed by review; an empty workspace points to groups',()=>{
 assert.equal(nextTask({total:8,counts:{publish_unknown:2,awaiting_review:6}}).filter,'attention');
 assert.equal(nextTask({total:6,counts:{awaiting_review:4,approved:2}}).filter,'review');
 assert.equal(nextTask({total:0,counts:{}}).label,'เพิ่มกลุ่ม');
});

test('reply moves above analysis but emergency and reconciliation controls remain outside collapsed content',()=>{
 const {document}=parseHTML('<article><div class="wf-detail-head"><h2>Title</h2><p class="notice">stage</p></div><div class="wf-emergency">Urgent</div><section class="wf-section">Topics</section><section class="wf-section">Guides</section><section class="wf-section wf-reply"><h3>Draft</h3><textarea></textarea></section><section class="wf-section"><button data-wf-action="resolve-found">Reconcile</button></section></article>');
 const previous=globalThis.document;globalThis.document=document;
 try{
  const target=document.querySelector('article');tidyCloudDetail(target);
  assert.equal(target.querySelector('.wf-reply h3').textContent,'คำตอบที่จะส่ง');
  assert.equal(target.querySelector('.wf-emergency').closest('details'),null);
  assert.equal(target.querySelector('[data-wf-action=resolve-found]').closest('details'),null);
  assert.equal(target.querySelector('.wf-reply').nextElementSibling.tagName,'DETAILS');
 }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});

test('saved group count controls visible rows while retaining five slots; running automation still disables save',()=>{
 const html=groupSettingsHTML({cloud:true,groupTargets:{revision:3,groups:[{url:'https://www.facebook.com/groups/123/',label:'<script>bad</script>'}]},automation:{enabled:true}});
 const {document}=parseHTML(html);assert.equal(document.querySelectorAll('[data-group-slot]').length,5);assert.equal(document.querySelectorAll('[data-group-slot]:not([hidden])').length,1);
 assert.equal(document.querySelector('script'),null);assert.ok(document.querySelector('[data-wf-action=save-groups]').disabled);assert.ok(document.querySelector('[data-wf-action=add-group]').disabled);
});

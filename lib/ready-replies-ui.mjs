import {isReadyReply} from './reply-ready.mjs';
import {queueReviewedBatch} from './batch-review-ui.mjs';
export function readyToolbarHTML(total,count){return `<section class="ready-toolbar" aria-label="เลือกคำตอบพร้อมส่ง"><div><strong>พร้อมส่ง · มีไกด์แล้ว ${total}</strong><small data-ready-count>เลือก ${count} โพสต์</small></div><div class="actions"><button class="secondary" data-ready-action="all">เลือกทั้งหมดที่มีไกด์</button><button class="text-button" data-ready-action="clear">ล้าง</button><button class="secondary" data-ready-action="review">ดูรายการที่เลือก</button><button class="primary" data-ready-action="send">ส่งที่เลือก</button><button class="secondary" data-ready-action="stop" hidden>หยุดเพิ่มคิว</button></div><p data-ready-progress role="status">ส่งทีละโพสต์ผ่าน Worker · ดูผลจริงในประวัติ</p></section>`;}
export function createReadyRepliesUI(host){
 const selected=new Map();let visible=new Map(),busy=false,cancelled=false,lastNote='';
 function paint(){for(const i of document.querySelectorAll('[data-ready-id]'))i.checked=selected.has(i.dataset.readyId);for(const n of document.querySelectorAll('[data-ready-count]'))n.textContent='เลือก '+selected.size+' โพสต์';}
 const note=s=>{lastNote=s;const n=document.querySelector('[data-ready-progress]');if(n)n.textContent=s;else host.notify(s);};
 document.addEventListener('change',e=>{const id=e.target.dataset.readyId;if(!id||busy)return;const p=visible.get(id);if(e.target.checked&&isReadyReply(p))selected.set(id,p);else selected.delete(id);paint();});
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-ready-action]');if(!b||b.disabled)return;const action=b.dataset.readyAction;
  if(action==='stop'){cancelled=true;b.disabled=true;return;}if(busy)return;
  if(action==='clear'){selected.clear();paint();return;}
  if(!await host.beforeAction()||busy)return;
  if(action==='review'){if(!selected.size)return note('เลือกโพสต์ก่อน');await host.review([...selected.values()]);return;}
  busy=true;cancelled=false;host.pause();
  for(const n of document.querySelectorAll('[data-ready-action],[data-ready-id]'))n.disabled=true;
  const stop=document.querySelector('[data-ready-action=stop]');if(stop){stop.hidden=false;stop.disabled=false;}
  try{
   if(action==='all'){
    const query=host.query();let offset=0;note('กำลังเลือกโพสต์ที่มีไกด์…');
    while(!cancelled){const page=await host.request('/api/workflow/posts?'+new URLSearchParams({status:'ready',query,limit:'100',offset:String(offset)}));for(const p of page.posts)if(isReadyReply(p))selected.set(p.id,p);offset+=page.posts.length;if(!page.posts.length||offset>=page.total)break;}
    paint();note('เลือก '+selected.size+' โพสต์ · เปิดรายละเอียดหรือกดส่งได้เลย');
   }else if(action==='send'){
    const worker=host.worker();if(!worker)throw Error('เลือกเครื่อง Worker ก่อนส่ง');if(!selected.size)throw Error('เลือกโพสต์ก่อนส่ง');
    const items=[...selected.values()].map(p=>({id:p.id,revision:p.revision,originalDraft:p.draft,text:p.draft,requireGuide:true}));let count=0;note('กำลังเข้าคิว…');
    await queueReviewedBatch({items,workerId:worker.id,request:host.request,isCancelled:()=>cancelled,onResult:r=>{if(r.ok){selected.delete(r.id);count++;}note(r.ok?`เข้าคิว ${count} / ${items.length} · Worker จะส่งทีละโพสต์`:r.message);}});
    paint();
   }
  }catch(err){note(err.message);}finally{busy=false;if(stop)stop.hidden=true;for(const n of document.querySelectorAll('[data-ready-action],[data-ready-id]'))n.disabled=false;}
  if(action==='send'){const summary=lastNote;await host.finished?.();host.notify(summary);}
 });
 window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue='';}});
 return {update:p=>{if(selected.has(p.id)){if(isReadyReply(p))selected.set(p.id,p);else selected.delete(p.id);}visible.set(p.id,p);paint();},count:()=>selected.size,has:id=>selected.has(id),remove:id=>{selected.delete(id);paint();},syncRows:rows=>{visible=new Map(rows.map(p=>[p.id,p]));for(const p of rows)if(selected.has(p.id)&&(!isReadyReply(p)||selected.get(p.id).revision!==p.revision))selected.delete(p.id);},busy:()=>busy};
}

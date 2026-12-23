import {hasGuideLink,isReadyReply} from './reply-ready.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sourceURL=s=>{try{const u=new URL(s);return u.protocol==='https:'&&['www.facebook.com','web.facebook.com','facebook.com'].includes(u.hostname)?u.href:'#';}catch{return '#';}};
export const batchEligible=p=>(['awaiting_review','approved'].includes(p.status)||isReadyReply(p))&&!!p.draft?.trim()&&!p.safety?.urgent;
export function batchReviewHTML(posts,worker,{preselected=false}={}){return `<dialog id="batch-review" class="batch-review"><header><div><h2>ตรวจแล้วส่งเป็นชุด</h2><p>ส่งในชื่อ ${esc(worker?.expectedAccount||worker?.label||'ยังไม่เลือกเครื่อง')}</p></div><button data-batch="close" class="secondary">ปิด</button></header><p class="notice">เลือกเฉพาะคำตอบที่ตรวจแล้ว · เคสต้องตรวจเพิ่มยังอยู่หน้ารายโพสต์</p><label class="batch-select-all"><input type="checkbox" data-batch-all>เลือกทั้งหมดที่พร้อมส่ง</label><div class="batch-cards">${posts.map(p=>`<article data-batch-id="${esc(p.id)}" class="batch-card"><label class="batch-select"><input type="checkbox" data-batch-select${preselected&&batchEligible(p)?' checked':''}${batchEligible(p)?'':' disabled'}>เลือกส่ง</label><div class="batch-columns"><section><h3>โพสต์ต้นทาง</h3><p class="batch-original">${esc(p.text)}</p><a href="${esc(sourceURL(p.url))}" target="_blank" rel="noopener noreferrer">เปิดต้นทาง ↗</a></section><section><h3>คำตอบที่จะส่ง</h3><textarea data-batch-draft maxlength="2400"${batchEligible(p)?'':' disabled'}>${esc(p.draft)}</textarea></section></div><p data-batch-result role="status">${batchEligible(p)?'รอตรวจ':'เปิดตรวจเพิ่มเติมในหน้ารายโพสต์'}</p></article>`).join('')||'<p>ไม่มีคำตอบพร้อมตรวจในหน้านี้</p>'}</div><footer><span id="batch-progress" role="status">ยังไม่ได้ส่ง</span><button class="primary" data-batch="send"${worker?'':' disabled'}>ส่งทั้งหมดที่เลือก</button><button class="secondary" data-batch="stop" hidden>หยุดเพิ่มคิว</button></footer></dialog>`;}
// Reuse individual sending's revision check, approval, signed preview and idempotent queue.
// An error or uncertain network result stops the batch; never retry sending automatically.
export async function queueReviewedBatch({items,workerId,request,onResult=()=>{},isCancelled=()=>false}){
 const results=[];
 for(const item of items){
  if(isCancelled())break;let phase='ตรวจร่าง';
  try{
   const path='/api/workflow/posts/'+item.id+'/',fresh=await request('/api/workflow/posts/'+item.id);
   if(fresh.revision!==item.revision||fresh.draft!==item.originalDraft||!batchEligible(fresh))throw Error('ข้อมูลเปลี่ยนแล้ว เปิดตรวจใหม่');
   if(item.requireGuide&&(!isReadyReply(fresh)||!hasGuideLink({...fresh,draft:item.text})))throw Error('คำตอบนี้ไม่มีลิงก์ไกด์แล้ว เปิดตรวจใหม่');
   let current=fresh;
   if(item.text!==fresh.draft)current=await request(path+'draft',{text:item.text,revision:fresh.revision});
   if(isCancelled())break;
   current=await request(path+'approve',{revision:current.revision,workerId,acknowledged:true});
   const ticket=await request(path+'comment-preview',{revision:current.revision,workerId});
   if(ticket.mode!=='live')throw Error('เครื่องนี้ยังไม่เปิดส่งผ่าน Chrome');
   if(isCancelled())break;
   phase='เข้าคิวส่ง';const sent=await request(path+'comment-send',{revision:ticket.revision,ticketId:ticket.ticketId,confirmed:true});
   const result={id:item.id,ok:true,message:sent.published?'ตอบแล้ว':'เข้าคิวแล้ว · รอผลจาก worker'};results.push(result);onResult(result);
  }catch(e){const result={id:item.id,ok:false,message:phase==='เข้าคิวส่ง'?'ยังยืนยันการเข้าคิวไม่ได้ ตรวจประวัติก่อนลองใหม่':e.message};results.push(result);onResult(result);break;}
 }
 return results;
}
export function createBatchReviewUI(host){
 let posts=[],busy=false,cancelled=false,options={};const dialog=()=>document.getElementById('batch-review');
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-batch]');if(!b||b.disabled)return;
  if(b.dataset.batch==='close'){if(!busy){dialog()?.remove();host.finished?.();}return;}
  if(b.dataset.batch==='stop'){cancelled=true;b.disabled=true;return;}
  if(b.dataset.batch!=='send'||busy)return;
  const items=Array.from(dialog().querySelectorAll('[data-batch-id]')).filter(r=>r.querySelector('[data-batch-select]').checked).map(r=>{const p=posts.find(p=>p.id===r.dataset.batchId);return {id:p.id,revision:p.revision,originalDraft:p.draft,text:r.querySelector('[data-batch-draft]').value,requireGuide:options.requireGuide===true};});
  if(!items.length){document.getElementById('batch-progress').textContent='เลือกคำตอบก่อนส่ง';return;}
  const worker=host.worker();if(!worker)return;busy=true;cancelled=false;b.disabled=true;
  const close=dialog().querySelector('[data-batch=close]'),stop=dialog().querySelector('[data-batch=stop]');close.disabled=true;stop.hidden=false;
  for(const input of dialog().querySelectorAll('input,textarea'))input.disabled=true;
  let count=0;
  try{await queueReviewedBatch({items,workerId:worker.id,request:host.request,isCancelled:()=>cancelled,onResult:r=>{if(r.ok){count++;host.onQueued?.(r.id);}dialog().querySelector(`[data-batch-id="${r.id}"] [data-batch-result]`).textContent=r.message;document.getElementById('batch-progress').textContent=`เข้าคิว ${count} / ${items.length} · ดูผลจริงในประวัติ`;}});}
  finally{busy=false;stop.hidden=true;close.disabled=false;document.getElementById('batch-progress').textContent+=' · จบรอบ';}
 });
 document.addEventListener('change',e=>{if(!dialog()||busy)return;if(e.target.hasAttribute('data-batch-all'))for(const i of dialog().querySelectorAll('[data-batch-select]:not(:disabled)'))i.checked=e.target.checked;const n=dialog().querySelectorAll('[data-batch-select]:checked').length;document.getElementById('batch-progress').textContent='เลือก '+n+' คำตอบ';});
 window.addEventListener('beforeunload',e=>{if(busy){e.preventDefault();e.returnValue='';}});
 return {async open(rows,value={}){host.pause();posts=rows;options=value;dialog()?.remove();document.body.insertAdjacentHTML('beforeend',batchReviewHTML(rows,host.worker(),options));const d=dialog();d.addEventListener('cancel',e=>{if(busy)e.preventDefault();else{d.remove();host.finished?.();}});d.showModal();}};
}

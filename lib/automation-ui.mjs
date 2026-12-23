import {groupPickerHTML} from './group-settings-ui.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function automationHTML(status){
 if(!status?.cloud)return '';
 const a=status.automation||{};
 return `<section class="pane wf-block cloud-auto" aria-label="โหมดอัตโนมัติ"><div class="cloud-section-heading"><h2>ทำงานต่อเนื่อง</h2><span class="cloud-status ${a.enabled?'is-ready':''}">${a.enabled?'เปิดอยู่':'ปิดอยู่'}</span></div>
 <p class="notice">${a.enabled?(a.replyEnabled===false?'กำลังดึงโพสต์ไว้ให้ตรวจตามรอบ':'กำลังดึงโพสต์และส่งคำตอบเองตามรอบ'):'ยังไม่ส่งคำตอบเอง เปิดเมื่อพร้อมให้ระบบทำงานแทน'}</p>
 ${a.reason?`<p role="status">${esc(a.reason)}</p>`:''}
 <details class="cloud-extra"${a.enabled?' open':''}><summary>เลือกรอบและวิธีทำงาน</summary>
 ${a.setupRequired?'<p>ต้องอัปเดตฐานข้อมูลด้วย cloud:migrate ก่อน</p>':`<label for="auto-worker">ตอบในชื่อบัญชีของ worker</label><select id="auto-worker"${a.enabled?' disabled':''}>${status.workers.filter(w=>w.capabilities?.collect).map(w=>`<option value="${esc(w.id)}"${w.id===a.workerId?' selected':''}>${esc(w.label)} · ${esc(w.expectedAccount)} · ${w.online?'ออนไลน์':'ออฟไลน์'}</option>`).join('')}</select>
 ${groupPickerHTML(status.groupTargets?.groups||[],a.selectedGroupIds||(status.groupTargets?.groups||[]).map(g=>g.id),a.enabled,'auto')}<div class="wf-settings-grid"><label>ดึงสูงสุด 40 โพสต์ต่อกลุ่ม ทุกกี่นาที<input id="auto-interval" type="number" min="5" max="1440" value="${a.intervalMinutes||60}"${a.enabled?' disabled':''}></label><label>ส่งสูงสุดต่อชั่วโมง<input id="auto-limit" type="number" min="1" max="30" value="${a.maxPerHour||6}"${a.enabled?' disabled':''}></label></div>
 ${!a.enabled?'<button class="secondary form-submit" data-wf-action="auto-collect">ดึงต่อเนื่องไว้ตรวจ</button>':''}<button class="${a.enabled?'secondary':'primary'} form-submit" data-wf-action="${a.enabled?'auto-stop':'auto-start'}">${a.enabled?'หยุดอัตโนมัติ':'ดึงและตอบต่อเนื่อง'}</button>`}
 <p class="notice">เฉพาะโพสต์ใหม่ที่เก็บหลังเปิดโหมด · ไม่มีไกด์ตรงหรือเป็นเคสฉุกเฉินจะรอตรวจ · เครื่อง worker ต้องเปิดและล็อกอิน Facebook อยู่</p>
 ${a.enabled?'<p class="notice">การหยุดยกเลิกคิวที่ยังไม่เริ่ม งานที่เริ่มส่งแล้วอาจหยุดไม่ทัน</p>':''}</details></section>`;
}

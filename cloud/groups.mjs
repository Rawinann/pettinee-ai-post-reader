import {automationState,writeAutomation} from './automation.mjs';
import {normalizeGroups,defaultGroups} from '../lib/group-targets.mjs';
import {workflowError as fail} from '../server/errors.mjs';
export async function groupState(c,fallback,lock=false){const a=await automationState(c,lock);return {groups:a.groups||defaultGroups(fallback),revision:a.groupRevision||0,setupRequired:a.setupRequired===true};}
export async function configureGroups(c,value,actor,fallback){
 const a=await automationState(c,true);if(a.setupRequired)throw fail('อัปเดตฐานข้อมูล cloud:migrate ก่อนบันทึกกลุ่ม',409);
 if(!Number.isInteger(value.revision)||value.revision!==(a.groupRevision||0))throw fail('รายชื่อกลุ่มเปลี่ยนแล้ว โหลดใหม่ก่อนบันทึก',409);
 if(a.enabled)throw fail('หยุดโหมดอัตโนมัติก่อนแก้รายชื่อกลุ่ม',409);
 if((await c.query("SELECT id FROM pettinee_jobs WHERE kind IN ('collect','publish') AND state IN ('queued','processing','needs_verification') LIMIT 1")).rows.length)throw fail('ยังมีงานดึง/ส่งค้างอยู่ ตรวจให้จบก่อนแก้กลุ่ม',409);
 let groups;try{groups=normalizeGroups(value.groups);}catch(e){throw fail(e.message,422);}
 await writeAutomation(c,{...a,groups,selectedGroupIds:undefined,groupRevision:(a.groupRevision||0)+1});
 await c.query("INSERT INTO pettinee_audit(kind,actor,data) VALUES('groups-configured',$1,$2)",[actor,{before:a.groups||defaultGroups(fallback),after:groups,revision:(a.groupRevision||0)+1}]);
 return {groups,revision:(a.groupRevision||0)+1,setupRequired:false};
}

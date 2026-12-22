import {normalizeGroups} from '../lib/group-targets.mjs';
export async function collectGroups({scope,groups,createCollector,isCancelled=()=>false,delay=ms=>new Promise(r=>setTimeout(r,ms))}){
 const targets=normalizeGroups(groups),results=[];
 for(const group of targets){
  if(isCancelled())throw Object.assign(Error('หยุดดึงกลุ่มแล้ว'),{definitive:true});
  const collector=createCollector(group);
  try{await collector.start({scope});while((await collector.status()).running){await delay(1000);if(isCancelled())await collector.cancel();}
   const result=(await collector.status()).last;
   if(!result||result.state!=='completed')throw Object.assign(Error('ดึงกลุ่ม '+group.id+' ไม่สำเร็จ ตรวจ Chrome ก่อนทำต่อ'),{definitive:true});
   results.push({groupId:group.id,...result});
  }finally{await collector.close();}
 }
 const out={state:'completed',scope,collectionComplete:results.every(r=>r.collectionComplete),finishedAt:new Date().toISOString(),groups:results};
 for(const key of ['read','new','seen','changed','delivered','rounds','analysisRemaining'])out[key]=results.reduce((n,r)=>n+(Number(r[key])||0),0);
 return out;
}

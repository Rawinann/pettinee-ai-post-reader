export const DEFAULT_GROUP_ID='1067156573375730';
export function normalizeGroups(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>5)throw Error('ใส่ลิงก์กลุ่ม 1–5 กลุ่ม');
 const seen=new Set();return rows.map(row=>{
  const raw=typeof row==='string'?row:row?.url;let u;try{u=new URL(raw);}catch{throw Error('ใส่ลิงก์หน้ากลุ่ม Facebook ให้ถูกต้อง');}
  const m=u.pathname.match(/^\/groups\/(\d+)\/?$/);
  if(u.protocol!=='https:'||u.port||u.username||u.password||!['facebook.com','www.facebook.com','web.facebook.com'].includes(u.hostname)||!m)throw Error('ใช้ลิงก์หน้ากลุ่ม เช่น https://www.facebook.com/groups/123/');
  if(seen.has(m[1]))throw Error('ลิงก์กลุ่มซ้ำกัน');seen.add(m[1]);
  return {id:m[1],url:'https://www.facebook.com/groups/'+m[1]+'/',label:String(typeof row==='string'?'':row.label||'').trim().slice(0,100)};
 });
}
export const defaultGroups=(id=DEFAULT_GROUP_ID)=>normalizeGroups(['https://www.facebook.com/groups/'+id+'/']);
export function groupPostId(post){try{const u=new URL(post.url),m=u.pathname.match(/^\/groups\/(\d+)\/(?:posts|permalink)\/([A-Za-z0-9_-]+)\/?$/);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&['facebook.com','www.facebook.com','web.facebook.com'].includes(u.hostname)&&m?m[1]:null;}catch{return null;}}

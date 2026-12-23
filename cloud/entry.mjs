import {createWorkflowUI} from './lib/workflow-ui.mjs';
import {takeTeamToken} from './team-link-entry.mjs';
const workspace=document.getElementById('workspace');let ui,view='dashboard',active=false;
const notify=text=>{document.getElementById('cloud-notice').textContent=text;};
async function api(path,body){const r=await fetch(path,{credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:{},method:body?'POST':'GET',body:body?JSON.stringify(body):undefined});const v=await r.json();if(!r.ok)throw Error(v.error||'ยังดำเนินการไม่ได้');return v;}
async function go(next){if(ui?.beforeNavigate&&!await ui.beforeNavigate())return;document.getElementById('cloud-notice').textContent='';view=next;ui?.stop();for(const b of document.querySelectorAll('[data-view]'))b.classList.toggle('active',b.dataset.view===view);return ({dashboard:()=>ui.showDashboard(),inbox:()=>ui.showInbox(),settings:()=>ui.showSettings()})[next]?.();}
function login(){active=false;workspace.innerHTML='<section class="pane page-pane cloud-login"><h1>เข้าสู่ Pettinee</h1><p>สำหรับผู้ดูแลงานตอบโพสต์</p><form id="cloud-login"><label for="login-email">อีเมล</label><input id="login-email" type="email" autocomplete="username" maxlength="200" required><label for="login-password">รหัสผ่าน</label><input id="login-password" type="password" autocomplete="current-password" maxlength="200" required><label class="cloud-remember" for="login-remember"><input id="login-remember" type="checkbox" checked><span>จำเครื่องนี้ 30 วัน</span></label><p class="notice">ไม่เลือกหากเป็นเครื่องที่ใช้ร่วมกัน</p><button class="primary form-submit">เข้าสู่ระบบ</button><p id="login-message" role="status"></p></form></section>';}
function start(){active=true;document.getElementById('cloud-nav').hidden=false;ui=createWorkflowUI({workspace,isActive:()=>active,currentView:()=>view,go,notify,prepareQuestion:post=>{const d=document.getElementById('cloud-handoff');d.querySelector('textarea').value=post.text+'\n\nอยากเข้าใจเรื่องนี้ให้ชัดขึ้นครับ ช่วยอธิบายจากข้อมูลที่เล่า และบอกได้ไหมว่ายังขาดรายละเอียดอะไรที่จำเป็น';d.showModal();}});return go('dashboard');}
document.addEventListener('submit',async e=>{if(e.target.id!=='cloud-login')return;e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{await api('/api/auth/login',{email:document.getElementById('login-email').value,password:document.getElementById('login-password').value,remember:document.getElementById('login-remember').checked});await start();}catch(error){document.getElementById('login-message').textContent=error.message;}finally{b.disabled=false;}});
document.addEventListener('click',async e=>{if(e.target.closest('a.wf-brand')){e.preventDefault();return go('dashboard');}const b=e.target.closest('button');if(!b)return;if(b.dataset.view)return go(b.dataset.view);if(b.id==='cloud-logout'){try{await api('/api/auth/logout',{});location.reload();}catch(error){notify(error.message);}}if(b.id==='cloud-close-handoff')document.getElementById('cloud-handoff').close();if(b.id==='cloud-copy-handoff')try{await navigator.clipboard.writeText(document.querySelector('#cloud-handoff textarea').value);notify('คัดลอกข้อความแล้ว');}catch{notify('เลือกข้อความแล้วคัดลอกด้วยตัวเองได้ครับ');}});
async function boot(){
 const token=takeTeamToken(location,history);
 try{
  if(token!==null){workspace.textContent='กำลังเปิดพื้นที่ทีม…';await api('/api/auth/team-link',{token});await start();return;}
  const r=await fetch('/api/auth/me',{credentials:'same-origin'});
  if(r.ok){await start();return;}
  if(r.status!==401){const v=await r.json();workspace.textContent=v.error||'Cloud ยังตั้งค่าไม่ครบ';return;}
  const config=await api('/api/config');
  if(config.teamLinkEnabled){active=false;document.getElementById('cloud-nav').hidden=true;workspace.textContent='เปิดจากลิงก์ส่วนตัวที่ส่งให้ทีม เพื่อเข้าใช้งานได้เลย';}
  else login();
 }catch(error){active=false;document.getElementById('cloud-nav').hidden=true;workspace.textContent=token!==null?'เปิดลิงก์ทีมไม่สำเร็จ ลองเปิดลิงก์ส่วนตัวเดิมอีกครั้ง':error.message||'ยังเชื่อมต่อ Cloud ไม่ได้ ลองโหลดหน้าอีกครั้ง';}
}
void boot();
window.addEventListener('hashchange',()=>{if(new URLSearchParams(location.hash.slice(1)).has('t'))void boot();});

window.addEventListener('pettinee-auth-required',()=>{const n=document.getElementById('cloud-notice');n.textContent='หมดเวลาเข้าใช้งาน เปิดลิงก์ส่วนตัวเดิมในแท็บใหม่ แล้วกลับมาลองอีกครั้ง';});

window.addEventListener('beforeunload',event=>{if(ui?.hasUnsavedChanges?.()){event.preventDefault();event.returnValue='';}});

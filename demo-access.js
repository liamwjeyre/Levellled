/* Fictional registration and Login for the public sandbox only. */
(() => {
 'use strict';
 const D=LevelledDemo,$=id=>document.getElementById(id),dialog=$('accessDialog'),content=$('access-content'),title=$('access-title'),menu=$('register-menu');
 const roles={guardian:'Parent / guardian',coach:'Coach',club:'Club',medical:'Medical professional',player:'Player'};
 const specialties={massage:'Sports massage therapist',physio:'Physiotherapist',doctor:'Doctor',msk:'Musculoskeletal specialist'};
 const mobile=()=>/android|iphone|ipad|ipod|mobile|tablet/i.test(navigator.userAgent)||navigator.userAgentData?.mobile||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)||matchMedia('(pointer:coarse) and (hover:none)').matches;
 const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const openDashboard=(account,player)=>{D.select(account);D.selectPlayer(player||null);location.assign('index.html?release=5#home')};
 const options=values=>Object.entries(values).map(([v,label])=>'<option value="'+escape(v)+'">'+escape(label)+'</option>').join('');
 const close=()=>dialog.close();
 function show(heading,html){title.textContent=heading;content.innerHTML=html;if(menu.open)menu.open=false;if(!dialog.open)dialog.showModal();}
 function register(role){
   if(role==='medical'&&mobile()){show('Desktop access only','<p class="access-note">Medical professionals must use a laptop or desktop to register and open their demo dashboard.</p><button class="secondary" id="access-done">Close</button>');$('access-done').onclick=close;return}
   show('Register — '+roles[role],'<p class="access-note">Create a fictional account to explore Levelled. No real details, password or subscription payment are collected. Your account is saved only in this browser.</p><form class="access-form" id="register-form">'+
    (role==='guardian'?'<div class="field"><label for="child-age">Child’s age group</label><select id="child-age" name="age_band" required><option value="7-10">7–10 years</option><option value="11-13" selected>11–13 years</option><option value="14-17">14–17 years</option></select></div><p class="access-note">A numbered child profile will be created and linked to your guardian account. Only a parent or guardian may set up a child profile; you can add more children later.</p>':
    role==='medical'?'<div class="field"><label for="professional">Professional specialty</label><select id="professional" name="professional">'+options(specialties)+'</select></div><p class="access-note">No player data is available without an active guardian or adult-player consent grant. This is a desktop-only simulation.</p>':
    role==='coach'?'<p class="access-note">You will receive a fictional coach code. A club can use it to assign you to a team.</p>':'<p class="access-note">A numbered fictional club is created, where you can set up teams and assign coaches.</p>')+
    '<p class="access-error" id="access-error" role="alert"></p><div class="dialog-actions"><button type="button" class="secondary" id="access-cancel">Cancel</button><button class="primary" type="submit">Create demo account</button></div></form>');
   $('access-cancel').onclick=close;
   $('register-form').onsubmit=e=>{
     e.preventDefault();const button=e.target.querySelector('[type=submit]');button.disabled=true;
     try{
       const d=Object.fromEntries(new FormData(e.target)),r=D.request('/api/demo/register','POST',{role,...d});
       show('Demo account created','<p class="access-success">Your demo account code: <strong>'+escape(r.login)+'</strong>'+(r.child?'<br>Linked child: <strong>Player #'+escape(r.child.number)+'</strong><br>Child demo code: <strong>'+escape(r.child.login)+'</strong>':'')+'</p><p class="access-note">You can return using Login and select this account. No real authentication is active. The code is a fictional identifier, not a password.</p><div class="dialog-actions"><button class="secondary" id="access-done">Done</button><button class="primary" id="open-dashboard">Open dashboard</button></div>');
       $('access-done').onclick=close;$('open-dashboard').onclick=()=>openDashboard(r.account_id,r.child?.id);
     }catch(err){$('access-error').textContent=err.message;button.disabled=false}
   };
 }
 function login(){
   const selected=D.accounts().find(a=>a.id===D.current());
   show('Login','<p class="access-note">Choose an existing demo account to open its role dashboard. This public prototype does not use real credentials.</p><form id="login-form" class="access-form"><div class="field"><label for="login-role">Account type</label><select id="login-role">'+options(roles)+'</select></div><div class="field"><label for="login-account">Demo account</label><select id="login-account" required></select></div><p id="access-error" class="access-error" role="alert"></p><div class="dialog-actions"><button type="button" id="access-cancel" class="secondary">Cancel</button><button type="submit" class="primary" id="open-dashboard">Open dashboard</button></div></form>');
   const role=$('login-role'),account=$('login-account');role.value=selected?.role||'player';
   function fill(){
     account.innerHTML=D.accounts().filter(a=>a.role===role.value).map(a=>'<option value="'+escape(a.id)+'" '+(a.id===selected?.id?'selected':'')+'>'+escape(a.name)+' · '+escape(a.login)+'</option>').join('');
     const blocked=role.value==='medical'&&mobile();$('open-dashboard').disabled=blocked||!account.value;$('access-error').textContent=blocked?'Medical access is desktop only.':account.value?'':'No demo accounts of this type. Register first.';
   }
   role.onchange=fill;fill();$('access-cancel').onclick=close;
   $('login-form').onsubmit=e=>{e.preventDefault();if(role.value==='medical'&&mobile())return;try{openDashboard(account.value)}catch(err){$('access-error').textContent=err.message}};
 }
 document.querySelectorAll('[data-register]').forEach(b=>b.onclick=()=>register(b.dataset.register));
 $('login').onclick=login;$('access-close').onclick=close;
 document.addEventListener('click',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus()}});
})();

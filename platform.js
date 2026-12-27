(() => {
 'use strict';
 const $=id=>document.getElementById(id), main=$('main'), dialog=$('dialog');
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={player:'Player',guardian:'Parent / Guardian',coach:'Coach',club:'Club',medical:'Medical professional'};
 const proLabels={massage:'Sports massage therapist',physio:'Physiotherapist',doctor:'Doctor',msk:'Musculoskeletal specialist'};
 const fields={participation:'Recent participation',restrictions:'Participation restrictions',symptoms:'Injury and symptom timeline',function:'Musculoskeletal function',rehab:'Rehabilitation progress',medical_summary:'Relevant medical summary',tests:'Relevant imaging and tests',referral:'Referral question and prior care'};
 const proFields={massage:['participation','restrictions'],physio:['participation','restrictions','symptoms','function','rehab'],doctor:['restrictions','symptoms','medical_summary','tests','referral'],msk:['restrictions','symptoms','function','tests','referral','rehab']};
 let state=null, selected=null, csrf='', view='home', detail=null, timer=null, ticket=0;
 const device=()=> /android|iphone|ipad|ipod|mobile|tablet/i.test(navigator.userAgent)||navigator.userAgentData?.mobile||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)||matchMedia('(pointer:coarse) and (hover:none)').matches?'mobile':'desktop';
 const dt=v=>new Date(v).toLocaleString('en-IE',{dateStyle:'medium',timeStyle:'short'});
 const msg=e=>e.message||'Unable to complete request';
 function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('show'),3000)}
 function close(){if(dialog.open)dialog.close();$('dialog-content').innerHTML='';if('speechSynthesis' in window)speechSynthesis.cancel()}
 function show(html,bind){$('dialog-content').innerHTML=html;if(!dialog.open)dialog.showModal();bind?.($('dialog-content'))}
 async function api(path,method='GET',data){
   const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:{'X-Levelled-Device':device(),...(method==='GET'?{}:{'Content-Type':'application/json','X-CSRF-Token':csrf})},...(method==='GET'?{}:{body:JSON.stringify(data??{})})});
   const result=await response.json().catch(()=>({detail:'Server error'}));
   if(!response.ok){if(response.status===401 && state){signIn();}throw Error(typeof result.detail==='string'?result.detail:'Check the entered information.')}
   return result;
 }
 function signIn(mode='login'){
   ticket++;state=null;selected=null;detail=null;csrf='';close();$('logout').hidden=true;$('nav').hidden=true;$('nav').replaceChildren();$('role').textContent='';$('heading').textContent='Sign in';
   const activation=mode==='activate';
   main.innerHTML='<section class="auth"><h1>'+ (activation?'Activate your account':'Welcome to Levelled')+'</h1><p class="muted">'+(activation?'Use the one-time invitation issued by the local operator.':'Sign in to your own account. Your role and connections are set by the operator.')+'</p><form id="auth" class="panel stack">'+(activation?'<div class="field"><label for="token">Invitation code</label><input id="token" name="token" required autocomplete="off"></div>':'<div class="field"><label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" required></div>')+'<div class="field"><label for="password">Password</label><input id="password" name="password" type="password" '+(activation?'minlength="12" autocomplete="new-password"':'autocomplete="current-password"')+' required></div><div class="field"><label for="otp">Authenticator code (medical accounts)</label><input id="otp" name="otp" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" maxlength="6"><small>Medical professionals must use a laptop or desktop browser and MFA.</small></div><p id="auth-error" class="form-error" role="alert"></p><button class="primary" type="submit">'+(activation?'Activate account':'Sign in')+'</button></form><button id="switch" class="quiet">'+(activation?'Back to sign in':'Have an invitation? Activate account')+'</button><p class="notice">This build is a local development environment. Use fictional names and records only. Private support is not monitored.</p></section>';
   $('switch').onclick=()=>signIn(activation?'login':'activate');
   $('auth').onsubmit=async e=>{e.preventDefault();const btn=e.target.querySelector('button');btn.disabled=true;const data=Object.fromEntries(new FormData(e.target));try{
     if(activation){await api('/api/activate','POST',data);signIn();toast('Account activated. Sign in with your password.');}
     else {const r=await api('/api/login','POST',data);csrf=r.csrf;await load();}
   }catch(e){if($('auth-error'))$('auth-error').textContent=msg(e)}finally{btn.disabled=false}};
 }
 async function load(){
   const request=++ticket;
   try{const r=await api('/api/workspace');if(request!==ticket)return;state=r;csrf=r.csrf;
   if(!r.players.some(p=>p.id===selected))selected=r.players[0]?.id??null;
   detail=null;if(selected){const d=await api('/api/players/'+encodeURIComponent(selected));if(request!==ticket)return;detail=d;}
   render();}catch(e){if(request!==ticket)return;if(!state){signIn();return}detail=null;state=null;$('nav').hidden=true;$('logout').hidden=true;main.innerHTML='<section class="panel"><h1>Access unavailable</h1><p class="form-error">'+esc(msg(e))+'</p><button id="retry">Return to sign in</button></section>';$('retry').onclick=()=>signIn();}
 }
 function nav(){
   const role=state.account.role;
   const items=['home',...(['player','guardian'].includes(role)?['schedule','welfare','privacy']:role==='medical'?[]:['teams'])];
   const names={home:'Home',schedule:'Calendar',welfare:'Welfare',privacy:'Privacy',teams:'Teams'};
   if(!items.includes(view))view='home';
   $('nav').hidden=false;$('nav').innerHTML=items.map(k=>'<button class="nav-button" data-view="'+k+'" '+(view===k?'aria-current="page"':'')+'>'+names[k]+'</button>').join('');
   document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;render()});
 }
 function row(title,sub,right=''){return '<div class="data-row"><div><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></div>'+right+'</div>'}
 function panel(title,body){return '<section class="panel"><h2 class="section-title">'+esc(title)+'</h2>'+body+'</section>'}
 function empty(t){return '<p class="empty">'+esc(t)+'</p>'}
 function profile(title,sub){return '<section class="panel profile"><div class="avatar">'+esc(title.slice(0,2).toUpperCase())+'</div><div class="profile-details"><h1>'+esc(title)+'</h1><p class="muted">'+esc(sub)+'</p></div></section>'}
 function players(){return state.players.length>1?'<div class="field"><label for="player">Select player</label><select id="player">'+state.players.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selected?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></div>':''}
 function schedule(d){return panel('Fixtures and playing time',d.fixtures.length?d.fixtures.map(f=>row(f.title,dt(f.starts)+' · '+f.sport+' · '+f.team,'<span class="tag">'+esc(f.minutes==null?f.duration+' min scheduled':f.minutes+' min played')+'</span>')).join(''):empty('No fixtures recorded.'))}
 function prettyKey(k){return k.replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ').replace(/^./,x=>x.toUpperCase())}
 function facts(obj){if(!obj||typeof obj!=='object')return esc(obj);return '<ul class="facts">'+Object.entries(obj).filter(([k])=>!['noteOpen','support'].includes(k)).map(([k,v])=>'<li><span>'+esc(prettyKey(k))+'</span><span>'+(v&&typeof v==='object'?esc(JSON.stringify(v)):esc(v===true?'Yes':v===false?'No':v))+'</span></li>').join('')+'</ul>'}
 function history(d){return panel('Check-in history',d.checks.length?d.checks.map((c,i)=>row(Welfare.TRACKS[c.track]?.name||c.track,dt(c.at),'<button data-check="'+i+'">View</button>')).join(''):empty('No check-ins yet. Missing a day has no penalty.'))}
 function privacy(d){
   return panel('Medical consent',!d.can_consent?'<p class="muted">Only a linked guardian of a minor or the adult player can grant or revoke access.</p>':'<p class="muted">Allow a named, activated professional to see specific categories for a set time. Access is denied by default.</p><div class="actions"><button id="grant" class="primary">Grant access</button></div>'+(d.grants?.length?d.grants.map(g=>row(g.professional,proLabels[g.type]+' · '+g.fields.map(k=>fields[k]||k).join(', ')+' · '+(g.active?'Until '+dt(g.expires*1000):'Inactive'),g.active?'<button data-revoke="'+esc(g.id)+'">Revoke</button>':'')).join(''):empty('No grants yet.')));
 }
 function familyView(){
   if(!detail)return empty('There are no verified player connections for this account.');
   const d=detail,role=state.account.role;
   let body=profile(d.name,role==='guardian'?'Linked child · Age '+d.age:'Player · Age '+d.age)+players();
   if(view==='home'){
     const min=d.fixtures.reduce((a,f)=>a+(f.minutes??0),0);
     body+='<div class="grid-equal">'+panel('Recorded playing time','<div class="big-number">'+min+' min</div>')+panel('Welfare',d.checks.length?'<p>Last check-in · '+esc(dt(d.checks[0].at))+'</p>':'<p>No check-ins yet.</p>')+'</div>'+schedule(d);
   }else if(view==='schedule')body+=schedule(d);
   else if(view==='welfare')body+=panel('Daily welfare',role==='player'?'<p class="muted">A private age-appropriate reflection. No penalties for missed days.</p><button class="primary" id="checkin">Start check-in</button>':'<p class="muted">View your linked child’s shared check-ins. Players complete their own.</p>')+history(d);
   else if(view==='privacy')body+=privacy(d);
   return body;
 }
 function teamView(){
   const coach=state.account.role==='coach';
   return profile(state.account.name,labels[state.account.role])+ (state.teams.length?state.teams.map(t=>panel(t.name+' · '+t.sport,'<p class="muted">'+esc(t.club)+' · '+t.roster_count+' players</p><p>Coaches: '+esc(t.coaches.map(c=>c.name).join(', ')||'None assigned')+'</p>'+
   (coach?'<h3 class="section-title">Squad</h3>'+t.players.map(p=>row(p.name,p.participation+' · '+p.minutes.reduce((s,m)=>s+m.minutes,0)+' min recorded')).join(''):'<div class="big-number">'+t.minutes_total+' min</div><small>Team playing time</small>')+
   '<h3 class="section-title">Fixtures</h3>'+t.fixtures.map(f=>row(f.title,dt(f.starts)+' · '+f.duration+' min',coach?'<button data-minutes="'+esc(f.id)+'" data-team="'+esc(t.id)+'">Minutes</button>':'')).join('')+'<button class="primary" data-fixture="'+esc(t.id)+'">Add fixture</button>')).join(''):empty('No teams assigned.'));
 }
 function medicalView(){
   return profile(state.account.name,proLabels[state.account.professional]||'Medical professional')+'<p class="notice">Desktop-only portal · MFA authenticated · Only active consent grants are shown. No download or mobile access.</p>'+players()+(detail?profile(detail.name,'Consented player record')+Object.entries(detail.medical).map(([field,records])=>panel(fields[field]||prettyKey(field),records.length?records.map(r=>facts(r)).join(''):empty('No information recorded for this category.'))).join(''):empty('No players currently have active consent.'));
 }
 function formDialog(title,html,perform){
   show('<h2 id="dialog-title">'+esc(title)+'</h2><form id="dialog-form" class="stack">'+html+'<p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" id="cancel">Cancel</button><button type="submit" class="primary">Save</button></div></form>', el=>{
     el.querySelector('#cancel').onclick=close;
     el.querySelector('form').onsubmit=async e=>{e.preventDefault();let btn=e.target.querySelector('[type=submit]');btn.disabled=true;try{await perform(e.target);close();toast('Saved');await load()}catch(e){el.querySelector('.form-error').textContent=msg(e)}finally{btn.disabled=false}};
   });
 }
 function createGrant(){
   formDialog('Grant medical access','<div class="field"><label for="medical-email">Verified professional email</label><input type="email" id="medical-email" name="professional_email" required></div><div class="field"><label for="specialty">Professional type</label><select id="specialty">'+Object.entries(proLabels).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('')+'</select></div><fieldset class="q-group consent-fields" id="consent-fields"><legend>Allowed categories</legend></fieldset><div class="field"><label for="days">Expires after (days)</label><input name="days" id="days" type="number" min="1" max="90" value="30" required></div><p class="notice">I authorise this named professional to see only the selected categories until expiry or revocation.</p>',async form=>{const fd=new FormData(form);const selectedFields=fd.getAll('fields');if(!selectedFields.length)throw Error('Choose at least one category.');await api('/api/grants','POST',{player_id:detail.id,professional_email:fd.get('professional_email'),fields:selectedFields,days:Number(fd.get('days'))});});
   const type=$('specialty'),fs=$('consent-fields');const set=()=>{fs.innerHTML='<legend>Allowed categories</legend>'+proFields[type.value].map(k=>'<label><input type="checkbox" name="fields" value="'+k+'">'+esc(fields[k])+'</label>').join('')};type.onchange=set;set();
 }
 function checkin(){
   const id=detail.id,track=detail.age<=10?'buddy':detail.age<=13?'quick':'athlete';
   Welfare.open({track,dialog:show,close,history:()=>detail?.checks||[],name:()=>detail?.name.split(' ')[0]||'player',calendarToday:()=>detail.fixtures.filter(f=>new Date(f.starts).toDateString()===new Date().toDateString()).map(f=>({title:f.title,sport:f.sport,duration:f.duration})),save:r=>api('/api/players/'+encodeURIComponent(id)+'/checkins','POST',{track:r.track,answers:r.answers}),finish:()=>load()});
 }
 function addFixture(tid){
   formDialog('Add team fixture','<div class="field"><label for="title">Title</label><input id="title" name="title" maxlength="120" required></div><div class="field"><label for="starts">Date and time</label><input id="starts" name="starts" type="datetime-local" required></div><div class="field"><label for="duration">Duration (minutes)</label><input id="duration" name="duration" type="number" value="60" min="1" max="240" required></div>',form=>{const f=Object.fromEntries(new FormData(form));return api('/api/fixtures','POST',{team_id:tid,...f,duration:Number(f.duration)})});
 }
 function minutes(tid,fid){
   const team=state.teams.find(t=>t.id===tid), f=team.fixtures.find(x=>x.id===fid);
   formDialog('Record minutes','<p class="muted">'+esc(f.title)+'</p><div class="field"><label for="minutes-player">Player</label><select id="minutes-player" name="player_id" required>'+team.players.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></div><div class="field"><label for="minutes">Minutes played</label><input id="minutes" name="minutes" type="number" min="0" max="'+f.duration+'" required></div>',form=>{const d=Object.fromEntries(new FormData(form));return api('/api/minutes','POST',{fixture_id:fid,player_id:d.player_id,minutes:Number(d.minutes)})});
 }
 function render(){
   if(!state)return signIn();const role=state.account.role;
   $('heading').textContent=({home:'Home',schedule:'Calendar',welfare:'Welfare',privacy:'Privacy',teams:'Teams'})[view]||'Home';$('logout').hidden=false;$('role').textContent=labels[role];nav();
   main.innerHTML=role==='medical'?medicalView():['player','guardian'].includes(role)?familyView():teamView();
   if($('player'))$('player').onchange=e=>{selected=e.target.value;detail=null;main.textContent='Loading…';load()};
   if($('checkin'))$('checkin').onclick=checkin;
   if($('grant'))$('grant').onclick=createGrant;
   document.querySelectorAll('[data-check]').forEach(b=>b.onclick=()=>{const c=detail.checks[Number(b.dataset.check)];show('<h2 id="dialog-title">'+esc(Welfare.TRACKS[c.track]?.name||c.track)+'</h2><p class="muted">'+esc(dt(c.at))+'</p>'+facts(c.answers)+'<button id="close-check">Close</button>',el=>el.querySelector('#close-check').onclick=close)});
   document.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=()=>{show('<h2 id="dialog-title">Revoke medical access?</h2><p>Future requests for this grant will be denied immediately.</p><div class="dialog-actions"><button id="cancel-revoke">Cancel</button><button id="confirm-revoke" class="primary">Revoke</button></div><p class="form-error" role="alert"></p>',el=>{el.querySelector('#cancel-revoke').onclick=close;el.querySelector('#confirm-revoke').onclick=async()=>{try{await api('/api/grants/'+encodeURIComponent(b.dataset.revoke)+'/revoke','POST');close();await load()}catch(e){el.querySelector('.form-error').textContent=msg(e)}}})});
   document.querySelectorAll('[data-fixture]').forEach(b=>b.onclick=()=>addFixture(b.dataset.fixture));
   document.querySelectorAll('[data-minutes]').forEach(b=>b.onclick=()=>minutes(b.dataset.team,b.dataset.minutes));
 }
 $('logout').onclick=async()=>{try{await api('/api/logout','POST');signIn();toast('Signed out')}catch(e){toast(msg(e))}};
 dialog.addEventListener('cancel',close);
 // No localStorage, offline records or persistent caching. Clear medical view when tab loses visibility;
 // refresh periodically so revoked/expired consent is not continuously displayed.
 document.addEventListener('visibilitychange',()=>{if(state?.account.role==='medical'){detail=null;main.textContent='Checking access…';if(!document.hidden)load()}});
 setInterval(()=>{if(state?.account.role==='medical'&&!document.hidden)load()},30000);
 window.addEventListener('pageshow',e=>{if(e.persisted){main.textContent='Checking access…';load()}});
 load().catch(signIn);
 // Unauthenticated load uses a sign-in screen instead of showing an inaccessible dashboard.
})();

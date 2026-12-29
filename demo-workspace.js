(() => {
 'use strict';
 const $=id=>document.getElementById(id), main=$('main'), dialog=$('dialog');
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const labels={player:'Player',guardian:'Parent / Guardian',coach:'Coach',club:'Club',medical:'Medical professional'};
 const proLabels={massage:'Sports massage therapist',physio:'Physiotherapist',doctor:'Doctor',msk:'Musculoskeletal specialist'};
 const fields={participation:'Recent participation',restrictions:'Participation restrictions',symptoms:'Injury and symptom timeline',function:'Musculoskeletal function',rehab:'Rehabilitation progress',medical_summary:'Relevant medical summary',tests:'Relevant imaging and tests',referral:'Referral question and prior care'};
 const proFields={massage:['participation','restrictions'],physio:['participation','restrictions','symptoms','function','rehab'],doctor:['restrictions','symptoms','medical_summary','tests','referral'],msk:['restrictions','symptoms','function','tests','referral','rehab']};
 let state=null, selected=LevelledDemo.selectedPlayer(), csrf='', view='home', detail=null, timer=null, ticket=0, navigation;
 const route=()=>({view,account:LevelledDemo.current(),player:selected});
 function go(next,account=LevelledDemo.current(),player=selected){navigation.go({view:next,account,player});}
 function applyRoute(r){const all=LevelledDemo.accounts(),a=all.find(a=>a.id===r.account);if(a&&a.id!==LevelledDemo.current())LevelledDemo.select(a.id);view=r.view;selected=r.player||null;detail=null;close();load();window.scrollTo({top:0,behavior:'auto'});}

 const device=()=> /android|iphone|ipad|ipod|mobile|tablet/i.test(navigator.userAgent)||navigator.userAgentData?.mobile||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)||matchMedia('(pointer:coarse) and (hover:none)').matches?'mobile':'desktop';
 const dt=v=>new Date(v).toLocaleString('en-IE',{dateStyle:'medium',timeStyle:'short'});
 const msg=e=>e.message||'Unable to complete request';
 function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(timer);timer=setTimeout(()=>$('toast').classList.remove('show'),3000)}
 function close(){if(dialog.open)dialog.close();$('dialog-content').innerHTML='';if('speechSynthesis' in window)speechSynthesis.cancel()}
 function show(html,bind){$('dialog-content').innerHTML=html;if(!dialog.open)dialog.showModal();bind?.($('dialog-content'))}
 async function api(path,method='GET',data){return LevelledDemo.request(path,method,data)}
 function chooseRole(){
   const all=LevelledDemo.accounts(), current=all.find(a=>a.id===LevelledDemo.current());let role=current?.role||'player';
   show('<h2 id="dialog-title">Explore Levelled</h2><p class="muted">Choose a role and a fictional account. No login or sign-up is needed.</p><div class="role-grid" id="demo-roles">'+Object.entries(labels).map(([k,v])=>'<button type="button" data-demo-role="'+k+'" aria-pressed="'+(role===k)+'">'+esc(v)+'</button>').join('')+'</div><div class="field"><label for="demo-account">Choose a demo account</label><select id="demo-account"></select><small id="account-context"></small></div><div class="dialog-actions"><button id="cancel-role">Cancel</button><button class="primary" id="confirm-role">Open workspace</button></div>',el=>{
     const picker=el.querySelector('#demo-account'),hint=el.querySelector('#account-context');
     const refresh=()=>{const options=all.filter(a=>a.role===role);picker.innerHTML=options.map(a=>'<option value="'+esc(a.id)+'" '+(a.id===current?.id?'selected':'')+'>'+esc(a.name)+' · '+esc(a.login)+'</option>').join('');el.querySelectorAll('[data-demo-role]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.demoRole===role)));const chosen=all.find(a=>a.id===picker.value);hint.textContent=chosen?.location||'';el.querySelector('#confirm-role').disabled=!chosen};
     el.querySelectorAll('[data-demo-role]').forEach(b=>b.onclick=()=>{role=b.dataset.demoRole;refresh()});picker.onchange=()=>{hint.textContent=all.find(a=>a.id===picker.value)?.location||''};
     el.querySelector('#cancel-role').onclick=close;el.querySelector('#confirm-role').onclick=()=>{go('home',picker.value,null)};refresh();
   });
 }
 function resetDemo(){show('<h2 id="dialog-title">Reset your demo?</h2><p>This restores the three fictional clubs and clears your changes on this browser only.</p><div class="dialog-actions"><button id="cancel-reset">Cancel</button><button id="confirm-reset" class="primary">Reset demo</button></div>',el=>{el.querySelector('#cancel-reset').onclick=close;el.querySelector('#confirm-reset').onclick=()=>{LevelledDemo.reset();go('home',LevelledDemo.current(),null);toast('Demo reset')}})}
 async function load(){
   const request=++ticket;
   try{const r=await api('/api/workspace');if(request!==ticket)return;state=r;csrf=r.csrf;
   if(!r.players.some(p=>p.id===selected))selected=r.players[0]?.id??null;
   if(['player','guardian'].includes(r.account.role))LevelledDemo.selectPlayer(selected);
   detail=null;if(selected&&!(r.account.role==='medical'&&device()==='mobile')){const d=await api('/api/players/'+encodeURIComponent(selected));if(request!==ticket)return;detail=d;}
   render();}catch(e){if(request!==ticket)return;detail=null;state=null;$('nav').hidden=true;main.innerHTML='<section class="panel"><h1>Demo unavailable</h1><p class="form-error">'+esc(msg(e))+'</p><button id="retry">Retry</button> <button id="recover">Reset demo</button></section>';$('retry').onclick=load;$('recover').onclick=resetDemo;}
 }
 function nav(){
   const role=state.account.role;
   const items=['home',...(['player','guardian'].includes(role)?['schedule','welfare','privacy','play']:role==='medical'?[]:['teams','play'])];
   const names={home:'Home',schedule:'Calendar',welfare:'Welfare',privacy:'Privacy',teams:'Teams',play:'Levelled Play'};
   if(!items.includes(view))view='home';
   $('nav').hidden=false;$('nav').innerHTML=items.map(k=>'<button class="nav-button" data-view="'+k+'" '+(view===k?'aria-current="page"':'')+'>'+names[k]+'</button>').join('');
   document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>go(b.dataset.view));
   navigation?.replace(route());
 }
 function row(title,sub,right=''){return '<div class="data-row"><div><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></div>'+right+'</div>'}
 function panel(title,body){return '<section class="panel"><h2 class="section-title">'+esc(title)+'</h2>'+body+'</section>'}
 function empty(t){return '<p class="empty">'+esc(t)+'</p>'}
 function profile(title,sub){return '<section class="panel profile"><div class="avatar">'+esc(title.slice(0,2).toUpperCase())+'</div><div class="profile-details"><h1>'+esc(title)+'</h1><p class="muted">'+esc(sub)+'</p></div></section>'}
 function players(){return state.players.length>1?'<div class="field"><label for="player">Select player</label><select id="player">'+state.players.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selected?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></div>':''}
 function schedule(d){const events=[...d.fixtures.map(f=>({...f,event:'fixture'})),...d.play.filter(f=>f.joined).map(f=>({...f,event:'booking'}))].sort((a,b)=>a.starts.localeCompare(b.starts));return panel('Calendar and playing time',events.length?events.map(f=>row(f.title||f.kind,dt(f.starts)+' · '+f.sport+' · '+f.team+(f.event==='booking'?' · Levelled Play · '+f.venue:(f.result?' · Result '+f.result:'')),'<span class="tag">'+esc(f.event==='booking'?(f.cancelled?'Cancelled':f.duration+' min booked'):(f.minutes==null?f.duration+' min scheduled':f.minutes+' min played'))+'</span>')).join(''):empty('No fixtures or bookings recorded.'))}
 function prettyKey(k){return k.replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' ').replace(/^./,x=>x.toUpperCase())}
 function facts(obj){if(!obj||typeof obj!=='object')return esc(obj);return '<ul class="facts">'+Object.entries(obj).filter(([k])=>!['noteOpen','support'].includes(k)).map(([k,v])=>'<li><span>'+esc(prettyKey(k))+'</span><span>'+(v&&typeof v==='object'?esc(JSON.stringify(v)):esc(v===true?'Yes':v===false?'No':v))+'</span></li>').join('')+'</ul>'}
 function history(d){return panel('Check-in history',d.checks.length?d.checks.map((c,i)=>row(Welfare.TRACKS[c.track]?.name||c.track,dt(c.at),'<button data-check="'+i+'">View</button>')).join(''):empty('No check-ins yet. Missing a day has no penalty.'))}
 function privacy(d){
   return panel('Medical consent',!d.can_consent?'<p class="muted">Only a linked guardian of a minor or the adult player can grant or revoke access.</p>':'<p class="muted">Choose a fictional medical professional and grant specific categories for a set time. Switch to that professional’s view to test consent and revocation.</p><div class="actions"><button id="grant" class="primary">Grant access</button></div>'+(d.grants?.length?d.grants.map(g=>row(g.professional,proLabels[g.type]+' · '+g.fields.map(k=>fields[k]||k).join(', ')+' · '+(g.active?'Until '+dt(g.expires*1000):'Inactive'),g.active?'<button data-revoke="'+esc(g.id)+'">Revoke</button>':'')).join(''):empty('No grants yet.')));
 }
 function familyView(){
   const role=state.account.role, link=role==='guardian'?'<div class="actions"><button id="create-child" class="primary">Set up child profile</button><button id="accept-guardian" class="quiet">Link another child</button></div>':'';
   if(!detail)return profile(state.account.name,labels[role])+link+empty('There are no verified player connections for this account.');
   const d=detail;
   let body=profile(d.name,(role==='guardian'?'Linked child':'Player')+' · Age band '+d.age_band)+players()+link;
   if(view==='home'){
     const min=d.fixtures.reduce((a,f)=>a+(f.minutes??0),0);
     body+=(role==='player'?'<div class="callout"><div><strong>Daily welfare check-in</strong><small>Explore your age-appropriate check-in.</small></div><button id="checkin" class="primary">Start check-in</button></div>':'<div class="callout"><div><strong>Control medical access</strong><small>Manage fictional consent for this child.</small></div><button id="go-privacy" class="primary">Privacy</button></div>')+'<div class="grid-equal">'+panel('Recorded playing time','<div class="big-number">'+min+' min</div>')+panel('Welfare',d.checks.length?'<p>Last check-in · '+esc(dt(d.checks[0].at))+'</p>':'<p>No check-ins yet.</p>')+'</div>'+panel('My Play bookings','<div class="data-row"><div><strong>'+d.play.filter(s=>s.joined&&!s.cancelled&&Date.parse(s.starts)>Date.now()).length+' upcoming</strong><small>Appears in your calendar when booked.</small></div><button id="go-play">View sessions</button></div>')+schedule(d);
   }else if(view==='schedule')body+=schedule(d);
   else if(view==='play')body+=familyPlay(d);
   else if(view==='welfare')body+=panel('Daily welfare',role==='player'?'<p class="muted">Test the age-appropriate check-in using fictional answers. No penalties for missed days.</p><button class="primary" id="checkin">Start check-in</button>':'<p class="muted">View your linked child’s shared check-ins. Players complete their own.</p>')+history(d);
   else if(view==='privacy')body+=privacy(d)+(d.can_consent?panel('Join another team','<p class="muted">Share a one-time join code with the new coach. The same player number and account stay with the athlete across sports.</p><button id="join-code" class="primary">Create team join code</button>'):'');
   return body;
 }
 function teamView(){
   const coach=state.account.role==='coach';
   const header=profile(state.account.name,labels[state.account.role])+(coach?'<p class="muted">Coach demo code: <strong>'+esc(LevelledDemo.accounts().find(a=>a.id===LevelledDemo.current())?.login||'')+'</strong></p>':'')+(coach?'<p class="notice">Players are numbered. Use fictional numbered players only. Do not enter real names, contact details or health information.</p>':panel('Club setup','<p class="muted">Create teams, assign coaches and review aggregate playing time.</p><button id="add-team" class="primary">Add team</button>'));
   if(view==='play')return header+teamPlay();
   return header+(state.teams.length?state.teams.map(t=>{
     const buttons=coach?'<div class="actions"><button class="primary" data-enroll="'+esc(t.id)+'">Join numbered player</button></div><p class="muted">Parents / guardians create child profiles and share a team join code.</p>':'<div class="actions"><button class="primary" data-invite-coach="'+esc(t.id)+'">Invite coach</button><button data-assign-coach="'+esc(t.id)+'">Assign existing coach</button></div>';
     const assigned=t.coaches.length?t.coaches.map(c=>row(c.name,c.active?'Active':'Invitation pending',!coach&&!c.active?'<button data-reissue="'+esc(c.id)+'" data-team="'+esc(t.id)+'">Reissue</button>':'')).join(''):empty('No coach assigned yet.');
     const squad=coach?'<h3 class="section-title">Numbered squad</h3>'+(t.players.length?t.players.map(p=>row(p.name,p.age_band+' · '+(p.active?'Active':'Invite pending')+' · '+p.participation+' · '+p.minutes.reduce((s,m)=>s+m.minutes,0)+' min recorded','<button data-manage-player="'+esc(p.id)+'" data-team="'+esc(t.id)+'">Manage</button>')).join(''):empty('No players yet.')):'<div class="big-number">'+t.minutes_total+' min</div><small>Team playing time</small>';
     const fixtures=t.fixtures.length?t.fixtures.map(f=>row(f.title,dt(f.starts)+' · '+f.duration+' min'+(f.result?' · Result '+f.result:''),'<div class="actions">'+(coach?'<button data-minutes="'+esc(f.id)+'" data-team="'+esc(t.id)+'">Minutes</button>':'')+'<button data-result="'+esc(f.id)+'" data-team="'+esc(t.id)+'">Result</button></div>')).join(''):empty('No fixtures yet.');
     return panel(t.name+' · '+t.sport,'<p class="muted">'+esc(t.club)+' · '+t.roster_count+' players</p>'+buttons+'<h3 class="section-title">Coaches</h3>'+assigned+squad+'<h3 class="section-title">Fixtures</h3>'+fixtures+'<button class="primary" data-fixture="'+esc(t.id)+'">Add fixture</button><h3 class="section-title">Levelled Play bookings</h3>'+(t.play?.length?t.play.map(f=>row(f.title||f.kind,dt(f.starts)+' · '+(f.cancelled?'Cancelled':f.booked+' / '+f.capacity+' booked'),'<span class="tag">'+(f.cancelled?'Cancelled':(f.capacity-f.booked)+' open')+'</span>')).join(''):empty('No hosted sessions yet.'))+'<button data-view-jump="play">Manage sessions</button>');
   }).join(''):empty(coach?'No teams assigned. Ask the club to invite or assign you.':'No teams yet. Create your first team.'));
 }
 function playCard(f,host=false,coach=false){
   const closed=f.cancelled||new Date(f.starts).getTime()<=Date.now();
   const title=(f.title||f.kind)+' · '+(f.sport||'');
   let action='';
   if(host){action=!closed?'<button data-cancel-play="'+esc(f.id)+'">Cancel session</button>':''}
   else if(f.joined&&!closed)action='<button data-leave-play="'+esc(f.id)+'">Leave session</button>';
   else if(!closed&&f.booked<f.capacity)action='<button class="primary" data-book-play="'+esc(f.id)+'">Join session</button>';
   const sub=(f.cancelled?'Cancelled · ':'')+dt(f.starts)+' · '+f.venue+' · '+f.duration+' min · '+f.level;
   return '<div class="panel stack"><h3>'+esc(title)+'</h3><small>'+esc(sub)+'</small><div class="bar"><span style="width:'+Math.min(100,f.booked/f.capacity*100)+'%"></span></div><p>'+esc(f.booked+' / '+f.capacity+' booked')+(f.joined?' · You are booked':'')+'</p>'+(host&&coach&&f.players?.length?'<small>Booked player numbers: '+esc(f.players.map(p=>p.number).join(', '))+'</small>':'')+action+'</div>';
 }
 function familyPlay(d){
   return panel('Levelled Play','<p><a class="demo-link" href="play.html?release=5#browse">Browse all available sessions in Play ↗</a></p><p class="muted">Book an open Play session or one hosted by your assigned team. Your bookings appear in Calendar, Home and the hosting club/coach view.</p>'+(d.play?.length?d.play.map(f=>playCard(f)).join(''):empty('No sessions available for your teams.')));
 }
 function teamPlay(){
   const coach=state.account.role==='coach';
   return state.teams.length?state.teams.map(t=>panel(t.name+' · '+t.sport,'<button class="primary" data-host-play="'+esc(t.id)+'">Host a session</button><div class="stack">'+(t.play?.length?t.play.map(f=>playCard({...f,sport:t.sport},true,coach)).join(''):empty('No sessions hosted yet.'))+'</div>')).join(''):empty('Set up a team before hosting a session.');
 }
 function hostPlay(team){
   formDialog('Host a Levelled Play session','<div class="field"><label for="kind">Session type</label><select name="kind" id="kind"><option>Open training</option><option>Social game</option><option>Skills session</option></select></div><div class="field"><label for="session-title">Session title</label><input id="session-title" name="title" maxlength="60" placeholder="Optional name"></div><div class="field"><label for="session-level">Playing level</label><select id="session-level" name="level"><option>All abilities</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></div><label class="dialog-option"><input name="open" type="checkbox" checked> Open to all demo players</label><div class="field"><label for="venue">Club venue</label><input id="venue" name="venue" maxlength="100" placeholder="Test club grounds" required></div><div class="field"><label for="play-starts">Date and time</label><input id="play-starts" type="datetime-local" name="starts" required></div><div class="form-grid"><div class="field"><label for="play-duration">Duration (minutes)</label><input id="play-duration" name="duration" type="number" min="15" max="240" value="60" required></div><div class="field"><label for="capacity">Player spots</label><input id="capacity" name="capacity" type="number" min="2" max="100" value="12" required></div></div><p class="muted">Use a fictional venue during testing. No payments.</p>',form=>{const d=Object.fromEntries(new FormData(form));return api('/api/play/sessions','POST',{team_id:team,...d,starts:new Date(d.starts).toISOString(),duration:Number(d.duration),capacity:Number(d.capacity),open:d.open==='on'})});
 }
 function playAction(session,kind){
   const text=kind==='book'?'Join session':kind==='leave'?'Leave session':'Cancel session';
   formDialog(text,'<p>'+esc(kind==='cancel'?'The session will be marked cancelled for its booked players.':'Confirm the booking change for '+detail.name+'.')+'</p>',()=>api('/api/play/'+kind,'POST',{session_id:session,...(kind==='cancel'?{}:{player_id:detail.id})}));
 }
 function medicalView(){
   if(device()==='mobile')return profile(state.account.name,proLabels[state.account.professional]||'Medical professional')+'<section class="panel stack"><h2>Desktop access only</h2><p>Open this public demo on a laptop or desktop to explore the medical professional view. Other roles work on mobile.</p><button id="choose-other" class="primary">Choose another role</button></section>';
   return profile(state.account.name,proLabels[state.account.professional]||'Medical professional')+'<p class="notice">Desktop-only demo view · Only active fictional consent grants are shown. The real pilot requires individual authentication and MFA.</p>'+players()+(detail?profile(detail.name,'Consented player record')+Object.entries(detail.medical).map(([field,records])=>panel(fields[field]||prettyKey(field),records.length?records.map(r=>facts(r)).join(''):empty('No information recorded for this category.'))).join(''):empty('No players currently have active consent.'));
 }
 function formDialog(title,html,perform){
   show('<h2 id="dialog-title">'+esc(title)+'</h2><form id="dialog-form" class="stack">'+html+'<p class="form-error" role="alert"></p><div class="dialog-actions"><button type="button" id="cancel">Cancel</button><button type="submit" class="primary">Save</button></div></form>', el=>{
     el.querySelector('#cancel').onclick=close;
     el.querySelector('form').onsubmit=async e=>{e.preventDefault();let btn=e.target.querySelector('[type=submit]');btn.disabled=true;try{const result=await perform(e.target);close();await load();if(result?.invitation){showInvitation(result);}else toast('Saved')}catch(e){el.querySelector('.form-error').textContent=msg(e)}finally{btn.disabled=false}};
   });
 }
 function createGrant(){
   formDialog('Grant medical access','<div class="field"><label for="medical-email">Demo professional</label><select id="medical-email" name="professional_email" required></select></div><div class="field"><label for="specialty">Professional type</label><select id="specialty">'+Object.entries(proLabels).map(([k,v])=>'<option value="'+k+'">'+esc(v)+'</option>').join('')+'</select></div><fieldset class="q-group consent-fields" id="consent-fields"><legend>Allowed categories</legend></fieldset><div class="field"><label for="days">Expires after (days)</label><input name="days" id="days" type="number" min="1" max="90" value="30" required></div><p class="notice">This is simulated consent for fictional information, not a medical authorisation.</p>',async form=>{const fd=new FormData(form);const selectedFields=fd.getAll('fields');if(!selectedFields.length)throw Error('Choose at least one category.');await api('/api/grants','POST',{player_id:detail.id,professional_email:fd.get('professional_email'),fields:selectedFields,days:Number(fd.get('days'))});});
   const type=$('specialty'),fs=$('consent-fields'),professional=$('medical-email');const set=()=>{professional.innerHTML=LevelledDemo.accounts().filter(a=>a.role==='medical'&&a.professional===type.value).map(a=>'<option value="'+esc(a.login)+'">'+esc(a.name)+'</option>').join('');fs.innerHTML='<legend>Allowed categories</legend>'+proFields[type.value].map(k=>'<label><input type="checkbox" name="fields" value="'+k+'">'+esc(fields[k])+'</label>').join('')};type.onchange=set;set();
 }
 function checkin(){
   const id=detail.id,track=detail.track;
   Welfare.open({track,dialog:show,close,history:()=>detail?.checks||[],name:()=>detail?.name||'player',calendarToday:()=>[...detail.fixtures,...detail.play.filter(f=>f.joined&&!f.cancelled)].filter(f=>new Date(f.starts).toDateString()===new Date().toDateString()).map(f=>({title:f.title||f.kind,sport:f.sport,duration:f.duration})),save:r=>api('/api/players/'+encodeURIComponent(id)+'/checkins','POST',{track:r.track,answers:r.answers}),finish:()=>load()});
 }
 function addFixture(tid){
   formDialog('Add team fixture','<div class="field"><label for="title">Title</label><input id="title" name="title" maxlength="120" required></div><div class="field"><label for="starts">Date and time</label><input id="starts" name="starts" type="datetime-local" required></div><div class="field"><label for="duration">Duration (minutes)</label><input id="duration" name="duration" type="number" value="60" min="1" max="240" required></div>',form=>{const f=Object.fromEntries(new FormData(form));return api('/api/fixtures','POST',{team_id:tid,...f,duration:Number(f.duration)})});
 }
 function minutes(tid,fid){
   const team=state.teams.find(t=>t.id===tid), f=team.fixtures.find(x=>x.id===fid);
   formDialog('Record minutes','<p class="muted">'+esc(f.title)+'</p><div class="field"><label for="minutes-player">Player</label><select id="minutes-player" name="player_id" required>'+team.players.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></div><div class="field"><label for="minutes">Minutes played</label><input id="minutes" name="minutes" type="number" min="0" max="'+f.duration+'" required></div>',form=>{const d=Object.fromEntries(new FormData(form));return api('/api/minutes','POST',{fixture_id:fid,player_id:d.player_id,minutes:Number(d.minutes)})});
 }
 function showInvitation(data){
   if(data.login&&!data.link){const a=LevelledDemo.accounts().find(x=>x.login===data.login);show('<h2 id="dialog-title">Demo account created</h2><p class="notice">No password or activation is needed. This is a fictional account in your browser only.</p>'+(data.number?'<p><strong>Player #'+esc(data.number)+'</strong></p>':'')+'<div class="field"><label for="issued-login">Demo account code</label><input id="issued-login" readonly value="'+esc(data.login.toUpperCase())+'"></div><div class="dialog-actions"><button id="close-invite">Done</button>'+(a?'<button id="open-account" class="primary">Open this view</button>':'')+'</div>',el=>{el.querySelector('#close-invite').onclick=close;if(a)el.querySelector('#open-account').onclick=()=>{go('home',a.id,null)}});return}
   const code=data.invitation;
   show('<h2 id="dialog-title">Demo link code created</h2><p class="notice">This one-time code is for testing team or guardian linking in this browser. It is not a real credential.</p>'+(data.number?'<p><strong>Player #'+esc(data.number)+'</strong></p>':'')+'<div class="field"><label for="issued-code">Link code</label><input id="issued-code" readonly value="'+esc(code)+'"></div><p class="muted">'+(data.link?'Switch to the existing guardian’s view and use Link another child.':'Switch to the new team’s coach and select Join numbered player.')+'</p><div class="dialog-actions"><button id="copy-invite">Copy code</button><button id="close-invite" class="primary">Done</button></div>',el=>{el.querySelector('#close-invite').onclick=close;el.querySelector('#copy-invite').onclick=async()=>{try{await navigator.clipboard.writeText(code);toast('Code copied')}catch{el.querySelector('#issued-code').select();toast('Select and copy the code manually')}}});
 }
 function createTeam(){
   formDialog('Create a team','<div class="field"><label for="club">Club</label><select name="club_id" id="club">'+state.clubs.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></div><div class="field"><label for="team-name">Team name</label><input name="name" id="team-name" maxlength="80" placeholder="U14 Soccer" required></div><div class="field"><label for="sport">Sport</label><select id="sport" name="sport"><option>GAA</option><option>Soccer</option><option>Basketball</option></select></div><p class="muted">Use team labels only, not player names.</p>',form=>api('/api/pilot/teams','POST',Object.fromEntries(new FormData(form))));
 }
 function inviteCoach(team){
   formDialog('Invite or assign coach','<p>Enter a registered fictional coach’s demo code to assign them to this team, or leave it blank to create a fictional coach.</p><div class="field"><label for="coach-code">Coach demo code (optional)</label><input id="coach-code" name="coach_code" placeholder="C10000000" autocomplete="off"></div>',form=>api('/api/pilot/coaches','POST',{team_id:team,coach_code:new FormData(form).get('coach_code').trim()}));
 }
 function assignCoach(team){
   const t=state.teams.find(x=>x.id===team), pool=state.teams.filter(x=>x.club_id===t.club_id).flatMap(x=>x.coaches);
   const options=[...new Map(pool.map(x=>[x.id,x])).values()];
   if(!options.length)return toast('Invite or assign a coach first.');
   formDialog('Assign an existing coach','<div class="field"><label for="assigned-coach">Coach</label><select id="assigned-coach" name="coach_id">'+options.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></div>',form=>api('/api/pilot/coach-assignments','POST',{team_id:team,coach_id:new FormData(form).get('coach_id')}));
 }
 function createChild(){
   formDialog('Set up a numbered child profile','<p class="notice">Only a parent or guardian may set up a child profile. Use fictional information only; Levelled generates a player number.</p><div class="field"><label for="age-band">Age group</label><select id="age-band" name="age_band"><option value="7-10">7–10 · Buddy Check</option><option value="11-13">11–13 · Quick Pulse</option><option value="14-17">14–17 · Athlete Pulse</option></select></div>',async form=>{const r=await api('/api/demo/children','POST',{age_band:new FormData(form).get('age_band')});selected=r.id;return r});
 }
 function inviteGuardian(team,pid,existing=false){
   formDialog(existing?'Link an existing guardian':'Invite parent / guardian','<p class="notice">Confirm the relationship outside Levelled before issuing the invitation. Do not enter names or contact information.</p>'+(existing?'<div class="field"><label for="guardian-code">Existing guardian account code</label><input id="guardian-code" name="guardian_code" required></div>':'')+'<label class="dialog-option"><input name="relationship_confirmed" type="checkbox" required> I have checked the fictional guardian relationship for this test.</label>',form=>{const fd=new FormData(form);return api(existing?'/api/pilot/guardian-links':'/api/pilot/guardians','POST',{team_id:team,player_id:pid,relationship_confirmed:fd.get('relationship_confirmed')==='on',...(existing?{guardian_code:fd.get('guardian_code')}:{})})});
 }
 function reissue(team,acct){
   formDialog('Reissue invitation','<p>This invalidates the previous unused invitation. Activated accounts cannot be reset by a coach.</p>',()=>api('/api/pilot/reissue','POST',{team_id:team,account_id:acct}));
 }
 function managePlayer(team,pid){
   const p=state.teams.find(t=>t.id===team).players.find(p=>p.id===pid);
   show('<h2 id="dialog-title">'+esc(p.name)+'</h2><p class="muted">'+esc(p.age_band)+' · '+(p.active?'Active':'Invitation pending')+'</p>'+(!p.active?'<button id="reissue-player">Reissue player invitation</button>':'')+(p.age_band!=='18+'?'<h3>Linked guardians</h3>'+(p.guardians.length?p.guardians.map(g=>row(g.name,g.active?'Active':'Invitation pending',g.active?'':'<button data-reissue-guardian="'+esc(g.id)+'">Reissue</button>')).join(''):empty('No guardian linked.'))+'<div class="actions"><button id="existing-guardian" class="primary">Link existing guardian</button></div>':'<p class="muted">Adults approve their own access.</p>')+'<div class="dialog-actions"><button id="remove-player">Remove from team</button><button id="close-player">Close</button></div>',el=>{
     el.querySelector('#close-player').onclick=close;
     if(el.querySelector('#reissue-player'))el.querySelector('#reissue-player').onclick=()=>reissue(team,p.account_id);
     if(el.querySelector('#existing-guardian'))el.querySelector('#existing-guardian').onclick=()=>inviteGuardian(team,pid,true);
     el.querySelectorAll('[data-reissue-guardian]').forEach(b=>b.onclick=()=>reissue(team,b.dataset.reissueGuardian));
     el.querySelector('#remove-player').onclick=()=>formDialog('Remove player from this team','<p>The player will be removed from this fictional team. Their other teams remain available.</p>',()=>api('/api/pilot/remove-roster','POST',{team_id:team,player_id:pid}));
   });
 }
 function redeemPlayer(team){
   formDialog('Join numbered player','<p class="muted">The adult athlete or linked guardian must generate a one-time team join code in Privacy.</p><div class="field"><label for="join-token">Team join code</label><input id="join-token" name="token" autocomplete="off" required></div>',form=>api('/api/pilot/enrollments','POST',{team_id:team,token:new FormData(form).get('token')}));
 }
 function acceptGuardian(){
   formDialog('Link another child','<div class="field"><label for="guardian-token">Guardian link code</label><input name="token" id="guardian-token" autocomplete="off" required></div><p class="muted">Ask the child’s coach to create a link code for your existing guardian account.</p>',form=>api('/api/pilot/accept-guardian-link','POST',{token:new FormData(form).get('token')}));
 }
 function recordResult(tid,fid){
   const f=state.teams.find(t=>t.id===tid).fixtures.find(f=>f.id===fid);
   formDialog('Record result','<p class="muted">'+esc(f.title)+'</p><div class="form-grid"><div class="field"><label for="home-score">Our score</label><input id="home-score" name="home_score" type="number" min="0" max="999" required></div><div class="field"><label for="away-score">Opponent score</label><input id="away-score" name="away_score" type="number" min="0" max="999" required></div></div>',form=>{const d=new FormData(form);return api('/api/pilot/results','POST',{fixture_id:fid,home_score:Number(d.get('home_score')),away_score:Number(d.get('away_score'))})});
 }
 function render(){
   if(!state)return load();const role=state.account.role;
   nav();$('heading').textContent=({home:'Home',schedule:'Calendar',welfare:'Welfare',privacy:'Privacy',teams:'Teams',play:'Levelled Play'})[view]||'Home';$('switch-view').textContent='Switch view';$('role').textContent=labels[role];
   main.innerHTML=(!LevelledDemo.storageAvailable()?'<p class="notice">Browser storage is unavailable; changes last only for this visit.</p>':'')+(role==='medical'?medicalView():['player','guardian'].includes(role)?familyView():teamView());
   if($('player'))$('player').onchange=e=>go(view,LevelledDemo.current(),e.target.value);
   if($('checkin'))$('checkin').onclick=checkin;
   if($('go-privacy'))$('go-privacy').onclick=()=>go('privacy');if($('go-play'))$('go-play').onclick=()=>go('play');document.querySelectorAll('[data-view-jump]').forEach(b=>b.onclick=()=>go(b.dataset.viewJump));
   if($('choose-other'))$('choose-other').onclick=chooseRole;
   if($('grant'))$('grant').onclick=createGrant;
   if($('add-team'))$('add-team').onclick=createTeam;
   if($('accept-guardian'))$('accept-guardian').onclick=acceptGuardian;
   if($('join-code'))$('join-code').onclick=()=>formDialog('Create a team join code','<p>Give this one-time code to the coach of the new team. It allows linking the same numbered athlete to that team without sharing their welfare answers.</p>',()=>api('/api/pilot/enrollment-code','POST',{player_id:detail.id}));
   document.querySelectorAll('[data-invite-coach]').forEach(b=>b.onclick=()=>inviteCoach(b.dataset.inviteCoach));
   document.querySelectorAll('[data-assign-coach]').forEach(b=>b.onclick=()=>assignCoach(b.dataset.assignCoach));
   if($('create-child'))$('create-child').onclick=createChild;
   document.querySelectorAll('[data-manage-player]').forEach(b=>b.onclick=()=>managePlayer(b.dataset.team,b.dataset.managePlayer));
   document.querySelectorAll('[data-enroll]').forEach(b=>b.onclick=()=>redeemPlayer(b.dataset.enroll));
   document.querySelectorAll('[data-reissue]').forEach(b=>b.onclick=()=>reissue(b.dataset.team,b.dataset.reissue));
   document.querySelectorAll('[data-result]').forEach(b=>b.onclick=()=>recordResult(b.dataset.team,b.dataset.result));
   document.querySelectorAll('[data-host-play]').forEach(b=>b.onclick=()=>hostPlay(b.dataset.hostPlay));
   document.querySelectorAll('[data-book-play]').forEach(b=>b.onclick=()=>playAction(b.dataset.bookPlay,'book'));
   document.querySelectorAll('[data-leave-play]').forEach(b=>b.onclick=()=>playAction(b.dataset.leavePlay,'leave'));
   document.querySelectorAll('[data-cancel-play]').forEach(b=>b.onclick=()=>playAction(b.dataset.cancelPlay,'cancel'));
   document.querySelectorAll('[data-check]').forEach(b=>b.onclick=()=>{const c=detail.checks[Number(b.dataset.check)];show('<h2 id="dialog-title">'+esc(Welfare.TRACKS[c.track]?.name||c.track)+'</h2><p class="muted">'+esc(dt(c.at))+'</p>'+facts(c.answers)+'<button id="close-check">Close</button>',el=>el.querySelector('#close-check').onclick=close)});
   document.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=()=>{show('<h2 id="dialog-title">Revoke medical access?</h2><p>The simulated professional view will no longer show data for this grant.</p><div class="dialog-actions"><button id="cancel-revoke">Cancel</button><button id="confirm-revoke" class="primary">Revoke</button></div><p class="form-error" role="alert"></p>',el=>{el.querySelector('#cancel-revoke').onclick=close;el.querySelector('#confirm-revoke').onclick=async()=>{try{await api('/api/grants/'+encodeURIComponent(b.dataset.revoke)+'/revoke','POST');close();await load()}catch(e){el.querySelector('.form-error').textContent=msg(e)}}})});
   document.querySelectorAll('[data-fixture]').forEach(b=>b.onclick=()=>addFixture(b.dataset.fixture));
   document.querySelectorAll('[data-minutes]').forEach(b=>b.onclick=()=>minutes(b.dataset.team,b.dataset.minutes));
 }
 $('switch-view').onclick=chooseRole; $('reset-demo').onclick=resetDemo;
 $('nav-home').onclick=()=>go('home');
 navigation=DemoNav({scope:'workspace',initial:{view:location.hash.slice(1)||'home',account:LevelledDemo.current(),player:selected},apply:applyRoute,back:$('nav-back'),forward:$('nav-forward')});
 window.addEventListener('storage',e=>{if(e.key===LevelledDemo.storageKey&&!dialog.open)load()});
 window.addEventListener('focus',()=>{if(!dialog.open)load()});

 dialog.addEventListener('cancel',close);
 // All demo data is browser-local. Refresh medical simulation when tab loses visibility;
 // refresh periodically so revoked/expired consent is not continuously displayed.
 document.addEventListener('visibilitychange',()=>{if(state?.account.role==='medical'){detail=null;main.textContent='Checking access…';if(!document.hidden)load()}});
 setInterval(()=>{if(state?.account.role==='medical'&&!document.hidden)load()},30000);
 window.addEventListener('pageshow',e=>{if(e.persisted){main.textContent='Checking access…';load()}});
 navigation.start();
 // Public sandbox opens directly in a fictional workspace; no real authentication.
})();



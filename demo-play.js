(() => {
 'use strict';
 const D=LevelledDemo,$=id=>document.getElementById(id);
 const icons={'GAA':'⚪','Soccer':'⚽','Basketball':'🏀'},labels={player:'Player',guardian:'Parent / guardian',coach:'Coach',club:'Club',medical:'Medical professional'};
 const clean=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const dateOf=offset=>{const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
 const announce=text=>$('status').textContent=text;
 const remaining=s=>Math.max(0,s.capacity-s.booked),upcoming=s=>Date.parse(s.starts)>Date.now();
 const dateLabel=s=>new Date(s.starts).toLocaleString('en-IE',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false});
 const get=()=>D.request('/api/play/catalogue'),post=(path,data)=>D.request('/api/play/'+path,'POST',data);
 let model=null,mode='browse',activeSport='All',navigation;
 const currentRoute=()=>({view:mode,account:D.current(),player:model?.player_id||D.selectedPlayer()});
 function go(next,account=D.current(),player=model?.player_id||null){navigation.go({view:next,account,player})}
 function apply(r){const all=D.accounts(),a=all.find(a=>a.id===r.account);if(a&&D.current()!==a.id)D.select(a.id);D.selectPlayer(r.player);mode=r.view==='mine'?'mine':'browse';activeSport='All';$('search').value='';$('levelFilter').value='All';announce('');render();}
 function accountControls(){
   const all=D.accounts(),current=D.current();$('account').innerHTML=Object.entries(labels).map(([role,label])=>'<optgroup label="'+clean(label)+'">'+all.filter(a=>a.role===role&&(role!=='medical'||a.id===current)).map(a=>'<option value="'+clean(a.id)+'" '+(a.id===current?'selected':'')+'>'+clean(a.name)+'</option>').join('')+'</optgroup>').join('');
   $('player-field').hidden=model.players.length<2;$('linked-player').innerHTML=model.players.map(p=>'<option value="'+clean(p.id)+'" '+(p.id===model.player_id?'selected':'')+'>'+clean(p.name)+'</option>').join('');
   const role=model.account.role,player=model.players.find(p=>p.id===model.player_id);
   $('role-hint').textContent=role==='medical'?'Medical accounts do not use Play. Choose a player, guardian, coach or club.':player?'Booking as '+player.name+'. All changes also appear in the role dashboard.':model.teams.length?'Host and manage bookings for your assigned teams.':'Choose a player to join, or coach / club to create a session.';
 }
 function render(){
   model=get();accountControls();navigation?.replace(currentRoute());const sessions=model.sessions,active=sessions.filter(s=>!s.cancelled&&upcoming(s));
   $('statGames').textContent=active.length;$('statSpots').textContent=active.reduce((a,s)=>a+remaining(s),0);
   $('browse').setAttribute('aria-pressed',String(mode==='browse'));$('mine').setAttribute('aria-pressed',String(mode==='mine'));
   $('sectionTitle').textContent=mode==='mine'?'My games':'Find or Host a Session';$('sectionSubtitle').textContent=mode==='mine'?'Bookings for the selected player or sessions hosted by your teams.':'Choose an available sport, level and venue.';
   document.querySelectorAll('.pill').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sport===activeSport)));
   const term=$('search').value.trim().toLowerCase(),lev=$('levelFilter').value;
   const filtered=sessions.filter(s=>(mode==='mine'?(s.joined||s.owned):!s.cancelled&&upcoming(s))&&(activeSport==='All'||s.sport===activeSport)&&(lev==='All'||s.level===lev)&&(!term||[s.title,s.club,s.team,s.venue].some(x=>x.toLowerCase().includes(term)))).sort((a,b)=>a.starts.localeCompare(b.starts));
   $('cards').innerHTML=filtered.length?filtered.map(s=>{
     const free=remaining(s),closed=s.cancelled||!upcoming(s);
     let actions='';
     if(s.owned&&!closed)actions='<button class="secondary" data-id="'+clean(s.id)+'" data-action="cancel">Cancel session</button>';
     else if(s.owned)actions='<span class="tag">'+(s.cancelled?'Cancelled':'Ended')+'</span>';
     else if(s.joined)actions=closed?'<span class="tag">'+(s.cancelled?'Cancelled':'Ended')+'</span>':'<button class="secondary" data-id="'+clean(s.id)+'" data-action="leave">Leave game</button>';
     else if(s.can_book)actions='<button class="primary" data-id="'+clean(s.id)+'" data-action="join" '+(closed||!free?'disabled':'')+'>'+(closed?'Ended':free?'Join game':'Session full')+'</button>';
     else actions='<span class="tag">Switch to a player/guardian to book</span>';
     return '<article class="card"><div class="card-head" data-sport="'+clean(s.sport)+'"><span class="sport-tag"><span class="sport-icon" aria-hidden="true">'+icons[s.sport]+'</span>'+clean(s.sport)+'</span><span class="level">'+clean(s.level)+'</span></div><div class="card-body"><div><h3>'+clean(s.title)+'</h3><p class="club">'+clean(s.club)+' · '+clean(s.team)+(s.owned?' · Hosted by your team':'')+'</p></div><ul class="meta"><li><b aria-hidden="true">⌖</b>'+clean(s.venue)+'</li><li><b aria-hidden="true">◷</b>'+clean(dateLabel(s))+' · '+s.duration+' min</li></ul><div class="capacity"><div class="cap-row"><span>'+s.booked+' / '+s.capacity+' booked</span><strong>'+(s.cancelled?'Cancelled':free===0?'Full':free+' spot'+(free===1?'':'s')+' left')+'</strong></div><div class="bar" role="progressbar" aria-label="Player spots filled" aria-valuenow="'+s.booked+'" aria-valuemin="0" aria-valuemax="'+s.capacity+'"><i style="width:'+100*s.booked/s.capacity+'%"></i></div></div>'+(s.joined?'<p class="reservation">'+(s.cancelled?'Your booking was cancelled':'Booked for your selected player · appears in Calendar')+'</p>':'')+(s.owned&&s.players?.length?'<p class="reservation">Booked roster numbers: '+clean(s.players.map(p=>p.number).join(', '))+'</p>':'')+'<div class="card-actions">'+actions+'</div></div></article>';
   }).join(''):'<div class="empty">'+(model.account.role==='medical'?'Choose another demo role to browse Play.':mode==='mine'?'No matching bookings or hosted games yet.':'No sessions match your filters.')+'</div>';
 }
 function setMode(next){go(next);$('games').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
 function hostTeam(){const team=model.teams.find(t=>t.id===$('club').value);$('sport').value=team?.sport||'';}
 function openHost(){
   model=get();if(!model.teams.length){announce('To host a game, switch to a coach or club account above.');$('account').focus();$('games').scrollIntoView({block:'start'});return;}
   $('hostForm').reset();$('club').innerHTML=model.teams.map(t=>'<option value="'+clean(t.id)+'">'+clean(t.club)+' · '+clean(t.name)+'</option>').join('');hostTeam();$('date').min=dateOf(0);$('date').value=dateOf(1);$('error').textContent='';$('hostDialog').showModal();
 }
 $('account').onchange=e=>go('browse',e.target.value,null);
 $('linked-player').onchange=e=>go(mode,D.current(),e.target.value);
 $('browse').onclick=()=>setMode('browse');$('mine').onclick=()=>setMode('mine');$('explore').onclick=()=>setMode('browse');
 document.querySelectorAll('[data-create]').forEach(b=>b.onclick=openHost);
 document.querySelectorAll('.pill').forEach(b=>b.onclick=()=>{activeSport=b.dataset.sport;render()});
 $('search').oninput=render;$('levelFilter').onchange=render;$('close').onclick=$('cancel').onclick=()=>$('hostDialog').close();$('club').onchange=hostTeam;
 $('cards').addEventListener('click',e=>{const b=e.target.closest('button[data-action]');if(!b)return;const s=model.sessions.find(x=>x.id===b.dataset.id);if(!s)return;try{
   const action=b.dataset.action;if(action==='cancel'&&!confirm('Cancel this fictional session? The cancellation will be shown in booked players’ calendars.'))return;
   post(action==='join'?'book':action,{session_id:s.id,player_id:model.player_id});render();announce(action==='join'?'Booked '+s.title+'. The booking is now in the player calendar.':action==='leave'?'Booking removed from your calendar.':'Session cancelled. Booked players will see the cancellation.');
 }catch(err){announce(err.message);render()}});
 $('hostForm').addEventListener('submit',e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));try{
   post('sessions',{team_id:f.team_id,title:f.title,kind:'Social game',level:f.level,venue:f.venue,starts:new Date(f.date+'T'+f.time).toISOString(),duration:Number(f.duration),capacity:Number(f.capacity),reserved:Number(f.booked),open:f.open==='on'});
   $('hostDialog').close();setMode('mine');announce('Session created. It is now visible in the team dashboard and to eligible players.');
 }catch(err){$('error').textContent=err.message}});
 $('reset').onclick=()=>{if(confirm('Reset the linked Levelled and Play demo data in this browser?')){D.reset();go('browse',D.current(),null);announce('Both demos reset.')}};
 navigation=DemoNav({scope:'play',initial:{view:location.hash.slice(1)||'browse',account:D.current(),player:D.selectedPlayer()},apply,back:$('play-back'),forward:$('play-forward')});
 window.addEventListener('storage',e=>{if(e.key===D.storageKey&&!$('hostDialog').open)render()});window.addEventListener('pageshow',e=>{if(e.persisted)render()});window.addEventListener('focus',()=>{if(!$('hostDialog').open)render()});
 navigation.start();if(!D.storageAvailable())announce('Browser storage is unavailable. Changes may not survive navigation or reload.');
})();

/* Levelled GitHub Pages phone demo: all names, metrics and records are fictional.
   Role switching illustrates visibility requirements, not authentication. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const SPORTS=['GAA','Basketball','Soccer'];
 const CLUBS={GAA:{name:'Oakfield GAA',venue:'Club grounds',team:'U14 Gaelic football',coach:'Morgan Byrne',colors:'Green and white',training:'Wednesday · 18:00',initials:'OG'},Basketball:{name:'Riverside Hoops',venue:'Community hall',team:'U14 basketball',coach:'Casey Ryan',colors:'Orange and white',training:'Thursday · 17:30',initials:'RH'},Soccer:{name:'Parkside FC',venue:'Riverside pitch',team:'U14 soccer',coach:'Sam Doyle',colors:'Green and black',training:'Monday · 17:30',initials:'FC'}};
 const roles={
   guardian:['Guardian','Parent / Guardian','Manage sports, recovery and access'],
   athlete:['Athlete','Athlete','See your schedule, results and playing time'],
   coach:['Coach','Coach','Access GAA, basketball and soccer teams'],
   club:['Club reporter','Club reporter','Review aggregate playing time by team'],
   health:['Professional','Health Professional','Review authorised demo data'],
   safeguard:['Safeguarding','Safeguarding lead','Review simulated private support requests']
 };
 const PROS={
   massage:{label:'Sports massage therapist',purpose:'Session preparation',fields:['Recent participation','Current participation restrictions']},
   physio:{label:'Physiotherapist',purpose:'Rehabilitation and return-to-play review',fields:['Injury and symptom timeline','Recent participation','Musculoskeletal function','Rehabilitation progress','Current participation restrictions']},
   doctor:{label:'Doctor',purpose:'Medical review of a sports concern',fields:['Injury and symptom timeline','Relevant medical summary','Relevant imaging and test summary','Referral question and prior care','Current participation restrictions']},
   msk:{label:'Musculoskeletal specialist',purpose:'Assessment of a specific musculoskeletal concern',fields:['Injury and symptom timeline','Musculoskeletal function','Relevant imaging and test summary','Referral question and prior care','Rehabilitation progress','Current participation restrictions']}
 };
 const names=['Jamie Murphy','Theo Farrell','Zoe Moore','Max Gallagher','Cara Walsh','Leo Kelly','Isla Barry','Dylan Carroll','Ruby Shaw','Tom Brennan','Ellen Fox','Rian Doyle','Ava Quinn','Finn Barrett','Mia Keane'];
 const dateOf=(offset=0)=>{const d=new Date();d.setDate(d.getDate()+offset);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
 const fmtDate=(date,opts)=>new Date(date+'T12:00:00').toLocaleDateString('en-IE',opts);
 const stamp=d=>new Date(d).toLocaleString('en-IE',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
 const fixtures=[
   {id:'f1',sport:'GAA',title:'GAA skills session',date:dateOf(1),time:'18:00',venue:'Club grounds',duration:60},
   {id:'f2',sport:'Basketball',title:'Basketball training',date:dateOf(2),time:'17:30',venue:'Community hall',duration:45},
   {id:'f3',sport:'Soccer',title:'Soccer league match',date:dateOf(4),time:'10:30',venue:'Riverside pitch',duration:60},
   {id:'f4',sport:'GAA',title:'Gaelic football match',date:dateOf(5),time:'11:00',venue:'Club grounds',duration:60},
   {id:'f0',sport:'Soccer',title:'Today’s scheduled training',date:dateOf(0),time:'17:30',venue:'Riverside pitch',duration:45}
 ].sort((a,b)=>a.date.localeCompare(b.date));
 const results=[
   {id:'r1',sport:'GAA',title:'Oakfield GAA v Lakeside',kind:'Gaelic football',date:dateOf(-1),score:'2–8 to 1–9',minutes:30, match:60},
   {id:'r2',sport:'Basketball',title:'Riverside Hoops v City Sparks',kind:'League',date:dateOf(-2),score:'38–31',minutes:26,match:40},
   {id:'r3',sport:'Soccer',title:'Parkside FC v Hillview',kind:'League',date:dateOf(-2),score:'2–1',minutes:40,match:60}
 ];
 const KEY='levelled.workspace.demo.v2';
 const defaults=()=>({profile:{name:'Jamie Murphy',age:'11–13',group:'U14',sports:[...SPORTS]},checks:[],grants:{},audit:[],role:'guardian',sport:'Soccer',professional:'physio',unavailable:{},rotation:{duration:60,players:7,interval:10},filter:'All'});
 let state=defaults(), storageAvailable=true;
 try{
   const stored=JSON.parse(localStorage.getItem(KEY));
   if(stored&&typeof stored==='object'&&Array.isArray(stored.checks)&&stored.profile&&Array.isArray(stored.profile.sports)){
     state={...state,...stored,profile:{...state.profile,...stored.profile},grants:stored.grants||{},audit:Array.isArray(stored.audit)?stored.audit:[],rotation:{...state.rotation,...stored.rotation}};
   }
 }catch{storageAvailable=false}
 if(!roles[state.role])state.role='guardian';if(!SPORTS.includes(state.sport))state.sport='Soccer';if(!PROS[state.professional])state.professional='physio';
 let view='overview', toastTimeout;
 const activeGrant=key=>{const g=state.grants[key];return g&&Date.parse(g.until)>Date.now()?g:null};
 function save(){try{localStorage.setItem(KEY,JSON.stringify(state));storageAvailable=true}catch{storageAvailable=false}}
 function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').classList.remove('show'),3500)}
 function dialog(html,bind){const d=$('dialog');$('dialog-content').innerHTML=html;if(!d.open)d.showModal();bind?.($('dialog-content'))}
 function close(){if($('dialog').open)$('dialog').close()}
 $('dialog').addEventListener('cancel',()=>{if('speechSynthesis' in window)speechSynthesis.cancel()});
 const icon={overview:'⌂',calendar:'▦',results:'◇',playing:'◷',welfare:'♡',privacy:'◎',squad:'♙',rotation:'↻',report:'▥',inbox:'✉',play:'▶'};
 const labels={overview:'Home',calendar:'Calendar',results:'Results',playing:'Playing time',welfare:'Welfare',privacy:'Privacy',squad:'Squad',rotation:'Rotation',report:'Playing time',inbox:'Support',play:'Play'};
 const navFor=()=>state.role==='guardian'||state.role==='athlete'?['overview','calendar','results','playing','welfare','privacy']:state.role==='coach'?['overview','squad','calendar','results','rotation','playing','welfare']:state.role==='club'?['overview','report','calendar','play']:state.role==='safeguard'?['overview','inbox']:['overview'];
 function go(v){if(v==='play'){location.href='play.html';return}const target=navFor().includes(v)?v:'overview';if(location.hash==='#'+target){view=target;render()}else location.hash=target}
 function tag(s){return '<span class="tag '+esc(s.toLowerCase())+'">'+esc(s)+'</span>'}
 function tags(s){return '<div class="tags">'+s.map(tag).join('')+'</div>'}
 function panel(title,body,link=''){return '<section class="panel"><div class="panel-head"><h2>'+esc(title)+'</h2>'+link+'</div>'+body+'</section>'}
 function link(v,t){return '<a data-go="'+v+'" href="#'+v+'">'+esc(t)+'</a>'}
 function initials(s){return s.trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('')||'LP'}
 function profileCard(){const p=state.profile;return '<section class="panel profile"><div class="avatar">'+esc(initials(p.name))+'</div><div class="profile-details"><h1>'+esc(p.name)+'</h1><p class="muted">'+esc(p.group)+' athlete · Demo profile</p>'+tags(p.sports)+'</div>'+(state.role==='guardian'?'<button data-action="setup">Set up athlete</button>':'')+'</section>'}
 function coachCard(){const c=CLUBS[state.sport];return '<section class="panel profile"><div class="avatar">'+c.initials+'</div><div class="profile-details"><h1>'+c.name+'</h1><p class="muted">'+c.team+' · Coach</p>'+tag(state.sport)+'</div></section>'}
 function scopeSports(){return state.role==='coach'||state.role==='club'?[state.sport]:state.profile.sports}
 function selectedFixtures(){return fixtures.filter(f=>scopeSports().includes(f.sport))}
 function selectedResults(){return results.filter(f=>scopeSports().includes(f.sport))}
 function scheduleRows(items){return items.length?items.map(f=>'<button class="schedule-row clickable" data-fixture="'+f.id+'"><div class="date-tile"><strong>'+Number(f.date.slice(8))+'</strong><span>'+fmtDate(f.date,{month:'short'}).toUpperCase()+'</span></div><div class="row-main"><strong>'+esc(f.title)+'</strong><small>'+fmtDate(f.date,{weekday:'short'})+' · '+esc(f.time)+' · '+esc(f.venue)+'</small></div>'+tag(f.sport)+'</button>').join(''):'<p class="muted">No matching activities.</p>'}
 function resultRows(items){return items.length?items.map(r=>'<button class="result-row" data-result="'+r.id+'"><div class="row-main"><strong>'+esc(r.title)+'</strong><small>'+esc(r.kind)+' · '+fmtDate(r.date,{day:'numeric',month:'short'})+'</small></div><span class="score">'+esc(r.score)+'</span>'+tag(r.sport)+'</button>').join(''):'<p class="muted">No matching fixtures.</p>'}
 function sportPicker(label='Coach team'){return '<div class="form-row"><label for="sport-picker" class="muted">'+esc(label)+'</label><select id="sport-picker">'+SPORTS.map(s=>'<option '+(state.sport===s?'selected':'')+'>'+s+'</option>').join('')+'</select></div>'}
 function minutesTotal(items=selectedResults()){return items.reduce((x,r)=>x+r.minutes,0)}
 function latest(){return state.checks[0]||null}
 function visibleCoach(){const record=latest();return record&&Welfare.routing(record).coach?Welfare.summary(record):null}
 function home(){
   if(state.role==='health')return healthView();
   if(state.role==='safeguard')return safeguarding();
   if(state.role==='club')return '<div class="stack"><h1>Club reporter</h1><p class="muted">Fictional aggregate playing time and participation.</p>'+sportPicker('Team')+panel('Club overview','<div class="stat-grid"><div class="stat-box"><strong>'+squadNames().length+'</strong><small>Squad size</small></div><div class="stat-box"><strong>'+available().length+'</strong><small>Available</small></div><div class="stat-box"><strong>'+results.filter(r=>r.sport===state.sport).length+'</strong><small>Fixtures</small></div></div><p class="muted">Club reporting contains aggregate participation data only, not athlete welfare answers.</p><div class="actions" style="margin-top:12px">'+link('report','View playing time')+' <a href="play.html">Manage Play sessions</a></div>')+panel('Upcoming schedule',scheduleRows(selectedFixtures()),link('calendar','View calendar'))+'</div>';
   const schedule=panel('Upcoming schedule',scheduleRows(selectedFixtures().filter(f=>f.id!=='f0')),link('calendar','View calendar'));
   const scores=panel('Recent results',resultRows(selectedResults()),link('results','All results'));
   if(state.role==='coach'){
      const c=visibleCoach();
      return '<div class="stack">'+coachCard()+sportPicker()+'<div class="grid-2"><div class="stack">'+schedule+scores+'</div><div class="stack">'+panel('Match readiness','<div class="big-number">'+available().length+' / '+squadNames().length+'</div><p class="muted">Squad availability · Sample restrictions</p>'+link('squad','Review squad'))+panel('Match-day rotation','<p class="muted">Set availability and draw a rotation that distributes playing time.</p>'+link('rotation','Open rotation'))+panel('Welfare · participation only',c?'<span class="status '+(c.review?'review':'')+'"> '+(c.review?'◇':'✓')+' '+esc(c.status)+'</span><p class="muted">'+esc(c.flag)+'</p>'+link('welfare','Review summary'):'<p class="muted">No consented check-in summary is available.</p>'+link('welfare','Welfare access'))+'</div></div></div>';
   }
   const total=minutesTotal();
   return '<div class="stack">'+profileCard()+panel('My sports and clubs','<div class="chips">'+state.profile.sports.map(s=>'<button data-club="'+s+'">'+CLUBS[s].name+'</button>').join('')+'</div>')+'<div class="grid-2"><div class="stack">'+schedule+scores+'</div><div class="stack">'+panel('Recent match minutes','<div class="big-number">'+total+' min</div><p class="muted">Across recent fixtures</p><div class="bar"><span style="width:'+Math.min(100,total/120*100)+'%"></span></div>')+panel('Welfare check-in','<p class="muted">Quick check when you have a minute</p><button style="margin-top:12px" data-action="checkin">Start check-in</button>'+(latest()?'<p class="muted" style="font-size:.84rem">Last check-in · '+stamp(latest().at)+'</p>':''))+panel('Levelled Play','<p class="muted">Discover or create local sessions across GAA, soccer and basketball.</p><a class="link-btn" href="play.html">Find or host a game</a>')+'</div></div></div>';
 }
 function filters(){return '<div class="filter-line"><div class="chips">'+['All',...scopeSports()].map(s=>'<button data-filter="'+s+'" class="chip" aria-pressed="'+(state.filter===s)+'">'+s+'</button>').join('')+'</div></div>'}
 function filtered(items){return state.filter==='All'?items:items.filter(i=>i.sport===state.filter)}
 function calendar(){return '<div class="stack"><h1>Calendar</h1><p class="muted">Upcoming sessions and fixtures across '+(state.role==='coach'||state.role==='club'?'your selected team':'your sports')+'.</p>'+(state.role==='coach'||state.role==='club'?sportPicker('Team'):'')+filters()+panel('Schedule',scheduleRows(filtered(selectedFixtures())))+panel('Levelled Play','<p class="muted">Find sessions or host a club game with location, date and player spots.</p><a class="link-btn" href="play.html">Open Play</a>')+'</div>'}
 function resultsView(){return '<div class="stack"><h1>Results</h1><p class="muted">Fictional scores and recorded playing time.</p>'+(state.role==='coach'?sportPicker():'')+filters()+panel('Recent results',resultRows(filtered(selectedResults())))+'</div>'}
 function playing(){if(state.role==='club')return clubReport();const items=selectedResults();return '<div class="stack"><h1>Playing time</h1><p class="muted">'+(state.role==='coach'?'Sample match minutes for your selected team.':'Your recent multi-sport match minutes.')+'</p>'+(state.role==='coach'?sportPicker():'')+panel('Recent match minutes','<div class="big-number">'+minutesTotal(items)+' min</div><div class="stat-grid">'+scopeSports().map(s=>'<div class="stat-box"><strong>'+minutesTotal(results.filter(r=>r.sport===s))+'</strong><small>'+s+' min</small></div>').join('')+'</div>')+panel('Fixtures',items.map(r=>'<div class="history-row"><div class="row-main"><strong>'+esc(r.title)+'</strong><small>'+r.minutes+' of '+r.match+' match minutes</small><div class="bar"><span style="width:'+Math.round(r.minutes/r.match*100)+'%"></span></div></div>'+tag(r.sport)+'</div>').join(''))+(state.role==='coach'?panel('Plan rotation','<p class="muted">Use available players and example participation limits to distribute minutes.</p>'+link('rotation','Open rotation')):'')+'</div>'}
 function squadNames(){return names.slice(0,state.sport==='Basketball'?10:state.sport==='Soccer'?11:15)}
 function available(){return squadNames().filter(n=>!(state.unavailable[state.sport]||[]).includes(n))}
 function squad(){const c=CLUBS[state.sport];return '<div class="stack">'+sportPicker()+'<h1>'+c.name+'</h1><p class="muted">Sample club and match-day squad</p>'+panel('Club information','<dl class="details"><dt>Team</dt><dd>'+c.team+'</dd><dt>Home venue</dt><dd>'+c.venue+'</dd><dt>Training</dt><dd>'+c.training+'</dd><dt>Coach</dt><dd>'+c.coach+'</dd><dt>Club colours</dt><dd>'+c.colors+'</dd></dl>')+panel('Squad · '+available().length+' available','<p class="muted" style="margin-bottom:8px">Uncheck a player to leave them out of the rotation.</p>'+squadNames().map((n,i)=>'<label class="person-row"><div class="avatar">'+initials(n)+'</div><div class="row-main"><strong>'+esc(n)+'</strong>'+(i===0?'<small>Sample maximum 20 min</small>':'')+'</div><input type="checkbox" data-availability="'+esc(n)+'" '+(available().includes(n)?'checked':'')+' aria-label="'+esc(n)+' available"></label>').join(''))+'</div>'}
 function rotationPlan(){
   const a=available(),duration=Math.max(1,Math.min(120,Number(state.rotation.duration)||60)),count=Math.max(1,Math.min(a.length,Number(state.rotation.players)||7)),interval=Math.max(1,Math.min(duration,Number(state.rotation.interval)||10));
   const totals=Object.fromEntries(a.map(n=>[n,0])),blocks=[];
   for(let start=0;start<duration;start+=interval){
     const length=Math.min(interval,duration-start);
     const picked=[...a].filter(n=>n!==names[0]||totals[n]+length<=20).sort((x,y)=>totals[x]-totals[y]||a.indexOf(x)-a.indexOf(y)).slice(0,count);
     picked.forEach(n=>totals[n]+=length);blocks.push({start,end:start+length,picked});
   }
   return {totals,blocks,count,duration};
 }
 function rotation(){const p=rotationPlan();return '<div class="stack"><h1>Match-day rotation</h1><p class="muted">Plan a sample allocation, respecting the example participation restriction. Review with your coach.</p>'+sportPicker()+panel('Rotation settings','<div class="form-grid"><div class="field"><label for="rotation-duration">Match length (min)</label><input id="rotation-duration" data-rotation="duration" type="number" min="1" max="120" value="'+esc(state.rotation.duration)+'"></div><div class="field"><label for="rotation-players">Players on pitch / court</label><input id="rotation-players" data-rotation="players" type="number" min="1" max="'+Math.max(1,available().length)+'" value="'+esc(state.rotation.players)+'"></div><div class="field"><label for="rotation-interval">Rotation interval (min)</label><input id="rotation-interval" data-rotation="interval" type="number" min="1" max="30" value="'+esc(state.rotation.interval)+'"></div><div class="field"><label>Available players</label><div class="big-number">'+available().length+'</div></div></div><button data-action="rotation" class="primary" style="margin-top:12px">Generate rotation</button>')+panel('Proposed rotation',p.blocks.map(b=>'<div class="history-row"><span class="date-tile">'+b.start+'–'+b.end+'</span><div class="row-main"><strong>'+b.picked.length+' on-field</strong><small>'+esc(b.picked.join(', ')||'No eligible players')+'</small>'+(b.picked.length<p.count?'<small style="color:var(--amber)">Review: fewer eligible players than requested.</small>':'')+'</div></div>').join(''))+panel('Player minutes','<div class="table-wrap"><table><thead><tr><th>Player</th><th>Minutes</th></tr></thead><tbody>'+Object.entries(p.totals).map(([n,m])=>'<tr><td>'+esc(n)+'</td><td>'+m+'</td></tr>').join('')+'</tbody></table></div>')+'</div>'}
 function clubReport(){const p=rotationPlan(),a=Object.values(p.totals);const sum=a.reduce((n,x)=>n+x,0);return '<div class="stack"><h1>Club playing-time report</h1><p class="muted">Example aggregate participation figures; no individual welfare or health data.</p>'+sportPicker('Team')+panel('Proposed match allocation','<div class="stat-grid"><div class="stat-box"><strong>'+a.length+'</strong><small>Players</small></div><div class="stat-box"><strong>'+sum+'</strong><small>Total minutes</small></div><div class="stat-box"><strong>'+(a.length?Math.round(sum/a.length):0)+'</strong><small>Average min</small></div></div>')+panel('Distribution','<div class="details"><dt>Lowest allocation</dt><dd>'+(a.length?Math.min(...a):0)+' min</dd><dt>Highest allocation</dt><dd>'+(a.length?Math.max(...a):0)+' min</dd></div><p class="muted">Clubs see team-level data only in this simulated view.</p>')+'</div>'}
 function zoneSummary(r){const zs=r.answers?.zones||{};return Object.keys(zs).length?Object.entries(zs).map(([zone,z])=>'<div class="history-row"><div class="row-main"><strong>'+esc(zone)+'</strong><small>'+esc(Object.values(z).join(' · '))+'</small></div></div>').join(''):'<p class="muted">No pain spots selected.</p>'}
 function welfare(){
   if(state.role==='coach'){
     const summary=visibleCoach();return '<div class="stack"><h1>Welfare · coach</h1><p class="muted">Only a consented participation status and load flag. No raw mood, body map or private messages.</p>'+panel('Latest shared summary',summary?'<span class="status '+(summary.review?'review':'')+'">'+(summary.review?'◇ ':'✓ ')+esc(summary.status)+'</span><p>'+esc(summary.flag)+'</p><p class="muted">Self-reported fictional check-in; discuss any concerns with the athlete or appropriate adults. This is not a clearance decision.</p>':'<p class="muted">No shared summary is available. A skipped check-in is not treated as non-compliance.</p>')+'</div>';
   }
   const p=latest(),rows=state.checks.length?state.checks.map(r=>{
     const route=Welfare.routing(r),allowed=state.role==='athlete'||route.parent, title=Welfare.TRACKS[r.track]?.name||'Check-in';
     return '<button class="history-row" data-check="'+esc(r.id)+'"><div class="row-main"><strong>'+esc(title)+'</strong><small>'+stamp(r.at)+' · '+(allowed?'Saved locally':'Not shared with guardian')+'</small></div><span class="tag">View</span></button>';
   }).join(''):'<p class="muted">No check-ins yet. Check in when you have a minute.</p>';
   return '<div class="stack"><h1>Welfare check-in</h1><p class="muted">A private, age-appropriate reflection on energy, sport, recovery and how you feel. No streaks or penalties for missing a day.</p>'+panel('Daily check-in','<p>Quick check when you have a minute.</p><div class="chips" style="margin-top:12px"><button class="primary" data-action="checkin">Start check-in</button></div><p class="muted" style="font-size:.84rem">Fictional prototype only. Choose one of three age-appropriate tracks.</p>')+panel('Check-in history',rows)+(p?panel('Your recent check-in','<p>'+esc(Welfare.TRACKS[p.track]?.name||'Check-in')+' · '+stamp(p.at)+'</p><p class="muted">Thanks for checking in honestly. All saved check-ins receive the same acknowledgement.</p>'):'')+'<div class="notice">This demo is not monitored. No alerts or real notifications are sent. If you need support, speak to a trusted person or an appropriate professional directly.</div></div>';
 }
 function checkDetail(r){
   const route=Welfare.routing(r),a=r.answers,athlete=state.role==='athlete',guardian=state.role==='guardian';
   if(!athlete&&!(guardian&&route.parent)){dialog('<h2 id="dialog-title">Not shared</h2><p class="muted">This record has not been shared with this role.</p><div class="dialog-actions"><button data-close>Close</button></div>',bindClose);return}
   let content='<p class="muted">'+stamp(r.at)+'</p><h3 style="margin:15px 0 7px">Body map &amp; trend</h3>'+zoneSummary(r);
   if(athlete||r.track!=='athlete'){
     const fields=Object.entries(a).filter(([k,v])=>!['zones','notes','noteOpen','noteTags','route','coach','parentPhysio','support','noPain','sessionRows','activity','life'].includes(k)&&typeof v!=='object');
     content+='<dl class="details">'+fields.map(([k,v])=>'<dt>'+esc(k.replace(/([A-Z])/g,' $1'))+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>';
     if(a.activity?.length)content+='<p>Activity: '+esc(a.activity.join(', '))+'</p>';
     if(a.notes||a.noteTags?.length)content+='<div class="notice" style="margin-top:12px"><strong>Optional note</strong><p>'+esc([...(a.noteTags||[]),a.notes].filter(Boolean).join(' · '))+'</p></div>';
   }else content+='<p class="muted">Private readiness ratings and personal notes are not shown in the guardian view for this track.</p>';
   if(athlete&&a.sessionRows?.length)content+='<h3 style="margin-top:14px">Session load</h3>'+a.sessionRows.map(s=>'<p class="muted">'+esc(s.sport)+' · '+esc(s.duration)+' min · effort '+esc(s.effort)+'/10</p>').join('');
   dialog('<h2 id="dialog-title">'+esc(Welfare.TRACKS[r.track]?.name||'Check-in')+'</h2>'+content+'<div class="dialog-actions"><button data-close>Close</button></div>',bindClose);
 }
 function privacy(){const editable=state.role==='guardian';return '<div class="stack"><h1>Privacy &amp; access</h1><p class="muted">Choose what each professional can see for a specific sport and purpose. This is a local, simulated role view.</p>'+Object.entries(PROS).map(([key,p])=>{const g=activeGrant(key);return panel(p.label,'<p class="muted">'+p.purpose+'</p><ul class="list-clean">'+p.fields.map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul><div class="actions"><span class="status '+(g?'':'private')+'">'+(g?'✓ '+esc(g.sport)+' · expires '+stamp(g.until):'No grant')+'</span>'+(editable?'<button data-grant="'+key+'">'+(g?'Update grant':'Set up grant')+'</button>'+(g?'<button data-revoke="'+key+'" class="quiet">Revoke</button>':''):'')+'</div>')}).join('')+panel('Privacy history',state.audit.length?state.audit.slice(0,15).map(e=>'<div class="history-row"><div class="row-main"><strong>'+esc(e.action)+'</strong><small>'+esc(e.detail)+' · '+stamp(e.at)+'</small></div></div>').join(''):'<p class="muted">No access changes recorded yet.</p>')+panel('Demo controls','<p class="muted">All records and grants are stored in this browser without real authentication or server-enforced permissions. Do not enter real information.</p>'+(editable?'<button data-action="reset" style="margin-top:12px">Reset local demo</button>':''))+'</div>'}
 function setupGrant(key){const pro=PROS[key],g=activeGrant(key);dialog('<h2 id="dialog-title">Grant '+esc(pro.label)+' access</h2><p class="muted">'+esc(pro.purpose)+' · Fictional demo permissions.</p><form id="grant-form" class="stack" style="margin-top:14px"><div class="field"><label for="grant-sport">Sport scope</label><select id="grant-sport" name="sport">'+['All sports',...SPORTS].map(s=>'<option '+(g?.sport===s?'selected':'')+'>'+s+'</option>').join('')+'</select></div><div class="field"><label for="grant-days">Access duration</label><select id="grant-days" name="days"><option value="1">1 day</option><option value="7" selected>7 days</option><option value="30">30 days</option></select></div><ul class="list-clean">'+pro.fields.map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul><div class="notice">Only the listed fields are shown. Welfare pain maps require an all-sports physiotherapy grant and check-in consent.</div><div class="dialog-actions"><button type="button" data-close>Cancel</button><button type="submit" class="primary">Grant demo access</button></div></form>',el=>{
     bindClose(el);el.querySelector('form').onsubmit=e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));state.grants[key]={sport:f.sport,until:new Date(Date.now()+Number(f.days)*864e5).toISOString()};audit('Demo grant set',pro.label+' · '+f.sport);save();close();render();toast('Demo access granted.')}
   })}
 function audit(action,detail){state.audit.unshift({action,detail,at:new Date().toISOString()})}
 function healthView(){
   const p=PROS[state.professional],g=activeGrant(state.professional);
   const selector='<div class="form-row"><label for="pro-type" class="muted">Professional type</label><select id="pro-type">'+Object.entries(PROS).map(([k,x])=>'<option value="'+k+'" '+(state.professional===k?'selected':'')+'>'+esc(x.label)+'</option>').join('')+'</select></div>';
   let body='<p class="muted">A guardian can grant access from Privacy. This workspace has no athlete information to show.</p>';
   if(!g)return '<div class="stack"><h1>Professional workspace</h1><p class="muted">Sample data · Access is limited to the guardian’s grant.</p>'+selector+panel('No active grant',body)+'</div>';
   const sports=g.sport==='All sports'?SPORTS:[g.sport];
   const recent=results.filter(r=>sports.includes(r.sport));
   const fieldText={
     'Recent participation':recent.map(r=>esc(r.sport)+' · '+r.minutes+' min · '+fmtDate(r.date,{day:'numeric',month:'short'})).join('<br>'),
     'Current participation restrictions':'Fictional sample: prior coach-entered participation limit; review with the responsible clinician.',
     'Injury and symptom timeline':'No verified clinical record in this demo.',
     'Musculoskeletal function':'No verified assessment entered.',
     'Rehabilitation progress':'No rehabilitation plan entered.',
     'Relevant medical summary':'No verified medical summary provided.',
     'Relevant imaging and test summary':'No imaging or test results provided.',
     'Referral question and prior care':'No referral or prior-care record provided.'
   };
   const r=state.checks.find(check=>Welfare.routing(check).physio);
   return '<div class="stack"><h1>Professional workspace</h1><p class="muted">Fictional data · '+esc(p.purpose)+'</p>'+selector+panel('Authorised athlete','<div class="profile"><div class="avatar">'+initials(state.profile.name)+'</div><div class="profile-details"><h3>'+esc(state.profile.name)+'</h3><p class="muted">'+esc(g.sport)+' · Grant expires '+stamp(g.until)+'</p></div></div>')+p.fields.map(f=>panel(f,'<p class="muted">'+(fieldText[f]||'No data available.')+'</p>')).join('')+(state.professional==='physio'?panel('Shared welfare pain map &amp; trend',g.sport!=='All sports'?'<p class="muted">Welfare records can span several sports. A specific-sport grant does not include them.</p>':r?'<p class="muted">'+stamp(r.at)+' · Consent granted in check-in</p>'+zoneSummary(r):'<p class="muted">No consented pain-map record available.</p>'):'')+'<div class="notice">No private mood or note text is shown. This is a demo view, not a medical record or diagnosis.</div></div>';
 }
 function safeguarding(){
   const requests=state.checks.filter(r=>Welfare.routing(r).privateRequest);
   return '<div class="stack"><h1>Private support</h1><p class="muted">Simulated safeguarding inbox. Only check-ins intentionally marked for private support appear here. No actual messages are sent.</p>'+panel('Support requests',requests.length?requests.map(r=>'<div class="history-row"><div class="row-main"><strong>Private support request · '+esc(state.profile.name)+'</strong><small>'+stamp(r.at)+' · Awaiting simulated review</small>'+(r.answers.notes?'<p style="margin-top:7px">'+esc(r.answers.notes)+'</p>':'')+'</div></div>').join(''):'<p class="muted">No fictional support requests.</p>')+'<div class="notice">This prototype is not monitored. In a real deployment, escalation must route to the designated safeguarding lead or clinician under an approved local policy.</div></div>';
 }
 function setupProfile(){const p=state.profile;dialog('<h2 id="dialog-title">Set up athlete</h2><p class="muted">Use fictional information only.</p><form id="profile-form" class="stack" style="margin-top:12px"><div class="field"><label for="pname">Demo display name</label><input id="pname" name="name" maxlength="60" required value="'+esc(p.name)+'"></div><div class="field"><label for="age-track">Age track</label><select id="age-track" name="age">'+['7–10','11–13','14+'].map(v=>'<option '+(p.age===v?'selected':'')+'>'+v+'</option>').join('')+'</select></div><div class="field"><label for="team-group">Team group</label><input id="team-group" name="group" maxlength="16" required value="'+esc(p.group)+'"></div><fieldset class="q-group"><legend>Sports</legend>'+SPORTS.map(s=>'<label class="person-row"><span class="row-main">'+s+'</span><input type="checkbox" name="sports" value="'+s+'" '+(p.sports.includes(s)?'checked':'')+'></label>').join('')+'</fieldset><p class="error" id="profile-error"></p><div class="dialog-actions"><button type="button" data-close>Cancel</button><button class="primary" type="submit">Save demo profile</button></div></form>',el=>{
   bindClose(el);el.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),sports=f.getAll('sports');if(!sports.length||!String(f.get('name')).trim()||!String(f.get('group')).trim()){el.querySelector('#profile-error').textContent='Enter a name and group and at least one sport.';return}state.profile={name:String(f.get('name')).trim(),group:String(f.get('group')).trim(),age:f.get('age'),sports};save();close();render();}
 })}
 function bindClose(el){el.querySelectorAll('[data-close]').forEach(b=>b.onclick=close)}
 function chooseRole(){dialog('<h2 id="dialog-title">Select your role</h2><p class="muted">Choose a view to explore with sample data. This does not sign you in.</p>'+Object.entries(roles).map(([k,r])=>'<button class="dialog-option" data-role="'+k+'" aria-pressed="'+(state.role===k)+'"><strong>'+r[1]+'</strong><small>'+r[2]+'</small></button>').join('')+'<div class="dialog-actions"><button data-close>Close</button></div>',el=>{bindClose(el);el.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>{state.role=b.dataset.role;state.filter='All';save();close();go('overview')})})}
 function showClub(s){const c=CLUBS[s];dialog('<h2 id="dialog-title">'+c.name+'</h2>'+tag(s)+'<dl class="details"><dt>Team</dt><dd>'+esc(c.team)+'</dd><dt>Home venue</dt><dd>'+esc(c.venue)+'</dd><dt>Training</dt><dd>'+esc(c.training)+'</dd><dt>Coach</dt><dd>'+esc(c.coach)+'</dd></dl><div class="dialog-actions"><button data-close>Close</button></div>',bindClose)}
 function fixtureDetail(f){dialog('<h2 id="dialog-title">'+esc(f.title)+'</h2>'+tag(f.sport)+'<dl class="details"><dt>Date</dt><dd>'+fmtDate(f.date,{weekday:'long',day:'numeric',month:'long'})+'</dd><dt>Time</dt><dd>'+esc(f.time)+'</dd><dt>Venue</dt><dd>'+esc(f.venue)+'</dd><dt>Duration</dt><dd>'+f.duration+' min</dd></dl><div class="dialog-actions"><button data-close>Close</button></div>',bindClose)}
 function resultDetail(r){dialog('<h2 id="dialog-title">'+esc(r.title)+'</h2>'+tag(r.sport)+'<div class="big-number">'+esc(r.score)+'</div><dl class="details"><dt>Fixture</dt><dd>'+esc(r.kind)+'</dd><dt>Date</dt><dd>'+fmtDate(r.date,{day:'numeric',month:'long'})+'</dd><dt>Sample minutes</dt><dd>'+r.minutes+' / '+r.match+'</dd></dl><div class="dialog-actions"><button data-close>Close</button></div>',bindClose)}
 function startWelfare(){Welfare.open({dialog,close,history:()=>state.checks,name:()=>state.profile.name.split(' ')[0]||'athlete',calendarToday:()=>fixtures.filter(f=>f.date===dateOf(0)&&state.profile.sports.includes(f.sport)),save:r=>{state.checks.unshift(r);save();render()},finish:()=>{go('welfare');toast(storageAvailable?'Check-in saved on this device.':'Check-in saved for this visit only.')}})}
 function render(){
    const valid=navFor();if(!valid.includes(view))view='overview';
    $('role-picker').textContent=roles[state.role][0];$('page-title').textContent=labels[view]||'Home';
    $('nav').innerHTML=valid.map(v=>'<a href="'+(v==='play'?'play.html':'#'+v)+'" data-go="'+v+'" class="'+(view===v?'active':'')+'" '+(view===v?'aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">'+icon[v]+'</span><span>'+labels[v]+'</span></a>').join('');
    const pages={overview:home,calendar,results:resultsView,playing,welfare,privacy,squad,rotation,report:clubReport,inbox:safeguarding};
    $('main').innerHTML=(!storageAvailable?'<div class="notice" style="margin-bottom:12px">Browser storage is unavailable; changes last only for this visit.</div>':'')+(pages[view]||home)();
    bindMain();
 }
 function bindMain(){
   const m=$('main');
   m.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>{
     switch(b.dataset.action){
       case 'checkin':startWelfare();break;
       case 'setup':setupProfile();break;
       case 'rotation':{const inputs=[...m.querySelectorAll('[data-rotation]')];if(inputs.some(i=>!i.checkValidity())){inputs.find(i=>!i.checkValidity()).reportValidity();return}inputs.forEach(i=>state.rotation[i.dataset.rotation]=Number(i.value));save();render();toast('Sample rotation generated.');break}
       case 'reset':dialog('<h2 id="dialog-title">Reset fictional demo?</h2><p>This clears only the local Levelled workspace demo records and privacy history on this browser.</p><div class="dialog-actions"><button data-close>Cancel</button><button class="primary" data-confirm-reset>Reset demo</button></div>',el=>{bindClose(el);el.querySelector('[data-confirm-reset]').onclick=()=>{state=defaults();save();close();go('overview');toast('Demo reset.')}});break;
     }
   });
   m.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{state.filter=b.dataset.filter;render()});
   m.querySelectorAll('[data-club]').forEach(b=>b.onclick=()=>showClub(b.dataset.club));
   m.querySelectorAll('[data-fixture]').forEach(b=>b.onclick=()=>{const f=fixtures.find(x=>x.id===b.dataset.fixture);if(f)fixtureDetail(f)});
   m.querySelectorAll('[data-result]').forEach(b=>b.onclick=()=>{const r=results.find(x=>x.id===b.dataset.result);if(r)resultDetail(r)});
   m.querySelectorAll('[data-check]').forEach(b=>b.onclick=()=>{const r=state.checks.find(x=>x.id===b.dataset.check);if(r)checkDetail(r)});
   m.querySelectorAll('[data-grant]').forEach(b=>b.onclick=()=>{if(state.role==='guardian')setupGrant(b.dataset.grant)});
   m.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=()=>{if(state.role!=='guardian')return;const key=b.dataset.revoke;delete state.grants[key];audit('Demo grant revoked',PROS[key].label);save();render();toast('Demo access revoked.')});
   m.querySelectorAll('[data-availability]').forEach(i=>i.onchange=()=>{let a=state.unavailable[state.sport]||[];state.unavailable[state.sport]=i.checked?a.filter(n=>n!==i.dataset.availability):[...new Set([...a,i.dataset.availability])];save();render()});
   m.querySelector('#sport-picker')?.addEventListener('change',e=>{state.sport=e.target.value;state.filter='All';state.rotation.players=state.sport==='Basketball'?5:state.sport==='Soccer'?7:9;save();render()});
   m.querySelector('#pro-type')?.addEventListener('change',e=>{state.professional=e.target.value;save();render()});
 }
 $('role-picker').onclick=chooseRole;
 document.addEventListener('click',e=>{const a=e.target.closest('a[data-go]');if(a&&a.dataset.go!=='play'){e.preventDefault();go(a.dataset.go)}});
 window.addEventListener('hashchange',()=>{view=location.hash.slice(1)||'overview';if(view==='playing-time')view='playing';state.filter='All';render();window.scrollTo({top:0,behavior:'auto'})});
 view=location.hash.slice(1)||'overview';if(view==='playing-time')view='playing';render();
})();

/* Levelled public sandbox. All data is fictional, local to this browser and never sent to any server. Role views simulate the permissions of the separate authenticated pilot. */
(() => {
 'use strict';
 const KEY='levelled.public-pilot.v1', bands={'7-10':'buddy','11-13':'quick','14-17':'athlete','18+':'athlete'};
 const levels=['Beginner','Intermediate','Advanced','All abilities'];
 const types={massage:'Sports massage therapist',physio:'Physiotherapist',doctor:'Doctor',msk:'Musculoskeletal specialist'};
 const fields={massage:['participation','restrictions'],physio:['participation','restrictions','symptoms','function','rehab'],doctor:['restrictions','symptoms','medical_summary','tests','referral'],msk:['restrictions','symptoms','function','tests','referral','rehab']};
 const copy=x=>JSON.parse(JSON.stringify(x)), id=()=>globalThis.crypto?.randomUUID?.()||'demo-'+Date.now()+'-'+Math.random().toString(36).slice(2), date=(days)=>new Date(Date.now()+days*86400000).toISOString(), now=()=>Math.floor(Date.now()/1000), assert=(test,why)=>{if(!test)throw Error(why)};
 function seed(){
   const d={version:1,accounts:[],players:[],clubs:[],teams:[],fixtures:[],minutes:[],checks:[],grants:[],sessions:[],codes:{},next:10000010};
   const setup=[['Oakfield GAA Demo','GAA','U12 Green',['7-10','11-13','11-13']],['Harbour Soccer Demo','Soccer','U15 Blue',['11-13','14-17','14-17']],['Summit Basketball Demo','Basketball','Development Squad',['14-17','18+','18+']]];
   let n=10000001;
   setup.forEach(([name,sport,team,ages],i)=>{const cid='club'+i,tid='team'+i,coach='coach'+i;
     d.clubs.push({id:cid,name});d.accounts.push({id:'admin'+i,role:'club',name:name+' · Club administrator',login:'K1000000'+(i+1),club:cid,active:true},{id:coach,role:'coach',name:name+' · Coach',login:'C1000000'+(i+1),active:true});
     const t={id:tid,club_id:cid,name:team,sport,coaches:[coach],roster:[]};d.teams.push(t);
     ages.forEach((age,j)=>{const number=String(n++),pid='p'+number,aid='a'+number,p={id:pid,account_id:aid,number,age_band:age,guardians:[]};t.roster.push(pid);d.players.push(p);d.accounts.push({id:aid,role:'player',name:'Player #'+number,login:'P'+number,active:true});
       if(age!=='18+'){const gid='g'+number;p.guardians.push(gid);d.accounts.push({id:gid,role:'guardian',name:'Guardian · Player #'+number,login:'G'+number,active:true})}
     });
     const previous='fixture-past-'+i;d.fixtures.push({id:previous,team_id:tid,title:'Previous match',starts:date(-2),duration:60,result:'3 – 2'},{id:'fixture-next-'+i,team_id:tid,title:'Team training',starts:date(2),duration:60,result:null});
     t.roster.forEach((pid,j)=>d.minutes.push({fixture_id:previous,player_id:pid,minutes:25+j*10}));
     d.sessions.push({id:'session'+i,team_id:tid,kind:'Skills session',title:['Gaelic skills session','Five-a-side football','Open court basketball'][i],level:['Beginner','Intermediate','All abilities'][i],open:true,reserved:0,venue:'Demo club facilities',starts:date(3),duration:60,capacity:12,cancelled:false,bookings:[t.roster[0]]});
   });
   // One athlete participates in two sports, but coaches see only their own teams.
   d.teams[1].roster.push(d.players[1].id);d.minutes.push({fixture_id:'fixture-past-1',player_id:d.players[1].id,minutes:30});
   Object.entries(types).forEach(([professional,name],i)=>d.accounts.push({id:'med-'+professional,role:'medical',professional,name,login:'M1000000'+(i+1),active:true}));
   const p=d.players[1],shared={energy:4,sleep:4,activity:['Soccer'],minutes:45,effort:'Moderate',zones:{},noPain:true,route:'coach-too',notes:'',noteTags:[]};
   d.checks.push({id:'sample-check',player_id:p.id,at:date(-1),track:'quick',answers:shared});
   d.grants.push({id:'sample-consent',player_id:p.id,grantee:'med-physio',grantor:p.guardians[0],fields:['participation','symptoms'],expires:now()+30*86400,revoked:false});
   return d;
 }
 let db=seed(), selected='a10000002', storageAvailable=true;
 try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved?.version===1&&Array.isArray(saved.accounts)&&Array.isArray(saved.players)&&Array.isArray(saved.teams)){db=saved;const previous=localStorage.getItem(KEY+'.role');if(db.accounts.some(a=>a.id===previous))selected=previous}}catch{storageAvailable=false}
 function sync(){try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved?.version===1&&Array.isArray(saved.accounts)&&Array.isArray(saved.players)&&Array.isArray(saved.teams)&&Array.isArray(saved.sessions))db=saved;}catch{storageAvailable=false}}
 function save(){try{localStorage.setItem(KEY,JSON.stringify(db));localStorage.setItem(KEY+'.role',selected)}catch{storageAvailable=false}}
 const account=()=>db.accounts.find(a=>a.id===selected)||db.accounts.find(a=>a.role==='player');
 const player=pid=>{const p=db.players.find(x=>x.id===pid);assert(p,'Player not found');return p};
 const team=tid=>{const t=db.teams.find(x=>x.id===tid);assert(t,'Team not found');return t};
 const club=cid=>db.clubs.find(c=>c.id===cid);const fixture=fid=>{const f=db.fixtures.find(x=>x.id===fid);assert(f,'Fixture not found');return f};
 const session=sid=>{const s=db.sessions.find(x=>x.id===sid);assert(s,'Session not found');return s};
 const family=(a,p)=>(a.role==='player'&&p.account_id===a.id)||(a.role==='guardian'&&p.age_band!=='18+'&&p.guardians.includes(a.id));
 const consent=(a,p)=>family(a,p)&&(p.age_band==='18+'?a.role==='player':a.role==='guardian');
 const coach=(a,t)=>a.role==='coach'&&t.coaches.includes(a.id), manager=(a,t)=>a.role==='club'&&a.club===t.club_id, teamAccess=(a,t)=>coach(a,t)||manager(a,t), rosterAccess=(a,t,p)=>coach(a,t)&&t.roster.includes(p.id);
 const active=g=>!g.revoked&&g.expires>now()&&db.accounts.some(a=>a.id===g.grantor&&consent(a,player(g.player_id)));
 const grants=(a,p)=>db.grants.filter(g=>g.grantee===a.id&&g.player_id===p.id&&active(g));
 const label=p=>'Player #'+p.number, compact=p=>({id:p.id,name:label(p),number:p.number});
 const routing=c=>{const a=c.answers;return {coach:c.track==='athlete'?a.coach===true:a.route==='coach-too',parent:c.track!=='athlete'||a.parentPhysio===true,medical:c.track==='quick'&&['parent-physio','coach-too'].includes(a.route)||c.track==='athlete'&&a.parentPhysio===true}};
 const checks=p=>db.checks.filter(c=>c.player_id===p.id).sort((a,b)=>b.at.localeCompare(a.at));
 const publicAccount=a=>({id:a.id,name:a.name,active:a.active,login:a.login});
 const fixturesFor=p=>db.fixtures.filter(f=>team(f.team_id).roster.includes(p.id)||db.minutes.some(m=>m.fixture_id===f.id&&m.player_id===p.id)).sort((a,b)=>a.starts.localeCompare(b.starts)).map(f=>({...f,team:team(f.team_id).name,sport:team(f.team_id).sport,minutes:db.minutes.find(m=>m.fixture_id===f.id&&m.player_id===p.id)?.minutes??null}));
 const isOpen=s=>s.open===true||/^session[0-2]$/.test(s.id);
 const used=s=>s.bookings.length+(s.reserved||0);
 const canBook=(s,p)=>!!p&&(isOpen(s)||team(s.team_id).roster.includes(p.id)||s.bookings.includes(p.id));
 const sessionView=(s,p,a)=>{const t=team(s.team_id),mine=teamAccess(a,t);return {id:s.id,team_id:t.id,team:t.name,club:club(t.club_id).name,sport:t.sport,kind:s.kind,title:s.title||s.kind,level:s.level||'All abilities',open:isOpen(s),venue:s.venue,starts:s.starts,duration:s.duration,capacity:s.capacity,cancelled:s.cancelled,booked:used(s),joined:!!p&&s.bookings.includes(p.id),can_book:canBook(s,p),owned:mine,...(coach(a,t)?{players:s.bookings.filter(pid=>t.roster.includes(pid)).map(pid=>({number:player(pid).number}))}:{})}};
 const playFor=(t,p,a)=>db.sessions.filter(s=>s.team_id===t.id).sort((a,b)=>a.starts.localeCompare(b.starts)).map(s=>sessionView(s,p,a));
 const familySessions=(p,a)=>db.sessions.filter(s=>canBook(s,p)).sort((a,b)=>a.starts.localeCompare(b.starts)).map(s=>sessionView(s,p,a));
 function catalogue(a){const players=db.players.filter(p=>family(a,p)).map(compact),p=players.find(p=>p.id===readPlayer())||players[0];return {account:{name:a.name,role:a.role},players,player_id:p?.id||null,teams:db.teams.filter(t=>teamAccess(a,t)).map(t=>({id:t.id,name:t.name,sport:t.sport,club:club(t.club_id).name})),sessions:a.role==='medical'?[]:db.sessions.filter(s=>isOpen(s)||teamAccess(a,team(s.team_id))||canBook(s,p)).map(s=>sessionView(s,p,a))};}
 function readPlayer(){try{return localStorage.getItem(KEY+'.player')||null}catch{return null}}
 function choosePlayer(pid){try{if(pid)localStorage.setItem(KEY+'.player',pid);else localStorage.removeItem(KEY+'.player')}catch{}}

 function workspace(a){const out={account:{name:a.name,role:a.role,professional:a.professional},csrf:'demo',players:[],teams:[]};
   if(['player','guardian'].includes(a.role))out.players=db.players.filter(p=>family(a,p)).map(p=>({...compact(p),age_band:p.age_band,track:bands[p.age_band],can_consent:consent(a,p)}));
   if(a.role==='medical')out.players=db.players.filter(p=>grants(a,p).length).map(compact);
   if(a.role==='club')out.clubs=db.clubs.filter(c=>c.id===a.club);
   if(['coach','club'].includes(a.role)){out.teams=db.teams.filter(t=>teamAccess(a,t)).map(t=>{const f=db.fixtures.filter(f=>f.team_id===t.id).sort((a,b)=>a.starts.localeCompare(b.starts));const result={id:t.id,club_id:t.club_id,club:club(t.club_id).name,name:t.name,sport:t.sport,coaches:t.coaches.map(id=>publicAccount(db.accounts.find(a=>a.id===id))),fixtures:f,roster_count:t.roster.length,play:playFor(t,null,a)};
     if(a.role==='coach')result.players=t.roster.map(pid=>{const p=player(pid),c=checks(p)[0];return {...compact(p),age_band:p.age_band,account_id:p.account_id,active:true,guardians:p.guardians.map(id=>publicAccount(db.accounts.find(a=>a.id===id))),participation:c&&routing(c).coach?'Check-in shared':'Not shared',minutes:db.minutes.filter(m=>m.player_id===pid&&f.some(x=>x.id===m.fixture_id))}});
     else result.minutes_total=db.minutes.filter(m=>f.some(x=>x.id===m.fixture_id)).reduce((sum,m)=>sum+m.minutes,0);return result})}return out;
 }
 function detail(a,p){if(a.role==='medical'){const gs=grants(a,p);assert(gs.length,'No active consent');const allowed=[...new Set(gs.flatMap(g=>g.fields))].filter(f=>fields[a.professional].includes(f));const medical={};allowed.forEach(f=>{medical[f]=f==='participation'?fixturesFor(p).map(({starts,sport,duration,minutes})=>({starts,sport,duration,minutes})):f==='symptoms'?checks(p).filter(c=>routing(c).medical).map(c=>({at:c.at,body_map:c.answers.zones||{}})):[]});return {...compact(p),medical}}
   assert(family(a,p),'No access to this player');const records=checks(p).map(c=>{const v=copy(c);if(a.role==='guardian'){if(!routing(c).parent){delete v.answers.zones;delete v.answers.noPain}delete v.answers.support;if(v.answers.route==='private')delete v.answers.noteTags}return v});
   const out={...compact(p),age_band:p.age_band,track:bands[p.age_band],fixtures:fixturesFor(p),checks:records,can_consent:consent(a,p),play:familySessions(p,a)};
   if(out.can_consent)out.grants=db.grants.filter(g=>g.player_id===p.id).map(g=>{const m=db.accounts.find(a=>a.id===g.grantee);return {id:g.id,professional:m.name,type:m.professional,fields:g.fields,expires:g.expires,active:active(g)}});return out;
 }
 const number=()=>String(db.next++), addAccount=(role,extra={})=>{const n=number(), a={id:id(),role,name:role==='coach'?'Coach #'+n:role==='guardian'?'Guardian #'+n:'Player #'+n,login:({coach:'C',guardian:'G',player:'P'}[role]||'D')+n,active:true,...extra};db.accounts.push(a);return a};
 const issue=(kind,data)=>{const token='DEMO-'+id();db.codes[token]={kind,...data,expires:now()+172800};return token};
 const redeem=(token,kind)=>{const c=db.codes[token];assert(c&&c.kind===kind&&c.expires>now(),'Invalid or expired demo code');return c};
 const result=(v={ok:true})=>{save();return copy(v)};
 function createChild(guardian,band){
   assert(guardian.role==='guardian'&&['7-10','11-13','14-17'].includes(band),'Only a parent or guardian may create a child profile; choose a child age group.');
   const x=addAccount('player'),p={id:id(),account_id:x.id,number:x.login.slice(1),age_band:band,guardians:[guardian.id]};
   db.players.push(p);return {id:p.id,account_id:x.id,number:p.number,login:x.login};
 }
 function register(d){
   assert(['guardian','coach','club','medical'].includes(d.role),'Choose parent/guardian, coach, club or medical professional. Children register through their parent or guardian.');
   let a,child=null;
   if(d.role==='guardian'){
     assert(['7-10','11-13','14-17'].includes(d.age_band),'Choose a child age group.');
     a=addAccount('guardian');child=createChild(a,d.age_band);
   }else if(d.role==='coach'){a=addAccount('coach');}
   else if(d.role==='club'){
     const n=number(),cid=id(),name='Demo Club #'+n;
     db.clubs.push({id:cid,name});a=addAccount('club',{club:cid,name:name+' · Club administrator',login:'K'+n});
   }else{
     assert(Object.hasOwn(types,d.professional),'Choose a medical specialty.');
     const n=number();a=addAccount('medical',{professional:d.professional,name:types[d.professional]+' #'+n,login:'M'+n});
   }
   return result({account_id:a.id,login:a.login,child});
 }
 const range=(v,lo,hi)=>Number.isInteger(v)&&v>=lo&&v<=hi;
 function request(path,method='GET',d={}){sync();const a=account();let match;
   if(method==='GET'){if(path==='/api/workspace')return copy(workspace(a));if(path==='/api/play/catalogue')return copy(catalogue(a));match=path.match(/^\/api\/players\/([^/]+)$/);if(match)return copy(detail(a,player(decodeURIComponent(match[1]))));throw Error('Unknown demo view')}
   if(method==='POST'&&path==='/api/demo/register')return register(d);
   if(method==='POST'&&path==='/api/demo/children'){assert(a.role==='guardian','Only a parent or guardian may create a child profile.');const child=createChild(a,d.age_band);return result({...child,invitation:issue('account',{account:child.account_id})})}
   match=path.match(/^\/api\/players\/([^/]+)\/checkins$/);if(match){const p=player(decodeURIComponent(match[1]));assert(a.role==='player'&&p.account_id===a.id,'Only the player may submit a check-in');assert(d.track===bands[p.age_band]&&d.answers&&typeof d.answers==='object'&&!d.answers.notes,'Use structured fictional answers only');const v={id:id(),at:date(0),player_id:p.id,track:d.track,answers:copy(d.answers)};db.checks.unshift(v);return result({id:v.id,at:v.at})}
   if(path==='/api/grants'){const p=player(d.player_id),m=db.accounts.find(x=>x.role==='medical'&&x.login.toLowerCase()===String(d.professional_email).toLowerCase());assert(consent(a,p),'Consent must come from the guardian or adult player');assert(m&&Array.isArray(d.fields)&&d.fields.length&&d.fields.every(f=>fields[m.professional].includes(f))&&range(d.days,1,90),'Choose a demo professional and permitted categories');const g={id:id(),player_id:p.id,grantee:m.id,grantor:a.id,fields:[...new Set(d.fields)],expires:now()+d.days*86400,revoked:false};db.grants.push(g);return result({id:g.id})}
   match=path.match(/^\/api\/grants\/([^/]+)\/revoke$/);if(match){const g=db.grants.find(x=>x.id===decodeURIComponent(match[1]));assert(g&&consent(a,player(g.player_id)),'No permission to revoke');g.revoked=true;return result()}
   if(path==='/api/pilot/teams'){assert(a.role==='club'&&a.club===d.club_id,'Club access denied');assert(['GAA','Soccer','Basketball'].includes(d.sport)&&String(d.name).trim()&&String(d.name).length<=80,'Choose sport and fictional team label');const t={id:id(),club_id:d.club_id,sport:d.sport,name:d.name.trim(),coaches:[],roster:[]};db.teams.push(t);return result({id:t.id})}
   if(path==='/api/pilot/coaches'){const t=team(d.team_id);assert(manager(a,t),'Club team access denied');const x=d.coach_code?db.accounts.find(x=>x.role==='coach'&&x.login.toLowerCase()===String(d.coach_code).trim().toLowerCase()):addAccount('coach');assert(x,'Registered coach code not found');if(!t.coaches.includes(x.id))t.coaches.push(x.id);return d.coach_code?result({ok:true}):result({login:x.login,name:x.name,invitation:issue('account',{account:x.id})})}
   if(path==='/api/pilot/coach-assignments'){const t=team(d.team_id);assert(manager(a,t)&&db.teams.some(x=>x.club_id===t.club_id&&x.coaches.includes(d.coach_id)),'Coach is not in this club');if(!t.coaches.includes(d.coach_id))t.coaches.push(d.coach_id);return result()}
   if(path==='/api/pilot/players')throw Error('Only a parent or guardian may create a child profile. Ask them for a team join code.');
   if(path==='/api/pilot/guardians'||path==='/api/pilot/guardian-links'){const t=team(d.team_id),p=player(d.player_id);assert(rosterAccess(a,t,p)&&p.age_band!=='18+'&&d.relationship_confirmed,'Check the fictional guardian relationship');if(path.endsWith('guardian-links')){const g=db.accounts.find(x=>x.role==='guardian'&&x.login.toLowerCase()===String(d.guardian_code).toLowerCase());assert(g,'Guardian code not found');return result({login:g.login,number:p.number,invitation:issue('guardian',{guardian:g.id,player:p.id,issuer:a.id}),link:true})}throw Error('The parent or guardian must register themselves first. Use Link existing guardian with their demo code.')}
   if(path==='/api/pilot/accept-guardian-link'){const c=redeem(d.token,'guardian'),p=player(c.player);assert(a.role==='guardian'&&c.guardian===a.id&&p.age_band!=='18+'&&db.teams.some(t=>t.coaches.includes(c.issuer)&&t.roster.includes(p.id)),'This link is not for the selected guardian');if(!p.guardians.includes(a.id))p.guardians.push(a.id);delete db.codes[d.token];return result()}
   if(path==='/api/pilot/enrollment-code'){const p=player(d.player_id);assert(consent(a,p),'Only the guardian or adult player may authorise another team');return result({number:p.number,invitation:issue('enrollment',{player:p.id,issuer:a.id})})}
   if(path==='/api/pilot/enrollments'){const t=team(d.team_id),c=redeem(d.token,'enrollment'),p=player(c.player);assert(coach(a,t)&&db.accounts.some(x=>x.id===c.issuer&&consent(x,p)),'Team or permission not available');if(!t.roster.includes(p.id))t.roster.push(p.id);delete db.codes[d.token];return result({number:p.number})}
   if(path==='/api/pilot/remove-roster'){const t=team(d.team_id),p=player(d.player_id);assert(rosterAccess(a,t,p),'Team access denied');t.roster=t.roster.filter(x=>x!==p.id);db.sessions.filter(s=>s.team_id===t.id).forEach(s=>s.bookings=s.bookings.filter(x=>x!==p.id));return result()}
   if(path==='/api/pilot/reissue')throw Error('Demo accounts are directly selectable. No activation is needed.');
   if(path==='/api/fixtures'){const t=team(d.team_id);assert(teamAccess(a,t)&&range(d.duration,1,240)&&String(d.title).trim()&&Number.isFinite(Date.parse(d.starts)),'Choose a valid fictional fixture');const f={id:id(),team_id:t.id,title:String(d.title).trim().slice(0,120),starts:new Date(d.starts).toISOString(),duration:d.duration,result:null};db.fixtures.push(f);return result({id:f.id})}
   if(path==='/api/minutes'){const f=fixture(d.fixture_id),t=team(f.team_id),p=player(d.player_id);assert(rosterAccess(a,t,p)&&range(d.minutes,0,f.duration),'Choose valid minutes for a player in this team');const m=db.minutes.find(m=>m.fixture_id===f.id&&m.player_id===p.id);if(m)m.minutes=d.minutes;else db.minutes.push({fixture_id:f.id,player_id:p.id,minutes:d.minutes});return result()}
   if(path==='/api/pilot/results'){const f=fixture(d.fixture_id);assert(teamAccess(a,team(f.team_id))&&range(d.home_score,0,999)&&range(d.away_score,0,999),'Choose valid scores');f.result=d.home_score+' – '+d.away_score;return result()}
   if(path==='/api/play/sessions'){const t=team(d.team_id);assert(teamAccess(a,t)&&['Open training','Social game','Skills session'].includes(d.kind)&&String(d.venue).trim()&&Date.parse(d.starts)>Date.now()&&range(d.duration,15,240)&&range(d.capacity,2,100),'Enter valid fictional session details');const reserved=d.reserved===undefined?0:d.reserved;assert(range(reserved,0,d.capacity),'Confirmed spots cannot exceed capacity');const level=d.level||'All abilities';assert(levels.includes(level),'Choose a valid level');const s={id:id(),team_id:t.id,kind:d.kind,title:String(d.title||d.kind).trim().slice(0,60)||d.kind,level,open:d.open===true,reserved,venue:String(d.venue).trim().slice(0,100),starts:new Date(d.starts).toISOString(),duration:d.duration,capacity:d.capacity,cancelled:false,bookings:[]};db.sessions.push(s);return result({id:s.id})}
   if(path==='/api/play/cancel'){const s=session(d.session_id);assert(teamAccess(a,team(s.team_id)),'Team access denied');s.cancelled=true;return result()}
   if(path==='/api/play/book'||path==='/api/play/leave'){const s=session(d.session_id),p=player(d.player_id);assert(family(a,p)&&canBook(s,p),'Session not available for this player');if(path.endsWith('leave'))s.bookings=s.bookings.filter(x=>x!==p.id);else {assert(!s.cancelled&&Date.parse(s.starts)>Date.now(),'Session closed');if(!s.bookings.includes(p.id)){assert(used(s)<s.capacity,'This session is full');s.bookings.push(p.id)}}return result()}
   throw Error('This action is not available in the public demo.');
 }
 function accounts(){sync();return db.accounts.map(a=>{let location='';if(a.role==='club')location=club(a.club).name;else if(a.role==='coach')location=db.teams.filter(t=>t.coaches.includes(a.id)).map(t=>club(t.club_id).name+' · '+t.name).join(' / ');else if(a.role==='player'){const p=db.players.find(p=>p.account_id===a.id);location=p.age_band+' · '+db.teams.filter(t=>t.roster.includes(p.id)).map(t=>t.sport).join(', ')}else if(a.role==='guardian'){location=db.players.filter(p=>p.guardians.includes(a.id)&&p.age_band!=='18+').map(p=>label(p)).join(', ')}else location='Desktop demo';return {id:a.id,role:a.role,name:a.name,login:a.login,professional:a.professional,location}})}
 globalThis.LevelledDemo={request,accounts,current:()=>account().id,select:aid=>{sync();assert(db.accounts.some(a=>a.id===aid),'Unknown demo account');selected=aid;save()},reset:()=>{db=seed();selected='a10000002';choosePlayer(null);save()},selectedPlayer:readPlayer,selectPlayer:choosePlayer,storageKey:KEY,storageAvailable:()=>storageAvailable};
})();


const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const storage=new Map(),storageAPI={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
function tab(){const ctx={console,crypto:require('node:crypto').webcrypto,localStorage:storageAPI};vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/demo-api.js','utf8'),ctx);return ctx.LevelledDemo;}
const workspace=tab(),play=tab();
const req=(d,path,data)=>d.request(path,data?'POST':'GET',data),select=(d,a)=>d.select(a);
const detail=(d,p)=>req(d,'/api/players/'+p),cat=d=>req(d,'/api/play/catalogue'),work=d=>req(d,'/api/workspace');
const find=(d,id)=>cat(d).sessions.find(s=>s.id===id);
const save=(d,args)=>req(d,'/api/play/sessions',{team_id:'team1',kind:'Social game',title:'Connected open game',level:'Beginner',venue:'Fictional venue',duration:60,capacity:3,starts:new Date(Date.now()+86400000).toISOString(),...args});
select(workspace,'coach1');const open=save(workspace,{reserved:1,open:true});
select(play,'a10000001');play.selectPlayer('p10000001');assert.equal(find(play,open.id).booked,1);
req(play,'/api/play/book',{session_id:open.id,player_id:'p10000001'});
assert.equal(find(play,open.id).booked,2);
assert.equal(detail(play,'p10000001').play.find(s=>s.id===open.id).joined,true);
assert.throws(()=>req(play,'/api/play/book',{session_id:open.id,player_id:'p10000002'}),/not available/);
assert.throws(()=>detail(play,'p10000002'),/No access/);
assert.equal(work(workspace).teams[0].play.find(s=>s.id===open.id).booked,2);
assert.equal(find(workspace,open.id).players.length,0); // guest roster identity not exposed
select(play,'g10000001');assert.equal(detail(play,'p10000001').play.find(s=>s.id===open.id).joined,true);
select(play,'a10000002');play.selectPlayer('p10000002');req(play,'/api/play/book',{session_id:open.id,player_id:'p10000002'});assert.equal(find(play,open.id).booked,3);
select(play,'a10000003');play.selectPlayer('p10000003');assert.throws(()=>req(play,'/api/play/book',{session_id:open.id,player_id:'p10000003'}),/full/);
assert.throws(()=>req(play,'/api/play/cancel',{session_id:open.id}),/Team access denied/);
const priv=save(workspace,{open:false,title:'Private team practice'});assert(!find(play,priv.id));assert.throws(()=>req(play,'/api/play/book',{session_id:priv.id,player_id:'p10000003'}),/not available/);
req(workspace,'/api/play/cancel',{session_id:open.id});
select(play,'g10000001');assert.equal(detail(play,'p10000001').play.find(s=>s.id===open.id).cancelled,true);
select(play,'admin1');assert.equal(find(play,open.id).booked,3);assert.equal(find(play,open.id).players,undefined);
select(play,'med-doctor');assert.equal(cat(play).sessions.length,0);
workspace.reset();assert.equal(cat(play).sessions.length,0);select(play,'a10000002');assert(!find(play,open.id));assert.equal(work(play).players[0].number,'10000002');
console.log('PASS: cross-tab data, open and team-only sessions, full capacity, numbered player/guardian permissions, club aggregates, coach roster-only identities, medical isolation, cancellation and reset.');

// Navigation must update the view even where browser history is unavailable.
for(const restricted of [true,false]){
 const source=fs.readFileSync(__dirname+'/demo-nav.js','utf8'),back={},forward={},visits=[];
 let stack=[],at=0,listener;
 const history={
   get state(){return restricted?null:stack[at]},
   replaceState(s){if(!restricted)stack[at]=s},
   pushState(s){if(!restricted){stack=stack.slice(0,at+1);stack.push(s);at++}},
   go(n){if(!restricted){at+=n;listener({state:stack[at]})}}
 };
 const window={addEventListener:(name,fn)=>{if(name==='popstate')listener=fn}};
 const ctx={window,history,location:{pathname:'/',search:''}};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 const r=v=>({view:v,account:'demo',player:null});
 const nav=window.DemoNav({scope:'workspace',initial:r('home'),apply:v=>{visits.push(v.view);nav.replace(v)},back,forward});
 nav.start();nav.go(r('schedule'));nav.go(r('welfare'));assert.equal(visits.at(-1),'welfare');back.onclick();assert.equal(visits.at(-1),'schedule');forward.onclick();assert.equal(visits.at(-1),'welfare');back.onclick();nav.go(r('play'));assert.equal(forward.disabled,true);
 if(!restricted){history.go(-1);assert.equal(visits.at(-1),'schedule')}
}
console.log('PASS: Back, Forward, branch navigation and native history; works where native history is unavailable.');

// Exercise the actual Play page's click handler, not just its data functions.
{
 const D=tab(),els=new Map(),handler={},doc={
  getElementById(id){if(!els.has(id))els.set(id,{id,value:id==='levelFilter'?'All':'',textContent:'',innerHTML:'',hidden:false,setAttribute(){},addEventListener(n,f){handler[id+':'+n]=f}});return els.get(id)},
  querySelectorAll(){return []}
 };
 D.select('a10000002');D.selectPlayer('p10000002');
 const route={};const window={addEventListener(){}};
 const ctx={LevelledDemo:D,document:doc,window,location:{hash:''},DemoNav:({initial,apply})=>({start(){apply(initial)},replace(r){Object.assign(route,r)}})};
 vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/demo-play.js','utf8'),ctx);
 const session=cat(D).sessions.find(s=>!s.joined&&!s.cancelled&&s.can_book);
 const click=action=>handler['cards:click']({target:{closest:()=>({dataset:{id:session.id,action}})}});
 click('join');assert.equal(find(D,session.id).joined,true);assert.match(els.get('status').textContent,/Booked/);
 assert.equal(detail(D,'p10000002').play.find(s=>s.id===session.id).joined,true);
 click('leave');assert.equal(find(D,session.id).joined,false);assert.match(els.get('status').textContent,/removed/);
}
console.log('PASS: actual Play button handler books and leaves sessions through shared API.');

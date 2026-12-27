/* Age-appropriate welfare check-in. Fictional data only; no medical decisions,
 * external messaging or real access controls are provided by this static demo. */
(() => {
  'use strict';
  const TRACKS = {
    buddy: {name:'The Buddy Check', age:'Ages 7–10', time:'30–40 seconds', titles:['Energy & Sleep','What Did You Do Today?','Body Check','Fun & Feelings','Confirmation']},
    quick: {name:'The Quick Pulse', age:'Ages 11–13', time:'40–45 seconds', titles:['Body Battery & Sleep',"Today's Load",'Body Map','Headspace & Enjoyment','Optional Note & Privacy Routing']},
    athlete: {name:'The Athlete Pulse', age:'Ages 14+', time:'35–45 seconds', titles:['Readiness Sliders','Session Load & School Stress','Pain & Competence','Context Note & Consent']}
  };
  const ZONES = ['Head','Shoulders','Arms','Tummy','Back','Hips','Knees','Legs','Feet/Ankles'];
  const ESC = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const opt=(value,label,emoji='',sub='')=>({value,label,emoji,sub});
  const plain = labels => labels.map(x=>opt(x,x));
  const arr = x => Array.isArray(x)?x:[];
  let ctx, track, step, data, voice=false, side='front', editZone=null, error='';
  function group(key,prompt,options,layout='',multi=false) {
    return '<fieldset class="q-group"><legend>'+ESC(prompt)+'</legend><div class="choice-grid '+layout+'">'+options.map(o=>{
      const selected=multi?arr(data[key]).includes(o.value):data[key]===o.value;
      return '<button type="button" class="choice" data-choice="'+ESC(key)+'" data-value="'+ESC(o.value)+'" data-multi="'+multi+'" aria-pressed="'+selected+'">'+(o.emoji?'<span class="emoji" aria-hidden="true">'+ESC(o.emoji)+'</span>':'')+'<strong>'+ESC(o.label)+'</strong>'+(o.sub?'<small>'+ESC(o.sub)+'</small>':'')+'</button>';
    }).join('')+'</div></fieldset>';
  }
  function chips(key,prompt,options,multi=true) {
    return '<fieldset class="q-group"><legend>'+ESC(prompt)+'</legend><div class="chips">'+options.map(v=>'<button type="button" class="chip" data-choice="'+ESC(key)+'" data-value="'+ESC(v)+'" data-multi="'+multi+'" aria-pressed="'+(multi?arr(data[key]).includes(v):data[key]===v)+'">'+ESC(v)+'</button>').join('')+'</div></fieldset>';
  }
  function range(key,label,min,max,low,high) {
    const n=Number(data[key] ?? Math.ceil((min+max)/2));
    return '<div class="slider-block"><div class="slider-head"><label for="wf-'+key+'">'+ESC(label)+'</label><output id="out-'+key+'" for="wf-'+key+'">'+n+'</output></div><input id="wf-'+key+'" data-range="'+key+'" type="range" min="'+min+'" max="'+max+'" step="1" value="'+n+'" aria-valuetext="'+n+'"><div class="anchors"><span>'+ESC(low)+'</span><span>'+ESC(high)+'</span></div></div>';
  }
  function five(key,prompt,low,high) {
    const faces=['😣','🙁','😐','🙂','😄'];
    return '<fieldset class="q-group"><legend>'+ESC(prompt)+'</legend><div class="choice-grid five">'+faces.map((face,i)=>'<button class="choice" data-choice="'+ESC(key)+'" data-value="'+(i+1)+'" data-multi="false" aria-label="'+ESC(prompt)+': '+(i+1)+' out of 5" aria-pressed="'+(String(data[key])===String(i+1))+'"><span class="emoji" aria-hidden="true">'+face+'</span><strong>'+(i+1)+'</strong></button>').join('')+'</div><div class="anchors"><span>'+ESC(low)+'</span><span>'+ESC(high)+'</span></div></fieldset>';
  }
  function ageBaseline(key) {
    const cutoff=Date.now()-14*864e5;
    const entries=ctx.history().filter(r=>r.track==='athlete'&&Date.parse(r.at)>=cutoff&&Number.isFinite(Number(r.answers?.[key])));
    return entries.length?Math.max(1,Math.min(10,Math.round(entries.reduce((n,r)=>n+Number(r.answers[key]),0)/entries.length))):5;
  }
  function reset(t) {
    track=t; step=0; side='front';editZone=null;error='';
    data={zones:{},noPain:false,activity:[],life:[],notes:'',support:false};
    if(t==='quick') Object.assign(data,{energy:3,sleep:3,fun:3,stress:3,confidence:3,route:'parent-physio',noteTags:[]});
    if(t==='athlete'){
      for(const k of ['sleep','energy','mood','motivation','confidence'])data[k]=ageBaseline(k);
      const old=ctx.history().find(r=>r.track==='athlete');
      Object.assign(data,{coach:old?.answers.coach??true,parentPhysio:old?.answers.parentPhysio??true,sessionRows:ctx.calendarToday().map(s=>({sport:s.sport,title:s.title,duration:s.duration||45,effort:5,confirmed:false})),noteTags:[]});
    }
    if(t==='buddy')data.route='parent-only';
  }
  function open(context) {
    ctx=context; track=null; voice=false;error='';
    const details=Object.entries(TRACKS).map(([k,t])=>'<button class="dialog-option" data-track="'+k+'"><strong>'+t.name+'</strong><small>'+t.age+' · '+t.time+'</small></button>').join('');
    ctx.dialog('<h2 id="dialog-title">Welfare check-in</h2>'+details+'<p class="muted" style="font-size:.87rem;margin-top:12px">Phone demo · Use fictional information. No answers are sent to real people.</p><div class="dialog-actions"><button data-cancel>Cancel</button></div>',bindPicker);
  }
  function bindPicker(el) {
    el.querySelectorAll('[data-track]').forEach(b=>b.onclick=()=>{reset(b.dataset.track);render()});
    el.querySelector('[data-cancel]').onclick=ctx.close;
  }
  function bodyMap() {
    const names=side==='front'?ZONES.filter(z=>z!=='Back'):ZONES.filter(z=>z!=='Tummy');
    const dots={Head:[65,25],Shoulders:[65,67],Arms:[20,110],Tummy:[65,104],Back:[65,104],Hips:[65,143],Knees:[45,190],Legs:[86,209],'Feet/Ankles':[65,249]};
    const selected=Object.keys(data.zones);
    const hotspots=names.map(z=>{const [x,y]=dots[z];return '<button class="body-hotspot" data-zone="'+ESC(z)+'" aria-label="Select '+ESC(z)+'" aria-pressed="'+selected.includes(z)+'" style="--x:'+x/130*100+'%;--y:'+y/275*100+'%"><span aria-hidden="true">'+(selected.includes(z)?'✓':'•')+'</span></button>'}).join('');
    const dotsMarkup=names.map(z=>{
      const [x,y]=dots[z], on=selected.includes(z);
      return '<circle cx="'+x+'" cy="'+y+'" r="'+(on?8:4)+'" fill="'+(on?'#f1cb79':'#75b77c')+'" stroke="#111a13" stroke-width="2"/>';
    }).join('');
    let output='<p class="muted">'+(track==='buddy'?'Tap anywhere that feels owie, tight, or tired.':track==='quick'?'Any sore or painful spots?':'Tap any zone that hurts, or choose No pain.')+'</p>'+
      '<div class="chips" style="margin-top:11px"><button data-side="front" class="chip" aria-pressed="'+(side==='front')+'">Front</button><button data-side="back" class="chip" aria-pressed="'+(side==='back')+'">Back</button></div>'+
      '<div class="body-area"><div class="body-figure"><div class="body-map-image"><svg aria-hidden="true" viewBox="0 0 130 275" xmlns="http://www.w3.org/2000/svg"><g fill="#4a6250" stroke="#859a87" stroke-width="1.5"><circle cx="65" cy="25" r="20"/><path d="M56 44h18l3 13 24 12 16 59-14 6-21-46-1 48 9 44-5 67-19 6-3-63-4-29-9 29-3 63-19-6 2-67 9-44-1-48-21 46-14-6 16-59 24-12z"/><path d="M30 243l-7 12q-5 8 6 8h19l1-17M83 243l10 12q5 8-7 8H67v-17"/></g><path d="M65 52v85" stroke="#91a994" stroke-opacity=".5" stroke-dasharray="4 5"/>'+dotsMarkup+'</svg>'+hotspots+'</div><span style="position:absolute;bottom:7px;left:8px;color:#b9c9b9;font-size:.73rem">'+side.toUpperCase()+'</span></div>'+
      '<div class="body-zones">'+names.map(z=>'<button class="chip" data-zone="'+ESC(z)+'" aria-pressed="'+Boolean(data.zones[z])+'">'+(data.zones[z]?'✓ ':'')+ESC(z)+'</button>').join('')+'</div></div>'+
      '<button class="primary" data-no-pain aria-pressed="'+data.noPain+'" style="width:100%">'+(data.noPain?'✓ ':'')+(track==='buddy'?'All Good!':track==='quick'?'Nothing hurts today':'No pain')+'</button>';
    if(selected.length)output+='<div class="zone-list" style="margin-top:12px">'+selected.map(z=>'<div class="history-row"><div class="row-main"><strong>'+ESC(z)+'</strong><small>'+ESC(Object.values(data.zones[z]).filter(v=>v!==undefined).join(' · ')||'Details needed')+'</small></div><button data-zone="'+ESC(z)+'">Edit</button><button data-remove-zone="'+ESC(z)+'" aria-label="Remove '+ESC(z)+'">×</button></div>').join('')+'</div>';
    if(editZone && data.zones[editZone]){
      const z=data.zones[editZone];
      const choices=(k,label,options)=>'<fieldset class="q-group"><legend>'+ESC(label)+'</legend><div class="chips">'+options.map(v=>'<button class="chip" data-zone-key="'+k+'" data-zone-value="'+ESC(v)+'" aria-pressed="'+(String(z[k])===v)+'">'+ESC(v)+'</button>').join('')+'</div></fieldset>';
      output+='<div class="zone-details"><h3>'+ESC(editZone)+'</h3>';
      if(track==='buddy')output+=choices('type','How does it feel?',['Just tired/tight','Sharp or hurts']);
      if(track==='quick')output+=choices('type','Type',['Sore / heavy','Sharp / nagging'])+choices('level','Level',['Mild','Medium','Bad'])+choices('worse','Is it getting worse?',['Yes','No']);
      if(track==='athlete')output+='<div class="slider-block"><div class="slider-head"><label for="pain-level">Severity (1–10)</label><output id="pain-output">'+(z.severity??5)+'</output></div><input id="pain-level" data-zone-range type="range" min="1" max="10" value="'+(z.severity??5)+'"><div class="anchors"><span>1 · Mild</span><span>10 · Severe</span></div></div>'+choices('type','Type',['Soreness','Tightness','Sharp/joint'])+choices('trend','Trend',['Better','Same','Worse']);
      output+='<button class="primary" data-zone-done style="width:100%">Done with '+ESC(editZone)+'</button></div>';
    }
    return output;
  }
  function buddyContent() {
    switch(step) {
      case 0:return group('battery','How charged is your battery today?',[opt('Full','Full','🔋','Ready to run!'),opt('Half','Half','🔋','A bit sleepy'),opt('Low','Low','🪫','Need a rest')],'three')+group('sleep','🌙 Did you sleep well?',plain(['Great','Okay','Not great']),'three');
      case 1:return group('activity','What kind of play or sport did you do?',plain(['Club / Team','School PE','Just playing','Rest day']),'four',true)+(arr(data.activity).some(v=>v!=='Rest day')?group('duration','How long?',[opt('Short','Short','','< 30 min'),opt('Medium','Medium','','30–60 min'),opt('Long','Long','','60+ min')],'three'):'');
      case 2:return bodyMap();
      case 3:return group('fun','How did sport feel today?',[opt('Super fun','Super fun','😄'),opt('Good','Good','🙂'),opt('Meh','Meh','😐'),opt('Hard / Worried','Hard / Worried','😣')],'four');
      case 4:return '<div class="reward"><b aria-hidden="true">🙌</b><p>Nice job checking in, '+ESC(ctx.name())+'! Your body says thanks for being honest.</p></div><button class="quiet" data-note-toggle style="width:100%">Want to tell a grown-up something?</button>'+
        (data.noteOpen?group('route','Who should know?', [opt('parent-only','Just Mum/Dad'),opt('coach-too','Coach too')],'')+'<label for="wf-note">Optional message</label><textarea id="wf-note" data-note maxlength="500" placeholder="Use a fictional message only.">'+ESC(data.notes)+'</textarea><p class="muted" style="font-size:.8rem;margin-top:7px">Text only in this demo. Coach sees a contact request and summary, not the private message.</p>':'');
    }
  }
  function quickContent() {
    switch(step) {
      case 0:return '<p class="muted">Morning / after-school check — how do you feel right now?</p>'+five('energy','Energy','Wiped out','Good to go')+five('sleep','Sleep quality','Rough night','Slept great');
      case 1:return group('activity','What did you get up to?',plain(['Club training','Match / Comp','School sport / PE','Active play','Rest day']),'',true)+(arr(data.activity).some(x=>x!=='Rest day')?'<div class="field"><label for="wf-mins">Quick minutes</label><input id="wf-mins" type="number" min="1" max="600" data-minutes value="'+ESC(data.minutes??30)+'"></div>'+group('effort','How hard did it feel?',plain(['Easy','Medium','Hard','All-out']),'four'):'');
      case 2:return bodyMap();
      case 3:return '<p class="muted">Quick gut check on today:</p>'+five('fun','Fun / Want to play','Over it','Loved it')+five('stress','Stress / Nerves','Super stressed','Chill')+five('confidence','Confidence','Felt clunky','Felt sharp');
      case 4:return '<p class="muted">Anything the adults should know? (Optional)</p>'+chips('noteTags','Quick notes',['Busy school week','Tired from travel',"Didn't eat enough",'Nothing else'])+'<label for="wf-note">Optional note</label><textarea id="wf-note" data-note maxlength="500" placeholder="Fictional details only">'+ESC(data.notes)+'</textarea>'+group('route','Who can see your information?', [opt('parent-physio','Share with Parent & Physio'),opt('coach-too','Coach can see too'),opt('private','Keep private (Parent/Safeguarding only)')],'')+'<p class="muted" style="font-size:.8rem">Coaches receive only a limited participation summary. A physio must also have an active guardian grant.</p><button class="quiet" data-skip-note style="width:100%;margin-top:10px">Skip optional note</button>';
    }
  }
  function athleteContent() {
    switch(step){
      case 0:return '<p class="muted">Daily check-in · Sliders start at your recent 14-day average, or midpoint if no history.</p>'+range('sleep','Sleep quality',1,10,'1 · Exhausted','10 · Refreshed')+chips('hours','Hours of sleep',['<6','6–7','7–8','8–9','9+'],false)+range('energy','Physical energy / legs',1,10,'1 · Heavy/flat','10 · Fresh')+range('mood','Mood / stress',1,10,'1 · Overwhelmed','10 · Calm & ready')+range('motivation','Motivation',1,10,'1 · Burned out','10 · Locked in');
      case 1:return '<p class="muted">Log today’s load. Confirm or adjust scheduled sample sessions.</p><div class="stack" style="margin-top:10px">'+arr(data.sessionRows).map((s,i)=>'<div class="session-edit"><strong>'+ESC(s.title||'Additional session')+'</strong><div class="field full"><label for="sp-'+i+'">Sport / session</label><select id="sp-'+i+'" data-session="'+i+'" data-prop="sport">'+['GAA','Basketball','Soccer','Other'].map(v=>'<option '+(s.sport===v?'selected':'')+'>'+v+'</option>').join('')+'</select></div><div class="field"><label for="dur-'+i+'">Duration (min)</label><input id="dur-'+i+'" data-session="'+i+'" data-prop="duration" type="number" min="0" max="600" value="'+ESC(s.duration)+'"></div><div class="field"><label for="eff-'+i+'">Effort (0–10)</label><input id="eff-'+i+'" data-session="'+i+'" data-prop="effort" type="number" min="0" max="10" value="'+ESC(s.effort)+'"></div><button data-confirm-session="'+i+'" aria-pressed="'+Boolean(s.confirmed)+'">'+(s.confirmed?'✓ Confirmed':'Confirm')+'</button><button data-remove-session="'+i+'">Remove</button></div>').join('')+'</div><p class="muted" style="font-size:.8rem;margin:10px 0">0 = rest, 10 = max effort</p><div class="chips"><button data-add-session>+ Add session</button><button data-rest aria-pressed="'+Boolean(data.rest)+'">Rest day</button></div>'+chips('life','Life load',['Heavy school/exams','Travel','Late night','Low fueling/appetite','Illness symptoms']);
      case 2:return bodyMap()+range('confidence','How did your skills/movement feel today?',1,10,'1 · Off/frustrated','10 · Dialed in');
      case 3:return '<p class="muted">Optional note (fictional only)</p>'+chips('noteTags','Quick tags',['School stress','Travel','Recovery','Nothing else'])+'<textarea id="wf-note" data-note maxlength="500" aria-label="Optional note" placeholder="Fictional context only">'+ESC(data.notes)+'</textarea><fieldset class="q-group"><legend>Privacy and consent</legend><label class="dialog-option"><span><input type="checkbox" data-consent="coach" '+(data.coach?'checked':'')+'> Coaches see traffic-light status + load flag</span><small>Never raw mood, pain map or note text.</small></label><label class="dialog-option"><span><input type="checkbox" data-consent="parentPhysio" '+(data.parentPhysio?'checked':'')+'> Parent & Physio see pain map + trend</span><small>Physio requires an active guardian grant.</small></label></fieldset><button data-support class="quiet" aria-pressed="'+Boolean(data.support)+'" style="width:100%">'+(data.support?'✓ Private support request selected':'Escalate / Need to talk privately')+'</button><p class="muted" style="font-size:.81rem;margin-top:8px">Demo only: this creates a local fictional safeguarding request, not a notification. If you need support, speak to a trusted person directly.</p>';
    }
  }
  function speak() {
    if(!voice || !('speechSynthesis' in window))return;
    speechSynthesis.cancel();
    const el=document.getElementById('dialog-content');
    const message = el?.querySelector('#wf-questions')?.innerText;
    if(message){const u=new SpeechSynthesisUtterance(TRACKS[track].titles[step]+'. '+message);u.rate=.86;u.lang='en-IE';speechSynthesis.speak(u)}
  }
  function render(focus) {
    const t=TRACKS[track], last=step===t.titles.length-1, content=track==='buddy'?buddyContent():track==='quick'?quickContent():athleteContent();
    ctx.dialog('<div class="dialog-top"><h2 id="dialog-title">'+t.titles[step]+'</h2><button class="dialog-close" aria-label="Close check-in" data-cancel>×</button></div><div class="step-line"><small>'+t.name+' · '+(step+1)+' of '+t.titles.length+'</small>'+(track==='buddy'?'<button class="voice-toggle" data-voice aria-pressed="'+voice+'">Voice readout · '+(voice?'On':'Off')+'</button>':'')+'</div><div class="progress" role="progressbar" aria-label="Check-in progress" aria-valuenow="'+(step+1)+'" aria-valuemin="0" aria-valuemax="'+t.titles.length+'"><span style="width:'+((step+1)/t.titles.length*100)+'%"></span></div><div id="wf-questions">'+content+'</div><p class="error" role="alert">'+ESC(error)+'</p><div class="dialog-actions"><button data-back>Back</button><button class="primary" data-next>'+(last?'Done':'Continue')+'</button></div>',bind);
    if(focus){const el=document.getElementById('dialog-content');Array.from(el.querySelectorAll('button')).find(b=>focus(b))?.focus()}
  }
  function bind(el) {
    el.querySelector('[data-cancel]').onclick=()=>{if('speechSynthesis' in window)speechSynthesis.cancel();ctx.close()};
    el.querySelector('[data-back]').onclick=()=>{if(step===0){open(ctx);return}step--;error='';editZone=null;render();speak()};
    el.querySelector('[data-next]').onclick=()=>{
      const msg=validate();
      if(msg){error=msg;render();return}
      error='';editZone=null;
      if(step===TRACKS[track].titles.length-1){submit();return}
      step++;render();speak();
    };
    el.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{
      const k=b.dataset.choice,v=b.dataset.value;
      if(b.dataset.multi==='true'){
        let a=arr(data[k]);
        if(a.includes(v))a=a.filter(x=>x!==v);
        else if(v==='Rest day'||v==='Nothing else')a=[v];
        else a=[...a.filter(x=>x!=='Rest day'&&x!=='Nothing else'),v];
        data[k]=a;
        if(k==='activity'&&track==='quick'&&a.some(x=>x!=='Rest day')&&data.minutes===undefined)data.minutes=30;
      }else data[k]=v;
      error='';render(n=>n.dataset.choice===k&&n.dataset.value===v);
    });
    el.querySelectorAll('[data-range]').forEach(i=>i.oninput=()=>{data[i.dataset.range]=Number(i.value);el.querySelector('#out-'+i.dataset.range).textContent=i.value;i.setAttribute('aria-valuetext',i.value)});
    el.querySelector('[data-minutes]')?.addEventListener('input',e=>data.minutes=Number(e.target.value));
    el.querySelector('[data-note]')?.addEventListener('input',e=>data.notes=e.target.value);
    el.querySelectorAll('[data-side]').forEach(b=>b.onclick=()=>{side=b.dataset.side;render(n=>n.dataset.side===side)});
    el.querySelectorAll('[data-zone]').forEach(b=>b.onclick=()=>{
      editZone=b.dataset.zone;data.noPain=false;
      if(!data.zones[editZone])data.zones[editZone]=track==='athlete'?{severity:5}:{};
      error='';render();
      el.querySelector('.zone-details')?.scrollIntoView?.({block:'nearest'});
      document.querySelector('.zone-details button')?.focus();
    });
    el.querySelectorAll('[data-remove-zone]').forEach(b=>b.onclick=()=>{delete data.zones[b.dataset.removeZone];editZone=null;render()});
    el.querySelector('[data-no-pain]')?.addEventListener('click',()=>{data.noPain=true;data.zones={};editZone=null;error='';render(n=>n.hasAttribute('data-no-pain'))});
    el.querySelectorAll('[data-zone-key]').forEach(b=>b.onclick=()=>{data.zones[editZone][b.dataset.zoneKey]=b.dataset.zoneValue;error='';render(n=>n.dataset.zoneKey===b.dataset.zoneKey&&n.dataset.zoneValue===b.dataset.zoneValue)});
    el.querySelector('[data-zone-range]')?.addEventListener('input',e=>{data.zones[editZone].severity=Number(e.target.value);document.getElementById('pain-output').textContent=e.target.value});
    el.querySelector('[data-zone-done]')?.addEventListener('click',()=>{if(!zoneValid(data.zones[editZone])){error='Please complete the details for this spot.';render();return}editZone=null;error='';render()});
    el.querySelector('[data-voice]')?.addEventListener('click',()=>{voice=!voice;render(n=>n.hasAttribute('data-voice'));if(voice)speak();else if('speechSynthesis' in window)speechSynthesis.cancel()});
    el.querySelector('[data-note-toggle]')?.addEventListener('click',()=>{data.noteOpen=!data.noteOpen;render()});
    el.querySelector('[data-skip-note]')?.addEventListener('click',()=>{data.notes='';data.noteTags=[];submit()});
    el.querySelectorAll('[data-session]').forEach(i=>i.addEventListener('input',()=>{const s=data.sessionRows[Number(i.dataset.session)];s[i.dataset.prop]=i.dataset.prop==='sport'?i.value:Number(i.value);s.confirmed=false}));
    el.querySelectorAll('[data-confirm-session]').forEach(b=>b.onclick=()=>{
      const s=data.sessionRows[Number(b.dataset.confirmSession)];
      if(!Number.isInteger(s.duration)||s.duration<1||s.duration>600||!Number.isInteger(s.effort)||s.effort<0||s.effort>10){error='Enter valid minutes and effort for the session.';render();return}
      s.confirmed=true;data.rest=false;error='';render();
    });
    el.querySelectorAll('[data-remove-session]').forEach(b=>b.onclick=()=>{data.sessionRows.splice(Number(b.dataset.removeSession),1);render()});
    el.querySelector('[data-add-session]')?.addEventListener('click',()=>{data.sessionRows.push({sport:'Other',title:'Additional session',duration:30,effort:5,confirmed:false});data.rest=false;render()});
    el.querySelector('[data-rest]')?.addEventListener('click',()=>{data.rest=!data.rest;if(data.rest)data.sessionRows=[];render()});
    el.querySelectorAll('[data-consent]').forEach(i=>i.onchange=()=>{data[i.dataset.consent]=i.checked});
    el.querySelector('[data-support]')?.addEventListener('click',()=>{data.support=!data.support;render(n=>n.hasAttribute('data-support'))});
  }
  function zoneValid(z) {return track==='buddy'?Boolean(z.type):track==='quick'?Boolean(z.type&&z.level&&z.worse):Boolean(z.type&&z.trend&&Number.isFinite(z.severity))}
  function validate() {
    if(track==='buddy'&&step===0&&(!data.battery||!data.sleep))return 'Please choose your battery and sleep answers.';
    if((track==='buddy'||track==='quick')&&step===1){
      if(!arr(data.activity).length)return 'Choose at least one activity, or Rest day.';
      if(!data.activity.includes('Rest day')&&track==='buddy'&&!data.duration)return 'Choose how long you played.';
      if(!data.activity.includes('Rest day')&&track==='quick'&&(!data.effort||!Number.isInteger(data.minutes)||data.minutes<1||data.minutes>600))return 'Choose effort and valid minutes.';
    }
    if(track==='athlete'&&step===0&&!data.hours)return 'Choose your hours of sleep.';
    if(track==='athlete'&&step===1&&!data.rest&&(!arr(data.sessionRows).length||!data.sessionRows.every(s=>s.confirmed)))return 'Confirm each session, add one, or choose Rest day.';
    if(step===2){
      if(!data.noPain&&!Object.keys(data.zones).length)return 'Choose a body spot or the no-pain option.';
      if(!Object.values(data.zones).every(zoneValid))return 'Complete the details for each selected spot.';
    }
    if(track==='buddy'&&step===3&&!data.fun)return 'Choose how sport felt today.';
    return '';
  }
  function routing(record) {
    const a=record.answers;
    if(record.track==='buddy')return {coach:a.route==='coach-too',parent:true,physio:false,privateRequest:false};
    if(record.track==='quick')return {coach:a.route==='coach-too',parent:true,physio:a.route!=='private',privateRequest:a.route==='private'&&Boolean(a.notes)};
    return {coach:Boolean(a.coach),parent:Boolean(a.parentPhysio),physio:Boolean(a.parentPhysio),privateRequest:Boolean(a.support)};
  }
  function summary(record) {
    const a=record.answers, zones=Object.values(a.zones||{});
    const pain=zones.some(z=>['Sharp or hurts','Sharp / nagging','Sharp/joint'].includes(z.type)||z.level==='Bad'||z.worse==='Yes'||z.trend==='Worse'||Number(z.severity)>=7);
    const load=record.track==='buddy'?a.duration==='Long':record.track==='quick'?a.effort==='Hard'||a.effort==='All-out':arr(a.sessionRows).some(s=>s.effort>=8);
    return {status:pain?'Review requested':load?'Check planned load':'Steady check-in',flag:pain||load?'Review planned participation':'No additional load flag',review:pain||load,routing:routing(record)};
  }
  function submit() {
    if('speechSynthesis' in window)speechSynthesis.cancel();
    const record={id:crypto.randomUUID?.()||String(Date.now()),at:new Date().toISOString(),track,answers:JSON.parse(JSON.stringify(data))};
    const route=routing(record);
    ctx.save(record);
    const copy=track==='buddy'?'Nice job checking in, '+ctx.name()+'! Your body says thanks for being honest.':track==='quick'?'Logged! Checking in honestly helps keep you playing at your best.':"Saved. Your trend is updated — coaches only see what's needed to keep your week balanced.";
    ctx.dialog('<h2 id="dialog-title">Check-in complete</h2><div class="reward"><b aria-hidden="true">🙌</b><p>'+ESC(copy)+'</p></div><p class="muted">Saved as fictional demo data on this device.'+(route.privateRequest?' A private support request was added to the simulated safeguarding inbox. No message was sent.':'')+'</p><div class="dialog-actions"><button class="primary" data-finish>Done</button></div>',el=>el.querySelector('[data-finish]').onclick=()=>{ctx.close();ctx.finish()});
  }
  window.Welfare={open,TRACKS,routing,summary};
})();

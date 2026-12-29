/* Explicit, browser-history-aware navigation for the two local demonstration views. */
(() => {
  'use strict';
  window.DemoNav = function ({scope, initial, apply, back, forward}) {
    const valid=s=>s?.scope===scope&&Number.isInteger(s.index)&&s.index>=0&&s.route;
    const url=r=>location.pathname+location.search+'#'+encodeURIComponent(r.view);
    let entries=[initial], index=0, floor=0;
    const read=()=>{try{return history.state}catch{return null}};
    const write=(method,route)=>{try{history[method]({scope,index,route},'',url(route))}catch{/* In-app history still works in restricted browsers. */}};
    const old=read();
    if(valid(old)){index=old.index;floor=index;entries[index]=old.route;}
    else write('replaceState',initial);
    const update=()=>{back.disabled=index<=floor;forward.disabled=index>=entries.length-1||!entries[index+1];};
    function move(next){
      if(next<floor||!entries[next]||next===index)return;
      const previous=index, native=read();
      index=next;update();apply(entries[index]);
      // Keep native history aligned where supported, but don't depend on a
      // popstate event to display the requested screen.
      if(valid(native)&&native.index===previous)try{history.go(next-previous)}catch{}
    }
    const restore=s=>{
      if(!valid(s))return;
      entries[s.index]=s.route;floor=Math.min(floor,s.index);
      const changed=index!==s.index||JSON.stringify(entries[index])!==JSON.stringify(s.route);
      index=s.index;update();if(changed)apply(entries[index]);
    };
    back.onclick=()=>move(index-1);
    forward.onclick=()=>move(index+1);
    window.addEventListener('popstate',e=>restore(e.state));
    update();
    return {
      get:()=>entries[index],
      go(route){
        if(JSON.stringify(route)===JSON.stringify(entries[index])){apply(entries[index]);return;}
        entries=entries.slice(0,index+1);entries.push(route);index++;
        write('pushState',route);update();apply(route);
      },
      replace(route){
        entries[index]=route;
        // A pending native Back/Forward may still be on the previous entry;
        // don't overwrite it. Once popstate arrives it already has its route.
        const native=read();
        if(!valid(native)||native.index===index)write('replaceState',route);
        update();
      },
      start(){apply(entries[index]);}
    };
  };
})();

/* Browser-history navigation for the two local demonstration views. */
(() => {
  'use strict';
  window.DemoNav = function ({scope, initial, apply, back, forward}) {
    let index=0, maximum=0, current=initial;
    const valid=s=>s?.scope===scope&&Number.isInteger(s.index)&&s.route;
    const url=r=>location.pathname+location.search+'#'+encodeURIComponent(r.view);
    const update=()=>{back.disabled=index<=0;forward.disabled=index>=maximum;};
    const restore=s=>{index=s.index;maximum=Math.max(maximum,index);current=s.route;update();apply(current);};
    if(valid(history.state)){index=history.state.index;maximum=index;current=history.state.route;}
    else history.replaceState({scope,index,route:current},'',url(current));
    back.onclick=()=>{if(index>0)history.back()};
    forward.onclick=()=>{if(index<maximum)history.forward()};
    window.addEventListener('popstate',e=>{if(valid(e.state))restore(e.state);});
    update();
    return {
      get:()=>current,
      go(route){
        if(JSON.stringify(route)===JSON.stringify(current)){apply(current);return;}
        current=route;index++;maximum=index;history.pushState({scope,index,route},'',url(route));update();apply(route);
      },
      replace(route){current=route;history.replaceState({scope,index,route},'',url(route));update();},
      start(){apply(current);}
    };
  };
})();

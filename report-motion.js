/* One short, non-layout cue when switching report routes; no content snapshot. */
(() => {
  const selector='[data-report-motion]';
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const root=document.documentElement;
  let live=null,frame=0,expiry=0;
  function cancel(){
    cancelAnimationFrame(frame); frame=0; clearTimeout(expiry);
    live?.remove(); live=null;
  }
  function show(before,after,role){
    if(before===after)return; // Refreshes, filters and nested report tabs do not replay.
    cancel();
    if(!before||reduce.matches||root.hasAttribute('data-theme-wipe')||document.querySelector('#siteBoot .sl-screen:not([hidden])'))return;
    const seller={main:'mainc',point:'pointc',bonus:'bonusc',vmr:'vmrc',attach:'attc'};
    const pane=document.getElementById(role==='seller'?(seller[after]||''):'m-'+after);
    if(!pane?.matches(selector)||pane.hidden)return;
    const bar=document.createElement('span');
    bar.className='report-route-cue';
    bar.setAttribute('aria-hidden','true');
    live=bar;
    function place(){
      if(live!==bar)return;
      if(reduce.matches||pane.hidden||root.hasAttribute('data-theme-wipe')||document.querySelector('#siteBoot .sl-screen:not([hidden])')||!pane.getClientRects().length){cancel();return;}
      if([...pane.querySelectorAll('[data-sl-report]')].some(wait=>wait.getClientRects().length)){cancel();return;}
      const rect=pane.getBoundingClientRect();
      const head=document.querySelector('.top')?.getBoundingClientRect();
      const inset=10,left=Math.max(inset,rect.left+inset);
      const top=Math.max(0,head?.bottom||0,rect.top)+5;
      if(rect.bottom>top && top<innerHeight && rect.right>left+inset){
        bar.style.left=left+'px';
        bar.style.top=top+'px';
        bar.style.width=Math.min(168,rect.right-left-inset)+'px';
        if(!bar.isConnected)document.body.appendChild(bar);
      }
      frame=requestAnimationFrame(place);
    }
    const finish=()=>{if(live===bar)cancel();};
    bar.addEventListener('animationend',finish,{once:true});
    bar.addEventListener('animationcancel',finish,{once:true});
    expiry=setTimeout(finish,260);
    frame=requestAnimationFrame(place);
  }
  if(reduce.addEventListener)reduce.addEventListener('change',cancel);
  else reduce.addListener?.(cancel);
  globalThis.ReportMotion={show};
})();

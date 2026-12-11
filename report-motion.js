/* One short, non-layout cue when switching report routes; no content snapshot. */
(() => {
  const selector='[data-report-motion]';
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const root=document.documentElement;
  let live=null,frame=0,expiry=0,cleanup=null;
  function cancel(){
    cancelAnimationFrame(frame); frame=0; clearTimeout(expiry);
    cleanup?.(); cleanup=null;
    live?.remove(); live=null;
  }
  function show(before,after,role){
    if(before===after)return; // Refreshes, filters and nested report tabs do not replay.
    cancel();
    if(!before||document.hidden||reduce.matches||root.hasAttribute('data-theme-wipe')||document.querySelector('#siteBoot .sl-screen:not([hidden])'))return;
    const seller={main:'mainc',point:'pointc',bonus:'bonusc',vmr:'vmrc',attach:'attc'};
    const pane=document.getElementById(role==='seller'?(seller[after]||''):'m-'+after);
    if(!pane?.matches(selector)||pane.hidden)return;
    const bar=document.createElement('span');
    bar.className='report-route-cue';
    bar.setAttribute('aria-hidden','true');
    live=bar;
    function place(){
      frame=0;
      if(live!==bar)return;
      if(!pane.isConnected||document.hidden||reduce.matches||pane.closest('[hidden]')||root.hasAttribute('data-theme-wipe')||document.querySelector('#siteBoot .sl-screen:not([hidden])')||!pane.getClientRects().length){cancel();return;}
      if([...pane.querySelectorAll('[data-sl-report]')].some(wait=>wait.getClientRects().length)){cancel();return;}
      const rect=pane.getBoundingClientRect();
      const head=document.querySelector('.top')?.getBoundingClientRect();
      const inset=10,left=Math.max(inset,rect.left+inset);
      const top=Math.max(0,head?.bottom||0,rect.top)+5;
      if(rect.bottom>top && top<innerHeight && rect.right>left+inset){
        const geometry={left:left+'px',top:top+'px',width:Math.min(168,rect.right-left-inset)+'px'};
        for(const [key,value] of Object.entries(geometry))if(bar.style[key]!==value)bar.style[key]=value;
        if(!bar.isConnected)document.body.appendChild(bar);
      }else cancel();
    }
    const finish=()=>{if(live===bar)cancel();};
    const schedule=()=>{if(live===bar&&!frame)frame=requestAnimationFrame(place);};
    // CSS owns the animation. Re-measure only on a real layout/visibility change.
    const resize=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
    resize?.observe(pane);
    const header=document.querySelector('.top');if(header)resize?.observe(header);
    let parents=[],bootHost=null,boot=null;
    const mutation=typeof MutationObserver==='function'?new MutationObserver(records=>{
      if(live!==bar)return;
      if(records.every(r=>r.type==='childList'&&[...r.addedNodes,...r.removedNodes].every(node=>node===bar)))return;
      if(!pane.isConnected){cancel();return;}
      observeContext();schedule();
    }):null;
    function observeContext(){
      if(!mutation)return;
      const chain=[];
      for(let node=pane.parentElement;node;node=node.parentElement)chain.push(node);
      const host=document.getElementById('siteBoot'),screen=host?.querySelector('.sl-screen')||null;
      if(chain.length===parents.length&&chain.every((node,i)=>node===parents[i])&&host===bootHost&&screen===boot)return;
      mutation.disconnect();parents=chain;bootHost=host;boot=screen;
      mutation.observe(pane,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
      for(const node of chain)mutation.observe(node,{childList:true,attributes:true,attributeFilter:node===root?['hidden','data-theme-wipe']:['hidden']});
      if(host&&!chain.includes(host))mutation.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
    }
    observeContext();
    document.addEventListener('scroll',schedule,{capture:true,passive:true});
    window.addEventListener('resize',schedule,{passive:true});
    document.addEventListener('visibilitychange',finish);
    window.addEventListener('pagehide',finish);
    cleanup=()=>{
      resize?.disconnect();mutation?.disconnect();
      document.removeEventListener('scroll',schedule,true);window.removeEventListener('resize',schedule);
      document.removeEventListener('visibilitychange',finish);window.removeEventListener('pagehide',finish);
    };
    bar.addEventListener('animationend',finish,{once:true});
    bar.addEventListener('animationcancel',finish,{once:true});
    expiry=setTimeout(finish,260);
    schedule();
  }
  if(reduce.addEventListener)reduce.addEventListener('change',cancel);
  else reduce.addListener?.(cancel);
  globalThis.ReportMotion={show};
})();

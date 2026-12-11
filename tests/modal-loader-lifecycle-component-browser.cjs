const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.env.QA_ROOT||path.join(__dirname,'..'));
const index=fs.readFileSync(process.env.MODAL_INDEX||path.join(root,'index.html'),'utf8'),loader=process.env.LOADER_SOURCE||path.join(root,'site-loader.js');
const extract=(a,b)=>{const start=index.indexOf(a),end=index.indexOf(b,start);assert.ok(start>=0&&end>start);return index.slice(start,end);};
const modalCode=extract('function shellVisible(el){','function shellModalRelease(')+extract('function shellFocusPage(){','function shellPopoverClose(')+extract('const TASK_MODALS = [];','async function tasksOpen(){')+'\nwindow.openFixture=taskModalControls;window.modalCount=()=>TASK_MODALS.length;';
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 let pass=0,fail=0;const totals={};
 const configurations=!process.env.SMOKE?[[320,900],[390,844],[568,320],[900,900],[1440,900]].flatMap(([w,h])=>['classic','pixel','style','comic'].map(pre=>[w,h,pre])):[[320,900,'classic'],[390,844,'pixel'],[568,320,'style'],[1440,900,'comic']];
 try{
 for(const [w,h,pre] of configurations)for(const scheme of ['light','dark']){
  if(process.env.PRESET&&pre!==process.env.PRESET)continue;
  const c=await browser.newContext({viewport:{width:w,height:h},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   await c.route('**/*',r=>r.abort());
   for(const kind of ['detached-close','detached-auto','nested-parent-remove','modal-reparent','hidden-tab','disabled-tab','hidden-opener','normal-close','nested-close','boot-host-remove','boot-screen-replace','boot-live-remove','boot-screen-hide','boot-app-remove','boot-wrap-remove','boot-app-reparent','boot-remount','boot-normal','boot-existing-state']){
    const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
    try{
    await p.setContent(`<html data-pre="${pre}" data-theme="${scheme}"><head><style>[hidden]{display:none!important}body{margin:0}.fixture-dialog{position:fixed;top:10px;left:10px;background:white;padding:10px;z-index:10}</style></head><body><div id="wrap" data-tab="cards"><main id="app"><button id="open">Открыть</button><section id="m-cards"><h2 id="fallback">Отчёт</h2></section></main></div><aside id="permanent" inert></aside></body></html>`);
    await p.addStyleTag({path:path.join(root,'site-loader.css')});
    await p.addScriptTag({content:'const $=q=>document.querySelector(q),ROLE="manager";let shellModalState=null;\n'+modalCode});
    await p.addScriptTag({path:loader});
    const result=await p.evaluate(async kind=>{
     const app=document.querySelector('#app'),opener=document.querySelector('#open'),fallback=document.querySelector('#fallback'),permanent=document.querySelector('#permanent');
     const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     if(kind.startsWith('boot-')){
      if(kind==='boot-existing-state'){app.inert=true;app.setAttribute('aria-busy','false');}
      const get=k=>k.startsWith('theme:')?JSON.stringify({pre:document.documentElement.dataset.pre,scheme:document.documentElement.dataset.theme}):null;
      const started=SiteBootLoader.begin(app,get),host=document.querySelector('#siteBoot'),screen=host?.querySelector('.sl-screen');
      const locked=started&&app.inert&&app.getAttribute('aria-busy')==='true'&&!screen.hidden;
      let resolved=false;SiteBootLoader.revealed().then(()=>resolved=true);
      if(kind==='boot-host-remove'||kind==='boot-remount')host.remove();
      if(kind==='boot-screen-replace')screen.replaceWith(document.createElement('div'));
      if(kind==='boot-live-remove')host.querySelector('.sl-notification').remove();
      if(kind==='boot-screen-hide')screen.hidden=true;
      if(kind==='boot-app-remove')app.remove();
      if(kind==='boot-wrap-remove')document.querySelector('#wrap').remove();
      if(kind==='boot-app-reparent')document.body.append(app);
      if(kind==='boot-normal'||kind==='boot-existing-state')SiteBootLoader.finish();
      await tick();
      let ok=locked&&resolved&&(kind==='boot-existing-state'?app.inert&&app.getAttribute('aria-busy')==='false':!app.inert&&!app.hasAttribute('aria-busy'));
      if(kind==='boot-remount'){const again=SiteBootLoader.begin(app,get);ok=ok&&again&&!!document.querySelector('#siteBoot .sl-screen:not([hidden])')&&app.inert;}
      SiteBootLoader.finish();return {ok};
     }
     let closes=0;
     const make=(from)=>{const el=document.createElement('div');el.className='fixture-dialog';el.innerHTML='<button data-first>Первый</button><button data-middle>Средний</button><button data-last>Последний</button>';document.body.append(el);const close=openFixture(el,from,()=>closes++);el.querySelector('[data-first]').focus();return {el,close};};
     const a=make(opener),first=a.el.querySelector('[data-first]'),last=a.el.querySelector('[data-last]'),middle=a.el.querySelector('[data-middle]');
     const key=(shiftKey=false)=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',shiftKey,bubbles:true,cancelable:true}));
     let b=null,ok=false;
     if(kind==='detached-close'){a.el.remove();a.close();await tick();ok=modalCount()===0&&!app.closest('[inert]')&&closes===1&&document.activeElement===opener;}
     if(kind==='detached-auto'){a.el.remove();await tick();ok=modalCount()===0&&!app.closest('[inert]')&&closes===1&&document.activeElement===opener;}
     if(kind==='nested-parent-remove'){b=make(first);a.el.remove();await tick();ok=modalCount()===0&&!app.closest('[inert]')&&closes===2&&!b.el.isConnected&&document.activeElement===opener;}
     if(kind==='modal-reparent'){app.append(a.el);await tick();ok=modalCount()===0&&!app.closest('[inert]')&&!a.el.isConnected&&closes===1;}
     if(kind==='hidden-tab'){last.style.visibility='hidden';first.focus();key(true);ok=document.activeElement===middle;}
     if(kind==='disabled-tab'){const fs=document.createElement('fieldset');fs.disabled=true;fs.append(last);a.el.append(fs);first.focus();key(true);ok=document.activeElement===middle;}
     if(kind==='hidden-opener'){opener.style.visibility='hidden';a.close();ok=document.activeElement===fallback;}
     if(kind==='normal-close'){a.close();ok=modalCount()===0&&!app.closest('[inert]')&&closes===1&&document.activeElement===opener;}
     if(kind==='nested-close'){b=make(first);b.close();const inner=modalCount()===1&&!!app.closest('[inert]')&&!a.el.inert&&document.activeElement===first;a.close();ok=inner&&modalCount()===0&&!app.closest('[inert]')&&closes===2&&document.activeElement===opener;}
     return {ok:ok&&permanent.inert};
    },kind);
    assert.deepEqual(errors,[]);assert.deepEqual(result,{ok:true});pass++;totals[kind]=(totals[kind]||0)+1;
    }catch(e){fail++;console.error('FAIL',w,h,pre,scheme,kind,e.message.split('\n')[0]);}finally{await p.close();}
   }
  }finally{await c.close();}
 }
 }finally{await browser.close();}
 console.log('TOTAL',pass,fail,JSON.stringify(totals));assert.equal(fail,0);
})().catch(e=>{console.error(e);process.exitCode=1;});

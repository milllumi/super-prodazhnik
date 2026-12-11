const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 let passed=0,failed=0;
 try{
  for(const [width,height] of [[320,900],[390,844],[568,320],[900,900],[1440,900]])for(const preset of ['classic','pixel','style','comic'])for(const scheme of ['light','dark']){
   const context=await browser.newContext({viewport:{width,height},colorScheme:scheme,serviceWorkers:'block'});
   try{
    await context.route('**/*',r=>r.abort());
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.setContent(`<html data-pre="${preset}" data-theme="${scheme}"><body><main id="app"></main></body></html>`);
    await page.addStyleTag({path:path.join(root,'card-layout.css')});
    await page.addScriptTag({path:path.join(root,'report-buttons.js')});
    for(const kind of ['hidden','detach','disabled','empty','reparent','style-hide','inert','panel-detach','escape','action','outside','keyboard']){
     const result=await page.evaluate(async kind=>{
      const app=document.querySelector('#app');app.innerHTML='<section id="old"><div id="rail"><button id="t">Меню</button><div id="p"><button id="item">Excel</button><button id="second">Текст</button></div></div></section><section id="new"><button id="outside">Другая панель</button></section>';
      const t=app.querySelector('#t'),panel=app.querySelector('#p'),item=app.querySelector('#item'),second=app.querySelector('#second'),old=app.querySelector('#old'),rail=app.querySelector('#rail');
      let actions=0;item.onclick=()=>actions++;
      const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      ReportButtons.register(t,panel);t.click();await tick();
      const opened=t.getAttribute('aria-expanded')==='true'&&!panel.hidden&&panel.matches(':popover-open');
      const firstFocused=document.activeElement===item;
      if(kind==='hidden')old.hidden=true;
      if(kind==='detach')old.remove();
      if(kind==='disabled')t.disabled=true;
      if(kind==='empty'){item.disabled=true;second.disabled=true;}
      if(kind==='reparent')app.querySelector('#new').append(rail);
      if(kind==='style-hide')old.style.display='none';
      if(kind==='inert')old.inert=true;
      if(kind==='panel-detach')panel.remove();
      if(kind==='escape')item.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      if(kind==='action')item.click();
      if(kind==='outside')app.querySelector('#outside').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
      let keyboard=true;
      if(kind==='keyboard'){
       item.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true}));keyboard=document.activeElement===second;
       second.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true}));keyboard=keyboard&&document.activeElement===item;
       item.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      }
      await tick();
      const closed=t.getAttribute('aria-expanded')==='false'&&panel.hidden&&!panel.matches(':popover-open');
      const focusOK=!['escape','action','keyboard'].includes(kind)||document.activeElement===t;
      const actionOK=actions===(kind==='action'?1:0);
      ReportButtons.closeOverflow();
      return {opened,firstFocused,closed,focusOK,actionOK,keyboard};
     },kind);
     try{assert.deepEqual(result,{opened:true,firstFocused:true,closed:true,focusOK:true,actionOK:true,keyboard:true});passed++;}
     catch(e){failed++;console.error('FAIL',width,height,preset,scheme,kind,JSON.stringify(result));}
    }
    assert.deepEqual(errors,[]);
   }finally{await context.close();}
  }
 }finally{await browser.close();}
 console.log('Report menu component lifecycle:',passed,'passed,',failed,'failed');assert.equal(failed,0);
})().catch(err=>{console.error(err);process.exitCode=1;});

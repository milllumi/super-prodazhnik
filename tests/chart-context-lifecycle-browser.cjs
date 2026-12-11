const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const source=process.env.CHART_SOURCE||path.join(root,'chart-pointer.js');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 let passed=0,failed=0;
 try{
 for(const [width,height] of [[320,900],[390,844],[568,320],[900,900],[1440,900]])for(const preset of ['classic','pixel','style','comic'])for(const scheme of ['light','dark']){
  const context=await browser.newContext({viewport:{width,height},colorScheme:scheme,serviceWorkers:'block'});
  try{
   await context.route('**/*',r=>r.abort());
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.setContent(`<html data-pre="${preset}" data-theme="${scheme}"><head><style>#tip{display:none}#tip.on{display:block}.gone{display:none}*{box-sizing:border-box}</style></head><body><main id="app"></main></body></html>`);
   await page.addStyleTag({path:path.join(root,'chart-pointer.css')});await page.addScriptTag({path:source});
   for(const kind of ['hidden','detach','style-hide','class-hide','inert','empty-value','remove-value','move-point','move-group','update-value','dialog-close','escape','outside','stable','hover-hide','hover-update','canvas-stable','canvas-hide','canvas-detach']){
    const result=await page.evaluate(async kind=>{
     document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
     const app=document.querySelector('#app');app.innerHTML='<section id="owner"><div id="g" data-chart-pointer><button id="mark" data-tip="11 декабря&#10;Факт: 0 ₽&#10;План: —">Точка</button></div></section><section id="new"><div id="other" data-chart-pointer></div><button id="outside">Вне графика</button></section>';
     const owner=app.querySelector('#owner'),g=app.querySelector('#g'),mark=app.querySelector('#mark'),other=app.querySelector('#other');
     let dlg;if(kind==='dialog-close'){dlg=document.createElement('dialog');app.append(dlg);dlg.append(owner);dlg.showModal();}
     const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     if(kind.startsWith('hover-')){
      mark.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerType:'mouse',clientX:12,clientY:20}));
      await tick();const tip=document.querySelector('#tip');const opened=tip.classList.contains('on')&&!ChartPointer.pinnedFor(g);
      if(kind==='hover-hide')owner.style.display='none';else mark.dataset.tip='Новая дата\nФакт: 0 ₽';
      await tick();const lifecycle=kind==='hover-hide'?!tip.classList.contains('on')&&!mark.classList.contains('act'):tip.textContent.includes('Новая дата');
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await tick();return {opened,values:true,immediate:true,lifecycle};
     }
     if(kind.startsWith('canvas-')){
      const canvas=document.createElement('canvas');canvas.width=100;canvas.height=50;g.replaceChildren(canvas);
      ChartPointer.external('click',{element:canvas,group:canvas,key:'0:0',rect:()=>canvas.getBoundingClientRect(),value:()=> '11 декабря\nФакт: 0 ₽\nПлан: —',x:10,y:10});
      await tick();const tip=document.querySelector('#tip'),opened=tip.classList.contains('on')&&ChartPointer.pinnedFor(canvas),values=JSON.stringify(ChartPointer.linesFor(canvas))===JSON.stringify(['11 декабря','Факт: 0 ₽','План: —']);
      if(kind==='canvas-hide')owner.style.display='none';if(kind==='canvas-detach')canvas.remove();
      const retain=kind==='canvas-stable',immediate=retain||(!ChartPointer.pinnedFor(canvas)&&ChartPointer.linesFor(canvas)===null);
      await tick();const lifecycle=retain?tip.classList.contains('on')&&ChartPointer.pinnedFor(canvas):!tip.classList.contains('on')&&!ChartPointer.pinnedFor(canvas)&&!canvas.classList.contains('chart-pointer-pinned');
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await tick();return {opened,values,immediate,lifecycle};
     }
     mark.click();await tick();const tip=document.querySelector('#tip');
     const opened=tip.classList.contains('on')&&ChartPointer.pinnedFor(g)&&mark.classList.contains('chart-pointer-pinned');
     const values=JSON.stringify(ChartPointer.linesFor(g))===JSON.stringify(['11 декабря','Факт: 0 ₽','План: —']);
     if(kind==='hidden')owner.hidden=true;
     if(kind==='detach')owner.remove();
     if(kind==='style-hide')owner.style.display='none';
     if(kind==='class-hide')owner.classList.add('gone');
     if(kind==='inert')owner.inert=true;
     if(kind==='empty-value')mark.dataset.tip='';
     if(kind==='remove-value')mark.removeAttribute('data-tip');
     if(kind==='move-point')other.append(mark);
     if(kind==='move-group')app.querySelector('#new').append(g);
     if(kind==='update-value')mark.dataset.tip='11 декабря\nФакт: 12 ₽\nПлан: —';
     if(kind==='dialog-close')dlg.close();
     if(kind==='escape')document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
     if(kind==='outside')app.querySelector('#outside').click();
     const retain=['move-group','update-value','stable'].includes(kind);
     const immediate=retain||(!ChartPointer.pinnedFor(g)&&ChartPointer.linesFor(g)===null);
     await tick();
     let lifecycle=retain?tip.classList.contains('on')&&ChartPointer.pinnedFor(g)&&g.classList.contains('chart-pointer-lock'):!tip.classList.contains('on')&&!ChartPointer.pinnedFor(g)&&ChartPointer.linesFor(g)===null&&!g.classList.contains('chart-pointer-lock')&&!mark.classList.contains('chart-pointer-pinned');
     if(kind==='update-value')lifecycle=lifecycle&&tip.textContent.includes('Факт: 12 ₽')&&ChartPointer.linesFor(g)?.[1]==='Факт: 12 ₽';
     if(kind==='move-group'){g.hidden=true;await tick();lifecycle=lifecycle&&!tip.classList.contains('on')&&!ChartPointer.pinnedFor(g);}
     document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await tick();if(dlg?.open)dlg.close();
     if(tip.parentElement!==document.body)document.body.append(tip,document.querySelector('.chart-pointer-line'));
     return {opened,values,immediate,lifecycle};
    },kind);
    try{assert.deepEqual(result,{opened:true,values:true,immediate:true,lifecycle:true});passed++;}
    catch(e){failed++;console.error('FAIL',width,height,preset,scheme,kind,JSON.stringify(result));}
   }
   assert.deepEqual(errors,[]);
  }finally{await context.close();}
 }
 }finally{await browser.close();}
 console.log('Chart pointer lifecycle:',passed,'passed,',failed,'failed');assert.equal(failed,0);
})().catch(err=>{console.error(err);process.exitCode=1;});

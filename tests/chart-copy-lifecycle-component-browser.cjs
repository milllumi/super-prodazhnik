const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const root=process.env.QA_ROOT||path.resolve(__dirname,'..'),source=process.env.EXPORT_SOURCE||path.join(root,'chart-copy.js');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 let pass=0,fail=0;
 try{
 for(const [w,h] of [[320,900],[390,844],[568,320],[900,900],[1440,900]])for(const pre of ['classic','pixel','style','comic'])for(const scheme of ['light','dark']){
  if(process.env.PRESET&&pre!==process.env.PRESET)continue;
  const c=await browser.newContext({viewport:{width:w,height:h},colorScheme:scheme,serviceWorkers:'block'});
  try{
   await c.route('**/*',r=>r.abort());const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.setContent(`<html data-pre="${pre}" data-theme="${scheme}"><head><style>*{box-sizing:border-box}body{margin:0}canvas{display:block;width:120px;height:48px}.invisible{visibility:hidden}.card{background:white;color:black}</style></head><body><main id="app"></main></body></html>`);
   for(const name of ['chart-copy.css','card-layout.css'])await p.addStyleTag({path:path.join(root,name)});
   await p.addScriptTag({path:path.join(root,'report-buttons.js')});
   await p.evaluate(()=>{
    window.words=[];window.captured=null;window.scans=0;
    const query=document.querySelectorAll.bind(document);
    document.querySelectorAll=selector=>{if(selector.startsWith('#app :is('))scans++;return query(selector);};
    const fill=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){words.push({text,width:this.measureText(text).width,max:args[2]??null});return fill.call(this,text,...args);};
    Object.defineProperty(window,'ClipboardItem',{value:class{constructor(items){this.items=items}},configurable:true});
    Object.defineProperty(navigator,'clipboard',{value:{async write(items){captured=await items[0].items['image/png'];}},configurable:true});
   });
   await p.addScriptTag({path:source});
   for(const kind of ['rail-to-standalone','standalone-move','rename','shared-canvas-parent','style-hide','class-hide','inert','removed','long-header','png-zero']){
    const result=await p.evaluate(async kind=>{
     const app=document.querySelector('#app');app.innerHTML='<section id="m-cards"><div class="card hx" id="card"><div class="xt" data-rb-tools><button data-x="img">Карточка</button></div><div class="cv" id="cv"><canvas role="img" aria-label="Исходный график" width="120" height="48"></canvas></div></div></section><section id="other"></section>';
     const rail=app.querySelector('.xt'),cv=app.querySelector('#cv'),el=cv.firstElementChild,other=app.querySelector('#other');
     const tick=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     const control=()=>[...app.querySelectorAll('[data-chart-copy-control]')].find(x=>x._chartTarget===el||x.nextElementSibling===cv);
     const g=el.getContext('2d');g.fillStyle='#ff0000';g.fillRect(0,0,40,48);g.fillStyle='#00ff00';g.fillRect(40,0,40,48);g.fillStyle='#0000ff';g.fillRect(80,0,40,48);
     if(kind==='standalone-move'||kind==='shared-canvas-parent')other.append(cv);
     if(kind==='shared-canvas-parent'){const next=el.cloneNode();next.setAttribute('aria-label','Второй');cv.append(next);}
     const long='ОченьДлинноеНаименованиеПоказателяБезРазделителей'.repeat(4);
     if(kind==='long-header')el.setAttribute('aria-label',long);
     if(kind==='png-zero')window.ChartPointer={linesFor:()=>['01.12','Факт: 0 ₽','План: —']};else delete window.ChartPointer;
     await tick();const before=control();
     if(kind==='rail-to-standalone'){other.append(cv);await tick();return {ok:!!before&&control()===before&&before.parentElement===other&&!rail.contains(before)&&!before.classList.contains('cc-copy-slot')};}
     if(kind==='standalone-move'){const newParent=document.createElement('section');app.append(newParent);newParent.append(cv);await tick();return {ok:!!before&&control()===before&&before.parentElement===newParent};}
     if(kind==='rename'){el.setAttribute('aria-label','Новый показатель');await tick();return {ok:!!before&&before.querySelector('button').getAttribute('aria-label').endsWith('Новый показатель')};}
     if(kind==='shared-canvas-parent'){const bars=[...other.querySelectorAll('[data-chart-copy-control]')];await tick();return {ok:bars.length===2&&other.querySelectorAll('[data-chart-copy-control]').length===2&&new Set(bars.map(x=>x._chartTarget)).size===2&&bars.every(b=>b.isConnected)};}
     if(['style-hide','class-hide','inert'].includes(kind)){
      if(kind==='style-hide')cv.style.display='none';if(kind==='class-hide')cv.classList.add('invisible');if(kind==='inert')cv.inert=true;
      await tick();const hidden=before?.hidden;cv.style.display='';cv.classList.remove('invisible');cv.inert=false;await tick();return {ok:!!hidden&&control()===before&&!before.hidden};
     }
     if(kind==='removed'){cv.remove();await tick();return {ok:!!before&&!before.isConnected};}
     words.length=0;captured=null;before?.querySelector('button').click();
     for(let i=0;i<20&&!captured;i++)await tick();
     if(!captured)return {ok:false,why:'no PNG'};
     const bmp=await createImageBitmap(captured),sig=[...new Uint8Array(await captured.slice(0,8).arrayBuffer())].join(',');
     const probe=document.createElement('canvas');probe.width=bmp.width;probe.height=bmp.height;const ctx=probe.getContext('2d');ctx.drawImage(bmp,0,0);const colors=ctx.getImageData(0,0,bmp.width,bmp.height).data;
     const rgb=(r,g,b)=>{for(let i=0;i<colors.length;i+=4)if(colors[i]===r&&colors[i+1]===g&&colors[i+2]===b)return true;return false;};
     const pngOK=sig==='137,80,78,71,13,10,26,10'&&bmp.width>120&&bmp.height>48&&rgb(255,0,0)&&rgb(0,255,0)&&rgb(0,0,255);bmp.close();
     if(kind==='long-header')return {ok:pngOK&&words.map(x=>x.text).join('')===long&&words.every(x=>x.max===null||x.width<=x.max+.01)};
     return {ok:pngOK&&words.some(x=>x.text.includes('Факт: 0 ₽'))&&words.some(x=>x.text.includes('План: —'))};
    },kind);
    try{assert.deepEqual(result,{ok:true});pass++;}catch(e){fail++;console.error('FAIL',w,h,pre,scheme,kind,JSON.stringify(result));}
   }
   const idle=await p.evaluate(async()=>{
    const tick=()=>new Promise(r=>requestAnimationFrame(r));
    for(let i=0;i<8;i++)await tick();const before=scans;
    for(let i=0;i<15;i++)await tick();return scans-before;
   });
   assert.equal(idle,0,'no recurring mount when idle');
   assert.deepEqual(errors,[]);
  }finally{await c.close();}
 }
 }finally{await browser.close();}
 console.log('TOTAL',pass,fail);assert.equal(fail,0);
})().catch(e=>{console.error(e);process.exitCode=1;});

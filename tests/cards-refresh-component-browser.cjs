const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),source=process.env.CARDS_SOURCE||path.join(root,'cards-charts.js');
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 let pass=0,fail=0;
 try{
 for(const [w,h] of [[320,900],[390,844],[568,320],[900,900],[1440,900]])for(const pre of ['classic','pixel','style','comic'])for(const scheme of ['light','dark']){
  if(process.env.PRESET&&pre!==process.env.PRESET)continue;
  const c=await browser.newContext({viewport:{width:w,height:h},colorScheme:scheme,serviceWorkers:'block'});
  try{
   await c.route('**/*',r=>r.abort());const p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.setContent(`<html data-pre="${pre}" data-theme="${scheme}"><head><style>*{box-sizing:border-box}body{margin:0}.cc-plot{display:block;width:100%}.cc-chart{width:100%}.cc-tip[hidden]{display:none}</style></head><body><main id="m-cards"></main></body></html>`);
   await p.addStyleTag({path:path.join(root,'cards-charts.css')});await p.addScriptTag({path:path.join(root,'chart-daily.js')});
   // Record observer callbacks explicitly to make parent-only resize deterministic.
   await p.evaluate(()=>{window.ResizeObserver=class{constructor(cb){window.observeCallback=cb;this.targets=new Set();window.observed=this.targets;}observe(n){this.targets.add(n)}unobserve(n){this.targets.delete(n)}};});
   await p.addScriptTag({path:source});
   for(const kind of ['pin-refresh','tip-refresh','plan-removed','unbind','keyboard-resize','shared-parent','new-series','new-date-range']){
    const result=await p.evaluate(kind=>{
     const r=document.querySelector('#m-cards');CardsCharts.unbind(r);r.innerHTML='<div id="parent"></div>';
     const parent=r.firstElementChild,labels=['01.12','02.12','03.12'];
     const params={title:'Проверка',labels,actual:[0,5,null],plan:[10,11,12],unit:'₽',id:'fixture',tip:i=>labels[i]};
     parent.innerHTML=CardsCharts.render(params)+(kind==='shared-parent'?CardsCharts.render({...params,id:'fixture-2'}):'');
     const host=parent.firstElementChild,plot=host.querySelector('svg'),tip=host.querySelector('[data-cc-tooltip]');
     CardsCharts.bind(r);plot.focus();const key=k=>plot.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true}));
     key('Home');key('Enter');
     const started=host.hasAttribute('data-cc-pinned')&&plot.dataset.ccDate==='01.12'&&tip.textContent.includes('Факт: 0');
     const payload=()=>JSON.parse(host.dataset.cardsChart),update=d=>{host.dataset.cardsChart=JSON.stringify(d);CardsCharts.bind(r);};
     let ok=false;
     if(kind==='pin-refresh'){update({...payload(),actual:[9,5,null]});ok=host.hasAttribute('data-cc-pinned')&&plot.dataset.ccDate==='01.12'&&plot.dataset.ccFact.includes('9')&&!tip.hidden;}
     if(kind==='tip-refresh'){update({...payload(),actual:[9,5,null]});if(!host.hasAttribute('data-cc-pinned')||tip.hidden){plot.focus();key('Home');key('Enter');}ok=tip.textContent.includes('Факт: 9')&&!tip.textContent.includes('Факт: 0');}
     if(kind==='plan-removed'){update({...payload(),plan:null});ok=!plot.hasAttribute('data-cc-plan')&&!plot.querySelector('.cc-plan-line');}
     if(kind==='unbind'){CardsCharts.unbind(r);ok=!host.hasAttribute('data-cc-pinned')&&tip.hidden&&plot.querySelector('[data-cc-crosshair]').getAttribute('visibility')==='hidden'&&!observed.has(host)&&!observed.has(parent);}
     if(kind==='keyboard-resize'){key('Escape');key('End');const before=!tip.hidden&&tip.textContent.includes('03.12');host.style.width='82%';observeCallback([{target:host}]);ok=before&&!tip.hidden&&tip.textContent.includes('03.12')&&plot.dataset.ccDate==='02.12';}
     if(kind==='shared-parent'){const second=parent.lastElementChild,secondPlot=second.querySelector('svg'),old=secondPlot.getAttribute('viewBox');parent.style.width='75%';observeCallback([{target:parent}]);ok=secondPlot.getAttribute('viewBox')!==old&&observed.has(parent);}
     if(kind==='new-series'){update({...payload(),title:'Другой показатель'});ok=!host.hasAttribute('data-cc-pinned')&&plot.dataset.ccDate==='02.12'&&tip.hidden;}
     if(kind==='new-date-range'){update({...payload(),labels:['01.11','02.11','03.11']});ok=!host.hasAttribute('data-cc-pinned')&&plot.dataset.ccDate==='02.11'&&tip.hidden;}
     CardsCharts.unbind(r);return {started,ok};
    },kind);
    try{assert.deepEqual(result,{started:true,ok:true});pass++;}catch(e){fail++;console.error('FAIL',w,h,pre,scheme,kind,JSON.stringify(result));}
   }
   assert.deepEqual(errors,[]);
  }finally{await c.close();}
 }
 }finally{await browser.close();}
 console.log('TOTAL',pass,fail);assert.equal(fail,0);
})().catch(e=>{console.error(e);process.exitCode=1;});

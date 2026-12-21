const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
  const c=await b.newContext({viewport:{width:1440,height:840},reducedMotion:'reduce'}),p=await c.newPage();
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.setContent('<style>html,body{margin:0} #app{width:calc(100% - 24px);margin:auto} .cc-card{--line:#cbd5e1;--text:#111;--muted:#64748b} </style><main id="app"><div id="m-cards"></div></main>');
  for(const name of ['cards-charts.css','card-layout.css'])await p.addStyleTag({path:path.join(root,name)});
  for(const name of ['chart-daily.js','cards-charts.js'])await p.addScriptTag({path:path.join(root,name)});
  await p.evaluate(()=>{const days=Array.from({length:31},(_,i)=>String(i+1).padStart(2,'0')+'.12');
   const actual=days.map((_,i)=>i>=28?null:i===3?0:i===4?-7000:(15730+i*3000));
   const host=document.querySelector('#m-cards');host.innerHTML='<section class="cc-card rd-with-toolbar" data-super-card><div class="cc-layout">'+CardsCharts.render({title:'Учебный график',labels:days,actual,plan:days.map(()=>21000),unit:'₽',tip:i=>days[i]+'\nУчебный факт',id:'scale'})+'</div><div class="xt" data-rb-tools></div></section>';
   CardsCharts.bind(host);
  });
  const svg=p.locator('.cc-plot');
  const state=()=>svg.evaluate(e=>{
    const f=e.closest('.cc-frame'),a=[...e.querySelectorAll('.cc-x')].map(t=>t.getBoundingClientRect());
    return {w:e.clientWidth,h:e.clientHeight,vb:e.viewBox.baseVal.width,frame:f.clientWidth,
      day:e.dataset.ccDate,fact:e.dataset.ccFact,dates:a.length,collision:a.some((x,i)=>i>0&&x.left<a[i-1].right-0.1)};
  });
  await svg.locator('.cc-bar').first().waitFor();await svg.focus();await svg.press('Home');
  await svg.press('ArrowRight');await svg.press('ArrowRight');await svg.press('ArrowRight');await svg.press('Enter');
  const pinned=await state();assert.equal(pinned.day,'04.12');assert.match(pinned.fact,/^0/);
  const results=[];
  for(const width of [1440,1200,840,600,390,320,1440]){
   await p.setViewportSize({width,height:840});
   await p.waitForFunction(()=>{const e=document.querySelector('.cc-plot');return e.viewBox.baseVal.width===e.clientWidth;});
   const s=await state();
   assert.ok(s.w<=width&&s.w===s.vb&&s.w===s.frame&&!s.collision&&s.dates>1,JSON.stringify({width,s}));
   assert.equal(s.day,pinned.day);assert.equal(s.fact,pinned.fact);
   results.push([width,s.w,s.h,s.dates]);
  }
  assert.ok(results[0][2]>results[4][2]&&results[4][2]>=results[5][2]);
  assert.ok(results[0][3]>results[5][3]);assert.deepEqual(results[0],results.at(-1));
  assert.equal(await svg.locator('[data-cc-export-geometry] [data-tip]').count(),31);
  assert.equal(await svg.locator('.cc-bar').count(),28);
  assert.deepEqual(errors,[]);
  console.log('PASS viewport, chart width/height, readable date labels',JSON.stringify(results));
 }finally{await b.close();}
})().catch(err=>{console.error(err);process.exit(1);});

const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
  const c=await b.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),p=await c.newPage(),error=[];
  p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.setContent('<style>html,body{margin:0} #app{width:calc(100% - 24px);margin:auto} .cc-card{--line:#cbd5e1;--text:#111;--muted:#64748b} .fixture-salon{min-height:36px}</style><main id="app"><div id="m-cards"></div><div id="m-reports"><div id="rpBody"></div></div></main>');
  for(const name of ['cards-charts.css','card-layout.css'])await p.addStyleTag({path:path.join(root,name)});
  for(const name of ['chart-daily.js','cards-charts.js'])await p.addScriptTag({path:path.join(root,name)});
  await p.evaluate(()=>{const days=Array.from({length:31},(_,i)=>String(i+1).padStart(2,'0')+'.12');
   const actual=days.map((_,i)=>i>=28?null:i===3?0:i===4?-7000:(15730+i*3000));
   window.setRows=(id,n)=>{document.querySelector('#'+id+' .fixture-rows').innerHTML=Array.from({length:n},(_,i)=>'<div class="fixture-salon">Учебный салон '+(i+1)+'</div>').join('');};
   for(const id of ['m-cards','rpBody']){
    const host=document.getElementById(id);
    host.innerHTML='<section class="cc-card rd-with-toolbar'+(id==='rpBody'?' sd-card':'')+'" data-super-card><div class="cc-layout">'+CardsCharts.render({title:'Учебный график',labels:days,actual,plan:days.map(()=>21000),unit:'₽',tip:i=>days[i]+'\nУчебный факт',id})+'<details open class="cc-shops" data-cc-outlets><summary>По салонам</summary><div class="fixture-rows"></div></details></div><div class="xt" data-rb-tools></div></section>';
    setRows(id,3);CardsCharts.bind(host);
   }
  });
  const state=id=>p.locator('#'+id+' .cc-plot').evaluate(svg=>{
    const host=svg.closest('.cc-chart'),shops=host.closest('.cc-layout').querySelector('.cc-shops');
    const chart=host.getBoundingClientRect(),side=shops.getBoundingClientRect();
    return {plot:svg.clientHeight,vb:svg.viewBox.baseVal.height,chart:chart.height,side:side.height,open:shops.open,day:svg.dataset.ccDate,fact:svg.dataset.ccFact,width:svg.clientWidth,bottom:chart.bottom-side.bottom};
  });
  const isFit=(p,id)=>p.waitForFunction(id=>{
    const el=document.querySelector('#'+id+' .cc-chart'),s=el.closest('.cc-layout').querySelector('.cc-shops');
    return s.offsetHeight>=400&&Math.abs(el.offsetHeight-s.offsetHeight)<=1;
  },id,{timeout:3500});
  for(const id of ['m-cards','rpBody']){
   const svg=p.locator('#'+id+' .cc-plot');await svg.locator('.cc-bar').first().waitFor();
   await svg.focus();await svg.press('Home');for(let i=0;i<3;i++)await svg.press('ArrowRight');await svg.press('Enter');
   const base=await state(id);assert.ok(base.plot>=164&&base.plot<=372&&base.chart>base.side);
   assert.equal(base.day,'04.12');assert.match(base.fact,/^0/);
   await p.evaluate(id=>setRows(id,14),id);await isFit(p,id);
   const taller=await state(id);assert.equal(taller.width,base.width);assert.ok(taller.plot>372&&Math.abs(taller.bottom)<=1);
   assert.equal(taller.day,base.day);assert.equal(taller.fact,base.fact);assert.equal(taller.plot,taller.vb);
   await p.evaluate(id=>setRows(id,7),id);await p.waitForFunction(([id,h])=>document.querySelector('#'+id+' .cc-plot').clientHeight<h,[id,taller.plot]);
   const shorter=await state(id);assert.ok(shorter.plot>=base.plot&&shorter.plot<taller.plot);
   await p.evaluate(id=>setRows(id,14),id);await isFit(p,id);
   console.log('PASS',id,'same width, chart tracks changing intrinsic panel height',JSON.stringify({normal:base.plot,matched:taller.plot,shorter:shorter.plot,side:taller.side}));
  }
  await p.setViewportSize({width:390,height:900});
  for(const id of ['m-cards','rpBody']){
   await p.waitForFunction(id=>{const svg=document.querySelector('#'+id+' .cc-plot');return svg.clientWidth<390&&svg.clientHeight<240;},id);
   const before=await state(id);assert.equal(before.open,false);assert.equal(before.day,'04.12');
   await p.locator('#'+id+' summary').click();await p.locator('#'+id+' .fixture-salon').first().waitFor();
   const after=await state(id);assert.equal(after.plot,before.plot);assert.ok(after.side>after.chart);
  }
  await p.setViewportSize({width:1440,height:1000});
  for(const id of ['m-cards','rpBody']){
   await isFit(p,id);const again=await state(id);assert.equal(again.day,'04.12');assert.match(again.fact,/^0/);
   assert.equal(await p.locator('#'+id+' [data-cc-export-geometry] [data-tip]').count(),31);
   console.log('PASS',id,'mobile panel stays separate; desktop fit, pinned zero and all 31 export points restored');
  }
  assert.deepEqual(error,[]);
 }finally{await b.close();}
})().catch(err=>{console.error(err);process.exit(1);});

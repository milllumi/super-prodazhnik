const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const dest=process.argv[3]&&path.resolve(process.argv[3]);
const cases=[
 ['seller',320,'classic','light',true],['seller',390,'pixel','dark',true],['seller',1440,'style','light',true],['seller',1090,'comic','light',true],['seller',390,'classic','dark',false],
 ['manager',390,'classic','light',true],['manager',1440,'pixel','dark',true],
 ['tm',390,'style','dark',true],['tm',1440,'classic','light',true],['tm',1440,'comic','dark',true],['tm',500,'pixel','light',false],
];
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 const results=[];
 async function run([role,width,preset,scheme,layout]){
  if(process.env.ONLY&&!String(role+'-'+width).includes(process.env.ONLY))return;
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[],bad=[]; p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));p.on('response',x=>{if(x.url().startsWith(origin)&&x.status()>=400)bad.push(x.url());});
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();
  await p.locator('#themePanel [data-pre="'+preset+'"]').click();
  if(layout)await p.locator('#themeLayout').check();
  await p.locator('#thX').click();
  const ids=await p.evaluate(()=>tabsFor(ROLE,DATA).map(x=>x[0]));
  const rows=[];
  for(const id of ids){
    await p.evaluate(id=>{setTab(id);scrollTo(0,0)},id);
    await p.waitForTimeout(140);
    const out=await p.evaluate(id=>{
      const doc=document.documentElement;
      const scope=(id==='rating'&&getComputedStyle(document.querySelector('#sellerRail')).display!=='none'?document.querySelector('#sellerRail'):document.querySelector('#app main'));
      const r=e=>e.getBoundingClientRect(), near=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left), vnear=(a,b)=>Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
      const n=e=>e.id?'#'+e.id:[...e.classList].filter(x=>!['fade','card','rv','rvd','in','on','hx'].includes(x)).slice(0,3).join('.')||e.tagName.toLowerCase();
      const h=e=>[...e.querySelectorAll('h1,h2,h3')].find(x=>x.getClientRects().length)?.textContent.trim().slice(0,48)||'';
      const visible=e=>e.getClientRects().length&&r(e).width>0&&r(e).height>0&&getComputedStyle(e).visibility==='visible';
      const nodes=[...scope.querySelectorAll('.card,.rp-c,.rp-mc,.bnc,.rr-board,.rq-import,.tmpr-panel,.tmb-card,.fc2-dir,.att-next,.att-metric,.hero')].filter(visible);
      const direct=[],intersections=[],tight=[],overflows=[];
      for(let i=0;i<nodes.length;i++){
        const a=nodes[i],A=r(a),c=a.parentElement;
        if(!a.closest('.tbl,.table-scroll,.mtable')&&(A.right>doc.clientWidth+3||A.left < -3))overflows.push([n(a),h(a),Math.round(A.left),Math.round(A.right)]);
        for(let j=i+1;j<nodes.length;j++){
          const b=nodes[j];if(a.contains(b)||b.contains(a))continue;
          const B=r(b), x=near(A,B), y=vnear(A,B);
          if(x>4&&y>2){intersections.push([n(a),h(a),n(b),h(b),Math.round(x),Math.round(y),n(c),n(b.parentElement)]);continue;}
          if(c!==b.parentElement)continue;
          const pos=Math.max(B.top-A.bottom,A.top-B.bottom);if(x>Math.min(A.width,B.width)*.25&&pos>=-2&&pos<=6){
            const bridge=[...c.children].some(el=>el!==a&&el!==b&&visible(el)&&r(el).top>=Math.min(A.bottom,B.bottom)-1&&r(el).bottom<=Math.max(A.top,B.top)+1);
            if(!bridge)tight.push([n(c),n(a),h(a),n(b),h(b),Math.round(pos)]);
          }
          if(x>2&&pos>=-2&&pos<28)direct.push([n(c),n(a),n(b),Math.round(pos)]);
        }
      }
      const measure=[
        ['tm-month-near','.tp-month-data','.tp-month-data + .card'],
        ['forecast-insight','#fc2-main > .dg-hero','#fc2-main > .dg-hero + .card'],
        ['seller-leaders','#ratingCard .rr-leaders','#ratingCard .rr-rest'],
        ['seller-salon','.salon2-grid:not([hidden]) > .salon2-needs','.salon2-grid:not([hidden]) > .salon2-report'],
        ['day-summary','.dy-content > .dy-focus','.dy-content > #dyShops'],
        ['analytics-aside','.an4-aside > .an4-surface:first-child','.an4-aside > .an4-surface:nth-child(2)'],
        ['access-cards','.grc-grid > .grc-card:first-child','.grc-grid > .grc-card:nth-child(2)']
      ].flatMap(([name,s1,s2])=>{
        const a=document.querySelector(s1), b=document.querySelector(s2);
        if(!a||!b||!visible(a)||!visible(b))return [];
        const A=r(a),B=r(b),h=Math.max(B.left-A.right,A.left-B.right),v=Math.max(B.top-A.bottom,A.top-B.bottom);
        if(v>=0&&near(A,B)>4)return [[name,'row',Math.round(v)]];
        if(h>=0&&vnear(A,B)>4)return [[name,'col',Math.round(h)]];
        return [[name,'overlap',Math.round(v)]];
      });
      const titlesCovered=[];
      for(const toolbar of scope.querySelectorAll('.hx > .xt')){
        if(!visible(toolbar))continue;
        const card=toolbar.parentElement;
        const heading=card.querySelector(':scope > :is(h1,h2,h3,header,.rp-h,.rp-dh,.rp-mh,details)');if(!heading||!visible(heading))continue;
        const title=heading.matches('details')?heading.querySelector('summary'):heading.querySelector('h1,h2,h3')||heading;
        if(!title)continue;
        const t=document.createRange();t.selectNodeContents(title);
        const boxes=[...t.getClientRects()], actions=[...toolbar.querySelectorAll('button')].map(r);
        if(boxes.some(a=>actions.some(b=>near(a,b)>2&&vnear(a,b)>2)))titlesCovered.push([n(card),title.textContent.trim().slice(0,55)]);
      }
      return {id,nodes:nodes.length,wrap:doc.scrollWidth,client:doc.clientWidth,overlaps:intersections.slice(0,30),tight:tight.slice(0,25),direct:direct.slice(0,35),overflows:overflows.slice(0,20),measure,titlesCovered};
    },id);
    rows.push(out);
  }
  if(!process.env.SPACING_REPORT_ONLY){
    assert.deepEqual(error,[],role+' '+width+' JS errors');
    assert.deepEqual(bad,[],role+' '+width+' asset errors');
    const min=preset==='comic'?16:width>=901?14:12;
    for(const row of rows){
      assert.ok(row.wrap<=row.client+1,role+' '+width+' page overflow '+row.id);
      assert.equal(row.overlaps.length,0,role+' '+width+' card overlap '+row.id);
      assert.deepEqual(row.titlesCovered,[],role+' '+width+' '+row.id+' title covered by toolbar');
      for(const [name,axis,objective] of row.measure){
        if(name==='seller-leaders'&&row.id!=='rating'&&role==='seller')continue;
        if(['seller-salon','day-summary'].includes(name)&&axis==='col'&&name==='day-summary')continue;
        assert.ok(objective>=min-1,role+' '+width+' '+row.id+' '+[name,axis,objective].join(':')+' min '+min);
      }
    }
    const checks=rows.flatMap(r=>r.measure.map(x=>x[0]));
    if(role==='tm')assert.ok(checks.includes('tm-month-near'),'month nearby actually present in fixture');
    if(role!=='seller'&&layout){
      // Forecast was moved into Analytics before this design branch.
      // Keep the old spacing checks for any extant cards and require the
      // current diagnostic's actual route, panel and nonoverlapping sections.
      await p.evaluate(()=>setTab('forecast'));
      assert.equal(await p.locator('#wrap').getAttribute('data-tab'),'analytics');
      assert.equal(await p.locator('#an4-tab-risk').getAttribute('aria-selected'),'true');
      const risk=p.locator('#anRisk .an-risk');await risk.waitFor({state:'visible'});
      const layout=await risk.evaluate(el=>{
        const parts=['.ar-head','.ar-totals','.ar-tools','.ar-data','.ar-note'].map(s=>el.querySelector(s));
        const r=el.getBoundingClientRect(),boxes=parts.map(e=>e.getBoundingClientRect());
        const gaps=boxes.slice(1).map((b,i)=>b.top-boxes[i].bottom);
        return {parts:parts.length,inside:boxes.every(b=>b.left>=r.left-1&&b.right<=r.right+1),gaps,fit:el.scrollWidth<=el.clientWidth+1};
      });
      assert.equal(layout.parts,5,'forecast diagnostic sections actually present');
      assert.ok(layout.inside&&layout.fit&&layout.gaps.every(g=>g>=7),JSON.stringify(layout));
    }
    if(role==='seller'&&layout)assert.ok(checks.includes('seller-leaders'),'rating leaders actually present');
  }
  results.push({role,width,preset,scheme,layout,error,bad,rows});await c.close();
  console.log('audit',role,width,preset,scheme,layout,rows.length,'overlaps',rows.reduce((s,x)=>s+x.overlaps.length,0),'tight',rows.reduce((s,x)=>s+x.tight.length,0));
 }
 try{for(let i=0;i<cases.length;i+=4)await Promise.all(cases.slice(i,i+4).map(run));}
 finally{await b.close();await new Promise(r=>server.close(r));}
 if(dest)await fs.writeFile(dest,JSON.stringify(results,null,2));
})().catch(err=>{console.error(err);process.exit(1);});

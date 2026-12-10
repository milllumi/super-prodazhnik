'use strict';
// Local-only native regression. The browser receives synthetic redacted DTOs,
// not the receipt fixture or its owner/employee association packet.
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),{chromium}=require('playwright');
const {cards}=require('../audit-spec/management-cards-b5a.cjs');
const root=path.resolve(__dirname,'..'),names=['management-cards-client-b5c','management-cards-view-b5c','management-cards-controller-b5c','management-cards-host-b5c'];
const ids=['screen','pzu','watch','head','bp','clean','pack'];
const products=['Защитная плёнка','Защитное стекло','Внешний аккумулятор','Смарт-часы','Умные часы','Беспроводные наушники','Наушники','Безлимитная подписка','Чистка','Услуга чистка','Пакет услуг','Смартфон Демо','Неизвестный товар'];
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(role,n,ownerTag){
 const shops=Array.from({length:n},(_,i)=>({name:'Демо салон '+i,code:'S'+i,brand:'т2'}));
 const staff=Array.from({length:n+1},(_,i)=>({id:'E'+i,name:'Демо Сотрудник '+i,shops:i===n?shops.map(s=>s.code):[shops[i].code]}));
 const scope={period:'2026-12',role,ownerTag,shops,staff,canCards:true,canStaff:true},rows=[],schedule=[];
 for(let i=0;i<n;i++){
  for(let d=1;d<=10;d++)for(let j=0;j<products.length;j++){
   if((d+i+j)%4===0||d===3)continue;
   rows.push({shop:'S'+i,employee:(d+j)%7===0?null:(d+j)%3===0?'E'+n:'E'+i,day:d,product:products[j],quantity:[0,-2,3,1][(i+j+d)%4],ownerTag});
  }
  for(const d of [1,2,4,10,11])schedule.push({employee:'E'+i,shop:'S'+i,day:d,shift:'I'});
 }
 return {scope,packet:{period:scope.period,asOf:'10.12.2026',day:10,rows,schedule,sourceComplete:false}};
}

function packets(role,n){
 const f=fixture(role,n,'DEMO OWNER'),{ownerTag,...scope}=f.scope, reports={};
 for(const by of ['salons','emp'])for(const selection of [null,'S0']){
  const q={by,selection},d=cards(f.packet,f.scope,q);if(!d)throw Error('fixture rejected');reports[JSON.stringify(q)]=d;
 }
 return {scope,asOf:f.packet.asOf,reports};
}
async function run(){
 const sources=await Promise.all(names.map(n=>fs.readFile(path.join(root,'audit-spec',n+'.cjs'),'utf8')));
 const bundle='(()=>{const modules={},cache={};'+sources.map((s,i)=>'modules['+JSON.stringify('./'+names[i]+'.cjs')+']=(require,module,exports)=>{'+s+'\n};').join('\n')+'function require(n){if(cache[n])return cache[n].exports;if(!modules[n])throw Error(n);const m=cache[n]={exports:{}};modules[n](require,m,m.exports);return m.exports;}window.cardsHost=require("./management-cards-host-b5c.cjs");window.cardsClient=require("./management-cards-client-b5c.cjs");})();';
 const html="<!doctype html><html lang=\"ru\" data-pre=\"classic\" data-theme=\"light\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src data:; base-uri 'none'\"><link rel=\"stylesheet\" href=\"/preview.css\"><link rel=\"stylesheet\" href=\"/cards.css\"><script defer src=\"/charts.js\"></script><script defer src=\"/engine.js\"></script><script defer src=\"/bundle.js\"></script></head><body><main id=\"root\"></main></body></html>";
 const assets={'/':['text/html; charset=utf-8',html],'/preview.css':['text/css',await fs.readFile(path.join(root,'q34-preview.css'))],'/cards.css':['text/css',await fs.readFile(path.join(root,'audit-spec/management-cards-preview-b5c.css'))],'/charts.js':['application/javascript',await fs.readFile(path.join(root,'q34-preview-charts.js'))],'/engine.js':['application/javascript',await fs.readFile(path.join(root,'q34-preview-export.js'))],'/bundle.js':['application/javascript',bundle]};
 const server=http.createServer((req,res)=>{const a=assets[req.url];if(!a){res.statusCode=404;res.end();return;}res.setHeader('content-type',a[0]);res.end(a[1]);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 let browser,contexts=0,views=0,cardLayouts=0,downloads=0,images=0,copies=0,pngCopies=0;
 try{
 browser=await chromium.launch({args:['--no-sandbox']});
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const [width,height] of [[320,900],[390,900],[568,320],[900,900],[1440,900]])for(const theme of ['classic','pixel','style','comic'])for(const dark of [false,true]){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
 try{
 const p=await ctx.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();external.push(r.request().url());return r.abort();});
 await p.goto(origin+'/');await p.evaluate(({f,theme,dark})=>{
 document.documentElement.dataset.pre=theme;document.documentElement.dataset.theme=dark?'dark':'light';
 let active=true;const clone=x=>JSON.parse(JSON.stringify(x));
 window.testContext={scope:f.scope,asOf:f.asOf};window.testReports=f.reports;window.testRights={chart:true,card:true,text:true,xlsx:true};
 window.testHost=window.cardsHost.mount(document.querySelector('#root'),{capture:()=>()=>active,readContext:()=>clone(window.testContext),readReport:q=>clone(window.testReports[JSON.stringify({by:q.by,selection:q.selection})]),readRights:()=>clone(window.testRights)},window.Q34PreviewExport,window.Q34PreviewCharts);
 window.testLogout=()=>{active=false;window.testHost.cancel();};
 },{f:packets(role,n),theme,dark});
 const geometry=()=>p.evaluate(()=>{
  const page=document.querySelector('[data-cards-audit]'),grid=page.querySelector('.cards-audit-grid'),cards=[...grid.children],pr=page.getBoundingClientRect();
  const inside=(x,y)=>x.left>=y.left-1&&x.right<=y.right+1;
  const results=cards.map(card=>{
   const body=card.querySelector('.cards-audit-body'),rail=card.querySelector('.cards-audit-actions'),scroll=card.querySelector('.cards-audit-table'),plot=card.querySelector('.chart-plot'),r=card.getBoundingClientRect(),a=rail.getBoundingClientRect(),b=body.getBoundingClientRect(),s=scroll.getBoundingClientRect();
   const controls=[...card.querySelectorAll('button,select')];
   return {id:card.dataset.cardId,contained:inside(r,pr)&&inside(a,r)&&inside(b,r)&&inside(s,r)&&(!plot||inside(plot.getBoundingClientRect(),r)),separate:a.top>=b.bottom-1,scroll:getComputedStyle(scroll).overflowX==='auto',scrolls:scroll.scrollWidth>scroll.clientWidth,nowrap:[...card.querySelectorAll('td.num')].every(x=>getComputedStyle(x).whiteSpace==='nowrap'),buttons:controls.every(x=>{const z=x.getBoundingClientRect();return z.height>=44&&inside(z,r)&&getComputedStyle(x).textAlign==='center'&&x.scrollWidth<=x.clientWidth+1;}),top:r.top,bottom:r.bottom,railTop:a.top,railBottom:a.bottom,color:getComputedStyle(card).backgroundColor};
  });
  const ref=document.createElement('div');ref.className='card';page.append(ref);const color=getComputedStyle(ref).backgroundColor;ref.remove();
  return {results,themeMatch:results.every(x=>x.color===color),noPageOverflow:document.documentElement.scrollWidth<=innerWidth+1&&pr.left>=0&&pr.right<=innerWidth+1,columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,nav:[...page.querySelectorAll('.cards-audit-filters button,.cards-audit-filters select')].every(x=>{const z=x.getBoundingClientRect();return z.height>=44&&inside(z,pr)&&getComputedStyle(x).textAlign==='center';})};
 });
 const shot=path.join(root,'audit-cards-preview-screenshots',role+'-'+width+'x'+height+'-'+theme+'-'+(dark?'dark':'light'));await fs.mkdir(shot,{recursive:true});
 for(const by of ['salons','emp']){
  const initial={by,selection:null};assert.equal(await p.evaluate(q=>window.testHost.load(q).then(x=>x.state),initial),'ready');
  for(const selection of [null,'S0']){
   const q={by,selection};
   if(selection!==null){await p.locator('[data-cards-salon]').selectOption('S0');await p.waitForFunction(()=>document.querySelector('[data-cards-salon]')?.value==='S0'&&document.querySelectorAll('[data-card-id]').length===7);}
   const expected=packets(role,n).reports[JSON.stringify(q)],articles=p.locator('[data-card-id]');
   assert.equal(await articles.count(),7);assert.deepEqual(await articles.evaluateAll(a=>a.map(x=>x.dataset.cardId)),ids);
   const g=await geometry();
   assert.ok(g.themeMatch&&g.noPageOverflow&&g.nav&&g.columns===(width>1000?2:1),JSON.stringify({role,width,theme,dark,by,selection,g}));
   for(const c of g.results)assert.ok(c.contained&&c.separate&&c.scroll&&c.nowrap&&c.buttons,JSON.stringify({role,width,theme,dark,by,selection,c}));
   if(width<=390)assert.ok(g.results.every(c=>c.scrolls),'local table scroll');
   if(width>1000)for(let i=0;i<6;i+=2){const a=g.results[i],b=g.results[i+1];assert.ok(Math.abs(a.top-b.top)<=1&&Math.abs(a.bottom-b.bottom)<=1&&Math.abs(a.railBottom-b.railBottom)<=1,'paired action rails');}
   cardLayouts+=7;
   for(const c of expected.cards){
    const a=p.locator('[data-card-id='+c.id+']');
    assert.deepEqual(await a.locator('tbody th').allTextContents(),c.rows.map(r=>by==='salons'?r.shop.name:r.employee.name));
    assert.equal(await a.locator('[data-cards-export]').count(),by==='salons'?4:3);
    if(by==='salons'){
     const plot=a.locator('.chart-plot');assert.equal(await plot.getAttribute('data-selected'),'10');assert.equal(await plot.locator('[data-index="2"]').count(),0);
     await plot.press('Home');await plot.press('Enter');assert.equal(await plot.getAttribute('data-locked'),'true');assert.equal(await plot.getAttribute('data-selected'),'1');
     const expectedCells=c.rows.map(r=>r.values[0]===null?'—':r.values[0].toLocaleString('ru-RU',{maximumFractionDigits:2}));
     assert.deepEqual(await a.locator('tbody tr td:nth-child(3)').allTextContents(),expectedCells);
     await plot.press('Escape');assert.equal(await plot.getAttribute('data-selected'),'10');
    }else{assert.equal(await a.locator('.chart-plot').count(),0);assert.equal(await a.locator('[data-cards-export=chart]').count(),0);}
   }
   if(by==='salons'){
    const a=p.locator('[data-card-id=screen]'),plot=a.locator('.chart-plot');await plot.scrollIntoViewIfNeeded();const b=await plot.locator('svg').boundingBox();assert.ok(b&&b.width>0);
    const at=i=>b.x+b.width*(20+600/10*(i+.5))/640,y=b.y+b.height/2;
    await p.mouse.move(at(0),y);assert.equal(await plot.getAttribute('data-selected'),'1');
    await p.mouse.click(at(2),y);assert.equal(await plot.getAttribute('data-selected'),'3');assert.equal(await plot.getAttribute('data-locked'),'true');
    await p.mouse.move(at(5),y);assert.equal(await plot.getAttribute('data-selected'),'3');
    assert.equal(await p.locator('[data-card-id=pzu] .chart-plot').getAttribute('data-selected'),'10');
    assert.ok((await a.locator('tbody tr td:nth-child(3)').allTextContents()).every(x=>x==='—'));
   }
   await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:path.join(shot,by+'-'+(selection===null?'all':'selected')+'.png'),animations:'disabled'});views++;
   if(selection!==null&&(width===320||width===1440)){
    for(const id of ['screen','pack']){
     const a=p.locator('[data-card-id='+id+']'),index=by==='salons'?(id==='screen'?2:9):null;
     const event=p.waitForEvent('download',{timeout:15000});await a.locator('[data-cards-export=xlsx]').click();const dl=await event;
     assert.equal(dl.suggestedFilename(),'SUPER-cards-'+id+'-'+by+'-'+(index===2?'03':'10')+'-12-2026-audit.xlsx');
     const bytes=await fs.readFile(await dl.path());assert.equal(bytes.readUInt32LE(0),0x04034b50);downloads++;
    }
    for(const kind of by==='salons'?['chart','card']:['card']){
     const png=await p.evaluate(async({q,kind})=>{const d=window.testReports[JSON.stringify(q)],c=window.cardsClient.exportFor(d,window.testContext.scope,q,'screen',q.by==='salons'?2:null,kind,window.testRights,window.Q34PreviewExport,document,window.Q34PreviewCharts.geometry);const b=await new Promise(r=>c.toBlob(r,'image/png'));return b?{size:b.size,type:b.type}:null;},{q,kind});
     assert.ok(png&&png.type==='image/png'&&png.size>100);images++;
    }
   }
   if(selection!==null&&width===1440){
    await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});const a=p.locator('[data-card-id=screen]');
    await a.locator('[data-cards-export=text]').click();await p.getByText('Текст скопирован',{exact:true}).waitFor({timeout:15000});
    const copied=await p.evaluate(()=>navigator.clipboard.readText());assert.ok(copied.includes(expected.notice)&&copied.includes(by==='salons'?'Выбранная дата: 03.12.2026':'знаменатель предварительный'));copies++;
    for(const kind of by==='salons'?['chart','card']:['card']){
     await a.locator('[data-cards-export='+kind+']').click();await p.getByText('Изображение скопировано',{exact:true}).waitFor({timeout:15000});
     const png=await p.evaluate(async()=>{for(const item of await navigator.clipboard.read())if(item.types.includes('image/png')){const b=await item.getType('image/png');return {size:b.size,signature:Array.from(new Uint8Array(await b.slice(0,8).arrayBuffer()))};}return null;});
     assert.ok(png&&png.size>100);assert.deepEqual(png.signature,[137,80,78,71,13,10,26,10]);pngCopies++;
    }
   }
  }
 }
 // Revocation and permission-denied view: remove staff data before sending.
 await p.evaluate(()=>{window.testRights.text=false;});assert.equal(await p.evaluate(()=>window.testHost.exportAction('screen','text').then(x=>x.state)),'forbidden');assert.equal(await p.locator('[data-card-id]').count(),0);
 await p.evaluate(()=>{window.testContext.scope.canStaff=false;window.testContext.scope.staff=[];delete window.testReports[JSON.stringify({by:'emp',selection:null})];delete window.testReports[JSON.stringify({by:'emp',selection:'S0'})];});
 assert.equal(await p.evaluate(()=>window.testHost.load({by:'emp',selection:null}).then(x=>x.state)),'forbidden');
 assert.equal(await p.evaluate(()=>window.testHost.load({by:'salons',selection:null}).then(x=>x.state)),'ready');
 assert.equal(await p.locator('[data-cards-by=emp]').count(),0);assert.equal(await p.locator('[data-cards-export=text]').count(),0);assert.ok(!(await p.locator('[data-cards-audit]').innerText()).includes('Демо Сотрудник'));
 await p.evaluate(()=>window.testLogout());assert.equal(await p.locator('[data-card-id]').count(),0);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);contexts++;
 }finally{await ctx.close();}
 }
 return {contexts,views,cardLayouts,downloads,images,copies,pngCopies};
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
module.exports={run,packets};
if(require.main===module)run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});

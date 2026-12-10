'use strict';
// Local-only native regression with synthetic role fixtures.
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),names=['management-month-b2a','management-trend-b4a','management-trend-client-b4b','management-trend-controller-b4c','management-trend-view-b4c','management-trend-host-b4c'];
const ids=['phones','acc','serv','sim','ins'],clone=x=>JSON.parse(JSON.stringify(x));
function fixture(role,n){
 const shops=Array.from({length:n},(_,i)=>({name:'Демо '+i,code:'S'+i,brand:'т2'})),scope={period:'2026-12',role,shops,canResults:true,canPlan:true};
 const snapshot={format:'management-snapshot-audit-v1',period:scope.period,asOf:'10.12.2026',day:10,role,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:Array.from({length:31},(_,i)=>i===30?null:(i+1)/31),conversionDaily:Array(31).fill(.03)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map((k,j)=>{
 const values=Array.from({length:10},(_,d)=>d===2||d===9?null:(i+d+j)%4===0?0:(i+d+j)%3===0?-5:(i+d+j)%5===0?null:i+d+j+1),known=values.filter(x=>x!==null);
 return [k,{unit:k==='sim'?'count':'rub',monthly:i===0?0:100+i,planState:'matched',days:values.map((v,d)=>({day:d+1,value:v,observation:v===null?'unknown':'observed_raw',comparison:v===null?'both_absent':'raw_only'})),observedDays:known.length,observedSubtotal:known.length?known.reduce((a,b)=>a+b,0):null,fact:null,pct:null,forecast:null,complete:false}];}))}))};
 return {scope,snapshot};
}

async function run(){
 const sources=await Promise.all(names.map(n=>fs.readFile(path.join(root,'audit-spec',n+'.cjs'),'utf8')));
 const bundle='(()=>{const modules={},cache={};'+sources.map((s,i)=>'modules['+JSON.stringify('./'+names[i]+'.cjs')+']=(require,module,exports)=>{'+s+'\n};').join('\n')+'function require(n){if(cache[n])return cache[n].exports;if(!modules[n])throw Error(n);const m=cache[n]={exports:{}};modules[n](require,m,m.exports);return m.exports;}window.trendHost=require("./management-trend-host-b4c.cjs");window.trendClient=require("./management-trend-client-b4b.cjs");})();';
 const html="<!doctype html><html lang=\"ru\" data-pre=\"classic\" data-theme=\"light\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src data:; base-uri 'none'\"><link rel=\"stylesheet\" href=\"/preview.css\"><link rel=\"stylesheet\" href=\"/trend.css\"><script defer src=\"/charts.js\"></script><script defer src=\"/engine.js\"></script><script defer src=\"/bundle.js\"></script></head><body><main id=\"root\"></main></body></html>";
 const assets={'/':['text/html; charset=utf-8',html],'/preview.css':['text/css',await fs.readFile(path.join(root,'q34-preview.css'))],'/trend.css':['text/css',await fs.readFile(path.join(root,'audit-spec/management-trend-preview-b4c.css'))],'/charts.js':['application/javascript',await fs.readFile(path.join(root,'q34-preview-charts.js'))],'/engine.js':['application/javascript',await fs.readFile(path.join(root,'q34-preview-export.js'))],'/bundle.js':['application/javascript',bundle]};
 const server=http.createServer((req,res)=>{const a=assets[req.url];if(!a){res.statusCode=404;res.end();return;}res.setHeader('content-type',a[0]);res.end(a[1]);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 let browser,contexts=0,views=0,downloads=0,images=0,copies=0,pngCopies=0;
 try{
 browser=await chromium.launch({args:['--no-sandbox']});
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const [width,height] of [[320,900],[390,900],[568,320],[900,900],[1440,900]])for(const theme of ['classic','pixel','style','comic'])for(const dark of [false,true]){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
 try{
 const p=await ctx.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();external.push(r.request().url());return r.abort();});
 await p.goto(origin+'/');await p.evaluate(({f,theme,dark})=>{
 document.documentElement.dataset.pre=theme;document.documentElement.dataset.theme=dark?'dark':'light';
 let active=true;const clone=x=>JSON.parse(JSON.stringify(x));
 window.testContext={scope:f.scope,asOf:f.snapshot.asOf};window.testSnapshot=f.snapshot;window.testRights={chart:true,card:true,text:true,xlsx:true};
 window.testHost=window.trendHost.mount(document.querySelector('#root'),{capture:()=>()=>active,readContext:()=>clone(window.testContext),readSnapshot:()=>clone(window.testSnapshot),readRights:()=>clone(window.testRights)},window.Q34PreviewExport,window.Q34PreviewCharts);
 window.testLogout=()=>{active=false;window.testHost.cancel();};
 },{f:fixture(role,n),theme,dark});
 const geometry=()=>p.evaluate(()=>{
 const card=document.querySelector('[data-trend-audit]'),plot=card.querySelector('.chart-plot'),scroll=card.querySelector('.table'),rail=card.querySelector('.export-controls'),filters=card.querySelector('.trend-filters'),r=card.getBoundingClientRect(),s=scroll.getBoundingClientRect(),a=rail.getBoundingClientRect(),t=filters.getBoundingClientRect(),g=plot.getBoundingClientRect();
 const inside=(x,y)=>x.left>=y.left-1&&x.right<=y.right+1;
 const controls=Array.from(card.querySelectorAll('button,select')).map(x=>{const q=x.getBoundingClientRect();return {height:q.height,left:q.left,right:q.right,align:getComputedStyle(x).textAlign};});
 const probe=document.createElement('div');probe.style.backgroundColor='var(--card)';document.body.append(probe);const themeMatch=getComputedStyle(card).backgroundColor===getComputedStyle(probe).backgroundColor;probe.remove();
 return {contained:r.left>=-1&&r.right<=innerWidth+1&&inside(s,r)&&inside(a,r)&&inside(t,r)&&inside(g,r),noPageOverflow:document.documentElement.scrollWidth<=innerWidth+1,localScroll:getComputedStyle(scroll).overflowX==='auto',scrolls:scroll.scrollWidth>scroll.clientWidth,separate:a.top>=s.bottom-1&&s.top>=g.bottom-1&&g.top>=t.bottom-1,nowrap:Array.from(card.querySelectorAll('td.num')).every(x=>getComputedStyle(x).whiteSpace==='nowrap'),buttons:controls.every(x=>x.height>=44&&x.align==='center'&&x.left>=r.left-1&&x.right<=r.right+1),themeMatch};
 });
 const shot=path.join(root,'audit-trend-preview-screenshots',role+'-'+width+'x'+height+'-'+theme+'-'+(dark?'dark':'light'));await fs.mkdir(shot,{recursive:true});
 for(const canPlan of [true,false])for(const mode of ['daily','cumulative']){
 const q={selection:null,metric:'phones',mode};
 const loaded=await p.evaluate(async({q,canPlan})=>{window.testContext.scope.canPlan=canPlan;return window.testHost.load(q);},{q,canPlan});assert.equal(loaded.state,'ready');
 const g=await geometry();assert.ok(g.contained&&g.noPageOverflow&&g.localScroll&&g.separate&&g.nowrap&&g.buttons&&g.themeMatch,JSON.stringify({role,width,theme,dark,mode,canPlan,g}));if(width<=390)assert.ok(g.scrolls);
 const plot=p.locator('.chart-plot');assert.equal(await plot.getAttribute('data-selected'),'10');assert.equal(await p.locator('tbody tr').count(),31);
 assert.equal(await p.locator('thead th').filter({hasText:'Ориентир'}).count(),canPlan?1:0);
 assert.equal(await p.locator('.chart-key').count(),canPlan&&mode==='cumulative'?2:1);
 assert.equal(await p.locator('.chart-plot .estimate[data-index="2"]').count(),0);
 assert.equal(await p.locator('.chart-plot .estimate[data-index="9"]').count(),0);
 await plot.scrollIntoViewIfNeeded();const b=await plot.locator('svg').boundingBox();assert.ok(b&&b.width>0);
 const at=i=>b.x+b.width*(20+600/31*(i+.5))/640,y=b.y+b.height/2;
 await p.mouse.move(at(0),y);assert.equal(await plot.getAttribute('data-selected'),'1');
 await p.mouse.click(at(2),y);assert.equal(await plot.getAttribute('data-locked'),'true');assert.equal(await plot.getAttribute('data-selected'),'3');
 await p.mouse.move(at(5),y);assert.equal(await plot.getAttribute('data-selected'),'3');
 await plot.press('ArrowRight');assert.equal(await plot.getAttribute('data-selected'),'4');await plot.press('Escape');assert.equal(await plot.getAttribute('data-selected'),'10');assert.equal(await plot.getAttribute('data-locked'),'false');
 await plot.press('Home');await plot.press('Enter');assert.equal(await plot.getAttribute('data-selected'),'1');
 await p.locator('select[aria-label="Салон"]').selectOption('S0');await p.locator('.chart h3').filter({hasText:'Демо 0'}).waitFor();
 await p.locator('select[aria-label="Направление"]').selectOption('sim');await p.locator('.chart h3').filter({hasText:'SIM'}).waitFor();
 await plot.press('Home');await plot.press('Enter');assert.equal(await plot.getAttribute('data-locked'),'true');assert.equal(await p.locator('tbody tr[aria-selected=true] th').innerText(),'01.12.2026');
 await p.screenshot({path:path.join(shot,mode+'-'+(canPlan?'plan':'redacted')+'.png'),animations:'disabled'});views++;
 if(canPlan&&(width===320||width===1440)){
 const event=p.waitForEvent('download',{timeout:15000});await p.locator('[data-trend-export=xlsx]').click();const dl=await event;assert.equal(dl.suggestedFilename(),'SUPER-trend-sim-'+mode+'-01-12-2026-audit.xlsx');const bytes=await fs.readFile(await dl.path());assert.equal(bytes.readUInt32LE(0),0x04034b50);downloads++;
 for(const kind of ['chart','card']){
 const png=await p.evaluate(async({mode,kind})=>{const c=window.trendClient.exportFor(window.testSnapshot,window.testContext.scope,{selection:'S0',metric:'sim',mode},{index:0,locked:true},kind,window.testRights,window.Q34PreviewExport,document,window.Q34PreviewCharts.geometry);const b=await new Promise(r=>c.toBlob(r,'image/png'));return b?{size:b.size,type:b.type}:null;},{mode,kind});assert.ok(png&&png.type==='image/png'&&png.size>100);images++;
 }
 }
 if(width===1440){
 await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});
 await p.locator('[data-trend-export=text]').click();await p.getByText('Текст скопирован',{exact:true}).waitFor({timeout:15000});
 const copied=await p.evaluate(()=>navigator.clipboard.readText());assert.ok(copied.includes('Выбранная дата: 01.12.2026')&&copied.includes('Демо 0')&&!copied.includes('Демо 1'));assert.equal(copied.includes('Календарный ориентир'),canPlan);copies++;
 for(const kind of ['chart','card']){
 await p.locator('[data-trend-export='+kind+']').click();await p.getByText('Изображение скопировано',{exact:true}).waitFor({timeout:15000});
 const png=await p.evaluate(async()=>{for(const item of await navigator.clipboard.read())if(item.types.includes('image/png')){const b=await item.getType('image/png');return {size:b.size,signature:Array.from(new Uint8Array(await b.slice(0,8).arrayBuffer()))};}return null;});
 assert.ok(png&&png.size>100);assert.deepEqual(png.signature,[137,80,78,71,13,10,26,10]);pngCopies++;
 }
 }
 }
 await p.evaluate(()=>{window.testRights.text=false;});assert.equal(await p.evaluate(()=>window.testHost.exportAction('text')).then(x=>x.state),'forbidden');assert.equal(await p.locator('[data-trend-audit]').count(),0);
 await p.evaluate(()=>window.testLogout());assert.equal(await p.locator('.chart-plot').count(),0);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);contexts++;
 }finally{await ctx.close();}
 }
 return {contexts,views,downloads,images,copies,pngCopies};
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
module.exports={run,fixture};
if(require.main===module)run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});

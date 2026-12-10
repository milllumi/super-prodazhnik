'use strict';
// Native local-only analytics regression; browser receives synthetic redacted packets only.
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),{chromium}=require('playwright');
const {fixture}=require('../audit-spec/management-trend-b4a.test.cjs'),{analytics}=require('../audit-spec/management-analytics-b6a.cjs'),{staffContribution:staff}=require('../audit-spec/management-staff-contribution-b6b.cjs'),{tariffKpi:sim}=require('../audit-spec/management-sim-kpi-b6b.cjs'),combined=require('../audit-spec/management-analytics-combined-b6c.cjs');
const root=path.resolve(__dirname,'..'),names=['management-analytics-client-b6c','management-analytics-secondary-b6c','management-analytics-combined-b6c','management-analytics-export-b6c','management-analytics-export-controller-b6c','management-analytics-view-b6c','management-analytics-host-b6c','management-analytics-loader-b6c'];
function packetSet(role,n,fixture,analytics,staff,sim,combined){
 const f=fixture(role,n),shops=f.scope.shops,base={period:f.scope.period,role,shops},packets={},expected={},sections=['daily','weekly','risk','staff','staffSalons','tariffs','tariffSalons','simKpi','barakat'];
 for(const [mode,canPlan,canStaff,canSim,available] of [['all',true,true,true,true],['selected',false,true,true,true],['denied',false,false,false,false],['unavailable',true,true,true,false]]){
 const q={selection:mode==='selected'?'S0':null,metric:'phones',week:null,riskState:'all'},source={...base,canPace:true,canPlan,canRisk:true,canStaff,canSim},cutoffs={pace:f.snapshot.asOf,staff:available&&canStaff?'08.12.2026':null,sim:available&&canSim?'09.12.2026':null},roster=shops.flatMap(sh=>Array.from({length:6},(_,i)=>({name:'Демо сотрудник '+i,shop:sh.code}))),scope={...source,cutoffs,staff:cutoffs.staff?roster.filter(r=>q.selection===null||r.shop===q.selection):[]},p={period:base.period,sourceComplete:false},rights={chart:true,card:true,text:true,xlsx:true};
 const data={pace:analytics(f.snapshot,source,q),staff:cutoffs.staff?staff({...p,day:8,asOf:cutoffs.staff,roster,rows:roster.map((r,i)=>({...r,ownerTag:'DEMO',day:8,metric:'phones',value:i-1}))},{...base,ownerTag:'DEMO',canStaff:true},{selection:q.selection}):null,sim:cutoffs.sim?sim({...p,day:9,asOf:cutoffs.sim,rows:shops.flatMap((sh,i)=>[{shop:sh.code,ownerTag:'DEMO',day:9,product:'T',quantity:i-1},{shop:sh.code,ownerTag:'DEMO',day:1,product:'X 1 2 3 4 5 6 7 "БАРАКАТ"',quantity:2}]),tariffs:[{product:'T',group:'Premium'}],exclusions:[]},{...base,ownerTag:'DEMO',canSim:true},{selection:q.selection}):null};
 if(!combined.compose(data,scope,q))throw Error('fixture rejected '+mode);
 packets[mode]={revision:'synthetic-'+mode,data,scope,query:q,rights};
 expected[mode]=Object.fromEntries(sections.map(section=>[section,combined.model(data,scope,q,section,'text',rights)]));
 }
 return {packets,expected};
}
async function run(){
 const sources=await Promise.all(names.map(n=>fs.readFile(path.join(root,'audit-spec',n+'.cjs'),'utf8')));
 const bundle='(()=>{const modules={},cache={};'+sources.map((s,i)=>'modules['+JSON.stringify('./'+names[i]+'.cjs')+']=(require,module,exports)=>{'+s+'\n};').join('\n')+'function require(n){if(cache[n])return cache[n].exports;if(!modules[n])throw Error(n);const m=cache[n]={exports:{}};modules[n](require,m,m.exports);return m.exports;}window.analyticsHost=require("./management-analytics-host-b6c.cjs");window.analyticsLoader=require("./management-analytics-loader-b6c.cjs");window.analyticsExport=require("./management-analytics-export-b6c.cjs");})();';
 const sourceHTML=await fs.readFile(path.join(root,'q34-preview.html'),'utf8'),markup=sourceHTML.slice(sourceHTML.indexOf('<header'),sourceHTML.indexOf('<noscript>'));
 assert.ok(markup.includes('id="loader"')&&markup.includes('id="logo"')&&markup.includes('id="root"'));
 const html='<!doctype html><html lang="ru" data-pre="classic" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; img-src \'self\' data:; connect-src \'none\'; base-uri \'none\'"><link rel="stylesheet" href="/preview.css"><link rel="stylesheet" href="/analytics.css"><script defer src="/charts.js"></script><script defer src="/engine.js"></script><script defer src="/bundle.js"></script></head><body>'+markup+'</body></html>';
 const assets={'/':['text/html; charset=utf-8',html],'/preview.css':['text/css',await fs.readFile(path.join(root,'q34-preview.css'))],'/analytics.css':['text/css',await fs.readFile(path.join(root,'audit-spec/management-analytics-preview-b6c.css'))],'/charts.js':['application/javascript',await fs.readFile(path.join(root,'q34-preview-charts.js'))],'/engine.js':['application/javascript',await fs.readFile(path.join(root,'q34-preview-export.js'))],'/bundle.js':['application/javascript',bundle],'/icons/apple-touch-icon.png':['image/png',await fs.readFile(path.join(root,'icons/apple-touch-icon.png'))]};
 const server=http.createServer((req,res)=>{const a=assets[req.url];if(!a){res.statusCode=404;res.end();return;}res.setHeader('content-type',a[0]);res.end(a[1]);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const counts={contexts:0,views:0,downloads:0,images:0,textCopies:0,pngCopies:0,loaderChecks:0,raceChecks:0,denialChecks:0},sections=['daily','weekly','risk','staff','staffSalons','tariffs','tariffSalons','simKpi','barakat'];
 let browser;
 try{
 browser=await chromium.launch({args:['--no-sandbox']});
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const {packets,expected}=packetSet(role,n,fixture,analytics,staff,sim,combined);
 for(const [width,height] of [[320,900],[390,900],[568,320],[900,900],[1440,900]])for(const theme of ['classic','pixel','style','comic'])for(const dark of [false,true]){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
 try{
 const p=await ctx.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();external.push(r.request().url());return r.abort();});
 await p.goto(origin+'/');await p.evaluate(({packets,theme,dark})=>{
  document.documentElement.dataset.pre=theme;document.documentElement.dataset.theme=dark?'dark':'light';
  const root=document.querySelector('#root'),top=document.querySelector('.top'),shared=document.querySelector('#loader');shared.querySelector('.loader-logo').append(document.querySelector('#logo').content.cloneNode(true));
  let active=true;window.testMode='all';window.testPackets=packets;window.testDelay=null;window.testPending=[];window.testError=false;const copy=x=>JSON.parse(JSON.stringify(x)),packet=q=>{const x=window.testPackets[window.testMode];if(JSON.stringify(x.query)!==JSON.stringify(q))throw Error('query mismatch');return copy(x);};
  const providers={capture:()=>()=>active,readContext:q=>packet(q).scope,readRights:q=>packet(q).rights,current:packet,readReport:q=>{const {revision,data}=packet(q);if(window.testError)throw Error('synthetic unavailable');if(window.testDelay){return new Promise(resolve=>window.testPending.push(()=>resolve({revision,data})));}return {revision,data};}};
  const loader=window.analyticsLoader.create(shared,root,top,()=>new Promise(resolve=>{const t=setTimeout(resolve,100);requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(t);resolve();}));}));
  window.testHost=window.analyticsHost.mount(root,providers,window.Q34PreviewExport,window.Q34PreviewCharts,loader);
  window.testLoad=(mode,section)=>{window.testMode=mode;return window.testHost.load(window.testPackets[mode].query,section);};window.testLogout=()=>{active=false;return window.testHost.checkSession();};
 },{packets,theme,dark});
 const shot=path.join(root,'audit-analytics-preview-screenshots',role+'-'+width+'x'+height+'-'+theme+'-'+(dark?'dark':'light'));await fs.mkdir(shot,{recursive:true});
 const load=(mode,section)=>p.evaluate(({mode,section})=>window.testLoad(mode,section).then(x=>x.state),{mode,section});
 const geometry=()=>p.evaluate(()=>{
 const page=document.querySelector('[data-analytics-audit]'),card=page.querySelector('article'),body=card.querySelector('.analytics-audit-body'),rail=card.querySelector('.analytics-audit-actions'),scroll=card.querySelector('.analytics-audit-table'),plot=card.querySelector('.chart-plot'),pr=page.getBoundingClientRect(),r=card.getBoundingClientRect(),a=rail.getBoundingClientRect(),b=body.getBoundingClientRect(),s=scroll.getBoundingClientRect(),inside=(x,y)=>x.left>=y.left-1&&x.right<=y.right+1;
 const probe=document.createElement('div');probe.className='card';page.append(probe);const themeMatch=getComputedStyle(card).backgroundColor===getComputedStyle(probe).backgroundColor;probe.remove();
 return {themeMatch,contained:inside(r,pr)&&inside(a,r)&&inside(b,r)&&inside(s,r)&&(!plot||inside(plot.getBoundingClientRect(),r)),separate:a.top>=b.bottom-1,localScroll:getComputedStyle(scroll).overflowX==='auto',nowrap:[...card.querySelectorAll('td.num')].every(x=>getComputedStyle(x).whiteSpace==='nowrap'),controls:[...page.querySelectorAll('button,select')].every(x=>{const z=x.getBoundingClientRect();return z.height>=44&&inside(z,pr)&&getComputedStyle(x).textAlign==='center'&&x.scrollWidth<=x.clientWidth+1;}),noPageOverflow:document.documentElement.scrollWidth<=innerWidth+1&&pr.left>=0&&pr.right<=innerWidth+1};
 });
 // Real report overlay: hold one request while checking actual logo and reduced motion.
 await p.evaluate(()=>{window.testDelay=true;window.firstLoad=window.testLoad('all','daily');});
 await p.waitForFunction(()=>window.testPending.length===1);assert.equal(await p.locator('#loader').isVisible(),true);assert.equal(await p.locator('#loader').getAttribute('data-mode'),'report');
 const loader=await p.evaluate(()=>{const l=document.querySelector('#loader'),logo=l.querySelector('img'),t=l.querySelector('.loader-track>span');return {loaded:logo.complete&&logo.naturalWidth>0,root:document.querySelector('#root').inert,top:document.querySelector('.top').inert,motion:getComputedStyle(t).animationName,logoMotion:getComputedStyle(logo).animationName,rect:l.getBoundingClientRect().toJSON()};});
 assert.ok(loader.loaded&&loader.root&&loader.top&&loader.motion==='none'&&loader.logoMotion==='none'&&loader.rect.width>=width-1&&loader.rect.height>=height-1,JSON.stringify(loader));await p.screenshot({path:path.join(shot,'loader.png'),animations:'disabled'});counts.loaderChecks++;
 await p.evaluate(()=>{window.testDelay=false;window.testPending.shift()();});assert.equal(await p.evaluate(()=>window.firstLoad.then(x=>x.state)),'ready');assert.equal(await p.locator('#loader').isVisible(),false);assert.equal(await p.locator('#root').evaluate(x=>x.inert),false);
 for(const mode of ['all','selected'])for(const section of sections){
 assert.equal(await load(mode,section),'ready');const m=expected[mode][section],label=' '+role+' '+width+' '+theme+' '+dark+' '+mode+' '+section,g=await geometry();
 assert.ok(Object.values(g).every(Boolean),JSON.stringify({label,g}));
 const a=p.locator('[data-analytics-card='+section+']');assert.equal(await a.count(),1);assert.deepEqual(await a.locator('thead th').allTextContents(),m.table.headers);
 for(let start=0;start<Math.max(1,m.table.rows.length);start+=50){const cells=await a.locator('tbody tr').evaluateAll(rows=>rows.map(r=>Array.from(r.cells,x=>x.textContent)));assert.deepEqual(cells,m.table.rows.slice(start,start+50).map(r=>r.map(v=>v===null?'—':String(v))));if(start+50<m.table.rows.length)await a.locator('[data-analytics-table-page=next]').click();}
 assert.equal(await a.locator('[data-analytics-export]').count(),m.chart?4:3);
 if(m.m){const plot=a.locator('.chart-plot');assert.equal(await plot.getAttribute('data-selected'),String(m.selected+1));assert.equal(await plot.locator('[data-index="2"]').count(),0);await plot.press('Home');await plot.press('Enter');assert.equal(await plot.getAttribute('data-locked'),'true');await plot.press('Escape');assert.equal(await plot.getAttribute('data-selected'),String(m.selected+1));await plot.scrollIntoViewIfNeeded();const bb=await plot.locator('svg').boundingBox();assert.ok(bb&&bb.width>0);const x=i=>bb.x+bb.width*(20+600/m.m.labels.length*(i+.5))/640,y=bb.y+bb.height/2;await p.mouse.move(x(0),y);assert.equal(await plot.getAttribute('data-selected'),'1');await p.mouse.click(x(2),y);assert.equal(await plot.getAttribute('data-selected'),'3');assert.equal(await plot.getAttribute('data-locked'),'true');assert.ok((await a.locator('.chart-detail').innerText()).includes('—'));}
 else assert.equal(await a.locator('svg').count(),0);
 await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:path.join(shot,mode+'-'+section+'.png'),animations:'disabled'});counts.views++;
 if(mode==='selected'&&(width===320||width===1440)){
 const event=p.waitForEvent('download',{timeout:15000});await a.locator('[data-analytics-export=xlsx]').click();const dl=await event;assert.equal(dl.suggestedFilename(),'SUPER-analytics-'+section+'-'+packets[mode].scope.cutoffs[['daily','weekly','risk'].includes(section)?'pace':section.startsWith('staff')?'staff':'sim'].replace(/\./g,'-')+'-audit.xlsx');const bytes=await fs.readFile(await dl.path());assert.equal(bytes.readUInt32LE(0),0x04034b50);counts.downloads++;
 for(const kind of m.chart?['chart','card']:['card']){const result=await p.evaluate(async({section,kind})=>{const v=window.testPackets[window.testMode],o=window.analyticsExport.exportFor(v.data,v.scope,v.query,section,kind,v.rights,kind==='card'?0:null,window.Q34PreviewExport,window.Q34PreviewCharts.geometry,document,['daily','barakat'].includes(section)?{index:2,locked:true}:null);if(o?.state!=='ready')return {state:o?.state};const b=await new Promise(r=>o.canvas.toBlob(r,'image/png'));return b?{size:b.size,signature:Array.from(new Uint8Array(await b.slice(0,8).arrayBuffer())),width:o.canvas.width,height:o.canvas.height}:null;},{section,kind});assert.ok(result&&result.size>100&&result.width*result.height<=16000000,JSON.stringify(result));assert.deepEqual(result.signature,[137,80,78,71,13,10,26,10]);counts.images++;}
 }
 if(mode==='selected'&&width===1440){await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});await a.locator('[data-analytics-export=text]').click();await p.getByText('Текст скопирован',{exact:true}).waitFor();const copy=await p.evaluate(()=>navigator.clipboard.readText());assert.ok(copy.includes('Источник раздела:')&&(!m.chart||copy.includes('Выбранная дата: 03.12.2026')));counts.textCopies++;
 for(const kind of m.chart?['chart','card']:['card']){await a.locator('[data-analytics-export='+kind+']').click();await p.getByText('Изображение скопировано',{exact:true}).waitFor();const png=await p.evaluate(async()=>{for(const item of await navigator.clipboard.read())if(item.types.includes('image/png')){const b=await item.getType('image/png');return Array.from(new Uint8Array(await b.slice(0,8).arrayBuffer()));}return null;});assert.deepEqual(png,[137,80,78,71,13,10,26,10]);counts.pngCopies++;}
 }
 }
 // Races and retry. A late all-salons packet may never replace the selected salon.
 await p.evaluate(()=>{window.testDelay=true;window.oldLoad=window.testLoad('all','daily');});await p.waitForFunction(()=>window.testPending.length===1);
 await p.evaluate(()=>{window.testDelay=false;});assert.equal(await load('selected','weekly'),'ready');await p.evaluate(()=>window.testPending.shift()());assert.equal(await p.evaluate(()=>window.oldLoad.then(x=>x.state)),'stale');assert.equal(await p.locator('[data-analytics-salon]').inputValue(),'S0');assert.equal(await p.locator('#loader').isVisible(),false);counts.raceChecks++;
 await p.evaluate(()=>{window.testError=true;});assert.equal(await load('all','daily'),'unavailable');assert.equal(await p.locator('#loader').isVisible(),false);await p.evaluate(()=>{window.testError=false;});assert.equal(await p.evaluate(()=>window.testHost.retry().then(x=>x.state)),'ready');
 assert.equal(await load('unavailable','staff'),'source_unavailable');assert.equal(await p.locator('[data-analytics-export]').count(),0);assert.equal(await p.locator('tbody').count(),0);
 assert.equal(await load('denied','staff'),'forbidden');assert.equal(await load('denied','daily'),'ready');assert.equal(await p.locator('[data-analytics-section=staff]').count(),0);assert.equal(await p.locator('[data-analytics-section=barakat]').count(),0);counts.denialChecks++;
 await p.evaluate(()=>{window.testPackets.denied.rights.text=false;});assert.equal(await p.evaluate(()=>window.testHost.exportAction('text').state),'stale');assert.equal(await p.locator('[data-analytics-audit]').count(),0);await p.evaluate(()=>window.testLogout());
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);counts.contexts++;
 }finally{await ctx.close();}
 }}
 return counts;
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
module.exports={run,packetSet};
if(require.main===module)run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});

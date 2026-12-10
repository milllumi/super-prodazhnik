'use strict';
// Browser regression for the isolated monthly host. No public page or live data.
// Run with the existing Playwright Chromium version. Local HTTP fixture only.
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),names=['management-month-b2a','management-month-client-b2b','management-month-view-b2c','management-month-controller-b2c','management-month-host-b2c'];
const ids=['phones','acc','serv','sim','ins'];
function fixture(role,n){
 const shops=Array.from({length:n},(_,i)=>({name:'Демо салон '+(i+1),code:'demo-'+(i+1),brand:'т2'})),scope={period:'2026-12',role,shops};
 const snapshot={format:'management-snapshot-audit-v1',period:scope.period,asOf:'10.12.2026',day:10,role,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:Array(31).fill(null),conversionDaily:Array(31).fill(.03)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map(k=>{const v=[0,-5,1234567.89][i]??null;return [k,{unit:k==='sim'?'count':'rub',monthly:i===0?0:1000000,planState:'matched',days:Array.from({length:10},(_,j)=>({day:j+1,value:j===0?v:null,observation:j===0&&v!==null?'observed_raw':'unknown',comparison:j===0&&v!==null?'raw_only':'both_absent'})),observedDays:v===null?0:1,observedSubtotal:v,fact:null,pct:null,forecast:null,complete:false}];}))}))};
 return {scope,snapshot};
}
async function run(){
 const sources=await Promise.all(names.map(n=>fs.readFile(path.join(root,'audit-spec',n+'.cjs'),'utf8')));
 // Bundle actual CommonJS candidates only inside this local test server.
 const bundle='(()=>{const modules={},cache={};'+sources.map((s,i)=>'modules['+JSON.stringify('./'+names[i]+'.cjs')+']=(require,module,exports)=>{'+s+'\n};').join('\n')+'function require(n){if(cache[n])return cache[n].exports;if(!modules[n])throw Error(n);const m=cache[n]={exports:{}};modules[n](require,m,m.exports);return m.exports;}window.monthSpec=require("./management-month-b2a.cjs");window.monthHost=require("./management-month-host-b2c.cjs");window.monthView=require("./management-month-view-b2c.cjs");})();';
 const html="<!doctype html><html lang=\"ru\" data-pre=\"classic\" data-theme=\"light\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src data:; base-uri 'none'\"><link rel=\"stylesheet\" href=\"/preview.css\"><link rel=\"stylesheet\" href=\"/month.css\"><script defer src=\"/engine.js\"></script><script defer src=\"/bundle.js\"></script></head><body><main id=\"root\"></main></body></html>";
 const assets={'/':['text/html; charset=utf-8',html],'/preview.css':['text/css',await fs.readFile(path.join(root,'q34-preview.css'))],'/month.css':['text/css',await fs.readFile(path.join(root,'audit-spec/management-month-preview-b2c.css'))],'/engine.js':['application/javascript',await fs.readFile(path.join(root,'q34-preview-export.js'))],'/bundle.js':['application/javascript',bundle]};
 const server=http.createServer((req,res)=>{const a=assets[req.url];if(!a){res.statusCode=404;res.end();return;}res.setHeader('content-type',a[0]);res.end(a[1]);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 let browser,scenarios=0,exports=0;
 try{
 browser=await chromium.launch({args:['--no-sandbox']});
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const [width,height] of [[320,900],[390,900],[568,320],[900,900],[1440,900]])for(const theme of ['classic','pixel','style','comic'])for(const dark of [false,true]){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
 try{
 const p=await ctx.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();external.push(r.request().url());return r.abort();});
 await p.goto(origin+'/');await p.evaluate(async({fixture,theme,dark})=>{
 document.documentElement.dataset.pre=theme;document.documentElement.dataset.theme=dark?'dark':'light';
 let active=true;const clone=x=>JSON.parse(JSON.stringify(x));
 const scope=fixture.scope,report=window.monthSpec.month(fixture.snapshot,scope);
 window.testRights={text:true,xlsx:true,png:true};
 window.testHost=window.monthHost.mount(document.querySelector('#root'),{capture:()=>()=>active,readScope:()=>clone(scope),readReport:()=>clone(report),readRights:()=>clone(window.testRights)},window.Q34PreviewExport);
 window.testLogout=()=>{active=false;window.testHost.cancel();};
 if((await window.testHost.load()).state!=='ready')throw Error('load');
 },{fixture:fixture(role,n),theme,dark});
 const geometry=()=>p.evaluate(()=>{
 const card=document.querySelector('[data-month-audit]'),scroll=card.querySelector('.dm-scroll'),table=card.querySelector('.dm-table'),rail=card.querySelector('.dm-tools'),toolbar=card.querySelector('.dm-toolbar'),r=card.getBoundingClientRect(),s=scroll.getBoundingClientRect(),a=rail.getBoundingClientRect(),t=toolbar.getBoundingClientRect();
 const controls=Array.from(card.querySelectorAll('button,select')).map(x=>{const q=x.getBoundingClientRect();return {height:q.height,left:q.left,right:q.right,top:q.top,bottom:q.bottom,align:getComputedStyle(x).textAlign};});
 return {contained:r.left>=-1&&r.right<=innerWidth+1&&s.left>=r.left-1&&s.right<=r.right+1&&a.left>=r.left-1&&a.right<=r.right+1&&t.left>=r.left-1&&t.right<=r.right+1,
 noPageOverflow:document.documentElement.scrollWidth<=innerWidth+1,scrolls:scroll.scrollWidth>scroll.clientWidth,localScroll:getComputedStyle(scroll).overflowX==='auto',
 separate:a.top>=s.bottom-1&&s.top>=t.bottom-1,nowrap:Array.from(table.querySelectorAll('td:nth-child(3),td:nth-child(4),td:nth-child(5),td:nth-child(6),td:nth-child(7),td:nth-child(8)')).every(x=>getComputedStyle(x).whiteSpace==='nowrap'),
 buttons:controls.every(x=>x.height>=44&&x.align==='center'&&x.left>=r.left-1&&x.right<=r.right+1),theme:getComputedStyle(card).backgroundColor===getComputedStyle(document.createElement('div')).backgroundColor?false:!!getComputedStyle(card).getPropertyValue('--card').trim()};
 });
 const verify=async()=>{const g=await geometry();assert.ok(g.contained&&g.noPageOverflow&&g.localScroll&&g.separate&&g.nowrap&&g.buttons&&g.theme,JSON.stringify({role,width,theme,dark,g}));if(width<=900)assert.ok(g.scrolls,'local table must scroll');};
 await verify();assert.equal(await p.locator('tbody tr').count(),n);
 const shot=path.join(root,'audit-month-preview-screenshots',role+'-'+width+'x'+height+'-'+theme+'-'+(dark?'dark':'light'));
 await fs.mkdir(shot,{recursive:true});await p.screenshot({path:path.join(shot,'all.png'),animations:'disabled'});
 await p.locator('[data-month-salon]').selectOption('demo-1');assert.equal(await p.locator('tbody tr').count(),1);
 await p.locator('[data-month-metric]').selectOption('sim');await p.locator('[data-month-full]').click();assert.equal(await p.locator('tbody tr').count(),5);await verify();await p.screenshot({path:path.join(shot,'selected.png'),animations:'disabled'});
 assert.ok((await p.locator('tfoot').innerText()).includes('доступная территория'));
 // Native browser workbook download and PNG encoding on a representative
 // desktop and narrow mobile configuration for every role/theme/scheme.
 if(width===320||width===1440){
 const event=p.waitForEvent('download',{timeout:15000});await p.locator('[data-month-export=xlsx]').click();const dl=await event;assert.equal(dl.suggestedFilename(),'SUPER-month-audit.xlsx');const file=await dl.path();const bytes=await fs.readFile(file);assert.equal(bytes.readUInt32LE(0),0x04034b50);
 const png=await p.evaluate(async({fixture})=>{
 const d=window.monthSpec.month(fixture.snapshot,fixture.scope);
 // Render an actual native canvas from the existing engine, not a mock.
 const canvas=window.monthView.exportFor(d,fixture.scope,'demo-1','sim',true,'png',{png:true,text:true,xlsx:true},window.Q34PreviewExport,document);
 const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));return blob?{type:blob.type,size:blob.size}:null;
 },{fixture:fixture(role,n)});assert.ok(png&&png.type==='image/png'&&png.size>100);exports++;
 }
 if(width===1440){
 await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});
 await p.locator('[data-month-export=text]').click();
 await p.getByText('Текст скопирован',{exact:true}).waitFor({timeout:15000});
 const copied=await p.evaluate(()=>navigator.clipboard.readText());
 assert.ok(copied.includes('Аудит данных')&&copied.includes('Демо салон 1')&&!copied.includes('Демо салон 2'));
 }
 await p.evaluate(()=>{window.testRights.text=false;});const denied=await p.evaluate(()=>window.testHost.exportAction('text'));assert.equal(denied.state,'forbidden');assert.equal(await p.locator('[data-month-audit]').count(),0);
 await p.evaluate(()=>window.testLogout());assert.equal(await p.locator('[data-month-audit]').count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);scenarios++;
 }finally{await ctx.close();}
 }
 return {scenarios,exports};
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
module.exports={run,fixture};
if(require.main===module)run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});

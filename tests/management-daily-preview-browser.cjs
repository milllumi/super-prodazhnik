'use strict';
// Separate local browser regression: no site imports, no live data or deployment.
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),names=['management-daily-b3a','management-daily-client-b3c','management-daily-view-b3c','management-daily-controller-b3c','management-daily-host-b3c'];
const clone=x=>JSON.parse(JSON.stringify(x)),date=d=>String(d).padStart(2,'0')+'.12.2026',ids=['phones','acc','serv','sim','ins'];
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
async function flush(){for(let i=0;i<30;i++)await Promise.resolve();}
function fixture(role='ТМ',count=11){
 const shops=Array.from({length:count},(_,i)=>({name:'Демо '+i,code:'S'+i,brand:'т2'})),scope={period:'2026-12',role,shops,canResults:true,canPlan:true},weights=Array.from({length:31},(_,i)=>i===30?null:(i+1)/31);
 const snap={format:'management-snapshot-audit-v1',period:scope.period,asOf:date(10),day:10,role,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:weights,conversionDaily:Array(31).fill(.03)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map(k=>{const v=[0,-5,20][i]??null;return [k,{unit:k==='sim'?'count':'rub',monthly:i?100:0,planState:'matched',days:Array.from({length:10},(_,j)=>({day:j+1,value:j===0?v:null,observation:j===0&&v!==null?'observed_raw':'unknown',comparison:j===0&&v!==null?'raw_only':'both_absent'})),observedDays:v===null?0:1,observedSubtotal:v,fact:null,pct:null,forecast:null,complete:false}];}))}))};
 const inputs={period:scope.period,asOf:snap.asOf,day:10,divisor:4,weights,shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map(k=>[k,{monthly:i?100:0,base:4,pivot:[0,1,2,3,4,5,6,7,8,9],override:i===1?0:null}]))}))};
 return {scope,snap,inputs};
}

async function run(){
 const sources=await Promise.all(names.map(n=>fs.readFile(path.join(root,'audit-spec',n+'.cjs'),'utf8')));
 const bundle='(()=>{const modules={},cache={};'+sources.map((s,i)=>'modules['+JSON.stringify('./'+names[i]+'.cjs')+']=(require,module,exports)=>{'+s+'\n};').join('\n')+'function require(n){if(cache[n])return cache[n].exports;if(!modules[n])throw Error(n);const m=cache[n]={exports:{}};modules[n](require,m,m.exports);return m.exports;}window.dailySpec=require("./management-daily-b3a.cjs");window.dailyHost=require("./management-daily-host-b3c.cjs");window.dailyView=require("./management-daily-view-b3c.cjs");})();';
 const calcSrc=await fs.readFile(path.join(root,'day-sheet-calculator.js'),'utf8');
 // Load the actual calculator via a test-only CommonJS wrapper.
 const calcBundle='(()=>{const module={exports:{}};'+calcSrc+'\nwindow.dailyCalc=module.exports;})();';
 const html="<!doctype html><html lang=\"ru\" data-pre=\"classic\" data-theme=\"light\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src data:; base-uri 'none'\"><link rel=\"stylesheet\" href=\"/preview.css\"><link rel=\"stylesheet\" href=\"/daily.css\"><script defer src=\"/calc.js\"></script><script defer src=\"/engine.js\"></script><script defer src=\"/bundle.js\"></script></head><body><main id=\"root\"></main></body></html>";
 const assets={'/':['text/html; charset=utf-8',html],'/preview.css':['text/css',await fs.readFile(path.join(root,'q34-preview.css'))],'/daily.css':['text/css',await fs.readFile(path.join(root,'audit-spec/management-daily-preview-b3c.css'))],'/calc.js':['application/javascript',calcBundle],'/engine.js':['application/javascript',await fs.readFile(path.join(root,'q34-preview-export.js'))],'/bundle.js':['application/javascript',bundle]};
 const server=http.createServer((req,res)=>{const a=assets[req.url];if(!a){res.statusCode=404;res.end();return;}res.setHeader('content-type',a[0]);res.end(a[1]);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 let browser,contexts=0,views=0,downloads=0,images=0,copies=0;
 try{
 browser=await chromium.launch({args:['--no-sandbox']});
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const [width,height] of [[320,900],[390,900],[568,320],[900,900],[1440,900]])for(const theme of ['classic','pixel','style','comic'])for(const dark of [false,true]){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
 try{
 const p=await ctx.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();external.push(r.request().url());return r.abort();});
 await p.goto(origin+'/');await p.evaluate(async({f,theme,dark})=>{
 document.documentElement.dataset.pre=theme;document.documentElement.dataset.theme=dark?'dark':'light';
 let active=true;const clone=x=>JSON.parse(JSON.stringify(x));
 window.testContext={scope:f.scope,asOf:f.snap.asOf};window.testRights={text:true,xlsx:true,png:true};
 window.testMake=r=>window.dailySpec.daily(f.snap,r.mode==='dayplan'?f.inputs:null,{period:f.scope.period,role:f.scope.role,shops:f.scope.shops,canPlan:true},{mode:r.mode,day:+r.date.slice(0,2),selection:null},window.dailyCalc);
 window.testHost=window.dailyHost.mount(document.querySelector('#root'),{capture:()=>()=>active,readContext:()=>clone(window.testContext),readReport:r=>window.testMake(r),readRights:()=>clone(window.testRights)},window.Q34PreviewExport);
 window.testLogout=()=>{active=false;window.testHost.cancel();};
 if((await window.testHost.load({mode:'dayres',date:'01.12.2026'})).state!=='ready')throw Error('load');
 },{f:fixture(role,n),theme,dark});
 const geometry=()=>p.evaluate(()=>{
 const card=document.querySelector('[data-daily-audit]'),nav=document.querySelector('.daily-audit-navigation'),scroll=card.querySelector('.dm-scroll'),rail=card.querySelector('.dm-tools'),toolbar=card.querySelector('.dm-toolbar'),r=card.getBoundingClientRect(),s=scroll.getBoundingClientRect(),a=rail.getBoundingClientRect(),t=toolbar.getBoundingClientRect(),v=nav.getBoundingClientRect();
 const inside=(x,y)=>x.left>=y.left-1&&x.right<=y.right+1;
 const controls=Array.from(document.querySelectorAll('#root button,#root select')).map(x=>{const q=x.getBoundingClientRect();return {height:q.height,left:q.left,right:q.right,align:getComputedStyle(x).textAlign};});
 const probe=document.createElement('div');probe.style.backgroundColor='var(--card)';document.body.append(probe);const themeMatch=getComputedStyle(card).backgroundColor===getComputedStyle(probe).backgroundColor;probe.remove();
 return {contained:r.left>=-1&&r.right<=innerWidth+1&&inside(s,r)&&inside(a,r)&&inside(t,r)&&v.left>=-1&&v.right<=innerWidth+1,
 noPageOverflow:document.documentElement.scrollWidth<=innerWidth+1,scrolls:scroll.scrollWidth>scroll.clientWidth,localScroll:getComputedStyle(scroll).overflowX==='auto',
 separate:a.top>=s.bottom-1&&s.top>=t.bottom-1&&r.top>=v.bottom-1,nowrap:Array.from(card.querySelectorAll('td>span')).every(x=>getComputedStyle(x).whiteSpace==='nowrap'),
 buttons:controls.every(x=>x.height>=44&&x.align==='center'&&x.left>=0&&x.right<=innerWidth+1),themeMatch};
 });
 const verify=async(full,mode)=>{const g=await geometry();assert.ok(g.contained&&g.noPageOverflow&&g.localScroll&&g.separate&&g.nowrap&&g.buttons&&g.themeMatch,JSON.stringify({role,width,theme,dark,g,mode,full}));if(full&&width<=390)assert.ok(g.scrolls,'full matrix must scroll');views++;};
 const shot=path.join(root,'audit-daily-preview-screenshots',role+'-'+width+'x'+height+'-'+theme+'-'+(dark?'dark':'light'));await fs.mkdir(shot,{recursive:true});
 for(const mode of ['dayres','dayplan']){
 if(mode==='dayplan'){await p.locator('[data-daily-mode=dayplan]').click();await p.locator('[data-daily-audit][data-variant=plan]').waitFor();}
 assert.equal(await p.locator('[data-daily-date] option').count(),mode==='dayres'?10:31);
 assert.equal(await p.locator('tbody tr').count(),n);
 assert.equal(await p.locator('thead .dm-group').count(),5);
 await p.screenshot({path:path.join(shot,mode+'-all.png'),animations:'disabled'});await verify(true,mode);
 await p.locator('[data-daily-salon]').selectOption('S0');await p.locator('[data-daily-metric]').selectOption('sim');
 await p.locator('[data-daily-full]').click();assert.equal(await p.locator('tbody tr').count(),1);assert.equal(await p.locator('thead .dm-group').count(),1);
 assert.ok((await p.locator('tfoot').innerText()).includes('доступная территория'));
 await p.screenshot({path:path.join(shot,mode+'-selected.png'),animations:'disabled'});await verify(false,mode);
 if(width===320||width===1440){
 const event=p.waitForEvent('download',{timeout:15000});await p.locator('[data-daily-export=xlsx]').click();const dl=await event;assert.equal(dl.suggestedFilename(),'SUPER-'+mode+'-01-12-2026-audit.xlsx');const bytes=await fs.readFile(await dl.path());assert.equal(bytes.readUInt32LE(0),0x04034b50);downloads++;
 const png=await p.evaluate(async mode=>{
 const r={mode,date:'01.12.2026',asOf:'10.12.2026'},d=window.testMake(r),canvas=window.dailyView.exportFor(d,window.testContext.scope,r,'S0','sim',false,'png',window.testRights,window.Q34PreviewExport,document);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));return blob?{type:blob.type,size:blob.size}:null;
 },mode);assert.ok(png&&png.type==='image/png'&&png.size>100);images++;
 }
 if(width===1440){
 await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});await p.locator('[data-daily-export=text]').click();
 await p.getByText('Текст скопирован',{exact:true}).waitFor({timeout:15000});
 const copied=await p.evaluate(()=>navigator.clipboard.readText());assert.ok(copied.includes('Аудит данных')&&copied.includes('Дата: 01.12.2026')&&copied.includes('Демо 0')&&!copied.includes('Демо 1\t'));copies++;
 }
 }
 await p.locator('[data-daily-date]').selectOption('31.12.2026');await p.locator('[data-daily-audit] .dm-capture-title').filter({hasText:'31.12.2026'}).waitFor();
 await p.locator('[data-daily-mode=dayres]').click();await p.locator('[data-daily-audit][data-variant=day]').waitFor();assert.equal(await p.locator('[data-daily-date]').inputValue(),'10.12.2026');
 await p.evaluate(()=>{window.testRights.text=false;});assert.equal(await p.evaluate(()=>window.testHost.exportAction('text')).then(x=>x.state),'forbidden');assert.equal(await p.locator('[data-daily-audit]').count(),0);
 await p.evaluate(()=>window.testLogout());assert.equal(await p.locator('[data-daily-mode]').count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);contexts++;
 }finally{await ctx.close();}
 }
 return {contexts,views,downloads,images,copies};
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
module.exports={run,fixture};
if(require.main===module)run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});

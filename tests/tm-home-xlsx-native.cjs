'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');

const BASE='3a42475b6c7917923aad98516145989a3e9da9e2', CAND='c984773e9a999dee264677f5df7bc78f986d7a51';
const FIXTURE=Object.freeze({
  roleNames:{tm:'ТМ',manager:'РТТ',utt:'УТТ',seller:'seller'},
  date:'2026-12-10T12:00:00Z',
  dirs:[
    {key:'phones',label:'ID−17',unit:'₽',fact:-1200,plan:10000},
    {key:'acc',label:'29.12.2026',unit:'₽',fact:2000,plan:10000},
    {key:'sim',label:'TEST-SIM',unit:'шт',fact:-12,plan:100}
  ]
});
const gitBlob=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const canon=s=>String(s??'').replace(/\s+/g,' ').trim();
/* Pure fixture contract; no browser, file I/O or product mutation here. */
function fixtureCheck(){
 assert.equal(FIXTURE.dirs.find(x=>x.key==='phones').fact,-1200);
 assert.equal(FIXTURE.dirs.filter(x=>x.unit==='₽').reduce((n,x)=>n+x.fact,0),800);
 assert.equal(FIXTURE.dirs[0].label,'ID−17');
 assert.equal(FIXTURE.dirs[1].label,'29.12.2026');
 assert.equal('−'.codePointAt(0),0x2212);
 assert.equal(new Set(FIXTURE.dirs.map(x=>x.key)).size,FIXTURE.dirs.length);
}
fixtureCheck();
if(process.argv[2]==='--fixture-check'){console.log('fixture contract PASS; Chromium NOT run');process.exit(0);}
const {chromium}=require('playwright');
const [baseDir,candidateDir,outArg]=process.argv.slice(2);
assert.ok(baseDir&&candidateDir&&outArg,'usage: node test.cjs <base-dir> <candidate-dir> <artifact-dir>');
const out=path.resolve(outArg);
const xlsxPath=require.resolve('xlsx/dist/xlsx.full.min.js');
const xlsxUrl='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
const specs=['tm','manager','utt','seller'].flatMap(role=>[1440,390].map(width=>({role,width})));
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
async function serve(dir){
 const root=await fs.realpath(dir);
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1');
   const n=u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname);
   if(n.split('/').some(s=>s.startsWith('.')))throw Error('hidden path');
   const f=await fs.realpath(path.resolve(root,'.'+n));
   if(!f.startsWith(root+path.sep))throw Error('outside test root');
   res.setHeader('content-type',MIME[path.extname(f)]||'application/octet-stream');
   res.end(await fs.readFile(f));
 }catch{res.writeHead(404).end();}});
 await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok)});
 return {server,origin:'http://127.0.0.1:'+server.address().port};
}
async function configure(p,role){
 /* Only demo data generation is adapted. All production renderers, access guards,
    month aggregators, export/format writers, menu and button handlers stay exact. */
 await p.evaluate(({role,fixture})=>{
   const dm=demoManager, ds=demoSeller;
   demoManager=function(){
     const d=dm();
     const dirs=(share)=>fixture.dirs.map((x,i)=>{
       const fact=share===0?(x.key==='acc'?0:x.fact):(x.key==='acc'?x.fact:0);
       const plan=share===0?(x.key==='acc'?x.plan-100:x.plan):(x.key==='acc'?100:0);
       return {...x,fact,plan,planDay:plan/31,
         days:[{d:'01.12.2026',v:fact}],forecast:fact};
     });
     const salons=[{name:'КЗН Тестовый салон A БЛН',dirs:dirs(0)},{name:'КЗН Тестовый салон B БЛН',dirs:dirs(1)}].slice(0,role==='manager'?1:2);
     const summary=role==='tm'?null:{name:'Общий свод QA',found:salons.length,
       head:[['','Телефоны'],['','Факт']],
       rows:salons.map((s,i)=>[s.name,i===0?'−1\u00a0200 ₽':'2\u00a0000 ₽'])};
     return {...d,name:'Тестовый руководитель',month:'Декабрь 2026',updated:fixture.date,
       roleTitle:fixture.roleNames[role],daysInMonth:31,daysPassed:9,today:10,
       salons,kpiShops:salons.map(s=>s.name),near:null,summary,kpi:null,dataWarn:{},canLinks:role==='tm'};
   };
   demoSeller=function(){
     const d=ds(), name='Тестовый продавец';
     const ratings=Object.fromEntries(Object.keys(d.ratings||{}).map(k=>[k,[{place:1,name,score:90,me:true}]]));
     return {...d,name,tt:'Тестовый салон A',place:1,total:1,score:90,ratings,
       rating:[{place:1,name,score:90,me:true}],leaders:Object.fromEntries(Object.keys(ratings).map(k=>[k,name])),
       next3:(d.next3||[]).map(x=>({...x,salon:'Тестовый салон A',from:'Тестовый салон B'})),
       pointRes:{...d.pointRes,salon:'Тестовый салон A',label:'Тестовый салон A'}};
   };
 },{role,fixture:FIXTURE});
}
async function ready(p,role){
 await p.locator('#btnIntranet').click();
 await p.locator('[data-demo="'+(role==='utt'?'manager':role)+'"]').click();
 await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE&&!$('#app').hidden);
 if(await p.locator('#newsGate').isVisible()){
   const unread=p.locator('#newsGate [data-read]:enabled');
   while(await unread.count())await unread.first().click();
   await p.locator('#ngGo').click();
   await p.locator('#newsGate').waitFor({state:'hidden'});
 }
 await p.waitForFunction(()=>sharedExportLive_());
 assert.equal(await p.evaluate(()=>DATA.roleTitle||DATA.role),FIXTURE.roleNames[role]);
}
async function switchLayout(p,on){
 await p.locator('#btnTheme').click();
 const checkbox=p.locator('#themeLayout');
 if(await checkbox.isChecked()!==on){
   // Visibly change the same switch used by the app; no forced click/animation wait.
   await checkbox.setChecked(on);
   await p.waitForFunction(on=>renewedDesign()===on,on);
 }
 await p.locator('#thX').click();
 await p.locator('#themeLayout').waitFor({state:'hidden'});
 assert.equal(await p.evaluate(()=>renewedDesign()),on);
}
async function navigate(p,key){
 // Both shells generate real navigation buttons. Check visibility instead of assuming
 // the mobile layout; the same app route is exercised via a visible control.
 const visible=p.locator('#tabnav [data-tab="'+key+'"]:visible,#tabseg [data-tab="'+key+'"]:visible,#mnav [data-mt="'+key+'"]:visible').first();
 if(await visible.count())await visible.click();
 else{
   const more=p.locator('#mnav [data-mt="__more"]:visible');
   assert.equal(await more.count(),1,'no visible navigation for '+key);
   await more.click();
   await p.locator('#msheet [data-mt="'+key+'"]:visible').click();
 }
 await p.waitForFunction(key=>WRAP.dataset.tab===key,key);
}
async function home(p,spec,version,on,stage='planned'){
 const {role}=spec, tm=role==='tm', seller=role==='seller';
 const root=p.locator(seller?'#mainc':'#m-results');
 const card=role==='tm'&&version==='candidate'?root.locator('section.home-focus[aria-label="Проверки на разбор"]'):root.locator('[data-home="'+(role==='utt'?'manager':role)+'"]');
 const expected=seller?on:tm?(stage==='planned'||on):on;
 await root.waitFor({state:'visible'});
 assert.equal(await card.count(),expected?1:0,'wrong home card count '+stage);
 assert.equal(await root.getByRole('heading',{name:'Отклонения по салонам',exact:true}).count(),tm&&version==='baseline'&&expected?1:0,'TM teaser');
 if(!tm&&expected)assert.equal(await card.getByRole('heading',{name:seller?'План на смену':'Точки, где нужно внимание',exact:true}).count(),1);
 const task=root.locator('[data-home-task-open="rev"]'), season=root.locator('[data-home-season]');
 assert.equal(await season.count(),expected?1:0,'season slot');
 assert.equal(await task.count(),expected&&!seller?1:0,'review action');
 if(expected){
   await root.locator('#nyTimer').waitFor({state:'visible'});
   if(tm&&version==='candidate')assert.equal(await card.locator('[data-home-salon],.home-rows').count(),0,'risk details still present');
 }
 if(stage==='planned'&&expected&&!seller){
   await task.click();
   await p.locator('#tasksModal').waitFor({state:'visible'});
   assert.equal(await p.locator('#tasksModal [data-tk="rev"]').getAttribute('aria-pressed'),'true');
   await p.locator('#tasksModal #tkX').click();
   await p.locator('#tasksModal').waitFor({state:'hidden'});
 }
 if(!seller&&stage==='planned'){
   const names=await p.evaluate(()=>DATA.salons.map(s=>s.name));
   assert.equal(names.length,role==='manager'?1:2,'wrong demo binding count');
   assert.ok(names[0].includes('Тестовый салон A'));
   const select=p.locator('#mgrHead [data-sel]:not([data-sel="all"])');
   if(role==='manager')assert.equal(await select.count(),0,'single-salon role must not get extra chooser');
   else assert.equal(await select.count(),2,'two-salon chooser must have exactly the demo scope');
   // Assert actual separate route and data. Navigation click is real in both shells.
   await navigate(p,'analytics');
   await p.locator('[data-an-tab="risk"]:visible').click();
   const panel=p.locator('#anRisk');
   await panel.waitFor({state:'visible'});
   assert.equal(await p.locator('[data-an-tab="risk"]').getAttribute('aria-selected'),'true');
   const risk=canon(await panel.innerText());
   assert.ok(risk.includes('Тестовый салон')||risk.includes('ID−17')||risk.includes('TEST-SIM'),'risk panel not populated by fixture');
   if(role==='manager')assert.ok(!risk.includes('Тестовый салон B'),'RTT fixture risk exposed unauthorized salon');
   await navigate(p,'results');
   assert.equal(await task.count(),expected?1:0,'task lost on return');
   return {risk,names,season:expected,task:expected};
 }
 return {season:expected,task:expected&&!seller};
}
async function exportMonth(p,spec,version,layout,report){
 const card=p.locator('#m-results .tp-month-data');
 await card.waitFor({state:'visible'});
 await card.locator('details > summary').click();
 const table=card.locator('table');
 await table.waitFor({state:'visible'});
 const target=table.locator('tbody tr').filter({has:p.getByRole('rowheader',{name:'ID−17',exact:true})}).locator('td').first();
 // Known browser Intl ru-RU may render U+002D, not U+2212. Preserve actual
 // calculated magnitude, fixture label, DOM table, other cells, and all exporter code.
 const original=canon(await target.textContent());
 assert.match(original,/^[-−]1 200 ₽$/,'synthetic source must render actual -1200 amount');
 const formatFixture=original.startsWith('-');
 if(formatFixture){
   await target.evaluate(cell=>{cell.textContent=cell.textContent.replace(/^-/,'−');cell.setAttribute('data-qa-format-fixture','unicode-minus-only');});
 }
 const visible=canon(await target.textContent());
 assert.equal(visible,'−1 200 ₽');
 const simTarget=table.locator('tbody tr').filter({has:p.getByRole('rowheader',{name:'TEST-SIM',exact:true})}).locator('td').first();
 const originalSim=canon(await simTarget.textContent());
 assert.match(originalSim,/^[-−]12 шт$/);
 if(originalSim.startsWith('-'))await simTarget.evaluate(cell=>{cell.textContent=cell.textContent.replace(/^-/,'−');cell.setAttribute('data-qa-format-fixture','unicode-minus-only');});
 assert.equal(canon(await simTarget.textContent()),'−12 шт');
 const button=card.locator(':scope > .xt [data-x="xl"]');
 await button.waitFor({state:'visible'});
 const pending=p.waitForEvent('download');
 await button.click();
 const download=await pending;
 assert.match(download.suggestedFilename(),/\.xlsx$/i,'real xlsx download required, fallback not accepted');
 const name=[version,spec.role,spec.width,layout?'renewed':'legacy'].join('-');
 const file=path.join(out,name+'.xlsx');
 await download.saveAs(file);
 assert.equal(await download.failure(),null);
 const proof=JSON.parse(execFileSync('python3',[path.join(__dirname,'tm-home-xlsx-read.py'),file,version],{encoding:'utf8'}));
 report.exports.push({name,original,visible,originalSim,formatFixture:formatFixture||originalSim.startsWith('-')?'DOM U+002D → U+2212 only':'natural U+2212',proof});
 await card.locator('details > summary').click();
}
async function exportManagerMonth(p,spec,version,layout,report){
 assert.ok(['manager','utt'].includes(spec.role));
 await navigate(p,'dayres');
 const reportRoot=p.locator('#m-dayres');
 if(layout)await reportRoot.locator('[data-dtop="month"]').click();
 else await reportRoot.locator('[data-dmode="month"]').click();
 const table=layout?reportRoot.locator('#dyLegacy table.dr-t2'):reportRoot.locator('table.dr-t2');
 if(layout)await reportRoot.locator('details.dy-full > summary').click();
 await table.waitFor({state:'visible'});
 assert.match(canon(await table.innerText()),/−1 200 ₽/,'formatted U+2212 source route was not rendered');
 assert.ok((await table.innerText()).includes('Тестовый салон A'));
 assert.equal((await table.innerText()).includes('Тестовый салон B'),spec.role==='utt');
 let button;
 if(layout){
   await reportRoot.locator('[data-dy-export]').click();
   button=reportRoot.locator('[data-dy-as="xlsx"]');
 }else{
   const card=table.locator('xpath=ancestor::div[contains(concat(" ",normalize-space(@class)," ")," card ")][1]');
   button=card.locator(':scope > .xt [data-x="xl"]');
 }
 await button.waitFor({state:'visible'});
 const pending=p.waitForEvent('download');await button.click();
 const download=await pending;
 assert.match(download.suggestedFilename(),/\.xlsx$/i);
 const name=[version,spec.role,spec.width,layout?'renewed':'legacy','month-summary'].join('-');
 const file=path.join(out,name+'.xlsx');await download.saveAs(file);
 assert.equal(await download.failure(),null);
 const proof=JSON.parse(execFileSync('python3',[path.join(__dirname,'tm-home-xlsx-read.py'),file,version,'--role',spec.role],{encoding:'utf8'}));
 report.exports.push({name,formatFixture:'natural U+2212 supplied in synthetic summary data; no DOM edits',proof});
 await navigate(p,'results');
}
async function changeStage(p,stage){
 await p.evaluate(stage=>{
  if(!window.__qaOriginalSalons)window.__qaOriginalSalons=structuredClone(DATA.salons);
  const org=structuredClone(window.__qaOriginalSalons);
  DATA.salons=stage==='zero'?org.map(s=>({...s,dirs:s.dirs.map(d=>({...d,plan:0,planDay:0}))})):
    stage==='empty'?org.map(s=>({...s,dirs:[]})):org;
  SEL='all';renderManager(DATA);
 },stage);
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const report={status:'RUNNING',proof:'NATIVE LOOPBACK scope: TM home + monthly export; RTT/UTT homepage and monthly summary export; seller generic view. HOLD: other daily/plan/export screens, outside-season behavior, real source/backend ACL, installed PWA and Excel runtime SUM. TM first-glyph DOM fallback is marked when browser Intl emits ASCII minus.',fixture:FIXTURE,scenes:[],exports:[],errors:[]};
 let browser;
 try{
   assert.equal(gitBlob(await fs.readFile(path.join(baseDir,'index.html'))),BASE);
   assert.equal(gitBlob(await fs.readFile(path.join(candidateDir,'index.html'))),CAND);
   browser=await chromium.launch({args:['--no-sandbox']});
   report.chromium=browser.version();
   assert.equal(report.chromium,'141.0.7390.37','Chromium must match pinned Playwright 1.56.1');
   for(const [version,dir] of [['baseline',baseDir],['candidate',candidateDir]]){
     const {server,origin}=await serve(dir);
     try{
       for(const spec of specs){
         const ctx=await browser.newContext({viewport:{width:spec.width,height:900},hasTouch:spec.width<900,colorScheme:'light',reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
         const pageErrors=[];
         try{
           await ctx.route('**/*',async r=>{
             const u=r.request().url();
             if(u.startsWith(origin+'/'))return r.continue();
             if(u===xlsxUrl)return r.fulfill({path:xlsxPath,contentType:'application/javascript'});
             return r.abort();
           });
           await ctx.addInitScript(()=>localStorage.setItem('ny','1'));
           const p=await ctx.newPage(); p.setDefaultTimeout(7500);
           p.on('pageerror',e=>pageErrors.push(e.message));
           await p.clock.setFixedTime(new Date(FIXTURE.date));
           await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
           await configure(p,spec.role);
           await ready(p,spec.role);
           for(const on of [false,true]){
             await switchLayout(p,on);
             const state=await home(p,spec,version,on);
             report.scenes.push({version,...spec,on,state});
             if(spec.role==='tm'){
               await exportMonth(p,spec,version,on,report);
               const all=p.locator('#mgrHead [data-sel="all"]');
               // Change salon by actual monthly controls, then restore the all-salons view.
               await p.locator('#m-results [data-tp-salon]').first().click();
               assert.equal(await p.evaluate(()=>SEL),'0');
               await all.click();
               assert.equal(await p.evaluate(()=>SEL),'all');
             }
             if(spec.width===1440&&['manager','utt'].includes(spec.role))await exportManagerMonth(p,spec,version,on,report);
             if(spec.role==='seller'){
               assert.equal(await p.locator('#mainc [data-x="xl"]').count(),0);
               assert.equal(await p.locator('#mgrView').isVisible(),false);
               assert.equal(await p.locator('#tabnav [data-tab="dayres"],#tabseg [data-tab="dayres"],#mnav [data-mt="dayres"]').count(),0);
             }
           }
           if(spec.role==='tm'){
             // Exercise both previously identified fallback callsites without replacing renderers.
             for(const stage of ['zero','empty']){
               await changeStage(p,stage);
               for(const on of [true,false]){
                 await switchLayout(p,on);
                 report.scenes.push({version,...spec,on,stage,state:await home(p,spec,version,on,stage)});
                 if(stage==='empty')assert.match(await p.locator('#m-results').innerText(),/закреплено|не закреплен/);
               }
             }
           }
           if(pageErrors.length)throw Error(pageErrors.join(' | '));
         }catch(e){report.errors.push({version,...spec,error:String(e.stack||e),pageErrors});}
         finally{await ctx.close();}
       }
     }finally{await new Promise(r=>server.close(r));}
   }
   for(const c of report.scenes.filter(s=>s.version==='candidate')){
     const b=report.scenes.find(s=>s.version==='baseline'&&s.role===c.role&&s.width===c.width&&s.on===c.on&&s.stage===c.stage);
     assert.ok(b,'missing baseline comparison');assert.deepEqual(c.state,b.state,'non-target state changed');
   }
   assert.equal(report.scenes.length,48,'incomplete scene matrix');
   assert.equal(report.exports.length,16,'incomplete downloads');
   assert.deepEqual(report.errors,[]);
   report.status='PASS';
 }catch(e){report.status='FAIL';report.errors.push({error:String(e.stack||e)});}
 finally{if(browser)await browser.close();await fs.writeFile(path.join(out,'result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,scenes:report.scenes.length,exports:report.exports.length,errors:report.errors.length}));if(report.status!=='PASS')process.exitCode=1;}
})().catch(e=>{console.error(e);process.exitCode=1;});

const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.join(__dirname,'..');
(async()=>{
 const srv=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
 if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const loc='http://127.0.0.1:'+srv.address().port+'/';
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const width of [1440,390]){
  const c=await b.newContext({viewport:{width,height:800},reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(loc)?r.continue():r.abort());
  await c.addInitScript(()=>{
   for(const [k,v] of Object.entries({ny:'0',demoMode:'1',demoName:'ТМ Демо',demoRole:'manager',login:'тм демо',token:'demo'}))localStorage.setItem(k,v);
   const worker=new EventTarget(),ctrl={};worker.controller=ctrl;worker.register=async()=>({update:async()=>{}});
   Object.defineProperty(navigator,'serviceWorker',{value:worker,configurable:true});
   window.announceRelease=(release,correct=true)=>worker.dispatchEvent(Object.assign(new Event('message'),{source:correct?ctrl:{},data:{type:'shell-activated',release}}));
  });
  const p=await c.newPage(),error=[];p.setDefaultTimeout(25000);p.on('pageerror',e=>error.push(e.message));await p.goto(loc,{waitUntil:'commit',timeout:45000});
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA?.canLinks&&GATE_DONE);await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(()=>{window.originalData=DATA;window.refreshes=0;load=()=>{refreshes++;return Promise.resolve();};WRAP.dataset.tab='results';});
  const refreshControls=p.locator('#btnRefresh,[data-vmr-app-action=btnRefresh]');
  assert.equal(await refreshControls.count(),2);
  assert.deepEqual(await refreshControls.evaluateAll(a=>a.map(x=>[x.hidden,x.disabled])),[[false,false],[false,false]]);
  await p.evaluate(()=>{announceRelease(document.querySelector('meta[name=app-release]').content);announceRelease('other-source',false);});assert.equal(await p.locator('#updBar').count(),0);
  await p.evaluate(()=>{document.querySelector('#btnRefresh').onclick();announceRelease('next-release');});
  await p.locator('#updGo').waitFor();assert.equal(await p.evaluate(()=>refreshes),1);assert.equal(await p.evaluate(()=>!!store.get('token')),true);
  for(const [role,title] of [['manager','РТТ'],['manager','УТТ'],['seller','Сотрудник'],['manager','Гость']]){
   const checks=await p.evaluate(([role,title])=>{
    DATA={...originalData,role,roleTitle:title};syncManualSiteRefresh();
    const refresh=document.querySelector('#btnRefresh'),mobile=document.querySelector('[data-vmr-app-action=btnRefresh]');
    refresh.onclick();mobile.onclick();
    announceRelease('another-release');return [refresh.hidden,refresh.disabled,mobile.hidden,mobile.disabled,!!document.querySelector('#updBar'),refreshes];
   },[role,title]);
   assert.deepEqual(checks,[true,true,true,true,false,1],title);
  }
  await p.evaluate(()=>{DATA=originalData;syncManualSiteRefresh();});await p.locator('#updGo').waitFor();
  await p.evaluate(()=>{store.del('token');showLogin();});assert.equal(await p.locator('#updBar').count(),0);
  assert.deepEqual(await refreshControls.evaluateAll(a=>a.map(x=>[x.hidden,x.disabled])),[[true,true],[true,true]]);
  assert.deepEqual(error,[]);
  console.log('PASS',width,'TM only, guards on both buttons, authenticated indicator, logout, no forced refresh');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>srv.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});

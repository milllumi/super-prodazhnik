const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 const fixture=await b.newPage();
 await fixture.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 await fixture.goto(origin+'/');
 const data=await fixture.evaluate(()=>({
  seller:demoSeller(),manager:demoManager(),
  photo:(()=>{const c=document.createElement('canvas');c.width=c.height=64;return c.toDataURL('image/jpeg').split(',')[1];})(),
  png:(()=>{const c=document.createElement('canvas');c.width=c.height=70;return c.toDataURL('image/png').split(',')[1];})()
 }));
 await fixture.close();
 const knownMissing=()=>({ok:true,avatar:'',hasAvatar:false,missing:true});
 const knownPresent=()=>({ok:true,avatar:data.photo,hasAvatar:true,missing:false});
 const settle=p=>p.waitForTimeout(140);
 const cases=['manager'];
 await Promise.all(cases.map(async (mode,i)=>{
  const width=i%2?1440:390;
  const c=await b.newContext({viewport:{width,height:900},colorScheme:i%2?'light':'dark',reducedMotion:'reduce',serviceWorkers:'block'});
  let active='',serial=0,released=null,waiting=null,failRead=mode==='unread',failNews=mode==='news-retry',read=false,failAvatar=mode==='error-retry',avatarCount=0,saved=false;
  const startupCalls=[]; let releaseWarn; let warnWasRequested=false, held=[];
  const dataCalls=()=>startupCalls.filter(x=>x[0]==='data').length;
  const untilCount=async n=>{for(let i=0;i<60&&held.length<n;i++)await new Promise(r=>setTimeout(r,50));assert.ok(held.length>=n,'data request arrived');};
  await c.route('**/*',async r=>{
    if(r.request().url().startsWith(origin+'/'))return r.continue();
    if(!/^https:\/\/script\.google\.com\/macros\//.test(r.request().url())||r.request().method()!=='POST')return r.abort();
    const q=r.request().postDataJSON(); let ans;
    startupCalls.push([q.action,q.gateOnly,q.deferWarnings]);
    switch(q.action){
     case 'start': ans={status:'enter'};break;
     case 'login': active='verified-'+(++serial);ans={token:active,role:mode==='manager'?'manager':'seller'};break;
     case 'data':
      assert.equal(q.token,active);
      const responseId=held.length+1;
      await new Promise(resolve=>held.push({resolve, fresh:q.fresh===true}));
      ans=Object.assign({},data.manager,{fixtureResponseId:responseId,name:'Тестовый аккаунт',role:'manager',roleTitle:'ТМ',canLinks:true,warningDeferred:true});break;
     case 'data_warning': warnWasRequested=true;await new Promise(r=>{releaseWarn=r;});ans={ok:true,warning:{credits:'Тест: источник кредитов недоступен'}};break;
     case 'news_list': if(q.gateOnly===true){ans={gateOnly:true,items:[],published:['archived'],pending:false};break;} ans=failNews?{error:'network'}:{items:mode==='unread'?[{id:'one',status:'опубликовано',must:true,read,title:'Новость',text:'Прочитайте',author:'ТМ',date:'06.12.2026'}]:[]};break;
     case 'news_read': ans=failRead?{error:'network'}:{ok:true};if(ans.ok)read=true;break;
     case 'avatar_self':
      avatarCount++;
      if(mode==='stale-relogin'||mode==='do-not-interrupt'||mode==='hidden-at-login'){
       if(avatarCount===1){
        waiting=new Promise(resolve=>{released=resolve;});
        ans=await waiting;
        break;
       }
      }
      ans=mode==='existing'||mode==='stale-relogin'&&serial>1?knownPresent()
       :mode==='unavailable'?{ok:true,avatar:'',hasAvatar:true,missing:false,unavailable:true}
       :mode==='old-shape'?{ok:true,avatar:''}:failAvatar?{error:'storage'}:knownMissing();break;
     case 'avatar_set': assert.equal(q.token,active);assert.ok(q.avatar.startsWith('/9j/'));saved=true;ans={ok:true,avatar:q.avatar};break;
     default: ans={};
    }
    await r.fulfill({json:ans,headers:{'access-control-allow-origin':'*'}});
  });
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),errors=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  const login=async name=>{
   await p.locator('#inLogin').fill(name);
   await p.locator('#inPin').fill('1111');
   await p.locator('#btnLogin').click();
   await p.locator('#app').waitFor();
  };
  if(mode==='demo'){
   await p.locator('#btnIntranet').click();
   await p.locator('[data-demo="seller"]').click();
   await p.locator('#app').waitFor();
   await p.waitForFunction(()=>GATE_DONE);
   const unread=p.locator('#newsGate [data-read]:enabled');
   while(await unread.count())await unread.first().click();
   if(await p.locator('#ngGo').isVisible())await p.locator('#ngGo').click();
  }else await login('Аватар Первый');
  await p.waitForFunction(()=>!document.querySelector('#app').hidden);
  await untilCount(1);
  assert.equal(held[0].fresh,false);
  await p.evaluate(()=>{window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));});
  await settle(p);
  assert.equal(dataCalls(),1,'return to the tab and online must reuse the pending first load');
  held[0].resolve();
  await p.waitForFunction(()=>DATA?.roleTitle==='ТМ'&&GATE_DONE);
  await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  assert.equal(warnWasRequested,true);
  assert.equal(startupCalls.find(x=>x[0]==='data')[2],true);
  assert.ok(startupCalls.some(x=>x[0]==='news_list'&&x[1]===true));
  assert.ok(!startupCalls.some(x=>x[0]==='news_list'&&!x[1]));
  await p.locator('#m-results [data-deferred-warning]').waitFor({state:'attached'});
  assert.equal(await p.getByText('Кредиты не загружаются',{exact:false}).count(),0);
  releaseWarn();await p.locator('#m-results .dw-c').getByText(/Кредиты не загружаются/).waitFor();
  await p.evaluate(()=>{setTab('news');});
  await p.waitForFunction(()=>document.querySelector('#newsView h1'));
  assert.ok(startupCalls.some(x=>x[0]==='news_list'&&!x[1]));
  await p.evaluate(()=>{void load(true);void load(true,true);void load(true,true);void load(true);});
  await untilCount(3);
  await settle(p);
  assert.equal(dataCalls(),3,'manual refresh supersedes a regular request and joins equivalent refreshes');
  assert.equal(held[1].fresh,false);assert.equal(held[2].fresh,true);
  await p.evaluate(()=>{void load(true,false,true);});
  await untilCount(4);
  await settle(p);
  assert.equal(dataCalls(),4,'a read after a save cannot reuse a pre-save request');
  held[3].resolve();
  await p.waitForFunction(()=>DATA?.fixtureResponseId===4&&!document.querySelector('#btnRefresh').classList.contains('spin'));
  held[1].resolve();held[2].resolve();
  await settle(p);
  assert.equal(await p.evaluate(()=>DATA?.fixtureResponseId),4,'older responses cannot overwrite post-save data');
  assert.deepEqual(errors,[]);
  console.log('PASS first load: 1 request despite visibility and network events; manual refresh preserved; post-save data cannot be overwritten');
  await c.close();
 }));
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});

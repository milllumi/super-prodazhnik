const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const old=path.resolve(process.argv[2]||'.'),candidate=path.resolve(__dirname,'..'),scope='/super-prodazhnik/';
const mimes={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png'};
(async()=>{
 const baseline=await fs.readFile(path.join(old,'sw.js'),'utf8'), next=await fs.readFile(path.join(candidate,'sw.js'),'utf8');
 // The public predecessor contains a repeated URL in its precache list. Seed an already working old
 // installation with its exact cache name and behavior, deduplicating only that historical fixture.
 const previousRelease=/const RELEASE = '([^']+)'/.exec(baseline)?.[1];
 const version=/const RELEASE = '([^']+)'/.exec(next)?.[1], fake=version+'-next';
 // Default CI compares the same checkout. Seed a distinct, explicitly synthetic
 // predecessor release label in that case, without changing its SW behavior.
 const syntheticPredecessor=previousRelease===version;
 const oldMarker=syntheticPredecessor?version+'-fixture-old':previousRelease||'old';
 const oldWorking=previousRelease?(syntheticPredecessor?baseline.replace("const RELEASE = '"+previousRelease+"'","const RELEASE = '"+oldMarker+"'"):baseline):baseline.replace(/c.addAll\(SHELL\)/,'c.addAll([...new Set(SHELL)])');
 const legacy=previousRelease?'super-prodazhnik-shell:'+scope+':'+oldMarker:/const V = '([^']+)'/.exec(baseline)?.[1];
 assert.notEqual(oldMarker,version,'old HTML must differ from the installing worker release');
 console.log('PWA predecessor fixture:',syntheticPredecessor?'synthetic old marker':'historical checkout');
 const index=await fs.readFile(path.join(candidate,'index.html'),'utf8');
 assert.ok(legacy&&version&&index.includes('<meta name="app-release" content="'+version+'">'));
 let state='old';
 const srv=http.createServer(async(req,res)=>{try{
   const url=new URL(req.url,'http://127.0.0.1'),pathname=url.pathname;
   if(!pathname.startsWith(scope))throw Error();
   const asset=pathname.slice(scope.length)||'index.html';
   const root=state==='old'?old:candidate,file=path.resolve(root,asset);
   if(!file.startsWith(root+'/'))throw Error();
   res.setHeader('content-type',mimes[path.extname(file)]||'application/octet-stream');
   res.setHeader('cache-control','no-store');
   if(asset==='index.html'){
     const marker=state==='old'||state==='split'?oldMarker:state==='next'?fake:version;
     res.end(`<!doctype html><meta name="app-release" content="${marker}"><h1>${marker}</h1>`);
   }else if(asset==='sw.js'){
     const source=state==='old'?oldWorking:state==='next'?next.replace("const RELEASE = '"+version+"'","const RELEASE = '"+fake+"'"):next;
     res.end(source.replace(/try \{ importScripts\([^\n]+\n/,'// disable external push in this closed test\n')+'\n// fixture: '+state);
   }else if(state==='corrupt'&&asset==='card-layout.css')res.end('/* outdated bytes */');
   else res.end(await fs.readFile(file));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));const loc='http://127.0.0.1:'+srv.address().port+scope;
 const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const width of [1440,390]){
  state='old';
  const c=await b.newContext({viewport:{width,height:800},serviceWorkers:'allow'}),p=await c.newPage();p.setDefaultTimeout(16000);
  await p.goto(loc);await p.evaluate(async()=>{await navigator.serviceWorker.register('./sw.js');});
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const oldKeys=await p.evaluate(()=>caches.keys());assert.ok(oldKeys.includes(legacy));
  await p.evaluate(async()=>{
    localStorage.setItem('test-login','retained');sessionStorage.setItem('test-draft','retained');
    indexedDB.open('pwa-test-retained',1).onupgradeneeded=e=>e.target.result.createObjectStore('forms');
    window.upgradeMessages=[];
    navigator.serviceWorker.addEventListener('message',e=>upgradeMessages.push(e.data));
    window.oldControl=navigator.serviceWorker.controller;
    const foreign=await caches.open('super-prodazhnik-foreign-example');
    await foreign.put(location.origin+'/other/index.html',new Response('other site'));
    const unowned=await caches.open('unrelated-app');await unowned.put(location.origin+'/other/index.html',new Response('unrelated'));
    const unrelatedScope=await caches.open('super-prodazhnik-shell:/other/:foreign-v1');await unrelatedScope.put(location.origin+'/other/index.html',new Response('neighbor'));
    window.updateWorker=async()=>{
      const reg=await navigator.serviceWorker.getRegistration();
      const worker=new Promise(resolve=>{
        const found=()=>{const installing=reg.installing;
          if(installing)installing.addEventListener('statechange',()=>['activated','redundant'].includes(installing.state)&&resolve(installing.state));};
        reg.addEventListener('updatefound',found,{once:true});
      });
      await reg.update();return worker;
    };
  });
  state='split';
  assert.equal(await p.evaluate(()=>updateWorker()),'redundant','do not activate if new worker saw old HTML');
  assert.equal(await p.evaluate(()=>navigator.serviceWorker.controller===oldControl),true);
  assert.ok((await p.evaluate(()=>caches.keys())).includes(legacy));
  state='corrupt';
  assert.equal(await p.evaluate(()=>updateWorker()),'redundant','do not activate inconsistent versioned CSS');
  assert.equal(await p.evaluate(()=>navigator.serviceWorker.controller===oldControl),true);
  state='ready';
  assert.equal(await p.evaluate(()=>updateWorker()),'activated');
  await p.waitForFunction(version=>upgradeMessages.some(d=>d?.type==='shell-activated'&&d.release===version),version);
  const key='super-prodazhnik-shell:'+scope+':'+version;
  const keys=await p.evaluate(()=>caches.keys());
  assert.deepEqual(keys.sort(),[key,'super-prodazhnik-foreign-example','super-prodazhnik-shell:/other/:foreign-v1','unrelated-app'].sort());
  assert.equal(await p.locator('h1').innerText(),oldMarker,'do not force reload active page');
  await p.reload();assert.equal(await p.locator('h1').innerText(),version);
  assert.deepEqual(await p.evaluate(async()=>[localStorage.getItem('test-login'),sessionStorage.getItem('test-draft'),(await indexedDB.databases()).some(x=>x.name==='pwa-test-retained')]),['retained','retained',true]);
  const vcss=/card-layout\.css\?v=sha256-[a-f0-9]{64}/.exec(index)[0];
  const recorded=await p.evaluate(async ([k,css])=>{const cache=await caches.open(k);return (await cache.match(new URL(css,location.href))).text();},[key,vcss]);
  assert.match(recorded,/Super Card 2\.4\.5/);
  await c.setOffline(true);
  await p.goto(loc+'?v=old-link');assert.equal(await p.locator('h1').innerText(),version);
  await c.setOffline(false);
  await p.evaluate(async()=>{window.updateAgain=async()=>{
    const reg=await navigator.serviceWorker.getRegistration();
    const done=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));await reg.update();await done;
  };});
  state='next';await p.evaluate(()=>updateAgain());
  await p.waitForFunction(async key=>!(await caches.keys()).includes(key),key);
  await p.goto(loc);assert.equal(await p.locator('h1').innerText(),fake);
  console.log('PASS',width,'mixed deploy rejected, migration, next release, offline, storage and foreign caches');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>srv.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});

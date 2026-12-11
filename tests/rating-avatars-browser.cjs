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
 const keySelf='a'.repeat(32),keyPeer='b'.repeat(32);
 const modes=[[1440,'classic',false],[390,'renewed',false],[1440,'classic no cached key',true]];
 for(const [width,mode,noKey] of modes){
  const c=await b.newContext({viewport:{width,height:900},colorScheme:'light',reducedMotion:'reduce',serviceWorkers:'block'});
  // All remote responses below are intercepted fixtures, never live network calls.
  await c.setOffline(false);
  const model=structuredClone(data.seller);
  for(const rows of [model.rating,...Object.values(model.ratings)]){
   const peerRow=rows.find(row=>!row.me);assert.ok(peerRow,'fixture must contain a peer');
   for(const row of rows){
    if(row.me){if(!noKey)row.avatarKey=keySelf;else delete row.avatarKey;}
    else if(row===peerRow)row.avatarKey=keyPeer;
   }
  }
  let own=data.photo, peer=data.photo, holdNextList=false, responseHold=null, saved=null, tries=0, finishSave;
  await c.route('**/*',async r=>{
    if(r.request().url().startsWith(origin+'/'))return r.continue();
    if(!/^https:\/\/script\.google\.com\/macros\//.test(r.request().url())||r.request().method()!=='POST')return r.abort();
    const q=r.request().postDataJSON(); let ans;
    switch(q.action){
     case 'start': ans={status:'enter'};break;
     case 'login': ans={token:'verified-demo-data',role:'seller'};break;
     case 'data': ans=model;break;
     case 'news_list': ans={items:[]};break;
     case 'avatar_self': ans={ok:true,avatar:own,key:keySelf,hasAvatar:!!own,missing:!own};break;
     case 'avatar_list':{
      const snapshot=Object.fromEntries(q.keys.map(k=>[k,k===keySelf?own:peer]).filter(x=>x[1]));
      if(holdNextList){holdNextList=false;await new Promise(r=>responseHold=r);}
      ans={ok:true,avatars:snapshot};break;
     }
     case 'avatar_set':
      tries++;
      if(mode==='renewed'&&tries===1){
       await new Promise(resolve=>{finishSave=resolve;});
       ans={error:'network'};break;
      }
      own=saved=q.avatar;ans={ok:true,avatar:own,key:keySelf,own:true};break;
     case 'avatar_delete': own='';ans={ok:true,avatar:'',key:keySelf,own:true};break;
     default: ans={};
    }
    await r.fulfill({json:ans,headers:{'access-control-allow-origin':'*'}});
  });
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),errors=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  assert.equal(await p.evaluate(()=>navigator.onLine),true,'online fixture requires browser online state; live requests are intercepted');
  await p.locator('#inLogin').fill('Проверочный Продавец');
  await p.locator('#inPin').fill('0000');await p.locator('#btnLogin').click();
  await p.waitForFunction(()=>GATE_DONE&&DATA&&!document.querySelector('#app').hidden);
  assert.equal(await p.locator('#profileAvatarDialog').count(),0);
  if(mode==='renewed'){
   await p.locator('#btnTheme').click();await p.locator('#themeLayout').check();await p.locator('#thX').click();
   await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt=rating]').click();
  }else{assert.equal(await p.locator('#wrap').getAttribute('data-tab'),'main');assert.equal(await p.locator('#sellerRail #ratingCard').isVisible(),true);}
  const card=p.locator('#ratingCard'), portrait=card.locator('.rlist li.me .rating-avatar img');
  await card.waitFor({state:'visible'});
  await portrait.waitFor({state:'visible'});
  await card.locator('.rlist [data-avatar-key="'+keyPeer+'"] img').waitFor({state:'visible'});
  assert.equal(await portrait.getAttribute('src'),'data:image/jpeg;base64,'+data.photo);
  if(!noKey&&width>=1024){
   await p.waitForTimeout(3050);
   holdNextList=true;
   await p.evaluate(()=>window.dispatchEvent(new Event('focus')));
   const deadline=Date.now()+5000;while(!responseHold&&Date.now()<deadline)await p.waitForTimeout(25);
   assert.ok(responseHold,'stale response must actually be pending before saving');
   await p.waitForFunction(()=>!!document.querySelector('#ratingCard .rlist li.me img'));
  }
  await p.locator('#btnTheme').click();await p.locator('#avatarOpen').click();
  const dlg=p.locator('#profileAvatarDialog');
  await dlg.locator('[data-av-choose]:enabled').waitFor();
  assert.equal(await p.locator('#themePanel').isVisible(),false);
  if(mode==='renewed'){
   await dlg.locator('[data-av-file]').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('not an image')});
   await dlg.getByText('Не удалось открыть фото. Выберите другой файл.').waitFor();
   assert.equal(await dlg.getByRole('button',{name:'Сохранить фото'}).count(),0);
  }
  await dlg.locator('[data-av-file]').setInputFiles({name:'portrait.png',mimeType:'image/png',buffer:Buffer.from(data.png,'base64')});
  await dlg.locator('[data-av-photo]').waitFor();
  assert.equal(tries,0);
  if(mode==='renewed'){
   const preview=await dlg.locator('[data-av-photo]').getAttribute('src');
   await dlg.locator('[data-av-save]:enabled').click();
   await dlg.getByText('Сохраняем фото…').waitFor();
   await p.keyboard.press('Escape');
   assert.equal(await dlg.isVisible(),true);
   for(let i=0;!finishSave&&i<80;i++)await p.waitForTimeout(25);
   assert.ok(finishSave);finishSave();
   await dlg.getByText('Не удалось сохранить фото. Попробуйте ещё раз.').waitFor();
   assert.equal(await dlg.locator('[data-av-photo]').getAttribute('src'),preview);
  }

  await dlg.locator('[data-av-save]:enabled').click();await dlg.waitFor({state:'detached'});await p.locator('#profileAvatarToast').getByText('Аватарка сохранена.',{exact:false}).waitFor();
  assert.ok(saved&&saved!==data.photo);
  await p.waitForFunction(s=>document.querySelector('#ratingCard .rlist li.me img')?.getAttribute('src')===s,'data:image/jpeg;base64,'+saved);
  responseHold?.();await p.waitForTimeout(120);
  assert.equal(await portrait.getAttribute('src'),'data:image/jpeg;base64,'+saved);
  if(!await p.locator('#themePanel').isVisible())await p.locator('#btnTheme').click();
  await p.locator('#avatarOpen').click();
  await dlg.locator('[data-av-delete]').click();
  await dlg.getByText('Аватарка удалена.',{exact:false}).waitFor();
  await portrait.waitFor({state:'detached'});
  assert.ok(await card.locator('.rlist [data-avatar-key="'+keyPeer+'"] img').count()>0);
  assert.ok(!(await p.evaluate(()=>JSON.stringify(localStorage))).includes(data.photo));
  assert.deepEqual(errors,[]);
  console.log('PASS',width,mode,'visible rating, peer and own photo, write-through, stale response, deletion');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});

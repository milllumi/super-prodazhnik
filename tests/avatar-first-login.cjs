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
 const waitForRoute=async(p,ready,describe)=>{const end=Date.now()+7500;while(!ready()&&Date.now()<end)await p.waitForTimeout(25);assert.ok(ready(),describe());};
 const all=['unread','no-news-upload','existing','old-shape','unavailable','error-retry','news-retry','stale-relogin','do-not-interrupt','hidden-at-login','manager','demo'];
 const cases=process.env.AVATAR_CASES?all.filter(x=>process.env.AVATAR_CASES.split(',').includes(x)):all;
 await Promise.all(cases.map(async (mode,i)=>{
  const width=i%2?1440:390;
  const c=await b.newContext({viewport:{width,height:900},colorScheme:i%2?'light':'dark',reducedMotion:'reduce',serviceWorkers:'block'});
  let active='',serial=0,released=null,waiting=null,failRead=mode==='unread',failNews=mode==='news-retry',read=false,failAvatar=mode==='error-retry',avatarCount=0,saved=false;
  await c.route('**/*',async r=>{
    if(r.request().url().startsWith(origin+'/'))return r.continue();
    if(!/^https:\/\/script\.google\.com\/macros\//.test(r.request().url())||r.request().method()!=='POST')return r.abort();
    const q=r.request().postDataJSON(); let ans;
    switch(q.action){
     case 'start': ans={status:'enter'};break;
     case 'login': active='verified-'+(++serial);ans={token:active,role:mode==='manager'?'manager':'seller'};break;
     case 'data':
      assert.equal(q.token,active);
      ans=Object.assign({},mode==='manager'?data.manager:data.seller,{name:'Тестовый аккаунт',role:mode==='manager'?'manager':'seller',roleTitle:mode==='manager'?'РТТ':undefined});break;
     case 'news_list': ans=failNews?{error:'network'}:{items:mode==='unread'?[{id:'one',status:'опубликовано',must:true,read,title:'Новость',text:'Прочитайте',author:'ТМ',date:'06.12.2026'}]:[]};break;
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
  const prompt=p.getByRole('dialog',{name:'Добавьте аватарку'});
  if(mode==='unread'){
   await p.getByRole('dialog',{name:'Новости',exact:true}).waitFor();
   assert.equal(await p.locator('#siteBoot .sl-screen').isVisible(),false);
   assert.equal(await prompt.count(),0);
   await waitForRoute(p,()=>avatarCount>0,()=>`Unread news: startup avatar_self route not observed (count=${avatarCount})`);
   assert.equal(avatarCount,1);assert.equal(await prompt.count(),0);
   assert.equal(await p.getByRole('dialog',{name:'Новости',exact:true}).isVisible(),true);
   await p.locator('#newsGate [data-read]').click();await p.locator('#ngGo').click();
   await p.locator('#ngMsg').getByText(/Не удалось сохранить/).waitFor();
   assert.equal(await prompt.count(),0);assert.equal(avatarCount,1);
   failRead=false;await p.locator('#ngGo').click();await prompt.waitFor();
   assert.equal(await p.locator('#newsGate').count(),0);
   const afterNews=avatarCount;assert.ok(afterNews===1||afterNews===2); // startup may prefetch, but the missing-photo editor still requires confirmed news
   await prompt.getByRole('button',{name:'Позже',exact:true}).click();
   await prompt.waitFor({state:'detached'});
   await p.locator('#btnRefresh').click();await settle(p);
   assert.equal(avatarCount,afterNews);
   await p.reload({waitUntil:'domcontentloaded'});await p.waitForFunction(()=>GATE_DONE);await settle(p);
   assert.equal(await prompt.count(),0);assert.equal(avatarCount,afterNews+1);
  }else if(mode==='no-news-upload'){
   await prompt.waitFor();assert.equal(avatarCount,1);
   assert.equal(await prompt.getByRole('button',{name:'Сохранить фото'}).count(),0);
   const filePicker=p.waitForEvent('filechooser');await prompt.getByRole('button',{name:'Выбрать фото'}).click();
   await (await filePicker).setFiles({name:'portrait.png',mimeType:'image/png',buffer:Buffer.from(data.png,'base64')});
   await prompt.getByRole('img',{name:'Предпросмотр аватарки'}).waitFor();
   assert.equal(saved,false);
   await prompt.getByRole('button',{name:'Сохранить фото'}).click();await p.locator('#profileAvatarToast').getByText('Аватарка сохранена.',{exact:false}).waitFor();
   assert.equal(saved,true);
   await prompt.waitFor({state:'detached'});
  }else if(mode==='stale-relogin'||mode==='do-not-interrupt'||mode==='hidden-at-login'){
   await p.waitForFunction(()=>GATE_DONE);
   const end=Date.now()+5000;while(!released&&Date.now()<end)await p.waitForTimeout(25);
   assert.ok(released);
   if(mode==='stale-relogin'){
    await p.locator('#btnLogout').click();await login('Аватар Второй');
    await p.waitForFunction(()=>GATE_DONE);
   }else if(mode==='hidden-at-login'){
    await p.evaluate(()=>{window.avatarFixtureHidden=true;Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.avatarFixtureHidden});document.dispatchEvent(new Event('visibilitychange'));});
   }else{
    await p.locator('#btnTheme').click();await p.locator('#themePanel').waitFor({state:'visible'});
   }
   released(knownMissing());await settle(p);
   assert.equal(await prompt.count(),0);
   if(mode==='do-not-interrupt'){
    assert.equal(await p.locator('#themePanel').isVisible(),true);
    await p.locator('#thX').click();await prompt.waitFor();assert.equal(avatarCount,1);
   }else if(mode==='hidden-at-login'){
    await p.evaluate(()=>{window.avatarFixtureHidden=false;document.dispatchEvent(new Event('visibilitychange'));});
    await prompt.waitFor();assert.equal(avatarCount,1);
   }else assert.equal(avatarCount,2);
  }else if(mode==='error-retry'){
   await p.waitForFunction(()=>GATE_DONE);await settle(p);assert.equal(avatarCount,1);assert.equal(await prompt.count(),0);
   failAvatar=false;await prompt.waitFor();assert.equal(avatarCount,2);
  }else if(mode==='news-retry'){
   await p.waitForFunction(()=>!!DATA&&!document.querySelector('#siteBoot .sl-screen:not([hidden])'));await settle(p);assert.equal(avatarCount,1);assert.equal(await prompt.count(),0);
   failNews=false;await prompt.waitFor();assert.equal(avatarCount,1);
  }else{
   await p.waitForFunction(()=>GATE_DONE);await settle(p);
   assert.equal(await prompt.count(),0);
   assert.equal(avatarCount,mode==='demo'?0:1);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',mode,width);
  await c.close();
 }));
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});

const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'..');
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 for(const [width,scheme,role,renewed] of [[390,'dark','tm',true],[1440,'light','tm',false],[390,'light','manager',true],[320,'dark','seller',true]]){
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[]; p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themeLayout').setChecked(renewed);await p.locator('#thX').click();
  await p.evaluate(()=>{
   const original=demoApi;
   window.vmrTmFixture='all';window.vmrRequests=[];
   demoApi=req=>{
    if(req.action==='vmr_mine'||(req.action==='tm_report'&&req.name==='vmr')){
      window.vmrRequests.push(req.action);
      const h=['ТМ','ТТ','Дата проверки','Сценарий','Фио сотрудника','Оценка'];
      if(window.vmrTmFixture==='manual-only')return Promise.resolve({error:'network'});
      if(window.vmrTmFixture==='no-miller')return Promise.resolve({grid:[h,['Сидоров','Тест Б','01.12.2026','Продажа','Борис','68%']]});
      return Promise.resolve({grid:[h,
        ['Сидоров','Тест Б','01.12.2026','Продажа','Борис','68%'],
        ['  МИЛЛЕР ','Тест А','02.12.2026','Продажа','Анна','50%'],
        ['Миллер','Тест А','03.12.2026','Продажа','Анна','90%'],
        ['Миллер','Тест В','04.12.2026','Продажа','Вера','76%'],
        ['Сидоров','Тест В','05.12.2026','Продажа','Вера','100%']]});
    }
    if(req.action==='vmr_manual_get'&&req.statsOnly){
     window.vmrRequests.push(req.action);
     const items=[
       {id:'same-month',tt:' ТЕСТ  А ',date:'05.12.2026',scen:'Продажа',score:85,fio:'Анна',received:true,inSalon:true},
       {id:'conflict',tt:'Тест В',date:'05.12.2026',scen:'Продажа',score:70,received:false,inSalon:false},
       {id:'other-month',tt:'Тест А',date:'05.11.2026',scen:'Продажа',score:73,received:false,inSalon:true},
       {id:'other-salon',tt:'Тест Г',date:'05.12.2026',scen:'Продажа',score:58,received:false,inSalon:false},
     ];
     return Promise.resolve({tm:vmrRole()==='tm',items});
    }
    return original(req);
   };
  });
  const button=p.locator('#anVmr [data-vmr-filters]'), dialog=p.locator('#vmrFilters'), select=dialog.locator('select[name=tm]');
  if(width<600){
   const direct=p.locator('#mnav [data-mt=vmr]');
   if(await direct.isVisible())await direct.click();else {await p.locator('#mnav [data-mt=__more]').click();await p.locator('#msheet [data-mt=vmr]').click();}
  }else await p.locator('#tabseg [data-tab=vmr]').click();
  await button.waitFor();
  const open=()=>button.click(), close=()=>dialog.locator('[data-vmr-dismiss]').click();
  const apply=()=>dialog.locator('[type=submit]').click();
  const rows=()=>p.evaluate(()=>vmrFiltered(ANCACHE.vmrStats).map(r=>[r.tm,r.manualId]));
  if(role==='tm'){
   await open();assert.equal(await select.inputValue(),'Миллер');
   assert.deepEqual(await select.locator('option').allTextContents(),['Все ТМ','Миллер','Сидоров']);
   assert.match(await dialog.innerText(),/Ручные замеры без однозначной привязки видны/);
   await close();
   assert.equal((await rows()).length,4);
   assert.ok((await rows()).some(r=>r[1]==='same-month'));
   assert.ok(!(await rows()).some(r=>r[1]==='conflict'||r[1]==='other-month'));
   await open();await select.selectOption('Сидоров');await apply();assert.equal((await rows()).length,2);
   await open();assert.equal(await select.inputValue(),'Сидоров');await select.selectOption('all');await apply();assert.equal((await rows()).length,9);
   await p.evaluate(()=>loadUnifiedVmr(true,'tm'));await open();assert.equal(await select.inputValue(),'all');
   await dialog.locator('[data-vmr-reset]').click();assert.equal(await select.inputValue(),'Миллер');await apply();
   await p.evaluate(()=>{window.vmrTmFixture='manual-only';return loadUnifiedVmr(true,'tm');});await open();assert.equal(await select.count(),0);await close();assert.equal((await rows()).length,4,'missing official feed must not hide manual rows');
   await p.evaluate(()=>{window.vmrTmFixture='all';return loadUnifiedVmr(true,'tm');});await open();assert.equal(await select.inputValue(),'Миллер');await close();
   await p.evaluate(()=>{ANCACHE.vmrScope=null;window.vmrTmFixture='no-miller';return loadUnifiedVmr(true,'tm');});await open();assert.equal(await select.inputValue(),'all');await close();assert.equal((await rows()).length,5);
   await p.evaluate(()=>{SLICE_VMR_NEXT={tm:'Сидоров',src:'official'};window.vmrTmFixture='all';return loadUnifiedVmr(true,'tm');});
   await open();assert.equal(await select.inputValue(),'Сидоров');assert.equal(await dialog.locator('[name=src]').inputValue(),'official');await close();
   assert.deepEqual(await p.evaluate(()=>['Миллер Илья','Миллеров','Петров'].map(s=>vmrTmDefault([s]))),['Миллер Илья','all','all']);
   assert.equal(await p.evaluate(()=>vmrTmDefault(['Миллер Илья','Миллер Александр'])),'all');
  } else {
   await open();assert.equal(await select.count(),0);await close();
   const filtered=await rows();assert.equal(filtered.filter(r=>r[1]).length,role==='seller'?1:2);
   assert.equal(await p.evaluate(()=>window.vmrRequests.includes('tm_report')),false);
  }
  assert.deepEqual(error,[]);
  console.log('PASS',width,scheme,role,renewed?'addon':'classic');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});

const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const clean=s=>s.replace(/\s+/gu,' ').trim();
const days=Array.from({length:31},(_,i)=>String(i+1).padStart(2,'0')+'.12.2026');
const salons=['Южный','Парк Хаус','Центральный'],actual=days.map((_,i)=>i>=26?null:i===25?0:(i*17)%47);
const plan=days.map((_,i)=>i===0?1234567:i===14?null:31+i%7);
const response={salons,cards:[
 {title:'Защита экрана',dir:'Аксессуары',kind:'days',salons,days,plan,v:actual.map(v=>[null,v,null]),tot:[null,7,237],sums:[]},
 {title:'ПЗУ',dir:'Аксессуары',kind:'days',salons,days,plan:days.map(()=>null),v:actual.map(v=>[null,v,null]),tot:[null,7,237],sums:[]},
 {title:'Конверсия',dir:'Услуги',kind:'days',salons,days,plan:[],pct:true,v:actual.map(v=>[null,v,null]),tot:[null,7,23.7],sums:[]}
]};
(async()=>{
const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
try {
 for(const [width,touch,preset,scheme,role='tm'] of [[1440,false,'classic','light']]){
  const c=await browser.newContext({viewport:{width,height:900},hasTouch:touch,isMobile:touch,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>{localStorage.setItem('ny','0');Object.defineProperty(window,'ClipboardItem',{value:undefined,configurable:true});});
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();},[preset,scheme]);
  await p.evaluate(response=>{const base=api;api=(q,o)=>q.action==='cards_get'&&q.by==='salons'?Promise.resolve(response):base(q,o);},response);
  const go=async key=>{
   if(width>=1024)await p.locator('#tabnav [data-tab="'+key+'"]').click();
   else{await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="'+key+'"]').click();}
   await p.waitForFunction(key=>WRAP.dataset.tab===key,key);
  };
  await go('cards');
  const view=p.locator('#m-cards'),a=view.locator('.cc-card').first(),plot=a.locator('.cc-plot');
  await plot.locator('.cc-grid').first().waitFor({state:'attached'});

  const firstSheet=await a.evaluate(el=>cardSheets(el)[0].rows);
  assert.deepEqual(firstSheet[1],['01.12.2026',1234567,'',0,'']);
  assert.deepEqual(firstSheet[15].slice(0,2),['15.12.2026','']);
  assert.equal(await a.locator('[data-card-export-data] tbody tr').count(),0);
  assert.equal(await a.locator('[data-card-export-data] [data-rp-lazy-grid]').count(),1);
  assert.deepEqual(await a.evaluate(el=>cardSheets(el)[0].rows),firstSheet,'repeated exports are identical');
  assert.equal(await a.locator('[data-card-export-data] tbody tr').count(),0,'export must never mount a Cards table');
  assert.deepEqual(await a.evaluate(el=>{
    const row=rpLazyTemplate(el.querySelector('[data-rp-lazy-grid]')).content.querySelector('tbody tr');
    return [row.querySelector('th').textContent,row.querySelector('.pl').textContent];
  }),['01','1,2М']);
  assert.deepEqual((await view.locator('.cc-card').nth(2).evaluate(el=>cardSheets(el)[0].rows))[1].slice(0,2),['01.12.2026','']);
  const detailed=await p.evaluate(()=>{
    const row=(base,side)=>Object.assign(Array(17).fill(''),base,side);
    const grid=[
      row({1:'9',2:'Телефоны'},{15:'Дополнительный показатель'}),
      row({2:'Прогноз'},{}),
      row({2:'Дата',3:'Салон А',4:'Салон Б',5:'Итого',6:'Закрытие'},{15:'Дата',16:'Салон А'}),
      row({1:'1234567',2:'31.01.2026',3:'98765,4321',4:'0',6:'7,1234%'},{15:'31.01.2026',16:'45678,9876'}),
      row({1:'',2:'01.02.2026',3:'0',4:'',6:'0%'},{15:'01.02.2026',16:'0'}),
      row({1:'-12345,678',2:'02.02.2026',3:'',4:'-2,34567',6:''},{15:'02.02.2026',16:''}),
    ];
    const mount=document.createElement('div');mount.id='m-reports';
    mount.innerHTML=rpDetails(grid);document.body.append(mount);rpBindDensity(mount);
    try{return [...mount.querySelectorAll('.sd-card')].map(el=>{
      const before=el.querySelectorAll('table').length, sheet=cardSheets(el)[0].rows;
      if(el.querySelectorAll('table').length!==0)throw Error('export mounted the table');
      const toggle=el.querySelector('[data-tg]');toggle.focus();toggle.click();
      const grid=el.querySelector('.rp-gridw'), visible=[...grid.querySelector('tbody tr').children].map(td=>td.textContent);
      const expanded=toggle.getAttribute('aria-expanded'), after=cardSheets(el)[0].rows;
      toggle.click();toggle.click();
      return {sheet,visible,before,expanded,after,same:grid===el.querySelector('.rp-gridw'),tables:el.querySelectorAll('table').length,tab:grid.tabIndex,focus:document.activeElement===toggle};
    });}finally{mount.remove();}
  });
  assert.equal(detailed.length,2);
  for(const block of detailed){
    assert.equal(block.before,0);
    assert.equal(block.tables,1);
    assert.equal(block.expanded,'true');
    assert.equal(block.tab,0);
    assert.equal(block.focus,true);
    assert.equal(block.same,true);
    assert.deepEqual(block.after,block.sheet);
  }
  assert.deepEqual(detailed[0].sheet,[
    ['Дата','План на день','Салон А','Салон Б','Закрытие, %'],
    ['31.01.2026',1234567,98765.4321,0,7.1234],
    ['01.02.2026','',0,'',0],['02.02.2026',-12345.678,'',-2.34567,'']
  ]);
  assert.deepEqual(detailed[1].sheet,[['Дата','Салон А'],['31.01.2026',45678.9876],['01.02.2026',0],['02.02.2026','']]);
  assert.deepEqual(detailed[0].visible.slice(0,4),['31','1,2М','98,8к','0']);
  // CDN is blocked in this fixture: exercise the real Excel button and the HTML workbook fallback.
  const pending=p.waitForEvent('download');
  const excel=a.locator(':scope > .xt [data-x=xl]');
  assert.equal(await excel.isVisible(),true,'Excel is directly accessible in approved Cards rail');
  await excel.click();
  const workbook=await pending, output=await fs.readFile(await workbook.path(),'utf8');
  assert.match(workbook.suggestedFilename(),/\.xls$/);
  assert.equal(await a.locator('[data-card-export-data] table').count(),0);
  assert.match(output,/<td>01\.12\.2026<\/td><td>1234567<\/td><td><\/td><td>0<\/td>/);
  assert.deepEqual(error,[]);
  console.log('PASS workbook raw amounts, fractions, negatives, explicit zero, blank, full source dates; chart/layout preserved');
  await c.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});

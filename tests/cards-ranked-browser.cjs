const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
   const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
   res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 for(const [width,scheme,preset] of [[1440,'light','classic'],[390,'dark','style'],[320,'light','comic']]){
  const c=await b.newContext({viewport:{width,height:900},colorScheme:scheme,reducedMotion:'no-preference',serviceWorkers:'block'});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#btnTheme').click();await p.locator('#themePanel [data-pre="'+preset+'"]').click();await p.locator('#thX').click();
  await p.evaluate(()=>{
    const before=api;window.__cardReads=[];
    const salons=['Долина','Баланс','Астра','Бриз','Кварц','Факел','Ритм'];
    window.__daily={kind:'day',title:'Тестовая карточка с очень длинным названием направления',dir:'Детали продаж',salons,pct:false,
      days:['01.12.2026','02.12.2026','03.12.2026'],plan:[2,4,8],v:[[1,null,7,5,null,-1,0],[1,null,2,4,null,-2,0],[2,null,2,2,null,-3,0]],tot:[4,null,11,11,null,-6,0],sums:[{label:'Проверка',vals:[10,null,30,31,20,60,55]}]};
    window.__emp={kind:'emp',title:'По сотрудникам',total:11,rows:[
      {name:'Алена Ноль',days:2,n:0},{name:'Лев Нет',days:4,n:null},{name:'Тим Нет смен',days:0,n:40},{name:'Нина Больше продаж',days:10,n:12},{name:'Юрий Первый',days:5,n:7},{name:'Яна Второй',days:2,n:7},{name:'Даня Возврат',days:3,n:-3}]};
    api=async(params,opts)=>{
      if(params.action!=='cards_get')return before(params,opts);
      window.__cardReads.push([params.own,params.by]);
      return structuredClone({cards:params.by==='emp'?[window.__emp]:[window.__daily],salons,by:params.by}); // model independent JSON responses
    };
  });
  if(width<900){await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="cards"]').click();}
  else await p.locator('#tabseg [data-tab="cards"]').click();
  const panel=p.locator('#m-cards'), day=panel.locator('.rp-dir').first();
  await day.getByRole('heading',{name:/Тестовая карточка/}).waitFor();
  assert.equal(await day.locator('.xt [data-x="img"]').count(),1);
  assert.equal(await day.locator('.xt [data-x="txt"]').count(),1);
  assert.equal(await day.locator('.xt [data-x="xl"]').count(),1);
  assert.deepEqual(await day.locator('.rp-sn').allTextContents(),['Астра','Бриз','Долина','Ритм','Факел','Баланс','Кварц']);
  assert.deepEqual(await day.locator('.rp-sv').allTextContents(),['11 шт','11 шт','4 шт','0 шт','-6 шт','—','—']);
  const notes=day.locator('.rp-s-ident-noted');
  assert.ok(await notes.count()>0);
  assert.ok(await notes.evaluateAll(items=>items.every(row=>{
    const a=row.querySelector('.rp-sn').getBoundingClientRect(),b=row.querySelector('.rp-sx').getBoundingClientRect();
    return b.left>=a.right-1&&Math.abs(b.top-a.top)<2&&b.right<=row.getBoundingClientRect().right+1;
  })),'status notes remain to the right of the salon at each viewport');

  const sig=()=>day.evaluate(e=>{
    const nodes=[e,e.querySelector('.rp-dh h2'),e.querySelector('.rp-big'),e.querySelector('.rp-sn')];
    return nodes.map(x=>{const s=getComputedStyle(x),v=x.getBoundingClientRect();return [s.fontFamily,s.fontSize,s.transform,v.width];});
  });
  const first=await sig();await p.waitForTimeout(740);await day.locator('.rp-sn').first().hover();
  assert.deepEqual(await sig(),first,'title, figures and text metrics stay stable across tool mount, font load, and hover');
  assert.match(first[1][0],/system-ui/);
  assert.equal(await day.getByRole('button',{name:'Подробно по дням'}).count(),0);
  // The approved compact design stores the export grid in an inert JSON marker.
  // Inspect the same detached template the real Excel exporter uses, without mounting it.
  const grid=await day.evaluate(el=>{
    const host=el.querySelector('[data-card-export-data]');
    const marker=host?.querySelector('[data-rp-lazy-grid]');
    const table=marker?rpLazyTemplate(marker).content.querySelector('.rp-grid'):null;
    if(!table)return null;
    const rows=tableGrid(table);
    return {hidden:host.hidden,live:host.querySelectorAll('table').length,
      headers:[...table.querySelectorAll('thead th[title]')].map(e=>e.title),
      dates:[...table.querySelectorAll('tbody th')].map(e=>e.textContent),
      first:[...table.querySelectorAll('tbody tr:first-child td')].map(e=>e.textContent),
      workbook:cardSheets(el).some(s=>JSON.stringify(s.rows)===JSON.stringify(rows)),
      numeric:rows[1].slice(1)};
  });
  assert.ok(grid,'detached export table exists');
  assert.equal(grid.hidden,true);
  assert.equal(grid.live,0,'export must not mount the grid in the visible card');
  assert.deepEqual(grid.headers,['План на день','Астра','Бриз','Долина','Ритм','Факел','Баланс','Кварц']);
  assert.deepEqual(grid.dates,['01','02','03']);
  assert.deepEqual(grid.first,['2','7','5','1','0','-1','','']);
  assert.equal(grid.workbook,true,'actual workbook contains the complete detached table');
  assert.deepEqual(grid.numeric,[2,7,5,1,0,-1,'',''],'Excel retains numeric cells, zero, negatives and missing values');
  assert.match(await day.evaluate(el=>cardText(el)),/Последний день: 03\.12/);
  await p.evaluate(async()=>{window.__daily.sums[0].vals[0]=22;await cardsLoad(document.getElementById('m-cards'),true);});
  assert.equal(await day.locator('[data-card-export-data]').isVisible(),false);
  await p.evaluate(async()=>{
    window.__daily.title='Дней без продажи · Защита экрана';
    for(let i=0;i<9;i++){
      window.__daily.salons.push('Демо салон '+(i+1));window.__daily.tot.push(0);
      window.__daily.v.forEach(r=>r.push(null));window.__daily.sums[0].vals.push(null);
    }
    await cardsLoad(document.getElementById('m-cards'),true);
  });
  assert.equal(await day.locator('.rp-s').count(),16);
  const zero=day.locator('.rp-s').filter({hasText:'Демо салон 9'});
  assert.equal(await zero.locator('.rp-sv').innerText(),'0\u00a0шт');
  assert.equal(await zero.locator('.rp-sb i').getAttribute('data-w'),'0.0');
  assert.equal(await zero.locator('[data-cc-shop-day]').innerText(),'—');
  const astra=day.locator('.rp-s').filter({hasText:'Астра'});
  assert.equal(await astra.locator('[data-cc-shop-day]').innerText(),'2\u00a0шт');
  await day.locator('svg.cc-plot').focus();await p.keyboard.press('Home');await p.keyboard.press('Enter');
  assert.equal(await astra.locator('[data-cc-shop-day]').innerText(),'7\u00a0шт');
  assert.equal(await astra.locator('.rp-sv').innerText(),'11\u00a0шт');
  assert.equal(await day.locator('[data-cc-shop-date]').innerText(),'01.12');
  assert.match(await zero.locator('.rp-ns').innerText(),/продаж в этом месяце не было/);
  const top=await day.evaluate(e=>{
    const a=e.querySelector('.cc-chart').getBoundingClientRect(),b=e.querySelector('.cc-shops').getBoundingClientRect(),svg=e.querySelector('.cc-plot'),v=svg.viewBox.baseVal;
    return {chart:a.top,side:b.top,h:v.height,left:+svg.querySelector('.cc-grid').getAttribute('x1')};
  });
  assert.ok(top.left<=39,'Y axis begins near left edge');
  if(width>900){assert.ok(Math.abs(top.chart-top.side)<2);assert.ok(top.h>240,'long desktop list should get taller plot');}
  else {assert.ok(top.side>top.chart);assert.equal(top.h,218);}
  if(process.env.CARD_SAMPLE)await day.screenshot({path:process.env.CARD_SAMPLE+'/Защита-экрана-'+width+'.png'});
  await panel.locator('[data-cpg="emp"]').click();
  const emps=panel.locator('.rp-emp tbody tr');
  await emps.first().waitFor();
  assert.deepEqual(await emps.locator('td:first-child').allTextContents(),['Яна Второй','Юрий Первый','Нина Больше продаж','Алена Ноль','Даня Возврат','Лев Нет','Тим Нет смен']);
  assert.deepEqual(await emps.locator('td:nth-child(3)').allTextContents(),['7','7','12','0','-3','—','40']);
  assert.equal(await emps.last().locator('td:nth-child(4)').innerText(),'—');
  const val=await emps.locator('td:nth-child(4)').allTextContents();
  assert.deepEqual(val,['3,5','1,4','1,2','0','-1','—','—']);
  const rank=await p.evaluate(()=>rpCardOrder(7,i=>[1.23,1.24,null,1.31,-.02,-.08,-1.45][i],1));
  assert.deepEqual(rank,[3,0,1,4,5,6,2],'same displayed values retain input tie order, missing go last');
  assert.ok(await p.evaluate(()=>window.__cardReads.every(x=>x[0]===true)));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(error,[]);await c.close();
  console.log('PASS',width,scheme,preset,'sorted salon and employee cards, stable typography, chronological data, source scopes and exports');
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});

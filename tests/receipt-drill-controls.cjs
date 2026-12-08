const assert=require('node:assert/strict'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const source=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const engine=process.env.DRILL_WEBKIT?webkit:chromium;
 const browser=await engine.launch(process.env.DRILL_WEBKIT?{}:{executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const [width,mobile] of [[1440,false],[390,true],[320,true]]){
  const ctx=await browser.newContext({viewport:{width,height:800},hasTouch:mobile,isMobile:mobile});
  const p=await ctx.newPage(),error=[];p.setDefaultTimeout(2500);p.on('pageerror',e=>error.push(e.message));
  await p.setContent('<!DOCTYPE html><html lang="ru"><meta name="viewport" content="width=device-width, initial-scale=1"><div class="rdash" id="rdash-host"></div></html>');
  await p.addStyleTag({content:'*{box-sizing:border-box}body{font:14px system-ui;--text:#202432;--card:#fff;--line:#c3cade;--blue:#245ad2;--muted:#586181;}[hidden]{display:none!important}'});
  await p.addStyleTag({path:path.join(source,'receipt-dashboard.css')});
  await p.addScriptTag({path:path.join(source,'receipt-reasons.js')});
  await p.addScriptTag({path:path.join(source,'receipt-dashboard.js')});
  await p.evaluate(()=>{
   const row=(id,reason,s,type,d)=>({id,c:id,sKey:s,iso:d,type,status:'violation',reason,promo:'unknown',employeeKey:'e1',employeeName:'Тестовый сотрудник',ph:{n:'Учебный '+id},d:'07.12.2026'});
   const shops=[{id:'a',n:'Тест А',managers:[{id:'m1',n:'Руководитель А',role:'РТТ'}]},{id:'b',n:'Тест Б',managers:[{id:'m1',n:'Руководитель А',role:'РТТ'}]}];
   const day='2026-12-07',zeroDay='2026-12-14';
   ReceiptDashboard.mount(document.querySelector('#rdash-host'),{role:'ТМ',first:'2026-12-01',latest:zeroDay,promoSource:false,salons:shops,
    checks:[row('REF','refuse','b','smart',day),row('FORGOT','promoForgot','a','key',day)],
    counts:[{s:'a',d:day,t:'key',n:2},{s:'b',d:day,t:'smart',n:2},{s:'a',d:zeroDay,t:'key',n:2},{s:'b',d:zeroDay,t:'smart',n:2}]},()=>{});
  });
  const click=async l=>mobile?l.tap():l.click();
  const filters=p.locator('.rfilters > summary');
  await click(filters);await click(p.locator('.rfilters .receipt-reason-trigger'));
  await click(p.locator('.rfilters [data-reason-code=promoForgot]'));
  assert.match(await p.locator('#receipts').innerText(),/FORGOT/);
  await click(filters);
  await click(p.locator('#reasons [data-k=refuse]'));
  assert.match(await p.locator('#context').innerText(),/Клиент отказался · 1/);
  assert.match(await p.locator('#receipts').innerText(),/REF/);
  assert.equal(await p.locator('#reason').inputValue(),'');
  await click(p.locator('#clearDrill'));
  const first=p.locator('.point.shared-point[data-w="2026-12-07"]');
  assert.equal(await first.count(),1);
  await click(first);
  const choice=p.locator('#rd-point-choices');
  assert.deepEqual(await choice.locator('button').allTextContents(),['Смартфоны · 1 из 2','Кнопочные · 1 из 2']);
  await click(choice.locator('[data-t=key]'));
  assert.match(await p.locator('#receipts').innerText(),/FORGOT/);
  await click(first);await click(choice.locator('[data-t=smart]'));
  assert.match(await p.locator('#receipts').innerText(),/REF/);
  await click(p.locator('.point.shared-point[data-w="2026-12-14"]'));
  assert.deepEqual(await choice.locator('button').allTextContents(),['Смартфоны · 0 из 2','Кнопочные · 0 из 2']);
  await p.keyboard.press('Escape');assert.equal(await choice.isVisible(),false);
  assert.equal(await p.evaluate(()=>document.activeElement?.dataset.w),'2026-12-14');
  await p.selectOption('#salon','a');await click(p.locator('#reasons [data-k=promoForgot]'));
  assert.equal(await p.locator('#salon').inputValue(),'a');
  assert.match(await p.locator('#receipts').innerText(),/FORGOT/);
  // Rule intentionally unchanged: cross-salon repeat is a product decision.
  assert.match(await p.locator('#people').innerText(),/Нет повторов/);
  assert.deepEqual(error,[]);
  console.log('PASS',width,mobile?'touch':'desktop','summary/hidden filters; exact tie 50% and 0%; focus; salon scope');
  await ctx.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1)});

const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const source=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
 try{
 for(const [width,mobile] of [[1440,false],[390,true],[320,true]]){
  const c=await browser.newContext({viewport:{width,height:820},hasTouch:mobile,isMobile:mobile});const p=await c.newPage();p.setDefaultTimeout(2500);
  await p.setContent('<!DOCTYPE html><html lang="ru"><meta name="viewport" content="width=device-width, initial-scale=1"><div class="rdash" id="rdash-host"></div></html>');
  await p.addStyleTag({content:'*{box-sizing:border-box}body{font:14px system-ui;--text:#202432;--card:#fff;--line:#c3cade;--blue:#245ad2;--muted:#586181;}[hidden]{display:none!important}'});
  await p.addStyleTag({path:path.join(source,'receipt-dashboard.css')});
  await p.addScriptTag({path:path.join(source,'receipt-reasons.js')});
  await p.addScriptTag({path:path.join(source,'receipt-dashboard.js')});
  await p.evaluate(()=>{
   const row=(id,reason,s,type,d)=>({id,c:id,sKey:s,iso:d,type,status:'violation',reason,promo:'unknown',employeeKey:'e1',employeeName:'Тестовый сотрудник',ph:{n:'Учебный '+id},d:'07.12.2026'});
   const shops=[{id:'a',n:'Тест А',managers:[]},{id:'b',n:'Тест Б',managers:[]}],d='2026-12-07';
   const payload={role:'ТМ',first:'2026-12-01',latest:d,promoSource:false,salons:shops,
    checks:[row('SMART','refuse','a','smart',d),row('KEY','promoForgot','a','key',d)],
    counts:[{s:'a',d,t:'smart',n:10},{s:'b',d,t:'smart',n:10},{s:'a',d,t:'key',n:7,promoAudit:{applied:2,missed:1,excluded:2}},{s:'b',d,t:'key',n:3,promoAudit:{applied:5,missed:0,excluded:0}},{s:'b',d,t:'unknown',n:2}]};
   window.render=source=>ReceiptDashboard.mount(document.querySelector('#rdash-host'),{...payload,promoSource:source},()=>{});render(false);
  });
  const click=async l=>mobile?l.tap():l.click();
  const smart=p.locator('#rdSmartReport'), buttons=p.locator('#rdPhonePromo'), mode=p.locator('#rdDeviceSelect');
  assert.match(await smart.locator('.kpi').first().innerText(),/5%/);assert.match(await smart.locator('#receipts').innerText(),/SMART/);
  assert.doesNotMatch(await smart.locator('#receipts').innerText(),/KEY/);
  await p.selectOption('#salon','a');await click(mode.locator('[data-device=key]'));
  assert.equal(await smart.isVisible(),false);assert.equal(await buttons.isVisible(),true);assert.equal(await p.locator('#salon').inputValue(),'a');
  assert.match(await buttons.locator('.kpi').nth(3).innerText(),/7 чеков/);assert.match(await buttons.locator('.kpi').nth(2).innerText(),/—/);
  assert.match(await buttons.innerText(),/не считаются нарушениями/);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  await p.evaluate(()=>render(true));await click(mode.locator('[data-device=key]'));
  assert.match(await buttons.locator('.kpi').first().innerText(),/66,7%/);
  assert.match(await buttons.locator('.kpi').nth(3).innerText(),/5\s+10 чеков/); // malformed/unknown counts do not enter denominator
  await click(mode.locator('[data-device=smart]'));assert.match(await smart.locator('.kpi').first().innerText(),/5%/);
  console.log('PASS',width,'independent metrics, preserved salon, unavailable vs missed, trustworthy denominator');
  await c.close();
 }
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1)});

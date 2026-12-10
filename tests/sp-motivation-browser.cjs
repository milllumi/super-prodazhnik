const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const source=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const css=source.match(/<style id="sp-motivation-style">([\s\S]*?)<\/style>/)[1];
const code=source.slice(source.indexOf('function spBonusHTML('),source.indexOf('function bonusAuditAllowed('));
assert.ok(source.includes("if(d.spBonus&&!d.pttMultiplier)"));
assert.ok(source.includes("mountSpDov(el,view);"));
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox']});
 try{
 for(const width of [320,390,768,1024,1440])for(const dark of [false,true]){
  const page=await browser.newPage({viewport:{width,height:900},colorScheme:dark?'dark':'light'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<style>body{margin:8px;font:14px system-ui;--text:'+(dark?'#eee':'#222')+';--muted:'+(dark?'#aaa':'#555')+';--card:'+(dark?'#222':'#fff')+';--line:'+(dark?'#555':'#ddd')+';--accent:#467df0;background:var(--card);color:var(--text)}.card{padding:12px;border:1px solid var(--line);box-sizing:border-box}button{font:inherit}'+css+'</style><main id="host"></main>');
  await page.evaluate(code=>{
   window.esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
   window.allowed=true;window.bonusAuditAllowed=()=>window.allowed;window.store={get:k=>k==='token'?'token':'tm'};window.calls=[];window.rev=0;window.pct=null;window.fail='';
   window.api=async b=>{window.calls.push(b);if(window.fail)return {error:window.fail};if(b.action==='sp_dov_save'){if(b.revision!==window.rev)return {error:'revision_conflict'};window.pct=b.pct;window.rev++;}return {ok:true,code:b.code,salon:'Салон <тест>',pct:window.pct,revision:window.rev,history:window.rev?[{revision:window.rev,actor:'<img src=x>',at:'2026-12-10',before:null,after:window.pct}]:[]};};
   (0,eval)(code);
   document.querySelector('#host').innerHTML=spBonusHTML({period:'2026-12',salon:'Салон <тест>',confirmedSubtotal:1000,upper:6000,earned:null,dovPct:90,rows:[{id:'dov',earned:1000},{id:'sim',earned:null},{id:'services',earned:0},{id:'mnp',earned:null}],issues:['<img src=x>'],observed:{sim1:{fact:2,plan:4,verified:false,closed:false}}});
  },code);
  assert.equal(await page.locator('.spm-row').count(),4);assert.equal(await page.locator('.spm-card img').count(),0);
  assert.ok((await page.locator('.spm-card').innerText()).includes('Не является подтверждённой выплатой'));
  assert.ok((await page.locator('.spm-row').nth(1).innerText()).includes('Не подтверждено'));
  assert.ok((await page.locator('.spm-row').nth(2).innerText()).includes('Не выполнено'));
  await page.evaluate(()=>{window.allowed=false;mountSpDov(document.querySelector('#host'),()=>true)});
  assert.equal(await page.locator('.spm-admin').count(),0);
  await page.evaluate(()=>{window.allowed=true;mountSpDov(document.querySelector('#host'),()=>true);mountSpDov(document.querySelector('#host'),()=>true)});
  assert.equal(await page.locator('.spm-admin').count(),1);
  const c=page.locator('[data-sp-code]'),load=page.locator('[data-sp-load]'),save=page.locator('[data-sp-save]'),pct=page.locator('[data-sp-pct]'),clear=page.locator('[data-sp-clear]');
  assert.equal(await save.isDisabled(),true);await c.fill('001');await load.click();await save.waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('[data-sp-save]').disabled);
  await pct.fill('101');await save.click();assert.equal(await page.evaluate(()=>calls.length),1);
  await pct.fill('90');await save.click();await page.waitForFunction(()=>document.querySelector('[data-sp-status]').textContent.includes('ревизия 1'));
  assert.equal(await page.evaluate(()=>calls.find(x=>x.action==='sp_dov_save').code),'001');
  assert.equal(await page.evaluate(()=>calls.find(x=>x.action==='sp_dov_save').pct),90);
  assert.equal(await page.locator('[data-sp-history] img').count(),0);
  await clear.click();await page.waitForFunction(()=>document.querySelector('[data-sp-status]').textContent.includes('ревизия 2'));
  assert.equal(await page.evaluate(()=>calls.filter(x=>x.action==='sp_dov_save').at(-1).pct),null);
  await c.fill('002');assert.equal(await save.isDisabled(),true);
  await page.evaluate(()=>window.fail='feature_disabled');await load.click();await page.waitForFunction(()=>document.querySelector('[data-sp-status]').textContent.includes('отключён'));
  assert.equal(await save.isDisabled(),true);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow '+width);
  assert.deepEqual(errors,[]);await page.close();console.log('PASS SP UI '+width+' '+(dark?'dark':'light'));
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});

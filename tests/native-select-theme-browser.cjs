const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'), families=['classic','pixel','style','comic'];
const props={classic:[16,1],pixel:[20,1],style:[12,1],comic:[6,2]};
const reconFixture={
 days:['01.12','02.12','03.12'],updated:'2026-12-07T10:17:00Z',
 options:[{key:'all',label:'Всего по направлению'},{key:'primary-1',label:'Учебный салон А'},{key:'near-1',label:'Учебный салон Б',near:true,nearTo:'Учебный салон А'}]
};
reconFixture.options.forEach(o=>{o.series={traffic:[160,110,120],sim1c:[14,8,7],plan:[15,13,12],planConv:9,active:[7,8,3],inactive:[3,1,1]};});
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname,p=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));if(!p.startsWith(root+'/'))throw Error();
  res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(p)]||'application/octet-stream');res.end(await fs.readFile(p));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
 try{
 for(const [w,route] of [[1440,'reports'],[390,'recon']].filter(([w])=>!process.env.WIDTH||+process.env.WIDTH===w)){
  const c=await browser.newContext({viewport:{width:w,height:w===1440?1000:850},deviceScaleFactor:1,hasTouch:w<600,colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'});await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await c.addInitScript(()=>localStorage.setItem('ny','0'));
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  assert.equal(await p.evaluate(()=>CSS.supports('appearance:base-select')&&CSS.supports('selector(select::picker(select))')),true,'This test needs a browser supporting customizable selects');
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+(route==='reports'?'tm':'manager')+'"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  await p.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
  await p.evaluate(([r,fixture])=>{
   const original=api;window.reconReads=0;api=(req,opts)=>{
    if(req.action==='recon_get'){reconReads++;return Promise.resolve(fixture);}
    return original(req,opts);
   };
   store.del('rp:recon');if(r==='reports')RPT='recon';setTab(r);
  },[route,reconFixture]);
  const host=p.locator('#m-'+route), menuSelector='#m-'+route+' [data-rc-select]', field=p.locator(menuSelector);
  await field.waitFor();
  const mustOpen=async(target)=>{
   if(w<600)await target.tap();else await target.click();
   await target.and(p.locator(':open')).waitFor();
  };
  const measure=el=>el.evaluate(n=>{
   const c=getComputedStyle(n),p=getComputedStyle(n,'::picker(select)'),arrow=getComputedStyle(n,'::picker-icon'),spacer=getComputedStyle(n,'::before'),s=getComputedStyle(n.selectedOptions[0]),o=getComputedStyle([...n.options].find(x=>!x.selected&&x.value));
   const div=document.createElement('span');div.style.background='var(--ct-menu-surface)';n.parentElement.append(div);
   const comparison=getComputedStyle(div).backgroundColor;div.remove();
   return {scheme:c.colorScheme,appear:c.appearance,menu:p.appearance,radius:parseInt(p.borderTopLeftRadius),border:parseInt(p.borderTopWidth),
    bg:p.backgroundColor,comparison,fg:p.color,current:s.backgroundImage+' '+s.backgroundColor,other:o.backgroundImage+' '+o.backgroundColor,
    min:parseFloat(o.minBlockSize), pop:n.matches(':open'), align:[c.textAlign,c.textAlignLast,c.alignItems,c.justifyContent], arrow:[arrow.display,arrow.position,arrow.flexBasis,spacer.flexBasis], rowText:o.textAlign};
  });
  const enableTheme=(pre,scheme)=>p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();},[pre,scheme]);
  for(const pre of families){
   for(const scheme of ['light','dark']){
    await enableTheme(pre,scheme);
    await field.waitFor();
    await mustOpen(field);
    const v=await measure(field);
    assert.ok(v.pop);assert.equal(v.appear,'base-select');assert.equal(v.menu,'base-select');assert.equal(v.scheme,scheme+' only');
    assert.deepEqual([v.radius,v.border],props[pre],JSON.stringify(v));
    assert.deepEqual(v.align,['center','center','center','space-between']);
    assert.notEqual(v.arrow[0],'none');assert.equal(v.arrow[1],'static');assert.equal(v.arrow[2],v.arrow[3]);assert.equal(v.rowText,'start');
    assert.equal(v.bg,v.comparison);assert.notEqual(v.fg,v.bg);assert.notEqual(v.current,v.other);
    assert.ok(v.min>=44);assert.equal(await field.locator('optgroup').count(),2);
    const sizes=await field.evaluate(n=>Array.from(n.options,o=>{const b=o.getBoundingClientRect();return [Math.round(b.left),Math.round(b.right),Math.round(b.height),innerWidth];}));
    assert.ok(sizes.every(([l,r,h,w])=>l>=0&&r<=w&&h>=44),JSON.stringify(sizes));
    if(process.env.SHOTS&&pre==='comic'&&scheme==='light'){
      const m=await p.addStyleTag({content:'body.isdemo::after{display:none!important}.demo-banner{visibility:hidden!important}'});
      await p.screenshot({path:path.join(process.env.SHOTS,w===1440?'Список-салонов-ПК.png':'Список-салонов-телефон.png')});await m.evaluate(el=>el.remove());
    }
    await p.keyboard.press('Escape');
    await field.and(p.locator(':not(:open)')).waitFor();
    assert.equal(await field.evaluate(e=>document.activeElement===e),true,'Escape returns to the trigger');
    assert.equal(await field.inputValue(),'all','Escape does not select');
    console.log('PASS',w,route,pre,scheme,'rendered native popup, theme, touch rows, viewport, optgroups, Escape/focus');
   }
  }
  await field.evaluate(e=>{
   const disabled=new Option('Закрытый тестовый вариант','disabled');disabled.disabled=true;e.prepend(disabled);
   const hidden=new Option('Скрытый тестовый вариант','hidden');hidden.hidden=true;e.prepend(hidden);
   window.themePickEvents=[];e.addEventListener('change',()=>themePickEvents.push(e.value));
  });
  await mustOpen(field);
  assert.equal(await field.locator('option[value=hidden]').isVisible(),false);
  assert.equal(await field.evaluate(e=>e.options[1].disabled && getComputedStyle(e.options[1]).opacity),'0.55');
  if(w<600)await field.getByRole('option',{name:'Учебный салон Б'}).tap();
  else{
   await p.keyboard.press('ArrowDown');
   await p.keyboard.press('ArrowDown');
   await p.keyboard.press('Enter');
  }
  await p.waitForFunction(s=>document.querySelector(s)?.value==='near-1',menuSelector).catch(async e=>{console.error(await p.evaluate(s=>[document.querySelector(s)?.value,document.activeElement?.outerHTML.slice(0,125),themePickEvents],menuSelector));throw e;});
  assert.deepEqual(await p.evaluate(()=>themePickEvents),['near-1']);
  assert.match(await host.locator('.rc-near-tip').innerText(),/Учебный салон А/);
  assert.equal(await p.evaluate(()=>reconReads),1,'filter uses the already authorized source');
  assert.equal(await field.evaluate(e=>document.activeElement===e),true,'existing report redraw restores focus');
  if(w===1440){
   const report=p.locator('#rpKind');assert.equal(await report.evaluate(n=>getComputedStyle(n).appearance),'base-select');
   const dd=p.locator('#mgrHead .dd-b').filter({hasText:'Салон'}).first();await dd.click();
   assert.deepEqual(await dd.evaluate(e=>[getComputedStyle(e).justifyContent,getComputedStyle(e,'::after').position]),['center','absolute']);
   const compact=dd.locator('xpath=..').locator('.dd-pop');await compact.waitFor();
   const c=await compact.evaluate(e=>[getComputedStyle(e).borderTopLeftRadius,getComputedStyle(e).backgroundColor]);
   const v=await measure(field);assert.deepEqual(c,[v.radius+'px',v.bg],'existing custom selector matches the themed native popup');
   await p.keyboard.press('Escape');await compact.waitFor({state:'hidden'});
   await p.evaluate(()=>setTab('vmr'));
   await p.locator('#anVmr [data-vmr-filters]').click();
   const dialog=p.locator('#vmrFilters'), filter=dialog.locator('select[name="m"]');
   await dialog.waitFor();await mustOpen(filter);
   assert.equal(await filter.evaluate(e=>getComputedStyle(e,'::picker(select)').appearance),'base-select');
   await p.keyboard.press('Escape');
   assert.equal(await dialog.evaluate(e=>e.open),true,'Escape closes the picker before the surrounding dialog');
   assert.equal(await filter.evaluate(e=>document.activeElement===e),true);
   await p.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
   await p.locator('#btnTheme').click();await p.locator('#avatarOpen').click();
   const avatar=p.locator('#profileAvatarDialog [data-av-target]');await avatar.waitFor();
   await mustOpen(avatar);assert.equal(await avatar.evaluate(e=>getComputedStyle(e,'::picker(select)').appearance),'base-select');
   await p.keyboard.press('Escape');assert.equal(await p.locator('#profileAvatarDialog').evaluate(e=>e.open),true);
   await p.locator('#profileAvatarDialog [data-av-close]').click();
   await p.evaluate(()=>setTab('pivot'));
   const pv=p.locator('#pvValue');await pv.waitFor();assert.equal(await pv.isDisabled(),true);
   assert.equal(await pv.evaluate(e=>getComputedStyle(e).appearance),'base-select');
  }
  await p.evaluate(()=>{
   const d=document.createElement('div');d.hidden=true;
   d.innerHTML='<select id="fixture-multi" multiple><option value="0">0</option></select><select id="fixture-native" data-native-select><option value="0">0</option></select>';
   document.querySelector('#app').append(d);
  });
  for(const id of ['#fixture-multi','#fixture-native'])assert.notEqual(await p.locator(id).evaluate(n=>getComputedStyle(n).appearance),'base-select');
  await p.emulateMedia({forcedColors:'active'});
  assert.notEqual(await field.evaluate(n=>getComputedStyle(n).appearance),'base-select','forced colors keeps native behavior');
  assert.deepEqual(error,[]);
  console.log('PASS',w,route,'real keyboard/touch selection, native option events, disabled/hidden states, redraw, role-safe filters and fallback');
  await c.close();
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});

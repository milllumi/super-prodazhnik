const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const {createEvidence}=require('../.github/scripts/design-qa-visual-evidence.cjs');
const root=path.resolve(__dirname,'..'), output=path.join(root,'audit-transfer-visual');
const role=process.env.DESIGN_ROLE,scheme=process.env.DESIGN_SCHEME;
assert.ok(['seller','manager','tm'].includes(role));assert.ok(['light','dark'].includes(scheme));
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
 await fs.mkdir(output,{recursive:true});
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'),f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   assert.ok(f.startsWith(root+'/'));res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({args:['--no-sandbox']});
 const evidence=createEvidence(root,output,role,scheme,browser);
 let failures=0,opened=0;
 try{
 for(const [width,height] of [[320,900],[390,900],[568,320],[900,900],[1440,900]])for(const preset of ['classic','pixel','style','comic']){
  const name=[role,scheme,width,height,preset].join('-'),errors=[],touch=width<=900;
  const session=evidence.start(name);
  const c=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  try{
   await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await c.addInitScript(()=>localStorage.setItem('ny','0'));
   const p=await c.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
   await p.locator('#login').waitFor();
   await evidence.capture(p,session,'login');
   await p.locator('#btnIntranet').click();await p.locator('[data-demo="'+role+'"]').click();
   await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
   if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
   await p.evaluate(({preset,scheme})=>{store.set(themeKey(),JSON.stringify({pre:preset,scheme,layout:true}));themeLoad();},{preset,scheme});
   assert.equal(await p.locator('html').getAttribute('data-pre'),preset);
   assert.equal(await p.locator('html').getAttribute('data-theme'),scheme);
   try{
   if(preset==='comic'&&scheme==='dark'){
     const surfaces=await p.evaluate(()=>{
       // Isolated UI-only fixtures, using the full running site's CSS cascade.
       const sample=document.createElement('div');
       sample.style.cssText='position:fixed;left:-10000px;top:0;width:320px';
       sample.innerHTML='<div class="ncard" data-check="news">Новости</div><div class="ncard tm" data-check="important"><h3>Важные новости</h3></div><div class="nt-toast" data-check="toast"><b>Уведомление</b><span>Текст</span></div><div class="nt-pan"><div class="nt-gr"><button data-check="filter" aria-pressed="false">Новости</button><button data-check="active" aria-pressed="true">Все</button></div><button class="btn ghost" data-check="ghost">Прочитать</button><button class="nt-i"><span class="nt-k" data-check="icon">🚀</span></button></div>';
       document.body.append(sample);
       const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
       const lum=value=>{
         ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);
         return Array.from(ctx.getImageData(0,0,1,1).data.slice(0,3)).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
       };
       try{return [...sample.querySelectorAll('[data-check]')].map(e=>{
         const s=getComputedStyle(e),bg=lum(s.backgroundColor),fg=lum(s.color);
         return {name:e.dataset.check,bg,contrast:(Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)};
       });}finally{sample.remove();}
     });
     assert.equal(surfaces.length,7);
     assert.ok(surfaces.every(x=>x.bg<.20&&x.contrast>=4.5),JSON.stringify(surfaces));
   }
   }catch(e){failures++;console.error('FAIL notification surfaces',name,e.message);}
   // Real notification renderer: verify the selected group's count separately
   // from its red parent surface, and reach it by keyboard in both schemes.
   if(role==='tm'){
     try{
     await p.locator('#btnBell').click();
     const panel=p.locator('#notifPanel');
     await panel.waitFor({state:'visible'});
     // Inspect real panel geometry without invoking permission or marking actions.
     const geometry=await panel.evaluate(el=>{
       const filters=[...el.querySelectorAll('.nt-gr button')],footer=el.querySelector('.th-f');
       const buttons=[...footer.querySelectorAll('button')],status=footer.querySelector('small');
       return {count:filters.length,
         filters:filters.every(e=>e.getBoundingClientRect().height>=44&&e.scrollWidth<=e.clientWidth+1),
         footer:buttons.length>0&&buttons.every(e=>e.getBoundingClientRect().height>=44&&e.scrollWidth<=e.clientWidth+1),
         status:!status||status.getBoundingClientRect().width>=footer.clientWidth*.8,
         fit:el.scrollWidth<=el.clientWidth+1};
     });
     assert.ok(geometry.count===4&&geometry.filters&&geometry.footer&&geometry.status&&geometry.fit,JSON.stringify(geometry));
     if(preset==='comic'){
     const selected=panel.locator('.ngr.nt-gr button[aria-pressed=true]');
     await selected.waitFor({state:'visible'});
     const inactive=panel.locator('.ngr.nt-gr button[aria-pressed=false]').first();
     const readGroup=async()=>{
       await p.keyboard.press('Tab');
       await selected.focus();
       return selected.evaluate(el=>{
         const badge=el.querySelector('b'),style=getComputedStyle(el),b=getComputedStyle(badge);
         const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
         function rgba(color){ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data);}
         function lum(rgb){return rgb.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);}
         function contrast(a,b){const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
         const bg=rgba(style.backgroundColor),fg=rgba(b.color),raw=rgba(b.backgroundColor),alpha=raw[3]/255;
         const composite=raw.slice(0,3).map((v,i)=>v*alpha+bg[i]*(1-alpha));
         const red=rgba(getComputedStyle(document.documentElement).getPropertyValue('--cm-red').trim());
         return {red:bg.slice(0,3).every((v,i)=>v===red[i]),label:contrast(rgba(style.color),bg),
           count:contrast(fg,composite),focus:el.matches(':focus-visible')&&style.outlineStyle!=='none'&&parseFloat(style.outlineWidth)>=2,
           number:badge.textContent};
       });
     };
     const initial=await readGroup();
     assert.ok(initial.red&&initial.label>=4.5&&initial.count>=4.5&&initial.focus,JSON.stringify(initial));
     assert.match(initial.number,/^\d+$/);
     await inactive.click();
     const changed=await readGroup();
     assert.ok(changed.red&&changed.label>=4.5&&changed.count>=4.5&&changed.focus,JSON.stringify(changed));
     assert.match(changed.number,/^\d+$/);
     await panel.locator('[data-ntg=all]').click();
     }
     }catch(e){failures++;console.error('FAIL notification panel',name,e.message);}
     finally{
       const panel=p.locator('#notifPanel');
       if(await panel.isVisible()){
         await panel.locator('#ntX').click();
         await panel.waitFor({state:'hidden'});
       }
     }
   }
   // UI-only option samples exercise both legacy menu families in the real CSS cascade.
   // Position the isolated menus in-flow for measurement; no renderer/data/selection mutation.
   if(role==='tm'){
     const dropdowns=await p.evaluate(()=>{
       const host=document.createElement('div');
       host.style.cssText='position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;width:100%;z-index:-1';
       const labels=['Торговая точка Казань — длинное название подразделения и сотрудника','СверхдлинныйИдентификаторТорговойТочкиБезПробелов12345678901234567890123456789','Казань'];
       host.innerHTML='<div class="dd open"><div class="dd-pop"><div class="dd-list" role="listbox">'+labels.map((v,i)=>'<button type="button" class="dd-o'+(i===0?' on':'')+'" role="option" aria-selected="'+(i===0)+'"><span>'+v+'</span></button>').join('')+'</div></div></div><div class="vm-dd open"><div class="vm-pop"><div class="vm-list">'+labels.map((v,i)=>'<label class="vm-opt"><input type="checkbox" '+(i===0?'checked':'')+'><span>'+v+'</span><small>'+(i===2?'1':'1234')+'</small></label>').join('')+'</div></div></div>';
       for(const menu of host.querySelectorAll('.dd-pop,.vm-pop')){
         menu.style.setProperty('position','relative','important');menu.style.setProperty('inset','auto','important');
         menu.style.setProperty('display','block','important');menu.style.setProperty('animation','none','important');
         menu.style.setProperty('width','min(330px,calc(100vw - 24px))','important');
       }
       document.body.append(host);
       try{
         const fit=e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1;
         return ['dd','vm'].map(f=>{
           const list=host.querySelector(f==='dd'?'.dd-list':'.vm-list');
           const rows=[...list.querySelectorAll(f==='dd'?'.dd-o':'.vm-opt')],box=list.getBoundingClientRect();
           return {family:f,count:rows.length,listFits:list.scrollWidth<=list.clientWidth+1,
             rows:rows.map((row,i)=>{
               const label=row.querySelector('span'),r=row.getBoundingClientRect(),l=label.getBoundingClientRect(),meta=row.querySelector('small');
               return {label:label.textContent===labels[i]&&fit(label)&&l.right<=box.right+1,
                 row:fit(row)&&r.right<=box.right+1&&r.height>=44,
                 meta:!meta||fit(meta)&&meta.getBoundingClientRect().left>=l.right-1&&meta.textContent===(i===2?'1':'1234')};
             })};
         });
       }finally{host.remove();}
     });
     assert.equal(dropdowns.length,2);
     assert.ok(dropdowns.every(x=>x.count===3&&x.listFits&&x.rows.every(r=>r.label&&r.row&&r.meta)),JSON.stringify(dropdowns));
   }
   // Exercise the real appearance and avatar controls without changing the saved
   // theme, choosing a photo, writing avatar data or invoking system permissions.
   await p.locator('#btnTheme').click();
   const appearance=p.locator('#themePanel');
   await appearance.waitFor({state:'visible'});
   await appearance.evaluate(el=>Promise.all(el.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a=>a.finished.catch(()=>{}))));
   const longLabel='СверхдлинныйИдентификаторСотрудникаБезПробелов1234567890123456789012345678901234567890';
   const appearanceGeometry=await appearance.evaluate((el,longLabel)=>{
     const who=el.querySelector('#thWho'),old=who.textContent,scroll=el.scrollTop;
     const fit=e=>e.scrollWidth<=e.clientWidth+1;
     const results=[];
     try{
       for(const name of [old,longLabel]){
         who.textContent=name;el.scrollTop=0;
         const h=el.querySelector('.th-h').getBoundingClientRect(),x=el.querySelector('#thX').getBoundingClientRect(),n=who.getBoundingClientRect();
         const header=fit(who)&&x.left>=h.left-1&&x.right<=h.right+1&&n.right<=x.left+1&&x.width>=44&&x.height>=44;
         const tiles=[...el.querySelectorAll('.th-pre2 button:not([hidden])')].filter(e=>e.getClientRects().length).every(e=>fit(e)&&e.getBoundingClientRect().height>=44);
         el.scrollTop=el.scrollHeight;
         const f=el.querySelector('.th-f').getBoundingClientRect(),p=el.getBoundingClientRect();
         results.push({header,tiles,panel:fit(el),footer:f.bottom<=p.bottom+1&&f.top>=p.top-1&&p.bottom<=innerHeight+1&&p.top>=-1});
       }
       return results;
     }finally{who.textContent=old;el.scrollTop=scroll;}
   },longLabel);
   assert.equal(appearanceGeometry.length,2);
   assert.ok(appearanceGeometry.every(g=>g.header&&g.tiles&&g.panel&&g.footer),JSON.stringify(appearanceGeometry));
   await appearance.locator('#avatarOpen').click();
   const avatar=p.locator('#profileAvatarDialog');
   await avatar.waitFor({state:'visible'});
   const avatarGeometry=await avatar.evaluate((el,longLabel)=>{
     const help=el.querySelector('[data-av-help]'),old=help.textContent,scroll=el.scrollTop,results=[];
     try{
       for(const text of [old,longLabel]){
         help.textContent=text;el.scrollTop=0;
         const h=el.querySelector('header').getBoundingClientRect(),x=el.querySelector('[data-av-close]').getBoundingClientRect(),n=help.getBoundingClientRect();
         results.push({header:x.left>=h.left-1&&x.right<=h.right+1&&n.right<=x.left+1&&help.scrollWidth<=help.clientWidth+1,panel:el.scrollWidth<=el.clientWidth+1});
       }
       return results;
     }finally{help.textContent=old;el.scrollTop=scroll;}
   },longLabel);
   assert.equal(avatarGeometry.length,2);
   assert.ok(avatarGeometry.every(g=>g.header&&g.panel),JSON.stringify(avatarGeometry));
   await avatar.locator('[data-av-close]').click();
   await avatar.waitFor({state:'hidden'});
   assert.equal(await appearance.isVisible(),false);
   // UI-only modal fixtures: full loaded CSS cascade, no actual task or VMR writes.
   if(role==='tm'){
     const modalLayout=await p.evaluate(()=>{
       const results=[];
       if(document.querySelector('#tasksModal'))throw new Error('Tasks panel unexpectedly present before fixture');
       const inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
       for(const name of ['Казань — центр','СверхдлинныйИдентификаторПодразделенияБезПробелов1234567890123456789012345678901234567890']){
         for(const family of ['tasks','manual','detail']){
           const tasks=family==='tasks', prefix=tasks?'tk':'vm',host=document.createElement('div');
           host.id=tasks?'tasksModal':'vmrFixture';
           host.className=prefix+'-modal';
           host.style.cssText='visibility:hidden;pointer-events:none;animation:none';
           const close='<button type="button" class="icon-btn" '+(tasks?'id="tkX"':'')+' aria-label="Закрыть">×</button>';
           const header=tasks?
             '<div class="tk-h"><div><small>Работа по салонам</small><h2>Задания</h2><small>'+name+'</small></div>'+close+'</div><div class="tk-tabs">'+['Ручные замеры','Комментарии','На разбор','Анкеты на модерацию'].map(t=>'<button type="button" class="tk-tab">'+t+'<span>1234</span></button>').join('')+'</div>':
             '<div class="vm-mh"><i>95%</i><div><b>'+(family==='manual'?'Ручной замер ВМР':name)+'</b><small>'+name+'</small><small>11.12.2026 · чек-лист</small></div>'+(family==='detail'?'<span style="display:flex;gap:8px;align-items:center"><button type="button" class="btn" id="mvmCopy">📋 Копировать</button>'+close+'</span>':close)+'</div>';
           host.innerHTML='<div class="'+prefix+'-mc">'+header+'<div class="'+(tasks?'tk-b':'vm-mb')+'">'+('<p>Проверка содержимого отчёта</p>').repeat(22)+'<textarea class="mvm-ta"></textarea><div class="mvm-foot"><button type="button" class="btn" data-fixture-end>Последний элемент</button></div></div></div>';
           document.body.append(host);
           try{
             const card=host.querySelector('.'+prefix+'-mc'),head=host.querySelector(tasks?'.tk-h':'.vm-mh'),button=head.querySelector('.icon-btn'),label=head.querySelector('div'),end=host.querySelector('[data-fixture-end]');
             const rect=e=>e.getBoundingClientRect(),c=rect(card),a=rect(button),l=rect(label),h=rect(head),screen={left:0,top:0,right:innerWidth,bottom:innerHeight};
             const result={family,name,viewport:inside(c,screen),header:label.scrollWidth<=label.clientWidth+1&&inside(a,h)&&inside(l,h),target:a.width>=44&&a.height>=44,card:card.scrollWidth<=card.clientWidth+1};
             card.scrollTop=card.scrollHeight;
             const body=end.closest(tasks?'.tk-b':'.vm-mb');body.scrollTop=body.scrollHeight;
             result.end=inside(rect(end),rect(card))&&inside(rect(end),screen);
             results.push(result);
           }finally{host.remove();}
         }
       }
       return results;
     });
     assert.equal(modalLayout.length,6);
     assert.ok(modalLayout.every(g=>g.viewport&&g.header&&g.target&&g.card&&g.end),JSON.stringify(modalLayout));
   }
   // Receipt form geometry under the full stylesheet cascade. No submissions,
   // no permission changes, and no data from the authenticated user.
   const receiptForms=await p.evaluate(()=>{
     if(document.querySelector('#atq'))throw new Error('Receipt overlay already present');
     const results=[];
     for(const kind of ['seller-comment','tm-verdict']){
       for(const message of ['Не удалось сохранить. Повторите.','ОшибкаСинтетическийИдентификатор'+'1234567890'.repeat(18)]){
         const host=document.createElement('div');host.id='atq';host.className='atq';host.style.visibility='hidden';
         const actions=kind==='seller-comment'?'<button type="button" class="btn" id="atqSend">Отправить на проверку</button>':'<div class="rd-receipt-verdicts"><button type="button" data-att-verdict="closed">Без нарушения</button><button type="button" data-att-verdict="violation">Подтвердить нарушение</button></div>';
         host.innerHTML='<div class="atq-in rd-receipt-dialog"><header class="rd-receipt-header"><div><p class="rd-receipt-meta">11.12.2026 · Казань</p><h2>Смартфон</h2><p class="rd-receipt-muted">Чек № 1234</p></div><button type="button" id="atqX" class="icon-btn">×</button></header><div class="rd-receipt-body"><dl class="rd-receipt-facts"><div><dt>Цена</dt><dd>123 456 ₽</dd></div><div><dt>Сотрудник</dt><dd>Пример</dd></div><div><dt>Оплата</dt><dd>Карта</dd></div></dl><section class="rd-receipt-decision"><h3>Комментарий к чеку</h3><label>Обоснование</label><textarea rows="3"></textarea>'+actions+'<p class="rd-receipt-message">'+message+'</p></section></div></div>';
         document.body.append(host);
         try{
           const q=s=>host.querySelector(s),body=q('.rd-receipt-body'),form=q('.rd-receipt-decision'),msg=q('.rd-receipt-message'),ta=q('textarea'),btns=[...form.querySelectorAll('button')],a=ta.clientWidth;
           ta.setAttribute('aria-invalid','true');
           const fit=e=>e.scrollWidth<=e.clientWidth+1,stable=a===ta.clientWidth;
           body.scrollTop=body.scrollHeight;
           const br=body.getBoundingClientRect(),mr=msg.getBoundingClientRect();
           const result={kind,body:fit(body),form:fit(form),message:fit(msg),field:fit(ta),stable,buttons:btns.every(x=>x.offsetHeight>=44),reachable:mr.bottom<=br.bottom+1};
           if(kind==='tm-verdict'){
             const before=btns.map(x=>[x.offsetWidth,x.offsetHeight]);
             btns.forEach(x=>x.disabled=true);
             result.busy=btns.every((x,i)=>getComputedStyle(x).cursor==='not-allowed'&&x.offsetWidth===before[i][0]&&x.offsetHeight===before[i][1]);
           }else result.busy=true;
           results.push(result);
         }finally{host.remove();}
       }
     }
     return results;
   });
   assert.equal(receiptForms.length,4);
   assert.ok(receiptForms.every(g=>g.body&&g.form&&g.message&&g.field&&g.stable&&g.buttons&&g.reachable&&g.busy),JSON.stringify(receiptForms));
   // Receipt report fixture uses the real cascade and retains unknown versus zero.
   // Isolate from report handlers, so no data or authorized selection changes.
   if(role==='tm'){
     const receiptValues=await p.evaluate(()=>{
       const host=document.createElement('div');host.className='rdash';host.style.cssText='position:fixed;left:0;top:0;width:100%;visibility:hidden;pointer-events:none;z-index:-1';
       const app=document.querySelector('#wrap #app');if(!app)throw new Error('Missing app');
       app.append(host);
       try{
         return ['Казань — центр','СверхдлинныйИдентификаторТорговойТочкиБезПробелов'+'1234567890'.repeat(5)].map((name,i)=>{
           const number=i?'123 456 789 012':'0';
           host.innerHTML='<div class="kpis">'+[number,'—','0','100%'].map(v=>'<div class="kpi"><span>Чеки</span><b>'+v+'</b><small>Показатель</small></div>').join('')+'</div><section class="card panel"><button class="salon"><span><b class="name">'+name+' <small>РТТ</small></b><small><b>100%</b> · 123456 / 123456</small></span><i class="rail"></i></button><div class="bars"><button><span><b>'+name+'</b><small>123456</small></span><i class="rail"></i></button></div><div class="person"><button>'+name+'<br><small>Казань</small></button><span class="flag">1234 · повтор</span></div><div class="rd-promo-table" tabindex="0" role="region" aria-label="Акции"><table><thead><tr><th>Группа</th><th>Всего</th><th>Применена</th><th>Нет данных</th></tr></thead><tbody><tr><th scope="row">'+name+'</th><td>'+number+'</td><td>—</td><td>0</td></tr></tbody></table></div></section>';
           const q=s=>host.querySelector(s),fit=e=>e.scrollWidth<=e.clientWidth+1,values=[...host.querySelectorAll('.kpi>b')],cells=[...host.querySelectorAll('.rd-promo-table td')];
           return {kpi:fit(q('.kpis'))&&[...host.querySelectorAll('.kpi')].every(fit),salon:fit(q('.salon')),bars:fit(q('.bars button')),person:fit(q('.person')),touch:q('.person button').offsetHeight>=44,numeric:cells.every(e=>getComputedStyle(e).whiteSpace==='nowrap'),panel:fit(q('.panel')),preserved:JSON.stringify(values.map(e=>e.textContent))===JSON.stringify([number,'—','0','100%'])&&JSON.stringify(cells.map(e=>e.textContent))===JSON.stringify([number,'—','0'])};
         });
       }finally{host.remove();}
     });
     assert.equal(receiptValues.length,2);
     assert.ok(receiptValues.every(g=>g.kpi&&g.salon&&g.bars&&g.person&&g.touch&&g.numeric&&g.panel&&g.preserved),JSON.stringify(receiptValues));
   }
   const unchangedTheme=await p.evaluate(()=>{
     const de=document.documentElement,style=document.getElementById('themeCss');
     const obs=new MutationObserver(()=>{});
     obs.observe(de,{attributes:true,attributeFilter:['data-pre','data-theme','data-design','data-ios']});
     obs.observe(style,{childList:true,subtree:true,characterData:true});
     const before=style.textContent;
     try{
       themeLoad();
       return {mutations:obs.takeRecords().length,same:before===style.textContent};
     }finally{obs.disconnect();}
   });
   assert.equal(unchangedTheme.mutations,0,'same theme must not invalidate palette CSS or root theme attributes');
   assert.equal(unchangedTheme.same,true);
   if(preset==='style'){
     const dots=await p.evaluate(async()=>{
       const frame=()=>new Promise(r=>requestAnimationFrame(r));
       await frame();await frame();
       const cv=document.getElementById('bkDots'),before=BKD.P;
       const size=[cv.width,cv.height];
       window.dispatchEvent(new Event('resize'));window.dispatchEvent(new Event('resize'));
       await frame();await frame();
       return {same:before===BKD.P,size,after:[cv.width,cv.height],idle:BKD.raf===null};
     });
     assert.equal(dots.same,true,'unchanged viewport retains the same decorative particle buffer');
     assert.deepEqual(dots.after,dots.size);
     assert.equal(dots.idle,true,'reduced-motion background has no recurring frame');
   }
   const routes=await p.evaluate(()=>tabsFor(ROLE,DATA).map(x=>x[0]).filter(id=>!(ROLE==='seller'&&sellerDesktop.matches&&id==='rating')));
   session.routes=routes.slice();
   assert.ok(routes.length>=5,'role menu unexpectedly empty');
   for(const route of routes){
    try{
     if(await p.locator('#mnav').isVisible()){
      const primary=p.locator('#mnav [data-mt="'+route+'"]');
      if(await primary.isVisible())await primary.click();
      else{await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="'+route+'"]').click();}
     }else{
      const selector=role==='seller'?'#attachSellerNav [data-attach-nav="'+route+'"]':'#tabnav [data-tab="'+route+'"]';
      await p.locator(selector).click();
     }
     await p.waitForFunction(id=>WRAP.dataset.tab===id,route);
     await p.locator('#workMain').waitFor();
     // Re-select the local summary/results route without generating redundant
     // route or pane visibility mutations. Keep every existing route check.
     if(route==='main'||route==='summary'){
       const repeat=await p.evaluate(id=>{
         const obs=new MutationObserver(()=>{});
         obs.observe(WRAP,{attributes:true,attributeFilter:['data-tab']});
         const panes=[...document.querySelectorAll('.pane')];
         for(const pane of panes)obs.observe(pane,{attributes:true,attributeFilter:['hidden']});
         const before=panes.map(p=>p.hidden);
         try{
           setTab(id);
           const records=obs.takeRecords();
           return {mutations:records.length,before,after:panes.map(p=>p.hidden),route:WRAP.dataset.tab};
         }finally{obs.disconnect();}
       },route);
       assert.equal(repeat.mutations,0,'reselecting a local route must not rewrite pane visibility or data-tab');
       assert.deepEqual(repeat.after,repeat.before);
       assert.equal(repeat.route,route);
     }
     await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     // Inspect the personal hero before capturing the screenshot: an absolutely
     // positioned grade used to overlap the captioned copy-card action.
     if(role==='seller'&&route==='main'){
       const hero=p.locator('#mainc > .hero:has(>.hero-gr)');
       if(await hero.count()){
         await hero.locator(':scope > .xt[data-rb-tools] button[data-x=img]').waitFor({state:'visible'});
         const layout=await hero.evaluate(el=>{
           const q=s=>el.querySelector(s).getBoundingClientRect();
           const c=el.getBoundingClientRect(),g=q('.hero-gr'),a=q('.xt button[data-x=img]'),s=q('.hero-summary'),r=q('.hero-row');
           const overlap=(x,y)=>x.left<y.right-1&&x.right>y.left+1&&x.top<y.bottom-1&&x.bottom>y.top+1;
           return {overlap:overlap(g,a)||overlap(g,s)||overlap(a,s)||overlap(g,r)||overlap(a,r),
             contained:[g,a,s,r].every(x=>x.left>=c.left-1&&x.right<=c.right+1&&x.top>=c.top-1&&x.bottom<=c.bottom+1),
             grade:el.querySelector('.hero-gr b').textContent,expected:String(DATA.grade)};
         });
         assert.equal(layout.overlap,false,JSON.stringify(layout));
         assert.equal(layout.contained,true,JSON.stringify(layout));
         assert.equal(layout.grade,layout.expected);
       }
     }
     if(route==='analytics'){
       const summary=await p.evaluate(()=>{
         const host=document.querySelector('#m-analytics .an4');
         if(!host)return null;
         const fixture=document.createElement('dl');
         fixture.className='an4-headline';
         fixture.innerHTML='<div><dt>Факт накоплением</dt><dd class="num">1 234 567 890 ₽</dd><small>Высокоприоритетные аксессуары</small></div><div><dt>План к дате</dt><dd class="num">987 654 321 ₽</dd><small>За 9 дн. месяца</small></div><div><dt>Выполнение к дате</dt><dd class="num">123 456,78%</dd><small>План к дате выполнен</small></div>';
         host.append(fixture);
         try{return [...fixture.children].map(c=>{
           const box=c.getBoundingClientRect();
           return [...c.children].map(e=>{
             const r=e.getBoundingClientRect(),s=getComputedStyle(e);
             return {text:e.textContent,inside:r.left>=box.left-1&&r.right<=box.right+1,
               readable:e.matches('dd')?s.whiteSpace==='nowrap'&&(e.scrollWidth<=e.clientWidth+1||s.overflowX==='auto'||s.overflowX==='scroll'):e.scrollWidth<=e.clientWidth+1};
           });
         }).flat();}finally{fixture.remove();}
       });
       if(summary){assert.equal(summary.length,9);assert.ok(summary.every(x=>x.inside&&x.readable),JSON.stringify(summary));}
     }
     await evidence.capture(p,session,route);
     opened++;
     const geom=await p.evaluate(()=>({w:document.documentElement.scrollWidth,inner:innerWidth,main:document.querySelector('#workMain').getBoundingClientRect().width,active:[...document.querySelectorAll('#mnav [aria-current=page],#tabnav [aria-current=page],#attachSellerNav [aria-current=page]')].filter(el=>el.getClientRects().length).length}));
     assert.ok(geom.w<=geom.inner+1&&geom.main>0&&geom.active>=1,JSON.stringify(geom));
     // The former Forecast screen is now the actual Analytics risk chapter.
     // Preserve the main Analytics capture; inspect the real second chapter too.
     if(route==='analytics'&&role!=='seller'){
       await p.locator('#an4-tab-risk').click();
       assert.equal(await p.locator('#an4-tab-risk').getAttribute('aria-selected'),'true');
       const risk=p.locator('#anRisk .an-risk');await risk.waitFor({state:'visible'});
       const riskValues=await risk.evaluate(el=>{
         const table=el.querySelector('.ar-data table');
         const missing=el.querySelector('.ar-empty');
         if(!table)return {present:!!missing,values:0,valid:!!missing};
         const nodes=[...table.querySelectorAll('td>b')];
         const valid=nodes.length>0&&nodes.every(n=>{
           const c=n.parentElement.getBoundingClientRect(),r=n.getBoundingClientRect(),s=getComputedStyle(n);
           return n.textContent.trim()!==''&&s.whiteSpace==='nowrap'&&r.left>=c.left-1&&r.right<=c.right+1&&(n.scrollWidth<=n.clientWidth+1||s.overflowX==='auto'||s.overflowX==='scroll');
         });
         return {present:true,values:nodes.length,valid};
       });
       assert.ok(riskValues.present&&riskValues.valid,JSON.stringify(riskValues));
       await evidence.capture(p,session,'analytics-risk');
       console.log('RISK',name,JSON.stringify(riskValues));
       await p.locator('#an4-tab-pace').click();
       assert.equal(await p.locator('#an4-tab-pace').getAttribute('aria-selected'),'true');
     }
     // Exercise the real rating renderer across all presets and schemes.
     if(role==='seller'&&(route==='rating'||(route==='main'&&await p.evaluate(()=>sellerDesktop.matches)))){
       const card=p.locator('#ratingCard');
       await card.waitFor({state:'visible'});
       const keys=await p.evaluate(()=>RT_TABS.map(([key])=>key));
       assert.equal(keys.length,7,'all approved rating nominations');
       const checkRating=async key=>{
         const result=await card.evaluate((el,k)=>{
           const rows=ratingRows(DATA), actual=[...el.querySelectorAll('.rlist li')];
           const box=n=>n.getBoundingClientRect();
           const items=actual.map(li=>{
             const av=li.querySelector('.rating-avatar'),name=li.querySelector('.rating-display');
             if(!av||!name)return {valid:false};
             const a=box(av),b=box(name),r=box(li),s=getComputedStyle(name);
             return {valid:a.width>0&&a.height>0&&b.width>0&&a.right<=b.left+1&&a.left>=r.left-1&&b.right<=r.right+1,
               rank:Number(li.dataset.rank),font:s.fontFamily,size:s.fontSize,own:li.classList.contains('me')};
           });
           const winner=el.querySelector('.rr-winner h3'),top=el.querySelector('.rr-leaders,.rtop');
           return {expected:rows.map(r=>({rank:r.place,own:!!r.me})),items,
             winner:winner?.textContent||'',expectedWinner:rows.find(r=>r.place===1)?.name||'',
             top:top?.querySelectorAll('li').length||0,expectedTop:rows.filter(r=>r.place<=5).length,
             desktop:sellerDesktop.matches,basis:el.querySelector('#rrBasis')?.textContent||'',
             expectedBasis:RATING_BASIS[k],guide:!!el.querySelector('.rr-guide summary')};
         },key);
         assert.deepEqual(result.items.map(x=>({rank:x.rank,own:x.own})),result.expected);
         assert.ok(result.items.every(x=>x.valid),JSON.stringify(result));
         assert.equal(result.winner,result.expectedWinner);
         assert.equal(result.top,result.expectedTop);
         if(result.desktop){assert.equal(result.basis,result.expectedBasis);assert.equal(result.guide,true);}
         return result.items.map(x=>[x.rank,x.font,x.size]);
       };
       for(const key of keys){
         const select=card.locator('#rrType');
         if(await select.isVisible())await select.selectOption(key);
         else await card.locator('[data-rt="'+key+'"]').click();
         const first=await checkRating(key);
         await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
         assert.deepEqual(await checkRating(key),first,'rating text metrics remain stable after fonts settle');
       }
       const select=card.locator('#rrType');
       if(await select.isVisible())await select.selectOption('all');
       else await card.locator('[data-rt="all"]').click();
       console.log('RATING matrix',name,'7 nominations; rank, avatar placement, font stability and desktop explanation');
     }
     session.completed.push(route);
    }catch(e){failures++;console.error('FAIL route',name,route,e.message);}
   }
   assert.deepEqual(errors,[],'uncaught browser errors');
   session.passed=session.completed.length===routes.length;
   console.log('CASE',name,'routes',routes.length);
  }catch(e){failures++;console.error('FAIL session',name,e.message);}
  finally{await c.close();}
 }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
 const evidenceErrors=await evidence.finish();
 failures+=evidenceErrors.length;
 for(const error of evidenceErrors)console.error('FAIL visual evidence',error);
 console.log('VISUAL opened='+opened+' failures='+failures);
 await fs.writeFile(path.join(output,'summary.json'),JSON.stringify({role,scheme,opened,failures},null,2));
 assert.equal(failures,0);
})().catch(err=>{console.error(err);process.exit(1)});

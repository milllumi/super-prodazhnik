'use strict';
// Visual regression of the real isolated preview, not the separate mockup catalogue.
// No production endpoint, credentials, rights, report formulas or writes.
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const role=({sp:'СП',ptt:'ПТТ',newcomer:'НОВИЧОК',rtt:'РТТ',utt:'УТТ',tm:'ТМ'})[process.env.DESIGN_ROLE];
assert.ok(role,'DESIGN_ROLE must be explicitly set');
const seller=['СП','ПТТ','НОВИЧОК'].includes(role);
const sellerMenu=['main','point','attach','vmr','bonus','rating','news','notifications','avatar'];
const localMenu=['attach','vmr','results','dayres','days','cards','analytics','recon','dl','tasks','receiptanalytics','managerbonus','news','notifications','avatar'];
const tmMenu=['attach','vmr','results','dayres','days','cards','analytics','reports','dl','tasks','receiptanalytics','receiptquality','tmbonus','tmrating','pulse','pivot','auth','access','links','tariffs','news','notifications','avatar','avatars'];
const readySeller=['main','point','attach','vmr','bonus','rating','news','notifications','avatar'],readyNew=['news','notifications','avatar'],readyLocal=['attach','vmr','results','tasks','receiptanalytics','managerbonus','news','notifications','avatar'],readyTm=['attach','vmr','dayres','reports','dl','tasks','receiptanalytics','tmrating','pulse','news','notifications','avatar','avatars'];
const ready=new Set(role==='НОВИЧОК'?readyNew:seller?readySeller:role==='ТМ'?readyTm:readyLocal);
const labels={main:'Результаты',point:'Мой салон',attach:'Аттачмент',vmr:'ВМР',bonus:'Мой бонус',rating:'Рейтинг',results:'Месяц',dayres:'Итоги дня',days:'По дням',cards:'Карточки',analytics:'Аналитика',reports:'Отчёты',recon:'Сопоставления',dl:'Сотрудники ДЛ',tasks:'Задания',receiptanalytics:'Аналитика чеков',receiptquality:'Журнал расхождений',managerbonus:'Бонус',tmbonus:'Бонус ТМ',tmrating:'Рейтинг',pulse:'Weekly Pulse',pivot:'Сводная таблица',auth:'Входы',access:'Доступы',links:'Ссылки',tariffs:'Группы тарифов',news:'Новости',notifications:'Уведомления',avatar:'Мой аватар',avatars:'Аватары сотрудников'};
const sizes=[[320,900],[390,900],[568,320],[900,900],[1440,900]],themes=['classic','pixel','style','comic'];
(async()=>{const server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1'),f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch(e){res.statusCode=404;res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,b=await chromium.launch({args:['--no-sandbox']});
let checked=0,combinations=0;const covered=new Set();
try{for(const [width,height] of sizes)for(const theme of themes)for(const dark of [false,true]){
 const ctx=await b.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'}),p=await ctx.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>{if(r.request().url().startsWith(origin+'/'))return r.continue();external.push(r.request().url());return r.abort()});
 const dir=path.join(root,'audit-role-design-screenshots',process.env.DESIGN_ROLE,width+'x'+height+'-'+theme+'-'+(dark?'dark':'light'));await fs.mkdir(dir,{recursive:true});
 const shot=async(name)=>{await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'})};
 await p.goto(origin+'/q34-preview.html');await p.locator('#preset').selectOption(theme);if(dark)await p.locator('#scheme').click();
 await p.getByRole('button',{name:role,exact:true}).waitFor();await shot('login');if(height===320){const login=await p.locator('.roles button').evaluateAll(a=>a.map(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height}}));assert.equal(login.length,6);assert.ok(login.every(r=>r.top>=0&&r.bottom<=height+1&&r.height>=43.5),JSON.stringify({role,width,height,theme,dark,login}));}await p.getByRole('button',{name:role,exact:true}).click();
 await p.getByRole('button',{name:'Прочитано (только демо)',exact:true}).waitFor();assert.equal(await p.locator('#content').count(),0);await shot('mandatory-news');await p.getByRole('button',{name:'Прочитано (только демо)',exact:true}).click();
 if(seller&&role!=='НОВИЧОК'){await p.getByRole('button',{name:'Продолжить в демо',exact:true}).waitFor();await shot('avatar-gate');if(height===320){const r=await p.getByRole('button',{name:'Продолжить в демо',exact:true}).boundingBox();assert.ok(r.y>=0&&r.y+r.height<=height+1&&r.height>=43.5,JSON.stringify({role,width,height,theme,dark,r}));}await p.getByRole('button',{name:'Продолжить в демо',exact:true}).click();}
 const desktop=width>=901,expected=(seller?sellerMenu:role==='ТМ'?tmMenu:localMenu).filter(id=>!(desktop&&seller&&id==='rating'));
 await p.locator('#content').waitFor();await p.locator('#loader').waitFor({state:'hidden'});
 assert.deepEqual(await p.locator('.rail .nav button[data-section]').evaluateAll(a=>a.map(e=>e.dataset.section)),expected);
 assert.equal(await p.locator('#pinned-rating').count(),desktop&&seller?1:0);
 for(const id of expected){
  await p.locator('[data-section='+id+']').click();await p.locator('#loader').waitFor({state:'hidden'});
  if(desktop&&seller&&role!=='НОВИЧОК')await p.waitForFunction(()=>document.querySelector('#pinned-rating')?.getAttribute('aria-busy')==='false');
  const body=p.locator('#content');await body.locator('h2').first().waitFor();assert.equal(await body.locator('h2').first().textContent(),labels[id]);
  const pending=body.getByText('Раздел ожидает интеграции. Данные не подставляются.',{exact:true});
  if(ready.has(id)){await body.getByText(/^(Демонстрационные данные|Предварительные или неполные данные) · декабрь 2026$/).waitFor();assert.equal(await pending.count(),0);}
  else{await pending.waitFor();assert.equal(await body.locator('.metric,.table,.chart,.export-controls').count(),0);}
  await shot(id);if(height===320){const land=await p.evaluate(()=>{const n=document.querySelector('.rail .nav'),a=n.querySelector('[aria-current=page]'),h=document.querySelector('#content h2'),nr=n.getBoundingClientRect(),ar=a.getBoundingClientRect();return {navHeight:nr.height,activeVisible:ar.left>=nr.left-1&&ar.right<=nr.right+1,headingTop:h.getBoundingClientRect().top,menuItems:n.querySelectorAll('button[data-section]').length,scrollX:getComputedStyle(n).overflowX};});assert.ok(land.navHeight<=68&&land.activeVisible&&land.headingTop<height-20&&land.menuItems===expected.length&&land.scrollX==='auto',JSON.stringify({role,width,height,theme,dark,id,land}));}await body.screenshot({path:path.join(dir,id+'-content.png'),animations:'disabled',style:'.top{position:static!important}'});
  const g=await p.evaluate(()=>{const body=document.querySelector('#content'),bounds=body.getBoundingClientRect();const within=e=>{const r=e.getBoundingClientRect();return r.left>=bounds.left-1&&r.right<=bounds.right+1;};return {overflow:document.documentElement.scrollWidth>innerWidth+1,clipped:bounds.right>innerWidth+1,controls:[...body.querySelectorAll('button,select')].every(e=>e.getBoundingClientRect().height>=43.5&&within(e)),tables:[...body.querySelectorAll('.table')].every(e=>within(e)&&['auto','scroll'].includes(getComputedStyle(e).overflowX)),numbers:[...body.querySelectorAll('td.num,.metric .num')].every(e=>getComputedStyle(e).whiteSpace==='nowrap'),inert:document.querySelector('#root').inert||document.querySelector('.top').inert,active:document.querySelector('.rail .nav [aria-current=page]')?.dataset.section,header:document.querySelector('.top').getBoundingClientRect().height};});
  assert.ok(!g.overflow&&!g.clipped&&g.controls&&g.tables&&g.numbers&&!g.inert&&g.active===id,JSON.stringify({role,width,height,theme,dark,id,g}));
  covered.add(id);checked++;
 }
 if(desktop&&seller){assert.ok(await p.locator('#pinned-rating').isVisible());if(role==='НОВИЧОК')assert.match(await p.locator('#pinned-rating').textContent(),/ожидает подтверждённой привязки/);else{assert.ok(await p.locator('#pinned-rating .rating-row.first').count()>0);covered.add('rating');}}
 await p.locator('#exit').click();await p.getByRole('button',{name:role,exact:true}).waitFor();assert.equal(await p.locator('#content,#pinned-rating,.rating-row').count(),0);assert.equal(await p.locator('img[src^="data:"]').count(),0);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await ctx.close();combinations++;console.log('PASS role',role,width,height,theme,dark?'dark':'light',expected.length);
 }
 const per=(seller?sellerMenu:role==='ТМ'?tmMenu:localMenu).length;assert.equal(combinations,40);assert.equal(checked,40*per-(seller?8:0));assert.equal(covered.size,per);console.log(JSON.stringify({role,combinations,checked,covered:[...covered]}));
}finally{await b.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});

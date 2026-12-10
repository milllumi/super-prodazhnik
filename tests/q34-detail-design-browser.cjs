'use strict';
// UI-only, synthetic transport failure injection is served by this test server, never application runtime.
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),role=({sp:'СП',ptt:'ПТТ',rtt:'РТТ',utt:'УТТ',tm:'ТМ'})[process.env.DESIGN_ROLE];
assert.ok(role);const local=['РТТ','УТТ'].includes(role),seller=['СП','ПТТ'].includes(role);
const routes=[
 ['attach','Комментарии по чекам','attachment-review','Комментарии по чекам'],
 ['attach','Сводка','attachment-summary','Кнопочные телефоны · акции'],
 ['vmr','Ручные замеры','vmr-manual','107 %'],
 ['vmr','Аналитика ВМР','vmr-analytics','93,5 %'],
 ['vmr','Отработки','vmr-coach','Критерий выполнен'],
 ['vmr','Входящие ВМР','vmr-inbox','Ручной замер ВМР'],
 ['vmr','Официальные замеры','vmr-official','80 %'],
 ...(local?[['managerbonus','Пример сценария','rut-scenario','79 000 ₽'],['managerbonus','Исходный снимок','rut-snapshot','Детализация ЧС']]:[]),
 ...(role==='ТМ'?[['dayres','План день','day-plan','15 (оценка)'],['dayres','За день','day-fact','Факт за 03.12'],['reports','Операторские KPI','op','ШПД'],['reports','Экономические KPI','eco','Кредитная выручка'],['reports','ДОВ','dov','0 %'],['reports','История ДОВ','dov-history','История неполная'],['tasks','Входящие по чекам','receipt-inbox','Требуется разбор чека'],['tasks','Все задания','tasks','Забыл про акцию']]:[])
];
const sizes=[[320,900],[568,320],[1440,900]],themes=['classic','pixel','style','comic'];
(async()=>{const server=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1'),f=path.resolve(root,'.'+u.pathname);if(!f.startsWith(root+'/'))throw Error();res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch(e){res.statusCode=404;res.end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,b=await chromium.launch({args:['--no-sandbox']});
const original=await fs.readFile(path.join(root,'q34-preview.js'),'utf8'),anchor='async function transport(b){';assert.equal(original.split(anchor).length,2);
const injected=original.replace(anchor,`async function transport(b){
 const test=window.__designFault;
 if(test&&b.action===test.action&&test.remaining>0){test.remaining--;if(test.kind==='throw')throw Error('Synthetic test failure');return {error:'source_unavailable'};}
`).replace("items:[{id:'rel-demo',at,kind:'release',title:'Тестовый релиз',text:'Новый интерфейс в изолированном режиме.',tab:'news',delivery:'in_app_only'}]","items:window.__designEmptyNotifications?[]:[{id:'rel-demo',at,kind:'release',title:'Тестовый релиз',text:'Новый интерфейс в изолированном режиме.',tab:'news',delivery:'in_app_only'}]");
assert.notEqual(injected,original);assert.ok(injected.includes('items:window.__designEmptyNotifications?[]:'));
let checked=0;try{for(const [width,height] of sizes)for(const theme of themes)for(const dark of [false,true]){
 const ctx=await b.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'}),p=await ctx.newPage(),errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));
 await ctx.route('**/*',r=>{if(r.request().url()===origin+'/q34-preview.js')return r.fulfill({contentType:'application/javascript',body:injected});if(r.request().url().startsWith(origin+'/'))return r.continue();external.push(r.request().url());return r.abort()});
 const dir=path.join(root,'audit-detail-design-screenshots',process.env.DESIGN_ROLE,width+'x'+height+'-'+theme+'-'+(dark?'dark':'light'));await fs.mkdir(dir,{recursive:true});
 const body=p.locator('#content');const snap=async(name)=>{await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:path.join(dir,name+'.png'),animations:'disabled'});await body.screenshot({path:path.join(dir,name+'-content.png'),animations:'disabled',style:'.top{position:static!important}'});const g=await p.evaluate(()=>{const body=document.querySelector('#content'),bounds=body.getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth+1,clipped:bounds.right>innerWidth+1,controls:[...body.querySelectorAll('button,select')].every(e=>e.getBoundingClientRect().height>=43.5),tables:[...body.querySelectorAll('.table')].every(e=>{const r=e.getBoundingClientRect();return r.left>=bounds.left-1&&r.right<=bounds.right+1}),inert:document.querySelector('#root').inert||document.querySelector('.top').inert}});assert.ok(!g.overflow&&!g.clipped&&g.controls&&g.tables&&!g.inert,JSON.stringify({role,width,height,theme,dark,name,g}));checked++;};
 const open=async(id)=>{await p.locator('[data-section='+id+']').click();await p.locator('#loader').waitFor({state:'hidden'});if(seller&&width>=901)await p.waitForFunction(()=>document.querySelector('#pinned-rating')?.getAttribute('aria-busy')==='false');};
 await p.goto(origin+'/q34-preview.html');await p.locator('#preset').selectOption(theme);if(dark)await p.locator('#scheme').click();
 await p.getByRole('button',{name:role,exact:true}).click();await p.getByRole('button',{name:'Прочитано (только демо)',exact:true}).click();if(seller)await p.getByRole('button',{name:'Продолжить в демо',exact:true}).click();await body.waitFor();await p.locator('#loader').waitFor({state:'hidden'});
 for(const [section,label,name,marker] of routes){await open(section);const tab=body.getByRole('button',{name:label,exact:true});await tab.click();await p.locator('#loader').waitFor({state:'hidden'});if(seller&&width>=901)await p.waitForFunction(()=>document.querySelector('#pinned-rating')?.getAttribute('aria-busy')==='false');await body.getByText(marker,{exact:true}).first().waitFor();assert.equal(await body.getByRole('button',{name:label,exact:true}).getAttribute('aria-pressed'),'true');await snap(name);}
 await open('attach');await body.getByRole('button',{name:'Комментарии по чекам',exact:true}).click();await body.getByRole('button',{name:'История чека 1',exact:true}).click();await body.getByText('Решение ТМ ожидается',{exact:true}).waitFor();if(seller&&width>=901)await p.waitForFunction(()=>document.querySelector('#pinned-rating')?.getAttribute('aria-busy')==='false');await snap('attachment-history');
 if(role==='ТМ'||local){await open('tasks');await body.getByRole('button',{name:'История чека 1',exact:true}).click();await body.getByText('Решение ТМ ожидается',{exact:true}).waitFor();await snap('task-history');}
 if(role==='ТМ'){await open('avatars');await body.getByRole('button',{name:'Открыть аватар: Демо сотрудник 1',exact:true}).click();await body.getByText('Аватар не установлен',{exact:true}).waitFor();await snap('avatar-admin');}
 await p.evaluate(()=>{window.__designEmptyNotifications=true});await open('notifications');await body.getByText('Нет отображаемых уведомлений',{exact:true}).waitFor();await snap('notifications-empty');
 await p.evaluate(()=>{window.__designEmptyNotifications=false;window.__designFault={action:'q34_notification_get',kind:'throw',remaining:1}});await open('notifications');await body.getByText('Данные недоступны в тестовой оболочке.',{exact:true}).waitFor();assert.equal(await body.getByText('Нет отображаемых уведомлений',{exact:true}).count(),0);assert.equal(await body.locator('.metric,.table,.chart,.export-controls').count(),0);await snap('notifications-error');
 await body.getByRole('button',{name:'Обновить',exact:true}).click();await body.getByText('Тестовый релиз',{exact:true}).waitFor();if(seller&&width>=901)await p.waitForFunction(()=>document.querySelector('#pinned-rating')?.getAttribute('aria-busy')==='false');assert.equal(await body.locator('.report-state').count(),0);await snap('notifications-recovered');
 await p.locator('#exit').click();await p.getByRole('button',{name:role,exact:true}).waitFor();assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await ctx.close();
 }const per=routes.length+1+(role==='ТМ'||local?1:0)+(role==='ТМ'?1:0)+3;assert.equal(checked,24*per);console.log(JSON.stringify({role,checked,combinations:24}));
}finally{await b.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});

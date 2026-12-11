'use strict';
const fs=require('node:fs'),path=require('node:path');
const Provider=require('./management-month-provider-p3.cjs'),Client=require('./management-month-client-b2b.cjs'),Controller=require('./management-month-controller-b2c.cjs'),Contract=require('../q34-client-contract.js');
async function run(){
 const code=fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8');
 // Actual server functions; inject only Apps Script I/O/session boundary doubles.
 const api=new Function('let PropertiesService,SpreadsheetApp,DriveApp,Utilities;\n'+code+
 '\nreturn {route:q34ManagementMonthRoute_,allow:q34SessionRouteAllowed_,setEnv:(e)=>{PropertiesService=e.props;SpreadsheetApp=e.spreadsheet;DriveApp=e.drive;Utilities=e.utilities;ss_=e.ss;sessionUser_=e.session;readScheduleRaw_=e.schedule;kpiSpreadsheetIdRaw_=e.link}}')();
 const period='2026-12',token='12345678-1234-1234-1234-123456789abc',actor={name:'Миллер Тест',key:'миллер тест',roleTitle:'ТМ',manager:true,reset:false,row:2};
 const shops=Array.from({length:11},(_,i)=>({name:'Демо '+(i+1),code:String(i+1).padStart(3,'0'),brand:'блн'}));
 const ids=['phones','acc','serv','sim','ins'],labels=['Телефоны','Аксессуары','Услуги','Сим','Страховки'];
 const planCols=[8,9,12,5,13],goalCols=[1,4,7,13,10];
 const copy=x=>JSON.parse(JSON.stringify(x));
 let n=0,cases=0;const ck=(x,msg)=>{n++;if(!x)throw Error(n+' '+msg)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m);
 function fixture(){
  let mode='',flag=true,auth=0,rawReads=0,revision=100,active=true,purges=0;const accesses=[],calls=[];
  const blank=(r,w)=>Array.from({length:r},()=>Array(w).fill(''));
  const mapping=blank(12,13);mapping[0].splice(0,5,'Салон','Салон','РДО / ТМ / ВрИО ТМ / Партнер','Код ТТ','Бренд');shops.forEach((s,i)=>mapping[i+1].splice(0,5,s.name,s.name,actor.name,s.code,s.brand));
  const sales=[['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'],['Телефоны и планшеты','Смартфон Демо','','Миллер',shops[0].name,'Продавец','a','01.12.2026','',1,0],['Телефоны и планшеты','Смартфон Демо','','Миллер',shops[1].name,'Продавец','b','02.12.2026','',-1,-5],['Телефоны и планшеты','Смартфон Демо','','Миллер',shops[2].name,'Продавец','c','02.12.2026','',1,20],['Сим-карты','SIM allowed','','Миллер',shops[0].name,'Продавец','d','01.12.2026','',2,100],['Сим-карты','SIM excluded','','Миллер',shops[0].name,'Продавец','e','01.12.2026','',1,100]];
  const sim=[['Исключение',''],['SIM allowed',0],['SIM excluded',1]];
  const goals=blank(61,19);goals[0][0]='10.12.2026';for(let i=0;i<ids.length;i++){goals[2][goalCols[i]]=labels[i];goals[2][goalCols[i]+1]='План на день';}
  shops.forEach((s,i)=>{const row=goals[i+4];row[0]=s.name;for(const col of goalCols){row[col]=i===0?0:100;row[col+1]=3;}});
  goals[29][0]='Дата';goals[29][1]='Сим';for(let i=0;i<31;i++){goals[30+i][0]=String(i+1).padStart(2,'0')+'.12.2026';goals[30+i][2]=(i+1)/31;}
  const plan=blank(12,14);plan[0]=['Регион','ТМ','Бренд','Зона','Салон','SIM-карты итого за вычетом некорр ПД','SIM-карты 1 декада','SIM-карты 2 декада','Телефоны','Аксесс','Защита экрана шт','Носим электроника руб','Услуги','Страховки'];
  shops.forEach((s,i)=>{const row=plan[i+1];row[4]=s.name;for(const col of planCols)row[col]=i===0?0:100;});plan[2][8]=101;
  const pivot=blank(179,14);ids.forEach((id,i)=>{const offset=[0,36,72,108,144][i];pivot[offset][2]=labels[i];pivot[offset+3][2]='Дата';shops.forEach((s,j)=>pivot[offset+3][j+3]=s.name);for(let d=0;d<10;d++)pivot[offset+4+d][2]=String(d+1).padStart(2,'0')+'.12.2026';});pivot[4][3]=0;pivot[5][4]=-4;pivot[5][5]=20;pivot[112][3]=2;
  const conversion=[['Дата','%'],...Array.from({length:31},(_,i)=>[String(i+1).padStart(2,'0')+'.12.2026',1/31])];
  // Embed exact existing source rectangles at their physical offsets.
  const pad=(grid,row,col,w)=>{const out=blank(grid.length+row-1,w);grid.forEach((x,i)=>x.forEach((v,j)=>out[i+row-1][j+col-1]=v));return out;};
  const sheet=(name,id,grid)=>({getName:()=>name,getSheetId:()=>id,getLastRow:()=>grid.length,getLastColumn:()=>grid[0].length,getMaxRows:()=>grid.length,getMaxColumns:()=>grid[0].length,getRange:(row,col,nr,nc)=>{
   if(name==='Группа товаров'){rawReads++;}accesses.push(name);
   const get=()=>Array.from({length:nr},(_,i)=>Array.from({length:nc},(_,j)=>{const v=grid[row+i-1]?.[col+j-1]??'';return name==='Группа товаров'&&mode==='source'&&rawReads>=2&&row+i===2&&col+j===11?123:v;}));
   return {getValues:get,getDisplayValues:get};
  }});
  const sheets=[sheet('Группа товаров',1,sales),sheet('Сим исключения',2,sim),sheet('Цели',3,pad(goals,2,3,21)),sheet('План',4,pad(plan,2,1,14)),sheet('Детали продаж салоны',5,pivot),sheet('План по конверсии',6,pad(conversion,1,16,17))];
  const main={getId:()=> 'main-test',getSheets:()=>sheets,getSpreadsheetTimeZone:()=> 'Europe/Moscow'},book={getId:()=> 'kpi-test',getName:()=> 'KPI ОСС декабрь 2026',getSheets:()=>[sheet('Сопоставления',9,mapping)]};
  api.setEnv({props:{getScriptProperties:()=>({getProperty:k=>k==='Q34_MANAGEMENT_MONTH_ENABLED'?(flag?'1':'0'):'1'})},spreadsheet:{openById:id=>book},drive:{getFileById:id=>({getLastUpdated:()=>new Date(revision)})},utilities:{formatDate:()=>mode==='future'?'2026-12-09':'2026-12-10'},ss:()=>main,session:(_ss,t,c)=>{auth++;if(t!==token||mode==='logout'&&auth>=4)return null;const u=mode==='local'?{...actor,roleTitle:'РТТ'}:mode==='scope'&&auth>=3?{...actor,row:3,key:'чужой тм',name:'Чужой ТМ'}:actor;c.access=[u];return u;},schedule:()=>({cal:{year:2026,month:12}}),link:()=>book.getId()});
  const transport=Contract.create(async req=>{calls.push(copy(req));if(req.action==='q34_data_get')return {ok:true,format:'q34-data-v1',period,profile:{name:actor.name,role:'ТМ',manager:true},shops:mode==='foreign-client'?[{...shops[0],code:'999'}]:copy(shops),incomplete:true,payrollConfirmed:false};if(req.action==='q34_management_month_get'){const out=api.route(req);if(mode==='tampered'&&out.ok)out.report.scopeTotals.phones.observedSubtotal=999;return out;}throw Error('unexpected action');});transport.start(token);
  const session={status:()=>({state:active?'active':'signed_out',roleTitle:'ТМ'}),capture:()=>()=>active,matchesActor:name=>name===actor.name,discardScope:()=>{purges++;active=false;transport.clear()},readSystem:(a,p)=>transport.read(a,p)};
  const req={action:'q34_management_month_get',token};
  return {session,calls,accesses,route:(extra={})=>api.route({...req,...extra}),mode:m=>mode=m,disable:()=>flag=false,logout:()=>{active=false;transport.clear()},counts:()=>({auth,rawReads,purges}),shops};
 }
 let f=fixture();cases++;let a=f.route();ck(a.ok===true,'real server route');eq(a.report.scopeShopCount,11,'11 salons');eq(a.report.scopeTotals.phones.observedSubtotal,15,'signed raw observations');eq(a.report.scopeTotals.phones.observedCells,3,'coverage');eq(a.report.scopeTotals.phones.monthly,null,'conflict withheld');eq(a.report.scopeTotals.phones.planStates.conflict,1,'conflict');eq(a.report.scopeTotals.sim.observedSubtotal,2,'SIM exclusion');eq(a.report.scopeTotals.phones.comparison.different,1,'pivot disagreement');eq(a.report.scopeTotals.phones.fact,null,'no confirmed fact');eq(f.counts().rawReads,2,'paired physical reads');ck(!JSON.stringify(a).includes('Смартфон Демо')&&!JSON.stringify(a).includes('main-test'),'no raw private source');
 for(const [mode,error] of [['local','forbidden'],['source','source_changed'],['logout','auth'],['scope','scope_changed'],['future','source_unavailable']]){cases++;f=fixture();f.mode(mode);eq(f.route().error,error,mode);}
 cases++;f=fixture();eq(f.route({selection:'999'}).error,'bad_request','no client selector');eq(f.counts().auth,0,'no auth read');f.disable();eq(f.route().error,'feature_disabled','off');eq(f.counts().rawReads,0,'no source');ck(api.allow('q34_management_month_get'),'strict dispatch allow');
 cases++;f=fixture();let p=Provider.create(f.session,()=>true,period),scope=await p.readScope(),d=await p.readReport();ck(!!Client.read(d,scope),'independent typed scope');eq(d.scopeTotals.phones.observedSubtotal,15,'actual server report');eq(await p.readRights(),{text:false,xlsx:false,png:false},'no unapproved export permission');
 let paints=[],deliveries=0;const controller=Controller.create({...p,clear:()=>{paints=[];return true},paint:v=>{paints.push(v);return true},deliver:()=>{deliveries++;return true}});
 eq((await controller.load()).state,'ready','existing view paints');ck(paints.at(-1).content.includes('Демо 1'),'actual markup');eq(controller.change('selection','001').state,'ready','filter');eq(controller.change('metric','sim').state,'ready','SIM');eq(controller.change('selection','999').state,'invalid_request','foreign');eq((await controller.exportAction('text')).state,'forbidden','export denied');eq(deliveries,0,'no dispatch');f.logout();ck(!p.capture()(),'logout guard');eq(controller.change('metric','phones').state,'stale','stale view');eq(paints.length,0,'purge');
 for(const mode of ['foreign-client','tampered']){cases++;f=fixture();p=Provider.create(f.session,()=>true,period);f.mode(mode);let rejected=false;try{await p.readReport()}catch{rejected=true}ck(rejected,mode);eq(f.counts().purges,1,'scope purge');ck(!p.capture()(),'dead guard');}
 return {checks:n,cases};
}
module.exports={run};
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});

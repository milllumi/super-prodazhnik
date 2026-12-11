'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const src=read('Code.gs'),a=read('audit-spec/management-source-b1d.cjs'),b=read('audit-spec/management-snapshot-b1c.cjs');
const api=new Function('DriveApp','SpreadsheetApp','Utilities',src+`
return {q34ManagementBuildPair_,q34ManagementProject_,q34ManagementOrchestrate_,q34ManagementAuditRead_,q34ManagementMonthAuditRead_,q34SessionRouteAllowed_,q34ManagementMonthRoute_,
 setup(o){q34SessionMode_=o.mode;sessionUser_=o.session;kpiSpreadsheetIdRaw_=o.link;readScheduleRaw_=o.schedule;}}
`);
let checks=0;
function ck(x,label){if(!x)throw Error('management assertion '+(checks+1)+': '+label);checks++;}
const clone=x=>JSON.parse(JSON.stringify(x));
const pure=api(null,null,null);
const projectionTests=b.slice(b.indexOf('function run(')).replace(/projection\(/g,'project(');
new Function('project','console',"const ids=['phones','acc','serv','sim','ins'];\n"+projectionTests)(pure.q34ManagementProject_,console);
const prefix=a.slice(a.indexOf('const ids='),a.indexOf('function build('));
const sourceTests=a.slice(a.indexOf('function test('),a.indexOf('module.exports=')).replace('const b=pair(p,clone(p),scope,core);','exercise(p,scope); const b=pair(p,clone(p),scope,core);');
const count=new Function('runtime','exercise',prefix+'\nconst build=(p,s)=>runtime.q34ManagementBuildPair_(p,p,s);const pair=(a,b,s)=>runtime.q34ManagementBuildPair_(a,b,s);\n'+sourceTests+'\nreturn test(null,runtime.q34ManagementProject_);')(pure,exercise);
console.log('PASS '+count+' Q34 management source-builder assertions (actual server functions)');
function exercise(p,scope){
 const nameToGrid={
  'Группа товаров':[p.sales,1,1,11],
  'Сим исключения':[p.sim,1,1,2],
  'Цели':[p.goals,2,3,19],
  'План':[p.plan,2,1,14],
  'Детали продаж салоны':[p.pivot,1,1,14],
  'План по конверсии':[p.conversion,1,16,2]
 };
 const owner={name:'Миллер Демо',key:'миллер демо',roleTitle:'ТМ',manager:true,reset:false};
 const local={name:'Руководитель Демо',key:'руководитель демо',roleTitle:'РТТ',manager:true,reset:false};
 const utt={name:'Управляющий Демо',key:'управляющий демо',roleTitle:'УТТ',manager:true,reset:false};
 const seller={name:'Продавец Демо',key:'продавец демо',roleTitle:'СП',manager:false,reset:false};
 const h=['к л','ТТ УТ','Код ТТ','','Салон','Зона','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер','Грейд салона','','','Руководитель'];
 const mapping=[h,...scope.ownerShops.map((s,i)=>['','',s.code,'',s.name,'',s.name,'БЛН','Миллер','','','',i<2?local.name:i===2?utt.name:''])];
 function scenario(kind,actor=owner,monthly=false){
  let reads=0,rawReads=0,revision=100,mode=true,packets=0;
  const calls=[];
  const sheets=Object.entries(nameToGrid).map(([name,[rows,start,col,width]],i)=>makeSheet(name,rows,start,col,width,i+1));
  function makeSheet(name,rows,start,col,width,sid){
   return {getName:()=>name,getSheetId:()=>kind==='same-sheet-id'&&name==='Сим исключения'?1:kind==='sheet-replaced'&&name==='Группа товаров'&&reads===2?99:sid,
    getLastRow:()=>name==='Группа товаров'&&kind==='raw-over-limit'?60002:name==='Группа товаров'&&kind==='raw-tail'?3003:rows.length+start-1,
    getLastColumn:()=>col+width-1,getMaxRows:()=>Math.max(3005,rows.length+start-1),getMaxColumns:()=>Math.max(26,col+width-1),
    getRange(r,c,n,w){
     calls.push([name,r,c,n,w]);if(n>2000)throw Error('oversize chunk');
     function values(){
      return Array.from({length:n},(_,i)=>Array.from({length:w},(_,j)=>{
       const ri=r+i-start,cj=c+j-col;
       if(name==='Группа товаров'&&kind==='raw-tail'&&ri===3002){const tail=rows[1].slice();tail[10]=50;return tail[cj]??'';}
       if(name==='Группа товаров'&&kind==='receipt-drift'&&reads===2&&ri===1&&cj===6)return 'changed receipt';
       if(name==='Группа товаров'&&kind==='date-object'&&ri===1&&cj===7)return new Date('2026-11-30T21:30:00Z');
       if(name==='Сопоставления'&&kind==='assignment-drift'&&reads===3&&ri===1&&cj===12)return utt.name;
       return rows[ri]?.[cj]??'';
      }));
     }
     return {getValues(){if(name==='Группа товаров'){rawReads++;if(r===1)packets++;if(kind==='source-revision'&&packets===2)revision++;}return values();},getDisplayValues(){return values().map(x=>x.map(String));}};
    }};
  }
  if(kind==='duplicate-sheet')sheets.push(makeSheet('группа товаров',p.sales,1,1,11,90));
  const mapSheet=makeSheet('Сопоставления',mapping,1,1,13,91);
  const book={getId:()=> 'mapping-id',getName:()=> 'KPI ОСС Декабрь 26 (рабочая)',getSheets:()=>[mapSheet]};
  const ss={getId:()=> 'main-id',getSpreadsheetTimeZone:()=>kind==='wrong-tz'?'UTC':'Europe/Moscow',getSheets:()=>sheets};
  const runtime=api({getFileById:id=>({getLastUpdated:()=>new Date(id==='main-id'?revision:200)})},{openById:id=>{if(id!=='mapping-id')throw Error('wrong link');return book;}},{formatDate:d=>new Date(+d+3*3600000).toISOString().slice(0,-1)});
  runtime.setup({
   mode:()=>mode&&kind!=='legacy-mode',
   session:(_ss,token,c)=>{reads++;if(token!=='test-token'||(kind==='revoked'&&reads===3))return null;if(kind==='mode-change'&&reads===3)mode=false;
    const u=kind==='reset'?{...actor,reset:true}:actor;c.access=[owner,local,utt,seller];if(kind==='duplicate-user')c.access.push(actor);return u;},
   link:()=>kind==='link-change'&&reads===3?'changed-id':'mapping-id',schedule:()=>({cal:{year:2026,month:12}})
  });
  const result=monthly?runtime.q34ManagementMonthAuditRead_(ss,'test-token'):runtime.q34ManagementAuditRead_(ss,'test-token');
  return {result,reads,rawReads,calls,packets};
 }
 let r=scenario('ok');ck(r.result.shops?.length===11,'TM full territory');ck(r.reads===3&&r.packets===2,'three context / two packet reads');ck(!r.result.servingReady&&!r.result.sourceComplete,'not serving');
 ck(r.result.shops.find(s=>s.shop.code==='demo-1').directions.phones.observedSubtotal===120,'actual raw classifier');
 r=scenario('ok',local);ck(r.result.shops?.length===2,'RTT isolated');
 r=scenario('ok',utt);ck(r.result.shops?.length===1,'UTT isolated');
 r=scenario('raw-tail');ck(r.result.shops?.find(s=>s.shop.code==='demo-1').directions.phones.observedSubtotal===170,'beyond 3001 included');ck(r.calls.some(x=>x[0]==='Группа товаров'&&x[1]===2001),'bounded tail chunks');
 r=scenario('date-object');ck(r.result.shops?.find(s=>s.shop.code==='demo-1').directions.phones.days[0].value===120,'Moscow date conversion');
 for(const [kind,error,actor] of [
  ['legacy-mode','scope_unavailable'],['reset','scope_unavailable'],['duplicate-user','scope_unavailable'],['ok','scope_unavailable',seller],
  ['revoked','scope_changed'],['assignment-drift','scope_changed',local],['mode-change','scope_changed'],['link-change','source_unavailable'],
  ['receipt-drift','source_changed'],['sheet-replaced','source_changed'],['source-revision','source_changed'],
  ['duplicate-sheet','source_unavailable'],['same-sheet-id','source_unavailable'],['raw-over-limit','source_unavailable'],['wrong-tz','source_unavailable']
 ]){const x=scenario(kind,actor);ck(x.result.error===error,kind+' got '+JSON.stringify(x.result).slice(0,100));}

 // v59h2b2c-c: same trusted orchestration for the private full-scope monthly DTO.
 for(const actor of [owner,local,utt]){
  const m=scenario('ok',actor,true),s=scenario('ok',actor);
  const size=actor===owner?11:actor===local?2:1;
  ck(m.result.format==='management-month-audit-v1'&&m.result.rows.length===size,'monthly authorized scope');
  ck(m.reads===3&&m.packets===2,'monthly independent reads');
  ck(m.result.selection===null&&m.result.scopeShopCount===size&&m.result.selectedShopCount===size,'monthly full scope only');
  ck(m.result.auditOnly===true&&!m.result.servingReady&&!m.result.sourceComplete&&!m.result.payrollConfirmed,'monthly fail closed');
  ck(JSON.stringify(m.result.rows.map(r=>r.shop))===JSON.stringify(s.result.shops.map(r=>r.shop)),'same identity');
  for(const id of ['phones','acc','serv','sim','ins']){
   const a=m.result.scopeTotals[id],b=s.result.shops.map(x=>x.directions[id]),known=b.filter(x=>x.observedSubtotal!==null);
   ck(a.observedSubtotal===(known.length?known.reduce((n,x)=>n+x.observedSubtotal,0):null),'monthly observed subtotal');
   ck(a.observedCells===b.reduce((n,x)=>n+x.observedDays,0)&&a.expectedCells===size*s.result.day,'monthly coverage');
   ck(a.fact===null&&a.pct===null&&a.forecast===null&&a.complete===false,'monthly no fabricated facts');
  }
 }
 for(const [kind,error,actor] of [['legacy-mode','scope_unavailable'],['reset','scope_unavailable'],['duplicate-user','scope_unavailable'],['ok','scope_unavailable',seller],['revoked','scope_changed'],['assignment-drift','scope_changed',local],['mode-change','scope_changed'],['link-change','source_unavailable'],['receipt-drift','source_changed'],['sheet-replaced','source_changed'],['source-revision','source_changed'],['duplicate-sheet','source_unavailable'],['same-sheet-id','source_unavailable'],['raw-over-limit','source_unavailable'],['wrong-tz','source_unavailable']]){
  ck(scenario(kind,actor,true).result.error===error,'monthly '+kind);
 }
 ck(pure.q34SessionRouteAllowed_('q34_management_month_get'),'P3-n monthly session route');
 ck(!pure.q34SessionRouteAllowed_('q34_management_month_audit_get'),'monthly audit helper stays private');
 ck(pure.q34ManagementMonthRoute_({action:'q34_management_month_get'}).error==='auth','missing session');
 ck(pure.q34ManagementMonthRoute_({action:'q34_management_month_get',token:'fixture',selection:'999'}).error==='bad_request','no client territory override');

 ck(!pure.q34SessionRouteAllowed_('q34_management_get')&&!pure.q34SessionRouteAllowed_('q34_management_audit_get'),'not routable');
}
console.log('PASS '+checks+' Q34 management read orchestration assertions');

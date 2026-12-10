'use strict';
// b5c-a: validate a server-redacted card DTO against an independent scope.
// No receipt packet, schedule grid, authorization or network in this module.
const defs=[['screen','Дней без продажи · Защита экрана','Аксессуары','quantity'],['pzu','ПЗУ','Аксессуары','line'],['watch','Часы','Аксессуары','line'],['head','Наушники','Аксессуары','line'],['bp','БП','Услуги','line'],['clean','Чистка','Услуги','line'],['pack','Пакет','Услуги','line']];
const kinds=['chart','card','text','xlsx'],own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const finite=Number.isFinite,nullable=x=>x===null||finite(x),unique=a=>new Set(a).size===a.length;
const dense=a=>Array.isArray(a)&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),sum=a=>a.length?a.reduce((s,x)=>s+x,0):null;
const eq=(a,b)=>a===b||finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const round=x=>Number(new Intl.NumberFormat('en-US',{useGrouping:false,maximumFractionDigits:2}).format(x));
const stamp=i=>String(i+1).padStart(2,'0')+'.12.2026';
const notice='Наблюдения из чеков · полнота и отработка смен не подтверждены';
const shiftNotice='Аудиторская сортировка: знаменатель предварительный; действующая формула не изменена.';
function validate(d,s,q){
 if(!exact(s,['period','role','shops','staff','canCards','canStaff'])||s.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(s.role)||s.canCards!==true||typeof s.canStaff!=='boolean'||!dense(s.shops)||!s.shops.length||s.shops.length>2000||!s.shops.every(x=>exact(x,['name','code','brand'])&&Object.values(x).every(str))||!unique(s.shops.map(x=>x.code))||!unique(s.shops.map(x=>x.name.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ')))||!dense(s.staff)||s.staff.length>10000||!s.staff.every(e=>exact(e,['id','name','shops'])&&str(e.id)&&str(e.name)&&dense(e.shops)&&e.shops.length&&unique(e.shops)&&e.shops.every(k=>s.shops.some(x=>x.code===k)))||!unique(s.staff.map(e=>e.id)))return false;
 if(!exact(q,['by','selection'])||!['salons','emp'].includes(q.by)||q.by==='emp'&&!s.canStaff||!(q.selection===null||s.shops.some(x=>x.code===q.selection)))return false;
 if(!exact(d,['format','period','asOf','role','by','selection','auditOnly','sourceComplete','servingReady','productionReady','payrollConfirmed','filters','cards','notice'])||d.format!=='management-cards-audit-v1'||d.period!==s.period||d.role!==s.role||d.by!==q.by||d.selection!==q.selection||d.auditOnly!==true||['sourceComplete','servingReady','productionReady','payrollConfirmed'].some(k=>d[k]!==false)||d.notice!==notice||!same(d.filters,s.shops)||typeof d.asOf!=='string'||!/^(0[1-9]|[12][0-9]|3[01])\.12\.2026$/.test(d.asOf)||!dense(d.cards)||d.cards.length!==7)return false;
 const day=+d.asOf.slice(0,2),shops=s.shops.filter(x=>q.selection===null||x.code===q.selection),codes=new Set(shops.map(x=>x.code)),staff=new Map(s.staff.filter(e=>e.shops.some(c=>codes.has(c))).map(e=>[e.id,e]));
 let employeeBasis=null;
 for(let i=0;i<7;i++){
  const c=d.cards[i],[id,title,dir,mechanic]=defs[i],common=['id','title','dir','unit','mechanic','fact','complete','rows','selectedSubtotal'];
  if(!exact(c,common.concat(q.by==='salons'?['legacyMonthTotal','daily','knownCells','expectedCells','plan','sums']:['attributedSubtotal','unattributedSubtotal','confirmedPerShift']))||c.id!==id||c.title!==(q.by==='emp'?title.replace(/^Дней без продажи · /,''):title)||c.dir!==dir||c.mechanic!==mechanic||c.unit!=='count'||c.fact!==null||c.complete!==false||!nullable(c.selectedSubtotal)||!dense(c.rows))return false;
  let previous=Infinity,missing=false;const sorted=(v)=>{if(v===null){missing=true;return true;}if(missing||v>previous)return false;previous=v;return true;};
  if(q.by==='salons'){
   if(c.rows.length!==shops.length||!unique(c.rows.map(r=>r?.shop?.code))||!dense(c.daily)||c.daily.length!==day||!dense(c.plan)||c.plan.length!==day||c.plan.some(x=>x!==null)||!Array.isArray(c.sums)||c.sums.length)return false;
   for(const r of c.rows){
    if(!exact(r,['shop','values','observedSubtotal','legacyMonthTotal','knownDays','expectedDays','noSaleDays','fact'])||!shops.some(x=>same(x,r.shop))||!dense(r.values)||r.values.length!==day||!r.values.every(nullable)||!nullable(r.observedSubtotal)||!eq(r.observedSubtotal,sum(r.values.filter(finite)))||r.legacyMonthTotal!==(r.observedSubtotal??0)||r.knownDays!==r.values.filter(finite).length||r.expectedDays!==day||r.noSaleDays!==null||r.fact!==null||!sorted(r.observedSubtotal===null?null:round(r.observedSubtotal)))return false;
   }
   if(!eq(c.selectedSubtotal,sum(c.rows.map(r=>r.observedSubtotal).filter(finite)))||c.legacyMonthTotal!==(c.selectedSubtotal??0)||c.knownCells!==c.rows.reduce((n,r)=>n+r.knownDays,0)||c.expectedCells!==day*shops.length||!c.daily.every((v,j)=>nullable(v)&&eq(v,sum(c.rows.map(r=>r.values[j]).filter(finite)))))return false;
  }else{
   if(c.rows.length>staff.size||!unique(c.rows.map(r=>r?.employee?.id))||c.confirmedPerShift!==null||!nullable(c.attributedSubtotal)||!nullable(c.unattributedSubtotal))return false;
   const basis=[];
   for(const r of c.rows){
    if(!exact(r,['employee','receiptDays','scheduleShifts','days','daySource','observedSubtotal','legacyCount','perShift','confirmedPerShift'])||!exact(r.employee,['id','name'])||staff.get(r.employee.id)?.name!==r.employee.name||!Number.isSafeInteger(r.receiptDays)||r.receiptDays<1||r.receiptDays>day||!(r.scheduleShifts===null||Number.isSafeInteger(r.scheduleShifts)&&r.scheduleShifts>0&&r.scheduleShifts<=(day-1)*shops.length)||r.days!==(r.scheduleShifts??r.receiptDays)||r.daySource!==(r.scheduleShifts===null?'scoped_receipt_days':'scoped_schedule_before_cutoff')||!nullable(r.observedSubtotal)||r.legacyCount!==(r.observedSubtotal??0)||!nullable(r.perShift)||!eq(r.perShift,r.observedSubtotal===null?null:r.observedSubtotal/r.days)||r.confirmedPerShift!==null||!sorted(r.perShift))return false;
    basis.push([r.employee.id,r.receiptDays,r.scheduleShifts,r.days,r.daySource]);
   }
   basis.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
   if(employeeBasis!==null&&!same(employeeBasis,basis))return false;employeeBasis=basis;
   if(!eq(c.attributedSubtotal,sum(c.rows.map(r=>r.observedSubtotal).filter(finite)))||!eq(c.selectedSubtotal,sum([c.attributedSubtotal,c.unattributedSubtotal].filter(finite))))return false;
  }
 }
 return true;
}
function read(d,s,q){try{return validate(d,s,q)?JSON.parse(JSON.stringify(d)):null;}catch(_){return null;}}
function state(d,s,q,id,index=null){
 const v=read(d,s,q);if(!v)return null;const c=v.cards.find(x=>x.id===id);if(!c)return null;
 const n=+v.asOf.slice(0,2);if(q.by==='emp'&&index!==null||q.by==='salons'&&index!==null&&(!Number.isSafeInteger(index)||index<0||index>=n))return null;
 const selected=q.by==='salons'?(index??n-1):null;
 const rows=c.rows.map(r=>q.by==='salons'?{...r,selectedValue:r.values[selected]}:{...r});
 const chart=q.by==='salons'?{labels:Array.from({length:n},(_,i)=>stamp(i)),series:[{id:'estimate',label:'Наблюдения из чеков (не факт)',style:'dashed',values:c.daily.slice()}],unit:'шт.',defaultIndex:selected,asOf:v.asOf,kind:'audit',subject:c.title}:null;
 return {period:v.period,asOf:v.asOf,role:v.role,by:v.by,selection:v.selection,filters:v.filters,cards:v.cards.map(x=>({id:x.id,title:x.title,dir:x.dir})),card:{...c,rows},chart,selected,notice:v.notice,shiftNotice:q.by==='emp'?shiftNotice:null};
}
const rightsOK=r=>exact(r,kinds)&&kinds.every(k=>typeof r[k]==='boolean');
const origin=r=>r.daySource==='scoped_receipt_days'?'Дни с чеками (резерв)':'Смены по графику до даты источника';
function model(d,s,q,id,index,kind,rights){
 if(!rightsOK(rights)||!kinds.includes(kind)||!rights[kind])return null;
 const v=state(d,s,q,id,index);if(!v||kind==='chart'&&!v.chart)return null;
 const c=v.card,context=[v.notice,'Период: '+v.period+' · Источник: '+v.asOf,'Область: '+(q.selection===null?'Все доступные салоны':v.filters.find(x=>x.code===q.selection).name),'Механика: '+(c.mechanic==='quantity'?'Количество товара с учётом знака':'Количество подходящих строк чека'),'Наблюдаемый итог: '+(c.selectedSubtotal??'—')];
 let chart=null,table;
 if(v.chart){
  context.push('Выбранная дата: '+v.chart.labels[v.selected],'Покрытие: '+c.knownCells+' из '+c.expectedCells,'Дни без продаж не подтверждены');
  chart={title:'Динамика наблюдений',headers:['Дата','Наблюдения'],rows:v.chart.labels.map((x,i)=>[x,c.daily[i]])};
  table={title:'По салонам · наблюдения',headers:['Салон','Наблюдаемый итог','Выбранный день','Известно дней','Ожидалось дней','Дней без продаж',...v.chart.labels],rows:c.rows.map(r=>[r.shop.name,r.observedSubtotal,r.selectedValue,r.knownDays,r.expectedDays,r.noSaleDays,...r.values])};
 }else{
  context.push(v.shiftNotice,'Не распределено по сотрудникам: '+(c.unattributedSubtotal??'—'));
  table={title:'По сотрудникам · предварительно',headers:['Сотрудник','Дни с чеками','Смены по графику','Дни (предв.)','Источник дней','Продажи (наблюдения)','За смену (предв.)','За смену подтверждено'],rows:c.rows.map(r=>[r.employee.name,r.receiptDays,r.scheduleShifts,r.days,origin(r),r.observedSubtotal,r.perShift,r.confirmedPerShift])};
 }
 return {title:'SUPER PROдажник · '+c.title+' · аудит',context,chart,table,selected:v.selected,m:v.chart};
}
const safe=x=>x===null?'—':typeof x==='number'?String(x):(/^[=+\-@\t\r\n]/.test(String(x).trimStart())?"'":"")+String(x).replace(/[\t\r\n]/g,' ');
function exportFor(d,s,q,id,index,kind,rights,engine,doc,geometry){
 const m=model(d,s,q,id,index,kind,rights);if(!m)return null;
 try{
  if(kind==='text')return [m.title,...m.context,...[m.chart,m.table].filter(Boolean).flatMap(t=>[t.title,t.headers.map(safe).join('\t'),...t.rows.map(r=>r.map(safe).join('\t'))])].map(x=>x.replace(/[\r\n]/g,' ')).join('\n');
  if(kind==='xlsx')return engine?.workbook(m)??null;
  if(!engine||typeof engine.image!=='function'||!doc||typeof geometry!=='function')return null;
  const table=q.by==='salons'?{title:m.table.title,headers:['Салон','Итог','Выбранный день','Покрытие','Дней без продаж'],rows:m.table.rows.map(r=>[r[0],r[1],r[2],r[3]+' / '+r[4],r[5]])}:{title:m.table.title,headers:['Сотрудник','Дни / источник','Продажи','За смену (предв.)','Подтверждено'],rows:m.table.rows.map(r=>[r[0],r[3]+' · '+r[4]+' · чеки '+r[1]+' / график '+(r[2]??'—'),r[5],r[6],r[7]])};
  return engine.image({...m,table},kind,doc,geometry);
 }catch(_){return null;}
}
module.exports={read,state,model,exportFor};

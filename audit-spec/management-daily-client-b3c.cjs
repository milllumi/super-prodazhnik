'use strict';
// v59h2b3c: offline client contract. Full-scope DTO only; independently
// established rights and date, local filters; no route or grants.
const IDS=['phones','acc','serv','sim','ins'];
const LABELS={phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',sim:'SIM',ins:'Страховки'};
const STATUS={unconfirmed_plan:'План не подтверждён',zero_monthly:'Нулевой месячный план',missing_weight:'Нет календарного коэффициента',legacy_override:'Ручной план · предварительно',future_base:'Базовый план будущего дня',legacy_complete_inputs:'Расчёт по сводной · предварительно',legacy_partial_inputs:'Неполные входы сводной'};
const COMP={matched:'Совпадает со сводной',different:'Расхождение со сводной',raw_only:'Только первичный источник',pivot_only:'Только сводная · факт неизвестен',both_absent:'Нет наблюдений'};
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const norm=x=>String(x??'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const finite=Number.isFinite,optional=x=>x===null||finite(x);
const identity=x=>exact(x,['name','code','brand'])&&Object.values(x).every(str)&&!x.code.startsWith('#');
const same=(a,b)=>a.name===b.name&&a.code===b.code&&a.brand===b.brand;
const unit=k=>k==='sim'?'count':'rub';
const day=x=>typeof x==='string'&&/^(0[1-9]|[12][0-9]|3[01])\.12\.2026$/.test(x)?+x.slice(0,2):null;
const near=(a,b)=>a===b||finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
const totalKeys=['unit','subtotal','known','expected','unknown','plan','fact','pct','complete'];
function totals(rows,mode){
 const out={};
 for(const k of IDS){
  const values=rows.map(r=>r.directions[k][mode==='dayplan'?'estimate':'observed']).filter(v=>v!==null);
  const sum=values.length?values.reduce((n,x)=>n+x,0):null;
  if(!optional(sum))return null;
  out[k]={unit:unit(k),subtotal:sum,known:values.length,expected:rows.length,unknown:rows.length-values.length,plan:null,fact:null,pct:null,complete:false};
 }
 return out;
}
function equalTotals(a,b){
 return !!b&&exact(a,IDS)&&IDS.every(k=>exact(a[k],totalKeys)&&totalKeys.every(f=>f==='subtotal'?near(a[k][f],b[k][f]):a[k][f]===b[k][f]));
}
function readUnsafe(d,e,request){
 if(!exact(e,['period','role','shops','canResults','canPlan'])||e.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(e.role)||
 typeof e.canResults!=='boolean'||typeof e.canPlan!=='boolean'||!Array.isArray(e.shops)||!e.shops.length||e.shops.length>2000||
 !Array.from(e.shops).every(identity)||new Set(e.shops.map(s=>s.code)).size!==e.shops.length||new Set(e.shops.map(s=>norm(s.name))).size!==e.shops.length||
 !exact(request,['mode','date','asOf'])||!['dayres','dayplan'].includes(request.mode)||!day(request.date)||!day(request.asOf)||
 (request.mode==='dayplan'?!e.canPlan:!e.canResults))return null;
 const mode=request.mode,planMode=mode==='dayplan',date=day(request.date),asOf=day(request.asOf);
 if(!planMode&&date>asOf)return null;
 if(!exact(d,['format','period','asOf','date','role','auditOnly','servingReady','sourceComplete','productionReady','payrollConfirmed','selection','rows','scopeTotals','selectedTotals'])||
 d.format!==(planMode?'management-dayplan-audit-v1':'management-dayres-audit-v1')||d.period!==e.period||d.role!==e.role||d.asOf!==request.asOf||d.date!==request.date||
 d.auditOnly!==true||d.servingReady!==false||d.sourceComplete!==false||d.productionReady!==false||d.payrollConfirmed!==false||d.selection!==null||
 !Array.isArray(d.rows)||d.rows.length!==e.shops.length)return null;
 const seen=new Set(),rows=[];
 for(const r of d.rows){
  if(!exact(r,['shop','directions'])||!identity(r.shop)||seen.has(r.shop.code)||!e.shops.some(s=>same(s,r.shop))||!exact(r.directions,IDS))return null;
  seen.add(r.shop.code);
  for(const k of IDS){
   const v=r.directions[k];
   if(planMode){
    if(!exact(v,['unit','estimate','status','plan','pct','complete'])||v.unit!==unit(k)||v.plan!==null||v.pct!==null||v.complete!==false||!optional(v.estimate)||v.estimate<0||!own(STATUS,v.status))return null;
    const known=['legacy_override','future_base','legacy_complete_inputs','legacy_partial_inputs'].includes(v.status);
    if(known!==(v.estimate!==null)||(v.status==='legacy_override'&&date!==asOf)||(v.status==='future_base'&&date<=asOf)||
    (['legacy_complete_inputs','legacy_partial_inputs'].includes(v.status)&&date>asOf))return null;
   }else{
    if(!exact(v,['unit','observed','observation','comparison','fact','pct','plan','forecast','complete'])||v.unit!==unit(k)||!optional(v.observed)||
    v.fact!==null||v.pct!==null||v.plan!==null||v.forecast!==null||v.complete!==false||!own(COMP,v.comparison))return null;
    const known=v.observed!==null;
    if(v.observation!==(known?'observed_raw':'unknown')||!(known?['matched','different','raw_only']:['pivot_only','both_absent']).includes(v.comparison))return null;
   }
  }
  rows.push({shop:{...r.shop},directions:JSON.parse(JSON.stringify(r.directions))});
 }
 const t=totals(rows,mode);
 if(!equalTotals(d.scopeTotals,t)||!equalTotals(d.selectedTotals,t))return null;
 return {period:d.period,role:d.role,date:d.date,asOf:d.asOf,mode,rows};
}
function read(d,e,r){try{return readUnsafe(d,e,r);}catch(_){return null;}}
function view(d,e,r,selection=null,id='phones',full=false){
 const x=read(d,e,r);
 if(!x||!IDS.includes(id)||typeof full!=='boolean'||!(selection===null||str(selection)&&x.rows.some(z=>z.shop.code===selection)))return null;
 const selected=selection===null?x.rows:x.rows.filter(z=>z.shop.code===selection);
 return {format:'management-daily-view-audit-v1',period:x.period,role:x.role,date:x.date,asOf:x.asOf,mode:x.mode,
 auditOnly:true,servingReady:false,sourceComplete:false,notice:'Аудит данных · полнота не подтверждена · не для начисления зарплаты',
 selection,metric:id,full,filters:[{code:null,label:'Все доступные салоны'},...x.rows.map(z=>({code:z.shop.code,label:z.shop.name}))],
 directions:IDS.map(k=>({key:k,label:LABELS[k]})),rows:selected,scopeTotals:totals(x.rows,x.mode),selectedTotals:totals(selected,x.mode),
 chart:null,underFilterEnabled:false};
}
const rightsOK=r=>exact(r,['png','text','xlsx'])&&Object.values(r).every(v=>typeof v==='boolean');
function exportModel(d,e,r,selection,id,full,kind,rights){
 if(!rightsOK(rights)||!['png','text','xlsx'].includes(kind)||rights[kind]!==true)return null;
 const v=view(d,e,r,selection,id,full);if(!v)return null;
 const plan=v.mode==='dayplan',keys=full?IDS:[id],rows=[];
 const heading=plan?'План день':'За день';
 const headers=['Объект','Направление','Ед.',plan?'Предварительный план':'Наблюдаемые продажи (не факт)','Наблюдений','Ожидалось','Нет данных','План','Факт','%','Статус'];
 const add=(name,k,value,known,expected,status)=>rows.push([name,LABELS[k],k==='sim'?'шт.':'₽',value,known,expected,expected-known,null,null,null,status]);
 for(const z of v.rows)for(const k of keys){const a=z.directions[k],value=plan?a.estimate:a.observed;add(z.shop.name,k,value,value===null?0:1,1,plan?STATUS[a.status]:COMP[a.comparison]);}
 for(const [name,t] of [['Итого · выбранные салоны',v.selectedTotals],...(selection===null?[]:[['Итого · доступная территория',v.scopeTotals]])])
 for(const k of keys){const a=t[k];add(name,k,a.subtotal,a.known,a.expected,'Предварительный subtotal · полнота не подтверждена'.replace('subtotal','подытог'));}
 return {title:'SUPER PROдажник · '+heading+' · аудит',context:[v.notice,'Дата: '+v.date,'Дата источника: '+v.asOf,'Роль: '+v.role,'Выбор: '+(selection===null?'Все доступные салоны':v.rows[0].shop.name)],chart:null,table:{title:heading,headers,rows},selected:null,m:null};
}
function exportText(d,e,r,s,id,full,rights){
 const m=exportModel(d,e,r,s,id,full,'text',rights);if(!m)return null;
 const safe=v=>v===null?'—':typeof v==='number'?String(v):(/^[=+\-@\t\r]/.test(String(v).trimStart())?"'":"")+String(v).replace(/[\t\r\n]/g,' ');
 return [...m.context.map(safe),m.table.headers.map(safe).join('\t'),...m.table.rows.map(z=>z.map(safe).join('\t'))].join('\n');
}
module.exports={read,view,exportModel,exportText};

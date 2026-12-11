'use strict';
const Reports=require('../q34-client-reports.js'),Shell=require('./management-reports-shell-p2.cjs');
const exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const str=x=>typeof x==='string'&&x.length>0&&x.length<=500&&!/[\x00-\x1f]/.test(x);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const tabs={sales:true,sim:true,recon:false};
const labels=['Телефоны','Аксессуары','Услуги','Сим','Страховки'];
const sum=a=>a.some(x=>x!==null)?a.filter(x=>x!==null).reduce((s,x)=>s+x,0):null;
const near=(a,b)=>a===b||Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
function valid(v,s,q){
 try{
  if(!exact(v,['tab','selection','filters','asOf','period','notice','tables','actions','sourceComplete','payrollConfirmed','productionReady'])||v.tab!==q.tab||v.selection!==q.selection||v.period!==s.period||!str(v.notice)||! /^(0[1-9]|[12][0-9]|3[01])\.12\.2026$/.test(v.asOf)||v.sourceComplete!==false||v.payrollConfirmed!==false||v.productionReady!==false||!exact(v.actions,['text','xlsx'])||v.actions.text!==false||v.actions.xlsx!==false||!Array.isArray(v.filters)||v.filters.length!==s.shops.length||new Set(v.filters.map(x=>x.code)).size!==s.shops.length||!v.filters.every(x=>exact(x,['code','label'])&&s.shops.some(z=>z.code===x.code&&z.name===x.label))||!Array.isArray(v.tables)||v.tables.length!==(q.tab==='sales'?11:5))return false;
  const chosen=s.shops.filter(x=>q.selection===null||x.code===q.selection).map(x=>x.name).sort(),day=+v.asOf.slice(0,2);
  if(!chosen.length)return false;
  const names=(rows)=>same(rows.map(r=>r[0]).sort(),chosen);
  const cell=x=>x===null||Number.isFinite(x)||str(x);
  for(const t of v.tables)if(!exact(t,['title','headers','rows'])||!str(t.title)||!Array.isArray(t.headers)||!t.headers.length||t.headers.length>10005||!t.headers.every(str)||!Array.isArray(t.rows)||t.rows.length>10005||!t.rows.every(r=>Array.isArray(r)&&r.length===t.headers.length&&r.every(cell)))return false;
  if(q.tab==='sales'){
   const hs=['Салон','Наблюдаемая сумма','Наблюдений','Ожидается','Факт','Прогноз','План месяца','Цель на дату','Отставание (набл.)','Прогноз (набл.), %','Основание плана'],hd=['День','Наблюдаемая сумма','Наблюдений','Ожидается','Статус','Факт','Доля','План','Набл. выполнение, %'];
   for(let i=0;i<5;i++){
    const t=v.tables[i*2],d=v.tables[i*2+1],rs=t.rows.slice(0,-1),total=t.rows.at(-1);
    if(t.title!==labels[i]+' · '+(i===3?'шт.':'₽')||d.title!==labels[i]+' · динамика'||!same(t.headers,hs)||!same(d.headers,hd)||!names(rs)||!total||total[0]!=='Итого · выбор'||!t.rows.every(r=>r[4]===null&&r[5]===null&&['matched','unconfirmed','conflict'].includes(r[10])&&r.slice(1,10).every(x=>x===null||Number.isFinite(x)))||!rs.every(r=>Number.isSafeInteger(r[2])&&r[2]>=0&&r[2]<=day&&r[3]===day&&(r[2]===0)===(r[1]===null))||!near(total[1],sum(rs.map(r=>r[1])))||total[2]!==rs.reduce((a,r)=>a+r[2],0)||total[3]!==chosen.length*day||d.rows.length!==31||!d.rows.every((r,j)=>r[0]===j+1&&r[5]===null&&['observed','unknown','future'].includes(r[4])&&r.slice(1,4).concat(r.slice(6)).every(x=>x===null||Number.isFinite(x))&&(j>=day?r[1]===null&&r[2]===null&&r[3]===null&&r[4]==='future':r[3]===chosen.length&&Number.isSafeInteger(r[2])&&r[2]>=0&&r[2]<=chosen.length&&(r[2]===0?r[4]==='unknown'&&r[1]===null:r[4]==='observed'&&Number.isFinite(r[1])))))return false;
    if(!near(total[1],sum(d.rows.map(r=>r[1])))||total[2]!==d.rows.slice(0,day).reduce((a,r)=>a+r[2],0))return false;
   }
   const t=v.tables[10];if(t.title!=='Диагностика'||!same(t.headers,['Показатель','Значение'])||!same(t.rows.map(r=>r[0]),['selectedRows','recognizedNoGroupPhones','noGroupPhoneCells','noGroupPhoneObserved','excludedSim','conflictingSim','conflictingSimCells'])||!t.rows.every(r=>r[1]===null||Number.isFinite(r[1])))return false;
  }else{
   const [a,b,k,z,p]=v.tables,groups=b.rows.map(r=>r[0]),num=x=>x===null||Number.isFinite(x);
   if(a.title!=='Салонные итоги · исключение 0'||b.title!=='Группы и дневная динамика · исключения 0 и 1'||k.title!=='KPI SIM'||z.title!=='Баракат · все категории исключения'||p.title!=='Покрытие'||!same(a.headers,['Салон',...groups,'Наблюдаемая сумма','Факт'])||!same(b.headers,['Группа','Статус','Салонная сумма','Дневная сумма',...Array.from({length:groups.length?day:0},(_,i)=>String(i+1))])||!names(a.rows)||!a.rows.every(r=>r.at(-1)===null&&r.slice(1).every(num)&&near(r.at(-2),sum(r.slice(1,-2))))||!b.rows.every((r,i)=>['mapped','unmapped','conflict'].includes(r[1])&&r.slice(2).every(num)&&near(r[2],sum(a.rows.map(z=>z[i+1])))&&near(r[3],sum(r.slice(4))))||!same(k.headers,['Салон','Показатель','Групп','Наблюдения','Доля','Факт'])||k.rows.length!==(chosen.length+1)*2||!k.rows.every(r=>['Итого',...chosen].includes(r[0])&&['highBundlePlusPlus','premium'].includes(r[1])&&Number.isSafeInteger(r[2])&&num(r[3])&&r[4]===null&&r[5]===null)||!same(z.headers,['Салон','Наблюдения','Факт',...Array.from({length:day},(_,i)=>String(i+1))])||!names(z.rows.slice(0,-1))||z.rows.at(-1)?.[0]!=='Итого'||!z.rows.every(r=>r[2]===null&&r.slice(1).every(num)&&near(r[1],sum(r.slice(3))))||!same(p.headers,['Показатель','Значение'])||!same(p.rows.map(r=>r[0]),['eligible','excluded','blank','conflict','unmapped','tariffConflict','exclusionConflict','Салонная сумма','Дневная сумма'])||!p.rows.every(r=>num(r[1])))return false;
  }
  return true;
 }catch{return false}
}
function create(session,current,period){
 const deny=()=>{throw Error('selected_report_scope_denied')};
 if(period!=='2026-12'||typeof current!=='function'||!session||!['capture','status','matchesActor','discardScope','readSystem'].every(k=>typeof session[k]==='function'))return deny();
 const guard=session.capture(),live=()=>{try{return current()===true&&guard()===true&&session.status().state==='active'&&session.status().roleTitle==='ТМ'}catch{return false}};
 let bound=null,ticket=0;
 const readScope=async n=>{
  if(!live()||n!==ticket)return deny();const r=await session.readSystem('q34_data_get',{});
  if(!live()||n!==ticket||!r||!['ready','partial'].includes(r.state)||!r.data)return deny();
  const v=Reports.tmScope(r.data,period);
  if(v.state!=='ready'||!session.matchesActor(v.data.actor)){session.discardScope();return deny()}
  const scope={period,shops:v.data.salons.map(s=>({name:s.name,code:s.code,brand:s.brand})).sort((a,b)=>a.code.localeCompare(b.code))};
  if(bound&&!same(scope,bound)){session.discardScope();return deny()}
  bound=JSON.parse(JSON.stringify(scope));return scope;
 };
 async function load(params={}){
  if(!live()||!(exact(params,[])||exact(params,['tab'])||exact(params,['tab','selection'])))return deny();
  const q={tab:params.tab??'sales',selection:Object.hasOwn(params,'selection')?params.selection:null};
  if(!['sales','sim'].includes(q.tab)||!(q.selection===null||str(q.selection)&&q.selection.length<=200&&q.selection.trim()===q.selection))return deny();
  const n=++ticket,scope=await readScope(n);
  if(q.selection!==null&&!scope.shops.some(x=>x.code===q.selection))return deny();
  const r=await session.readSystem('q34_selected_report_get',q);
  if(!live()||n!==ticket||!r||r.state!=='ready'||!r.data)return deny();
  if(!session.matchesActor(r.data.actor)||!valid(r.data.report,scope,q)){session.discardScope();return deny()}
  const v=JSON.parse(JSON.stringify(r.data.report)),last=await readScope(n);
  if(!live()||n!==ticket||!same(scope,last))return deny();return v;
 }
 return Object.freeze({capture:()=>live,load});
}
// Existing shell markup, only two independently connected tabs. No export grants.
function mount(root,provider){
 let serial=0,dead=false,tab='sales',selection=null;
 const live=()=>!dead&&provider.capture()(),clear=()=>{root.replaceChildren();return false};
 async function change(k,value){
  if(!live())return clear();
  if(k!=='tab'&&k!=='shop'||k==='tab'&&!['sales','sim'].includes(value))return false;
  const q={tab:k==='tab'?value:tab,selection:k==='tab'?null:value},n=++serial;clear();
  try{const v=await provider.load(q);if(!live()||n!==serial)return false;tab=q.tab;selection=q.selection;root.innerHTML=Shell.renderReport(v,tabs);return true}catch{if(n===serial)clear();return false}
 }
 const changed=e=>{if(!root.contains(e.target))return;const k=e.target.matches('[data-reports-tab]')?'tab':e.target.matches('[data-reports-shop]')?'shop':null;if(k)void change(k,e.target.value||null)};
 root.addEventListener('change',changed);
 return Object.freeze({load:()=>change('tab','sales'),change,checkSession:()=>live()||clear(),destroy(){dead=true;serial++;clear();root.removeEventListener('change',changed)}});
}
module.exports={create,mount,valid};

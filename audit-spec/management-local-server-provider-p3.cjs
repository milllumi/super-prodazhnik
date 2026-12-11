'use strict';
// Same-session local server candidate. Existing reference and view formulas are reused.
// No client-provided source authority, near, plan or export grants.
const Personal=require('../q34-client-personal.js'),{reconcile}=require('./management-reconciliation-refs-c2a.cjs'),Client=require('./management-reconciliation-client-c2c.cjs');
const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===k.length&&k.every(z=>Object.hasOwn(x,z));
const same=(a,b)=>a===b||a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
const fields=['sim1c','traffic','simOp','inactive','active'],actions={chart:false,card:false,text:false,xlsx:false};
const roles={'РТТ':'RTT','УТТ':'UTT'};
const dense=a=>Array.isArray(a)&&Array.from({length:a.length},(_,i)=>Object.hasOwn(a,i)).every(Boolean);
const date=x=>typeof x==='string'&&/^2026-12-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
function prepare(p,shops,title,selection,today){
 try{
 const withTraffic=p?.format==='q34-local-reconciliation-v2';
 if(!exact(p,[...(withTraffic?['traffic']:[]),'format','period','role','asOf','cutoff','shops','withheld','canPlan','near','actions','auditOnly','sourceComplete','servingReady','productionReady','payrollConfirmed'])||!['q34-local-reconciliation-v1','q34-local-reconciliation-v2'].includes(p.format)||p.period!=='2026-12'||p.role!==title||!roles[title]||!date(p.asOf)||!date(today)||p.asOf>today||!Number.isSafeInteger(p.cutoff)||p.cutoff<1||p.cutoff!==+p.asOf.slice(-2)||p.canPlan!==false||!same(p.near,[])||!same(p.actions,actions)||p.auditOnly!==true||p.sourceComplete!==false||p.servingReady!==false||p.productionReady!==false||p.payrollConfirmed!==false||!same(p.withheld,fields.slice(withTraffic?2:1))||!dense(p.shops)||p.shops.length!==shops.length||new Set(p.shops.map(x=>x.code)).size!==shops.length)return null;
 const n=p.cutoff,own=shops.map(x=>x.code);
 if(!p.shops.every(r=>exact(r,['code','name','brand','values'])&&shops.some(z=>z.code===r.code&&z.name===r.name&&z.brand===r.brand)&&dense(r.values)&&r.values.length===n&&r.values.every(v=>v===null||Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER)))return null;
 const tr=withTraffic?p.traffic:null;
 if(withTraffic&&(!exact(tr,['asOf','throughDay','rows'])||!date(tr.asOf)||tr.asOf>today||tr.throughDay!==Math.min(n,+tr.asOf.slice(-2))||!dense(tr.rows)||tr.rows.length!==own.length||new Set(tr.rows.map(r=>r.code)).size!==own.length||!tr.rows.every(r=>exact(r,['code','values'])&&own.includes(r.code)&&dense(r.values)&&r.values.length===n&&r.values.every((v,i)=>v===null||i<tr.throughDay&&Number.isSafeInteger(v)&&v>=0))))return null;
 const role=roles[title],scope={role,period:p.period,asOf:p.asOf,cutoff:n,own,near:[],canPlan:false},authority={role,period:p.period,asOf:p.asOf,own,nearGrants:[],canPlan:false};
 const packet={period:p.period,cutoff:n,sourceComplete:false,series:Object.fromEntries(fields.map(k=>[k,k==='sim1c'?{period:p.period,asOf:p.asOf,throughDay:n,revision:'paired-server-observation',status:'dated',rows:own.map(code=>({code,identity:'exact',values:p.shops.find(x=>x.code===code).values.slice()}))}:k==='traffic'&&withTraffic?{period:p.period,asOf:tr.asOf>p.asOf?p.asOf:tr.asOf,throughDay:tr.throughDay,revision:'paired-server-traffic-observation',status:'dated',rows:own.map(code=>({code,identity:'exact',values:tr.rows.find(x=>x.code===code).values.slice()}))}:{period:null,asOf:null,throughDay:0,revision:null,status:'ambiguous',rows:own.map(code=>({code,identity:'ambiguous',values:Array(n).fill(null)}))}]))};
 const clientScope={role,period:p.period,cutoff:n,canPlan:false,own:shops.map(x=>({code:x.code,label:x.name})),near:[],actions:{...actions}};
 const bundle={format:'reconciliation-audit-bundle-v1',projections:['all',...own].map(s=>reconcile(scope,packet,authority,null,s))};
 const v=Client.view(bundle,clientScope,selection);
 if(!v)return null;
 // Restore explicit report/source dates and selected-population coverage without
 // confusing the report cutoff with source freshness or treating null as zero.
 const coverage=k=>{const cells=v.series[k].reduce((a,d)=>[a[0]+d.observed,a[1]+d.observed+d.unknown],[0,0]);return cells[0]+'/'+cells[1]+' наблюдений'};
 const trafficNotice=withTraffic?'трафик: датированные наблюдения закреплённых салонов, даты источника по '+tr.asOf+', учтено по '+p.period+'-'+String(tr.throughDay).padStart(2,'0')+', '+coverage('traffic'):'трафик не подтверждён';
 return {bundle,clientScope,view:{...v,notice:'Аудит · Отчёт по '+p.asOf+' · SIM 1С: совпавшие наблюдения, '+coverage('sim1c')+' · '+trafficNotice+' · операторские данные не подтверждены · не для начисления зарплаты'}};
 }catch{return null}
}
function build(p,shops,title,selection,today){return prepare(p,shops,title,selection,today)?.view??null}
function open(session,current,period,now=Date.now){
 const deny=()=>{throw Error('local_reconciliation_server_denied')};
 if(period!=='2026-12'||typeof current!=='function'||typeof now!=='function'||!['capture','status','matchesActor','discardScope','readLocalScope','readLocalReconciliation'].every(k=>typeof session?.[k]==='function'))return deny();
 const guard=session.capture(),title=session.status().roleTitle,live=()=>current()===true&&guard()===true&&session.status().state==='active'&&session.status().roleTitle===title&&!!roles[title];
 let bound=null,ticket=0;
 async function scope(n){
  if(!live()||n!==ticket)return deny();const r=await session.readLocalScope();if(!live()||n!==ticket||!['ready','partial'].includes(r?.state)||!r.data)return deny();
  const v=Personal.personal(r.data,period,title,session.matchesActor);
  if(v.state!=='partial'||!v.data){session.discardScope();return deny()}
  const list=v.data.shops.map(s=>({code:s.code,name:s.name,brand:s.brand})).sort((a,b)=>a.code.localeCompare(b.code));
  if(bound&&!same(bound,list)){session.discardScope();return deny()}bound=list;return list;
 }
 async function read(params={}){
  if(!live()||!(exact(params,[])||exact(params,['selection'])))return deny();
  const selection=Object.hasOwn(params,'selection')?params.selection:'all',n=++ticket,shops=await scope(n);
  if(selection!=='all'&&!shops.some(s=>s.code===selection))return deny();
  const r=await session.readLocalReconciliation();
  if(!live()||n!==ticket||!['ready','partial'].includes(r?.state)||!r.data)return deny();
  if(!session.matchesActor(r.data.actor)){session.discardScope();return deny()}
  const stamp=now();if(!Number.isSafeInteger(stamp))return deny();const today=new Date(stamp+10800000).toISOString().slice(0,10);
  const v=prepare(r.data.report,shops,title,selection,today);
  if(!v){session.discardScope();return deny()}
  await scope(n);if(!live()||n!==ticket)return deny();
  return v;
 }
 // The guarded packet stays private: no caller receives a bundle or export capability.
 function mount(root){
  if(!live()||!root?.ownerDocument||typeof root.replaceChildren!=='function')return deny();
  const doc=root.ownerDocument,node=doc.createElement('div'),body=doc.createElement('div'),status=doc.createElement('p');
  status.className='muted';status.setAttribute('role','status');node.append(body,status);root.replaceChildren(node);
  let generation=0,dead=false,ui=null;
  const attached=()=>node.parentNode===root||root.children?.[0]===node;
  const valid=()=>!dead&&attached()&&live();
  function clear(){ui?.destroy();ui=null;body.replaceChildren()}
  function destroy(){if(dead)return;dead=true;generation++;clear();if(attached())root.replaceChildren()}
  function checkSession(){if(!valid()){destroy();return false}return true}
  async function load(selection='all'){
   if(!checkSession())return false;
   const gen=++generation;clear();status.textContent='Загружаем сопоставления…';body.setAttribute('aria-busy','true');
   try{
    const packet=await read({selection});
    if(gen!==generation)return false;if(!checkSession())return false;
    const next=require('./management-reconciliation-view-c2c.cjs').mount(body,packet.bundle,packet.clientScope,selection,{
     sourceNotice:packet.view.notice,checkCurrent:()=>gen===generation&&checkSession(),
     select:s=>{if(gen===generation&&checkSession())void load(s)},
     exportAction:()=>false
    });
    if(!next||gen!==generation||!checkSession()){next?.destroy();return false}
    ui=next;status.textContent='';body.setAttribute('aria-busy','false');return true;
   }catch{
    if(gen===generation&&checkSession()){clear();status.textContent='Отчёт недоступен. Повторите загрузку.';body.setAttribute('aria-busy','false')}
    return false;
   }
  }
  return Object.freeze({load,checkSession,destroy});
 }
 return Object.freeze({capture:()=>live,load:async(params={})=>(await read(params)).view,mount});
}
module.exports={open,build};

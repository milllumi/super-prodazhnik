'use strict';
// b6b1: trusted offline SIM tariff packet; no public transport or serving grant.
// Explicit legacy exclusion populations: salon totals ex=0; daily ex=0 or 1.
// Unknown group and conflicting duplicate remain visible, never silently mapped.
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=400;
const norm=x=>x.toLowerCase().replace(/ё/g,'е');
const unique=a=>new Set(a).size===a.length,finite=Number.isFinite;
const dense=a=>Array.isArray(a)&&Array.from(a).every(x=>x!==undefined);
const sum=a=>{if(!a.length)return null;const t=a.reduce((s,x)=>s+x,0);if(!finite(t))throw Error('overflow');return t;};
const key=(...x)=>JSON.stringify(x),stamp=i=>String(i).padStart(2,'0')+'.12.2026';
function project(p,s,q){
 if(!exact(s,['period','role','shops','ownerTag','canSim'])||s.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(s.role)||s.canSim!==true||!str(s.ownerTag)||!dense(s.shops)||!s.shops.length||s.shops.length>2000||!s.shops.every(x=>exact(x,['name','code','brand'])&&Object.values(x).every(str)&&!x.code.startsWith('#'))||!unique(s.shops.map(x=>x.code))||!unique(s.shops.map(x=>norm(x.name).replace(/\s+/g,' ')))||!exact(q,['selection'])||!(q.selection===null||s.shops.some(x=>x.code===q.selection)))return null;
 if(!exact(p,['period','asOf','day','rows','tariffs','exclusions','sourceComplete'])||p.period!==s.period||p.sourceComplete!==false||!Number.isSafeInteger(p.day)||p.day<1||p.day>31||p.asOf!==stamp(p.day)||!dense(p.rows)||p.rows.length>200000||!dense(p.tariffs)||p.tariffs.length>10000||!dense(p.exclusions)||p.exclusions.length>10000)return null;
 const mapping=new Map(),ex=new Map();
 function addLookup(m,k,v){if(!m.has(k))m.set(k,{first:v,conflict:false});else if(m.get(k).first!==v)m.get(k).conflict=true;}
 for(const r of p.tariffs){if(!exact(r,['product','group'])||!str(r.product)||!(r.group===null||str(r.group)))return null;addLookup(mapping,norm(r.product),r.group);}
 for(const r of p.exclusions){if(!exact(r,['product','flag'])||!str(r.product)||![0,1,null].includes(r.flag))return null;addLookup(ex,norm(r.product),r.flag);}
 const chosen=s.shops.filter(x=>q.selection===null||q.selection===x.code),codes=new Set(chosen.map(x=>x.code)),allowed=new Set(s.shops.map(x=>x.code));
 const groupMap=new Map(),salonMap=new Map(),dailyMap=new Map(),population={eligible:0,excluded:0,blank:0,conflict:0},diagnostics={unmapped:0,tariffConflict:0,exclusionConflict:0};
 const add=(m,k,v)=>{const a=(m.get(k)??0)+v;if(!finite(a))throw Error('overflow');m.set(k,a);};
 for(const r of p.rows){
  if(!exact(r,['shop','ownerTag','day','product','quantity'])||!allowed.has(r.shop)||r.ownerTag!==s.ownerTag||!Number.isSafeInteger(r.day)||r.day<1||r.day>p.day||!str(r.product)||!finite(r.quantity))return null;
  if(!codes.has(r.shop))continue;
  const t=mapping.get(norm(r.product)),e=ex.get(norm(r.product)),flag=e?e.first:0;
  let state=t?.conflict?'conflict':t?.first?'mapped':'unmapped',group=state==='mapped'?t.first:null;
  if(state==='conflict')diagnostics.tariffConflict++;if(state==='unmapped')diagnostics.unmapped++;
  const gid=key(state,group);groupMap.set(gid,{id:gid,state,label:group});
  const pop=e?.conflict?'conflict':flag===0?'eligible':flag===1?'excluded':'blank';population[pop]++;
  if(pop==='conflict'){diagnostics.exclusionConflict++;continue;}
  if(pop==='eligible')add(salonMap,key(gid,r.shop),r.quantity);
  if(pop==='eligible'||pop==='excluded')add(dailyMap,key(gid,r.day),r.quantity);
 }
 const groups=[...groupMap.values()].sort((a,b)=>a.state.localeCompare(b.state)||String(a.label??'').localeCompare(String(b.label??''),'ru'));
 const rows=chosen.map(shop=>{
  const cells=groups.map(g=>({id:g.id,observed:salonMap.get(key(g.id,shop.code))??null,share:null}));
  return {shop:{...shop},cells,observedSubtotal:sum(cells.map(x=>x.observed).filter(finite)),fact:null};
 });
 const totals=groups.map(g=>{
  const observed=sum(rows.map(r=>r.cells.find(x=>x.id===g.id).observed).filter(finite));
  const daily=Array.from({length:p.day},(_,i)=>dailyMap.get(key(g.id,i+1))??null);
  return {...g,observed,daily,dailySubtotal:sum(daily.filter(finite)),share:null,fact:null};
 });
 return {format:'management-sim-tariffs-audit-v1',period:p.period,asOf:p.asOf,role:s.role,selection:q.selection,auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false,
 filters:s.shops.map(x=>({...x})),groups:totals,rows,population,diagnostics,observedSubtotal:sum(rows.map(r=>r.observedSubtotal).filter(finite)),dailySubtotal:sum(totals.map(g=>g.dailySubtotal).filter(finite)),
 notice:'Салонный итог: исключение 0; дневная динамика: 0 и 1. Доли и факты не подтверждены.'};
}
function simTariffs(p,s,q){try{return project(p,s,q);}catch(_){return null;}}
module.exports={simTariffs};

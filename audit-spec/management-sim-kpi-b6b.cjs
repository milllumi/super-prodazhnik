'use strict';
// b6b2: separate tariff KPI observations. Keep existing simTariffs contract.
const {simTariffs}=require('./management-sim-tariffs-b6b.cjs');
const finite=Number.isFinite;
const sum=a=>{if(!a.length)return null;const t=a.reduce((s,x)=>s+x,0);if(!finite(t))throw Error('overflow');return t;};
const patterns={highBundlePlusPlus:/high\s*bundle\s*\+\s*\+/i,premium:/premium|премиум/i};
function project(p,s,q){
 const v=simTariffs(p,s,q);if(!v)return null;
 const metrics=groups=>Object.fromEntries(Object.entries(patterns).map(([id,pattern])=>{
  const gs=groups.filter(g=>g.state==='mapped'&&pattern.test(g.label));
  return [id,{mappedGroups:gs.length,observed:sum(gs.map(g=>g.observed).filter(finite)),share:null,fact:null}];
 }));
 const bySalon=v.rows.map(r=>({shop:r.shop,observedSubtotal:r.observedSubtotal,kpi:metrics(v.groups.map(g=>({...g,observed:r.cells.find(c=>c.id===g.id).observed})))}));
 const selected=new Set(v.rows.map(r=>r.shop.code)),rows=p.rows.filter(r=>selected.has(r.shop)&&String(r.product).split(' ').filter(Boolean)[8]?.toLowerCase().replace(/ё/g,'е')==='"баракат"');
 // Same independent predicate as saleFlags_: all SIM exclusion populations.
 const barakatRows=v.rows.map(r=>{
  const rr=rows.filter(x=>x.shop===r.shop.code);
  return {shop:r.shop,observed:sum(rr.map(x=>x.quantity)),daily:Array.from({length:p.day},(_,i)=>sum(rr.filter(x=>x.day===i+1).map(x=>x.quantity))),fact:null};
 });
 return {...v,kpi:{overall:metrics(v.groups),bySalon,denominator:v.observedSubtotal,shareConfirmed:false,notice:'Только однозначно сопоставленные группы; доли не подтверждены.'},
 barakat:{rows:barakatRows,observed:sum(rows.map(r=>r.quantity)),daily:Array.from({length:p.day},(_,i)=>sum(rows.filter(r=>r.day===i+1).map(r=>r.quantity))),fact:null,notice:'Отдельный признак номенклатуры; все категории исключения SIM.'}};
}
function tariffKpi(p,s,q){try{return project(p,s,q);}catch(_){return null;}}
module.exports={tariffKpi};

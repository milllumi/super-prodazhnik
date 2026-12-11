'use strict';
// Private TM report adapter. Only normalized independently supplied audit evidence.
// The provider still has to prove source identity and revisions; no live source is configured here.
const shell=require('./management-reports-shell-p2.cjs'),{adapt}=require('./management-reconciliation-source-c2d.cjs'),{reconcile}=require('./management-reconciliation-refs-c2a.cjs');
const exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const str=x=>typeof x==='string'&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const norm=x=>x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const tabs=['sales','sim','recon'];
const date=x=>typeof x==='string'&&/^2026-12-(0[1-9]|[12][0-9]|3[01])$/.test(x);
const copy=x=>JSON.parse(JSON.stringify(x));
// Capture each source response immediately, without normalizing missing/non-finite values.
function snapshot(input){
 let count=0;const seen=new Set();
 const walk=(x,depth)=>{
  if(++count>3000000||depth>32)throw Error('bounded snapshot');
  if(x===null||typeof x==='boolean'||typeof x==='string'||typeof x==='number'&&Number.isFinite(x))return x;
  if(!x||typeof x!=='object'||seen.has(x)||Object.getOwnPropertySymbols(x).length)throw Error('invalid source');
  seen.add(x);let out;
  const read=k=>{const d=Object.getOwnPropertyDescriptor(x,k);if(!d||!Object.hasOwn(d,'value')||!d.enumerable)throw Error('source property');return walk(d.value,depth+1)};
  if(Array.isArray(x)){if(x.length>200000||Object.keys(x).length!==x.length||Object.getOwnPropertyNames(x).length!==x.length+1)throw Error('array shape');out=Array.from({length:x.length},(_,i)=>read(String(i)))}
  else{if(Object.getPrototypeOf(x)!==Object.prototype||Object.keys(x).length!==Object.getOwnPropertyNames(x).length)throw Error('object shape');out={};for(const k of Object.keys(x)){if(['__proto__','constructor','prototype'].includes(k))throw Error('source key');out[k]=read(k)}}
  seen.delete(x);return out;
 };return walk(input,0);
}
function scopeOK(s){
 try{return exact(s,['scope','ownerTag','asOf'])&&shell.scopeOK(s.scope)&&s.scope.role==='TM'&&str(s.ownerTag)&&norm(s.ownerTag)===s.ownerTag&&date(s.asOf)}catch{return false}
}
function select(s,params){
 if(!scopeOK(s)||!(exact(params,[])||exact(params,['tab'])||exact(params,['tab','selection'])))return null;
 const tab=Object.hasOwn(params,'tab')?params.tab:tabs.find(k=>s.scope.tabs[k]),selection=Object.hasOwn(params,'selection')?params.selection:null;
 if(!tabs.includes(tab)||!s.scope.tabs[tab]||!(selection===null||s.scope.shops.some(z=>z.code===selection)))return null;
 return {tab,selection};
}
function project(s,p,params){
 try{
 const q=select(s,params);if(!q)return null;
 const {tab,selection}=q,scope=s.scope,codeList=scope.shops.map(z=>z.code);
 let entry;
 if(tab!=='recon'){
  if(!exact(p,['scope','packet'])||p.scope?.ownerTag!==s.ownerTag||p.packet?.sourceComplete!==false||!Number.isSafeInteger(p.packet?.day)||p.packet.day<1||p.packet.day>+s.asOf.slice(-2))return null;
  if(tab==='sales'&&p.scope.planAsOf!==null&&(!/^\d{2}\.12\.2026$/.test(p.scope.planAsOf)||+p.scope.planAsOf.slice(0,2)>+s.asOf.slice(-2)))return null;
  entry=p;
 }else{
  if(!exact(p,['scope','authority','revisions','evidence'])||!exact(p.scope,['role','period','asOf','cutoff','own','near','canPlan']))return null;
  const r=p.scope;
  if(r.role!=='TM'||r.period!==scope.period||!date(r.asOf)||r.asOf>s.asOf||r.canPlan!==scope.canPlan||!Number.isSafeInteger(r.cutoff)||r.cutoff<0||r.cutoff>+r.asOf.slice(-2)||!Array.isArray(r.own)||r.own.length!==codeList.length||new Set(r.own).size!==codeList.length||!r.own.every(k=>codeList.includes(k))||!Array.isArray(r.near)||r.near.length!==0)return null;
  const a=adapt(r,p.authority,p.revisions,p.evidence);if(!a)return null;
  // No manager aggregate is accepted on mere matching label or an incomplete population.
  const e={role:r.role,period:r.period,cutoff:r.cutoff,canPlan:r.canPlan,own:scope.shops.map(z=>({code:z.code,label:z.name})),near:[],actions:{chart:false,card:false,...scope.actions.recon}};
  entry={scope:e,packet:{format:'reconciliation-audit-bundle-v1',projections:['all',...r.own].map(k=>reconcile(r,a.packet,p.authority,a.aggregates,k))}};
 }
 // The selected domain alone is loaded; disabled domains cannot supply extra packets.
 const selectedScope={...scope,tabs:Object.fromEntries(tabs.map(k=>[k,k===tab]))};
 const packet=Object.fromEntries(tabs.map(k=>[k,k===tab?entry:null]));
 const v=shell.report(selectedScope,packet,tab,selection);
 return v?copy({...v,sourceComplete:false,payrollConfirmed:false,productionReady:false}):null;
 }catch{return null}
}
module.exports={scopeOK,select,project,snapshot};

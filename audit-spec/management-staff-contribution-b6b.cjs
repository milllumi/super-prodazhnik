'use strict';
// Trusted offline receipt-local staff contribution; classification supplied by trusted adapter; not live authorization.
function staffContribution(p,s,q){
 try{
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k), exact=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===ks.length&&ks.every(k=>own(o,k));
 const str=x=>typeof x==='string'&&x.length>0&&x.length<=400&&x===x.trim(),norm=x=>x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim(),dense=x=>Array.isArray(x)&&Array.from(x).every(v=>v!==undefined),finite=Number.isFinite,metrics=['phones','acc','serv','sim','ins'],key=(...a)=>JSON.stringify(a);
 if(!exact(s,['period','role','ownerTag','shops','canStaff'])||s.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(s.role)||s.canStaff!==true||!str(s.ownerTag)||!dense(s.shops)||s.shops.length===0||s.shops.length>2000||!s.shops.every(x=>exact(x,['code','name','brand'])&&Object.values(x).every(str)&&!x.code.startsWith('#'))||new Set(s.shops.map(x=>x.code)).size!==s.shops.length||new Set(s.shops.map(x=>norm(x.name))).size!==s.shops.length||!exact(q,['selection'])||!(q.selection===null||s.shops.some(x=>x.code===q.selection)))return null;
 if(!exact(p,['period','day','asOf','sourceComplete','roster','rows'])||p.period!==s.period||p.sourceComplete!==false||!Number.isSafeInteger(p.day)||p.day<1||p.day>31||p.asOf!==String(p.day).padStart(2,'0')+'.12.2026'||!dense(p.roster)||p.roster.length>20000||!dense(p.rows)||p.rows.length>200000)return null;
 const allowed=new Set(s.shops.map(x=>x.code)),chosen=s.shops.filter(x=>q.selection===null||x.code===q.selection),selected=new Set(chosen.map(x=>x.code)),roster=new Map(),names=new Map(),counts=new Map(),totals=new Map(),unmatched=new Map(),observedNames=new Set();
 const add=(m,k,v)=>{const a=(m.get(k)??0)+v;if(!finite(a))throw Error('overflow');m.set(k,a);};
 for(const r of p.roster){if(!exact(r,['name','shop'])||!str(r.name)||!allowed.has(r.shop))return null;const n=norm(r.name),k=key(n,r.shop);if(roster.has(k)&&roster.get(k)!==r.name)return null;roster.set(k,r.name);}
 for(const r of p.rows){
 if(!exact(r,['name','shop','ownerTag','day','metric','value'])||!(r.name===null||str(r.name))||!allowed.has(r.shop)||r.ownerTag!==s.ownerTag||!Number.isSafeInteger(r.day)||r.day<1||r.day>p.day||!metrics.includes(r.metric)||!finite(r.value))return null;
 if(!selected.has(r.shop))continue;
 add(totals,key(r.shop,r.metric),r.value);
 const n=r.name===null?null:norm(r.name), k=key(n,r.shop);
 if(n===null||!roster.has(k)){add(unmatched,key(r.shop,r.metric),r.value);continue;}
 observedNames.add(k);names.set(k,{name:roster.get(k),shop:r.shop});
 add(counts,key(k,r.metric),r.value);
 }
 const rows=[...observedNames].map(k=>({...names.get(k),identity:'name_shop_overlap_only',observed:Object.fromEntries(metrics.map(m=>[m,counts.get(key(k,m))??null])),shares:null,tags:null,fact:null})).sort((a,b)=>a.shop.localeCompare(b.shop)||a.name.localeCompare(b.name,'ru'));
 const salons=chosen.map(shop=>({shop:{...shop},observed:Object.fromEntries(metrics.map(m=>[m,totals.get(key(shop.code,m))??null])),unattributed:Object.fromEntries(metrics.map(m=>[m,unmatched.get(key(shop.code,m))??null])),fact:null,shares:null}));
 return {format:'management-staff-contribution-audit-v1',period:p.period,asOf:p.asOf,role:s.role,selection:q.selection,auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false,attribution:'receipt_local_not_legacy_primary',filters:s.shops.map(x=>({...x})),rows,salons,notice:'Совпадение имени и салона не подтверждает личность. Наблюдения по месту чека, не историческая доля по основному салону.',legacyComparison:{state:'source_unverified',shares:null,tags:null}};
 }catch(_){return null;}
}
module.exports={staffContribution};

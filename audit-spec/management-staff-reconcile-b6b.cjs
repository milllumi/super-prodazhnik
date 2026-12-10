'use strict';
const {staffContribution}=require('./management-staff-contribution-b6b.cjs');
// Offline trusted bounded source adapter. No global employee totals, client authorization, or production switch.
function reconcile(p,s,q,staffContribution){
 try{
 const exact=(o,ks)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===ks.length&&ks.every(k=>Object.prototype.hasOwnProperty.call(o,k));
 const str=x=>typeof x==='string'&&x.length>0&&x.length<=400&&x===x.trim(),norm=x=>x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim(),loose=x=>norm(x).split(' ').slice(0,2).join(' '),dense=x=>Array.isArray(x)&&Array.from(x).every(v=>v!==undefined),finite=Number.isFinite;
 const metrics=['phones','acc','serv','sim','ins'],states=['same','moved','outside_selection','unmatched_roster','missing_schedule','ambiguous_schedule','loose_only','unverified_primary_roster'],key=(...a)=>JSON.stringify(a);
 if(!exact(p,['period','day','asOf','sourceComplete','roster','receipts','exclusions','schedule'])||!dense(p.receipts)||p.receipts.length>200000||!dense(p.exclusions)||p.exclusions.length>10000||!dense(p.schedule)||p.schedule.length>20000)return null;
 const base={period:p.period,day:p.day,asOf:p.asOf,sourceComplete:p.sourceComplete,roster:p.roster,rows:[]};
 if(!staffContribution(base,s,q))return null;
 const allowed=new Set(s.shops.map(x=>x.code)),selected=new Set(s.shops.filter(x=>q.selection===null||q.selection===x.code).map(x=>x.code)),roster=new Set(p.roster.map(x=>key(norm(x.name),x.shop)));
 const exclusions=new Map();
 for(const r of p.exclusions){if(!exact(r,['product','flag'])||!str(r.product)||![0,1,null].includes(r.flag))return null;const k=r.product.toLowerCase().replace(/ё/g,'е');if(!exclusions.has(k))exclusions.set(k,{first:r.flag,conflict:false});else if(exclusions.get(k).first!==r.flag)exclusions.get(k).conflict=true;}
 const schedule=new Map(),alias=new Map(),spellings=new Map();
 for(const r of p.schedule){if(!exact(r,['name','shop','hours','role','included'])||!str(r.name)||!allowed.has(r.shop)||!finite(r.hours)||r.hours<0||!['СП','ПТТ','РТТ','УТТ','новичок','ТМ','other'].includes(r.role)||typeof r.included!=='boolean')return null;
 if(!r.included||r.hours===0||['ТМ','other'].includes(r.role))continue;
 const n=norm(r.name),a=alias.get(loose(n))||new Set();a.add(n);alias.set(loose(n),a);
 const names=spellings.get(n)||new Set();names.add(r.name);spellings.set(n,names);
 const hs=schedule.get(n)||new Map(),h=(hs.get(r.shop)??0)+r.hours;if(!finite(h))return null;hs.set(r.shop,h);schedule.set(n,hs);}
 const diagnostics={exclusionConflictSelected:0};
 for(const r of p.receipts){
 if(!exact(r,['name','shop','ownerTag','day','group','product','quantity','amount'])||!(r.name===null||str(r.name))||!allowed.has(r.shop)||r.ownerTag!==s.ownerTag||!Number.isSafeInteger(r.day)||r.day<1||r.day>p.day||!(r.group===''||str(r.group))||!str(r.product)||!finite(r.quantity)||!finite(r.amount))return null;
 const words=r.product.split(' ').filter(Boolean),second=(words[1]||'').toLowerCase().replace(/ё/g,'е'),e=exclusions.get(r.product.toLowerCase().replace(/ё/g,'е')),flag=e?e.first:0;
 const add=(metric,value)=>base.rows.push({name:r.name,shop:r.shop,ownerTag:r.ownerTag,day:r.day,metric,value});
 if(r.group===''||r.group==='Телефоны и планшеты'||r.group==='нет'&&/^(смартфон|мобильный телефон|планшет)\s/i.test(r.product))add('phones',r.amount);
 if(r.group==='Аксессуары')add('acc',r.amount);
 if(r.group==='Услуги'&&second!=='цуп')add('serv',r.amount);
 if(r.group==='Сим-карты'){if(e?.conflict&&selected.has(r.shop))diagnostics.exclusionConflictSelected++;if(flag===0||flag===null)add('sim',r.quantity);}
 if(r.group==='Страхование и защита')add('ins',r.amount);
 }
 const local=staffContribution(base,s,q);if(!local)return null;
 const sums=new Map(),alloc=new Map(),count=new Map();
 const add=(m,k,v)=>{const a=(m.get(k)??0)+v;if(!finite(a))throw Error('overflow');m.set(k,a);};
 for(const r of base.rows){if(!selected.has(r.shop))continue;let state,dest=null;
 const n=r.name===null?null:norm(r.name),hs=schedule.get(n);
 if(n===null||!roster.has(key(n,r.shop)))state='unmatched_roster';
 else if(!hs)state=alias.has(loose(n))?'loose_only':'missing_schedule';
 else if(spellings.get(n).size!==1)state='ambiguous_schedule';
 else{const max=Math.max(...hs.values()),w=[...hs].filter(([,h])=>h===max);if(w.length!==1)state='ambiguous_schedule';
 else if(!selected.has(w[0][0]))state='outside_selection';
 else if(!roster.has(key(n,w[0][0])))state='unverified_primary_roster';
 else{dest=w[0][0];state=dest===r.shop?'same':'moved';}}
 add(sums,key(r.shop,r.metric,state),r.value);add(count,key(r.shop,r.metric,state),1);
 if(dest!==null)add(alloc,key(dest,r.metric),r.value);
 }
 const rows=local.salons.map(x=>({shop:x.shop,metrics:metrics.map(metric=>({metric,receiptLocal:x.observed[metric],primaryWithinSelected:alloc.get(key(x.shop.code,metric))??null,states:states.map(state=>({state,observed:sums.get(key(x.shop.code,metric,state))??null,count:count.get(key(x.shop.code,metric,state))??0})),fact:null,share:null}))}));
 return {local,comparison:{format:'staff-attribution-diagnostic-v1',period:p.period,asOf:p.asOf,role:s.role,selection:q.selection,auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,primaryBasis:'authorized_schedule_candidate_not_global',classification:'legacy_first_match_owner_rows',rows,diagnostics,shares:null,tags:null,fact:null}};
 }catch(_){return null;}
}
module.exports={reconcile:(p,s,q)=>reconcile(p,s,q,staffContribution)};

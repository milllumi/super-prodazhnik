'use strict';
// Isolated typed source contract, no routes, no live authorization or production switch.
function details(p,s,q){
 try{
 const ids=['phones','acc','serv','sim','ins'],labels=['Телефоны','Аксессуары','Услуги','Сим','Страховки'],own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),exact=(o,k)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>own(o,x)),str=x=>typeof x==='string'&&x.length>0&&x.length<=500&&x.trim()===x&&!/[\u0000-\u001f]/.test(x),norm=x=>x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' '),dense=x=>Array.isArray(x)&&Object.keys(x).length===x.length&&Array.from(x).every(v=>v!==undefined),finite=Number.isFinite,day=x=>Number.isSafeInteger(x)&&x>=1&&x<=31,asOf=x=>typeof x==='string'&&/^(0[1-9]|[12][0-9]|3[01])\.12\.2026$/.test(x),optional=x=>x===null||finite(x),weight=x=>x===null||finite(x)&&x>=0&&x<=1,identity=x=>exact(x,['code','name','brand'])&&Object.values(x).every(str)&&!x.code.startsWith('#'),sum=a=>{const b=a.filter(x=>x!==null);if(!b.length)return null;const t=b.reduce((u,v)=>u+v,0);if(!finite(t))throw Error('overflow');return t;},calc=x=>{if(!optional(x))throw Error('overflow');return x;};
 if(!exact(s,['period','role','shops','ownerTag','canDetails','canPlan','receiptAsOf','planAsOf'])||s.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(s.role)||!str(s.ownerTag)||s.canDetails!==true||typeof s.canPlan!=='boolean'||!asOf(s.receiptAsOf)||!(s.planAsOf===null||s.canPlan&&asOf(s.planAsOf))||!dense(s.shops)||s.shops.length<1||s.shops.length>2000||!s.shops.every(identity)||new Set(s.shops.map(x=>x.code)).size!==s.shops.length||new Set(s.shops.map(x=>norm(x.name))).size!==s.shops.length)return null;
 if(!exact(q,['selection'])||!(q.selection===null||s.shops.some(x=>x.code===q.selection)))return null;
 if(!exact(p,['period','asOf','day','sourceComplete','receipts','exclusions','plan'])||p.period!==s.period||p.asOf!==s.receiptAsOf||!day(p.day)||+p.asOf.slice(0,2)!==p.day||p.sourceComplete!==false||!dense(p.receipts)||p.receipts.length>200000||!dense(p.exclusions)||p.exclusions.length>10000)return null;
 const allowed=new Set(s.shops.map(x=>x.code)),selected=s.shops.filter(x=>q.selection===null||x.code===q.selection),sel=new Set(selected.map(x=>x.code)),byPlan=new Map();
 if(s.planAsOf===null){if(p.plan!==null)return null;}
 else{
 const a=p.plan;if(!exact(a,['asOf','basisDay','weights','cumulative','shops'])||a.asOf!==s.planAsOf||!day(a.basisDay)||!dense(a.weights)||a.weights.length!==31||!a.weights.every(weight)||!dense(a.cumulative)||a.cumulative.length!==31||!a.cumulative.every(weight)||!dense(a.shops)||a.shops.length!==s.shops.length)return null;
 for(const r of a.shops){if(!exact(r,['shop','directions'])||!allowed.has(r.shop)||byPlan.has(r.shop)||!exact(r.directions,ids))return null;for(const m of ids){const v=r.directions[m];if(!exact(v,['monthly','state'])||!['matched','unconfirmed','conflict'].includes(v.state)||!(v.monthly===null||finite(v.monthly)&&v.monthly>=0)||(v.state==='matched')!==(v.monthly!==null))return null;}byPlan.set(r.shop,r.directions);}
 }
 const ex=new Map(),key=(...x)=>JSON.stringify(x),lower=x=>x.toLowerCase().replace(/ё/g,'е');
 for(const r of p.exclusions){if(!exact(r,['product','flag'])||!str(r.product)||![0,1,null].includes(r.flag))return null;const k=lower(r.product);if(!ex.has(k))ex.set(k,{first:r.flag,conflict:false});else if(ex.get(k).first!==r.flag)ex.get(k).conflict=true;}
 const cells=new Map(),noGroup=new Map(),conflicts=new Set();let selectedRows=0,phoneRows=0,excludedSim=0,conflictingSim=0;
 const add=(m,k,v)=>{const a=(m.get(k)??0)+v;if(!finite(a))throw Error('overflow');m.set(k,a);};
 for(const r of p.receipts){
 if(!exact(r,['shop','ownerTag','day','group','product','quantity','amount'])||!allowed.has(r.shop)||r.ownerTag!==s.ownerTag||!day(r.day)||r.day>p.day||!(r.group===''||str(r.group))||!str(r.product)||!finite(r.quantity)||!finite(r.amount))return null;
 if(!sel.has(r.shop))continue;selectedRows++;
 const g=r.group,n=r.product,flag=ex.get(lower(n)),second=lower(n.split(' ').filter(Boolean)[1]||'');let metric=null,value=r.amount;
 if(g===''||g==='Телефоны и планшеты'||g==='нет'&&/^(смартфон|мобильный телефон|планшет)\s/i.test(n)){metric='phones';if(g==='нет'){phoneRows++;add(noGroup,key(r.shop,r.day),value);}}
 else if(g==='Аксессуары')metric='acc';
 else if(g==='Услуги'&&second!=='цуп')metric='serv';
 else if(g==='Сим-карты'){if(flag?.conflict){conflictingSim++;conflicts.add(key(r.shop,r.day));}if(flag?.first===1){excludedSim++;continue;}metric='sim';value=r.quantity;}
 else if(g==='Страхование и защита')metric='ins';
 if(metric)add(cells,key(r.shop,metric,r.day),value);
 }
 const planFor=(shop,id)=>byPlan.get(shop)?.[id]??{monthly:null,state:'unconfirmed'},a=p.plan;
 function refs(monthly,observed,id){
 const cum=a?.cumulative[a.basisDay-1]??null,base=monthly!==null&&cum!==null?calc(monthly*cum):null;
 const target=base===null?null:id==='sim'?Math.ceil(base-1e-9):Math.round(base);
 return {monthly,basisDay:a?.basisDay??null,cumulative:cum,target,observedGap:target===null||observed===null?null:calc(target-observed),observedForecastPct:base!==null&&base>0&&observed!==null?calc(observed/base*100):null,confirmed:false};
 }
 const directions=ids.map((id,i)=>{
 const rows=selected.map(shop=>{
 const values=Array.from({length:31},(_,j)=>j>=p.day?null:cells.get(key(shop.code,id,j+1))??null),observed=sum(values),known=values.filter(x=>x!==null).length,plan=planFor(shop.code,id);
 return {shop:{...shop},values,observedSubtotal:observed,knownDays:known,expectedDays:p.day,fact:null,forecast:null,...(s.canPlan?{plan:{state:plan.state,...refs(plan.monthly,observed,id)}}:{})};
 });
 const observed=sum(rows.map(r=>r.observedSubtotal)),known=rows.reduce((t,r)=>t+r.knownDays,0),monthly=s.canPlan&&rows.every(r=>r.plan.monthly!==null)?sum(rows.map(r=>r.plan.monthly)):null;
 const daily=Array.from({length:31},(_,j)=>{
 const values=rows.map(r=>r.values[j]),observed=sum(values),known=values.filter(x=>x!==null).length,future=j>=p.day,w=a?.weights[j]??null,plan=monthly!==null&&w!==null?calc(monthly*w):null;
 return {day:j+1,observed,known:future?null:known,expected:future?null:rows.length,state:future?'future':known?'observed':'unknown',fact:null,...(s.canPlan?{reference:{weight:w,plan,observedClosurePct:!future&&observed!==null&&plan!==null&&plan>0?calc(observed/plan*100):null,confirmed:false}}:{})};
 });
 return {id,label:labels[i],unit:id==='sim'?'count':'rub',rows,daily,observedSubtotal:observed,knownCells:known,expectedCells:rows.length*p.day,fact:null,forecast:null,complete:false,...(s.canPlan?{plan:{state:monthly===null?'unconfirmed':'matched',...refs(monthly,observed,id)}}:{})};
 });
 return {format:'management-sales-details-audit-v1',period:p.period,asOf:p.asOf,role:s.role,selection:q.selection,auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false,filters:s.shops.map(x=>({...x})),...(s.canPlan?{planAsOf:s.planAsOf}:{}),directions,diagnostics:{selectedRows,recognizedNoGroupPhones:phoneRows,noGroupPhoneCells:noGroup.size,noGroupPhoneObserved:sum([...noGroup.values()]),excludedSim,conflictingSim,conflictingSimCells:conflicts.size},notice:'Наблюдения по чекам; полнота и прогноз не подтверждены. Плановые ориентиры не являются подтверждённым выполнением.'};
 }catch(_){return null;}
}
module.exports={details};

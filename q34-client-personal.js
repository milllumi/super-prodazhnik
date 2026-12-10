/* v59d3a: isolated personal and motivation projections, no new payroll formula. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else root.Q34ClientPersonal=factory();
})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
 const norm=s=>typeof s==='string'?s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim():'';
 const num=Number.isFinite,cell=x=>x===null||num(x),nn=x=>num(x)&&x>=0,ncell=x=>x===null||nn(x);
 const fail=state=>({state,data:null});
 const periodOK=p=>typeof p==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p);
 const seller=r=>['СП','ПТТ'].includes(r),manager=r=>['РТТ','УТТ'].includes(r);
 const near=(a,b)=>num(a)&&num(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
 function shops(rows){
  if(!Array.isArray(rows)||!rows.length||rows.length>2000)return null;
  const codes=new Set(),names=new Set(),out=[];
  for(const x of rows){if(!obj(x)||!str(x.name)||!str(x.code)||!str(x.brand)||codes.has(x.code)||names.has(norm(x.name)))return null;codes.add(x.code);names.add(norm(x.name));out.push({name:x.name,code:x.code,brand:x.brand});}
  return out;
 }
 function profile(raw,period,role,actor,format){
  if(!periodOK(period)||!(seller(role)||manager(role))||typeof actor!=='function')return fail('invalid_request');
  if(!obj(raw)||own(raw,'error')||raw.ok!==true||raw.format!==format||raw.period!==period||!obj(raw.profile)||!str(raw.profile.name)||raw.profile.role!==role||raw.profile.manager!==manager(role)||raw.incomplete!==true||raw.payrollConfirmed!==false||!cell(raw.salesBonusEstimate))return fail('invalid_response');
  if(!actor(raw.profile.name))return fail('scope_changed');
  const list=shops(raw.shops);if(!list)return fail('invalid_response');
  let work=null;
  if(seller(role)){
   const w=raw.work;if(!obj(w)||!nn(w.hours)||w.hours<=0||!nn(w.mainHours)||w.mainHours<=0||w.mainHours>w.hours+1e-8||!str(w.mainSalon)||list.filter(x=>norm(x.name)===norm(w.mainSalon)).length!==1||w.salonCount!==list.length||!Number.isSafeInteger(w.salonCount))return fail('invalid_response');
   work={hours:w.hours,mainHours:w.mainHours,mainSalon:w.mainSalon,salonCount:w.salonCount};
  }else if(raw.work!==null||raw.salesBonusEstimate!==null)return fail('invalid_response');
  if(raw.sourceStatus!==(raw.salesBonusEstimate===null?'unconfirmed':'provisional'))return fail('invalid_response');
  return {state:'partial',data:{period,profile:{name:raw.profile.name,role,manager:manager(role)},shops:list,work,salesBonusEstimate:raw.salesBonusEstimate,sourceStatus:raw.sourceStatus,payrollConfirmed:false,productionReady:false}};
 }
 function sp(x,p){
  const budgets={dov:1000,sim:1000,services:2000,mnp:2000},ids=Object.keys(budgets);
  if(!obj(x)||x.period!==p.period||norm(x.salon)!==norm(p.work.mainSalon)||x.budget!==6000||x.provisional!==true||typeof x.complete!=='boolean'||!Array.isArray(x.rows)||x.rows.length!==4||!['recorded','missing','disabled','state_invalid','scope_unavailable','owner_unconfirmed','unconfirmed'].includes(x.dovStatus)||!ncell(x.dovPct)||x.dovPct>100||(x.dovStatus==='recorded')!==(x.dovPct!==null))return null;
  const rows=[];for(const id of ids){const hits=x.rows.filter(r=>r?.id===id);if(hits.length!==1)return null;const r=hits[0],b=budgets[id];if(r.budget!==b||![null,0,b].includes(r.earned)||r.status!==(r.earned===null?'unknown':r.earned===0?'failed':'passed')||r.source!==(id==='dov'?'manual':'salon')||!str(r.label))return null;rows.push({id,label:r.label,budget:b,earned:r.earned,status:r.status,source:r.source});}
  const complete=rows.every(r=>r.earned!==null),subtotal=rows.reduce((s,r)=>s+(r.earned??0),0),upper=subtotal+rows.reduce((s,r)=>s+(r.earned===null?r.budget:0),0);
  if(x.complete!==complete||x.earned!==(complete?subtotal:null)||x.confirmedSubtotal!==subtotal||x.upper!==upper)return null;
  if(rows[0].earned!==(x.dovPct===null?null:x.dovPct>=90?1000:0))return null;
  return {period:p.period,salon:x.salon,complete,earned:x.earned,confirmedSubtotal:subtotal,upper,budget:6000,rows,dovStatus:x.dovStatus,dovPct:x.dovPct,provisional:true};
 }
 function pttDetails(m,p,rows){
 const bad=()=>{throw Error('invalid PTT details');};
 const labels={'Т2':['ШПД Т2','ЦС × Подп','MNP × ПА'],'МФ':['Абон','ФТП','MNP'],'БЛН':['Актив 1–15','Выручка 1М','MNP'],'МТС':['tNPS','ФТП 1 × ФТП 2','Абон × MNP']};
 const names={sim:'Личный план SIM',conversion:'Конверсия SIM салона',phones:'Телефоны, руб.',accserv:'Аксессуары + услуги, руб.',insurance:'Доля страхования',focus:'Фокусные KPI оператора'};
 const main=p.shops.find(x=>norm(x.name)===norm(p.work.mainSalon));
 const operator=({'т2':'Т2','блн':'БЛН','мф':'МФ','мтс':'МТС'})[main?.brand]??null;
 if(m.operator!==operator)bad();
 const date=m.operatorAsOf;
 if(date!==null){
  if(typeof date!=='string'||!/^\d{2}\.\d{2}\.\d{4}$/.test(date))bad();
  const iso=date.split('.').reverse().join('-'),time=Date.parse(iso+'T00:00:00Z');
  if(!num(time)||new Date(time).toISOString().slice(0,10)!==iso||iso.slice(0,7)!==p.period)bad();
 }
 function metric(v,depth=0){
  if(v===null)return null;
  if(!obj(v)||![v.plan,v.fact,v.pct].every(nn)||!near(v.pct,v.plan===0?100:v.fact/v.plan*100))bad();
  const out={plan:v.plan,fact:v.fact,pct:v.pct};
  if(own(v,'parts')){
   if(depth||!Array.isArray(v.parts)||v.parts.length!==2)bad();
   const parts=v.parts.map(a=>metric(a,depth+1));
   if(parts.some(a=>a===null)||v.plan!==100||!near(v.pct,parts[0].pct*parts[1].pct/100))bad();
   out.parts=parts;
  }
  return out;
 }
 const obs=m.observations;
 if(!obj(obs)||!Array.isArray(obs.focus)||obs.focus.length!==3)bad();
 const observations={conversion:metric(obs.conversion),creditShare:metric(obs.creditShare),focus:obs.focus.map(x=>metric(x))};
 for(const a of [observations.conversion,observations.creditShare])if(a&&(a.plan>100||a.fact>100||own(a,'parts')))bad();
 if(date===null&&[observations.conversion,observations.creditShare,...observations.focus].some(x=>x!==null))bad();
 const expected=operator?labels[operator]:[],raw=m.rows.find(r=>r.key==='focus').focus;
 if(raw.length!==expected.length)bad();
 const focus=raw.map((r,i)=>{
  if(!obj(r)||r.label!==expected[i])bad();
  const v=metric(r.metric);
  // Only BЛН revenue and MNP currently have the primary-source cross-check.
  if(v&&(operator!=='БЛН'||i===0||!observations.focus[i]||!near(v.plan,observations.focus[i].plan)||!near(v.fact,observations.focus[i].fact)))bad();
  return {label:expected[i],metric:v,observed:observations.focus[i],sourceVerified:v!==null};
 });
 const byKey=new Map(rows.map(r=>[r.key,r]));
 for(const r of rows)if(r.label!==names[r.key])bad();
 const conv=byKey.get('conversion');
 if(observations.conversion){if(!near(conv.plan,observations.conversion.plan)||!near(conv.fact,observations.conversion.fact)||!near(conv.pct,observations.conversion.pct))bad();}
 else if([conv.plan,conv.fact,conv.pct].some(x=>x!==null))bad();
 const opportunities=[];
 for(const r of rows)if(r.key!=='focus'&&r.nextDelta>0&&r.gap!==null)opportunities.push({label:r.label,target:r.next,gap:r.key==='sim'?Math.ceil(r.gap):r.gap,unit:['phones','accserv'].includes(r.key)?'₽':r.key==='sim'?'шт.':'п.п.'});
 for(const r of focus)if(r.metric&&r.metric.pct<100)opportunities.push({label:r.label,target:100,gap:100-r.metric.pct,unit:'п.п. выполнения'});
 if(!Array.isArray(m.recommendations)||m.recommendations.length!==opportunities.length)bad();
 const recommendations=[],seen=new Set();
 for(const r of m.recommendations){
  if(!obj(r)||seen.has(r.label)||r.gain!==null||!ncell(r.gainLow)||!ncell(r.gainHigh)||(r.gainLow===null)!==(r.gainHigh===null)||r.gainLow>r.gainHigh)bad();
  const a=opportunities.find(x=>x.label===r.label);
  if(!a||r.target!==a.target||!near(r.gap,a.gap)||r.unit!==a.unit)bad();
  if((m.base===null||m.base<0)?r.gainLow!==null:r.gainLow===null)bad();
  if(m.base!==null&&m.base>=0&&r.gainHigh>m.base*0.7+0.011)bad();
  seen.add(r.label);recommendations.push({...a,gain:null,gainLow:r.gainLow,gainHigh:r.gainHigh,provisional:true});
 }
 return {operator,operatorAsOf:date,observations,focus,recommendations,detailsPending:false};
}
 function ptt(x,p){
  const q=x.protection,m=x.multiplier,fields=['rate','hours','protectedHours','minimum','topUpIfEligible','baseIfEligible','base'];
  if(!obj(q)||!obj(m)||q.eligibilityConfirmed!==false||q.provisional!==true||![null,'A','B','C'].includes(q.grade)||fields.some(k=>!cell(q[k]))||['rate','hours','protectedHours','minimum','topUpIfEligible'].some(k=>!ncell(q[k])))return null;
  if(q.hours!==null&&(!near(q.hours,p.work.hours)||!near(q.protectedHours,Math.min(q.hours,180))||q.rate===null||!near(q.minimum,q.protectedHours*q.rate)))return null;
  if(q.hours===null&&['rate','protectedHours','minimum','topUpIfEligible','baseIfEligible','base'].some(k=>q[k]!==null))return null;
  if(q.topUpIfEligible!==null&&(p.salesBonusEstimate===null||!near(q.baseIfEligible,p.salesBonusEstimate+q.topUpIfEligible)||q.base!==(q.topUpIfEligible===0?p.salesBonusEstimate:null)))return null;
  if(q.topUpIfEligible===null&&(q.baseIfEligible!==null||q.base!==null))return null;
  if(m.version!==p.period||m.provisional!==true||!['partial_observed','unconfirmed'].includes(m.sourceStatus)||m.personalSimStatus!=='unconfirmed'||!num(m.low)||!num(m.high)||m.low<0.7||m.high>1.4||m.low>m.high||m.complete!==false||m.coefficient!==null||m.adjusted!==null||m.conditionalAdjusted!==null||m.base!==q.base||!Array.isArray(m.rows)||m.rows.length!==6)return null;
  const rows=[];
  const ids=['sim','conversion','phones','accserv','insurance','focus'];
  for(const key of ids){
   const hits=m.rows.filter(r=>r?.key===key);if(hits.length!==1)return null;
   const r=hits[0];if(!str(r.label)||!cell(r.delta)||!num(r.min)||!num(r.max)||r.min>r.max)return null;
   if(key==='focus'){
    if(!Array.isArray(r.focus)||![0,3].includes(r.focus.length))return null;
    // Nested observations/recommendations need a dedicated typed projection.
    rows.push({key,label:r.label,delta:r.delta,min:r.min,max:r.max});
   }else{
    const vals=['plan','fact','pct','delta','next','gap','nextDelta'];if(vals.some(k=>!cell(r[k]))||['plan','fact','pct','next','gap'].some(k=>!ncell(r[k])))return null;
    if(key==='sim'&&['plan','fact','pct','delta'].some(k=>r[k]!==null))return null;
    rows.push({key,label:r.label,min:r.min,max:r.max,...Object.fromEntries(vals.map(k=>[k,r[k]]))});
   }
  }
  let details;try{details=pttDetails(m,p,rows);}catch(e){return null;}
  return {protection:{grade:q.grade,...Object.fromEntries(fields.map(k=>[k,q[k]])),eligibilityConfirmed:false,provisional:true},multiplier:{version:m.version,coefficient:null,low:m.low,high:m.high,complete:false,base:m.base,adjusted:null,conditionalAdjusted:null,rows,provisional:true,sourceStatus:m.sourceStatus,personalSimStatus:'unconfirmed',...details}};
 }
 function personal(raw,period,role,actor){return profile(raw,period,role,actor,'q34-personal-v1');}
 function motivation(raw,period,role,actor){
  if(!seller(role))return fail('invalid_request');
  const p=profile(raw,period,role,actor,'q34-motivation-v1');if(!p.data)return p;
  const m=raw.motivation;if(!obj(m)||m.role!==role||m.payrollConfirmed!==false)return fail('invalid_response');
  const detail=role==='СП'?sp(m.additional,p.data):ptt(m,p.data);
  if(!detail)return fail('invalid_response');
  return {state:'partial',data:{...p.data,motivation:{role,payrollConfirmed:false,...(role==='СП'?{additional:detail}:detail)}}};
 }

 function point(raw,period,role,actor,expected){
  if(!periodOK(period)||!seller(role)||typeof actor!=='function'||!expected||!expected.work||!Array.isArray(expected.shops))return fail('invalid_request');
  if(!obj(raw)||own(raw,'error')||raw.ok!==true||raw.format!=='q34-point-v1'||raw.period!==period||!obj(raw.profile)||!str(raw.profile.name)||raw.profile.role!==role||raw.profile.manager!==false||raw.provisional!==true||raw.payrollConfirmed!==false)return fail('invalid_response');
  if(!actor(raw.profile.name)||raw.profile.name!==expected.profile.name)return fail('scope_changed');
  const list=shops([raw.shop]),main=expected.shops.find(x=>norm(x.name)===norm(expected.work.mainSalon));
  if(!list)return fail('invalid_response');
  if(!main||list[0].name!==main.name||list[0].code!==main.code||list[0].brand!==main.brand)return fail('scope_changed');
  const date=raw.asOf,day=raw.day;
  if(typeof date!=='string'||!/^\d{2}\.\d{2}\.\d{4}$/.test(date)||!Number.isInteger(day)||day<1||day>31)return fail('invalid_response');
  const iso=date.split('.').reverse().join('-'),time=Date.parse(iso+'T00:00:00Z');
  if(!num(time)||new Date(time).toISOString().slice(0,10)!==iso||iso.slice(0,7)!==period||+date.slice(0,2)!==day)return fail('invalid_response');
  const ids=['phones','acc','serv','sim','ins'],directions=[];
  if(!Array.isArray(raw.directions)||raw.directions.length!==ids.length)return fail('invalid_response');
  for(const id of ids){
   const hits=raw.directions.filter(x=>x?.id===id);if(hits.length!==1)return fail('invalid_response');
   const r=hits[0],unit=id==='sim'?'count':'rub';
   if(!obj(r)||r.unit!==unit||!(r.plan===null||num(r.plan)&&r.plan>0)||![r.fact,r.pct,r.observedSubtotal].every(cell)||!Array.isArray(r.actual)||r.actual.length!==day||!r.actual.every(cell)||!Number.isInteger(r.observedDays)||typeof r.complete!=='boolean')return fail('invalid_response');
   const observedDays=r.actual.filter(x=>x!==null).length,sum=r.actual.reduce((s,x)=>s+(x??0),0),subtotal=observedDays&&num(sum)?sum:null,complete=observedDays===day&&subtotal!==null,fact=complete?subtotal:null,pct=fact!==null&&r.plan!==null&&num(fact/r.plan*100)?fact/r.plan*100:null;
   if(r.observedDays!==observedDays||r.complete!==complete||r.observedSubtotal!==subtotal||r.fact!==fact||r.pct!==pct||r.plan===null&&observedDays!==0)return fail('invalid_response');
   directions.push({id,unit,plan:r.plan,fact,pct,observedSubtotal:subtotal,observedDays,actual:r.actual.slice(),complete});
  }
  const sourceStatus=directions.every(x=>x.complete&&x.plan!==null)?'observed':'partial';
  if(raw.sourceStatus!==sourceStatus)return fail('invalid_response');
  return {state:'partial',data:{period,asOf:date,day,profile:{name:raw.profile.name,role,manager:false},shop:list[0],directions,sourceStatus,provisional:true,payrollConfirmed:false,productionReady:false}};
 }

 const signature=x=>JSON.stringify([x.period,x.profile,x.work,x.shops.map(s=>[s.code,s.name,s.brand]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)]);
 function create(session,clearView){
  if(typeof session?.status!=='function'||typeof session.capture!=='function'||typeof session.matchesActor!=='function'||typeof session.read!=='function'||typeof session.discardScope!=='function'||typeof clearView!=='function')throw new TypeError('Session and synchronous purge required');
  let serial=0;
  async function load(period,detail){
   const id=++serial;
   try{const c=clearView();if(c===false||c&&typeof c.then==='function')return fail('cleanup_failed');}catch(e){return fail('cleanup_failed');}
   const status=session.status(),role=status.roleTitle;
   if(status.state!=='active')return fail('signed_out');
   if(!(seller(role)||manager(role))||status.role!==(seller(role)?'seller':'manager')||detail&&!seller(role))return fail('forbidden');
   if(!periodOK(period))return fail('invalid_request');
   const guard=session.capture(),live=()=>id===serial&&guard();
   const request=async action=>{
    if(!live())return fail('stale');
    let r;try{r=await session.read(action,{},'q34-personal-reader');}catch(e){return fail(live()?'unavailable':'stale');}
    if(id!==serial)return fail('stale');
    if(!r?.data||!['ready','partial'].includes(r.state))return fail(['signed_out','scope_changed','forbidden','unavailable','conflict','invalid_request','invalid_response','stale','cleanup_failed','unknown_write'].includes(r?.state)?r.state:'invalid_response');
    return live()?r:fail('stale');
   };
   const verify=(r,fn)=>{
    if(!r.data)return r;
    if(!live())return fail('stale');
    const v=fn(r.data,period,role,session.matchesActor);
    if(v.state==='scope_changed')return fail(session.discardScope()?'scope_changed':'cleanup_failed');
    return v;
   };
   const first=verify(await request('q34_personal_get'),personal);if(!first.data)return first;
   if(!detail)return live()?first:fail('stale');
   if(detail==='point'){
    const raw=await request('q34_point_get');if(!raw.data)return raw;
    const projected=point(raw.data,period,role,session.matchesActor,first.data);
    if(projected.state==='scope_changed')return fail(session.discardScope()?'scope_changed':'cleanup_failed');
    if(!projected.data)return projected;
    const after=verify(await request('q34_personal_get'),personal);if(!after.data)return after;
    if(!live())return fail('stale');
    if(signature(first.data)!==signature(after.data))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
    return projected;
   }
   const middle=verify(await request('q34_motivation_get'),motivation);if(!middle.data)return middle;
   const after=verify(await request('q34_personal_get'),personal);if(!after.data)return after;
   if(!live())return fail('stale');
   if(signature(first.data)!==signature(middle.data)||signature(first.data)!==signature(after.data))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
   if(first.data.salesBonusEstimate!==middle.data.salesBonusEstimate||first.data.salesBonusEstimate!==after.data.salesBonusEstimate)return fail('conflict');
   return middle;
  }
  return Object.freeze({personal:p=>load(p,false),motivation:p=>load(p,true),point:p=>load(p,'point'),cancel:()=>{serial++;}});
 }
 return Object.freeze({personal,motivation,point,create});
});

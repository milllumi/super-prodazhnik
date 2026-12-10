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
  return {protection:{grade:q.grade,...Object.fromEntries(fields.map(k=>[k,q[k]])),eligibilityConfirmed:false,provisional:true},multiplier:{version:m.version,coefficient:null,low:m.low,high:m.high,complete:false,base:m.base,adjusted:null,conditionalAdjusted:null,rows,provisional:true,sourceStatus:m.sourceStatus,personalSimStatus:'unconfirmed',detailsPending:true}};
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
   const middle=verify(await request('q34_motivation_get'),motivation);if(!middle.data)return middle;
   const after=verify(await request('q34_personal_get'),personal);if(!after.data)return after;
   if(!live())return fail('stale');
   if(signature(first.data)!==signature(middle.data)||signature(first.data)!==signature(after.data))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
   if(first.data.salesBonusEstimate!==middle.data.salesBonusEstimate||first.data.salesBonusEstimate!==after.data.salesBonusEstimate)return fail('conflict');
   return middle;
  }
  return Object.freeze({personal:p=>load(p,false),motivation:p=>load(p,true),cancel:()=>{serial++;}});
 }
 return Object.freeze({personal,motivation,create});
});

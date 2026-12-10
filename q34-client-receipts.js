/* v59e2: receipt analytics and signed review read-only projections. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-reports.js'),require('./q34-client-personal.js'));
 else root.Q34ClientReceipts=factory(root.Q34ClientReports,root.Q34ClientPersonal);
})(typeof globalThis==='object'?globalThis:this,function factory(reports,personal){
 'use strict';
 const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=160;
 const norm=x=>typeof x==='string'?x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim():'';
 const num=Number.isFinite,nn=x=>num(x)&&x>=0,count=x=>Number.isSafeInteger(x)&&x>=0,near=(a,b)=>num(a)&&num(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b)),eq=(a,b)=>a===null?b===null:b!==null&&near(a,b);
 const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
 const text=(x,min,max)=>typeof x==='string'&&x===x.trim()&&x.length>=min&&x.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x);
 const roles=['ТМ','РТТ','УТТ','СП','ПТТ'],managers=['ТМ','РТТ','УТТ'],devices=['smart','key','mixed','unknown'],reviews=['all','review','no_current_comment','closed','violation','stale'];
 const reasons={promoUnaware:'Не знал про акцию',promoForgot:'Забыл про акцию',refuse:'Клиент отказался'};
 const fail=state=>({state,data:null}),partial=data=>({state:'partial',data:{...data,productionReady:false}});
 const good=r=>r&&['ready','partial'].includes(r.state)&&r.data;
 const safe=r=>fail(['signed_out','scope_changed','forbidden','unavailable','conflict','invalid_request','invalid_response','stale','cleanup_failed','unknown_write'].includes(r?.state)?r.state:'invalid_response');
 const periodOK=p=>typeof p==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p);
 function iso(d){if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;const t=Date.parse(d+'T00:00:00Z');return num(t)&&new Date(t).toISOString().slice(0,10)===d;}
 function week(d){const t=new Date(d+'T00:00:00Z');t.setUTCDate(t.getUTCDate()-((t.getUTCDay()+6)%7));return t.toISOString().slice(0,10);}
 function timestamp(t){return typeof t==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(t)&&num(Date.parse(t))&&new Date(t).toISOString()===t;}
 function index(e){if(!obj(e)||!periodOK(e.period)||!roles.includes(e.role)||!str(e.actor)||!Array.isArray(e.salons)||!e.salons.length||e.salons.length>2000)return null;const m=new Map(),names=new Set();for(const s of e.salons){if(!obj(s)||!str(s.code)||!str(s.name)||!str(s.brand)||m.has(s.code)||names.has(norm(s.name)))return null;names.add(norm(s.name));m.set(s.code,{name:s.name,code:s.code,brand:s.brand});}return m;}
 function filter(f,e){
  const m=index(e);if(!m||!obj(f)||Object.keys(f).some(k=>!['codes','from','to','device','week','manager'].includes(k)))return null;
  const out={};if(own(f,'codes')){if(!Array.isArray(f.codes)||!f.codes.length||new Set(f.codes).size!==f.codes.length||f.codes.some(c=>!m.has(c)))return null;out.codes=f.codes.slice();}
  for(const k of ['from','to'])if(own(f,k)){if(!iso(f[k])||f[k].slice(0,7)!==e.period)return null;out[k]=f[k];}
  if(out.from&&out.to&&out.from>out.to)return null;
  if(own(f,'device')){if(!['all',...devices].includes(f.device))return null;out.device=f.device;}
  if(own(f,'week')){if(!iso(f.week)||week(f.week)!==f.week||f.week<week(e.period+'-01')||f.week>week(e.period+'-'+new Date(Date.UTC(+e.period.slice(0,4),+e.period.slice(5),0)).getUTCDate()))return null;out.week=f.week;}
  if(own(f,'manager')){if(e.role!=='ТМ'||!str(f.manager)||norm(f.manager)!==f.manager)return null;out.manager=f.manager;}
  return out;
 }
 const base=(r,e,fmt)=>obj(r)&&!own(r,'error')&&r.ok===true&&r.format===fmt&&r.period===e.period&&r.incomplete===true;
 function stats(x,f){
  if(!obj(x)||Object.keys(x).length!==4)return null;const out={};
  for(const k of devices){
   const r=x[k];if(!obj(r)||!count(r.checks)||!count(r.phoneOnly)||r.phoneOnly>r.checks||f.device&&f.device!=='all'&&f.device!==k&&r.checks!==0||!eq(k==='smart'&&r.checks?r.phoneOnly/r.checks:null,r.phoneOnlyRate))return null;
   let attachment=null,promotion=null;
   if(k==='smart'){
    const a=r.attachment;
    if(!obj(a)||!count(a.eligibleChecks)||a.eligibleChecks>r.checks||!nn(a.smartphones)||!nn(a.addOns)||!count(a.withoutQualifiedAddOns)||a.withoutQualifiedAddOns>a.eligibleChecks||a.smartphones<a.eligibleChecks||!a.eligibleChecks&&(a.smartphones!==0||a.addOns!==0)||!eq(a.smartphones?a.addOns/a.smartphones:null,a.itemsPerSmartphone)||!eq(a.eligibleChecks?(a.eligibleChecks-a.withoutQualifiedAddOns)/a.eligibleChecks:null,a.penetration))return null;
    attachment=Object.fromEntries(['eligibleChecks','smartphones','addOns','withoutQualifiedAddOns','itemsPerSmartphone','penetration'].map(k=>[k,a[k]]));
   }else if(r.attachment!==null)return null;
   if(k==='key'){
    const p=r.promotion;if(!obj(p)||p.known!==0||p.applied!==null||p.missed!==null||p.unknown!==r.checks||p.rate!==null)return null;
    promotion={known:0,applied:null,missed:null,unknown:r.checks,rate:null};
   }else if(r.promotion!==null)return null;
   out[k]={checks:r.checks,phoneOnly:r.phoneOnly,phoneOnlyRate:r.phoneOnlyRate,attachment,promotion};
  }
  return out;
 }
 function aggregateMatches(total,rows){
  return devices.every(k=>['checks','phoneOnly'].every(f=>eq(total[k][f],rows.reduce((s,r)=>s+r[k][f],0)))&&(k!=='smart'||['eligibleChecks','smartphones','addOns','withoutQualifiedAddOns'].every(f=>eq(total[k].attachment[f],rows.reduce((s,r)=>s+r[k].attachment[f],0)))));
 }
 function analytics(raw,e,input={}){
  const m=index(e),f=filter(input,e);if(!m||!f)return fail('invalid_request');
  if(!base(raw,e,'q34-receipt-analytics-v1')||raw.sourceStatus!=='partial_observed'||raw.promotionSource!==false||typeof raw.sourceIssues!=='boolean'||!obj(raw.promotionEvidence)||raw.promotionEvidence.sourceStatus!=='unconfirmed'||raw.promotionEvidence.sourceAvailable!==false||raw.promotionEvidence.automaticViolation!==false||['applied','missed','rate'].some(k=>raw.promotionEvidence[k]!==null))return fail('invalid_response');
  const rf=filter(raw.filter,e);if(!rf||JSON.stringify(rf)!==JSON.stringify(f)||!Array.isArray(raw.shops)||!Array.isArray(raw.weeks)||raw.weeks.length>6||!Array.isArray(raw.managers)||e.role!=='ТМ'&&raw.managers.length)return fail('invalid_response');
  const total=stats(raw.total,f);if(!total)return fail('invalid_response');
  const selected=new Set(f.codes??[...m.keys()]),seen=new Set(),shops=[],weeks=[],ms=[],keys=new Set();
  for(const s of raw.shops){if(!obj(s)||m.get(s.code)?.name!==s.name||!selected.has(s.code)||seen.has(s.code)||typeof s.sourceIssues!=='boolean')return fail('invalid_response');const d=stats(s.devices,f);if(!d)return fail('invalid_response');seen.add(s.code);shops.push({name:s.name,code:s.code,sourceIssues:s.sourceIssues,devices:d});}
  for(const a of raw.managers){if(!obj(a)||!str(a.key)||!str(a.name)||norm(a.name)!==a.key||keys.has(a.key)||!['РТТ','УТТ'].includes(a.role)||!Array.isArray(a.codes)||!a.codes.length||new Set(a.codes).size!==a.codes.length||a.codes.some(c=>!seen.has(c)))return fail('invalid_response');keys.add(a.key);ms.push({key:a.key,name:a.name,role:a.role,codes:a.codes.slice()});}
  if(f.manager){const a=ms.find(x=>x.key===f.manager);if(!a||a.codes.length!==seen.size||a.codes.some(c=>!seen.has(c)))return fail('invalid_response');}else if(seen.size!==selected.size)return fail('invalid_response');
  let last='';for(const w of raw.weeks){if(!obj(w)||!iso(w.week)||week(w.week)!==w.week||w.week<=last||w.week<week(e.period+'-01')||w.week.slice(0,7)>e.period||f.week&&w.week!==f.week||f.from&&w.week<week(f.from)||f.to&&w.week>week(f.to))return fail('invalid_response');const d=stats(w.devices,f);if(!d||!devices.some(k=>d[k].checks))return fail('invalid_response');last=w.week;weeks.push({week:w.week,devices:d});}
  if(!seen.size||raw.sourceIssues!==shops.some(s=>s.sourceIssues)||!aggregateMatches(total,shops.map(s=>s.devices))||!aggregateMatches(total,weeks.map(w=>w.devices)))return fail('invalid_response');
  return partial({period:e.period,filter:f,total,shops,weeks,managers:ms,sourceStatus:'partial_observed',sourceIssues:raw.sourceIssues,promotionSource:false,promotionEvidence:{sourceStatus:'unconfirmed',sourceAvailable:false,applied:null,missed:null,rate:null,automaticViolation:false},incomplete:true});
 }
 function review(x,status,confirmed){
  if(!['unknown','no_current_comment','stale','review','closed','violation'].includes(status)||confirmed!==(status==='violation'))return false;
  if(['unknown','no_current_comment','stale'].includes(status))return x==null?null:false;
  if(!obj(x)||!own(reasons,x.reason)||x.reasonLabel!==reasons[x.reason]||!text(x.comment,3,500)||!timestamp(x.commentAt)||!roles.includes(x.commentRole))return false;
  if(status==='review'){if(x.decision!==null||x.evidence!==null||x.decisionAt!==null)return false;}
  else if(x.decision!==status||!text(x.evidence,status==='violation'?3:0,500)||!timestamp(x.decisionAt)||x.decisionAt<x.commentAt)return false;
  return {reason:x.reason,reasonLabel:reasons[x.reason],comment:x.comment,commentAt:x.commentAt,commentRole:x.commentRole,decision:x.decision,evidence:x.evidence,decisionAt:x.decisionAt};
 }
 function options(input,e,kind){
  if(!obj(input)||Object.keys(input).some(k=>!(kind==='analytics'?['filter']:kind==='tasks'?['filter','page','ref','review']:kind==='history'?['filter','page','ref']:['filter','page']).includes(k)))return null;
  const f=filter(input.filter??{},e);if(!f)return null;
  const page=input.page??1;if(!count(page)||page<1||page>1200)return null;
  if(own(input,'ref')&&!hex(input.ref)||kind==='history'&&!hex(input.ref)||own(input,'review')&&!reviews.includes(input.review))return null;
  return {filter:f,...(kind==='analytics'?{}:{page}),...(own(input,'ref')?{ref:input.ref}:{}),...(own(input,'review')?{review:input.review}:{})};
 }
 function pageOK(raw,p,detail=false){return count(raw.total)&&raw.total<=60000&&raw.page===p.page&&raw.pages===Math.max(1,Math.ceil(raw.total/50))&&(detail?raw.total>0&&obj(raw.detail)&&!own(raw,'rows'):Array.isArray(raw.rows)&&!own(raw,'detail')&&raw.rows.length===Math.max(0,Math.min(50,raw.total-(p.page-1)*50)));}
 function selectedMap(e,a){const m=index(e);if(!m||!a||!Array.isArray(a.shops))return null;return new Map(a.shops.map(s=>[s.code,m.get(s.code)]));}
 function taskRow(r,e,f,m,journal){
  if(!obj(r)||!hex(r.ref)||!hex(r.revision)||m.get(r.code)?.name!==r.shop||!iso(r.date)||r.date.slice(0,7)!==e.period||f.from&&r.date<f.from||f.to&&r.date>f.to||f.week&&week(r.date)!==f.week||!devices.includes(r.type)||f.device&&f.device!=='all'&&f.device!==r.type||!str(r.employee)||!managers.includes(e.role)&&norm(r.employee)!==norm(e.actor)||!num(r.quantity)||r.quantity<=0||r.phoneOnly!==true||r.promotionStatus!=='unknown'||typeof r.violationConfirmed!=='boolean'||!journal&&r.reviewStatus!=='unknown'||journal&&r.reviewStatus==='unknown')return null;
  const v=review(r.review,r.reviewStatus,r.violationConfirmed);if(v===false)return null;
  return {ref:r.ref,revision:r.revision,code:r.code,shop:r.shop,date:r.date,type:r.type,employee:r.employee,quantity:r.quantity,phoneOnly:true,reviewStatus:r.reviewStatus,promotionStatus:'unknown',violationConfirmed:r.violationConfirmed,review:v};
 }
 function repeated(r,e,m,f){
  if(r===null)return null;
  if(!managers.includes(e.role)||!obj(r)||r.basis!=='current_signed_decisions'||r.promotionSource!==false||r.payrollConfirmed!==false||r.minimum!==2||!count(r.confirmed)||!Array.isArray(r.employees))return false;
  const seen=new Set(),employees=[];let total=0,last=Infinity;
  for(const p of r.employees){if(!obj(p)||!str(p.employee)||seen.has(norm(p.employee))||!count(p.count)||p.count<2||p.count>last||!Array.isArray(p.codes)||!p.codes.length||new Set(p.codes).size!==p.codes.length||p.codes.some(c=>!m.has(c))||!iso(p.latest)||p.latest.slice(0,7)!==e.period||f.from&&p.latest<f.from||f.to&&p.latest>f.to||f.week&&week(p.latest)!==f.week)return false;last=p.count;seen.add(norm(p.employee));total+=p.count;employees.push({employee:p.employee,count:p.count,codes:p.codes.slice(),latest:p.latest});}
  if(total>r.confirmed)return false;
  return {basis:r.basis,promotionSource:false,payrollConfirmed:false,minimum:2,confirmed:r.confirmed,employees};
 }
 function tasks(raw,e,input,a){
  const p=options(input,e,'tasks'),m=selectedMap(e,a);if(!p||!m)return fail('invalid_request');
  if(!base(raw,e,'q34-receipt-tasks-v1')||raw.sourceStatus!=='partial_observed'||raw.legacyHistoryIncluded!==false||typeof raw.sourceIssues!=='boolean'||raw.sourceIssues!==a.sourceIssues||!['current_signed_only','unavailable'].includes(raw.journalStatus)||raw.reviewFilterAvailable!==(raw.journalStatus==='current_signed_only')||!pageOK(raw,p,!!p.ref)||p.review&&!raw.reviewFilterAvailable)return fail('invalid_response');
  const journal=raw.reviewFilterAvailable,rows=[],seen=new Set();
  for(const r of p.ref?[raw.detail]:raw.rows){const t=taskRow(r,e,p.filter,m,journal);if(!t||seen.has(t.ref)||p.ref&&t.ref!==p.ref||p.review&&p.review!=='all'&&t.reviewStatus!==p.review)return fail('invalid_response');seen.add(t.ref);rows.push(t);}
  const rep=repeated(raw.repeated,e,m,p.filter);if(rep===false||journal&&managers.includes(e.role)&&rep===null||!journal&&rep!==null)return fail('invalid_response');
  const totalOnly=devices.reduce((s,k)=>s+a.total[k].phoneOnly,0);if(raw.total>totalOnly||rep&&rep.confirmed>totalOnly)return fail('invalid_response');
  return partial({period:e.period,filter:p.filter,total:raw.total,page:raw.page,pages:raw.pages,...(p.ref?{detail:rows[0]}:{rows}),repeated:rep,sourceIssues:raw.sourceIssues,journalStatus:raw.journalStatus,reviewFilterAvailable:journal,legacyHistoryIncluded:false,canComment:false,canDecide:false,automaticViolation:false});
 }
 function history(raw,e,input,detail){
  const p=options(input,e,'history');if(!p||!detail||detail.ref!==p.ref)return fail('invalid_request');
  if(!base(raw,e,'q34-receipt-history-v1')||raw.sourceStatus!=='current_scope_only'||raw.legacyHistoryIncluded!==false||raw.deliveryConfirmed!==false||raw.readTrackingAvailable!==false||!pageOK(raw,p))return fail('invalid_response');
  const seen=new Set(),rows=[];
  for(const r of raw.rows){
   if(!obj(r)||r.ref!==p.ref||!hex(r.revision)||seen.has(r.revision)||r.current!==(r.revision===detail.revision)||!obj(r.comment)||!own(reasons,r.comment.reason)||r.comment.reasonLabel!==reasons[r.comment.reason]||!text(r.comment.text,3,500)||!roles.includes(r.comment.role)||!timestamp(r.comment.at))return fail('invalid_response');
   let d=null;if(r.decision!==null){const x=r.decision;if(!obj(x)||!['closed','violation'].includes(x.result)||!text(x.evidence,x.result==='violation'?3:0,500)||!timestamp(x.at)||x.at<r.comment.at)return fail('invalid_response');d={result:x.result,evidence:x.evidence,at:x.at};}
   if(r.current&&(!detail.review||detail.review.reason!==r.comment.reason||detail.review.comment!==r.comment.text||detail.review.commentAt!==r.comment.at||detail.review.commentRole!==r.comment.role||detail.review.decision!==(d?.result??null)||detail.review.evidence!==(d?.evidence??null)||detail.review.decisionAt!==(d?.at??null)))return fail('invalid_response');
   seen.add(r.revision);rows.push({ref:r.ref,revision:r.revision,current:r.current,comment:{reason:r.comment.reason,reasonLabel:r.comment.reasonLabel,text:r.comment.text,role:r.comment.role,at:r.comment.at},decision:d});
  }
  return partial({period:e.period,ref:p.ref,total:raw.total,page:raw.page,pages:raw.pages,rows,sourceStatus:'current_scope_only',legacyHistoryIncluded:false,deliveryConfirmed:false,readTrackingAvailable:false});
 }
 function inbox(raw,e,input,a){
  const p=options(input,e,'inbox'),m=selectedMap(e,a);if(!p||!m)return fail('invalid_request');
  if(!base(raw,e,'q34-receipt-inbox-v1')||raw.sourceStatus!=='current_scope_only'||raw.legacyHistoryIncluded!==false||raw.deliveryConfirmed!==false||raw.readTrackingAvailable!==false||!pageOK(raw,p))return fail('invalid_response');
  const rows=[],seen=new Set();
  for(const r of raw.rows){const tm=e.role==='ТМ';if(!obj(r)||!hex(r.ref)||!hex(r.revision)||m.get(r.code)?.name!==r.shop||!timestamp(r.at)||seen.has(r.id)||r.id!==r.ref+':'+r.revision+(tm?':comment':':decision')||r.kind!==(tm?'review_requested':'review_decided')||tm&&!str(r.employee)||!tm&&(managers.includes(e.role)||!['closed','violation'].includes(r.result)))return fail('invalid_response');seen.add(r.id);rows.push({id:r.id,kind:r.kind,ref:r.ref,revision:r.revision,code:r.code,shop:r.shop,at:r.at,...(tm?{employee:r.employee}:{result:r.result})});}
  return partial({period:e.period,filter:p.filter,total:raw.total,page:raw.page,pages:raw.pages,rows,deliveryConfirmed:false,readTrackingAvailable:false,legacyHistoryIncluded:false});
 }
 function create(session,clearView){
  if(typeof session?.status!=='function'||typeof session.capture!=='function'||typeof session.matchesActor!=='function'||typeof session.discardScope!=='function'||typeof session.read!=='function'||typeof clearView!=='function')throw new TypeError('Session and synchronous cleanup required');
  let serial=0;
  async function load(period,kind,input={}){
   const id=++serial;try{const c=clearView();if(c===false||c&&typeof c.then==='function')return fail('cleanup_failed');}catch(e){return fail('cleanup_failed');}
   const status=session.status(),role=status.roleTitle,tm=role==='ТМ';
   if(status.state!=='active')return fail('signed_out');if(!roles.includes(role)||status.role!==(managers.includes(role)?'manager':'seller'))return fail('forbidden');if(!periodOK(period))return fail('invalid_request');
   let copy;try{if(!obj(input))return fail('invalid_request');copy=structuredClone(input);}catch(e){return fail('invalid_request');}
   const guard=session.capture(),live=()=>id===serial&&guard();
   async function read(a,params={}){if(!live())return fail('stale');let r;try{r=await session.read(a,params,'q34-receipt-reader');}catch(e){return fail(live()?'unavailable':'stale');}if(id!==serial)return fail('stale');return !good(r)?safe(r):live()?r:fail('stale');}
   async function scope(){const r=await read(tm?'q34_data_get':'q34_personal_get');if(!good(r))return r;const x=tm?reports.tmScope(r.data,period):personal.personal(r.data,period,role,session.matchesActor);if(x.state==='scope_changed'||tm&&good(x)&&!session.matchesActor(x.data.actor))return fail(session.discardScope()?'scope_changed':'cleanup_failed');if(!good(x))return safe(x);return {state:'ready',data:{period,role,actor:tm?x.data.actor:x.data.profile.name,salons:tm?x.data.salons:x.data.shops}};}
   const b=await scope();if(!good(b))return b;const e=b.data,p=options(copy,e,kind);if(!p)return fail('invalid_request');
   async function aggregate(){const r=await read('q34_receipt_analytics_get',{filter:p.filter});return good(r)?analytics(r.data,e,p.filter):r;}
   const a=await aggregate();if(!good(a))return a;let result=a;
   if(kind==='history'){
    const d=await read('q34_receipt_tasks_get',{filter:p.filter,page:1,ref:p.ref});if(!good(d))return d;
    const t=tasks(d.data,e,{filter:p.filter,page:1,ref:p.ref},a.data);if(!good(t))return t;
    const r=await read('q34_receipt_history_get',p);if(!good(r))return r;result=history(r.data,e,p,t.data.detail);
    const d2=await read('q34_receipt_tasks_get',{filter:p.filter,page:1,ref:p.ref});if(!good(d2))return d2;const t2=tasks(d2.data,e,{filter:p.filter,page:1,ref:p.ref},a.data);if(!good(t2))return t2;if(JSON.stringify(t.data.detail)!==JSON.stringify(t2.data.detail))return fail('conflict');
   }else if(kind!=='analytics'){
    const r=await read(kind==='tasks'?'q34_receipt_tasks_get':'q34_receipt_inbox_get',p);if(!good(r))return r;result=kind==='tasks'?tasks(r.data,e,p,a.data):inbox(r.data,e,p,a.data);
   }
   if(!good(result))return result;
   if(kind!=='analytics'){const a2=await aggregate();if(!good(a2))return a2;if(JSON.stringify(a.data)!==JSON.stringify(a2.data))return fail('conflict');}
   const after=await scope();if(!good(after))return after;if(!live())return fail('stale');
   const sig=x=>JSON.stringify([x.actor,x.role,x.salons.map(s=>[s.code,s.name,s.brand]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)]);
   if(sig(e)!==sig(after.data))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
   return result;
  }
  return Object.freeze({analytics:(p,x)=>load(p,'analytics',x),tasks:(p,x)=>load(p,'tasks',x),reviewList:(p,x={})=>obj(x)&&!own(x,'ref')?load(p,'tasks',x):Promise.resolve(fail('invalid_request')),history:(p,x)=>load(p,'history',x),inbox:(p,x)=>load(p,'inbox',x),cancel:()=>{serial++;}});
 }
 return Object.freeze({analytics,tasks,history,inbox,create});
});

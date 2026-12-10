/* v59d3b: typed operational reports, no write, no new payroll formula. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-reports.js'),require('./q34-client-personal.js'));
 else root.Q34ClientOperational=factory(root.Q34ClientReports,root.Q34ClientPersonal);
})(typeof globalThis==='object'?globalThis:this,function factory(reports,personal){
 'use strict';
 const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
 const norm=x=>typeof x==='string'?x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim():'';
 const num=Number.isFinite,nn=x=>num(x)&&x>=0,cell=x=>x===null||num(x),nonneg=x=>x===null||nn(x);
 const count=x=>Number.isSafeInteger(x)&&x>=0,near=(a,b)=>num(a)&&num(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
 const fail=state=>({state,data:null}),partial=data=>({state:'partial',data:{...data,productionReady:false}});
 const periodOK=p=>typeof p==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p);
 const sourceStatus=x=>['partial_observed','unavailable'].includes(x);
 const roles=['ТМ','РТТ','УТТ','СП','ПТТ'];
 function iso(s){
  if(typeof s!=='string'||!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(s))return false;
  const t=Date.parse(s+'T00:00:00Z');return num(t)&&new Date(t).toISOString().slice(0,10)===s;
 }
 function stamp(s){if(typeof s!=='string'||!/^\d{2}\.\d{2}\.[1-9]\d{3}$/.test(s))return null;const t=s.split('.').reverse().join('-');return iso(t)?t:null;}
 function scopeIndex(expected){
  if(!obj(expected)||!periodOK(expected.period)||!roles.includes(expected.role)||!str(expected.actor)||!Array.isArray(expected.salons)||expected.salons.length>2000)return null;
  const map=new Map(),names=new Set();
  for(const s of expected.salons){
   if(!obj(s)||!str(s.code)||!str(s.name)||!str(s.brand)||map.has(s.code)||names.has(norm(s.name)))return null;
   names.add(norm(s.name));map.set(s.code,{name:s.name,code:s.code,brand:s.brand});
  }
  return map;
 }
 const match=(m,r,brand=false)=>obj(r)&&m.has(r.code)&&m.get(r.code).name===r.name&&(!brand||m.get(r.code).brand===r.brand);
 const base=(r,e,f)=>obj(r)&&!own(r,'error')&&r.ok===true&&r.format===f&&r.period===e.period;
 function team(raw,e){
  const m=scopeIndex(e);if(!m||e.role!=='ТМ')return fail('invalid_request');
  if(!base(raw,e,'q34-team-v1')||raw.payrollConfirmed!==false||!Array.isArray(raw.rows)||raw.rows.length>10000)return fail('invalid_response');
  const seen=new Set(),rows=[];
  for(const r of raw.rows){
   if(!obj(r)||!str(r.name)||seen.has(norm(r.name))||!['СП','ПТТ'].includes(r.role)||m.get(r.code)?.name!==r.salon||!nn(r.hours)||r.hours<=0||!nn(r.mainHours)||r.mainHours<=0||r.mainHours>r.hours+1e-8||!count(r.salonCount)||r.salonCount<1||r.salonCount>m.size||!cell(r.salesBonusEstimate)||r.sourceStatus!==(r.salesBonusEstimate===null?'unconfirmed':'provisional')||r.payrollConfirmed!==false)return fail('invalid_response');
   seen.add(norm(r.name));rows.push({name:r.name,role:r.role,salon:r.salon,code:r.code,hours:r.hours,mainHours:r.mainHours,salonCount:r.salonCount,salesBonusEstimate:r.salesBonusEstimate,sourceStatus:r.sourceStatus,payrollConfirmed:false});
  }
  return partial({period:e.period,rows,payrollConfirmed:false,rosterCompletenessConfirmed:false});
 }
 const officialKeys=['1','2','3','5','5.1','6','6.2','6.3','7','11','12'],scored=['1','2','3','5','5.1','6','6.2','7','11'];
 function vmr(raw,e,kind){
  const m=scopeIndex(e);if(!m||!['official','manual'].includes(kind))return fail('invalid_request');
  const manual=kind==='manual',seller=['СП','ПТТ'].includes(e.role);
  if(!base(raw,e,manual?'q34-vmr-manual-v1':'q34-vmr-v1')||raw.incomplete!==true||!sourceStatus(raw.sourceStatus)||!Array.isArray(raw.rows)||raw.rows.length>20000||(manual?(raw.bonusEligible!==false||raw.canSend!==false):(raw.manualAvailable!==false||raw.coachingAvailable!==false))||(raw.sourceStatus==='unavailable'&&raw.rows.length))return fail('invalid_response');
  const rows=[];
  for(const r of raw.rows){
   if(!obj(r)||r.source!==kind||!iso(r.date)||r.date.slice(0,7)!==e.period||m.get(r.code)?.name!==r.shop||!nn(r.score)||r.score>(manual?107:100)||!obj(r.answers))return fail('invalid_response');
   const keys=manual?[...scored,'4','6.3','10','12']:officialKeys,answers={};
   for(const [k,v] of Object.entries(r.answers)){if(!keys.includes(k)||!(v===0||v===1||manual&&v===null))return fail('invalid_response');answers[k]=v;}
   const common={source:kind,date:r.date,shop:r.shop,code:r.code,score:r.score,answers};
   if(manual){
    if(!str(r.author)||!(r.recipient===null||str(r.recipient))||r.bonusEligible!==false||typeof r.mine!=='boolean'||typeof r.received!=='boolean'||r.mine!==(norm(r.author)===norm(e.actor))||r.received!==(r.recipient!==null&&norm(r.recipient)===norm(e.actor))||seller&&!r.received)return fail('invalid_response');
    const known=scored.filter(k=>answers[k]===0||answers[k]===1);
    if(!known.length||!near(r.score,Math.round((known.reduce((a,k)=>a+answers[k],0)/known.length*100+(answers['12']===1?7:0))*100)/100))return fail('invalid_response');
    if(own(r,'revision')&&(!r.mine||!count(r.revision)||r.revision<1))return fail('invalid_response');
    rows.push({...common,author:r.author,recipient:r.recipient,mine:r.mine,received:r.received,bonusEligible:false,...(own(r,'revision')?{revision:r.revision}:{})});
   }else{
    if(!str(r.name)||seller&&norm(r.name)!==norm(e.actor)||!(r.scenario===null||typeof r.scenario==='string'&&/^[\p{L}\p{N} ()+.,–—-]{1,80}$/u.test(r.scenario)))return fail('invalid_response');
    rows.push({...common,name:r.name,scenario:r.scenario});
   }
  }
  return partial({period:e.period,source:kind,sourceStatus:raw.sourceStatus,rows,incomplete:true,payrollConfirmed:false,...(manual?{bonusEligible:false,canSend:false}:{manualAvailable:false,coachingAvailable:false})});
 }
 const manualSections=['sim_stock','cleaning','unregistered','topups','applications','credit_contracts','combo','sold_unregistered'];
 function inventory(raw,m){
  if(!obj(raw)||!sourceStatus(raw.sourceStatus)||!Array.isArray(raw.periods)||raw.periods.length>4||!Array.isArray(raw.shops)||raw.shops.length>m.size)return null;
  let previous=null;const periods=[],rows=[],seen=new Set();
  for(const r of raw.periods){
   const a=stamp(r?.start),b=stamp(r?.end);if(!a||!b||a>b||previous!==null&&a<=previous||r.label!==r.start+' – '+r.end)return null;
   previous=b;periods.push({start:r.start,end:r.end,label:r.label});
  }
  for(const r of raw.shops){
   if(!match(m,r,true)||seen.has(r.code)||!['observed','unconfirmed'].includes(r.sourceStatus)||!Array.isArray(r.values)||r.values.length!==periods.length||r.values.some(v=>![0,1,null].includes(v))||r.sourceStatus==='unconfirmed'&&r.values.some(v=>v!==null))return null;
   seen.add(r.code);rows.push({...m.get(r.code),sourceStatus:r.sourceStatus,values:r.values.slice()});
  }
  const observed=rows.some(r=>r.values.some(v=>v!==null));
  if(raw.sourceStatus!==(observed?'partial_observed':'unavailable')||rows.length&&rows.length!==m.size)return null;
  return {sourceStatus:raw.sourceStatus,periods,shops:rows};
 }
 function comparison(x){
  if(x===null)return null;
  if(!obj(x)||!nn(x.baseline)||!nn(x.currentForecast)||!cell(x.changePct)||x.unit!=='rub'||x.forecast!==true||(x.baseline===0?x.changePct!==null:!near(x.changePct,(x.currentForecast/x.baseline-1)*100)))throw Error('comparison');
  return {baseline:x.baseline,currentForecast:x.currentForecast,changePct:x.changePct,unit:'rub',forecast:true};
 }
 function pair(x,unit){
  if(!obj(x)||x.unit!==unit||!nonneg(x.plan)||!nonneg(x.fact)||[x.plan,x.fact].some(v=>v!==null&&(unit==='count'?!count(v):v>100)))throw Error('pair');
  return {plan:x.plan,fact:x.fact,unit};
 }
 function details(raw,m,period,econ){
  if(!obj(raw)||!sourceStatus(raw.sourceStatus)||!Array.isArray(raw.shops)||raw.shops.length>m.size||!obj(raw.comparisonTotals))return null;
  if(raw.asOf!==null&&(!stamp(raw.asOf)||stamp(raw.asOf).slice(0,7)!==period||raw.asOf!==econ?.asOf))return null;
  if(raw.asOf===null&&(raw.shops.length||raw.sourceStatus!=='unavailable'))return null;
  const seen=new Set(),rows=[],econCodes=new Set((econ?.shops||[]).map(x=>x.code));
  for(const r of raw.shops){
   if(!match(m,r,true)||seen.has(r.code)||!econCodes.has(r.code)||!nonneg(r.averagePhonePrice)||!obj(r.credit)||!nonneg(r.credit.plan)||!nonneg(r.credit.fact)||!nonneg(r.credit.completionPct))return null;
   const c=r.credit,expected=c.plan===null||c.fact===null?null:c.plan===0?100:c.fact/c.plan*100;
   if(expected===null?c.completionPct!==null:!near(expected,c.completionPct))return null;
   seen.add(r.code);rows.push({...m.get(r.code),traffic:pair(r.traffic,'count'),conversion:pair(r.conversion,'percent'),averagePhonePrice:r.averagePhonePrice,credit:{plan:c.plan,fact:c.fact,completionPct:c.completionPct},l4l:comparison(r.l4l),m2m:comparison(r.m2m)});
  }
  const comparisonTotals={};
  for(const k of ['l4l','m2m']){
   const total=comparison(raw.comparisonTotals[k]),full=m.size>0&&rows.length===m.size&&rows.every(r=>r[k]&&r[k].baseline>0);
   if(total!==null){
    if(!full||!near(total.baseline,rows.reduce((s,r)=>s+r[k].baseline,0))||!near(total.currentForecast,rows.reduce((s,r)=>s+r[k].currentForecast,0)))return null;
   }
   comparisonTotals[k]=total;
  }
  const observed=rows.some(r=>[r.traffic.plan,r.traffic.fact,r.conversion.plan,r.conversion.fact,r.averagePhonePrice,r.credit.plan,r.credit.fact,r.l4l,r.m2m].some(v=>v!==null));
  if(raw.sourceStatus!==(observed?'partial_observed':'unavailable'))return null;
  return {sourceStatus:raw.sourceStatus,asOf:raw.asOf,shops:rows,comparisonTotals};
 }
 function pulse(raw,e){
  const m=scopeIndex(e);if(!m||e.role!=='ТМ')return fail('invalid_request');
  if(!base(raw,e,'q34-pulse-v1')||raw.incomplete!==true||raw.payrollConfirmed!==false||!Array.isArray(raw.manualSections)||raw.manualSections.length!==manualSections.length||manualSections.some((k,i)=>raw.manualSections[i]!==k))return fail('invalid_response');
  try{
   const inv=inventory(raw.inventory,m);if(!inv)return fail('invalid_response');
   let econ;
   if(obj(raw.economics)&&raw.economics.sourceStatus==='unavailable'&&Array.isArray(raw.economics.shops)&&raw.economics.shops.length===0&&!own(raw.economics,'format'))econ={sourceStatus:'unavailable',shops:[]};
   else{const x=reports.kpi(raw.economics,{period:e.period,salons:e.salons},'eco');if(!x?.data)return fail('invalid_response');econ=x.data;}
   const d=details(raw.economicDetails,m,e.period,econ);if(!d)return fail('invalid_response');
   return partial({period:e.period,inventory:inv,economics:econ,economicDetails:d,manualSections:manualSections.slice(),incomplete:true,payrollConfirmed:false});
  }catch(err){return fail('invalid_response');}
 }
 function cleanFilter(f,e){
 const m=scopeIndex(e);if(!m||!obj(f)||Object.keys(f).some(k=>!['source','codes','from','to','person','quality'].includes(k)))return null;
 const out={};
 for(const k of ['source','quality'])if(own(f,k)){
  if(!(k==='source'?['all','official','manual']:['all','pass','low']).includes(f[k]))return null;out[k]=f[k];
 }
 if(own(f,'codes')){if(!Array.isArray(f.codes)||new Set(f.codes).size!==f.codes.length||f.codes.some(c=>typeof c!=='string'||!m.has(c)))return null;out.codes=f.codes.slice();}
 for(const k of ['from','to'])if(own(f,k)){if(!iso(f[k])||f[k].slice(0,7)!==e.period)return null;out[k]=f[k];}
 if(out.from&&out.to&&out.from>out.to)return null;
 if(own(f,'person')){if(!str(f.person)||f.person.length>160||['СП','ПТТ'].includes(e.role)&&f.person!=='all'&&norm(f.person)!==norm(e.actor))return null;out.person=f.person;}
 return out;
}
 function analytics(raw,e,filter={}){
 const m=scopeIndex(e),f=cleanFilter(filter,e);if(!m||!f)return fail('invalid_request');
 if(!base(raw,e,'q34-vmr-analytics-v1')||raw.incomplete!==true||raw.payrollConfirmed!==false||!sourceStatus(raw.officialStatus)||!sourceStatus(raw.manualStatus))return fail('invalid_response');
 const rf=cleanFilter(raw.filter,e);
 if(!rf||JSON.stringify(rf)!==JSON.stringify(f))return fail('invalid_response');
 const stats=(x,max)=>{
  if(!obj(x)||!count(x.count)||!count(x.passed)||!count(x.below)||x.passed+x.below!==x.count||x.count>20000||(x.count===0?x.average!==null:!nn(x.average)||x.average>max))throw Error('stats');
  if(f.quality==='pass'&&x.below||f.quality==='low'&&x.passed)throw Error('quality');
  if(x.count&&(x.average+1e-8<80*x.passed/x.count||x.average-1e-8>(max*x.passed+80*x.below)/x.count))throw Error('average bounds');
  return {count:x.count,average:x.average,passed:x.passed,below:x.below};
 };
 try{
  const total=stats(raw.total,107),official=stats(raw.official,100),manual=stats(raw.manual,107);
  const sumMatches=a=>['count','passed','below'].every(k=>a.reduce((s,x)=>s+x[k],0)===total[k])&&(!total.count||near(a.reduce((s,x)=>s+x.count*(x.average??0),0)/total.count,total.average));
  if(!sumMatches([official,manual])||f.source==='official'&&manual.count||f.source==='manual'&&official.count||raw.officialStatus==='unavailable'&&official.count||raw.manualStatus==='unavailable'&&manual.count)return fail('invalid_response');
  if(!Array.isArray(raw.shops)||!Array.isArray(raw.days)||raw.days.length>31||!obj(raw.criteria)||Object.keys(raw.criteria).length!==officialKeys.length)return fail('invalid_response');
  const expected=f.codes?.length?f.codes:[...m.keys()],seen=new Set(),shops=[];
  for(const s of raw.shops){if(!match(m,s)||!expected.includes(s.code)||seen.has(s.code))return fail('invalid_response');seen.add(s.code);shops.push({name:s.name,code:s.code,...stats(s,107)});}
  if(seen.size!==expected.length||!sumMatches(shops))return fail('invalid_response');
  const days=[];let last='';
  for(const d of raw.days){if(!iso(d.date)||d.date.slice(0,7)!==e.period||d.date<=last||f.from&&d.date<f.from||f.to&&d.date>f.to)return fail('invalid_response');last=d.date;const s=stats(d,107);if(!s.count)return fail('invalid_response');days.push({date:d.date,...s});}
  if(!sumMatches(days))return fail('invalid_response');
  const criteria={};
  for(const k of officialKeys){const c=raw.criteria[k];if(!obj(c)||!count(c.count)||!count(c.passed)||c.passed>c.count||c.count>total.count||(c.count? !near(c.rate,c.passed/c.count*100):c.rate!==null))return fail('invalid_response');criteria[k]={count:c.count,passed:c.passed,rate:c.rate};}
  return partial({period:e.period,filter:f,total,official,manual,shops,days,criteria,officialStatus:raw.officialStatus,manualStatus:raw.manualStatus,incomplete:true,payrollConfirmed:false,bonusEligible:false});
 }catch(err){return fail('invalid_response');}
}
 const good=r=>r&&['ready','partial'].includes(r.state)&&r.data;
 const safe=r=>fail(['signed_out','scope_changed','forbidden','unavailable','conflict','invalid_request','invalid_response','stale','cleanup_failed','unknown_write'].includes(r?.state)?r.state:'invalid_response');
 const signature=e=>JSON.stringify([e.period,e.role,norm(e.actor),e.salons.map(x=>[x.code,x.name,x.brand]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)]);
 function create(session,clearView){
  if(typeof session?.status!=='function'||typeof session.capture!=='function'||typeof session.matchesActor!=='function'||typeof session.read!=='function'||typeof session.discardScope!=='function'||typeof clearView!=='function')throw new TypeError('Session and synchronous view cleanup required');
  let serial=0;
  async function load(period,kind,filter={}){
   const id=++serial;
   try{const c=clearView();if(c===false||c&&typeof c.then==='function')return fail('cleanup_failed');}catch(e){return fail('cleanup_failed');}
   const status=session.status(),role=status.roleTitle,tm=role==='ТМ';
   if(status.state!=='active')return fail('signed_out');
   if(!roles.includes(role)||status.role!==(['СП','ПТТ'].includes(role)?'seller':'manager')||['team','pulse'].includes(kind)&&!tm)return fail('forbidden');
   if(!periodOK(period))return fail('invalid_request');
   const guard=session.capture(),live=()=>id===serial&&guard();
   const action={team:'q34_team_get',pulse:'q34_pulse_get',official:'q34_vmr_get',manual:'q34_vmr_manual_get',analytics:'q34_vmr_analytics_get'}[kind],scopeAction=tm?'q34_data_get':'q34_personal_get';
   async function read(a,params={}){
    if(!live())return fail('stale');
    let r;try{r=await session.read(a,params,'q34-operational-reader');}catch(e){return fail(live()?'unavailable':'stale');}
    if(id!==serial)return fail('stale');
    if(!good(r))return safe(r);
    return live()?r:fail('stale');
   }
   function scope(r){
    if(!good(r))return r;
    if(!live())return fail('stale');
    const x=tm?reports.tmScope(r.data,period):personal.personal(r.data,period,role,session.matchesActor);
    if(x.state==='scope_changed'||x.data&&tm&&!session.matchesActor(x.data.actor))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
    if(!good(x))return safe(x);
    return {state:'ready',data:{period,role,actor:tm?x.data.actor:x.data.profile.name,salons:tm?x.data.salons:x.data.shops}};
   }
   const before=scope(await read(scopeAction));if(!good(before))return before;
   const validated=kind==='analytics'?cleanFilter(filter,before.data):{};if(!validated)return fail('invalid_request');
   const raw=await read(action,kind==='analytics'?{filter:validated}:{});if(!good(raw))return raw;
   const after=scope(await read(scopeAction));if(!good(after))return after;
   if(!live())return fail('stale');
   if(signature(before.data)!==signature(after.data))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
   const result=kind==='team'?team(raw.data,before.data):kind==='pulse'?pulse(raw.data,before.data):kind==='analytics'?analytics(raw.data,before.data,validated):vmr(raw.data,before.data,kind);
   return live()?result:fail('stale');
  }
  return Object.freeze({team:p=>load(p,'team'),pulse:p=>load(p,'pulse'),official:p=>load(p,'official'),manual:p=>load(p,'manual'),analytics:(p,f={})=>load(p,'analytics',f),cancel:()=>{serial++;}});
 }
 return Object.freeze({team,pulse,vmr,analytics,create});
});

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
 function coach(raw,e){
 const m=scopeIndex(e);if(!m)return fail('invalid_request');
 const seller=['СП','ПТТ'].includes(e.role);
 if(!base(raw,e,'q34-vmr-coach-v1')||raw.incomplete!==true||raw.bonusEligible!==false||typeof raw.truncated!=='boolean'||!Array.isArray(raw.candidates)||raw.candidates.length>20000||!Array.isArray(raw.items)||raw.items.length>100||seller&&raw.candidates.length||raw.truncated&&raw.items.length!==100)return fail('invalid_response');
 const day=d=>iso(d)&&d.slice(0,7)===e.period;
 const criteria=s=>s==='official'?officialKeys.filter(k=>k!=='6.3'&&k!=='12'):s==='manual'?scored:[];
 const score=(n,s)=>nn(n)&&n<=(s==='manual'?107:100)&&['manual','official'].includes(s);
 const row=r=>obj(r)&&m.get(r.code)?.name===r.shop&&str(r.person)&&(!seller||norm(r.person)===norm(e.actor))&&score(r.score,r.source)&&r.score<80;
 const refs=new Set(),ids=new Set(),candidates=[],items=[];
 for(const r of raw.candidates){
  if(!row(r)||typeof r.reviewRef!=='string'||!/^[a-f0-9]{64}$/.test(r.reviewRef)||refs.has(r.reviewRef)||!day(r.date)||!Array.isArray(r.criteria)||!r.criteria.length||new Set(r.criteria).size!==r.criteria.length||r.criteria.some(k=>!criteria(r.source).includes(k)))return fail('invalid_response');
  refs.add(r.reviewRef);candidates.push({reviewRef:r.reviewRef,source:r.source,date:r.date,shop:r.shop,code:r.code,person:r.person,score:r.score,criteria:r.criteria.slice()});
 }
 for(const r of raw.items){
  if(!row(r)||!str(r.id)||ids.has(r.id)||!criteria(r.source).includes(r.criterion)||typeof r.text!=='string'||r.text.length<5||r.text.length>600||!day(r.baseDate)||!day(r.since)||r.since<r.baseDate)return fail('invalid_response');
  let next=null;
  if(r.status==='awaiting_review'){if(r.next!==null)return fail('invalid_response');}
  else{
   const n=r.next;if(!obj(n)||!day(n.date)||n.date<=r.since)return fail('invalid_response');
   if(r.status==='ambiguous'){next={date:n.date};}
   else{
    const answer=n.criterionAnswer;
    if(!score(n.score,n.source)||![0,1,null].includes(answer)||r.status!==(answer===1?'criterion_passed':answer===0?'criterion_failed':'criterion_unknown'))return fail('invalid_response');
    next={date:n.date,source:n.source,score:n.score,criterionAnswer:answer};
   }
  }
  ids.add(r.id);items.push({id:r.id,person:r.person,shop:r.shop,code:r.code,criterion:r.criterion,text:r.text,source:r.source,baseDate:r.baseDate,score:r.score,since:r.since,status:r.status,next});
 }
 return partial({period:e.period,candidates,items,truncated:raw.truncated,incomplete:true,bonusEligible:false,canAssign:false});
}
 function inbox(raw,e){
 const m=scopeIndex(e);if(!m)return fail('invalid_request');
 if(!base(raw,e,'q34-vmr-inbox-v1')||raw.incomplete!==true||raw.bonusEligible!==false||raw.pushDelivered!==false||!sourceStatus(raw.manualStatus)||!sourceStatus(raw.coachingStatus)||typeof raw.truncated!=='boolean'||!Array.isArray(raw.items)||raw.items.length>40||raw.truncated&&raw.items.length!==40)return fail('invalid_response');
 const labels={manual_received:['Ручной замер ВМР','Откройте анкету в разделе ВМР.'],manual_alert:['Ручной замер ВМР: требуется разбор','Откройте раздел ВМР.'],coach_assigned:['Назначена отработка ВМР','Откройте раздел ВМР для просмотра задания.'],manual_digest:['Сводка ручных замеров ВМР',null]};
 const seen=new Set(),items=[];
 let prev=null;
 for(const r of raw.items){
  if(!obj(r)||!own(labels,r.kind)||typeof r.id!=='string'||!/^[a-f0-9]{64}$/.test(r.id)||seen.has(r.id)||!iso(r.day)||r.day.slice(0,7)!==e.period||typeof r.at!=='string'||r.at.slice(0,10)!==r.day||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(r.at)||r.tab!=='vmr'||r.delivery!=='in_app_only'||r.title!==labels[r.kind][0])return fail('invalid_response');
  if(prev&&(r.at>prev.at||r.at===prev.at&&r.id<prev.id))return fail('invalid_response');
  const digest=r.kind==='manual_digest',assigned=r.kind==='coach_assigned';
  if(digest?(!['ТМ','РТТ','УТТ'].includes(e.role)||r.at!==r.day+'T23:59:59'||typeof r.text!=='string'||!/^Замеров за день: [1-9]\d*\. Откройте раздел ВМР\.$/.test(r.text)):r.text!==labels[r.kind][1])return fail('invalid_response');
  if(r.kind==='manual_alert'&&!['РТТ','УТТ'].includes(e.role))return fail('invalid_response');
  if(assigned&&r.at!==r.day+'T00:00:00')return fail('invalid_response');
  if(digest||assigned?r.revision!==null:!count(r.revision)||r.revision<1||r.revision>40)return fail('invalid_response');
  seen.add(r.id);prev=r;items.push({id:r.id,kind:r.kind,day:r.day,at:r.at,revision:r.revision,title:r.title,text:r.text,tab:'vmr',delivery:'in_app_only'});
 }
 return partial({period:e.period,items,truncated:raw.truncated,incomplete:true,manualStatus:raw.manualStatus,coachingStatus:raw.coachingStatus,pushDelivered:false,bonusEligible:false});
}
 function dov(raw,e,code,history=false){
 const m=scopeIndex(e);if(!m||e.role!=='ТМ'||!m.has(code))return fail('invalid_request');
 const pct=x=>x===null||nn(x)&&x<=100;
 if(!obj(raw)||own(raw,'error')||raw.ok!==true||own(raw,'format')||raw.period!==e.period||raw.code!==code||raw.salon!==m.get(code).name||raw.payrollConfirmed!==false||!pct(raw.pct)||!count(raw.revision)||raw.revision>40||raw.revision===0&&raw.pct!==null)return fail('invalid_response');
 const out={period:e.period,code,salon:raw.salon,pct:raw.pct,revision:raw.revision,payrollConfirmed:false,canSave:false};
 if(history){
  if(raw.historyLimit!==40||!Array.isArray(raw.history)||raw.history.length>raw.revision)return fail('invalid_response');
  let prev=null;const rows=[];
  for(const h of raw.history){
   if(!obj(h)||!count(h.revision)||h.revision<1||h.revision>raw.revision||prev&&h.revision<=prev.revision||!pct(h.before)||!pct(h.after)||h.actor!==norm(e.actor)||typeof h.at!=='string'||!num(Date.parse(h.at))||prev&&h.revision===prev.revision+1&&h.before!==prev.after||h.revision===1&&h.before!==null)return fail('invalid_response');
   rows.push({revision:h.revision,before:h.before,after:h.after,at:h.at});prev=h;
  }
  if(prev&&prev.revision===raw.revision&&prev.after!==raw.pct)return fail('invalid_response');
  out.history=rows;out.historyLimit=40;out.historyComplete=rows.length===raw.revision;
 }
 return partial(out);
}
 function rut(raw,e){
 const m=scopeIndex(e);if(!m||!['РТТ','УТТ'].includes(e.role)||m.size<1||m.size>3)return fail('invalid_request');
 if(!obj(raw)||own(raw,'error')||raw.valid!==true||raw.snapshotOnly!==true||raw.provisional!==true||raw.payrollConfirmed!==false||raw.scopePolicy!=='q34-personal-v1'||raw.scenarioComplete!==false||raw.scenarioTotal!==null||!stamp(raw.date)||stamp(raw.date).slice(0,7)!==e.period||!Array.isArray(raw.salons)||raw.salons.length!==m.size||!Array.isArray(raw.blocks)||raw.blocks.length!==5||!obj(raw.base)||!obj(raw.totals)||raw.totals.scenarioTotal!==null||raw.totals.provisional!==true)return fail('invalid_response');
 const seen=new Set(),salons=[];
 for(const s of raw.salons){if(!match(m,s,true)||seen.has(s.code)||s.date!==raw.date)return fail('invalid_response');seen.add(s.code);salons.push({...m.get(s.code),date:s.date});}
 // The server scope is a JSON string containing date and exact salon identities, not an authorization token.
 let scope;
 try{scope=JSON.parse(raw.scope);}catch(err){return fail('invalid_response');}
 if(!Array.isArray(scope)||scope.length!==2||scope[0]!==raw.date||!Array.isArray(scope[1])||scope[1].length!==m.size)return fail('invalid_response');
 const scopeCodes=new Set();
 for(const x of scope[1]){if(!Array.isArray(x)||x.length!==3||!m.has(x[0])||scopeCodes.has(x[0])||m.get(x[0]).name!==x[1]||m.get(x[0]).brand!==x[2])return fail('invalid_response');scopeCodes.add(x[0]);}
 const spec={salary:['Оклад','manual_scenario'],sales:['Личные продажи','manual_scenario'],economic:['Экономический блок','snapshot'],administrative:['Административный блок','manual'],operator:['Операторский блок','snapshot']},blocks=[];
 for(const [id,[label,source]] of Object.entries(spec)){
  const hits=raw.blocks.filter(b=>b?.id===id);if(hits.length!==1)return fail('invalid_response');
  const b=hits[0];if(b.label!==label||b.source!==source||!cell(b.amount)||(['salary','sales','economic','administrative'].includes(id)&&b.amount!==null))return fail('invalid_response');
  blocks.push({id,label,source,amount:b.amount});
 }
 // Initial snapshot has no user-entered grade, hours, sales or administrative amounts.
 const b=raw.base;
 if(['grade','fixed','hours','normHours','salary','sales'].some(k=>b[k]!==null)||![null,'standard','dota1','dota2'].includes(b.category)||![null,9000,12000,15000].includes(b.cap)||b.cap!==({standard:9000,dota1:12000,dota2:15000}[b.category]??null))return fail('invalid_response');
 if(!Array.isArray(raw.adminSchema)||raw.adminSchema.length>40)return fail('invalid_response');
 const adminSchema=[],ids=new Set();
 for(const a of raw.adminSchema){
  if(!obj(a)||!str(a.id)||ids.has(a.id)||!str(a.label)||!salons.some(s=>s.name===a.salon)||!Array.isArray(a.allowed)||a.allowed.length!==2||!a.allowed.every(num)||a.allowed[0]>=a.allowed[1])return fail('invalid_response');
  const s=salons.find(x=>x.name===a.salon),prefixes=['common:'+encodeURIComponent(s.code)+':','salon:'+encodeURIComponent(s.code)+':'+s.brand+':'];
  if(!prefixes.some(x=>a.id.startsWith(x)))return fail('invalid_response');ids.add(a.id);adminSchema.push({id:a.id,label:a.label,salon:a.salon,allowed:a.allowed.slice()});
 }
 return partial({period:e.period,date:raw.date,salons,blocks,base:{grade:null,category:b.category,cap:b.cap,hours:null,normHours:null,salary:null,sales:null},adminSchema,scenarioComplete:false,scenarioTotal:null,payrollConfirmed:false,provisional:true,snapshotOnly:true,detailsPending:true,canCalculateScenario:false});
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
   if(!roles.includes(role)||status.role!==(['СП','ПТТ'].includes(role)?'seller':'manager')||['team','pulse','dov','dovhistory'].includes(kind)&&!tm||kind==='rut'&&!['РТТ','УТТ'].includes(role))return fail('forbidden');
   if(!periodOK(period))return fail('invalid_request');
   const guard=session.capture(),live=()=>id===serial&&guard();
   const action={team:'q34_team_get',pulse:'q34_pulse_get',official:'q34_vmr_get',manual:'q34_vmr_manual_get',analytics:'q34_vmr_analytics_get',coach:'q34_vmr_coach_get',inbox:'q34_vmr_inbox_get',dov:'sp_dov_get',dovhistory:'sp_dov_history',rut:'rut_calculator_get'}[kind],scopeAction=tm?'q34_data_get':'q34_personal_get';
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
   const isDov=['dov','dovhistory'].includes(kind);if(isDov&&!before.data.salons.some(s=>s.code===filter))return fail('invalid_request');
   const raw=await read(action,kind==='analytics'?{filter:validated}:isDov?{period,code:filter}:{});if(!good(raw))return raw;
   const after=scope(await read(scopeAction));if(!good(after))return after;
   if(!live())return fail('stale');
   if(signature(before.data)!==signature(after.data))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
   const result=kind==='team'?team(raw.data,before.data):kind==='pulse'?pulse(raw.data,before.data):kind==='analytics'?analytics(raw.data,before.data,validated):kind==='coach'?coach(raw.data,before.data):kind==='inbox'?inbox(raw.data,before.data):isDov?dov(raw.data,before.data,filter,kind==='dovhistory'):kind==='rut'?rut(raw.data,before.data):vmr(raw.data,before.data,kind);
   return live()?result:fail('stale');
  }
  return Object.freeze({team:p=>load(p,'team'),pulse:p=>load(p,'pulse'),official:p=>load(p,'official'),manual:p=>load(p,'manual'),analytics:(p,f={})=>load(p,'analytics',f),coach:p=>load(p,'coach'),inbox:p=>load(p,'inbox'),dov:(p,c)=>load(p,'dov',c),dovHistory:(p,c)=>load(p,'dovhistory',c),rut:p=>load(p,'rut'),cancel:()=>{serial++;}});
 }
 return Object.freeze({team,pulse,vmr,analytics,coach,inbox,dov,rut,create});
});

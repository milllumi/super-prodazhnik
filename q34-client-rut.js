/* v59d3e: full typed RUT read-only scenario adapter; no payroll write. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-personal.js'));
 else root.Q34ClientRut=factory(root.Q34ClientPersonal);
})(typeof globalThis==='object'?globalThis:this,function factory(personal){
 'use strict';
 const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
 const num=Number.isFinite,nn=x=>num(x)&&x>=0,cell=x=>x===null||num(x),count=x=>Number.isSafeInteger(x)&&x>=0;
 const near=(a,b)=>num(a)&&num(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b)),eq=(a,b)=>a===null?b===null:b!==null&&near(a,b);
 const norm=x=>typeof x==='string'?x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim():'';
 const fail=state=>({state,data:null}),good=r=>r&&['ready','partial'].includes(r.state)&&r.data;
 const safe=r=>fail(['signed_out','scope_changed','forbidden','unavailable','conflict','invalid_request','invalid_response','stale','cleanup_failed','unknown_write'].includes(r?.state)?r.state:'invalid_response');
 const periodOK=p=>typeof p==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p);
 const grades=['3','2','1','Ф','Ф+'],fixedRates={'3':25000,'2':28000,'1':31000,'Ф':34000,'Ф+':37000},caps={standard:9000,dota1:12000,dota2:15000};
 const ecoIds=['phones','creditApps','accserv','insuranceShare','combo'],ecoBudgets={'3':[3000,2500,7000,3500],'2':[5000,2500,7500,4500],'1':[6000,3000,8500,5000],'Ф':[7500,3000,9500,5500],'Ф+':[8500,3500,11000,6500]};
 const common={recommend:3000,card:1000,dov:2000,testing:1000,training:3000};
 const adminSpec={'т2':{photo:[-1000,2000],service:[0,2000],txv:[0,1000],focus:[0,2000]},'мтс':{photo:[-1000,2000],inactive:[0,2000],credit:[0,1000]},'мф':{photo:[-1000,2000],mystery:[0,2000],credit:[0,1000]},'блн':{photo:[0,2000],inactive:[0,2000],credit:[0,1000]}};
 const opSpec={'т2':{digitalSub:'composite',shpd:'units',goldFtp:'composite',mnp:'units',control:'composite'},'мтс':{convergent:'units',progress:'units',super:'units',abonPromo:'composite',mnp:'units'},'мф':{ftp:'units',mnp:'units',abon:'units'},'блн':{hb:'share',revenue:'money',active:'units'}};
 function validDate(v,p){if(typeof v!=='string'||!/^\d{2}\.\d{2}\.\d{4}$/.test(v))return false;const d=v.split('.').reverse().join('-'),t=Date.parse(d+'T00:00:00Z');return num(t)&&new Date(t).toISOString().slice(0,10)===d&&d.slice(0,7)===p;}
 function index(e){if(!obj(e)||!periodOK(e.period)||!['РТТ','УТТ'].includes(e.role)||!str(e.actor)||!Array.isArray(e.salons)||e.salons.length<1||e.salons.length>3)return null;const m=new Map(),names=new Set();for(const s of e.salons){if(!obj(s)||!str(s.code)||!str(s.name)||!own(adminSpec,s.brand)||m.has(s.code)||names.has(norm(s.name)))return null;m.set(s.code,{code:s.code,name:s.name,brand:s.brand});names.add(norm(s.name));}return m;}
 function adminMap(salons,grade,all=false){const map=new Map();for(const s of salons){for(const [k,v] of Object.entries(common))if(k!=='training'||all||grade==='Ф+')map.set('common:'+encodeURIComponent(s.code)+':'+k,{salon:s.name,brand:null,allowed:[0,v/salons.length]});for(const [k,v] of Object.entries(adminSpec[s.brand]))map.set('salon:'+encodeURIComponent(s.code)+':'+s.brand+':'+k,{salon:s.name,brand:s.brand,allowed:v});}return map;}
 function manualInput(input,snapshot){
  if(!obj(input)||Object.keys(input).some(k=>!['grade','hours','normHours','salesGross','admin','intensiveApplicable','intensivePct'].includes(k)))return null;
  const out={date:snapshot.date};
  if(own(input,'grade')){if(![null,...grades].includes(input.grade))return null;out.grade=input.grade;}
  for(const k of ['hours','normHours','salesGross','intensivePct'])if(own(input,k)){const v=input[k];if(v!==null&&(!nn(v)||(k==='normHours'&&v===0)||(k==='intensivePct'&&v>100)))return null;out[k]=v;}
  if(own(input,'intensiveApplicable')){if(![true,false,null].includes(input.intensiveApplicable))return null;out.intensiveApplicable=input.intensiveApplicable;}
  if(own(input,'admin')){if(!obj(input.admin))return null;const map=adminMap(snapshot.salons,out.grade);out.admin={};for(const [k,v] of Object.entries(input.admin)){if(!map.has(k)||v!==null&&!map.get(k).allowed.includes(v))return null;out.admin[k]=v;}}
  return out;
 }
 function project(raw,e,initial=null,input=null){
  const m=index(e);if(!m)return fail('invalid_request');
  const manual=initial?manualInput(input,initial):null;if(initial&&!manual)return fail('invalid_request');
  const grade=manual?.grade??null,bad=()=>{throw Error('invalid DTO');};
  const unique=(rows,key)=>Array.isArray(rows)&&new Set(rows.map(r=>r?.[key])).size===rows.length;
  const sum=rows=>rows.reduce((s,r)=>s+(r.earned??0),0);
  const close=(a,b)=>eq(a,b);
  try{
   if(!obj(raw)||own(raw,'error')||raw.valid!==true||raw.snapshotOnly!==true||raw.provisional!==true||raw.payrollConfirmed!==false||raw.scopePolicy!=='q34-personal-v1'||typeof raw.scenarioComplete!=='boolean'||!cell(raw.scenarioTotal)||raw.scenarioComplete!==(raw.scenarioTotal!==null)||!validDate(raw.date,e.period)||!unique(raw.salons,'code')||raw.salons.length!==m.size||raw.salons.some(s=>m.get(s.code)?.name!==s.name||m.get(s.code)?.brand!==s.brand||s.date!==raw.date))bad();
   const salons=raw.salons.map(s=>({...m.get(s.code),date:s.date}));
   if(typeof raw.scope!=='string'||raw.scope.length>3000)bad();
   const scope=JSON.parse(raw.scope);
   if(!Array.isArray(scope)||scope.length!==2||scope[0]!==raw.date||!Array.isArray(scope[1])||scope[1].length!==m.size||new Set(scope[1].map(x=>x?.[0])).size!==m.size||scope[1].some(x=>!Array.isArray(x)||x.length!==3||!m.has(x[0])||m.get(x[0]).name!==x[1]||m.get(x[0]).brand!==x[2]))bad();
   if(initial&&(initial.scope!==raw.scope||initial.date!==raw.date))return fail('conflict');
   const wc=raw.workedCategory;let workedCategory=null,category=null;
   if(wc!==null){if(!obj(wc)||!salons.some(s=>s.name===wc.salon)||!str(wc.category)||!nn(wc.hours)||wc.hours===0)bad();category=({'стандарт':'standard','дота1':'dota1','дота 1':'dota1','дота2':'dota2','дота 2':'dota2'})[norm(wc.category)];if(!category)bad();workedCategory={salon:wc.salon,category:wc.category,hours:wc.hours};}
   const b=raw.base,fixed=fixedRates[grade]??null,cap=caps[category]??null,hours=manual?.hours??null,normHours=manual?.normHours??null,gross=manual?.salesGross??null;
   const salary=fixed===null||hours===null||normHours===null?null:fixed*hours/normHours,sales=cap===null||gross===null?null:Math.min(gross,cap);
   if(!obj(b)||b.grade!==grade||b.category!==category||b.fixed!==fixed||b.cap!==cap||b.hours!==hours||b.normHours!==normHours||!close(num(salary)?salary:null,b.salary)||!close(sales,b.sales))bad();
   const base={grade,category,fixed,cap,hours,normHours,salary:b.salary,sales:b.sales};
   const ec=raw.economic,budgets=ecoBudgets[grade];
   if(!obj(ec)||ec.grade!==grade||!unique(ec.rows,'id')||ec.rows.length!==5||!cell(ec.creditPct)||![null,.8,1,1.1].includes(ec.creditFactor)||![null,.8,1,1.1].includes(ec.attachFactor))bad();
   const ecoRows=ecoIds.map((id,i)=>{const r=ec.rows.find(x=>x.id===id);if(!r||!str(r.label)||!cell(r.pct)||!cell(r.efficiency)||!cell(r.earned)||r.budget!==(i===4?2000:budgets?.[i]??null)||r.factor!==(i===4?1:i<2?ec.creditFactor:ec.attachFactor)||r.efficiency!==null&&(r.efficiency<0||r.efficiency>1.2))bad();const v=r.budget!==null&&r.efficiency!==null&&(r.factor!==null||r.efficiency===0)?r.efficiency===0?0:r.budget*r.factor*r.efficiency:null;if(!close(v,r.earned))bad();return {id,label:r.label,budget:r.budget,pct:r.pct,factor:r.factor,efficiency:r.efficiency,earned:r.earned};});
   const ecoComplete=ecoRows.every(r=>r.earned!==null),ecoSubtotal=sum(ecoRows);
   if(ec.complete!==ecoComplete||ec.budget!==(budgets?budgets.reduce((s,v)=>s+v,2000):null)||!close(ecoSubtotal,ec.confirmedSubtotal)||!close(ecoComplete?ecoSubtotal:null,ec.earnedBeforeModifiers))bad();
   const economic={grade,budget:ec.budget,creditPct:ec.creditPct,creditFactor:ec.creditFactor,attachFactor:ec.attachFactor,rows:ecoRows,complete:ecoComplete,confirmedSubtotal:ec.confirmedSubtotal,earnedBeforeModifiers:ec.earnedBeforeModifiers};
   const expected=adminMap(salons,grade),all=adminMap(salons,grade,true),a=raw.administrative;
   const adminOK=(r,x)=>x&&str(r.label)&&r.salon===x.salon&&Array.isArray(r.allowed)&&r.allowed.length===2&&r.allowed.every((v,i)=>close(x.allowed[i],v));
   if(!obj(a)||a.grade!==grade||a.source!=='manual'||a.budgetProvisional!==true||!unique(a.rows,'id')||a.rows.length!==expected.size)bad();
   const adminRows=a.rows.map(r=>{const x=expected.get(r.id),earned=manual?.admin?.[r.id]??null;if(!adminOK(r,x)||r.brand!==x.brand||r.source!=='manual'||!close(x.allowed[1],r.budget)||r.earned!==earned)bad();return {id:r.id,label:r.label,salon:r.salon,brand:r.brand,budget:r.budget,allowed:r.allowed.slice(),earned:r.earned,source:'manual'};});
   const adminSum=k=>adminRows.reduce((s,r)=>s+Math.round((r[k]??0)*m.size),0)/m.size,adminComplete=grade!==null&&adminRows.every(r=>r.earned!==null);
   if(a.complete!==adminComplete||!close(grade===null?null:adminSum('budget'),a.budget)||!close(adminSum('earned'),a.confirmedSubtotal)||!close(adminComplete?adminSum('earned'):null,a.earnedBeforeModifiers))bad();
   const administrative={grade,budget:a.budget,rows:adminRows,complete:adminComplete,confirmedSubtotal:a.confirmedSubtotal,earnedBeforeModifiers:a.earnedBeforeModifiers,budgetProvisional:true,source:'manual'};
   let adminSchema;if(initial){if(own(raw,'adminSchema'))bad();adminSchema=initial.adminSchema;}else{if(!unique(raw.adminSchema,'id')||raw.adminSchema.length!==all.size)bad();adminSchema=raw.adminSchema.map(r=>{if(!adminOK(r,all.get(r.id)))bad();return {id:r.id,label:r.label,salon:r.salon,allowed:r.allowed.slice()};});}
   const opMap=new Map();for(const s of salons)for(const [key,kind] of Object.entries(opSpec[s.brand]))opMap.set('salon:'+encodeURIComponent(s.code)+':'+s.brand+':'+key,{...s,key,kind});
   const o=raw.operator;if(!obj(o)||!unique(o.rows,'id')||o.rows.length!==opMap.size||o.budgetProvisional!==false)bad();
   const opRows=o.rows.map(r=>{const x=opMap.get(r.id);if(!x||r.code!==x.code||r.salon!==x.name||r.brand!==x.brand||r.key!==x.key||r.kind!==x.kind||!str(r.label)||!cell(r.pct)||![true,false,null].includes(r.closed)||(r.pct===null?r.closed!==null:r.closed!==(r.kind==='share'?r.pct>25:r.pct>=100)))bad();return {id:r.id,key:r.key,code:r.code,salon:r.salon,brand:r.brand,label:r.label,kind:r.kind,pct:r.pct,closed:r.closed};});
   const total=opRows.length,done=opRows.filter(r=>r.closed===true).length,unknown=opRows.filter(r=>r.closed===null).length,opComplete=unknown===0,tier=n=>10*n>=9*total?1:10*n>=8*total?.8:10*n>=6*total?.5:10*n>=4*total?.2:0,budget=({1:15000,2:18000,3:21000})[m.size];
   const operator={budget,budgetProvisional:false,rows:opRows,total,done,unknown,complete:opComplete,tier:opComplete?tier(done):null,pct:opComplete?done/total*100:null,pctLow:done/total*100,pctHigh:(done+unknown)/total*100,earnedLow:budget*tier(done),earnedHigh:budget*tier(done+unknown),earnedBeforeModifiers:opComplete?budget*tier(done):null};
   for(const k of ['budget','total','done','unknown','tier','pct','pctLow','pctHigh','earnedLow','earnedHigh','earnedBeforeModifiers'])if(!close(operator[k],o[k]))bad();if(o.complete!==opComplete)bad();
   const c=raw.blacklist,expectedCs=new Map();
   for(const s of salons){for(const [k,allowed] of Object.entries({sim:[-.15/m.size,-.10/m.size,0],dec1:[-.025/m.size,0],dec2:[-.025/m.size,0],vmr:[-.10/m.size,0],key:[-.10/m.size,0],...(s.brand==='т2'?{q2m:[-.05/m.size,0]}:{})}))expectedCs.set(s.code+':'+k,{code:s.code,allowed});}
   for(const [k,allowed] of Object.entries({extra:[-.025,0],sim110:[0,.05],quality4m:[0,.05],vmr90:[0,.05]}))expectedCs.set(k,{code:null,allowed});
   if(!obj(c)||!unique(c.rows,'id')||c.rows.length!==expectedCs.size||c.coefficientProvisional!==true)bad();
   const csRows=c.rows.map(r=>{const x=expectedCs.get(r.id);if(!x||r.code!==x.code||!str(r.label)||!cell(r.delta)||r.delta!==null&&!x.allowed.some(v=>near(v,r.delta))||!near(r.min,r.delta??Math.min(...x.allowed))||!near(r.max,r.delta??Math.max(...x.allowed)))bad();return {id:r.id,label:r.label,code:r.code,delta:r.delta,min:r.min,max:r.max};});
   const complete=csRows.every(r=>r.delta!==null),csSum=k=>Math.round((1+csRows.reduce((s,r)=>s+r[k],0))*1e12)/1e12,clamp=x=>Math.min(1.15,Math.max(.575,x));
   const blacklist={rows:csRows,complete,coefficientProvisional:true,raw:complete?csSum('delta'):null,coefficient:complete?clamp(csSum('delta')):null,rawLow:csSum('min'),rawHigh:csSum('max'),low:clamp(csSum('min')),high:clamp(csSum('max'))};
   if(c.complete!==complete||['raw','coefficient','rawLow','rawHigh','low','high'].some(k=>!close(blacklist[k],c[k])))bad();
   const blockSpec=[['salary','Оклад','manual_scenario',base.salary],['sales','Личные продажи','manual_scenario',base.sales],['economic','Экономический блок','snapshot',economic.earnedBeforeModifiers],['administrative','Административный блок','manual',administrative.earnedBeforeModifiers],['operator','Операторский блок','snapshot',operator.earnedBeforeModifiers]];
   if(!unique(raw.blocks,'id')||raw.blocks.length!==5)bad();
   const blocks=blockSpec.map(([id,label,source,amount])=>{const x=raw.blocks.find(r=>r.id===id);if(!x||x.label!==label||x.source!==source||!close(amount,x.amount))bad();return {id,label,source,amount:x.amount};});
   const amounts=blocks.slice(2).map(r=>r.amount),rawBonus=amounts.every(num)?amounts.reduce((s,v)=>s+v,0):null,bonus=rawBonus===null?null:Math.max(0,rawBonus),intensive=manual?.intensiveApplicable===false?1:manual?.intensiveApplicable===true&&nn(manual.intensivePct)?manual.intensivePct<80?.8:1:null,chs=blacklist.coefficient,adjusted=bonus===null||chs===null||intensive===null?null:bonus*chs*intensive,final=base.salary===null||base.sales===null||adjusted===null?null:base.salary+base.sales+adjusted;
   const totals={salary:base.salary,sales:base.sales,rawBonusBeforeFloor:rawBonus,bonusBeforeModifiers:bonus,chs,intensive,bonusAfterModifiers:adjusted,scenarioTotal:final};
   if(!obj(raw.totals)||raw.totals.provisional!==true||Object.keys(totals).some(k=>!close(totals[k],raw.totals[k]))||!close(final,raw.scenarioTotal))bad();
   // Verify snapshot facts and source-derived blocks still match the initial read.
   if(initial){
    const observations=x=>JSON.stringify([x.workedCategory,x.economic.creditPct,x.economic.creditFactor,x.economic.attachFactor,x.economic.rows.map(r=>[r.id,r.pct,r.factor,r.efficiency]),x.operator,x.blacklist]);
    if(observations(initial)!==observations({workedCategory,economic,operator,blacklist}))return fail('conflict');
   }
   return {state:'partial',data:{period:e.period,date:raw.date,scope:raw.scope,salons,workedCategory,base,blocks,economic,administrative,operator,blacklist,totals:{...totals,provisional:true},adminSchema,scenarioComplete:raw.scenarioComplete,scenarioTotal:raw.scenarioTotal,payrollConfirmed:false,provisional:true,snapshotOnly:true,detailsPending:false,canCalculateScenario:true,productionReady:false}};
  }catch(err){return fail('invalid_response');}
 }
 function create(session,clearView){
  if(typeof session?.status!=='function'||typeof session.capture!=='function'||typeof session.matchesActor!=='function'||typeof session.read!=='function'||typeof session.discardScope!=='function'||typeof clearView!=='function')throw new TypeError('Session and synchronous purge required');
  let serial=0;
  async function load(period,input,scenario){
   const id=++serial;
   try{const c=clearView();if(c===false||c&&typeof c.then==='function')return fail('cleanup_failed');}catch(e){return fail('cleanup_failed');}
   const status=session.status();if(status.state!=='active')return fail('signed_out');if(status.role!=='manager'||!['РТТ','УТТ'].includes(status.roleTitle))return fail('forbidden');if(!periodOK(period))return fail('invalid_request');
   // Copy only serializable explicit manual values before any await. Validate against fresh schema later.
   let copy;try{if(scenario){if(!obj(input))return fail('invalid_request');copy=structuredClone(input);}}catch(e){return fail('invalid_request');}
   const guard=session.capture(),live=()=>id===serial&&guard();
   async function read(a,params={}){if(!live())return fail('stale');let r;try{r=await session.read(a,params,'q34-rut-reader');}catch(e){return fail(live()?'unavailable':'stale');}if(id!==serial)return fail('stale');return !good(r)?safe(r):live()?r:fail('stale');}
   function scope(r){if(!good(r))return r;if(!live())return fail('stale');const x=personal.personal(r.data,period,status.roleTitle,session.matchesActor);if(x.state==='scope_changed')return fail(session.discardScope()?'scope_changed':'cleanup_failed');if(!good(x))return safe(x);return {state:'ready',data:{period,role:status.roleTitle,actor:x.data.profile.name,salons:x.data.shops}};}
   const before=scope(await read('q34_personal_get'));if(!good(before))return before;
   const first=await read('rut_calculator_get');if(!good(first))return first;
   const initial=project(first.data,before.data);if(!good(initial))return initial;
   let result=initial;
   if(scenario){const manual=manualInput(copy,initial.data);if(!manual)return fail('invalid_request');const raw=await read('rut_calculator_scenario',{scope:initial.data.scope,scenario:manual});if(!good(raw))return raw;result=project(raw.data,before.data,initial.data,copy);}
   const after=scope(await read('q34_personal_get'));if(!good(after))return after;if(!live())return fail('stale');
   const sig=e=>JSON.stringify([e.period,e.role,norm(e.actor),e.salons.map(s=>[s.code,s.name,s.brand]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)]);
   if(sig(before.data)!==sig(after.data))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
   return result;
  }
  return Object.freeze({snapshot:p=>load(p,null,false),scenario:(p,input)=>load(p,input,true),cancel:()=>{serial++;}});
 }
 return Object.freeze({project,manualInput,create});
});

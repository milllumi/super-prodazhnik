'use strict';
const {analytics,weeks}=require('./management-analytics-b6a.cjs'),{fixture}=require('./management-trend-b4a.test.cjs');
const ids=['phones','acc','serv','sim','ins'],rub=['phones','acc','serv','ins'],clone=x=>JSON.parse(JSON.stringify(x));
const sum=a=>a.length?a.reduce((s,x)=>s+x,0):null,near=(a,b)=>a===b||Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-8*Math.max(1,Math.abs(a),Math.abs(b));
function run(legacyWeeks){
 let assertions=0,cases=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(assertions+1)+': '+label);assertions++;};
 for(let dim=28;dim<=31;dim++)ck(JSON.stringify(weeks(dim))===JSON.stringify(legacyWeeks(dim)),'legacy week partition');
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,n),s={period:f.scope.period,role,shops:f.scope.shops,canPace:true,canPlan:true,canRisk:true,canStaff:true,canSim:true};
 for(const selection of [null,...s.shops.map(x=>x.code)])for(const metric of ['turn',...ids])for(const canPlan of [true,false])for(const canRisk of [true,false]){
 const scope={...s,canPlan,canRisk},q={selection,metric,week:null,riskState:'all'},v=analytics(f.snapshot,scope,q);cases++;
 ck(v&&v.format==='management-analytics-audit-v1'&&v.auditOnly&&!v.sourceComplete&&!v.servingReady&&!v.payrollConfirmed&&!v.productionReady,'gates');
 const shops=f.snapshot.shops.filter(x=>selection===null||x.shop.code===selection),keys=metric==='turn'?rub:[metric],cells=shops.flatMap(x=>keys.map(k=>x.directions[k])),monthly=canPlan?sum(cells.map(x=>x.monthly)):null;
 ck(v.unit===(metric==='sim'?'count':'rub')&&v.filters.length===n,'scope units');
 const p=v.pace;ck(p.monthly===monthly&&near(p.linearReference,monthly===null?null:monthly*10/31),'linear');
 ck(p.weightedFraction===(canPlan?f.snapshot.calendar.goalsCumulative[9]:null)&&near(p.weightedReference,monthly===null?null:monthly*f.snapshot.calendar.goalsCumulative[9]),'separate weighted');
 let all=[],count=0;
 for(let i=0;i<31;i++){
 const vals=i<10?cells.map(x=>x.days[i].value).filter(Number.isFinite):[],z=p.daily[i];all.push(...vals);count+=vals.length;
 ck(z.observed===sum(vals),'daily independent');ck(z.known===(i<10?vals.length:null)&&z.expected===(i<10?cells.length:null)&&z.unknown===(i<10?cells.length-vals.length:null),'daily coverage');
 ck(z.fact===null&&!z.complete&&near(z.calendarReference,monthly===null?null:monthly*(i+1)/31),'no final daily');
 }
 ck(p.observedSubtotal===sum(all)&&p.known===count&&p.expected===cells.length*10&&p.unknown===p.expected-count,'total coverage');
 ck(p.fact===null&&p.pct===null&&p.forecast===null&&p.weightedForecast===null&&!p.complete,'forecast withheld');
 ck(p.selectedWeek===1&&p.weeks.length===5,'default week');
 for(const [i,[a,b]] of legacyWeeks(31).entries()){
 const w=p.weeks[i],end=Math.min(b,10),started=a<=10,vals=started?cells.flatMap(x=>x.days.slice(a-1,end).map(d=>d.value)).filter(Number.isFinite):[],cum=started?cells.flatMap(x=>x.days.slice(0,end).map(d=>d.value)).filter(Number.isFinite):[];
 ck(w.start===a&&w.end===b&&w.started===started&&w.finished===(b<=10)&&w.observedThrough===(started?end:null),'weekly bounds');
 ck(w.observed===sum(vals)&&w.observedCumulative===sum(cum),'weekly signed observed');
 ck(w.known===(started?vals.length:null)&&w.expected===(started?(end-a+1)*cells.length:null)&&w.cumulativeKnown===(started?cum.length:null)&&w.cumulativeExpected===(started?end*cells.length:null),'weekly coverage');
 ck(near(w.periodReference,monthly===null?null:monthly*(b-a+1)/31)&&near(w.endReference,monthly===null?null:monthly*b/31)&&near(w.elapsedReference,monthly===null||!started?null:monthly*end/31),'calendar references');
 ck(w.fact===null&&w.pct===null&&w.forecast===null&&!w.complete,'no weekly forecast');
 }
 if(canRisk){
 ck(v.risk.rows.length===shops.length*5&&v.risk.counts.none===shops.length*5&&v.risk.counts.below===0&&v.risk.counts.ok===0,'unknown risk count');
 for(const r of v.risk.rows){
 const x=shops.find(z=>z.shop.code===r.shop.code).directions[r.metric];
 ck(r.observedSubtotal===x.observedSubtotal&&r.known===x.observedDays&&r.unknown===10-x.observedDays,'risk source parity');
 ck(r.monthly===(canPlan?x.monthly:null)&&r.planState===(canPlan?x.planState:null),'plan redaction');
 ck(r.state==='none'&&r.recommendation==='verify_source'&&['fact','pct','forecast','gap','pace','need'].every(k=>r[k]===null),'no unconfirmed risk');
 ck(r.issues.includes('source_incomplete')&&r.issues.includes('missing_observations')===(x.observedDays<10),'diagnostic reasons');
 ck(Object.values(r.comparison).reduce((a,b)=>a+b,0)===10,'reconciliation counters');
 }
 for(const riskState of ['none','below','ok']){const a=analytics(f.snapshot,scope,{...q,riskState});ck(a.risk.rows.length===(riskState==='none'?shops.length*5:0)&&a.risk.counts.none===shops.length*5,'risk filter');}
 }else ck(v.risk===null,'risk permission');
 ck(v.staff.state==='source_unverified'&&v.sim.state==='source_unverified','no fabricated staff/SIM');
 const selected=analytics(f.snapshot,scope,{...q,week:4});ck(selected.pace.selectedWeek===4&&selected.pace.weeks[4].observed===null,'future week selection');
 }
 const q={selection:null,metric:'phones',week:null,riskState:'all'};
 ck(analytics(f.snapshot,{...s,canPace:false},q)===null,'denied pace');
 const a=analytics(f.snapshot,{...s,canStaff:false,canSim:false},q);ck(a.staff===null&&a.sim===null,'secondary permissions');
 for(const bad of [{...q,selection:'foreign'},{...q,metric:'all'},{...q,week:5},{...q,riskState:'bad'}])ck(analytics(f.snapshot,s,bad)===null,'bad filter');
 }
 const f=fixture('ТМ',11),s={period:f.scope.period,role:f.scope.role,shops:f.scope.shops,canPace:true,canRisk:true,canPlan:true,canStaff:false,canSim:false},q={selection:null,metric:'phones',week:null,riskState:'all'};
 for(const mutate of [x=>x.sourceComplete=true,x=>x.servingReady=true,x=>x.shops.pop(),x=>x.shops[0].directions.phones.fact=0,x=>x.calendar.goalsCumulative[9]=NaN]){const x=clone(f.snapshot);mutate(x);ck(analytics(x,s,q)===null,'invalid snapshot');}
 const full=clone(f.snapshot);for(const sh of full.shops)for(const x of Object.values(sh.directions)){x.days=x.days.map((d,i)=>({day:i+1,value:0,observation:'observed_raw',comparison:'matched'}));x.observedDays=10;x.observedSubtotal=0;}
 const v=analytics(full,s,q);ck(v.pace.known===110&&v.pace.observedSubtotal===0&&v.pace.forecast===null&&v.risk.rows.every(x=>x.state==='none'),'full numeric coverage not complete');
 const missing=clone(f.snapshot);missing.shops[0].directions.phones.monthly=null;missing.shops[0].directions.phones.planState='conflict';missing.calendar.goalsCumulative[9]=null;
 const m=analytics(missing,s,q);ck(m.pace.monthly===null&&m.pace.linearReference===null&&m.pace.weightedReference===null,'partial plan');
 ck(m.risk.rows.find(x=>x.shop.code==='S0'&&x.metric==='phones').issues.includes('plan_unconfirmed'),'plan diagnostic');
 ck(m.risk.rows.every(x=>x.issues.includes('weight_missing')),'weight diagnostic');
 const zero=clone(f.snapshot);zero.calendar.goalsCumulative[9]=0;const z=analytics(zero,s,{...q,selection:'S0'});ck(z.pace.weightedReference===0&&z.pace.forecast===null&&z.risk.rows.every(x=>x.issues.includes('weight_zero')),'zero fraction not forecast');
 const discrepancy=clone(f.snapshot),cell=discrepancy.shops[0].directions.phones;
 cell.days[0].comparison='different';cell.days[2].comparison='pivot_only';
 const r=analytics(discrepancy,s,{...q,selection:'S0'}).risk.rows.find(x=>x.metric==='phones');
 ck(r.comparison.different===1&&r.comparison.pivot_only===1,'source discrepancy counts');
 ck(r.issues.includes('source_disagreement')&&r.issues.includes('unpaired_source'),'source discrepancy diagnostic');
 const restricted=analytics(missing,{...s,canPlan:false},q);
 ck(restricted.risk.rows.every(x=>x.monthly===null&&x.planState===null&&!x.issues.some(k=>['plan_unconfirmed','zero_plan','weight_missing','weight_zero'].includes(k))),'plan diagnostic redacted');
 ck(restricted.pace.daily.every(x=>x.calendarReference===null)&&restricted.pace.weeks.every(x=>x.periodReference===null&&x.endReference===null&&x.elapsedReference===null),'plan series redacted');
 return {assertions,cases};
}
module.exports={run};
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path'),html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8'),start=html.indexOf('function anWeeks(dim)'),end=html.indexOf('\nfunction anPace(',start);
 if(start<0||end<0)throw Error('legacy anWeeks missing');
 console.log(run(Function(html.slice(start,end)+'\nreturn anWeeks;')()));
}

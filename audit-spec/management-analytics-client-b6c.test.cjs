'use strict';
const client=require('./management-analytics-client-b6c.cjs'),{analytics}=require('./management-analytics-b6a.cjs'),{fixture}=require('./management-trend-b4a.test.cjs');
function run(client,analytics,fixture){
 let checks=0,cases=0;const ck=(x,msg)=>{checks++;if(!x)throw Error(checks+' '+msg);},clone=x=>JSON.parse(JSON.stringify(x));
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,n);for(const selection of [null,...f.scope.shops.map(x=>x.code)])for(const metric of ['turn','phones','acc','serv','sim','ins'])for(const canPlan of [true,false])for(const canRisk of [true,false])for(const secondary of [true,false]){
 const source={period:f.scope.period,role,shops:f.scope.shops,canPace:true,canPlan,canRisk,canStaff:secondary,canSim:secondary},s={...source,asOf:f.snapshot.asOf},q={selection,metric,week:null,riskState:'all'},v=analytics(f.snapshot,source,q);cases++;
 ck(!!v,'producer');const read=client.read(v,s,q);ck(!!read,'valid DTO');ck(JSON.stringify(read)===JSON.stringify(v)&&read!==v,'clone');const p=client.presentation(v,s,q);ck(!!p,'presentation');ck(p.chart.series.length===1,'daily only chart');ck(p.chart.series[0].values.every((x,i)=>x===v.pace.daily[i].observed),'chart parity');ck(p.chart.series[0].values.slice(10).every(x=>x===null),'future gaps');ck(p.chart.series[0].values[2]===null,'missing gap');ck(p.selectedWeek.index===1,'week');ck(p.pace.fact===null&&p.pace.forecast===null,'no fact');ck(p.staff===null===!secondary&&p.sim===null===!secondary,'secondary rights');
 for(const riskState of ['none','below','ok']){const qq={...q,riskState};ck(!!client.read(analytics(f.snapshot,source,qq),s,qq),'risk filter');}
 const qq={...q,week:4};ck(client.presentation(analytics(f.snapshot,source,qq),s,qq)?.selectedWeek?.observed===null,'future week');
 for(const mutate of [x=>x.servingReady=true,x=>x.asOf='11.12.2026',x=>x.filters.push({name:'foreign',code:'X',brand:'x'}),x=>x.pace.daily[0].fact=0,x=>x.pace.daily[10].observed=0,x=>x.pace.daily[0].known=999,x=>x.pace.observedSubtotal=999999,x=>x.pace.weeks[0].observed=99999,x=>x.pace.forecast=1,x=>x.pace.daily[0].rawRows=[],x=>delete x.pace.daily[1],x=>x.pace.monthly=-1,x=>x.staff={state:'source_unverified',rows:[{name:'foreign'}],total:null}]){const bad=clone(v);mutate(bad);ck(client.read(bad,s,q)===null,'reject tampered');}
 if(canRisk){for(const mutate of [x=>x.risk.rows[0].state='ok',x=>x.risk.rows[0].shop.code='X',x=>x.risk.rows[0].issues.push('invented'),x=>x.risk.rows[0].forecast=100,x=>x.risk.rows[0].comparison.matched=99,x=>x.risk.rows.push(x.risk.rows[0]),x=>x.risk.rows[0].planState='fake']){const bad=clone(v);mutate(bad);ck(client.read(bad,s,q)===null,'risk tamper');}}
 if(!canPlan){const bad=clone(v);bad.pace.monthly=1;ck(client.read(bad,s,q)===null,'plan leak');}
 ck(client.read(v,{...s,canPace:false},q)===null,'denied');ck(client.read(v,{...s,asOf:'11.12.2026'},q)===null,'stale');ck(client.read(v,s,{...q,selection:'X'})===null,'foreign selection');
 }
 }
 const f=fixture('ТМ',11),source={period:f.scope.period,role:f.scope.role,shops:f.scope.shops,canPace:true,canPlan:true,canRisk:true,canStaff:false,canSim:false},s={...source,asOf:f.snapshot.asOf},q={selection:null,metric:'phones',week:null,riskState:'all'};
 for(const state of ['unconfirmed','conflict']){const snap=clone(f.snapshot);snap.shops[0].directions.phones.monthly=null;snap.shops[0].directions.phones.planState=state;const v=analytics(snap,source,q);ck(!!client.read(v,s,q),'missing plan');}
 return {checks,cases};
}
console.log(run(client,analytics,fixture));

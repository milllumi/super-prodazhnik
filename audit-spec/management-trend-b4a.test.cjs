'use strict';
const {trend}=require('./management-trend-b4a.cjs'),{month}=require('./management-month-b2a.cjs'),charts=require('../q34-preview-charts.js');
const ids=['phones','acc','serv','sim','ins'],clone=x=>JSON.parse(JSON.stringify(x));
function fixture(role,n){
 const shops=Array.from({length:n},(_,i)=>({name:'Демо '+i,code:'S'+i,brand:'т2'})),scope={period:'2026-12',role,shops,canResults:true,canPlan:true};
 const snapshot={format:'management-snapshot-audit-v1',period:scope.period,asOf:'10.12.2026',day:10,role,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:Array.from({length:31},(_,i)=>i===30?null:(i+1)/31),conversionDaily:Array(31).fill(.03)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map((k,j)=>{
 const values=Array.from({length:10},(_,d)=>d===2||d===9?null:(i+d+j)%4===0?0:(i+d+j)%3===0?-5:(i+d+j)%5===0?null:i+d+j+1),known=values.filter(x=>x!==null);
 return [k,{unit:k==='sim'?'count':'rub',monthly:i===0?0:100+i,planState:'matched',days:values.map((v,d)=>({day:d+1,value:v,observation:v===null?'unknown':'observed_raw',comparison:v===null?'both_absent':'raw_only'})),observedDays:known.length,observedSubtotal:known.length?known.reduce((a,b)=>a+b,0):null,fact:null,pct:null,forecast:null,complete:false}];}))}))};
 return {scope,snapshot};
}
function run(){
 let n=0,cases=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 for(const [role,count] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,count);
 for(const selection of [null,...f.scope.shops.map(s=>s.code)])for(const metric of ids)for(const mode of ['daily','cumulative'])for(const canPlan of [true,false]){
 const q={selection,metric,mode},scope={...f.scope,canPlan},v=trend(f.snapshot,scope,q);cases++;
 ck(v&&v.points.length===31,'31 calendar points');ck(v.filters.length===count+1,'full scope filter');
 ck(v.chart.defaultIndex===9&&v.chart.labels.length===31,'source date');ck(v.chart.series.length===(mode==='cumulative'&&canPlan?2:1),'plan permission');ck(v.unit===(metric==='sim'?'шт.':'₽'),'unit');
 const rows=f.snapshot.shops.filter(s=>selection===null||s.shop.code===selection),a=rows.map(s=>s.directions[metric]);
 let cumulative=0,known=0;for(let i=0;i<31;i++){
 const p=v.points[i],past=i<10,d=past?a.map(r=>r.days[i].value).filter(x=>x!==null):[];
 const s=d.length?d.reduce((x,y)=>x+y,0):null;if(d.length){known+=d.length;cumulative+=s;}
 const expectedTarget=canPlan&&i!==30?a.reduce((x,r)=>x+(metric==='sim'?Math.ceil(r.monthly*((i+1)/31)):r.monthly*((i+1)/31)),0):null;
 ck(p.observedDaily===s,'daily raw');ck(p.observedCumulative===(past&&known?cumulative:null),'running partial');ck(p.plottedCumulative===(d.length?cumulative:null),'no plot through gaps');
 ck(p.known===(past?d.length:null)&&p.expected===(past?a.length:null)&&p.unknown===(past?a.length-d.length:null),'coverage');
 ck(p.cumulativeKnown===(past?known:null)&&p.cumulativeExpected===(past?a.length*(i+1):null),'cumulative coverage');
 ck(p.calendarTarget===expectedTarget,'calendar target');ck(p.fact===null&&p.pct===null&&p.forecast===null&&!p.complete,'no final fact');
 ck(v.chart.series.at(-1).values[i]===(mode==='daily'?s:p.plottedCumulative),'same chart data');
 }
 const m=month(f.snapshot,{period:scope.period,role,shops:scope.shops},selection);
 ck(v.selectedObservedSubtotal===m.selectedTotals[metric].observedSubtotal&&v.scopeObservedSubtotal===m.scopeTotals[metric].observedSubtotal,'month parity');
 const g=charts.geometry(v.chart);ck(!!g,'actual geometry');const o=g.series.at(-1);ck(o.points[2]===null&&o.points[9]===null&&o.points.slice(10).every(x=>x===null),'no missing/future plot');ck(o.paths.every(p=>!p.includes('NaN')),'finite geometry');
 ck(!v.servingReady&&!v.sourceComplete&&!v.productionReady&&!v.payrollConfirmed,'audit gates');
 }
 }
 const f=fixture('ТМ',11),q={selection:null,metric:'phones',mode:'cumulative'};
 ck(trend(f.snapshot,{...f.scope,canResults:false},q)===null,'denied result');
 ck(trend(f.snapshot,f.scope,{...q,selection:'foreign'})===null,'foreign');
 ck(trend(f.snapshot,f.scope,{...q,metric:'all'})===null,'no mixed metric');
 ck(trend(f.snapshot,f.scope,{...q,mode:'fact'})===null,'bad mode');
 for(const mutate of [s=>s.servingReady=true,s=>s.shops.pop(),s=>s.shops[0].directions.phones.days[0].value=NaN,s=>s.shops[0].directions.phones.fact=0,s=>s.shops[0].directions.phones.observedSubtotal=999,s=>s.shops[0].shop.code='foreign']){
 const x=clone(f.snapshot);mutate(x);ck(trend(x,f.scope,q)===null,'invalid snapshot');
 }
 const missing=clone(f.snapshot);missing.shops[0].directions.phones.monthly=null;missing.shops[0].directions.phones.planState='conflict';
 ck(trend(missing,f.scope,q).points.every(p=>p.calendarTarget===null),'no partial target portrayed as complete');
 const zero=trend(f.snapshot,f.scope,{...q,selection:'S0'});ck(zero.points[0].observedDaily===0&&zero.points[0].calendarTarget===0,'real zeros');
 return {assertions:n,cases};
}
module.exports={run,fixture};
if(require.main===module)console.log(run());

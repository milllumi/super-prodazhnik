'use strict';
const {build}=require('./management-summary-p2.cjs');
function run(){
 let checks=0,cases=0;const ck=(x,m)=>{checks++;if(!x)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),clone=x=>JSON.parse(JSON.stringify(x));
 const dirs=["sim","phones","acc","serv","ins"];
 function fixture(n,cutoff,mode,horizon,cumulative){
  const shops=Array.from({length:n},(_,i)=>({code:"S"+i,label:"Демо "+i})),scope={role:"TM",period:"2026-12",asOf:"2026-12-31",cutoff,shops,canPlan:true};
  const packet={period:scope.period,cutoff,horizon,cumulative,sourceComplete:false,rows:shops.map((s,j)=>({code:s.code,directions:Object.fromEntries(dirs.map((k,d)=>[k,{monthly:mode==="zero"?0:mode==="unknown"&&j===0?null:100+j+d,baseDay:mode==="unknown"&&j===0?null:10+j,daily:Array.from({length:cutoff},(_,i)=>mode==="unknown"||mode==="partial"&&(i+j)%3===1?null:mode==="zero"?0:i%3===0?-2:6+d)}]))}))};
  return {scope,packet};
 }
 for(const n of [1,2,11])for(const cutoff of [0,1,10,31])for(const mode of ["full","zero","unknown","partial"])for(const horizon of [null,1,4,31])for(const cum of [null,0,.4,1]){
  const {scope,packet}=fixture(n,cutoff,mode,horizon,cum),before=JSON.stringify([scope,packet]);
  for(const sel of ["all",scope.shops[0].code]){
   const out=build(scope,packet,sel);cases++;ck(!!out,"valid");ck(out.auditOnly&&!out.servingReady&&!out.sourceComplete&&!out.productionReady&&!out.payrollConfirmed,"gates");eq(out.rows.map(r=>r.code),sel==="all"?scope.shops.map(s=>s.code):[sel],"selection");
   const compare=(v,rs,k)=>{const a=rs.map(r=>r.directions[k]),values=a.flatMap(r=>r.daily).filter(x=>x!==null),sum=xs=>xs.reduce((x,y)=>x+y,0),m=a.every(r=>r.monthly!==null)?sum(a.map(r=>r.monthly)):null,b=a.every(r=>r.baseDay!==null)?sum(a.map(r=>r.baseDay)):null,f=values.length?sum(values):null,e=rs.length*cutoff,full=e>0&&values.length===e,should=m===null||cum===null?null:k==="sim"?Math.ceil(m*cum-1e-9):Math.round(m*cum),gap=full&&should!==null?should-f:null;
    eq([v.monthly,v.baseDay,v.observedSubtotal,v.observed,v.expected,v.should,v.gap,v.adjusted,v.forecast],[m,b,f,values.length,e,should,gap,b!==null&&gap!==null&&horizon!==null?b+Math.max(0,gap)/horizon:null,full&&m*cum>0?f/(m*cum):null],"legacy conditional calculation");ck(v.confirmedFact===null&&v.confirmedForecast===null&&!v.complete,"not certified");ck(v.unit===(k==="sim"?"count":"rub"),"units");};
   for(const r of out.rows)for(const k of dirs)compare(r.directions[k],packet.rows.filter(x=>x.code===r.code),k);
   for(const k of dirs)compare(out.scopeTotal[k],packet.rows,k);
   eq(JSON.stringify([scope,packet]),before,"immutability");
  }
 }
 const f=fixture(11,10,"full",4,.4);for(const edit of [
  x=>x.scope.role="RTT",x=>x.scope.canPlan=false,x=>x.scope.period="2027-01",x=>x.scope.shops.push(x.scope.shops[0]),x=>x.packet.rows.pop(),x=>x.packet.rows[0].code="foreign",x=>x.packet.rows[0].directions.sim.monthly=-1,x=>x.packet.rows[0].directions.sim.daily[0]="10",x=>x.packet.rows[0].directions.sim.daily[0]=NaN,x=>delete x.packet.rows[0].directions.sim.daily[0],x=>x.packet.sourceComplete=true,x=>x.packet.horizon=0,x=>x.packet.cumulative=2,x=>x.packet.extra="private"
 ]){const a=clone(f);edit(a);eq(build(a.scope,a.packet),null,"bad input")}
 eq(build(f.scope,f.packet,"FOREIGN"),null,"foreign selection");
 return {checks,cases};
}
if(require.main===module)console.log(run());
module.exports={run};

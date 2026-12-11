'use strict';
const {build,reasons}=require('./management-discrepancy-p2.cjs');
function run(){
 let checks=0,cases=0;const ck=(x,m)=>{checks++;if(!x)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),clone=x=>JSON.parse(JSON.stringify(x));
 function fixture(n,bindings,truncated){
  const scope={role:"TM",period:"2026-12",asOf:"2026-12-11",canQuality:true,partition:"private-part",shops:["S1","S2"],people:["E1","E2"]};
  const rows=Array.from({length:n},(_,i)=>{const a=i%12,g=Math.floor(i/12),r={row:i+2,partition:scope.partition,check:"C"+g+"-"+Math.floor(a/2),shop:"Demo",shopCode:"S1",date:"2026-12-10",employee:"Demo person",employeeId:"E1",item:"Item",qty:0,amount:-2};
   if(a===1){r.employeeId="E2";r.employee="Other demo"}if(a===2){r.shop=null;r.shopCode=null}if(a===3)r.shopCode=null;if(a===4){r.employee=null;r.employeeId=null}if(a===5)r.employeeId=null;if(a===6)r.check=null;if(a===7)r.date=null;if(a===8)r.qty=null;if(a===9)r.item=null;return r;
  });
  const packet={period:scope.period,partition:scope.partition,at:"2026-12-11T09:00:00Z",bindings,truncated,sourceComplete:false,rows,importStatus:{status:"partial",at:"2026-12-11T08:00:00Z",total:n+10,seen:n,oldRows:null},history:[]};return {scope,packet};
 }
 for(const n of [0,12,120,600])for(const bindings of [true,false])for(const truncated of [true,false]){
  const f=fixture(n,bindings,truncated),before=JSON.stringify(f),a=build(f.scope,f.packet);ck(!!a,"all");eq(a.rawCount,n,"raw");eq(a.knownIssues+a.unknownIssues,a.matched,"totals");
  const groups=n/12;eq(a.receiptCount,groups*5,"group count");eq(a.unknownIssues,groups*3,"unkeyed separately");
  const all=[];for(let p=1;p<=a.pages;p++)all.push(...build(f.scope,f.packet,"all",p).rows);
  eq(all.length,a.matched,"all pages");eq(new Set(all.map(x=>x.row)).size,all.length,"unique first row");
  for(const k of ["all",...reasons])for(const p of [1,2,100]){
   const v=build(f.scope,f.packet,k,p);cases++;if(k==="shop_unbound"&&!bindings){eq(v,null,"binding unavailable");continue}
   ck(!!v,"valid");const selected=k==="all"?all:all.filter(x=>x.reason.includes(k));eq(v.matched,selected.length,"filter");eq(v.rows,selected.slice((v.page-1)*50,v.page*50),"pagination");eq(v.counts,a.counts,"global counts");ck(!v.sourceComplete&&!v.servingReady&&!v.productionReady,"unconfirmed");ck(!JSON.stringify(v).includes("private-part"),"private redaction");
  }
  for(const k of reasons){eq(a.counts[k].receipts,all.filter(x=>x.receipt&&x.reason.includes(k)).length,"receipts count");eq(a.counts[k].lines,all.filter(x=>!x.receipt&&x.reason.includes(k)).length,"lines count")}
  if(n){eq(a.counts.employee_conflict.receipts,groups,"conflict grouped");eq(a.counts.shop_missing.lines,groups,"missing shop");eq(a.counts.check_missing.lines,groups,"missing check");eq(a.counts.date_invalid.lines,groups,"invalid date")}
  eq(JSON.stringify(f),before,"immutable");
 }
 const f=fixture(12,true,false);
 for(const edit of [x=>x.scope.role="RTT",x=>x.scope.canQuality=false,x=>x.packet.partition="foreign",x=>x.packet.rows[0].partition="foreign",x=>x.packet.rows[0].shopCode="foreign",x=>x.packet.rows[0].employeeId="foreign",x=>x.packet.rows[0].date="2026-12-12",x=>x.packet.rows[0].date="2026-02-31",x=>x.packet.rows[0].row=x.packet.rows[1].row,x=>x.packet.rows[0].amount=NaN,x=>x.packet.sourceComplete=true,x=>x.packet.importStatus.status="complete",x=>x.packet.rows[0].extra="secret",x=>delete x.packet.rows[0]]){const a=clone(f);edit(a);eq(build(a.scope,a.packet),null,"deny")}
 eq(build(f.scope,f.packet,"unknown"),null,"unknown filter");
 const a=build(f.scope,f.packet);a.importStatus.total=0;ck(f.packet.importStatus.total!==0,"no output alias");
 return {checks,cases};
}
if(require.main===module)console.log(run());
module.exports={run};

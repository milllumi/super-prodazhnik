// Isolated audit specification v59h2c2a-1. Not imported by runtime or CI.
// Trusted inputs are test contracts, not actual authorization or verified source provenance.
// TM named total row precedence and legacy conversion parity are intentionally pending.
function projectReconciliation(scope, packet, selection="all") {
  const fail=(m)=>{throw new Error(m)};
  const exact=(o,keys)=>{if(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(o,k)))fail("shape");};
  const id=x=>typeof x==="string"&&x.length>0&&x.trim()===x&&x!=="all"&&x!=="__proto__"&&x!=="constructor"&&x!=="prototype";
  const date=x=>{if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;const d=new Date(x+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===x;};
  const period=x=>typeof x==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x);
  const number=x=>typeof x==="number"&&Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER;
  exact(scope,["role","period","asOf","cutoff","own","near","canPlan"]);
  if(!["TM","RTT","UTT"].includes(scope.role)||scope.period!=="2026-12"||!date(scope.asOf)||!scope.asOf.startsWith(scope.period+"-")||!Number.isInteger(scope.cutoff)||scope.cutoff<0||scope.cutoff>31||scope.cutoff>Number(scope.asOf.slice(-2))||typeof scope.canPlan!=="boolean")fail("scope");
  if(!Array.isArray(scope.own)||!scope.own.length||!scope.own.every(id)||new Set(scope.own).size!==scope.own.length||!Array.isArray(scope.near))fail("own");
  if(scope.role==="TM"&&scope.near.length)fail("near role");
  const own=new Set(scope.own), near=new Map();
  for(const n of scope.near){exact(n,["code","parent"]);if(!id(n.code)||!own.has(n.parent)||own.has(n.code)||near.has(n.code))fail("near scope");near.set(n.code,n.parent);}
  const codes=[...own,...near.keys()];
  if(selection!=="all"&&!codes.includes(selection))fail("selection");
  const fields=["sim1c","traffic","simOp","inactive","active",...(scope.canPlan?["plan"]:[])];
  exact(packet,["period","cutoff","sourceComplete","series",...(scope.canPlan?["conversion"]:[])]);
  if(packet.period!==scope.period||packet.cutoff!==scope.cutoff||packet.sourceComplete!==false)fail("packet");
  exact(packet.series,fields);
  const statuses=["dated","stale","undated","missing","ambiguous"];
  const readSource=(src,metric,scalar=false)=>{
    exact(src,["period","asOf","throughDay","revision","status","rows"]);
    if(!statuses.includes(src.status)||!(src.period===null||period(src.period))||!(src.asOf===null||date(src.asOf))||!(src.revision===null||id(src.revision))||!Number.isInteger(src.throughDay)||src.throughDay<0||src.throughDay>scope.cutoff||!Array.isArray(src.rows)||src.rows.length!==codes.length)fail("source");
    if(src.status==="dated"&&(src.period!==scope.period||!src.asOf||src.asOf.slice(0,7)!==scope.period||src.asOf>scope.asOf||Number(src.asOf.slice(-2))<src.throughDay||!src.revision))fail("dated source");
    if(src.status==="stale"&&(!src.period||src.period===scope.period))fail("stale source");
    if(src.status!=="dated"&&src.throughDay!==0)fail("untrusted cutoff");
    const rows=new Map();
    for(const row of src.rows){
      exact(row,["code","identity","values"]);
      if(!codes.includes(row.code)||rows.has(row.code)||!["exact","missing","ambiguous"].includes(row.identity)||!Array.isArray(row.values)||row.values.length!==(scalar?1:scope.cutoff))fail("identity");
      const values=row.values.map((v,i)=>{
        if(v===null)return null;
        if(src.status!=="dated"||row.identity!=="exact"||(!scalar&&i>=src.throughDay)||!number(v))fail("untrusted value");
        if(["traffic","plan","simOp","inactive","active"].includes(metric)&&v<0)fail("negative count");
        if(scalar&&(v<0||v>100))fail("conversion range");
        return v;
      });
      rows.set(row.code,{identity:row.identity,values});
    }
    return {status:src.status,rows};
  };
  const maps=new Map(fields.map(f=>[f,readSource(packet.series[f],f)]));
  const conv=scope.canPlan?readSource(packet.conversion,"planConv",true):null;
  const summarize=(selected)=>{
    const metrics=Object.fromEntries(fields.map(f=>{
      const src=maps.get(f);
      const days=Array.from({length:scope.cutoff},(_,i)=>{
        const vv=selected.map(c=>src.rows.get(c).values[i]).filter(x=>x!==null);
        const subtotal=vv.length?vv.reduce((a,b)=>a+b,0):null;
        if(subtotal!==null&&!number(subtotal))fail("overflow");
        return {observedSubtotal:subtotal,observed:vv.length,unknown:selected.length-vv.length,confirmed:null};
      });
      return [f,{sourceStatus:src.status,days}];
    }));
    if(conv){
      let weighted=0,weight=0,eligible=0;
      for(const c of selected){
        const p=conv.rows.get(c).values[0],traffic=maps.get("traffic").rows.get(c).values;
        const t=traffic.filter(x=>x!==null).reduce((a,b)=>a+b,0);
        if(p!==null&&t>0){weighted+=p*t;weight+=t;eligible++;}
      }
      if(!Number.isFinite(weighted)||!number(weight))fail("overflow");
      metrics.planConv={sourceStatus:conv.status,observedWeightedReference:weight>0?weighted/weight:null,eligible,unknown:selected.length-eligible,confirmed:null};
    }
    return metrics;
  };
  return {period:scope.period,cutoff:scope.cutoff,auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false,
    ownCodes:[...own],nearOptions:[...near].map(([code,parent])=>({code,parent})),selection,selectionKind:selection==="all"?"own-total":own.has(selection)?"own-shop":"near-shop",
    ownTotals:summarize([...own]),selectedTotals:summarize(selection==="all"?[...own]:[selection])};
}
module.exports={projectReconciliation};

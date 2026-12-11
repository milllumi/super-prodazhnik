// Isolated c2a-2 audit contract. Authority and source provenance are independent trusted fixture inputs, not actual authentication.
const {projectReconciliation}=require('./management-reconciliation-c2a.cjs');
function reconcileReferences(project,scope,packet,authority,aggregates,selection="all"){
  const fail=m=>{throw Error(m)};
  const exact=(o,k)=>{if(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).length!==k.length||k.some(x=>!Object.prototype.hasOwnProperty.call(o,x)))fail("shape");};
  const dense=a=>Array.isArray(a)&&Array.from({length:a.length},(_,i)=>Object.prototype.hasOwnProperty.call(a,i)).every(Boolean);
  const sameCodes=(a,b)=>dense(a)&&dense(b)&&a.length===b.length&&new Set(a).size===a.length&&new Set(b).size===b.length&&a.every(x=>b.includes(x));
  exact(authority,["role","period","asOf","own","canPlan","nearGrants"]);
  if(authority.role!==scope.role||authority.period!==scope.period||authority.asOf!==scope.asOf||authority.canPlan!==scope.canPlan||!sameCodes(authority.own,scope.own)||!dense(authority.nearGrants)||!dense(scope.near)||authority.nearGrants.length!==scope.near.length)fail("scope verification");
  const seen=new Set();
  for(const g of authority.nearGrants){
    exact(g,["code","parent","relation","allowed"]);
    if(g.allowed!==true||g.relation!=="same-address-other-brand"||seen.has(g.code)||!scope.near.some(n=>n.code===g.code&&n.parent===g.parent))fail("near permission");
    seen.add(g.code);
  }
  for(const src of [...Object.values(packet.series),...(scope.canPlan?[packet.conversion]:[])]){
    if(!dense(src.rows)||src.rows.some(r=>!dense(r.values)))fail("sparse source");
  }
  const result=project(scope,packet,selection);
  const fields=["traffic",...(scope.canPlan?["plan","planConv"]:[])];
  if(scope.role!=="TM"){if(aggregates!==null)fail("manager aggregate scope");}
  else exact(aggregates,fields);
  const validNumber=(v,scalar)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER&&(!scalar||v<=100);
  const refs={};
  for(const metric of fields){
    const scalar=metric==="planConv",src=scalar?packet.conversion:packet.series[metric],fallback=scalar?result.ownTotals[metric].observedWeightedReference:result.ownTotals[metric].days.map(d=>d.observedSubtotal);
    const blank=()=>scalar?null:Array(scope.cutoff).fill(null);
    const fallbackRef=()=>({basis:scalar?"weighted-observed-traffic":"sum-observed-shops",value:fallback,confirmed:null});
    if(scope.role!=="TM"){refs[metric]=fallbackRef();continue;}
    const a=aggregates[metric];
    exact(a,["state","period","asOf","revision","coveredCodes","values"]);
    if(!["verified","absent","unverified"].includes(a.state))fail("aggregate status");
    if(a.state==="unverified"){
      if(a.period!==null||a.asOf!==null||a.revision!==null||a.coveredCodes!==null||a.values!==null)fail("untrusted aggregate data");
      refs[metric]={basis:"withheld-unverified-aggregate",value:blank(),confirmed:null};continue;
    }
    if(src.status!=="dated"||a.period!==scope.period||a.period!==src.period||a.asOf!==src.asOf||a.revision!==src.revision||!sameCodes(a.coveredCodes,scope.own))fail("aggregate provenance");
    if(a.state==="absent"){
      if(a.values!==null)fail("absent aggregate value");
      refs[metric]=fallbackRef();continue;
    }
    if(!dense(a.values)||a.values.length!==(scalar?1:scope.cutoff))fail("aggregate values");
    for(let i=0;i<a.values.length;i++){
      const v=a.values[i];if(v!==null&&(!validNumber(v,scalar)||(!scalar&&i>=src.throughDay)))fail("aggregate value");
    }
    // Legacy daily aggregate row takes precedence as a whole; null cells are not patched.
    // Legacy scalar falls back only when the verified named conversion is null.
    refs[metric]=scalar&&a.values[0]===null?fallbackRef():{basis:"verified-manager-row",value:scalar?a.values[0]:a.values.slice(),confirmed:null};
  }
  const selectedRefs={};
  for(const metric of fields){
    const scalar=metric==="planConv",v=result.selectedTotals[metric];
    selectedRefs[metric]=selection==="all"?refs[metric]:{basis:scalar?"weighted-observed-traffic":"sum-observed-shops",value:scalar?v.observedWeightedReference:v.days.map(d=>d.observedSubtotal),confirmed:null};
    // Historical per-shop conversion is the direct source value, not weighted by its own traffic.
    if(selection!=="all"&&scalar){
      const row=packet.conversion.rows.find(r=>r.code===selection);
      selectedRefs[metric]={basis:"individual-conversion-row",value:row.values[0],confirmed:null};
    }
  }
  return {...result,ownLegacyReferences:refs,selectedLegacyReferences:selectedRefs};
}
module.exports={reconcile:(...a)=>reconcileReferences(projectReconciliation,...a)};

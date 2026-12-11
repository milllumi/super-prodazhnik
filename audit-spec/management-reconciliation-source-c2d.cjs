'use strict';
// c2d-b: normalize bounded independently read evidence; never infer identity from names,
// freshness from read time, or aggregate population from a matching manager label.
// Actual grid parsing/authentication and proof collection belong to trusted providers.
const {reconcile}=require('./management-reconciliation-refs-c2a.cjs');
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const dense=a=>Array.isArray(a)&&a.length<=2000&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
const str=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x;
const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
const period=x=>typeof x==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x);
const num=(v,k)=>typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER&&(k==="sim1c"||v>=0)&&(k!=="planConv"||v<=100);
const sameCodes=(a,b)=>dense(a)&&dense(b)&&a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
function adapt(scope,authority,revisions,evidence){
 try{
  if(!exact(revisions,["main","mapping"])||!Object.values(revisions).every(str)||!exact(evidence,["mappingRevision","sources","aggregates"])||evidence.mappingRevision!==revisions.mapping)return null;
  const codes=[...scope.own,...scope.near.map(x=>x.code)],fields=["sim1c","traffic","simOp","inactive","active",...(scope.canPlan?["plan","planConv"]:[])];
  if(!dense(codes)||!exact(evidence.sources,fields))return null;
  const read=k=>{
   const x=evidence.sources[k],n=k==="planConv"?1:scope.cutoff;
   if(!exact(x,["period","asOf","throughDay","revision","dateVerified","rows"])||!(x.period===null||period(x.period))||!(x.asOf===null||date(x.asOf))||!(x.revision===null||str(x.revision))||typeof x.dateVerified!=="boolean"||!Number.isSafeInteger(x.throughDay)||x.throughDay<0||x.throughDay>31||!dense(x.rows))throw Error("source shape");
   const status=x.period&&x.period!==scope.period?"stale":x.period===null||!x.dateVerified||!x.asOf?"undated":x.revision!==revisions.main||x.asOf>scope.asOf||!x.asOf.startsWith(scope.period+"-")||x.throughDay>+x.asOf.slice(-2)?"ambiguous":"dated";
   const through=status==="dated"?Math.min(x.throughDay,scope.cutoff):0;
   for(const r of x.rows)if(!exact(r,["code","mappingRevision","identityVerified","values"])||!codes.includes(r.code)||typeof r.identityVerified!=="boolean"||!(r.mappingRevision===null||str(r.mappingRevision))||!dense(r.values)||r.values.length!==n||!r.values.every(v=>v===null||num(v,k)))throw Error("row shape");
   const rows=codes.map(code=>{
    const candidates=x.rows.filter(r=>r.code===code),r=candidates[0],identity=candidates.length===0?"missing":candidates.length!==1||!r.identityVerified||r.mappingRevision!==revisions.mapping?"ambiguous":"exact";
    return {code,identity,values:Array.from({length:n},(_,i)=>status==="dated"&&identity==="exact"&&(k==="planConv"||i<through)?r.values[i]:null)};
   });
   return {period:x.period,asOf:x.asOf,throughDay:through,revision:x.revision,status,rows};
  };
  const all=Object.fromEntries(fields.map(k=>[k,read(k)])),conversion=all.planConv;delete all.planConv;
  const packet={period:scope.period,cutoff:scope.cutoff,sourceComplete:false,series:all,...(scope.canPlan?{conversion}:{})};
  const withheld=()=>({state:"unverified",period:null,asOf:null,revision:null,coveredCodes:null,values:null});
  const aggKeys=["traffic",...(scope.canPlan?["plan","planConv"]:[])];let aggregates=null;
  if(scope.role==="TM"){
   if(!exact(evidence.aggregates,aggKeys))return null;
   aggregates=Object.fromEntries(aggKeys.map(k=>{
    const a=evidence.aggregates[k],src=k==="planConv"?conversion:all[k],n=k==="planConv"?1:scope.cutoff;
    if(a===null)return [k,withheld()];
    if(!exact(a,["state","period","asOf","revision","coveredCodes","populationVerified","values"])||!["verified","absent"].includes(a.state)||typeof a.populationVerified!=="boolean"||!dense(a.coveredCodes)||!a.coveredCodes.every(c=>scope.own.includes(c))||a.state==="absent"&&a.values!==null||a.state==="verified"&&(!dense(a.values)||a.values.length!==n||!a.values.every(v=>v===null||num(v,k))))throw Error("aggregate shape");
    if(!a.populationVerified||!sameCodes(a.coveredCodes,scope.own)||src.status!=="dated"||a.period!==src.period||a.asOf!==src.asOf||a.revision!==src.revision)return [k,withheld()];
    return [k,{state:a.state,period:a.period,asOf:a.asOf,revision:a.revision,coveredCodes:a.coveredCodes.slice(),values:a.values===null?null:a.values.map((v,i)=>k==="planConv"||i<src.throughDay?v:null)}];
   }));
  }else if(evidence.aggregates!==null)return null;
  // Validate output through the actual existing independent-authority contract.
  reconcile(scope,packet,authority,aggregates);
  return {revisions:{...revisions},packet,aggregates};
 }catch{return null}
}
module.exports={adapt};

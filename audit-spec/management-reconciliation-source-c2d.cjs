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
// Diagnostic for the existing named daily SUM row. Column-to-code bindings must
// already be independently established by the trusted provider; formula inspection
// cannot establish identity, period, authorization or population on its own.
function inspectPlanFormula(scope,revisions,proof){
 try{
  if(scope.role!=="TM"||scope.canPlan!==true||!exact(proof,["mappingRevision","mainRevision","columns","rows"])||proof.mappingRevision!==revisions.mapping||proof.mainRevision!==revisions.main||!dense(proof.columns)||!dense(proof.rows)||!scope.cutoff||proof.rows.length!==scope.cutoff)return null;
  const col=x=>typeof x==="string"&&/^[A-Z]{1,2}$/.test(x)?[...x].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0):0;
  if(!proof.columns.every(c=>exact(c,["column","code"])&&col(c.column)>0&&str(c.code))||!sameCodes(proof.columns.map(c=>c.code),scope.own)||new Set(proof.columns.map(c=>c.column)).size!==proof.columns.length)return null;
  const columns=new Map(proof.columns.map((c,i)=>[col(c.column),i]));
  const rows=[];let prior=0;
  for(const x of proof.rows){
   if(!exact(x,["row","formula","values","reported"])||!Number.isSafeInteger(x.row)||x.row<1||x.row>1000000||prior&&x.row!==prior+1||typeof x.formula!=="string"||!dense(x.values)||x.values.length!==proof.columns.length||!x.values.every(v=>v===null||num(v,"plan"))||!(x.reported===null||num(x.reported,"plan")))return null;
   prior=x.row;
   const m=/^=SUM\(\$?([A-Z]{1,2})\$?([1-9]\d*):\$?([A-Z]{1,2})\$?([1-9]\d*)\)$/i.exec(x.formula.trim());
   if(!m||Number(m[2])!==x.row||Number(m[4])!==x.row)return null;
   const lo=col(m[1].toUpperCase()),hi=col(m[3].toUpperCase());
   if(!lo||hi<lo||hi-lo+1>columns.size)return null;
   const indices=[];for(let i=lo;i<=hi;i++){if(!columns.has(i))return null;indices.push(columns.get(i))}
   const sum=indices.every(i=>x.values[i]!==null)?indices.reduce((v,i)=>v+x.values[i],0):null;
   const all=x.values.every(v=>v!==null)?x.values.reduce((a,b)=>a+b,0):null;
   if(sum!==null&&!num(sum,"plan")||all!==null&&!num(all,"plan"))return null;
   rows.push({row:x.row,covered:indices.length,expected:scope.own.length,formulaMatches:sum!==null&&x.reported!==null&&sum===x.reported,fullMatches:all!==null&&x.reported!==null&&all===x.reported});
  }
  return {rows,fullPopulation:rows.every(r=>r.covered===r.expected&&r.formulaMatches),auditOnly:true};
 }catch{return null}
}
function adapt(scope,authority,revisions,evidence){
 try{
  if(!exact(revisions,["main","mapping"])||!Object.values(revisions).every(str)||!(exact(evidence,["mappingRevision","sources","aggregates"])||scope.role==="TM"&&scope.canPlan&&exact(evidence,["mappingRevision","sources","aggregates","planFormulaProof"]))||evidence.mappingRevision!==revisions.mapping)return null;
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
    // Optional additional proof can only veto an existing trusted claim, never grant it.
    if(k==="plan"&&own(evidence,"planFormulaProof")){
     const proof=evidence.planFormulaProof,inspection=inspectPlanFormula(scope,revisions,proof);
     if(!inspection?.fullPopulation||a.state!=="verified"||!proof.rows.every((row,i)=>i>=src.throughDay||row.reported===a.values[i]&&proof.columns.every((column,j)=>{
      const bound=src.rows.find(z=>z.code===column.code);
      return bound?.identity==="exact"&&row.values[j]!==null&&row.values[j]===bound.values[i];
     })))return [k,withheld()];
    }
    return [k,{state:a.state,period:a.period,asOf:a.asOf,revision:a.revision,coveredCodes:a.coveredCodes.slice(),values:a.values===null?null:a.values.map((v,i)=>k==="planConv"||i<src.throughDay?v:null)}];
   }));
  }else if(evidence.aggregates!==null)return null;
  // Validate output through the actual existing independent-authority contract.
  reconcile(scope,packet,authority,aggregates);
  return {revisions:{...revisions},packet,aggregates};
 }catch{return null}
}
module.exports={adapt,inspectPlanFormula};

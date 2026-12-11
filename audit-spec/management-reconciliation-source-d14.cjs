'use strict';
// Candidate-only adapter. readRegistry/readMetric are trusted server-side readers.
// Registry metadata is not evidence that a workbook is connected or a period is current.
const plain=o=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Reflect.ownKeys(o).length===k.length&&k.every(x=>{const d=Object.getOwnPropertyDescriptor(o,x);return d&&d.enumerable&&Object.hasOwn(d,"value")});
const dense=a=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(a,String(i));return d&&d.enumerable&&Object.hasOwn(d,"value")}).every(Boolean);
const text=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const code=x=>text(x)&&!["all","__proto__","constructor","prototype"].includes(x);
const book=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{25,180}$/.test(x);
const date=x=>{if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;const d=new Date(x+"T00:00:00Z");return Number.isFinite(+d)&&d.toISOString().slice(0,10)===x};
const period=x=>typeof x==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x);
const sameCodes=(a,b)=>dense(a)&&dense(b)&&a.length===b.length&&new Set(a).size===a.length&&new Set(b).size===b.length&&a.every(x=>b.includes(x));
const unavailable=()=>({state:"unverified",period:null,asOf:null,revision:null,coveredCodes:null,values:null});
const metricNames=["sim1c","traffic","simOp","inactive","active","plan","planConv"];
const metrics=scope=>metricNames.slice(0,scope.canPlan?7:5);
function registry(raw,excludedBooks){
 try{
  if(!dense(excludedBooks)||!excludedBooks.every(book)||!excludedBooks.length||typeof raw!=="string"||raw.length>4000)return null;
  const r=JSON.parse(raw);
  if(!exact(r,["version","environment","period","sources"])||r.version!==1||r.environment!=="audit"||!period(r.period)||!exact(r.sources,["DATA","SYSTEM","BONUS","KPI"]))return null;
  const ids=Object.values(r.sources);if(!ids.every(book)||new Set(ids).size!==4||ids.some(x=>excludedBooks.includes(x)))return null;
  return r;
 }catch{return null}
}
// Binding map is proposed only: explicit server-verified workbook for each metric.
// All source metadata, including negative evidence, must be independently attested by reader.
function adapt(snapshot,config,binding,evidence){
 try{
  if(!exact(snapshot,["book","revision","scope"])||!book(snapshot.book)||!text(snapshot.revision))return null;
  const s=snapshot.scope;if(!exact(s,["role","period","cutoff","canPlan","asOf","own","near"])||!["TM","RTT","UTT"].includes(s.role)||!period(s.period)||!date(s.asOf)||!s.asOf.startsWith(s.period+"-")||!Number.isSafeInteger(s.cutoff)||s.cutoff<0||s.cutoff>Number(s.asOf.slice(-2))||typeof s.canPlan!=="boolean"||!dense(s.own)||!s.own.length||!s.own.every(code)||!dense(s.near)||!s.near.every(n=>exact(n,["code","parent"])&&code(n.code)&&s.own.includes(n.parent))||s.role==="TM"&&s.near.length)return null;
  const codes=[...s.own,...s.near.map(n=>n.code)];if(new Set(codes).size!==codes.length||codes.length>4000)return null;
  if(!exact(config,["version","environment","period","sources"])||config.version!==1||config.environment!=="audit"||!exact(config.sources,["DATA","SYSTEM","BONUS","KPI"])||!Object.values(config.sources).every(book)||new Set(Object.values(config.sources)).size!==4||config.period!==s.period||config.sources.KPI!==snapshot.book||!exact(binding,["period","snapshotRevision","metrics"])||binding.period!==s.period||binding.snapshotRevision!==snapshot.revision)return null;
  const names=metrics(s);if(!exact(binding.metrics,names)||!exact(evidence,names))return null;
  const out={},aggregates={};
  for(const k of names){
   const b=binding.metrics[k],e=evidence[k],scalar=k==="planConv",named=s.role==="TM"&&["traffic","plan","planConv"].includes(k);
   if(!exact(b,["slot","revision"])||!["DATA","KPI"].includes(b.slot)||!text(b.revision)||!exact(e,["book","period","asOf","throughDay","revision","status","rows","aggregate"])||e.book!==config.sources[b.slot]||e.revision!==b.revision||!["dated","stale","undated","missing","ambiguous"].includes(e.status)||!dense(e.rows))return null;
   const n=scalar?1:s.cutoff;
   if(e.status==="dated"){
    if(e.period!==s.period||!date(e.asOf)||!e.asOf.startsWith(s.period+"-")||e.asOf>s.asOf||!Number.isSafeInteger(e.throughDay)||e.throughDay<0||e.throughDay>s.cutoff||e.throughDay>Number(e.asOf.slice(-2)))return null;
   }else if(e.throughDay!==0||!(e.period===null||period(e.period))||!(e.asOf===null||date(e.asOf))||e.status==="stale"&&(!e.period||e.period===s.period))return null;
   // No foreign rows, duplicate codes, or implicit zero. Missing rows become explicit unknown.
   if(!e.rows.every(r=>exact(r,["code","identity","values"])&&codes.includes(r.code)&&["exact","missing","ambiguous"].includes(r.identity)&&dense(r.values)&&r.values.length===n)||new Set(e.rows.map(r=>r.code)).size!==e.rows.length)return null;
   const rows=codes.map(c=>{
    const r=e.rows.find(r=>r.code===c);
    if(!r)return {code:c,identity:"missing",values:Array(n).fill(null)};
    const values=r.values.map((v,i)=>{
     if(v===null)return null;
     if(typeof v!=="number"||!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER||k!=="sim1c"&&v<0||scalar&&v>100)throw Error("value");
     // Withhold stale, ambiguous, missing, or beyond proven cutoff cells rather than treating as zero.
     return e.status==="dated"&&r.identity==="exact"&&(scalar||i<e.throughDay)?v:null;
    });
    return {code:c,identity:r.identity,values};
   });
   out[k]={period:e.period,asOf:e.asOf,throughDay:e.throughDay,revision:e.revision,status:e.status,rows};
   if(!named){if(e.aggregate!==null)return null;continue}
   const a=e.aggregate;
   // Require explicit coverage proof, matching period/revision and source date. Never substitute unverified named total.
   if(!exact(a,["state","period","asOf","revision","coveredCodes","values"])||!["verified","absent","unverified"].includes(a.state))return null;
   if(a.state==="unverified"){aggregates[k]=unavailable();continue}
   if(e.status!=="dated"||a.period!==e.period||a.asOf!==e.asOf||a.revision!==e.revision||!sameCodes(a.coveredCodes,s.own)){aggregates[k]=unavailable();continue}
   if(a.state==="absent"){if(a.values!==null)return null}
   else if(!dense(a.values)||a.values.length!==n||a.values.some((v,i)=>v!==null&&(typeof v!=="number"||!Number.isFinite(v)||v<0||v>Number.MAX_SAFE_INTEGER||scalar&&v>100||!scalar&&i>=e.throughDay)))return null;
   aggregates[k]={state:a.state,period:a.period,asOf:a.asOf,revision:a.revision,coveredCodes:a.coveredCodes.slice(),values:a.values===null?null:a.values.slice()};
  }
  const packet={period:s.period,cutoff:s.cutoff,sourceComplete:false,series:Object.fromEntries(names.filter(k=>k!=="planConv").map(k=>[k,out[k]])),...(s.canPlan?{conversion:out.planConv}:{})};
  return {book:snapshot.book,revision:snapshot.revision,packet,aggregates:s.role==="TM"?aggregates:null};
 }catch{return null}
}

// Metadata/title check is deliberately independent per slot. Never asserts data freshness or actual schema.
function kpiPeriodStatus(target,links,metadata){
 const fail={current:"unverified",previous:"unverified"};
 try{
  if(!period(target)||!exact(links,["current","previous"])||!exact(metadata,["current","previous"]))return fail;
  const months=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];
  const year=Number(target.slice(0,4)),month=Number(target.slice(5));
  const previousYear=month===1?year-1:year,previousMonth=month===1?12:month-1;
  if(year<1000||year>9999||previousYear<1000)return fail;
  const previous=String(previousYear).padStart(4,"0")+"-"+String(previousMonth).padStart(2,"0");
  if(book(links.current)&&links.current===links.previous)return {current:"ambiguous",previous:"ambiguous"};
  const classify=(slot,want)=>{
   const id=links[slot],m=metadata[slot];if(!book(id)||!exact(m,["id","title"])||m.id!==id||!text(m.title))return "unverified";
   const match=/^kpi\s+осс\s+([а-яё]+)\s+(\d{2}|\d{4})(?:\s*\([^()]*\))?$/i.exec(m.title);
   if(!match)return "unverified";
   const i=months.indexOf(match[1].toLowerCase()),y=match[2].length===2?2000+Number(match[2]):Number(match[2]);
   if(i<0)return "unverified";
   return String(y).padStart(4,"0")+"-"+String(i+1).padStart(2,"0")===want?"title_matches_period":"period_mismatch";
  };
  return {current:classify("current",target),previous:classify("previous",previous)};
 }catch{return fail}
}

// Guarded entry point for the current period. The current link must be independently read
// from the audit environment, and identify the same registry KPI workbook as its metadata.
// A bad historical link is not a license to read historical data, nor a reason to block current-only data.
function adaptPeriodBound(snapshot,rawRegistry,excludedBooks,binding,evidence,links,metadata){
 try{
  const config=registry(rawRegistry,excludedBooks);
  if(!config||!exact(snapshot,["book","revision","scope"])||!exact(links,["current","previous"])||links.current!==config.sources.KPI||snapshot.book!==links.current||kpiPeriodStatus(config.period,links,metadata).current!=="title_matches_period")return null;
  return adapt(snapshot,config,binding,evidence);
 }catch{return null}
}
module.exports={registry,adapt,metrics,kpiPeriodStatus,adaptPeriodBound};

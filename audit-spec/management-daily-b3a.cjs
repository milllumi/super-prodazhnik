'use strict';
// v59h2b3a: private offline daily specification. No route, authorization grant,
// UI or production integration. Inputs must come from trusted same-version
// scoped readers. Keep the approved legacy calculator and calendar unchanged.
const IDS=['phones','acc','serv','sim','ins'];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const norm=x=>String(x??'').toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const finite=Number.isFinite,optional=x=>x===null||finite(x),nonneg=x=>x===null||finite(x)&&x>=0;
const identity=x=>exact(x,['name','code','brand'])&&Object.values(x).every(str)&&!x.code.startsWith('#');
const same=(a,b)=>a.name===b.name&&a.code===b.code&&a.brand===b.brand;
const near=(a,b)=>a===b||finite(a)&&finite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
function daily(snapshot,inputs,scope,request,calculator){
 // Scope supplied independently, not inferred from requested salon/filter.
 if(!exact(scope,['period','role','shops','canPlan'])||scope.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(scope.role)||
 typeof scope.canPlan!=='boolean'||!Array.isArray(scope.shops)||!scope.shops.length||scope.shops.length>2000||
 !Array.from(scope.shops).every(identity)||new Set(scope.shops.map(s=>s.code)).size!==scope.shops.length||
 new Set(scope.shops.map(s=>norm(s.name))).size!==scope.shops.length||
 !exact(request,['mode','day','selection'])||!['dayres','dayplan'].includes(request.mode)||
 (request.mode==='dayplan'&&!scope.canPlan)||!(request.selection===null||scope.shops.some(s=>s.code===request.selection)))return null;
 const planMode=request.mode==='dayplan';
 if(!exact(snapshot,['format','period','asOf','day','role','auditOnly','servingReady','productionReady','payrollConfirmed','sourceComplete','calendar','shops'])||
 snapshot.format!=='management-snapshot-audit-v1'||snapshot.period!==scope.period||snapshot.role!==scope.role||
 snapshot.auditOnly!==true||snapshot.servingReady!==false||snapshot.productionReady!==false||snapshot.payrollConfirmed!==false||snapshot.sourceComplete!==false||
 !Number.isSafeInteger(snapshot.day)||snapshot.day<1||snapshot.day>31||snapshot.asOf!==String(snapshot.day).padStart(2,'0')+'.12.2026'||
 !Number.isSafeInteger(request.day)||request.day<1||request.day>31||
 (!planMode&&request.day>snapshot.day)||!Array.isArray(snapshot.shops)||snapshot.shops.length!==scope.shops.length||
 !exact(snapshot.calendar,['goalsCumulative','conversionDaily'])||!Object.values(snapshot.calendar).every(a=>Array.isArray(a)&&a.length===31&&Array.from(a).every(x=>x===null||finite(x)&&x>=0&&x<=1)))return null;
 const seen=new Set();
 for(const r of snapshot.shops){
  if(!exact(r,['shop','directions'])||!identity(r.shop)||!scope.shops.some(s=>same(s,r.shop))||seen.has(r.shop.code)||!exact(r.directions,IDS))return null;
  seen.add(r.shop.code);
  for(const k of IDS){
   const v=r.directions[k];
   if(!exact(v,['unit','monthly','planState','days','observedDays','observedSubtotal','fact','pct','forecast','complete'])||
   v.unit!==(k==='sim'?'count':'rub')||!nonneg(v.monthly)||!['matched','unconfirmed','conflict'].includes(v.planState)||
   (v.monthly!==null)!==(v.planState==='matched')||v.fact!==null||v.pct!==null||v.forecast!==null||v.complete!==false||
   !Array.isArray(v.days)||v.days.length!==snapshot.day||!Number.isSafeInteger(v.observedDays)||!optional(v.observedSubtotal))return null;
   let sum=0,count=0;
   for(let i=0;i<v.days.length;i++){
    const d=v.days[i];if(!exact(d,['day','value','observation','comparison'])||d.day!==i+1||!optional(d.value))return null;
    const known=d.value!==null;
    if(d.observation!==(known?'observed_raw':'unknown')||!(known?['matched','different','raw_only']:['pivot_only','both_absent']).includes(d.comparison))return null;
    if(known){sum+=d.value;count++;}
   }
   if(!finite(sum)||count!==v.observedDays||!near(v.observedSubtotal,count?sum:null))return null;
  }
 }
 // Plan parameters are private and separate from dayres. Do not silently
 // replace the cumulative Goals weights with conversion daily weights.
 let legacy=null;
 if(planMode){
  if(!calculator||typeof calculator.build!=='function'||!exact(inputs,['period','asOf','day','divisor','weights','shops'])||
   inputs.period!==snapshot.period||inputs.asOf!==snapshot.asOf||inputs.day!==snapshot.day||!finite(inputs.divisor)||inputs.divisor<1||
   !Array.isArray(inputs.weights)||inputs.weights.length!==31||!Array.from(inputs.weights).every((v,i)=>v===snapshot.calendar.goalsCumulative[i])||
   !Array.isArray(inputs.shops)||inputs.shops.length!==scope.shops.length)return null;
  const seenInputs=new Set(),shops=[];
  for(const r of inputs.shops){
   if(!exact(r,['shop','directions'])||!identity(r.shop)||!scope.shops.some(s=>same(s,r.shop))||seenInputs.has(r.shop.code)||!exact(r.directions,IDS))return null;
   seenInputs.add(r.shop.code);const dirs={},actual=snapshot.shops.find(x=>same(x.shop,r.shop));
   for(const k of IDS){
    const p=r.directions[k],a=actual.directions[k];
    if(!exact(p,['monthly','base','pivot','override'])||!nonneg(p.monthly)||!nonneg(p.base)||!nonneg(p.override)||
      !Array.isArray(p.pivot)||p.pivot.length!==snapshot.day||!Array.from(p.pivot).every(optional)||
      (a.monthly!==null&&!near(a.monthly,p.monthly)))return null;
    // The existing formula historically uses pivot observations; preserve
    // this input, do not silently substitute the raw aggregation.
    if(a.monthly!==null&&p.monthly>0&&p.base!==null)dirs[k]=[p.monthly,p.base,p.pivot.slice(),p.override];
   }
   shops.push({name:r.shop.code,label:r.shop.code,directions:dirs});
  }
  legacy=calculator.build({format:'inputs-v1',period:'12.2026',asOf:inputs.asOf,day:inputs.day,weights:inputs.weights.slice(),divisor:inputs.divisor,shops});
  if(legacy?.status!=='ok'||!Array.isArray(legacy.shops)||legacy.shops.length!==scope.shops.length)return null;
 }else if(inputs!==null)return null; // No plan parameters in result-only path.
 const rows=[];
 for(const r of snapshot.shops){
  const directions={};
  for(const k of IDS){
   const unit=k==='sim'?'count':'rub',a=r.directions[k],d=a.days[request.day-1];
   if(!planMode){
    directions[k]={unit,observed:d.value,observation:d.observation,comparison:d.comparison,fact:null,pct:null,plan:null,forecast:null,complete:false};
   }else{
    const p=inputs.shops.find(x=>same(x.shop,r.shop)).directions[k],q=legacy.shops.find(x=>x.name===r.shop.code)?.directions[k]?.[request.day-1];
    let estimate=null,status='unconfirmed_plan';
    // Zero target is valid source data, but the approved calculator has
    // no zero-target formula. Do not invent a daily target or percent.
    if(a.monthly===0)status='zero_monthly';
    else if(a.monthly!==null&&p.base!==null&&q&&finite(q.value)&&q.value>=0){
     if(request.day===snapshot.day&&p.override!==null){estimate=q.value;status='legacy_override';}
     else if(inputs.weights[request.day-1]===null){status='missing_weight';}
     else{estimate=q.value;status=request.day>snapshot.day?'future_base':q.verified===true?'legacy_complete_inputs':'legacy_partial_inputs';}
    }
    directions[k]={unit,estimate,status,plan:null,pct:null,complete:false};
   }
  }
  rows.push({shop:{...r.shop},directions});
 }
 const selected=request.selection===null?rows:rows.filter(r=>r.shop.code===request.selection);
 const totals=items=>{const out={};for(const k of IDS){const v=items.map(x=>x.directions[k]),field=planMode?'estimate':'observed',known=v.filter(x=>x[field]!==null),sum=known.length?known.reduce((n,x)=>n+x[field],0):null;if(!optional(sum))return null;
  out[k]={unit:k==='sim'?'count':'rub',subtotal:sum,known:known.length,expected:v.length,unknown:v.length-known.length,plan:null,fact:null,pct:null,complete:false};}return out;};
 const scopeTotals=totals(rows),selectedTotals=totals(selected);if(!scopeTotals||!selectedTotals)return null;
 return {format:planMode?'management-dayplan-audit-v1':'management-dayres-audit-v1',period:scope.period,asOf:snapshot.asOf,date:String(request.day).padStart(2,'0')+'.12.2026',role:scope.role,
  auditOnly:true,servingReady:false,sourceComplete:false,productionReady:false,payrollConfirmed:false,selection:request.selection,rows:selected,scopeTotals,selectedTotals};
}
module.exports={daily};

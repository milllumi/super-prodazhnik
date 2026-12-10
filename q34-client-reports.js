/* v59d1: scoped report DTO candidates. No transport, DOM, persistent cache or legacy API. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./day-sheet-calculator.js'));
 else root.Q34ClientReports=factory(root.DaySheetCalculator);
})(typeof globalThis==='object'?globalThis:this,function factory(calculator){
 'use strict';
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
 const num=x=>typeof x==='number'&&Number.isFinite(x);
 const cell=x=>x===null||num(x);
 const keys=['phones','acc','serv','sim','ins'];
 const eco=['phones','acc','serv','ins','credRev','creditApps','sellOut','combo','bp','packages','insuranceShare'],op=['sim1','sim2','simT','mnp','shpd'];
 const month=p=>typeof p==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p)?new Date(Date.UTC(+p.slice(0,4),+p.slice(5,7),0)).getUTCDate():0;
 function date(s,p){
  if(typeof s!=='string'||!month(p)||!/^\d{2}\.\d{2}\.\d{4}$/.test(s)||s.slice(3,5)!==p.slice(5)||s.slice(6)!==p.slice(0,4))return 0;
  const d=+s.slice(0,2);return d>=1&&d<=month(p)?d:0;
 }
 const fail=(state)=>({state,data:null});
 const identity=x=>obj(x)&&str(x.name)&&str(x.code)&&str(x.brand);
 const projectIdentity=x=>({name:x.name,code:x.code,brand:x.brand});
 function index(rows){
  if(!Array.isArray(rows)||rows.length>2000)return null;
  const map=new Map(),names=new Set();
  for(const x of rows){
   if(!identity(x)||map.has(x.code)||names.has(x.name))return null;
   map.set(x.code,projectIdentity(x));names.add(x.name);
  }
  return map;
 }
 const matches=(map,x)=>identity(x)&&map.has(x.code)&&map.get(x.code).name===x.name&&map.get(x.code).brand===x.brand;
 // The expected scope must be obtained by the authenticated caller from a fresh server response.
 // No scope construction from route parameters; this is consistency checking, not authorization.
 function scope(response,period,section){
  if(!obj(response)||own(response,'error')||response.ok!==true||response.scopeOnly!==true||response.period!==period||!month(period)||response.section!==section||!['dayres','dayplan'].includes(section)||response.until!==null)return fail('invalid_response');
  const map=index(response.salons);if(!map)return fail('invalid_response');
  return {state:'ready',data:{period,section,salons:[...map.values()]}};
 }
 function daily(response,expected){
  if(!obj(expected)||!month(expected.period)||!['dayres','dayplan'].includes(expected.section))return fail('invalid_request');
  const map=index(expected.salons);if(!map)return fail('invalid_request');
  const plan=expected.section==='dayplan',period=expected.period,days=month(period);
  if(!obj(response)||own(response,'error')||response.ok!==true||response.status!=='ok'||response.format!==(plan?'q34-plan-v1':'q34-results-v1')||response.section!==expected.section||response.period!==period||!Number.isInteger(response.day)||response.day<1||response.day>days||date(response.asOf,period)!==response.day||!Array.isArray(response.shops)||response.shops.length>map.size||!Number.isInteger(response.missing)||response.missing!==map.size-response.shops.length)return fail('invalid_response');
  if(plan&&(!num(response.divisor)||response.divisor<1||!Array.isArray(response.weights)||response.weights.length!==days||!Array.from(response.weights).every(x=>x===null||num(x)&&x>=0&&x<=1)))return fail('invalid_response');
  let partial=map.size===0||response.missing>0||(plan&&response.weights.includes(null)),seen=new Set(),rows=[];
  for(const shop of response.shops){
   if(!matches(map,shop)||seen.has(shop.code)||!obj(shop.directions)||Object.keys(shop.directions).some(k=>!keys.includes(k)))return fail('invalid_response');
   seen.add(shop.code);const directions={};
   for(const k of keys){
    if(!own(shop.directions,k)){partial=true;directions[k]=null;continue;}
    const v=shop.directions[k],actual=plan?Array.isArray(v)&&v[2]:obj(v)&&v.actual;
    if(!Array.isArray(actual)||actual.length!==response.day||!Array.from(actual).every(cell))return fail('invalid_response');
    if(actual.includes(null))partial=true;
    if(plan){
     if(v.length!==4||!num(v[0])||v[0]<=0||!num(v[1])||v[1]<0||!(v[3]===null||num(v[3])&&v[3]>=0))return fail('invalid_response');
     directions[k]=[v[0],v[1],actual.slice(),v[3]];
    }else directions[k]={actual:actual.slice()};
   }
   rows.push({...projectIdentity(shop),directions});
  }
  const missing=[...map.values()].filter(x=>!seen.has(x.code));
  if(!plan)return {state:partial?'partial':'ready',data:{period,section:expected.section,asOf:response.asOf,day:response.day,shops:rows,missing,productionReady:false}};
  // Reuse the approved calculator; never reimplement or silently round its formula.
  const calculated=calculator.build({format:'inputs-v1',period,asOf:response.asOf,day:response.day,weights:response.weights.slice(),divisor:response.divisor,shops:rows.map(x=>({name:x.name,label:x.name,directions:x.directions}))});
  if(calculated?.status!=='ok'||calculated.shops.length!==rows.length)return fail('invalid_response');
  const result=rows.map((shop,i)=>{
   const directions={};
   for(const k of keys){
    if(shop.directions[k]===null){directions[k]=null;continue;}
    const values=calculated.shops[i].directions[k];
    if(!Array.isArray(values)||values.length!==days||values.some(v=>!num(v.value)||typeof v.verified!=='boolean'))throw Error('invalid calculated value');
    // Keep an unverified base estimate separately; it is not a confirmed daily plan.
    directions[k]=values.map(v=>({value:v.verified?v.value:null,estimate:v.verified?null:v.value,verified:v.verified}));
    if(directions[k].slice(0,response.day).some(v=>!v.verified))partial=true;
   }
   return {...projectIdentity(shop),directions};
  });
  return {state:partial?'partial':'ready',data:{period,section:expected.section,asOf:response.asOf,day:response.day,shops:result,missing,productionReady:false}};
 }
 function kpi(response,expected,kind){
  if(!obj(expected)||!month(expected.period)||!['eco','op'].includes(kind))return fail('invalid_request');
  const map=index(expected.salons);if(!map)return fail('invalid_request');
  const ids=kind==='eco'?eco:op,period=expected.period;
  if(!obj(response)||own(response,'error')||response.ok!==true||response.format!=='q34-kpi-v1'||response.kind!==kind||response.period!==period||!date(response.asOf,period)||response.payrollConfirmed!==false||!Array.isArray(response.shops)||!Array.isArray(response.unavailable)||response.shops.length+response.unavailable.length!==map.size)return fail('invalid_response');
  const seen=new Set(),shops=[],missing=[];
  for(const shop of response.shops){
   if(!matches(map,shop)||seen.has(shop.code)||!obj(shop.metrics)||Object.keys(shop.metrics).length!==ids.length)return fail('invalid_response');
   seen.add(shop.code);const metrics={};
   for(const k of ids){
    const v=shop.metrics[k],unit=k==='insuranceShare'?'percent':['phones','acc','serv','ins','credRev'].includes(k)?'rub':'count';
    if(!obj(v)||v.unit!==unit||v.sourceStatus!=='observed'||!cell(v.plan)||!cell(v.fact))return fail('invalid_response');
    metrics[k]={plan:v.plan,fact:v.fact,unit,sourceStatus:'observed'};
   }
   shops.push({...projectIdentity(shop),metrics});
  }
  for(const x of response.unavailable){
   if(!obj(x)||!str(x.code)||!map.has(x.code)||seen.has(x.code)||map.get(x.code).name!==x.name||x.reason!=='identity_unconfirmed')return fail('invalid_response');
   seen.add(x.code);missing.push({...map.get(x.code),reason:'identity_unconfirmed'});
  }
  return {state:'partial',data:{period,kind,asOf:response.asOf,shops,missing,payrollConfirmed:false,productionReady:false}};
 }
 function tmScope(response,period){
  if(!obj(response)||own(response,'error')||response.ok!==true||response.format!=='q34-data-v1'||!month(period)||response.period!==period||!obj(response.profile)||!str(response.profile.name)||response.profile.role!=='ТМ'||response.profile.manager!==true||response.incomplete!==true||response.payrollConfirmed!==false)return fail('invalid_response');
  const map=index(response.shops);if(!map)return fail('invalid_response');
  return {state:'ready',data:{period,actor:response.profile.name,salons:[...map.values()]}};
 }
 function safeDaily(response,expected){try{return daily(response,expected);}catch(e){return fail('invalid_response');}}
 return Object.freeze({scope,tmScope,daily:safeDaily,kpi});
});

'use strict';
const assert=require('node:assert/strict');
const R=require('../q34-client-reports.js');
function exercise(R,check){
 const period='2026-12',shop={name:'Демо А',code:'001',brand:'блн'},other={name:'Демо Б',code:'002',brand:'т2'};
 const scope={period,section:'dayres',salons:[shop,other]},src={ok:true,scopeOnly:true,until:null,...scope};
 const clone=x=>JSON.parse(JSON.stringify(x));
 check(R.scope(src,period,'dayres').state==='ready');
 for(const patch of [{until:'2026-12-11T00:00:00.000Z'},{period:'2026-11'},{section:'dayplan'},{scopeOnly:false},{error:'auth'},{salons:[shop,shop]},{salons:[{...shop,code:1}]},{salons:[{...shop,code:null}]},{salons:[shop,{...other,name:shop.name}]}])check(R.scope({...src,...patch},period,'dayres').data===null);
 const keys=['phones','acc','serv','sim','ins'],dirs=Object.fromEntries(keys.map(k=>[k,{actual:[0,null,1.25]}]));
 const good={ok:true,status:'ok',format:'q34-results-v1',section:'dayres',period,asOf:'03.12.2026',day:3,shops:[{...shop,directions:dirs}],missing:1};
 let a=R.daily(good,scope);check(a.state==='partial');check(a.data.missing[0].code==='002');check(a.data.shops[0].directions.phones.actual[0]===0);check(a.data.shops[0].directions.phones.actual[1]===null);check(a.data.shops[0].directions.phones.actual[2]===1.25);
 for(const patch of [{ok:false},{error:'auth'},{format:'inputs-v1'},{period:'2026-11'},{section:'dayplan'},{asOf:'03.11.2026'},{asOf:'31.02.2026'},{asOf:'04.12.2026'},{day:0},{day:32},{missing:0},{shops:[{...shop,code:'999',directions:dirs}]},{shops:[{...shop,brand:'wrong',directions:dirs}]},{shops:[{...shop,name:'wrong',directions:dirs}]},{shops:[good.shops[0],good.shops[0]],missing:0}])check(R.daily({...good,...patch},scope).data===null);
 for(const k of keys){
  for(const v of ['0',false,undefined,NaN,Infinity,{},[]]){
   const bad={...good,shops:[{...shop,directions:{...dirs,[k]:{actual:[0,v,1.25]}}}]};
   check(R.daily(bad,scope).data===null);
  }
  const omitted=clone(good);delete omitted.shops[0].directions[k];a=R.daily(omitted,scope);check(a.state==='partial');check(a.data.shops[0].directions[k]===null);
  const x=clone(good);x.shops[0].directions[k].actual=[0,0];check(R.daily(x,scope).data===null);
 }
 const clean=Object.fromEntries(keys.map(k=>[k,{actual:[0,1.25,-2]}]));
 const full={...good,missing:0,shops:[{...shop,directions:clean},{...other,directions:clean}]};
 check(R.daily(full,scope).state==='ready');
 check(R.daily({...full,shops:[{...full.shops[0],private:'secret'},full.shops[1]]},scope).data.shops[0].private===undefined);
 check(R.daily({...full,day:0,asOf:'bad',shops:[],missing:2},scope).data===null);
 check(R.daily({...full,shops:[],missing:0},{...scope,salons:[]}).state==='partial');
 const sparse=Array(3);sparse[0]=0;sparse[2]=1;check(R.daily({...good,shops:[{...shop,directions:{...dirs,phones:{actual:sparse}}}]},scope).data===null);
 const planScope={...scope,section:'dayplan'};
 const weights=Array.from({length:31},(_,i)=>(i+1)/31);
 const planDirs=Object.fromEntries(keys.map(k=>[k,[310,10,[0,null,1.25],0]]));
 const plan={...good,format:'q34-plan-v1',section:'dayplan',divisor:4,weights,shops:[{...shop,directions:planDirs}]};
 a=R.daily(plan,planScope);check(a.state==='partial');check(a.data.shops[0].directions.phones[0].value===12.5);check(a.data.shops[0].directions.phones[1].value===null);check(a.data.shops[0].directions.phones[1].estimate===15);check(a.data.shops[0].directions.phones[2].value===0);check(a.data.shops[0].directions.phones[2].verified);check(a.data.shops[0].directions.phones[3].value===null);check(a.data.shops[0].directions.phones[3].estimate===10);
 for(const patch of [{divisor:0},{divisor:'4'},{weights:weights.slice(1)},{weights:[2,...weights.slice(1)]},{weights:['0',...weights.slice(1)]},{format:'q34-results-v1'}])check(R.daily({...plan,...patch},planScope).data===null);
 for(const k of keys)for(const v of [[0,10,[0,null,1.25],null],[310,-1,[0,null,1.25],0],[310,10,[0,null,1.25],-1],[310,10,[0,null,1.25]], [310,10,[0,'0',1.25],0]])check(R.daily({...plan,shops:[{...shop,directions:{...planDirs,[k]:v}}]},planScope).data===null);
 const sparseWeights=weights.slice();delete sparseWeights[1];check(R.daily({...plan,weights:sparseWeights},planScope).data===null);
 const overflow={...plan,weights:Array(31).fill(1),divisor:1,shops:[{...shop,directions:{...planDirs,phones:[Number.MAX_VALUE,Number.MAX_VALUE,[-Number.MAX_VALUE,0,0],null]}}]};check(R.daily(overflow,planScope).data===null);
 for(const [kind,ids] of [['eco',['phones','acc','serv','ins','credRev','creditApps','sellOut','combo','bp','packages','insuranceShare']],['op',['sim1','sim2','simT','mnp','shpd']]]){
  const metrics=Object.fromEntries(ids.map(k=>[k,{plan:0,fact:null,unit:k==='insuranceShare'?'percent':['phones','acc','serv','ins','credRev'].includes(k)?'rub':'count',sourceStatus:'observed'}]));
  const kpi={ok:true,format:'q34-kpi-v1',kind,period,asOf:'03.12.2026',shops:[{...shop,metrics}],unavailable:[{name:other.name,code:other.code,reason:'identity_unconfirmed'}],payrollConfirmed:false};
  a=R.kpi(kpi,scope,kind);check(a.state==='partial');check(a.data.shops[0].metrics[ids[0]].plan===0);check(a.data.shops[0].metrics[ids[0]].fact===null);check(a.data.missing[0].code===other.code);check(a.data.payrollConfirmed===false);
  for(const patch of [{kind:'unknown'},{period:'2026-11'},{asOf:'32.12.2026'},{payrollConfirmed:true},{unavailable:[]},{error:'forbidden'},{unavailable:[{name:shop.name,code:shop.code,reason:'identity_unconfirmed'}]},{unavailable:[{name:'wrong',code:other.code,reason:'identity_unconfirmed'}]},{shops:[{...shop,code:'999',metrics}]}])check(R.kpi({...kpi,...patch},scope,kind).data===null);
  for(const k of ids){
   for(const patch of [{plan:'0'},{fact:false},{fact:NaN},{unit:'wrong'},{sourceStatus:'guessed'},{fact:undefined}])check(R.kpi({...kpi,shops:[{...shop,metrics:{...metrics,[k]:{...metrics[k],...patch}}}]},scope,kind).data===null);
   const v=clone(kpi);delete v.shops[0].metrics[k];check(R.kpi(v,scope,kind).data===null);
   const raw={...kpi,shops:[{...shop,metrics:{...metrics,[k]:{...metrics[k],fact:-0.125,private:'secret'}}}]};a=R.kpi(raw,scope,kind);check(a.data.shops[0].metrics[k].fact===-0.125);check(a.data.shops[0].metrics[k].private===undefined);
  }
 }
}
let n=0;exercise(R,b=>{assert.equal(b,true,'assertion '+(n+1));n++;});
console.log('PASS '+n+' Q34 client report assertions');

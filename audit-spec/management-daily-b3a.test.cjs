'use strict';
const fs=require('node:fs'),path=require('node:path');
const a=fs.readFileSync(path.join(__dirname,'management-month-b2a.cjs'),'utf8');
const {daily}=require('./management-daily-b3a.cjs'),calc=require('../day-sheet-calculator.js');
const fixture=a.slice(0,a.indexOf('function run('))+a.slice(a.indexOf('function run('),a.indexOf('module.exports=')).replace('const build=(s=snap,t=scope,f=null)=>month(s,t,f),o=build();','return {snap,scope};\n const build=(s=snap,t=scope,f=null)=>month(s,t,f),o=build();')+'\nreturn run();';
function run(){
 const {snap,scope:baseScope}=new Function(fixture)(),scope={...baseScope,canPlan:true},ids=['phones','acc','serv','sim','ins'];
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;},clone=x=>JSON.parse(JSON.stringify(x));
 snap.calendar.goalsCumulative=Array.from({length:31},(_,i)=>i===30?null:(i+1)/31);
 const inputs={period:snap.period,asOf:snap.asOf,day:snap.day,divisor:4,weights:snap.calendar.goalsCumulative.slice(),shops:snap.shops.map(r=>({shop:clone(r.shop),directions:Object.fromEntries(ids.map(k=>[k,{monthly:r.directions[k].monthly,base:4,pivot:[0,1,2,3,4,5,6,7,8,9],override:null}]))}))};
 const req=(mode='dayres',day=1,selection=null)=>({mode,day,selection});
 const read=(r=req(),s=snap,i=r.mode==='dayplan'?inputs:null,p=scope)=>daily(s,i,p,r,calc);
 const d=read();ck(d.rows.length===11,'all shops');ck(d.format==='management-dayres-audit-v1','day result format');
 for(const k of ids){const t=d.scopeTotals[k];ck(t.subtotal===15&&t.known===3&&t.unknown===8,'observed totals');ck(t.fact===null&&t.plan===null&&t.pct===null&&!t.complete,'unconfirmed totals');ck(d.rows[0].directions[k].observed===0,'zero fact kept');ck(d.rows[1].directions[k].observed===-5,'return kept');ck(d.rows[3].directions[k].observed===null,'missing not zero');ck(d.rows[0].directions[k].unit===(k==='sim'?'count':'rub'),'units');
 ck(read(req('dayres',2)).scopeTotals[k].subtotal===null,'empty day');
 for(const s of scope.shops){const x=read(req('dayres',1,s.code));ck(x.rows.length===1&&x.rows[0].shop.code===s.code,'filter');ck(x.scopeTotals[k].subtotal===15,'scope invariant');}}
 ck(read(req('dayres',11))===null,'future results denied');ck(read(req('dayres',1,'foreign'))===null,'foreign filter');ck(read(req('dayres',0))===null,'day 0');ck(read(req('dayres',32))===null,'day 32');ck(read(req('dayres',1),snap,inputs)===null,'result rejects plan inputs');
 const plan=read(req('dayplan',1));ck(plan.rows[0].directions.phones.status==='zero_monthly'&&plan.rows[0].directions.phones.estimate===null,'zero monthly no fabricated plan');
 const direct=calc.build({format:'inputs-v1',period:'12.2026',asOf:snap.asOf,day:snap.day,weights:inputs.weights,divisor:inputs.divisor,shops:inputs.shops.map(r=>({name:r.shop.code,label:r.shop.code,directions:Object.fromEntries(ids.filter(k=>r.directions[k].monthly>0).map(k=>{const p=r.directions[k];return [k,[p.monthly,p.base,p.pivot,p.override]];}))}))});
 for(let day=1;day<=30;day++){const p=read(req('dayplan',day));for(let i=1;i<11;i++)for(const k of ids){const r=p.rows[i].directions[k],q=direct.shops[i].directions[k][day-1];ck(r.estimate===q.value,'legacy parity');ck(r.plan===null&&r.pct===null&&!r.complete,'audit not confirmed');ck(r.status===(day>10?'future_base':'legacy_complete_inputs'),'state');}}
 ck(read(req('dayplan',31)).rows[1].directions.phones.status==='missing_weight','31 no weight');ck(read(req('dayplan',31)).scopeTotals.phones.subtotal===null,'31 no estimate');
 const partial=clone(inputs);partial.shops[1].directions.phones.pivot[0]=null;ck(read(req('dayplan',2),snap,partial).rows[1].directions.phones.status==='legacy_partial_inputs','partial pivot');
 const override=clone(inputs);override.shops[1].directions.phones.override=0;ck(read(req('dayplan',10),snap,override).rows[1].directions.phones.estimate===0,'zero override');ck(read(req('dayplan',10),snap,override).rows[1].directions.phones.status==='legacy_override','override state');
 ck(read(req('dayplan',9),snap,override).rows[1].directions.phones.status!=='legacy_override','override current only');
 ck(read(req('dayplan',1),snap,inputs,{...scope,canPlan:false})===null,'plan permission');ck(!!read(req(),snap,null,{...scope,canPlan:false}),'results without plan right');
 const local=clone(snap);local.role='УТТ';local.shops=local.shops.slice(0,2);const localInputs=clone(inputs);localInputs.shops=localInputs.shops.slice(0,2);const localScope={...scope,role:'УТТ',shops:scope.shops.slice(0,2)};
 ck(read(req(),local,null,localScope).scopeTotals.phones.subtotal===-5,'local result');ck(read(req('dayplan',1),local,localInputs,localScope).rows.length===2,'local plan');ck(read(req(),snap,null,localScope)===null,'overscope');
 for(const [label,mut] of [
 ['wrong weights',x=>x.weights[0]=.5],['divisor zero',x=>x.divisor=0],['wrong date',x=>x.asOf='09.12.2026'],['wrong day',x=>x.day=9],['wrong period',x=>x.period='2026-11'],['missing shop',x=>x.shops.pop()],['duplicate',x=>x.shops[1]=x.shops[0]],['foreign',x=>x.shops[0].shop.code='foreign'],['monthly mismatch',x=>x.shops[1].directions.phones.monthly=1],['negative base',x=>x.shops[1].directions.phones.base=-1],['negative override',x=>x.shops[1].directions.phones.override=-1],['pivot NaN',x=>x.shops[1].directions.phones.pivot[0]=NaN],['pivot length',x=>x.shops[1].directions.phones.pivot.pop()],['extra field',x=>x.secret='x']
 ]){const x=clone(inputs);mut(x);ck(read(req('dayplan',1),snap,x)===null,label);}
 for(const [label,mut] of [
 ['fake fact',x=>x.shops[0].directions.phones.fact=0],['fake observation',x=>x.shops[0].directions.phones.days[0].observation='unknown'],['fake sum',x=>x.shops[0].directions.phones.observedSubtotal=4],['fake count',x=>x.shops[0].directions.phones.observedDays=2],['serving',x=>x.servingReady=true],['complete',x=>x.sourceComplete=true],['wrong brand',x=>x.shops[0].shop.brand='other'],['wrong role',x=>x.role='СП'],['duplicate row',x=>x.shops[1]=x.shops[0]],['missing metric',x=>delete x.shops[0].directions.sim]
 ]){const x=clone(snap);mut(x);ck(read(req(),x)===null,label);}
 console.log('PASS '+n+' management daily audit assertions');return n;
}
module.exports={run};
if(require.main===module)run();

'use strict';
const client=require('./management-daily-client-b3c.cjs'),{daily}=require('./management-daily-b3a.cjs'),calc=require('../day-sheet-calculator.js');
function run(){
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;},clone=x=>JSON.parse(JSON.stringify(x));
 const ids=['phones','acc','serv','sim','ins'],date=d=>String(d).padStart(2,'0')+'.12.2026',asOf=date(10),rights={png:true,text:true,xlsx:true};
 const shops=Array.from({length:11},(_,i)=>({name:i===0?'=formula':'Салон '+i,code:'S'+i,brand:'т2'}));
 const weights=Array.from({length:31},(_,i)=>i===30?null:(i+1)/31);
 function fixture(role,count){
 const list=shops.slice(0,count),scope={period:'2026-12',role,shops:list,canPlan:true},expected={...scope,canResults:true};
 const snapshot={format:'management-snapshot-audit-v1',period:scope.period,asOf,day:10,role,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:weights,conversionDaily:Array(31).fill(1/31)},shops:list.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map(k=>{const values=[0,-5,20],v=values[i]??null,days=Array.from({length:10},(_,j)=>({day:j+1,value:j===0?v:null,observation:j===0&&v!==null?'observed_raw':'unknown',comparison:j===0&&v!==null?'matched':'both_absent'}));return [k,{unit:k==='sim'?'count':'rub',monthly:i===0?0:100,planState:'matched',days,observedDays:v===null?0:1,observedSubtotal:v,fact:null,pct:null,forecast:null,complete:false}]}))}))};
 const inputs={period:scope.period,asOf,day:10,divisor:4,weights,shops:list.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map(k=>[k,{monthly:i===0?0:100,base:4,pivot:[0,1,2,3,4,5,6,7,8,9],override:i===1?0:null}]))}))};
 return {scope,expected,snapshot,inputs};
 }
 for(const [role,count] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,count);
 for(const mode of ['dayres','dayplan'])for(let d=1;d<=(mode==='dayres'?10:31);d++){
 const request={mode,date:date(d),asOf},dto=daily(f.snapshot,mode==='dayplan'?f.inputs:null,f.scope,{mode,day:d,selection:null},calc);
 ck(!!client.read(dto,f.expected,request),'real candidate accepted');
 ck(client.read(dto,{...f.expected,[mode==='dayplan'?'canPlan':'canResults']:false},request)===null,'independent deny');
 ck(!!client.read(dto,{...f.expected,[mode==='dayplan'?'canResults':'canPlan']:false},request),'independent allow');
 for(const selection of [null,...f.scope.shops.map(s=>s.code)])for(const id of ids){
 const v=client.view(dto,f.expected,request,selection,id,false);
 ck(v&&v.rows.length===(selection===null?count:1),'scope rows');
 ck(v.scopeTotals[id].subtotal===dto.scopeTotals[id].subtotal,'scope total invariant');
 ck(v.selectedTotals[id].expected===v.rows.length,'selected coverage');
 ck(v.chart===null&&v.underFilterEnabled===false,'no fabricated grade');
 for(const kind of ['png','text','xlsx']){
 const m=client.exportModel(dto,f.expected,request,selection,id,false,kind,rights);
 ck(m&&m.table.rows.length===v.rows.length+1+(selection===null?0:1),'export scoped');
 ck(m.table.rows.every(r=>r[7]===null&&r[8]===null&&r[9]===null),'export no confirmed values');
 ck(client.exportModel(dto,f.expected,request,selection,id,false,kind,{...rights,[kind]:false})===null,'export denied');
 }
 const full=client.exportModel(dto,f.expected,request,selection,id,true,'xlsx',rights);
 ck(full.table.rows.length===5*(v.rows.length+1+(selection===null?0:1)),'full direction export');
 }
 }
 }
 const f=fixture('ТМ',11),r={mode:'dayres',date:date(1),asOf},dto=daily(f.snapshot,null,f.scope,{mode:r.mode,day:1,selection:null},calc);
 const accept=x=>client.read(x,f.expected,r);
 for(const [label,mut] of [
 ['wrong date',x=>x.date=date(2)],['wrong asof',x=>x.asOf=date(9)],['wrong role',x=>x.role='СП'],['ready',x=>x.servingReady=true],['complete',x=>x.sourceComplete=true],['payroll',x=>x.payrollConfirmed=true],['foreign',x=>x.rows[0].shop.code='bad'],['duplicate',x=>x.rows[1]=x.rows[0]],['missing row',x=>x.rows.pop()],['selected',x=>x.selection='S0'],['unknown to zero',x=>x.rows[3].directions.phones.observed=0],['fake fact',x=>x.rows[0].directions.phones.fact=0],['fake pct',x=>x.rows[0].directions.phones.pct=0],['plan leak',x=>x.rows[0].directions.phones.estimate=1],['wrong unit',x=>x.rows[0].directions.sim.unit='rub'],['fake total',x=>x.scopeTotals.phones.subtotal=99],['fake count',x=>x.selectedTotals.phones.known=99],['extra token',x=>x.token='secret'],['missing direction',x=>delete x.rows[0].directions.sim],['nan',x=>x.rows[0].directions.phones.observed=NaN]
 ]){const a=clone(dto);mut(a);ck(accept(a)===null,label);}
 ck(client.view(dto,f.expected,r,'bad','phones',false)===null,'foreign filter');
 ck(client.view(dto,f.expected,r,null,'bad',false)===null,'foreign metric');
 ck(client.exportModel(dto,f.expected,r,null,'phones',false,'xlsx',null)===null,'default deny');
 ck(client.exportModel(dto,f.expected,r,null,'phones',false,'xlsx',{...rights,other:true})===null,'extra right');
 const m=client.exportModel(dto,f.expected,r,null,'phones',false,'xlsx',rights);
 ck(m.table.rows[0][3]===0&&m.table.rows[1][3]===-5&&m.table.rows[3][3]===null,'typed zero negative null');
 ck(client.exportText(dto,f.expected,r,null,'phones',false,rights).includes("'=formula\t"),'formula paste escaped');
 const p={mode:'dayplan',date:date(10),asOf},plan=daily(f.snapshot,f.inputs,f.scope,{mode:p.mode,day:10,selection:null},calc);
 for(const [label,mut] of [['negative',x=>x.rows[1].directions.phones.estimate=-1],['invented zero',x=>x.rows[0].directions.phones.estimate=0],['status mismatch',x=>x.rows[1].directions.phones.status='missing_weight'],['future state',x=>x.rows[1].directions.phones.status='future_base'],['result leak',x=>x.rows[1].directions.phones.observed=10],['confirmed plan',x=>x.rows[1].directions.phones.plan=0]]){const a=clone(plan);mut(a);ck(client.read(a,f.expected,p)===null,label);}
 ck(plan.rows[1].directions.phones.estimate===0&&plan.rows[1].directions.phones.status==='legacy_override','zero override preserved');
 return n;
}
module.exports={run};
if(require.main===module)console.log('PASS '+run()+' daily client audit assertions');

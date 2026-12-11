'use strict';
const {details}=require('./management-sales-details-c1d.cjs');
function run(details,code){
 let checks=0,cases=0;const eq=(a,b,msg)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('details '+checks+' '+msg+' '+JSON.stringify([a,b]));},ck=(x,msg)=>eq(!!x,true,msg),sum=x=>x.length?x.reduce((a,b)=>a+b,0):null,ids=['phones','acc','serv','sim','ins'],groups=['Телефоны и планшеты','Аксессуары','Услуги','Сим-карты','Страхование и защита'];
 const legacy=Function(code+'\nreturn {owner:RAW_.TM,agg:salesAgg_};')();
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const day of [1,10,31])for(const mode of ['matched','missing','zero','conflict','noPlan','denied'])for(const seed of [0,1,2]){
 const shops=Array.from({length:n},(_,i)=>({code:'S'+i,name:'Demo '+i,brand:'т2'})),asOf=String(day).padStart(2,'0')+'.12.2026',canPlan=mode!=='denied',planAsOf=canPlan&&mode!=='noPlan'?'11.12.2026':null,s={period:'2026-12',role,shops,ownerTag:'owner',canDetails:true,canPlan,receiptAsOf:asOf,planAsOf},rows=[];
 const exclusions=[{product:'blocked',flag:1},{product:'blank',flag:null},{product:'conflict',flag:0},{product:'conflict',flag:1}];
 for(const [i,sh] of shops.entries()){
 for(let j=0;j<5;j++)if((seed+i+j)%3!==0)rows.push({shop:sh.code,ownerTag:'owner',day,group:groups[j],product:j===2?'service other':'product',quantity:i-seed,amount:(i-seed)*1.25});
 if(i%2===0)rows.push({shop:sh.code,ownerTag:'owner',day:1,group:'нет',product:'Смартфон Демо',quantity:1,amount:0},{shop:sh.code,ownerTag:'owner',day:1,group:'нет',product:'Чехол смартфон Демо',quantity:1,amount:100});
 for(const product of ['blocked','blank','conflict'])rows.push({shop:sh.code,ownerTag:'owner',day,group:'Сим-карты',product,quantity:product==='blocked'?9:seed-i,amount:99});
 rows.push({shop:sh.code,ownerTag:'owner',day,group:'Услуги',product:'услуга ЦУП',quantity:1,amount:900});
 }
 const plan=planAsOf?{asOf:planAsOf,basisDay:11,weights:Array.from({length:31},(_,i)=>i%3===0?0:i%3===1?null:.05),cumulative:Array.from({length:31},(_,i)=>i===10?.4:null),shops:shops.map((sh,i)=>({shop:sh.code,directions:Object.fromEntries(ids.map((id,j)=>[id,mode==='missing'&&i===0?{monthly:null,state:'unconfirmed'}:mode==='conflict'&&i===0?{monthly:null,state:'conflict'}:{monthly:mode==='zero'?0:101+i+j,state:'matched'}]))}))}:null;
 const p={period:s.period,day,asOf,sourceComplete:false,receipts:rows,exclusions,plan};
 for(const selection of [null,...shops.map(sh=>sh.code)]){
 const q={selection},out=details(p,s,q),chosen=shops.filter(sh=>selection===null||sh.code===selection),chosenRows=rows.filter(r=>chosen.some(sh=>sh.code===r.shop));cases++;
 ck(out,'valid');eq(out.directions.length,5,'five directions');eq(out.filters,shops,'filter scope');eq(out.asOf,asOf,'receipt date');eq(out.servingReady,false,'no serving');eq(out.sourceComplete,false,'no source confirmation');eq(Object.hasOwn(out,'planAsOf'),canPlan,'plan rights');
 const raw=chosenRows.map(r=>({g:r.group,n:r.product,tm:legacy.owner,s:shops.find(sh=>sh.code===r.shop).name,e:'',d:String(r.day).padStart(2,'0')+'.12.2026',q:r.quantity,k:r.amount,c:''})),agg=legacy.agg({rows:raw,excl:{blocked:1,blank:'',conflict:0}});
 for(const [i,id] of ids.entries()){
 const d=out.directions[i];eq(d.id,id,'order');eq(d.rows.map(r=>r.shop),chosen,'selected scope');eq(d.unit,id==='sim'?'count':'rub','units');
 const values=chosen.map(sh=>Array.from({length:31},(_,j)=>j>=day?null:agg.cards[id]?.[sh.name]?.[j+1]??null));
 for(const [k,r] of d.rows.entries()){eq(r.values,values[k],'actual legacy daily parity');eq(r.observedSubtotal,sum(values[k].filter(v=>v!==null)),'raw subtotal');eq(r.knownDays,values[k].filter(v=>v!==null).length,'coverage');eq(r.fact,null,'unconfirmed fact');eq(r.forecast,null,'unconfirmed forecast');eq(Object.hasOwn(r,'plan'),canPlan,'row plan rights');}
 eq(d.observedSubtotal,sum(values.flat().filter(v=>v!==null)),'scope signed sum');eq(d.knownCells,values.flat().filter(v=>v!==null).length,'known');eq(d.expectedCells,chosen.length*day,'expected');eq(d.fact,null,'no fact');eq(d.forecast,null,'no forecast');
 const monthly=plan&&chosen.every(sh=>plan.shops.find(x=>x.shop===sh.code).directions[id].monthly!==null)?sum(chosen.map(sh=>plan.shops.find(x=>x.shop===sh.code).directions[id].monthly)):null,base=monthly===null?null:monthly*.4,target=base===null?null:id==='sim'?Math.ceil(base-1e-9):Math.round(base);
 if(canPlan){eq(d.plan.monthly,monthly,'selected plan not global');eq(d.plan.target,target,'legacy reference rounding');eq(d.plan.observedGap,target===null||d.observedSubtotal===null?null:target-d.observedSubtotal,'gap');eq(d.plan.observedForecastPct,base!==null&&base>0&&d.observedSubtotal!==null?d.observedSubtotal/base*100:null,'forecast reference');eq(d.plan.confirmed,false,'provisional');}else eq(Object.hasOwn(d,'plan'),false,'no plan');
 for(const [j,r] of d.daily.entries()){const v=values.map(x=>x[j]).filter(x=>x!==null),future=j>=day,observed=sum(v);eq(r.observed,observed,'daily total');eq(r.state,future?'future':v.length?'observed':'unknown','daily state');eq(r.known,future?null:v.length,'daily known');eq(r.expected,future?null:chosen.length,'daily expected');eq(r.fact,null,'no daily fact');eq(Object.hasOwn(r,'reference'),canPlan,'daily plan rights');if(canPlan){const w=plan?.weights[j]??null,dp=monthly===null||w===null?null:monthly*w;eq(r.reference.plan,dp,'weighted reference');eq(r.reference.observedClosurePct,!future&&observed!==null&&dp!==null&&dp>0?observed/dp*100:null,'closure only observed');}}
 }
 eq(out.diagnostics.recognizedNoGroupPhones,chosenRows.filter(r=>r.group==='нет'&&r.product.startsWith('Смартфон')).length,'recognized phones');eq(out.diagnostics.conflictingSim,chosen.length,'duplicate flag diagnostic');eq(out.diagnostics.excludedSim,chosen.length,'excluded SIM');
 }
 }
 const sh={code:'a',name:'A',brand:'x'},s={period:'2026-12',role:'ТМ',shops:[sh],ownerTag:'owner',canDetails:true,canPlan:false,receiptAsOf:'10.12.2026',planAsOf:null},p={period:s.period,asOf:s.receiptAsOf,day:10,sourceComplete:false,receipts:[{shop:'a',ownerTag:'owner',day:1,group:'нет',product:'Смартфон Демо',quantity:1,amount:0}],exclusions:[],plan:null},q={selection:null};
 const mutations=[x=>x.receipts[0].shop='foreign',x=>x.receipts[0].ownerTag='foreign',x=>x.receipts[0].day=11,x=>x.receipts[0].amount=NaN,x=>x.receipts[0].quantity=Infinity,x=>x.receipts[0].employee='private',x=>x.receipts=Array(1),x=>x.sourceComplete=true,x=>x.asOf='09.12.2026',x=>x.plan={},x=>x.exclusions=[{product:'x',flag:2}],x=>x.receipts[0].product=''];
 for(const mutate of mutations){const a=JSON.parse(JSON.stringify(p));mutate(a);eq(details(a,s,q),null,'reject malformed');}
 eq(details(p,{...s,canDetails:false},q),null,'denied');eq(details(p,s,{selection:'foreign'}),null,'foreign filter');eq(details(p,{...s,shops:[sh,sh]},q),null,'duplicate scope');eq(details({...p,receipts:[{...p.receipts[0],amount:Number.MAX_VALUE},{...p.receipts[0],amount:Number.MAX_VALUE}]},s,q),null,'overflow');
 return {checks,cases,negativeCases:16};
}
module.exports={run};
if(require.main===module)console.log(run(details,require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../Code.gs'),'utf8')));

'use strict';
const {reconcile}=require('./management-staff-reconcile-b6b.cjs');
function runTests(project,staffContribution){
 let checks=0;const eq=(a,b)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('assert '+checks+' '+JSON.stringify([a,b]));};
 const metrics=['phones','acc','serv','sim','ins'],groups=['Телефоны и планшеты','Аксессуары','Услуги','Сим-карты','Страхование и защита'];
 for(const role of ['ТМ','РТТ','УТТ'])for(const day of [1,10,31])for(let seed=0;seed<12;seed++)for(const size of [1,2,3]){
 const shops=Array.from({length:size},(_,i)=>({code:'s'+i,name:'Salon '+i,brand:'b'})),s={period:'2026-12',role,ownerTag:'owner',shops,canStaff:true};
 const persons=['Test One','Test Two','Test Three','Test Four','Test Five','Test Six'];
 const p={period:s.period,day,asOf:String(day).padStart(2,'0')+'.12.2026',sourceComplete:false,roster:shops.flatMap(sh=>persons.slice(0,5).map(name=>({name,shop:sh.code}))),exclusions:[{product:'blocked',flag:1},{product:'blank',flag:null},{product:'conflict',flag:0},{product:'conflict',flag:1}],schedule:shops.flatMap((sh,i)=>[{name:persons[0],shop:sh.code,hours:i===size-1?20:5,role:'СП',included:true},{name:persons[1],shop:sh.code,hours:10,role:'СП',included:true},{name:persons[2]+' extra',shop:sh.code,hours:1,role:'СП',included:true},{name:persons[4],shop:sh.code,hours:9,role:'ТМ',included:true}]),receipts:shops.flatMap((sh,i)=>persons.flatMap((name,j)=>groups.map((group,k)=>({name,shop:sh.code,ownerTag:'owner',day,group,product:k===2?'service other':'product',quantity:seed-i-j,amount:seed+i-j-k}))))};
 for(const selection of [null,...shops.map(sh=>sh.code)]){
 const out=project(p,s,{selection},staffContribution),chosen=shops.filter(sh=>selection===null||sh.code===selection);
 eq(!!out,true);eq(out.comparison.rows.length,chosen.length);eq(out.comparison.primaryBasis,'authorized_schedule_candidate_not_global');eq(out.comparison.shares,null);eq(out.local.rows.some(r=>r.name===persons[5]),false);
 for(const sh of chosen)for(let k=0;k<metrics.length;k++){const a=out.comparison.rows.find(r=>r.shop.code===sh.code).metrics[k],rr=p.receipts.filter(r=>r.shop===sh.code&&r.group===groups[k]);const val=r=>k===3?r.quantity:r.amount;eq(a.receiptLocal,rr.reduce((x,r)=>x+val(r),0));eq(a.states.reduce((x,r)=>x+(r.observed??0),0),a.receiptLocal);eq(a.states.reduce((x,r)=>x+r.count,0),persons.length);eq(a.fact,null);eq(a.share,null);
 const find=state=>a.states.find(r=>r.state===state);
 eq(find('loose_only').count,1);eq(find('missing_schedule').count,2);eq(find('unmatched_roster').count,1);
 eq(find('ambiguous_schedule').count,size>1?1:0);
 const last=shops.at(-1).code,expected=sh.code===last?'same':selection===null?'moved':'outside_selection';
 eq(find(expected).count,(size===1?2:1));
 const target=sh.code===last?chosen.reduce((acc,x)=>acc+val(p.receipts.find(r=>r.shop===x.code&&r.name===persons[0]&&r.group===groups[k])),0):null;
 eq(a.primaryWithinSelected,size===1?target+val(rr[1]):target);
 }
 eq(project(p,{...s,canStaff:false},{selection},staffContribution),null);
 eq(project({...p,receipts:[...p.receipts,{...p.receipts[0],shop:'FOREIGN'}]},s,{selection},staffContribution),null);
 eq(project({...p,receipts:[...p.receipts,{...p.receipts[0],ownerTag:'FOREIGN'}]},s,{selection},staffContribution),null);
 eq(project({...p,schedule:[...p.schedule,{...p.schedule[0],shop:'FOREIGN'}]},s,{selection},staffContribution),null);
 eq(project({...p,receipts:[...p.receipts,{...p.receipts[0],day:day+1}]},s,{selection},staffContribution),null);
 eq(project({...p,receipts:[...p.receipts,{...p.receipts[0],amount:Infinity}]},s,{selection},staffContribution),null);
 const edge={...p,receipts:['blocked','blank','conflict'].map(product=>({...p.receipts[0],shop:chosen[0].code,group:'Сим-карты',product,quantity:0}))},e=project(edge,s,{selection},staffContribution);
 eq(e.comparison.diagnostics.exclusionConflictSelected,1);eq(e.comparison.rows[0].metrics[3].receiptLocal,0);eq(e.comparison.rows[0].metrics[3].states.reduce((a,b)=>a+b.count,0),2);
 const empty=project({...p,receipts:[]},s,{selection},staffContribution);eq(empty.comparison.rows.every(r=>r.metrics.every(m=>m.receiptLocal===null&&m.primaryWithinSelected===null)),true);
 }
 }
 return checks;
}
console.log('staff reconciliation assertions: '+runTests(reconcile,undefined));

function edgeTests(reconcile){
 const s={period:'2026-12',role:'ТМ',ownerTag:'owner',shops:[{code:'a',name:'A',brand:'x'},{code:'b',name:'B',brand:'x'}],canStaff:true};const p={period:s.period,day:10,asOf:'10.12.2026',sourceComplete:false,roster:[{name:'Test One',shop:'a'}],schedule:[{name:'Test One',shop:'b',hours:10,role:'СП',included:true}],receipts:[{name:'Test One',shop:'a',ownerTag:'owner',day:10,group:'нет',product:'Смартфон test',quantity:1,amount:123}],exclusions:[]};
 let count=0;const eq=(a,b)=>{count++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('edge '+count);};
 let x=reconcile(p,s,{selection:null});eq(x.comparison.rows[0].metrics[0].states.find(v=>v.state==='unverified_primary_roster').observed,123);eq(x.comparison.rows[1].metrics[0].primaryWithinSelected,null);
 const selected=reconcile(p,s,{selection:'a'});eq(selected.comparison.rows[0].metrics[0].states.find(v=>v.state==='outside_selection').observed,123);
 const p2={...p,receipts:[...p.receipts,{...p.receipts[0],name:'Outside Person',shop:'b',amount:654321}]};eq(reconcile(p2,s,{selection:'a'}),selected);
 eq(JSON.stringify(selected).includes('Outside Person'),false);eq(JSON.stringify(selected).includes('654321'),false);
 eq(reconcile({...p,schedule:[...p.schedule,{...p.schedule[0],name:'test one'}]},s,{selection:null}).comparison.rows[0].metrics[0].states.find(v=>v.state==='ambiguous_schedule').count,1);
 eq(reconcile({...p,receipts:Array(1)},s,{selection:null}),null);
 eq(reconcile({...p,exclusions:[{product:'x',flag:2}]},s,{selection:null}),null);
 eq(reconcile({...p,receipts:[{...p.receipts[0],group:'Услуги',product:'услуга ЦУП'}]},s,{selection:null}).comparison.rows[0].metrics[2].receiptLocal,null);
 return count;
}
console.log('staff reconciliation edge assertions: '+edgeTests(reconcile));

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

// Independent decision evidence, exact historical functions with synthetic I/O.
function legacyDecisionCases(code,reconcile,cards){
 let checks=0;const eq=(a,b,label)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('decision '+checks+' '+label+' '+JSON.stringify([a,b]));};
 const shops=[{code:'a',name:'A',brand:'x'},{code:'b',name:'B',brand:'x'}],ownerTag='demo',base={period:'2026-12',role:'ТМ',ownerTag,shops},day=10,asOf='10.12.2026',P='Demo Multi',F='Demo Fallback',T='Demo Tie',L='Demo Alias Full',R='Demo Alias',M='Demo Missing';
 const rows=Array.from({length:15},()=>Array(88).fill(''));
 rows[0][4]='12';rows[0][7]='2026';rows[0][9]='1';rows[0][10]='2';
 const sch=(r,name,days)=>{rows[r][2]='1';rows[r][4]=name;for(const d of days)rows[r][8+d]='I';};
 rows[1][0]='A';rows[1][2]='№';sch(2,P,[1,10,11]);rows[3][0]='B';rows[3][2]='№';sch(4,P,[1,2,10]);sch(5,R,[2,3]);sch(6,'Demo Alias Other',[4,5,6]);
 const idx=s=>[...s].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
 const hour=(r,name,s,h)=>{for(const [col,val] of [['CB','СП'],['CC',name],['CD',s],['CE',h],['CI',1],['CJ',h]])rows[r][idx(col)]=String(val);};
 hour(7,P,'A',5);hour(8,P,'B',20);hour(9,T,'A',10);hour(10,T,'B',10);hour(11,L,'B',10);hour(12,M,'A',10);
 const agg={empSalons:{[P]:{A:1,B:1},[F]:{A:1,B:1},[L]:{A:1}},empDays:{[P]:{1:1,2:1,10:1},[F]:{1:1,2:1,3:1},[L]:{1:1}},ecards:{pzu:{[P]:{A:{1:2,10:2},B:{2:3}},[F]:{A:{1:1},B:{2:1,3:1}},[L]:{A:{1:3}}}}};
 const facts={'demo multi':{phones:150},'demo tie':{phones:20},'demo alias first':{phones:60},'demo alias second':{phones:90}};
 const util={formatDate:(_d,_tz,fmt)=>({M:'12',yyyy:'2026',d:'11'})[fmt]};
 const legacy=Function('Utilities','sheetRows','aggregate','facts',code+'\n'+`
 cached_=(_key,_ttl,fn)=>fn(); salesModel_=()=>aggregate; empFacts_=()=>facts;
 creditRows_=()=>({rows:[]}); dlMonthPlanFor_=()=>null;
 sheetByName_=(ss,name)=>name===RAW_.GRAFIK?ss.sheet:null;
 const sheet={getDataRange:()=>({getDisplayValues:()=>sheetRows.map(r=>r.slice())}),getLastRow:()=>sheetRows.length,getLastColumn:()=>88,getRange:()=>({getDisplayValues:()=>sheetRows.map(r=>r.slice())})};
 const ss={sheet,getSheetByName:n=>n===CONFIG.SHEET_SCHEDULE?sheet:null,getSpreadsheetTimeZone:()=>'Europe/Moscow'};
 return {schedule:readScheduleRaw_(ss),cards:want=>cardsByEmp_(ss,want),dl:()=>dlModel_(ss)};
 `)(util,rows,agg,facts);
 eq(legacy.schedule.cal.today,11,'legacy date cutoff');eq(legacy.schedule.people['demo multi'].done,5,'legacy counts same day in both salons and includes day 10');
 const staff=[{id:'p',name:P,shops:['a','b']},{id:'f',name:F,shops:['a','b']},{id:'l',name:L,shops:['a']}];
 const product='Внешний аккумулятор',cardRows=[...Array.from({length:2},()=>({shop:'a',employee:'p',day:1})),...Array.from({length:2},()=>({shop:'a',employee:'p',day:10})),...Array.from({length:3},()=>({shop:'b',employee:'p',day:2})),{shop:'a',employee:'f',day:1},{shop:'b',employee:'f',day:2},{shop:'b',employee:'f',day:3},...Array.from({length:3},()=>({shop:'a',employee:'l',day:1}))].map(r=>({...r,product,quantity:1,ownerTag}));
 const cardPacket={period:base.period,day,asOf,sourceComplete:false,rows:cardRows,schedule:[[1,10,11],[1,2,10]].flatMap((ds,i)=>ds.map(d=>({employee:'p',shop:i?'b':'a',day:d,shift:'I'})))};
 const cardScope={...base,staff,canCards:true,canStaff:true};
 const legacyCard=legacy.cards({a:true}).find(r=>r.title==='ПЗУ'),legacyAll=legacy.cards({a:true,b:true}).find(r=>r.title==='ПЗУ');
 const byName=(r,name)=>r.rows.find(x=>x.name===name.split(' ').slice(0,2).join(' ')),byId=(r,id)=>r.rows.find(x=>x.employee.id===id);
 const local=cards(cardPacket,cardScope,{by:'emp',selection:'a'}).cards.find(r=>r.id==='pzu'),full=cards(cardPacket,cardScope,{by:'emp',selection:null}).cards.find(r=>r.id==='pzu');
 eq(byName(legacyCard,P).n,4,'legacy selected count');eq(byId(local,'p').observedSubtotal,4,'local selected count');eq(byName(legacyCard,P).days,5,'legacy denominator global');eq(byId(local,'p').days,1,'local scoped cutoff');eq(byId(full,'p').days,3,'full scoped cutoff');eq(byName(legacyAll,P).days,5,'legacy full denominator');eq(byId(local,'p').perShift,4,'local observed ratio');
 eq(byName(legacyCard,F).days,3,'legacy global receipt fallback');eq(byId(local,'f').days,1,'local receipt fallback');eq(byName(legacyCard,L).days,3,'legacy loose alias last wins');eq(byId(local,'l').days,1,'local fallback no loose identity');eq(byId(local,'l').confirmedPerShift,null,'no confirmed shifts');
 const dl=legacy.dl().rows,legacyDL=name=>dl.find(x=>x.name===name);
 eq(legacyDL(P).tt,'B','legacy primary largest hours');eq(legacyDL(P).fact.phones,150,'legacy global employee fact');eq(legacyDL(T).tt,'A','legacy tie first salon');eq(legacyDL(L).fact.phones,60,'legacy loose fact first wins');eq(legacyDL(M).fact.phones,0,'legacy missing fact zero');
 const p={period:base.period,day,asOf,sourceComplete:false,roster:[{name:P,shop:'a'},{name:P,shop:'b'},{name:T,shop:'a'},{name:L,shop:'a'},{name:M,shop:'a'}],schedule:[{name:P,shop:'a',hours:5},{name:P,shop:'b',hours:20},{name:T,shop:'a',hours:10},{name:T,shop:'b',hours:10},{name:R,shop:'b',hours:10}].map(r=>({...r,role:'СП',included:true})),receipts:[{name:P,shop:'a',amount:100},{name:P,shop:'b',amount:50},{name:T,shop:'a',amount:20},{name:L,shop:'a',amount:60}].map(r=>({...r,day,ownerTag,group:'Телефоны и планшеты',product:'Смартфон Демо',quantity:1})),exclusions:[]};
 const scope={...base,canStaff:true},all=reconcile(p,scope,{selection:null}),selected=reconcile(p,scope,{selection:'a'}),metric=(v,code)=>v.comparison.rows.find(r=>r.shop.code===code).metrics.find(m=>m.metric==='phones'),state=(m,k)=>m.states.find(x=>x.state===k).observed;
 eq(metric(all,'a').receiptLocal,180,'receipt-local A');eq(metric(all,'b').receiptLocal,50,'receipt-local B');eq(metric(all,'b').primaryWithinSelected,150,'verified scoped candidate primary');eq(state(metric(all,'a'),'moved'),100,'cross salon');eq(state(metric(all,'a'),'ambiguous_schedule'),20,'tie not guessed');eq(state(metric(all,'a'),'loose_only'),60,'alias not guessed');eq(metric(selected,'a').primaryWithinSelected,null,'selected primary allocation withheld');eq(state(metric(selected,'a'),'outside_selection'),100,'other salon blocked');eq(metric(selected,'a').share,null,'no unapproved share');eq(metric(selected,'a').fact,null,'no unapproved fact');
 return {checks,legacyShift:5,localSelectedShift:1,localFullShift:3,legacyPrimaryPhone:150,localReceiptA:180,localReceiptB:50};
}
console.log('legacy decision cases',legacyDecisionCases(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../Code.gs'),'utf8'),reconcile,require('./management-cards-b5a.cjs').cards));

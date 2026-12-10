'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const c=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),c);
let n=0;const eq=(a,b)=>{assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));n++;};
const user=(name,roleTitle,manager=false)=>({name,key:c.norm_(name),roleTitle,manager,reset:false});
const tm=user('Миллер Демо','ТМ',true),sp=user('Сотрудник Свой Тест','СП'),ptt=user('Сотрудник Другой Тест','ПТТ'),shop={key:'демо',name:'Демо',code:'001',brand:'блн',owner:tm.key};
const roster=[sp,ptt].map(x=>({key:x.key,name:x.name,role:x.roleTitle}));
const context=(u=sp)=>({user:u,access:[tm,sp,ptt],scope:{user:u,owner:tm,shops:[shop],work:{salon:shop.name,salonKey:shop.key,hours:10,salonHours:10,salonCount:1}},ownHours:[],period:'2026-12',bookId:'private-id'});
const rank=(people=roster)=>({ok:true,format:'q34-rating-v1',period:'2026-12',asOf:'10.12.2026',sourceStatus:'partial_observed',nominations:c.q34RatingNominations_(people.map((p,i)=>({name:p.name,all:100-i,smart:10,acc:0,screen:2,serv:0,ins:0,sim:1})),true)});
let out=c.q34SellerRatingProject_(context(),rank(),roster);
eq(out.format,'q34-seller-rating-v1');eq(out.nominations.length,7);eq(out.nominations[0].rows[0],{name:'Сотрудник Свой',me:true,score:100,place:1});eq(out.nominations[1].tieUnresolved,true);eq(out.nominations[1].rows.map(x=>x.place),[1,1]);eq(out.nominations[2].rows,[]);eq(out.nominations[0].leaderConfirmed,false);eq(out.profile.name,sp.name);eq(JSON.stringify(out).includes(ptt.name),false);eq(JSON.stringify(out).includes('private-id'),false);eq(JSON.stringify(out).includes('001'),false);
eq(c.q34SellerRatingProject_(context(),rank(),[sp]),null);
const duplicate={...ptt,name:'Сотрудник Свой Другой',key:c.norm_('Сотрудник Свой Другой')};eq(c.q34SellerRatingProject_(context(),rank(),[sp,duplicate]),null);
eq(c.q34SellerRatingProject_(context(tm),rank(),roster),null);
const long=Array.from({length:26},(_,i)=>user('Демо '+String(i).padStart(2,'0')+' Тест','СП'));long.push(sp);out=c.q34SellerRatingProject_(context(),rank(long),long);eq(out.nominations[0].totalObserved,27);eq(out.nominations[0].shown,25);eq(out.nominations[0].rows.at(-1).me,true);eq(out.nominations[0].rows.at(-1).place,27);
const index={valid:true,shops:[shop]},hours=[['магазин','сотрудник','факт','магазин ут','итого'],['Демо',sp.name,10,'Демо',10]];
// Scope reader is independently tested with the real personal/team scope functions.
const scoped=c.q34PersonalScope_(sp,[tm,sp,ptt],index,[],hours);
const cx={...context(),scope:scoped,ownHours:hours.slice(1)};
eq(!!scoped,true);eq(c.q34SellerRatingOwner_(cx,index,hours,[])?.owner.user.key,tm.key);eq(c.q34SellerRatingOwner_(cx,{valid:true,shops:[{...shop,owner:'foreign'}]},hours,[]),null);eq(c.q34SellerRatingOwner_(cx,index,[hours[0],['Демо',sp.name,11,'Демо',11]],[]),null);
{
 const peer=user('Участник Второй Тест','ПТТ'),absent=user('Участник Безстрок Тест','СП');
 const access=[tm,sp,peer,absent],hh=[hours[0],...access.filter(u=>!u.manager).map(u=>['Демо',u.name,10,'Демо',10])];
 const owner={user:tm,access,index,bookId:'synthetic-source',period:'2026-12'};
 const head=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
 const row=(u,g,amount,qty=1,name='Тест товар',day='09.12.2026')=>[g,name,'','Миллер','Демо',u.name,'synthetic-receipt',day,'Наличные',qty,amount];
 const grid=[head,row(sp,'Телефоны и планшеты',100.25),row(sp,'Аксессуары',20,2,'Защитная пленка'),row(sp,'Услуги',30),row(sp,'Страхование и защита',40),row(sp,'Сим-карты',9999,3,'SIM обычная'),row(sp,'Сим-карты',9999,8,'SIM исключенная'),row(sp,'Услуги',900,1,'Услуга ЦУП'),row(peer,'Аксессуары',0)];
 const excl=c.q34RatingExclusions_([['Номенклатура','Исключение'],['SIM исключенная',1]]);
 const calculate=(gg=grid,ee=excl,oo=owner)=>c.q34RatingProject_(oo,hh,gg,'10.12.2026','Europe/Moscow',ee);
 const actual=calculate(),nom=id=>actual.nominations.find(x=>x.id===id);
 eq(actual.rows.map(r=>r.turnover),[190.25,0]);
 for(const [id,score] of [['all',190.25],['smart',100.25],['acc',20],['screen',2],['serv',30],['ins',40],['sim',3]])eq(nom(id).rows[0].score,score);
 eq(actual.rows.some(r=>r.name===absent.name),false);
 eq(nom('acc').rows.some(r=>r.name===peer.name),false);
 eq(calculate(grid,null).nominations.find(x=>x.id==='sim').sourceStatus,'unavailable');
 eq(calculate(grid,null).rows,actual.rows);
 eq(calculate([head]).sourceStatus,'unavailable');
 eq(calculate([['wrong header']]),null);
 eq(calculate([...grid,row(sp,'Аксессуары',-10)]).rows[0].turnover,180.25);
 eq(calculate([...grid,row(sp,'Аксессуары',500,1,'Тест','09.11.2026')]).rows,actual.rows);
 for(const patch of [{3:'Другой ТМ'},{4:'Чужой салон'},{7:'11.12.2026'},{7:'31.12.2026'},{7:'31.02.2026'},{9:'1'},{10:Infinity}]){
  const invalid=Object.assign(row(sp,'Аксессуары',1),patch);
  eq(calculate([...grid,invalid]).rows.map(r=>r.name),[peer.name]);
 }
 const projected=c.q34SellerRatingProject_({...cx,access},actual,c.q34TeamRoster_(owner,hh));
 eq(projected.nominations[0].totalObserved,2);
 eq(projected.nominations[0].shown,2);
 eq(projected.nominations[0].ownObserved,true);
 eq(JSON.stringify(projected).includes('synthetic-receipt'),false);
 eq(JSON.stringify(projected).includes(absent.name),false);
 const client=require('../q34-client-rating.js');
 eq(client.sellerRanking(JSON.parse(JSON.stringify(projected)),'2026-12','СП',name=>name===sp.name).state,'partial');
 const tied=c.q34RatingNominations_([
  {name:'Альфа Тест',all:100.25},{name:'Бета Тест',all:100.25},{name:'Гамма Тест',all:80},{name:'Дельта Тест',all:80},{name:'Елена Тест',all:0},{name:'Яков Тест',all:-1}
 ],false)[0];
 eq(tied.rows.map(r=>r.place),[1,1,3,3,5,6]);
 eq(tied.leaderCandidate,null);
 eq(tied.tieUnresolved,true);
 eq(tied.leaderConfirmed,false);
 const fractional=c.q34RatingNominations_([{name:sp.name,all:100.1},{name:peer.name,all:100.2}],false)[0];
 eq(fractional.rows.map(r=>r.score),[100.2,100.1]);
 eq(fractional.rows.map(r=>r.place),[1,2]);
 const legacy=c.ratingsFor_([
  {name:sp.name,metrics:[{key:'acc',fact:100,pct:50}]},
  {name:peer.name,metrics:[{key:'acc',fact:100,pct:90}]}
 ],sp.key,null);
 eq(legacy.acc.map(r=>r.name),[c.short_(peer.name),c.short_(sp.name)]);
 eq(legacy.acc.map(r=>r.place),[1,2]);
 eq(c.q34RatingNominations_([{name:sp.name,acc:100},{name:peer.name,acc:100}],true).find(x=>x.id==='acc').rows.map(r=>r.place),[1,1]);
 const cut=rank(long);cut.nominations[0]=c.q34RatingNominations_(long.map(p=>({name:p.name,all:100})),false)[0];
 const cutOut=c.q34SellerRatingProject_(context(),cut,long);
 eq(cutOut.nominations[0].totalObserved,27);
 eq(cutOut.nominations[0].shown,25);
 eq(cutOut.nominations[0].rows.every(r=>r.place===1),true);
 eq(cutOut.nominations[0].rows.at(-1).me,true);
 eq(client.sellerRanking(JSON.parse(JSON.stringify(cutOut)),'2026-12','СП',name=>name===sp.name).state,'partial');
 eq(c.q34RatingExclusions_([['Исключение',''],['Демо SIM',1],['Демо SIM',1]]),null);
 eq(c.q34RatingExclusions_([['Исключение',''],['Демо SIM',0]]),null);
 const legacyContext=vm.createContext({});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),legacyContext);
 legacyContext.dlModel_=()=>({rows:[
  {name:sp.name,plan:{acc:200.2},fact:{acc:100.1},fc:{},day:{},rem:{},tt:'Демо',planH:100,factH:50},
  {name:peer.name,plan:{acc:400.8},fact:{acc:100.2},fc:{},day:{},rem:{},tt:'Демо',planH:100,factH:50}
 ]});
 const legacyPeople=legacyContext.readPlanRaw_({});
 eq(legacyPeople.map(p=>p.metrics.find(m=>m.key==='acc').fact),[100,100]);
 eq(legacyPeople.map(p=>p.metrics.find(m=>m.key==='acc').pct),[50,25]);
 eq(legacyContext.ratingsFor_(legacyPeople,sp.key,null).acc.map(r=>r.name),[c.short_(sp.name),c.short_(peer.name)]);
 eq(c.q34RatingNominations_([{name:sp.name,acc:100.1},{name:peer.name,acc:100.2}],false).find(x=>x.id==='acc').rows.map(r=>r.name),[peer.name,sp.name]);
 const registry=Array.from({length:37},(_,i)=>['Демо SIM '+i,1]);
 registry.push(['Демо SIM 0',1],['Демо SIM 1',1],['Демо SIM 1',1],['Демо SIM 1',1]);
 eq(registry.length,41);
 eq(Object.keys(c.q34RatingExclusions_([['Номенклатура','Исключение'],...registry])).length,37);
 eq(c.q34RatingExclusions_([['Исключение',''],...registry]),null);
 eq(c.q34RatingExclusions_([['Номенклатура','Исключение'],...registry,['Демо SIM 1',0]]),null);
 eq(c.q34RatingExclusions_([['Номенклатура','Исключение'],...registry,['Демо SIM 1','1']])['демо sim 1'],1);
 const liveShape=[['Исключение',''],...registry];
 const before=JSON.stringify(liveShape),adapt=(g=liveShape,s='legacy-exclusion-a1-v1')=>c.q34RatingExclusionsSchema_(g,s);
 eq(Object.keys(adapt()).length,37);
 eq(JSON.stringify(liveShape),before);
 eq(c.q34RatingExclusions_(liveShape),null);
 eq(adapt(liveShape,'named-columns-v1'),null);
 eq(adapt([['Номенклатура','Исключение'],...registry],'named-columns-v1'),c.q34RatingExclusions_([['Номенклатура','Исключение'],...registry]));
 eq(adapt(liveShape,'unknown'),null);
 eq(c.q34RatingExclusionsSchema_(liveShape,undefined),null);
 for(const header of [['исключение',''],['Исключение',' '],['Исключение',null],['Исключение'],['Исключение','','']])eq(adapt([header,...registry]),null);
 for(const tail of [['Демо SIM 1',0],['Демо SIM 1',''],['',1],['Другой',2],['Другой',NaN],['#REF!',1],['Новая',1,'лишнее']])eq(adapt([...liveShape,tail]),null);
 eq(adapt([['Исключение',''],['Товар 0',0],['Товар пусто','']]),{'товар 0':0,'товар пусто':''});
 eq(adapt([['Исключение',''],['__proto__',1]])['__proto__'],1);
 eq(adapt([Object.freeze(['Исключение','']),Object.freeze(['Демо SIM',1])]),{'демо sim':1});
 eq(adapt([['Исключение',''],...Array.from({length:60000},()=>['',''])]),null);

 // d8a: compare real legacy source reader/aggregator with the candidate on the same
 // synthetic input. Only the common observed population; no change to either policy.
 const parityContext=vm.createContext({});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),parityContext);
 parityContext.cached_=(_key,_ttl,read)=>read();
 parityContext.Utilities={getUuid:()=> 'synthetic-read-id'};
 const oldRegistry=[['Исключение',''],['SIM исключенная',1]];
 const adapter=(gg,rr=oldRegistry)=>{
  const raw={getLastRow:()=>gg.length,getRange:()=>({getValues:()=>gg.slice(1)})};
  const registry={getLastRow:()=>rr.length,getRange:()=>({getValues:()=>rr})};
  parityContext.sheetByName_=(_ss,name)=>name==='Группа товаров'?raw:name==='Сим исключения'?registry:null;
  return {getSpreadsheetTimeZone:()=> 'Europe/Moscow'};
 };
 const common=[...grid,row(sp,'Аксессуары',-5.15,1,'Тест возврат'),row(sp,'Аксессуары',3.4,1,'Защитное стекло'),row(sp,'Аксессуары',3.4,1,'Защитное стекло'),row(sp,'нет',10.2,1,'Смартфон Демо'),row(sp,'Сим-карты',0,-1,'SIM обычная'),row(sp,'Услуги',500,1,'Тест','09.11.2026')];
 const sheet=adapter(common),legacyRows=parityContext.salesRows_(sheet),legacyAgg=parityContext.salesAgg_(legacyRows);
 const checkedEx=c.q34RatingExclusionsSchema_(oldRegistry,'legacy-exclusion-a1-v1');
 const candidate=calculate(common,checkedEx);
 const oldFact=legacyAgg.emp[sp.name];
 const oldValues={smart:oldFact.phones,acc:oldFact.acc,serv:oldFact.serv,ins:oldFact.ins,sim:oldFact.sim,screen:parityContext.screenQty_(sheet)(sp.name),all:oldFact.phones+oldFact.acc+oldFact.serv+oldFact.ins};
 for(const [id,value] of Object.entries(oldValues)){
  const observed=candidate.nominations.find(x=>x.id===id).rows.find(r=>r.name===sp.name);
  eq(!!observed,true);eq(Math.abs(observed.score-value)<1e-8,true);
 }
 eq(oldValues.sim,2);eq(oldValues.screen,4);
 eq(legacyRows.rows.length,common.length-1); // identical line values are not deduplicated
 eq(legacyAgg.month,12);eq(legacyAgg.year,2026);
 eq(candidate.nominations.find(x=>x.id==='all').leaderConfirmed,false);
 eq(calculate(common,null).nominations.find(x=>x.id==='sim').sourceStatus,'unavailable');
 // Explicitly preserve known non-equivalence, not a permission expansion.
 const textMoney=Object.assign(row(sp,'Аксессуары',1),{10:'1 393,00'});
 const legacyText=parityContext.salesAgg_(parityContext.salesRows_(adapter([...common,textMoney])));
 eq(Math.abs(legacyText.emp[sp.name].acc-oldFact.acc-1393)<1e-8,true);
 eq(calculate([...common,textMoney],checkedEx).rows.some(r=>r.name===sp.name),false);
 const foreignInsurance=Object.assign(row(sp,'Страхование и защита',15),{3:'Другой ТМ',4:'Чужая точка'});
 const legacyForeign=parityContext.salesAgg_(parityContext.salesRows_(adapter([...common,foreignInsurance])));
 eq(legacyForeign.emp[sp.name].ins,oldFact.ins+15);
 eq(calculate([...common,foreignInsurance],checkedEx).rows.some(r=>r.name===sp.name),false);

 // d8b: independent regression for observed rank-policy divergence. Synthetic
 // values only; no real person, plan, score or rank is copied into fixtures.
 const tieNames=['Демо Альфа Тест','Демо Бета Тест','Демо Гамма Тест','Демо Дельта Тест'];
 const tieFacts=[12,8,8,4],tiePlans=[24,32,16,8],tieScreen=[6,3,3,1];
 parityContext.dlModel_=()=>({rows:tieNames.map((name,i)=>({name,plan:{ins:tiePlans[i],sim:tiePlans[i]},fact:{ins:tieFacts[i],sim:tieFacts[i]},fc:{},day:{},rem:{},tt:'Демо',planH:100,factH:50}))});
 const legacyTiePeople=parityContext.readPlanRaw_({});
 const legacyTie=parityContext.ratingsFor_(legacyTiePeople,'',name=>tieScreen[tieNames.indexOf(name)]);
 const candidateTie=c.q34RatingNominations_(tieNames.map((name,i)=>({name,ins:tieFacts[i],sim:tieFacts[i],screen:tieScreen[i]})),true);
 for(const id of ['screen','ins','sim']){
  const rows=candidateTie.find(x=>x.id===id);
  eq(legacyTie[id].map(r=>r.place),[1,2,3,4]);
  eq(rows.rows.map(r=>r.place),[1,2,2,4]);
  eq(rows.rows.map(r=>r.score),legacyTie[id].map(r=>r.score));
  eq(rows.leaderConfirmed,false);
  eq(rows.tieUnresolved,false); // tie below first place is not a first-place tie
  eq(rows.rows[0].name,tieNames[0]);
 }
 for(const id of ['ins','sim']){
  eq(legacyTie[id][1].name,c.short_(tieNames[2])); // higher raw pct wins a legacy tie
  eq(legacyTiePeople[2].metrics.find(m=>m.key===id).pct,50);
  eq(legacyTiePeople[1].metrics.find(m=>m.key===id).pct,25);
 }
 eq(legacyTie.screen[1].name,c.short_(tieNames[1])); // stable input order, no plan pct
 const almost=[{name:tieNames[0],ins:0.49},{name:tieNames[1],ins:0.5}];
 parityContext.dlModel_=()=>({rows:almost.map(x=>({name:x.name,plan:{ins:100},fact:{ins:x.ins},fc:{},day:{},rem:{},tt:'Демо'}))});
 eq(parityContext.ratingsFor_(parityContext.readPlanRaw_({}),'',null).ins.length,1);
 eq(c.q34RatingNominations_(almost,true).find(x=>x.id==='ins').rows.length,2);

 // d8c: compare private compatibility helper with real legacy reader and
 // per-nomination ranker. Full DL place is evidence, not recalculated over peers.
 const compNames=['Демо Альфа Тест','Демо Бета Тест','Демо Гамма Тест','Демо Дельта Тест'];
 const obs=[
  {name:compNames[0],smart:100.1,acc:8,serv:0,ins:8,sim:3,screen:2.4},
  {name:compNames[1],smart:100.2,acc:8,serv:0,ins:8,sim:3,screen:2.4},
  {name:compNames[2],smart:0.49,acc:0,serv:-1,ins:0,sim:0.49,screen:0.49},
  {name:compNames[3],smart:0,acc:0,serv:0,ins:0,sim:0,screen:0}
 ].map(x=>({...x,all:x.smart+x.acc+x.serv+x.ins}));
 const places=[3,1.5,null,2];
 const evidence=obs.map((x,i)=>({name:x.name,place:places[i],fact:Object.fromEntries(['smart','acc','serv','ins','sim','screen'].map(k=>[k,x[k]])),plan:{smart:i===0?200.2:400.8,acc:i===0?16:32,serv:100,ins:i===0?32:16,sim:i===0?6:12}}));
 const beforeCompat=JSON.stringify([obs,evidence]),compat=c.q34SellerLegacyCompatibility_(obs,evidence);
 eq(!!compat,true);eq(compat.basis,'legacy-common-observed-v1');eq(compat.provisional,true);eq(compat.payrollConfirmed,false);eq(compat.nominations.length,7);
 eq(JSON.stringify([obs,evidence]),beforeCompat);
 eq(compat,c.q34SellerLegacyCompatibility_(obs.slice().reverse(),evidence.slice().reverse()));
 const oldDL=evidence.map(e=>({name:e.name,place:e.place,plan:{...e.plan,phones:e.plan.smart},fact:{...e.fact,phones:e.fact.smart},fc:{},day:{},rem:{},tt:'Демо'})).sort((a,b)=>(a.place===null?1e9:a.place)-(b.place===null?1e9:b.place)||(a.name<b.name?-1:1));
 parityContext.dlModel_=()=>({rows:oldDL});
 const oldPeople=parityContext.readPlanRaw_({}),oldRanks=parityContext.ratingsFor_(oldPeople,'',name=>obs.find(x=>x.name===name).screen);
 const oldAll=oldPeople.slice().sort((a,b)=>parityContext.turnover_(a)!==parityContext.turnover_(b)?parityContext.turnover_(b)-parityContext.turnover_(a):(a.place||9999)-(b.place||9999)).map((p,i)=>({name:c.short_(p.name),score:Math.round(parityContext.turnover_(p)),place:i+1}));
 for(const nom of compat.nominations){
  eq(nom.leaderConfirmed,false);
  eq(nom.rows.map(r=>({...r,name:c.short_(r.name)})),nom.id==='all'?oldAll:oldRanks[nom.id].map(({name,score,place})=>({name,score,place})));
 }
 eq(compat.nominations[0].rows.map(r=>r.name),[compNames[1],compNames[0],compNames[3],compNames[2]]);
 eq(compat.nominations.find(x=>x.id==='smart').rows[0].name,compNames[0]);
 eq(compat.nominations.find(x=>x.id==='screen').rows.map(r=>r.name),[compNames[1],compNames[0],compNames[2]]);
 eq(compat.nominations.find(x=>x.id==='screen').rows.at(-1).score,0);
 eq(compat.nominations.find(x=>x.id==='sim').rows.length,2);
 const amend=(patch)=>evidence.map((e,i)=>i===0?{...e,...patch}:e);
 for(const invalid of [amend({place:undefined}),amend({place:0}),amend({place:1.2}),amend({place:Infinity}),amend({name:'Демо Чужой Тест'}),amend({name:compNames[1]}),amend({fact:{...evidence[0].fact,smart:100.2}}),amend({fact:{...evidence[0].fact,screen:undefined}}),amend({plan:{...evidence[0].plan,sim:undefined}}),amend({plan:{...evidence[0].plan,sim:-1}}),amend({plan:{...evidence[0].plan,sim:Infinity}}),evidence.slice(1),[...evidence,evidence[0]]])eq(c.q34SellerLegacyCompatibility_(obs,invalid),null);
 eq(c.q34SellerLegacyCompatibility_([],[]),null);
 eq(c.q34SellerLegacyCompatibility_(obs.map((x,i)=>i===0?{...x,all:x.all+1}:x),evidence),null);
 eq(c.q34SellerLegacyCompatibility_(obs.map((x,i)=>i===0?{...x,smart:NaN}:x),evidence),null);
 eq(c.q34SellerLegacyCompatibility_(obs,amend({plan:{...evidence[0].plan,smart:null}})).nominations.find(x=>x.id==='smart').rows[0].name,compNames[1]);
 eq(c.q34SellerLegacyCompatibility_(obs,amend({plan:{...evidence[0].plan,smart:0}})).nominations.find(x=>x.id==='smart').rows[0].name,compNames[1]);

 // d8d: full DL evidence retains newcomer/manager weights and ranks against
 // the full rated population, even if seller-facing projection is a subset.
 {
  const people=[['Демо А Первый','СП'],['Демо Б Второй','ПТТ'],['Демо В Новый','НОВИЧОК'],['Демо Г Руководитель','РТТ'],['Демо Д Руководитель','УТТ'],['Демо Е Безсмен','ПТТ']];
  const dirs=['smart','acc','serv','ins','sim'],plan=Object.fromEntries(dirs.map(d=>[d,600]));
  const snapshot={period:'2026-12',roster:people.map(([name,role])=>({name,role})),salons:[{name:'Демо А',plan},{name:'Демо Б',plan:{...plan}}],allocations:people.map(([name],i)=>({name,salon:i===4?'Демо Б':'Демо А',weight:i===3||i===4?30:100})),metrics:people.map(([name],i)=>({name,fact:{...Object.fromEntries(dirs.map(d=>[d,[40,40,90,900,900,20][i]])),screen:i},shiftPlan:20,shiftWorked:i===5?0:10,attachment:i===1?2:0,creditCount:i===0?1:0}))};
  snapshot.allocations.push({name:people[0][0],salon:'Демо Б',weight:100});
  const full=c.q34SellerLegacyEvidence_(snapshot),before=JSON.stringify(snapshot);
  eq(!!full,true);eq(full.basis,'legacy-full-dl-evidence-v1');eq(full.provisional,true);eq(full.payrollConfirmed,false);
  const old=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),old);
  const graph=Array.from({length:5},()=>Array(88).fill(''));
  for(const [i,p] of snapshot.roster.entries()){
   const a=snapshot.allocations.filter(x=>x.name===p.name);
   for(const [j,w] of a.entries()){const r=Array(88).fill('');r[4]=p.name;r[40]=j===0?snapshot.metrics[i].shiftPlan:0;r[77]=j===0?snapshot.metrics[i].shiftWorked:0;r[79]=p.role;r[80]=p.name;r[81]=w.salon;r[82]=w.weight;r[86]=1;r[87]=w.weight;graph.push(r);}
  }
  const header=Array(80).fill('');header[0]='Сотрудник';header[1]='Аттачмент';
  const attachment=snapshot.metrics.map(m=>[m.name,m.attachment]);
  old.cached_=(_key,_ttl,read)=>read();
  old.sheetByName_=(_ss,name)=>name==='График'?{getLastRow:()=>graph.length,getLastColumn:()=>88,getRange:()=>({getDisplayValues:()=>graph})}:name==='Показатели сотрудников'?{getLastRow:()=>attachment.length+3,getRange:(r)=>({getDisplayValues:()=>r===3?[header]:attachment})}:null;
  old.creditRows_=()=>({rows:snapshot.metrics.flatMap(m=>Array.from({length:m.creditCount},()=>['','',m.name,0]))});
  old.empFacts_=()=>Object.fromEntries(snapshot.metrics.map(m=>[old.norm_(m.name),{...m.fact,phones:m.fact.smart}]));
  old.dlMonthPlanFor_=(_ss,s)=>({...snapshot.salons.find(x=>x.name===s).plan,phones:plan.smart});
  const legacy=old.dlModel_({}).rows;
  eq(full.rows.map(r=>r.name),legacy.map(r=>r.name));
  for(const r of full.rows){
   const x=legacy.find(p=>p.name===r.name);
   eq(r.rated,x.rated);eq(r.score,x.score);eq(r.place,x.place);
   for(const d of dirs){const k=d==='smart'?'phones':d;eq(r.plan[d],x.plan[k]);eq(r.forecast[d],x.fc[k]);eq(r.ranks[d],x['rk_'+k]);}
  }
  eq(JSON.stringify(snapshot),before);
  eq(full.rows.find(r=>r.role==='НОВИЧОК').rated,true);
  eq(full.rows.filter(r=>['РТТ','УТТ'].includes(r.role)).every(r=>!r.rated&&r.place===null&&r.plan.smart>0),true);
  eq(full.rows.find(r=>r.name===people[5][0]).place,null);
  eq(Math.abs(full.rows.reduce((s,r)=>s+r.plan.smart,0)-1200)<1e-8,true);
  const selected=full.rows.filter(r=>r.name===people[0][0]||r.name===people[1][0]);
  const observed=selected.map(r=>({...r.fact,name:r.name,all:r.fact.smart+r.fact.acc+r.fact.serv+r.fact.ins}));
  eq(c.q34SellerLegacyCompatibility_(observed,selected).nominations.length,7);
  const edit=(k,v)=>({...snapshot,[k]:v});
  for(const invalid of [edit('roster',snapshot.roster.slice(0,-1)),edit('metrics',snapshot.metrics.slice(0,-1)),edit('allocations',snapshot.allocations.filter(a=>a.name!==people[5][0])),edit('allocations',[...snapshot.allocations,{name:'Демо Чужой',salon:'Демо А',weight:1}]),edit('salons',[...snapshot.salons,snapshot.salons[0]]),edit('roster',[...snapshot.roster,snapshot.roster[0]]),edit('metrics',snapshot.metrics.map((m,i)=>i?m:{...m,creditCount:undefined})),edit('metrics',snapshot.metrics.map((m,i)=>i?m:{...m,attachment:null})),edit('metrics',snapshot.metrics.map((m,i)=>i?m:{...m,shiftWorked:-1})),edit('metrics',snapshot.metrics.map((m,i)=>i?m:{...m,fact:{...m.fact,sim:undefined}})),edit('salons',snapshot.salons.map((s,i)=>i?s:{...s,plan:{...s.plan,acc:undefined}}))])eq(c.q34SellerLegacyEvidence_(invalid),null);
 }

 // d8e: actual source headers/column projections, both date encodings, full
 // population and independent read equality. These are synthetic data only.
 {
  const people=[['Демо А Первый','СП'],['Демо Б Второй','ПТТ'],['Демо В Новый','НОВИЧОК'],['Демо Г Руководитель','РТТ']];
  const creditHead=['Наименование ТТ','Дата оформления','ФИО сотрудника полностью','суммаКДиз1с'];
  const planHead=['Регион','ТМ','Бренд','Зона','Салон','SIM-карты итого за вычетом некорр ПД','SIM-карты 1 декада','SIM-карты 2 декада','Телефоны','Аксесс','Защита экрана шт','Носим электроника руб','Услуги','Страховки'];
  const b={schema:'legacy-dl-source-v1',period:'2026-12',asOf:'10.12.2026',tz:'Europe/Moscow',salesDateEncoding:'legacy-display-date-v1',simSchema:'legacy-exclusion-a1-v1',creditSource:'linked-december-v1',scopeSalons:['Демо'],
   access:[['Доступ','Сотрудник'],...people.map(([n,r])=>[r,n])],
   allocations:[['','Сотрудник','Салон','Часы план','Смены план','Часы факт','Смены факт','Учитывается','Итог план по часам'],...people.map(([n,r])=>[r,n,'Демо','100','20','50','10','1',r==='РТТ'?'30':'100'])],
   shifts:[['Сотрудник','смен','Смены факт'],...people.map(([n])=>[n,'20','10'])],
   plans:[planHead,['Демо регион','Миллер','БЛН','','Демо','330','','','330','33 000%','','','330','330']],
   attachment:[['Сотрудник','Аттачмент'],...people.map(([n],i)=>[n,i===1?'1,25':'0'])],
   localCredits:[],credits:[creditHead,['Демо','09.12.2026',people[0][0],10],['Демо другой','08.12.2026','Демо Другой Тест',50]],
   sales:[head,...people.flatMap(([n],i)=>[row({name:n},'Телефоны и планшеты',100+i),row({name:n},'Аксессуары',10,1,'Защитная пленка'),row({name:n},'Сим-карты',0,2,'SIM обычная'),row({name:n},'Сим-карты',0,3,'SIM исключенная')])],
   sim:[['Исключение',''],['SIM исключенная',1]]};
  const clone=v=>JSON.parse(JSON.stringify(v)),before=JSON.stringify(b),out=c.q34SellerLegacySourcePair_(b,clone(b));
  eq(!!out,true);eq(out.rows.length,4);eq(out.rows.find(r=>r.name===people[0][0]).plan.smart,100);
  eq(out.rows.find(r=>r.name===people[0][0]).plan.acc,100);
  eq(out.rows.find(r=>r.name===people[0][0]).fact.sim,2);
  eq(out.rows.find(r=>r.name===people[0][0]).creditCount,1);
  eq(out.rows.find(r=>r.name===people[1][0]).attachment,1.25);
  eq(out.rows.find(r=>r.role==='РТТ').plan.smart,30);
  eq(out.rows.find(r=>r.role==='РТТ').place,null);
  eq(out.rows.find(r=>r.role==='НОВИЧОК').rated,true);
  eq(JSON.stringify(b),before);
  const serial=clone(b);serial.salesDateEncoding='sheet-serial-v1';for(const r of serial.sales.slice(1))r[7]=(Date.UTC(2026,11,9)-Date.UTC(1899,11,30))/86400000+0.5;
  eq(c.q34SellerLegacySourcePair_(serial,clone(serial)),out);
  const local=clone(b);local.creditSource='local-v1';local.localCredits=clone(local.credits);eq(c.q34SellerLegacySourcePair_(local,clone(local)),out);
  const zeroCredit=clone(b);zeroCredit.credits=[creditHead];eq(c.q34SellerLegacySourcePair_(zeroCredit,clone(zeroCredit)).rows.every(r=>r.creditCount===0),true);
  const mutate=(f)=>{const a=clone(b);f(a);return a;};
  for(const f of [
   a=>a.sales.pop(),a=>a.attachment[1][1]='1,26',a=>a.credits.pop(),a=>a.plans[1][9]='33001%',a=>a.scopeSalons.push('Чужой'),
   a=>a.sales[1][10]=NaN,a=>a.sales[1][10]='100',a=>a.sales[1][7]='11.12.2026',a=>a.sales[1][7]='31.02.2026',
   a=>a.sales[1][4]='Чужой',a=>a.sales[1][5]='Демо Чужой',a=>a.simSchema='unknown',a=>a.sim.push(['SIM исключенная',0]),
   a=>a.credits[1][1]='01.11.2026',a=>a.localCredits.push(creditHead),a=>a.plans[1][9]='0',
   a=>a.attachment[1][1]='',a=>a.attachment.push(a.attachment[1]),a=>a.shifts[1][2]='нет',
   a=>a.allocations[1][8]='',a=>a.allocations[1][0]='ПТТ',a=>a.access.push(a.access[1]),
   a=>a.sales=a.sales.filter((r,i)=>i===0||r[5]!==people[0][0])
  ])eq(c.q34SellerLegacySourcePair_(b,mutate(f)),null);
  for(const f of [a=>a.plans[1][9]='0',a=>a.attachment[1][1]='',a=>a.localCredits.push(creditHead),a=>a.sales[1][10]='100',a=>a.sales=a.sales.filter((r,i)=>i===0||r[5]!==people[0][0])]){
   const invalid=mutate(f);eq(c.q34SellerLegacySourcePair_(invalid,clone(invalid)),null);
  }
  const peers=out.rows.filter(r=>['СП','ПТТ'].includes(r.role));eq(c.q34SellerLegacyCompatibility_(peers.map(r=>({...r.fact,name:r.name,all:r.fact.smart+r.fact.acc+r.fact.serv+r.fact.ins})),peers).nominations.length,7);
  // d8h: offline, strictly paired source contract; no shadow rows or live route.
  const legacyUser=user(people[0][0],'СП'),legacyPeer=user(people[1][0],'ПТТ'),legacyContext={...context(legacyUser),access:[tm,legacyUser,legacyPeer]},legacyOwnerScope={owner:tm.key,shops:[shop]};
  const legacyRoster=people.slice(0,2).map(([name,role])=>({name,key:c.norm_(name),role}));
  const legacyRaw=(bundle,rr=legacyRoster)=>{
   const evidence=c.q34SellerLegacySourcePair_(bundle,clone(bundle));
   const observed=evidence.rows.filter(r=>rr.some(p=>p.name===r.name)&&r.fact!==null).map(r=>({...r.fact,name:r.name,all:r.fact.smart+r.fact.acc+r.fact.serv+r.fact.ins}));
   const nominations=c.q34RatingNominations_(observed,true);
   return {ok:true,format:'q34-rating-v1',period:bundle.period,asOf:bundle.asOf,sourceStatus:'partial_observed',provisional:true,payrollConfirmed:false,nominations,rows:nominations[0].rows.map(r=>({place:r.place,name:r.name,turnover:r.score}))};
  };
  const legacyProject=(bundle=b,other=clone(bundle),raw=legacyRaw(bundle),ctx=legacyContext,rr=legacyRoster,os=legacyOwnerScope)=>c.q34SellerLegacyAuditProjection_(ctx,raw,rr,bundle,other,os);
  const legacyOut=legacyProject(),legacyClient=require('../q34-client-rating.js');
  const validate=(v,role='СП',actor=n=>n===legacyUser.name)=>legacyClient.legacySellerAudit(clone(v),b.period,role,actor);
  eq(legacyOut.format,'q34-seller-rating-legacy-audit-v1');
  eq(legacyOut.basis,'legacy-common-observed-v1');eq(legacyOut.auditOnly,true);eq(legacyOut.servingReady,false);eq(legacyOut.productionReady,false);
  eq(legacyOut.nominations.length,7);eq(legacyOut.nominations.every(n=>n.leaderConfirmed===false),true);
  eq(legacyOut.nominations[0].rows.map(r=>r.score),[111,110]);eq(legacyOut.nominations[0].rows.map(r=>r.place),[1,2]);
  eq(JSON.stringify(legacyOut).includes(people[1][0]),false);eq(JSON.stringify(legacyOut).includes(people[2][0]),false);
  eq(JSON.stringify(legacyOut).includes('creditCount'),false);eq(JSON.stringify(legacyOut).includes('private-id'),false);
  eq(validate(legacyOut).state,'partial');eq(validate(legacyOut).data.servingReady,false);eq(validate(legacyOut).data.leaderAwardsConfirmed,false);
  eq(legacyClient.sellerRanking(clone(legacyOut),b.period,'СП',n=>n===legacyUser.name).state,'invalid_response');
  eq(validate(c.q34SellerRatingProject_(legacyContext,legacyRaw(b),legacyRoster)).state,'invalid_response');
  eq(validate(legacyOut,'ПТТ').state,'invalid_response');eq(validate(legacyOut,'СП',()=>false).state,'scope_changed');
  const equalBundle=mutate(a=>{a.sales.find(r=>r[5]===people[1][0]&&r[0]==='Телефоны и планшеты')[10]=100;});
  const equalOut=legacyProject(equalBundle);
  eq(equalOut.nominations[0].rows.map(r=>r.score),[110,110]);eq(equalOut.nominations[0].rows.map(r=>r.place),[1,2]);eq(equalOut.nominations[0].equalDisplayedLeaders,true);
  eq(legacyRaw(equalBundle).nominations[0].rows.map(r=>r.place),[1,1]);eq(validate(equalOut).state,'partial');
  for(const change of [
   a=>a.format='q34-seller-rating-v1',a=>a.servingReady=true,a=>a.productionReady=true,a=>a.auditOnly=false,a=>a.payrollConfirmed=true,
   a=>a.nominations[0].leaderConfirmed=true,a=>a.nominations[0].rows[1].place=1,a=>a.nominations[0].rows[0].score=110.5,
   a=>a.nominations[0].rows[0].avatar='unsafe',a=>a.nominations[0].rows[0].name=people[0][0],
   a=>a.nominations[0].equalDisplayedLeaders=false,a=>a.nominations[0].ownObserved=false,a=>a.nominations[0].rows[0].me=!a.nominations[0].rows[0].me,
   a=>a.nominations[6].sourceStatus='unavailable',a=>a.profile.manager=true,a=>a.rawRows=[]
  ]){const bad=clone(equalOut);change(bad);eq(validate(bad).state,'invalid_response');}
  const badDate=legacyRaw(b);badDate.asOf='09.12.2026';eq(legacyProject(b,clone(b),badDate),null);
  const wrongScoreRank=legacyRaw(b);wrongScoreRank.nominations[0].rows[0].score+=1;eq(legacyProject(b,clone(b),wrongScoreRank),null);
  eq(legacyProject(b,mutate(a=>a.sales[1][10]+=1)),null);
  eq(legacyProject(b,clone(b),legacyRaw(b),{...legacyContext,scope:{...legacyContext.scope,shops:[{...shop,name:'Чужой'}]}}),null);
  eq(legacyProject(b,clone(b),legacyRaw(b),{...legacyContext,user:tm}),null);
  eq(legacyProject(b,clone(b),legacyRaw(b),legacyContext,legacyRoster.slice(1)),null);
  eq(legacyProject(b,clone(b),legacyRaw(b),{...legacyContext,access:[tm,legacyUser]}),null);
  eq(legacyProject(b,clone(b),legacyRaw(b),legacyContext,legacyRoster,{...legacyOwnerScope,owner:'foreign'}),null);
  eq(legacyProject(b,clone(b),legacyRaw(b),legacyContext,legacyRoster,{...legacyOwnerScope,shops:[shop,{...shop,name:'Вторая точка',code:'002'}]}),null);
  const twoShop=mutate(a=>{a.scopeSalons.push('Вторая точка');a.plans.push(a.plans[1].map((v,i)=>i===4?'Вторая точка':v));const second=a.allocations[2].slice();second[2]='Вторая точка';a.allocations.push(second);});
  const twoOwner={...legacyOwnerScope,shops:[shop,{...shop,name:'Вторая точка',key:'вторая точка',code:'002'}]};
  const twoResult=legacyProject(twoShop,clone(twoShop),legacyRaw(twoShop),legacyContext,legacyRoster,twoOwner);
  eq(twoResult?.format,'q34-seller-rating-legacy-audit-v1');
  eq(legacyProject(twoShop),null);
  const shadowOnlyBundle=mutate(a=>a.unmatchedSalesPolicy='quarantine-no-legacy-match-v1');
  eq(legacyProject(shadowOnlyBundle),null);eq(legacyProject(b,shadowOnlyBundle),null);
  eq(c.q34SessionRouteAllowed_('q34_seller_rating_legacy_audit_get'),false);
  // d8f: missing observations with zero worked shifts are not fabricated zeros;
  // the planned weights remain, and the historical forecast/place are null.
  const noWork=mutate(a=>{a.sales=a.sales.filter((r,i)=>i===0||r[5]!==people[0][0]);a.shifts[1][2]='0';});
  const noWorkResult=c.q34SellerLegacySourcePair_(noWork,clone(noWork)),missing=noWorkResult.rows.find(r=>r.name===people[0][0]);
  const noWorkAudit=legacyProject(noWork);
  eq(noWorkAudit?.nominations[0].ownObserved,false);eq(noWorkAudit?.nominations[0].totalObserved,1);eq(validate(noWorkAudit).state,'partial');
  eq(missing.fact,null);eq(missing.factState,'unobserved_no_work');eq(missing.place,null);eq(missing.score,null);
  eq(Object.values(missing.forecast),[null,null,null,null,null]);eq(missing.plan.smart,100);
  eq(noWorkResult.rows.find(r=>r.name===people[1][0]).plan.smart,100);
  eq(noWorkResult.rows.reduce((s,r)=>s+r.plan.smart,0),330);
  const workedMissing=clone(noWork);workedMissing.shifts[1][2]='1';eq(c.q34SellerLegacySourcePair_(workedMissing,clone(workedMissing)),null);
  const orphan=clone(noWork);orphan.sales.push(row({name:'Демо Посторонний Тест'},'Аксессуары',12));
  eq(c.q34SellerLegacySourcePair_(orphan,clone(orphan)),null);
  const shadow=clone(orphan);shadow.unmatchedSalesPolicy='quarantine-no-legacy-match-v1';
  const shadowOut=c.q34SellerLegacySourcePair_(shadow,clone(shadow));
  eq(shadowOut.shadowOnly,true);eq(shadowOut.provisional,true);eq(shadowOut.identityCoverage,{quarantinedRows:1,quarantinedNames:1,unobservedNoWork:1});
  eq(shadowOut.rows,noWorkResult.rows);eq(JSON.stringify(shadowOut).includes('Демо Посторонний'),false);
  eq(c.q34SellerLegacySourcePair_(orphan,shadow),null);
  const alias=clone(shadow);alias.sales[alias.sales.length-1][5]='Демо А ДругоеОтчество';
  eq(c.q34SellerLegacySourcePair_(alias,clone(alias)),null);
  const invalidShadow=clone(shadow);invalidShadow.sales[invalidShadow.sales.length-1][4]='Чужой';
  eq(c.q34SellerLegacySourcePair_(invalidShadow,clone(invalidShadow)),null);
  const unknownPolicy=clone(shadow);unknownPolicy.unmatchedSalesPolicy='ignore-all';eq(c.q34SellerLegacySourcePair_(unknownPolicy,clone(unknownPolicy)),null);
  const badShadow=clone(shadow);badShadow.sales[badShadow.sales.length-1][10]='12';eq(c.q34SellerLegacySourcePair_(badShadow,clone(badShadow)),null);
  const observedOnly=shadowOut.rows.filter(r=>r.fact!==null&&['СП','ПТТ'].includes(r.role));
  eq(c.q34SellerLegacyCompatibility_(observedOnly.map(r=>({...r.fact,name:r.name,all:r.fact.smart+r.fact.acc+r.fact.serv+r.fact.ins})),observedOnly).nominations.length,7);
  // d8g: cross-check only the verified seller scope; return aggregate diagnostics.
  const scopedRoster=shadowOut.rows.filter(r=>['СП','ПТТ'].includes(r.role)).map(r=>({name:r.name,key:c.norm_(r.name),role:r.role}));
  const observed=observedOnly.map(r=>({...r.fact,name:r.name,all:r.fact.smart+r.fact.acc+r.fact.serv+r.fact.ins}));
  const nominations=c.q34RatingNominations_(observed,true);
  const rawRank={ok:true,format:'q34-rating-v1',period:'2026-12',sourceStatus:'partial_observed',provisional:true,payrollConfirmed:false,nominations,rows:nominations[0].rows.map(r=>({place:r.place,name:r.name,turnover:r.score}))};
  const audit=c.q34SellerLegacyScopedAudit_(rawRank,shadowOut,scopedRoster);
  eq(!!audit,true);eq(audit.basis,'legacy-scoped-audit-v1');eq(audit.servingReady,false);eq(audit.shadowOnly,true);eq(audit.observedCount,1);eq(audit.categories.length,7);
  eq(JSON.stringify(audit).includes('Демо'),false);eq(JSON.stringify(audit).includes('creditCount'),false);
  eq(c.q34SellerLegacyScopedAudit_(rawRank,noWorkResult,scopedRoster).shadowOnly,false);
  const invalidRank=clone(rawRank);invalidRank.nominations[6].sourceStatus='unavailable';eq(c.q34SellerLegacyScopedAudit_(invalidRank,shadowOut,scopedRoster),null);
  const wrongScore=clone(rawRank);wrongScore.nominations[0].rows[0].score+=1;eq(c.q34SellerLegacyScopedAudit_(wrongScore,shadowOut,scopedRoster),null);
  const wrongTotal=clone(rawRank);wrongTotal.rows[0].turnover+=1;eq(c.q34SellerLegacyScopedAudit_(wrongTotal,shadowOut,scopedRoster),null);
  eq(c.q34SellerLegacyScopedAudit_(rawRank,shadowOut,[...scopedRoster,scopedRoster[0]]),null);
  eq(c.q34SellerLegacyScopedAudit_(rawRank,shadowOut,scopedRoster.map(r=>({...r,role:'РТТ'}))),null);
  eq(c.q34SellerLegacyScopedAudit_(rawRank,shadowOut,[]),null);
  const missingEvidence=clone(shadowOut);missingEvidence.rows=missingEvidence.rows.filter(r=>r.name!==scopedRoster[0].name);eq(c.q34SellerLegacyScopedAudit_(rawRank,missingEvidence,scopedRoster),null);
  const missingRank=clone(rawRank);missingRank.rows=[];eq(c.q34SellerLegacyScopedAudit_(missingRank,shadowOut,scopedRoster),null);


 }
 const novice=user('Участник Новый Тест','НОВИЧОК'),manager=user('Руководитель Тестовый Тест','РТТ',true);
 const schedule=Array.from({length:5},()=>[]);
 for(const [u,weight] of [[sp,100],[novice,100],[manager,30]]){
  const row=Array(88).fill('');
  row[4]=u.name;row[40]=100;row[44]=20;row[77]=20;
  row[79]=u.roleTitle;row[80]=u.name;row[81]='Демо';row[82]=100;row[86]=1;row[87]=weight;schedule.push(row);
 }
 const scheduleContext=vm.createContext({});
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),scheduleContext);
 scheduleContext.cached_=(_key,_ttl,read)=>read();
 scheduleContext.sheetByName_=(_ss,name)=>name==='График'?{getLastRow:()=>schedule.length,getLastColumn:()=>88,getRange:()=>({getDisplayValues:()=>schedule.map(r=>r.map(String))})}:null;
 scheduleContext.creditRows_=()=>({rows:[]});
 scheduleContext.empFacts_=()=>({});
 scheduleContext.dlMonthPlanFor_=()=>({sim:230,phones:230,acc:230,serv:230,ins:230});
 const allocation=scheduleContext.dlModel_({}).rows;
 eq(allocation.find(r=>r.name===sp.name).plan.acc,100);
 eq(allocation.find(r=>r.name===novice.name).plan.acc,100);
 eq(allocation.find(r=>r.name===manager.name).plan.acc,30);
 eq(allocation.reduce((sum,r)=>sum+r.plan.acc,0),230);
 eq(allocation.find(r=>r.name===novice.name).rated,true);
 eq(allocation.find(r=>r.name===manager.name).rated,false);
 const cc={...owner,access:[tm,sp,novice,manager]};
 const actualHours=[hh[0],[shop.name,sp.name,10,shop.name,10],[shop.name,novice.name,10,shop.name,10],[shop.name,manager.name,5,shop.name,5]];
 eq(c.q34TeamRoster_(cc,actualHours).map(r=>r.key),[sp.key]);
 eq(c.q34TeamRoster_(cc,[hh[0],['Чужая точка',sp.name,10,'Чужая точка',10]]),[]);
 eq(c.q34TeamRoster_(cc,[hh[0],[shop.name,sp.name,10,shop.name,12],['Чужая точка',sp.name,2,'Чужая точка',12]]),[]);
 const people=Array.from({length:18},(_,i)=>user('Кандидат '+String(i).padStart(2,'0')+' Тест',i===17?'СП':'ПТТ'));
 const completeHours=[hh[0],...people.flatMap((u,i)=>i===0?[['Другая точка',u.name,10,'Другая точка',10]]:i===1?[[shop.name,u.name,10,shop.name,15],['Другая точка',u.name,5,'Другая точка',15]]:[[shop.name,u.name,10,shop.name,10]])];
 const candidateContext={...owner,access:[tm,...people]},structural=c.q34TeamRoster_(candidateContext,completeHours);
 eq(structural.length,16);
 eq(structural.map(r=>r.key).includes(people[0].key),false);
 eq(structural.map(r=>r.key).includes(people[1].key),false);
 eq(structural.some(r=>r.key===people[17].key),true);
 eq(people.every(u=>c.pttHoursSummary_(hh[0],completeHours.slice(1),u.key)!==null),true);
 const multiSchedule=Array.from({length:5},()=>[]);
 for(let salon=1;salon<=11;salon++)for(const r of schedule.slice(5)){
  const copy=r.slice();copy[81]='Салон '+salon;multiSchedule.push(copy);
 }
 scheduleContext.sheetByName_=(_ss,name)=>name==='График'?{getLastRow:()=>multiSchedule.length,getLastColumn:()=>88,getRange:()=>({getDisplayValues:()=>multiSchedule.map(r=>r.map(String))})}:null;
 scheduleContext.dlMonthPlanFor_=(_ss,salon)=>{const amount=230*Number(salon.split(' ')[1]);return {sim:amount,phones:amount,acc:amount,serv:amount,ins:amount};};
 const multi=scheduleContext.dlModel_({}).rows;
 for(const dir of ['sim','phones','acc','serv','ins'])eq(Math.abs(multi.reduce((sum,r)=>sum+r.plan[dir],0)-230*66)<1e-8,true);
}
// d7: real seller-only snapshot, explicit configuration and raw source identity.
{
 const named=[['Номенклатура','Исключение'],['SIM тест',1]],legacy=[['Исключение',''],['SIM тест',1]];
 const sheet=(grid=legacy,id=123,name='Сим исключения',cols=2)=>({getName:()=>name,getSheetId:()=>id,getLastRow:()=>grid.length,getLastColumn:()=>cols,getRange:(a,b,n,w)=>{eq([a,b,n,w],[1,1,grid.length,2]);return {getValues:()=>grid};}});
 const snap=(config,sheets=[sheet()])=>c.q34SellerRatingExclusionsSnapshot_({getSheets:()=>sheets},config);
 eq(c.q34SellerRatingSchemaConfig_({getProperty:()=>null}),null);
 eq(c.q34SellerRatingSchemaConfig_({getProperty:k=>k==='Q34_SELLER_RATING_SIM_SCHEMA'?'legacy-exclusion-a1-v1':null}),'legacy-exclusion-a1-v1');
 eq(snap(null).exclusions,null);
 eq(snap(null,[sheet(named)]).exclusions,{'sim тест':1});
 eq(snap('named-columns-v1',[sheet(named)]).state,'parsed');
 eq(snap('legacy-exclusion-a1-v1').exclusions,{'sim тест':1});
 eq(snap('legacy-exclusion-a1-v1',[sheet(named)]).exclusions,null);
 for(const version of ['', 'unknown','LEGACY-EXCLUSION-A1-V1'])eq(snap(version).exclusions,null);
 eq(snap('legacy-exclusion-a1-v1',[]).exclusions,null);
 eq(snap('legacy-exclusion-a1-v1',[sheet(),sheet(legacy,124)]).exclusions,null);
 eq(snap('legacy-exclusion-a1-v1',[sheet(legacy,123,'другой лист')]).exclusions,null);
 eq(snap('legacy-exclusion-a1-v1',[sheet(legacy,123,'Сим исключения',1)]).exclusions,null);
 eq(snap('legacy-exclusion-a1-v1',[sheet([...legacy,['SIM тест',0]])]).exclusions,null);
 const one=snap('legacy-exclusion-a1-v1'),two=snap('legacy-exclusion-a1-v1',[sheet([...legacy,['SIM тест',1]])]);
 eq(one.exclusions,two.exclusions);eq(JSON.stringify(one)===JSON.stringify(two),false);
 eq(JSON.stringify(one)===JSON.stringify(snap('legacy-exclusion-a1-v1',[sheet(legacy,124)])),false);
 eq(snap('legacy-exclusion-a1-v1',[{...sheet(),getRange:()=>{throw Error('unavailable')}}]).exclusions,null);
}
let flag='1',guest='1',auth=0,reads=0,mode='',actor=sp,simConfig=null;
c.ss_=()=>({});c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_SELLER_RATING_ENABLED'?flag:k==='Q34_GUEST_ENABLED'?guest:k==='Q34_SELLER_RATING_SIM_SCHEMA'?simConfig:null})};
c.q34PersonalContext_=(_ss,t)=>{auth++;if(t!=='token'||mode==='logout'&&auth===3)return {error:'auth'};if(mode==='disable'&&auth===3)flag='0';if(mode==='schema_second'&&auth===2||mode==='schema_last'&&auth===3)simConfig='legacy-exclusion-a1-v1';const x=context(actor);if(mode==='scope'&&auth===2)x.scope.shops=[{...shop,code:'999'}];return x;};
c.q34SellerRatingRead_=(_ss,x)=>{reads++;return {out:c.q34SellerRatingProject_(x,rank(),roster),signature:mode==='source'&&reads===2?'changed':'same'};};
const req={action:'q34_seller_rating_get',token:'token'},run=(m='',r=req)=>{mode=m;auth=reads=0;return c.q34SellerRatingRoute_(r);};
eq(run().ok,true);eq(auth,3);eq(reads,2);eq(run('scope').error,'scope_changed');eq(run('source').error,'source_changed');eq(run('logout').error,'auth');eq(run('disable').error,'feature_disabled');flag='1';eq(run('',{...req,owner:tm.key}).error,'bad_request');eq(auth,0);
eq(run('schema_second').error,'source_changed');simConfig=null;eq(run('schema_last').error,'source_changed');simConfig=null;
actor=tm;eq(run().error,'forbidden');eq(reads,0);actor=user('Демо Новичок','НОВИЧОК');eq(run().error,'forbidden');actor=ptt;eq(run().ok,true);actor=sp;flag='0';eq(run().error,'feature_disabled');eq(auth,0);flag='1';guest='0';eq(run().error,'feature_disabled');eq(c.q34SessionRouteAllowed_('q34_seller_rating_get'),true);

// Synthetic photo test: no real account, storage, or photo data.
const photosRead={out:c.q34SellerRatingProject_(context(),rank(),roster),photoRoster:roster,signature:'demo'};
eq(c.q34SellerRatingPhotoSelection_(context(),photosRead,'all'),[{name:'Сотрудник Другой',account:ptt.key,role:'ПТТ',active:true}]);
eq(c.q34SellerRatingPhotoSelection_(context(),photosRead,'acc'),[]);
eq(c.q34SellerRatingPhotoSelection_(context(),photosRead,'bad'),null);
eq(c.q34SellerRatingPhotoSelection_(context(tm),photosRead,'all'),null);
eq(c.q34SellerRatingPhotoSelection_(context(),{...photosRead,photoRoster:[sp]},'all'),null);
const noPeer=context();noPeer.access=[tm,sp];eq(c.q34SellerRatingPhotoSelection_(noPeer,photosRead,'all'),null);
const resetPeer=context();resetPeer.access=[tm,sp,{...ptt,reset:true}];eq(c.q34SellerRatingPhotoSelection_(resetPeer,photosRead,'all')[0].active,false);
flag=guest='1';actor=sp;let photoFlag='1',systemFlag='1',secret='synthetic-key-for-avatar-test-at-least-32',pointer='synthetic-pointer',statusReads=0;
const props={getProperty:k=>k==='Q34_GUEST_ENABLED'?guest:k==='Q34_SYSTEM_ENABLED'?systemFlag:k==='Q34_SELLER_RATING_ENABLED'?flag:k==='Q34_SELLER_RATING_PHOTOS_ENABLED'?photoFlag:k==='Q34_SELLER_RATING_SIM_SCHEMA'?simConfig:k==='avatar:v1:secret'?secret:k.startsWith('avatar:v1:file:')?pointer:null};
c.PropertiesService={getScriptProperties:()=>props};
c.q34AvatarKeyRead_=()=> 'a'.repeat(32);c.avatarDecode_=v=>v==='fixture'?[1]:null;
c.avatarStatus_=()=>{statusReads++;return {hasAvatar:!!pointer,missing:!pointer,unavailable:false,avatar:pointer?(mode==='photo_changed'&&statusReads===2?'changed':'fixture'):''};};
c.q34SellerRatingRead_=(_ss,x)=>{reads++;return {...photosRead,out:c.q34SellerRatingProject_(x,rank(),roster),signature:mode==='source'&&reads===2?'changed':'demo'};};
const preq={action:'q34_seller_rating_photos_get',token:'token',nomination:'all'},pr=(m='',r=preq)=>{mode=m;auth=reads=statusReads=0;return c.q34SellerRatingPhotosRoute_(r);};
let photo=pr();eq(photo.format,'q34-seller-rating-photos-v1');eq(photo.avatars,[{name:'Сотрудник Другой',avatar:'fixture',state:'ready'}]);eq(auth,3);eq(reads,2);eq(statusReads,2);eq(JSON.stringify(photo).includes(pointer),false);eq(JSON.stringify(photo).includes(ptt.key),false);eq(JSON.stringify(photo).includes('photoRoster'),false);
eq(pr('',{...preq,names:[ptt.name]}).error,'bad_request');eq(auth,0);eq(pr('',{...preq,nomination:'bad'}).error,'bad_request');
eq(pr('source').error,'source_changed');eq(pr('photo_changed').error,'source_changed');eq(pr('scope').error,'scope_changed');eq(pr('logout').error,'auth');eq(pr('disable').error,'feature_disabled');flag='1';
eq(pr('schema_second').error,'source_changed');simConfig=null;eq(pr('schema_last').error,'source_changed');simConfig=null;
pointer=null;eq(pr().avatars[0].state,'missing');pointer='synthetic-pointer';eq(pr('',{...preq,nomination:'acc'}).avatars,[]);eq(statusReads,0);
photoFlag='0';eq(pr().error,'feature_disabled');eq(auth,0);photoFlag='1';systemFlag='0';eq(pr().error,'feature_disabled');systemFlag='1';
actor=tm;eq(pr().error,'forbidden');eq(reads,0);actor=sp;eq(c.q34SessionRouteAllowed_('q34_seller_rating_photos_get'),true);
console.log('PASS '+n+' Q34 seller rating assertions');

'use strict';
const assert=require('node:assert/strict'),P=require('../q34-client-personal.js'),S=require('../q34-client-session.js');
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
const period='2026-12',name='Демо Ёлкин',actor=x=>x===name,shop={name:'Демо А',code:'001',brand:'блн'},token='12345678-1234-1234-1234-123456789abc';
const base=(role='СП')=>({ok:true,format:'q34-personal-v1',period,profile:{name,role,manager:['РТТ','УТТ'].includes(role)},shops:[shop],work:['РТТ','УТТ'].includes(role)?null:{hours:100,mainHours:100,mainSalon:shop.name,salonCount:1},salesBonusEstimate:['РТТ','УТТ'].includes(role)?null:0,sourceStatus:['РТТ','УТТ'].includes(role)?'unconfirmed':'provisional',incomplete:true,payrollConfirmed:false});
const sp={period,salon:shop.name,budget:6000,complete:false,earned:null,confirmedSubtotal:1000,upper:6000,provisional:true,dovStatus:'recorded',dovPct:90,rows:[['dov',1000],['sim',1000],['services',2000],['mnp',2000]].map(([id,budget])=>({id,label:id,budget,earned:id==='dov'?1000:null,status:id==='dov'?'passed':'unknown',source:id==='dov'?'manual':'salon'}))};
const mot={...base(),format:'q34-motivation-v1',motivation:{role:'СП',additional:sp,payrollConfirmed:false}};
const prot={grade:'A',rate:10,hours:100,protectedHours:100,minimum:1000,topUpIfEligible:1000,baseIfEligible:1000,base:null,eligibilityConfirmed:false,provisional:true};
const labels={sim:'Личный план SIM',conversion:'Конверсия SIM салона',phones:'Телефоны, руб.',accserv:'Аксессуары + услуги, руб.',insurance:'Доля страхования',focus:'Фокусные KPI оператора'};
const mult={operator:'БЛН',operatorAsOf:null,observations:{conversion:null,creditShare:null,focus:[null,null,null]},version:period,coefficient:null,low:0.7,high:1.4,complete:false,base:null,adjusted:null,conditionalAdjusted:null,provisional:true,sourceStatus:'unconfirmed',personalSimStatus:'unconfirmed',rows:['sim','conversion','phones','accserv','insurance','focus'].map(key=>({key,label:labels[key],min:-10,max:10,delta:null,...(key==='focus'?{focus:['Актив 1–15','Выручка 1М','MNP'].map(label=>({label,metric:null}))}:{plan:null,fact:null,pct:null,next:null,gap:null,nextDelta:null})})),recommendations:[],private:'secret'};
const ptt={...base('ПТТ'),format:'q34-motivation-v1',motivation:{role:'ПТТ',protection:prot,multiplier:mult,payrollConfirmed:false}};
(async()=>{
 for(const role of ['СП','ПТТ','РТТ','УТТ']){
  const b=base(role),r=P.personal(b,period,role,actor);eq(r.state,'partial');eq(r.data.salesBonusEstimate,b.salesBonusEstimate);
  for(const patch of [{period:'2026-11'},{payrollConfirmed:true},{incomplete:false},{shops:[]},{shops:[shop,shop]},{shops:[{...shop,code:1}]},{salesBonusEstimate:'0'},{salesBonusEstimate:NaN},{sourceStatus:'confirmed'}])eq(P.personal({...b,...patch},period,role,actor).data,null);
  eq(P.personal({...b,profile:{...b.profile,name:'Другой'}},period,role,actor).state,'scope_changed');
  eq(P.personal({...b,profile:{...b.profile,manager:!b.profile.manager}},period,role,actor).data,null);
 }
 for(const v of [0,-5.125,null])eq(P.personal({...base(),salesBonusEstimate:v,sourceStatus:v===null?'unconfirmed':'provisional'},period,'СП',actor).data.salesBonusEstimate,v);
 for(const patch of [{hours:0},{mainHours:101},{mainSalon:'Чужой'},{salonCount:2},{mainHours:'100'}])eq(P.personal({...base(),work:{...base().work,...patch}},period,'СП',actor).data,null);
 let r=P.motivation(mot,period,'СП',actor);eq(r.state,'partial');eq(r.data.motivation.additional.earned,null);eq(r.data.motivation.additional.rows[0].earned,1000);
 for(const patch of [{budget:7000},{earned:1000},{upper:1000},{confirmedSubtotal:0},{complete:true},{dovPct:89},{dovStatus:'missing'},{provisional:false},{rows:[sp.rows[0],...sp.rows.slice(0,3)]}])eq(P.motivation({...mot,motivation:{...mot.motivation,additional:{...sp,...patch}}},period,'СП',actor).data,null);
 r=P.motivation(ptt,period,'ПТТ',actor);eq(r.state,'partial');eq(r.data.motivation.protection.base,null);eq(r.data.motivation.protection.baseIfEligible,1000);eq(r.data.motivation.multiplier.coefficient,null);eq(JSON.stringify(r).includes('secret'),false);
 for(const patch of [{eligibilityConfirmed:true},{minimum:900},{grade:'D'},{hours:101},{protectedHours:180},{topUpIfEligible:900},{base:1000}])eq(P.motivation({...ptt,motivation:{...ptt.motivation,protection:{...prot,...patch}}},period,'ПТТ',actor).data,null);
 for(const patch of [{version:'2026-11'},{low:0.69},{high:1.41},{coefficient:1},{adjusted:1000},{complete:true},{personalSimStatus:'confirmed'},{rows:mult.rows.slice(1)}])eq(P.motivation({...ptt,motivation:{...ptt.motivation,multiplier:{...mult,...patch}}},period,'ПТТ',actor).data,null);
 for(const patch of [{operator:'Т2'},{operatorAsOf:'31.02.2026'},{observations:{conversion:null,creditShare:null,focus:[null]}},{recommendations:[{label:'fake',target:100,gap:1,gain:null,gainLow:null,gainHigh:null,unit:'₽'}]}])eq(P.motivation({...ptt,motivation:{...ptt.motivation,multiplier:{...mult,...patch}}},period,'ПТТ',actor).data,null);
 const observed={plan:100,fact:80,pct:80},focus=mult.rows[5].focus.map((x,i)=>i===1?{...x,metric:observed}:x);
 const enriched={...mult,operatorAsOf:'03.12.2026',observations:{conversion:null,creditShare:null,focus:[null,observed,null]},rows:mult.rows.map(x=>x.key==='focus'?{...x,focus}:x),recommendations:[{label:'Выручка 1М',target:100,gap:20,unit:'п.п. выполнения',gain:null,gainLow:null,gainHigh:null,private:'secret'}]};
 r=P.motivation({...ptt,motivation:{...ptt.motivation,multiplier:enriched}},period,'ПТТ',actor);eq(r.state,'partial');eq(r.data.motivation.multiplier.focus[1].sourceVerified,true);eq(r.data.motivation.multiplier.recommendations[0].gap,20);eq(r.data.motivation.multiplier.detailsPending,false);eq(JSON.stringify(r).includes('secret'),false);
 for(const patch of [{gain:50},{gainLow:0,gainHigh:1},{gap:19},{target:110},{unit:'₽'}])eq(P.motivation({...ptt,motivation:{...ptt.motivation,multiplier:{...enriched,recommendations:[{...enriched.recommendations[0],...patch}]}}},period,'ПТТ',actor).data,null);
 let queue=[],calls=[],purges=[];
 const s=S.create(async b=>{calls.push(b);return queue.shift();},{now:()=>Date.parse('2026-12-10T12:00:00Z'),purge:r=>purges.push(r)});
 const reader=P.create(s,()=>{});
 const login={ok:true,token,role:'seller',roleTitle:'СП',expires:'2026-12-10T18:00:00.000Z'};
 async function sign(){queue.push(login);eq((await s.login(' ДЕМО  ЕЛКИН ','1234')).state,'active');calls.length=0;eq(s.matchesActor(name),true);eq(s.matchesActor('Другой'),false);}
 eq((await reader.personal(period)).state,'signed_out');await sign();
 eq(Object.prototype.hasOwnProperty.call(s.status(),'actorKey'),false);
 queue.push(base(),mot,base());r=await reader.motivation(period);eq(r.state,'partial');eq(calls.map(x=>x.action),['q34_personal_get','q34_motivation_get','q34_personal_get']);
 queue.push(base(),mot,{...base(),salesBonusEstimate:1});eq((await reader.motivation(period)).state,'conflict');
 queue.push({...base(),profile:{...base().profile,name:'Другой'}});eq((await reader.personal(period)).state,'scope_changed');eq(s.status().state,'signed_out');eq(s.matchesActor(name),false);
 await sign();queue.push(base(),mot,{...base(),shops:[{...shop,code:'002'}]});eq((await reader.motivation(period)).state,'scope_changed');eq(purges.at(-1),'scope_changed');
 await sign();queue.push(base(),{error:'auth'});eq((await reader.motivation(period)).state,'signed_out');
 console.log('PASS '+n+' Q34 client personal assertions');
})().catch(e=>{console.error(e);process.exitCode=1;});

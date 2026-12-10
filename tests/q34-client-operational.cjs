'use strict';
const assert=require('node:assert/strict'),O=require('../q34-client-operational.js'),S=require('../q34-client-session.js');
function exercise(O,check){
 const period='2026-12',shop={name:'Демо А',code:'001',brand:'блн'},other={name:'Демо Б',code:'002',brand:'т2'},e={period,role:'ТМ',actor:'Демо ТМ',salons:[shop,other]};
 const t={ok:true,format:'q34-team-v1',period,payrollConfirmed:false,rows:[{name:'Демо СП',role:'СП',salon:shop.name,code:shop.code,hours:100,mainHours:80,salonCount:2,salesBonusEstimate:0,sourceStatus:'provisional',payrollConfirmed:false,private:'secret'}]};
 let r=O.team(t,e);check(r.state==='partial');check(r.data.rows[0].salesBonusEstimate===0);check(!JSON.stringify(r).includes('secret'));check(r.data.rosterCompletenessConfirmed===false);
 for(const patch of [{code:'999'},{salon:'Другая'},{name:''},{role:'ТМ'},{hours:-1},{mainHours:101},{salonCount:3},{salesBonusEstimate:'0'},{payrollConfirmed:true},{sourceStatus:'confirmed'}])check(O.team({...t,rows:[{...t.rows[0],...patch}]},e).data===null);
 check(O.team({...t,rows:[t.rows[0],{...t.rows[0],name:'демо сп'}]},e).data===null);
 check(O.team(t,{...e,role:'РТТ'}).state==='invalid_request');
 const off={ok:true,format:'q34-vmr-v1',period,incomplete:true,sourceStatus:'partial_observed',manualAvailable:false,coachingAvailable:false,rows:[{source:'official',date:'2026-12-01',shop:shop.name,code:shop.code,score:80,name:'Демо СП',scenario:'Консультация',answers:{'1':0,'2':1},private:'secret'}]};
 r=O.vmr(off,e,'official');check(r.state==='partial');check(r.data.rows[0].score===80);check(r.data.rows[0].answers['1']===0);check(!JSON.stringify(r).includes('secret'));
 for(const patch of [{source:'manual'},{date:'2026-11-30'},{date:'2026-12-32'},{score:107},{score:'80'},{code:'999'},{shop:'Другой'},{answers:{'1':null}},{answers:{private:1}},{scenario:'https://example.com'},{name:''}])check(O.vmr({...off,rows:[{...off.rows[0],...patch}]},e,'official').data===null);
 check(O.vmr(off,{...e,role:'СП',actor:'Чужой'},'official').data===null);
 check(O.vmr(off,{...e,role:'СП',actor:'Демо СП'},'official').state==='partial');
 const man={ok:true,format:'q34-vmr-manual-v1',period,incomplete:true,sourceStatus:'partial_observed',bonusEligible:false,canSend:false,rows:[{source:'manual',date:'2026-12-02',shop:shop.name,code:shop.code,score:107,author:e.actor,recipient:'Демо СП',answers:{'1':1,'2':null,'12':1},mine:true,received:false,bonusEligible:false,revision:1}]};
 r=O.vmr(man,e,'manual');check(r.state==='partial');check(r.data.rows[0].score===107);check(r.data.bonusEligible===false);check(r.data.rows[0].answers['2']===null);
 for(const patch of [{score:108},{score:100},{bonusEligible:true},{mine:false},{received:true},{revision:0},{answers:{'12':1}},{answers:{'1':2}},{recipient:''}])check(O.vmr({...man,rows:[{...man.rows[0],...patch}]},e,'manual').data===null);
 check(O.vmr({...man,canSend:true},e,'manual').data===null);
 const recipient={...man,rows:[{...man.rows[0],mine:false,received:true}]};delete recipient.rows[0].revision;
 check(O.vmr(recipient,{...e,role:'СП',actor:'Демо СП'},'manual').state==='partial');check(O.vmr(recipient,{...e,role:'СП',actor:'Чужой'},'manual').data===null);
 const pulse={ok:true,format:'q34-pulse-v1',period,incomplete:true,payrollConfirmed:false,inventory:{sourceStatus:'partial_observed',periods:[{start:'01.12.2026',end:'07.12.2026',label:'01.12.2026 – 07.12.2026'}],shops:[{...shop,values:[0],sourceStatus:'observed'},{...other,values:[null],sourceStatus:'unconfirmed'}]},economics:{sourceStatus:'unavailable',shops:[]},economicDetails:{sourceStatus:'unavailable',asOf:null,shops:[],comparisonTotals:{l4l:null,m2m:null}},manualSections:['sim_stock','cleaning','unregistered','topups','applications','credit_contracts','combo','sold_unregistered']};
 r=O.pulse(pulse,e);check(r.state==='partial');check(r.data.inventory.shops[0].values[0]===0);check(r.data.inventory.shops[1].values[0]===null);check(r.data.economics.sourceStatus==='unavailable');
 for(const patch of [{values:[false]},{values:[2]},{code:'999'},{brand:'wrong'},{values:[0,1]},{sourceStatus:'unconfirmed'}])check(O.pulse({...pulse,inventory:{...pulse.inventory,shops:[{...pulse.inventory.shops[0],...patch},pulse.inventory.shops[1]]}},e).data===null);
 for(const patch of [{start:'31.02.2026'},{end:'30.11.2026'},{label:'wrong'}])check(O.pulse({...pulse,inventory:{...pulse.inventory,periods:[{...pulse.inventory.periods[0],...patch}]}},e).data===null);
 check(O.pulse({...pulse,manualSections:[]},e).data===null);check(O.pulse({...pulse,payrollConfirmed:true},e).data===null);
 return {period,shop,other,e,t,off,man,pulse};
}
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
const {period,shop,other,e,t,off,man,pulse}=exercise(O,b=>{eq(b,true);});
(async()=>{
 const token='12345678-1234-1234-1234-123456789abc',login={ok:true,token,role:'manager',roleTitle:'ТМ',expires:'2026-12-10T18:00:00.000Z'};
 const tm=(shops=[shop,other])=>({ok:true,format:'q34-data-v1',period,profile:{name:e.actor,role:'ТМ',manager:true},shops,incomplete:true,payrollConfirmed:false});
 let queue=[],calls=[],purges=[];
 const s=S.create(async b=>{calls.push(b);return queue.shift();},{now:()=>Date.parse('2026-12-10T12:00:00Z'),purge:r=>purges.push(r)});
 const reader=O.create(s,()=>{});
 eq((await reader.team(period)).state,'signed_out');
 queue.push(login);await s.login(e.actor,'1234');calls.length=0;
 for(const [kind,report,action] of [['team',t,'q34_team_get'],['pulse',pulse,'q34_pulse_get'],['official',off,'q34_vmr_get'],['manual',man,'q34_vmr_manual_get']]){
  calls.length=0;queue.push(tm(),report,tm([other,shop]));eq((await reader[kind](period)).state,'partial');eq(calls.map(x=>x.action),['q34_data_get',action,'q34_data_get']);
 }
 queue.push(tm(),t,tm([shop]));eq((await reader.team(period)).state,'scope_changed');eq(s.status().state,'signed_out');eq(purges.at(-1),'scope_changed');
 queue.push({...login,role:'seller',roleTitle:'СП'});await s.login('Демо СП','1234');
 eq((await reader.team(period)).state,'forbidden');eq((await reader.pulse(period)).state,'forbidden');
 const personal={ok:true,format:'q34-personal-v1',period,profile:{name:'Демо СП',role:'СП',manager:false},shops:[shop],work:{hours:100,mainHours:100,mainSalon:shop.name,salonCount:1},salesBonusEstimate:0,sourceStatus:'provisional',incomplete:true,payrollConfirmed:false};
 queue.push(personal,off,personal);eq((await reader.official(period)).state,'partial');
 queue.push(personal,{...off,rows:[{...off.rows[0],name:'Чужой'}]},personal);eq((await reader.official(period)).state,'invalid_response');
 queue.push(personal,{error:'auth'});eq((await reader.official(period)).state,'signed_out');
 console.log('PASS '+n+' Q34 client operational assertions');
})().catch(e=>{console.error(e);process.exitCode=1;});

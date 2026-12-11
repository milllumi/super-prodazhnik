'use strict';
const Contract=require('../q34-client-contract.js'),{validate}=require('./management-access-tariffs-p2.cjs');
async function run(){
 let checks=0,cases=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(checks+' '+m)},copy=x=>JSON.parse(JSON.stringify(x));
 const now=Date.parse('2026-12-10T12:00:00Z'),token='12345678-1234-1234-1234-123456789abc',target='демо сп',actor='демо тм',action='q34_grant_get',period='2026-12',shop={key:'демо салон',name:'Демо салон',code:'001',brand:'блн'},until=now+86400000;
 const s={role:'TM',canSystem:true,period,actor,now,targets:[{key:target,label:'Демо СП',role:'СП',salons:[shop]}]};
 const raw={ok:true,target,period,revision:1,availableSalons:[shop],grant:{until,sections:['dayres'],shopKeys:[shop.key],revoked:false,active:true},history:[{revision:1,action:'issue',at:now,actor,until,sections:['dayres'],shopKeys:[shop.key]}],historyLimit:40};
 let calls=[],response=raw;const c=Contract.create(async r=>{calls.push(copy(r));return copy(response)});
 cases++;eq((await c.read(action,{target})).state,'signed_out','signed out');eq(c.start(token),true,'start');eq((await c.read(action,{target})).state,'ready','contract accepted');eq(Object.keys(calls[0]).sort(),['action','target','token'],'exact keys');eq([calls[0].action,calls[0].token,calls[0].target],[action,token,target],'exact request');eq(!!validate('access',s,raw,target),true,'canonical history actor');eq(Object.keys(Contract.routes).length,28,'regular registry unchanged');
 cases++;for(const params of [{},{target:'Демо СП'},{target:' демо сп'},{target:'демо  сп'},{target:'дёмо сп'},{target:1},{target:'',revision:1},{target,token},{target,owner:actor}])eq((await c.read(action,params)).state,'invalid_request','bad request');eq(calls.length,1,'no bad dispatch');for(const a of ['q34_grant_issue','q34_grant_revoke'])eq((await c.read(a,{target})).state,'invalid_request','no write');
 cases++;for(const patch of [{target:'чужой'},{period:'2026-11'},{revision:41},{historyLimit:41},{availableSalons:[]},{history:null},{format:'fake'},{pin:'1234'}]){response={...raw,...patch};eq((await c.read(action,{target})).state,'invalid_response','bad envelope')}
 cases++;for(const patch of [{grant:{...raw.grant,shopKeys:['чужой']}},{history:[{...raw.history[0],actor:'чужой'}]},{availableSalons:[{...shop,code:'999'}]}])eq(validate('access',s,{...raw,...patch},target),null,'reject bad nested DTO');
 cases++;response={error:'auth'};eq((await c.read(action,{target})).state,'signed_out','auth error');eq((await c.read(action,{target})).state,'signed_out','token cleared');
 return {checks,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};

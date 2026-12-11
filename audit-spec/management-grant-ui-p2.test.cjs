'use strict';
const {mount}=require('./management-grant-ui-p2.cjs');
async function runTests(mount,create,validate){
 let checks=0,cases=0;const ck=(x,m)=>{checks++;if(!x)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x)),now=Date.parse("2026-12-11T12:00:00Z");
 const settle=async()=>{for(let i=0;i<80;i++)await Promise.resolve()};
 function fixture(mode="normal"){
  let active=true,writes=0,reads=0;const trace=[],focus=[],events={},scope={role:"TM",canSystem:true,period:"2026-12",actor:"private-owner",now,targets:[{key:"private-seller",label:"Продавец <img>",role:"СП",salons:[{key:"private-a",name:"Салон А",code:"001",brand:"Т2"},{key:"private-b",name:"Салон Б",code:"002",brand:"МТС"}]}]};
  let x={ok:true,target:"private-seller",period:scope.period,revision:0,availableSalons:copy(scope.targets[0].salons),grant:null,history:[],historyLimit:40};
  const apply=r=>{let issue=r.action==="q34_grant_issue";x.revision++;x.grant=issue?{until:r.until,sections:r.sections,shopKeys:r.shopKeys,revoked:false,active:true}:{...x.grant,revoked:true,active:false};x.history.push({revision:x.revision,action:issue?"issue":"revoke",at:now,actor:scope.actor,until:x.grant.until,sections:x.grant.sections,shopKeys:x.grant.shopKeys});return copy(x)};
  if(mode==="existing")apply({action:"q34_grant_issue",until:now+86400000,sections:["dayres"],shopKeys:["private-a"]});
  const p={isolatedWriteTest:mode!=="disabled",capture:()=>()=>active,readScope:async()=>{const s=copy(scope);if(mode==="role")s.role="RTT";return s},read:async r=>{reads++;trace.push(copy(r));if(mode==="conflict"&&reads===3)apply({action:"q34_grant_issue",until:now+86400000,sections:["dayres"],shopKeys:["private-a"]});return copy(x)},write:async r=>{writes++;trace.push(copy(r));const a=apply(r);if(mode==="lost")throw Error("transport");if(mode==="revoked")active=false;return a}};
  const root={innerHTML:"",contains:()=>true,replaceChildren(){this.innerHTML=""},addEventListener:(k,f)=>events[k]=f,removeEventListener:k=>delete events[k],querySelector:q=>({focus:()=>focus.push(q)})};
  const change=(key,value,checked)=>events.change({target:{value,checked,matches:q=>q==="["+key+"]",getAttribute:()=>value}});
  const click=async a=>{events.click({target:{closest:()=>({getAttribute:()=>a,disabled:false})}});await settle()};
  const m=mount(root,p,create,validate);
  return {m,root,trace,focus,events,change,click,get writes(){return writes},get x(){return x},revoke:()=>active=false};
 }
 for(const mode of ["normal","existing","lost","revoked","conflict","role","disabled","cancel","invalid","session"]){
  cases++;const f=fixture(mode),loaded=await f.m.load();
  if(["role","disabled"].includes(mode)){ck(!loaded&&!f.root.innerHTML,"denied screen");eq(f.writes,0,"no write");eq(f.trace.length,0,"no read before role/flag approval");continue}
  ck(loaded&&f.root.innerHTML.includes("Изолированный тестовый контур"),"read");ck(!f.root.innerHTML.includes("private-")&&!f.root.innerHTML.includes("<img>"),"escape and redaction");
  if(mode==="existing"){await f.click("revoke")}else{
   if(mode!=="invalid"){f.change("data-grant-section","dayres",true);f.change("data-grant-shop","0",true);f.change("data-grant-days","2")}
   await f.click("issue");
  }
  if(mode==="invalid"){ck(f.root.innerHTML.includes("Выберите разделы, салоны"),"invalid feedback");eq(f.writes,0,"no write");f.m.destroy();continue}
  eq(f.writes,0,"no early write");
  ck(f.root.innerHTML.includes("Подтвердите")&&!f.root.innerHTML.includes("private-"),"review");
  ck(f.focus.includes("[data-grant-confirm-title]"),"focus");
  if(mode==="cancel"){await f.click("cancel");await f.click("confirm");eq(f.writes,0,"cancel");ck(f.root.innerHTML.includes("отменена"),"cancel feedback")}
  else if(mode==="session"){f.revoke();f.m.checkSession();await f.click("confirm");eq(f.writes,0,"revocation");ck(!f.root.innerHTML,"cleared")}
  else{
   await f.click("confirm");
   if(mode==="conflict"){eq(f.writes,0,"conflict no write");ck(f.root.innerHTML.includes("не выполнена"),"conflict feedback")}
   else if(mode==="revoked"){eq(f.writes,1,"inflight");ck(!f.root.innerHTML,"no resurrection")}
   else if(mode==="lost"){eq(f.writes,1,"once");ck(f.root.innerHTML.includes("Повторная запись заблокирована"),"uncertain");await f.click("issue");eq(f.writes,1,"locked")}
   else{eq(f.writes,1,"one write");ck(f.root.innerHTML.includes("подтверждена контрольным чтением"),"readback");eq(f.x.grant.revoked,mode==="existing","correct state");await f.click("confirm");eq(f.writes,1,"no replay")}
  }
  f.m.destroy();eq(Object.keys(f.events),[],"listeners removed");
 }
 return {checks,cases};
}
const run=()=>runTests(mount);
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};

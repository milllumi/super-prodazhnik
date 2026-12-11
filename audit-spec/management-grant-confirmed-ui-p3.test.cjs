'use strict';
const UI=require('./management-grant-ui-p2.cjs'),Provider=require('./management-provider-p3.cjs'),Writer=require('./management-grant-write-p2.cjs');
async function run(){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const now=Date.parse('2026-12-11T12:00:00Z'),scope={role:'TM',canSystem:true,period:'2026-12',actor:'демо тм',now,targets:[{key:'демо сп',label:'Демо СП',role:'СП',salons:[{key:'демо а',name:'Демо А',code:'001',brand:'блн'}]}]},target=scope.targets[0].key;
 function fixture(mode){
  let x={ok:true,target,period:scope.period,revision:0,availableSalons:copy(scope.targets[0].salons),grant:null,history:[],historyLimit:40},lease=null,writes=0,active=true,reads=0,nonce=0;
  const apply=r=>{x.revision++;const issue=r.action==='q34_grant_issue';x.grant=issue?{until:r.until,sections:r.sections,shopKeys:r.shopKeys,active:true,revoked:false}:{...x.grant,active:false,revoked:true};x.history.push({revision:x.revision,action:issue?'issue':'revoke',at:now,actor:scope.actor,until:x.grant.until,sections:x.grant.sections,shopKeys:x.grant.shopKeys});return copy(x)};
  if(mode==='sameRevisionDrift')apply({action:'q34_grant_issue',until:now+86400000,sections:['dayres'],shopKeys:['демо а']});
  const p=Provider.create({isolatedWriteTest:true,capture:()=>()=>active,readScope:async()=>copy(scope),read:async()=>{reads++;if(mode==='sameRevisionDrift'&&reads===2){x.grant.until+=86400000;x.history[0].until=x.grant.until}return copy(x)},write:async r=>{writes++;const result=apply(r);if(mode==='lost')throw Error('lost');return result},nonce:()=> (++nonce).toString(16).padStart(32,'0'),store:{compareAndSwap:async(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(lease))return false;lease=copy(b);return true}}});
  const writer=Writer.create(p),events={},focus=[],root={innerHTML:'',contains:()=>true,replaceChildren(){this.innerHTML=''},addEventListener:(k,f)=>events[k]=f,removeEventListener:k=>delete events[k],querySelector:q=>({focus:()=>focus.push(q)})};
  const m=UI.mountConfirmed(root,{isolatedWriteTest:true,capture:p.capture,readScope:p.readScope,read:p.read},writer);
  const change=(k,value,checked)=>events.change({target:{value,checked,matches:q=>q==='['+k+']',getAttribute:()=>value}});
  const click=async a=>{events.click({target:{closest:()=>({getAttribute:()=>a,disabled:false})}});for(let i=0;i<200;i++)await Promise.resolve()};
  return {m,root,events,focus,change,click,writer,get writes(){return writes},get lease(){return lease},get record(){return x},revoke:()=>active=false};
 }
 for(const mode of ['normal','lost','cancel','sameRevisionDrift','revoked']){
  cases++;const f=fixture(mode);ck(await f.m.load(),'load');ck(f.root.innerHTML.includes('Изолированный тестовый контур'),'isolated label');f.change('data-grant-section','dayres',true);f.change('data-grant-shop','0',true);f.change('data-grant-days','2');await f.click('issue');eq(f.writes,0,'no early write');
  if(mode==='sameRevisionDrift'){ck(!f.root.innerHTML.includes('Подтвердите выдачу'),'full displayed record changed');ck(f.root.innerHTML.includes('Данные или права изменились'),'conflict feedback');await f.click('confirm');eq(f.writes,0,'no stale write')}
  else {ck(f.root.innerHTML.includes('Подтвердите выдачу'),'confirm view');ck(f.focus.includes('[data-grant-confirm-title]'),'focus');if(mode==='cancel'){await f.click('cancel');await f.click('confirm');eq(f.writes,0,'cancel no write')}
   else if(mode==='revoked'){f.revoke();f.m.checkSession();await f.click('confirm');eq(f.writes,0,'revoked no write');eq(f.root.innerHTML,'','purged')}
   else{await f.click('confirm');eq(f.writes,1,'once');if(mode==='lost'){ck(f.lease!==null,'retained lane');ck(f.root.innerHTML.includes('Повторная запись заблокирована'),'uncertain UI');await f.click('issue');eq(f.writes,1,'no repeat')}
    else{eq(f.lease,null,'verified lane released');ck(f.root.innerHTML.includes('подтверждена контрольным чтением'),'verified UI');await f.click('revoke');await f.click('confirm');eq(f.writes,2,'revoke through same UI');eq(f.record.grant.revoked,true,'revoked');}}}
  f.m.destroy();eq(Object.keys(f.events),[],'listeners removed');
 }
 {cases++;const f=fixture('normal');ck(await f.m.load(),'old editor loaded');f.m.destroy();f.root.innerHTML='next view';ck(!f.m.checkSession(),'old editor dead');eq(f.root.innerHTML,'next view','old cleanup must not erase new view');}
 return {checks,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};

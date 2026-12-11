'use strict';
// Isolated grant workflow only; no live provider, UI hookup, or policy changes.
const {validate,scopeOK}=require('./management-access-tariffs-p2.cjs');
function createGrantWriter(providers, validate) {
  const copy=x=>JSON.parse(JSON.stringify(x)), sig=x=>JSON.stringify(x), eq=(a,b)=>sig(a)===sig(b);
  const exact=(o,keys)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  const distinct=a=>Array.isArray(a)&&a.length>0&&Array.from({length:a.length},(_,i)=>Object.hasOwn(a,i)).every(Boolean)&&new Set(a).size===a.length;
  const validTime=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
  let guard=null, busy=false, dead=false, uncertain=false, draft=null;
  const live=()=>{try{return !dead&&!uncertain&&typeof guard==="function"&&guard()===true}catch{return false}};
  const stable=s=>sig([s.role,s.canSystem,s.period,s.actor,s.targets]);
  const deny=status=>({status});
  async function snapshot(target,previous=null) {
    if(!live())return null;
    const s=copy(await providers.readScope());if(!live()||!scopeOK(s)||previous&&(stable(s)!==stable(previous)||s.now<previous.now))return null;
    if(s.role!=="TM"||s.canSystem!==true||s.period!=="2026-12"||!Array.isArray(s.targets)||s.targets.filter(t=>t.key===target&&t.role==="СП").length!==1)return null;
    const x=copy(await providers.read({action:"q34_grant_get",target}));if(!live())return null;
    const last=copy(await providers.readScope());if(!live()||stable(s)!==stable(last)||!validTime(last.now)||last.now<s.now||!validate("access",last,x,target))return null;
    return {s:last,x};
  }
  // Existing grant may become expired while awaiting explicit confirmation; identity/history cannot drift.
  const comparable=x=>{const c=copy(x);if(c.grant)delete c.grant.active;return c};
  function intent(input,s,x){
    if(!input||!["issue","revoke"].includes(input.action)||input.target!==x.target)return null;
    const t=s.targets.find(t=>t.key===x.target);
    if(input.action==="revoke"){
      if(!exact(input,["action","target"])||!x.grant||x.grant.revoked||x.revision>=40)return null;
      return {action:"q34_grant_revoke",target:x.target,revision:x.revision};
    }
    if(!exact(input,["action","target","until","sections","shopKeys"])||!validTime(input.until)||input.until<=s.now||input.until>s.now+60*86400000||!distinct(input.sections)||!input.sections.every(k=>["dayres","dayplan"].includes(k))||!distinct(input.shopKeys)||!input.shopKeys.every(k=>t.salons.some(z=>z.key===k))||x.revision>=39)return null;
    return {action:"q34_grant_issue",target:x.target,revision:x.revision,until:input.until,sections:input.sections.slice().sort(),shopKeys:input.shopKeys.slice().sort()};
  }
  function matches(before,after,req,s,earliest){
    if(!after.grant||after.revision!==before.revision+1)return false;
    const old=before.grant,g=after.grant,h=after.history.at(-1),issue=req.action==="q34_grant_issue";
    if(!h||h.revision!==after.revision||h.actor!==s.actor||h.action!==(issue?"issue":"revoke")||h.at<earliest||h.at>s.now||!eq(after.history.slice(0,-1),before.history))return false;
    const want=issue?req:old;
    return !!want&&g.until===want.until&&eq(g.sections,want.sections)&&eq(g.shopKeys,want.shopKeys)&&g.revoked===!issue;
  }
  async function prepare(input,expected=null){
    if(dead||uncertain||busy)return deny("unavailable");
    draft=null;busy=true;
    try{
      if(providers.isolatedWriteTest!==true)return deny("disabled");
      if(!guard)guard=providers.capture();
      if(!live()||!input||typeof input.target!=="string")return deny("denied");
      const requested=copy(input),view=expected===null?null:copy(expected),s=await snapshot(requested.target);if(!s)return deny("denied");
      if(view!==null&&(!exact(view,['scope','record'])||!scopeOK(view.scope)||!validate('access',view.scope,view.record,requested.target)||stable(view.scope)!==stable(s.s)||s.s.now<view.scope.now||!eq(comparable(view.record),comparable(s.x))))return deny('conflict');
      const req=intent(requested,s.s,s.x);if(!req)return deny("denied");
      const token=Object.freeze({}),person=s.s.targets.find(t=>t.key===requested.target);
      draft={token,requested,req,...s};
      return {status:"confirmation_required",token,summary:{action:requested.action,employee:person.label,sections:(req.sections??s.x.grant.sections).slice(),salons:(req.shopKeys??s.x.grant.shopKeys).map(k=>person.salons.find(z=>z.key===k)?.name??"Салон вне текущего доступа"),until:req.until??s.x.grant.until,revision:s.x.revision}};
    }catch{return deny("denied")}finally{busy=false}
  }
  async function commit(token,confirm){
    if(dead||uncertain||busy)return deny("unavailable");
    if(!draft||token!==draft.token||confirm!==true)return deny("confirmation_required");
    const d=draft;draft=null;busy=true;let dispatched=false;
    try{
      if(!live())return deny("denied");
      const fresh=await snapshot(d.req.target,d.s);
      if(!fresh||!eq(comparable(fresh.x),comparable(d.x))||!eq(intent(d.requested,fresh.s,fresh.x),d.req))return deny("conflict");
      if(!live())return deny("denied");
      let lease=null;if(providers.journal){try{lease=await providers.journal.reserve(copy(d.req))}catch{}if(!lease||typeof lease.verified!=="function"||!live()){uncertain=true;return deny("unverified")}}
      dispatched=true;let ack=null;
      try{ack=copy(await providers.write(copy(d.req)))}catch{}
      if(!live()){uncertain=true;return deny("unverified")}
      const readback=await snapshot(d.req.target,fresh.s);
      if(!readback||!matches(fresh.x,readback.x,d.req,readback.s,fresh.s.now)){uncertain=true;return deny("unverified")}
      if(!ack||!validate("access",readback.s,ack,d.req.target)||!eq(comparable(ack),comparable(readback.x))){uncertain=true;return deny("observed_unattributed")}
      if(lease){let released=false;try{released=await lease.verified()}catch{}if(released!==true||!live()){uncertain=true;return deny("unverified")}}
      return {status:"verified",revision:readback.x.revision};
    }catch{if(dispatched){uncertain=true;return deny("unverified")}return deny("denied")}finally{busy=false}
  }
  return {prepare,commit,discard(){if(!busy)draft=null},cancel(){dead=true;draft=null},state(){return {busy,closed:dead,uncertain}}};
}
module.exports={create:providers=>createGrantWriter(providers,validate)};

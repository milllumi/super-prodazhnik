/* v59e3b: isolated preflight, confirmation and readback candidate. No production coordinator hookup. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-session.js'),require('./q34-client-write.js'),require('./q34-client-rating.js'),require('./q34-client-receipts.js'),require('./q34-client-operational.js'),require('./q34-client-reports.js'),require('./q34-client-personal.js'));
 else root.Q34ClientMutation=factory(root.Q34ClientSession,root.Q34ClientWrite,root.Q34ClientRating,root.Q34ClientReceipts,root.Q34ClientOperational,root.Q34ClientReports,root.Q34ClientPersonal);
})(typeof globalThis==='object'?globalThis:this,function factory(Session,Write,Rating,Receipts,Operational,Reports,Personal){
 'use strict';
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
 const norm=x=>typeof x==='string'?x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim():'';
 const good=r=>r&&['ready','partial'].includes(r.state)&&r.data;
 const fail=state=>({state,data:null,serverAcknowledged:false,readbackConfirmed:false,productionReady:false});
 const ok=data=>({state:'ready',data});
 const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const sameAnswers=(a,b)=>obj(a)&&obj(b)&&equal(Object.entries(a).sort(),Object.entries(b).sort());
 const avatarId=id=>['avatarSet','avatarDelete'].includes(id);
 const receiptId=id=>['receiptComment','receiptDecision'].includes(id);
 const allowed=new Set(['signed_out','scope_changed','forbidden','unavailable','conflict','invalid_request','invalid_response','stale','cleanup_failed','busy','unknown_write','confirmation_required']);
 const safe=r=>fail(allowed.has(r?.state)?r.state:'invalid_response');
 // Matching a snapshot never proves who caused it. Acknowledgment is separate.
 function verify(id,p,before,after,ack){
  if(!obj(p)||!obj(before)||!obj(after))return 'mismatch';
  const acknowledged=ack?.state==='acknowledged'&&ack.serverAcknowledged===true&&obj(ack.data),a=acknowledged?ack.data:null;
  if(avatarId(id)){
   const save=id==='avatarSet';
   if(after.key!==before.key||!equal(after.target??null,before.target??null)||after.unavailable||after.hasAvatar!==save||after.missing===save||after.avatar!==(save?p.avatar:null)||a&&(a.key!==after.key||a.hasAvatar!==save))return 'mismatch';
   return 'match';
  }
  if(id==='dovSave'){
   const revision=before.pct===p.pct?before.revision:before.revision+1;
   if(after.code!==p.code||after.period!==p.period||after.salon!==before.salon||after.pct!==p.pct||after.revision!==revision||a&&(a.salon!==after.salon||a.revision!==revision))return 'mismatch';
   return 'match';
  }
  if(receiptId(id)){
   if(after.ref!==p.ref||after.revision!==p.revision||after.code!==before.code||after.employee!==before.employee||after.date!==before.date||after.type!==before.type||!after.review)return 'mismatch';
   const r=after.review;
   if(id==='receiptComment'){
    if(r.reason!==p.reason||r.comment!==p.comment||r.commentRole!==before.actorRole||!['review','closed','violation'].includes(after.reviewStatus))return 'mismatch';
   }else if(after.reviewStatus!==p.decision||r.decision!==p.decision||r.evidence!==p.evidence||after.violationConfirmed!==(p.decision==='violation')||!before.review||['reason','comment','commentAt','commentRole'].some(k=>r[k]!==before.review[k]))return 'mismatch';
   return 'match';
  }
  if(id==='vmrCoach'){
   const items=after.items.filter(x=>x.person===before.person&&x.code===before.code&&x.criterion===p.criterion&&x.text===p.text&&x.source===before.source&&x.baseDate===before.date&&x.score===before.score);
   if(items.length!==1||a&&items[0].id!==a.id)return 'mismatch';
   return a?'match':'partial';
  }
  if(id==='vmrSave'){
   const r=after.row;
   if(!r||!r.mine||r.code!==p.code||norm(r.recipient??'')!==p.targetKey||r.date!==p.date.split('.').reverse().join('-')||r.revision!==p.revision+1||!sameAnswers(r.answers,p.answers)||r.bonusEligible!==false||a&&a.revision!==r.revision)return 'mismatch';
   // Public manual DTO excludes comment, scenario, action, requestId.
   return 'partial';
  }
  return 'mismatch';
 }
 function create(transport,options){
  if(typeof transport!=='function'||options?.isolatedWriteTest!==true||typeof options.purge!=='function'||typeof options.clearView!=='function')throw new TypeError('Explicit isolated test mode and synchronous cleanup required');
  let serial=0,busy=false,locked=false,draft=null;
  const session=Session.create(transport,{now:options.now,enableWrites:true,purge:reason=>{
   // Internal write transition is expected; all other session invalidations cancel the draft.
   if(reason!=='before_write'){serial++;draft=null;}
   return options.purge(reason);
  }});
  const no=()=>true,R=Rating.create(session,no),Q=Receipts.create(session,no),O=Operational.create(session,no);
  const clear=()=>{try{const r=options.clearView();return !(r===false||r&&typeof r.then==='function');}catch(e){return false;}};
  function cancel(){serial++;draft=null;R.cancel();Q.cancel();O.cancel();return clear();}
  const status=()=>({...session.status(),writeLocked:locked,operationPending:busy,productionReady:false});
  const login=(name,pin)=>{if(busy)return Promise.resolve(fail('busy'));cancel();return session.login(name,pin);};
  const logout=()=>{cancel();return session.logout();};
  const revokeAll=confirmed=>{if(confirmed!==true)return Promise.resolve(fail('confirmation_required'));cancel();return session.revokeAll(true);};
  async function scope(period){
   const s=session.status(),tm=s.roleTitle==='ТМ';
   const r=await session.read(tm?'q34_data_get':'q34_personal_get',{},'mutation-scope');
   if(!good(r))return safe(r);
   const v=tm?Reports.tmScope(r.data,period):Personal.personal(r.data,period,s.roleTitle,session.matchesActor);
   if(v.state==='scope_changed'||tm&&good(v)&&!session.matchesActor(v.data.actor)){session.discardScope();return fail('scope_changed');}
   if(!good(v))return safe(v);
   const shops=tm?v.data.salons:v.data.shops;
   return ok({role:s.roleTitle,actor:tm?v.data.actor:v.data.profile.name,shops:shops.map(x=>[x.code,x.name,x.brand]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)});
  }
  async function snapshot(id,period,p,phase){
   if(avatarId(id)){
    const r=own(p,'key')?await R.admin(period,p.key):await R.self(period);
    if(!good(r))return safe(r);
    const x=r.data;if(x.unavailable&&phase==='before')return fail('unavailable');
    return ok({key:x.key,avatar:x.avatar,hasAvatar:x.hasAvatar,missing:x.missing,unavailable:x.unavailable,target:x.target??null});
   }
   if(id==='dovSave'){
    const r=await O.dov(period,p.code);if(!good(r))return safe(r);
    const x=r.data;return ok({period:x.period,code:x.code,salon:x.salon,pct:x.pct,revision:x.revision});
   }
   if(receiptId(id)){
    const r=await Q.tasks(period,{ref:p.ref});if(!good(r))return safe(r);
    if(r.data.journalStatus!=='current_signed_only'||!r.data.detail)return fail('unavailable');
    return ok({...r.data.detail,actorRole:session.status().roleTitle});
   }
   if(id==='vmrCoach'){
    const r=await O.coach(period);if(!good(r))return safe(r);
    if(phase==='after')return ok({items:r.data.items,truncated:r.data.truncated});
    const rows=r.data.candidates.filter(x=>x.reviewRef===p.reviewRef&&x.criteria.includes(p.criterion));
    if(rows.length!==1)return fail('conflict');
    return ok(rows[0]);
   }
   if(id==='vmrSave'){
    const b=await scope(period);if(!good(b))return b;
    if(!b.data.shops.some(s=>s[0]===p.code))return fail('forbidden');
    const r=await O.manual(period);if(!good(r))return safe(r);
    const a=await scope(period);if(!good(a))return a;
    if(!equal(a.data,b.data)){session.discardScope();return fail('scope_changed');}
    if(r.data.sourceStatus!=='partial_observed')return fail('unavailable');
    const date=p.date.split('.').reverse().join('-');
    const rows=r.data.rows.filter(x=>x.mine&&x.code===p.code&&x.date===date&&norm(x.recipient??'')===p.targetKey);
    if(rows.length>1)return fail('conflict');
    // New named recipients require a separately verified recipient selector.
    // Existing owned revisions are safe candidates; unassigned local creation is allowed.
    if(phase==='before'&&p.targetKey&&!rows.length)return fail('unavailable');
    return ok({scope:b.data,row:rows[0]??null});
   }
   return fail('invalid_request');
  }
  function eligible(id,p,b){
   if(avatarId(id))return !b.unavailable;
   if(id==='dovSave')return b.revision===p.revision&&(b.revision<40||b.pct===p.pct);
   if(receiptId(id))return b.ref===p.ref&&b.revision===p.revision&&(id==='receiptComment'?['no_current_comment','stale'].includes(b.reviewStatus):b.reviewStatus==='review'&&!!b.review);
   if(id==='vmrCoach')return b.reviewRef===p.reviewRef&&b.criteria.includes(p.criterion);
   if(id==='vmrSave')return (b.row?b.row.revision===p.revision:p.revision===0&&!p.targetKey)&&p.revision<40;
   return false;
  }
  async function prepare(id,period,input){
   if(busy)return fail('busy');if(locked)return fail('unknown_write');
   if(!clear())return fail('cleanup_failed');draft=null;const seq=++serial,s=session.status();
   if(s.state!=='active')return fail('signed_out');
   if(typeof period!=='string'||period!=='2026-12')return fail('invalid_request');
   const p=Write.prepare(id,input,s);if(!p||id==='dovSave'&&p.params.period!==period)return fail('invalid_request');
   const guard=session.capture();busy=true;
   try{
    const b=await snapshot(id,period,p.params,'before');
    if(seq!==serial||!guard())return fail('stale');if(!good(b))return safe(b);
    if(!eligible(id,p.params,b.data))return fail('conflict');
    draft={id,period,params:p.params,before:b.data,guard,seq};
    // No target internals, token, or draft payload are exposed. A preview is not permission.
    return {state:'confirmation_required',data:{operation:id,period,productionReady:false},serverAcknowledged:false,readbackConfirmed:false,productionReady:false};
   }catch(e){return fail(seq===serial?'unavailable':'stale');}
   finally{busy=false;}
  }
  async function commit(confirmed){
   if(busy)return fail('busy');if(locked)return fail('unknown_write');if(confirmed!==true)return fail('confirmation_required');
   const d=draft;draft=null;
   if(!d||d.seq!==serial||!d.guard())return fail('stale');
   if(!clear())return fail('cleanup_failed');
   busy=true;let dispatched=false;
   try{
    const fresh=await snapshot(d.id,d.period,d.params,'before');
    if(d.seq!==serial||!d.guard())return fail('stale');if(!good(fresh))return safe(fresh);
    if(!eligible(d.id,d.params,fresh.data)||!equal(fresh.data,d.before))return fail('conflict');
    dispatched=true;
    const ack=await session.write(d.id,d.params,true);
    if(d.seq!==serial){if(ack.state==='acknowledged'||ack.state==='unknown_write'||ack.state==='stale')locked=true;return fail('stale');}
    if(ack.state!=='acknowledged'&&ack.state!=='unknown_write'){if(ack.state==='stale')locked=true;return safe(ack);}
    const acknowledged=ack.state==='acknowledged';
    if(!acknowledged)locked=true;
    const post=session.capture();
    const read=await snapshot(d.id,d.period,d.params,'after');
    if(d.seq!==serial||!post()){locked=true;return fail('stale');}
    if(!good(read)){locked=true;return {state:'unknown_write',data:null,serverAcknowledged:acknowledged,readbackConfirmed:false,productionReady:false};}
    const match=verify(d.id,d.params,d.before,read.data,ack);
    if(match!=='match'||!acknowledged)locked=true;
    const state=acknowledged?(match==='match'?'verified':match==='partial'?'partial_verified':'unknown_write'):match==='match'||match==='partial'?'observed_unattributed':'unknown_write';
    return {state,data:null,serverAcknowledged:acknowledged,readbackConfirmed:acknowledged&&match==='match',observedMatch:match!=='mismatch',productionReady:false};
   }catch(e){if(dispatched)locked=true;return fail(dispatched?'unknown_write':'unavailable');}
   finally{busy=false;}
  }
  return Object.freeze({status,login,logout,revokeAll,prepare,commit,cancel});
 }
 return Object.freeze({create,verify});
});

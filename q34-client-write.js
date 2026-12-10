/* v59e3a: isolated write request/acknowledgment contract; no endpoint or write side effects. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-rating.js'));
 else root.Q34ClientWrite=factory(root.Q34ClientRating);
})(typeof globalThis==='object'?globalThis:this,function factory(rating){
 'use strict';
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const str=(s,min,max)=>typeof s==='string'&&s===s.trim()&&s.length>=min&&s.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
 const norm=s=>typeof s==='string'?s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim():'';
 const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v);
 const rev=v=>Number.isSafeInteger(v)&&v>=0&&v<=40;
 const pct=v=>v===null||Number.isFinite(v)&&v>=0&&v<=100;
 const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
 const managers=['ТМ','РТТ','УТТ'],sellers=['СП','ПТТ'],all=[...managers,...sellers,'НОВИЧОК'];
 const reasons=['promoUnaware','promoForgot','refuse'],scored=['1','2','3','5','5.1','6','6.2','7','11'];
 const routes=Object.freeze({
  avatarSet:'q34_avatar_set',avatarDelete:'q34_avatar_delete',
  receiptComment:'q34_receipt_comment_save',receiptDecision:'q34_receipt_decision_save',
  dovSave:'sp_dov_save',vmrSave:'q34_vmr_manual_save',vmrCoach:'q34_vmr_coach_assign',newsMark:'q34_news_mark_read'
 });
 const fail=state=>({state,data:null,serverAcknowledged:false});
 function validRole(s){return s?.state==='active'&&((s.role==='manager'&&managers.includes(s.roleTitle))||(s.role==='seller'&&[...sellers,'НОВИЧОК'].includes(s.roleTitle)));}
 function dateOK(s){if(typeof s!=='string'||!/^\d{2}\.12\.2026$/.test(s))return false;const d=s.split('.').reverse().join('-'),t=Date.parse(d+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d;}
 function prepare(id,input,status){
  if(!validRole(status)||!own(routes,id)||!obj(input))return null;
  const role=status.roleTitle,manager=managers.includes(role),keys=Object.keys(input),only=(...allowed)=>keys.every(k=>allowed.includes(k));
  let p;
  if(id==='avatarSet'||id==='avatarDelete'){
   if(!all.includes(role)||!only('key',...(id==='avatarSet'?['avatar']:[]))||own(input,'key')&&(role!=='ТМ'||!hex(input.key,32)))return null;
   if(id==='avatarSet'&&(!rating?.jpeg||!rating.jpeg(input.avatar)))return null;
   p={...(own(input,'key')?{key:input.key}:{}),...(id==='avatarSet'?{avatar:input.avatar}:{})};
  }else if(id==='receiptComment'||id==='receiptDecision'){
   if(![...managers,...sellers].includes(role)||id==='receiptDecision'&&role!=='ТМ'||!hex(input.ref,64)||!hex(input.revision,64))return null;
   if(id==='receiptComment'){
    if(!only('ref','revision','reason','comment')||!reasons.includes(input.reason)||!str(input.comment,3,500))return null;
    p={ref:input.ref,revision:input.revision,reason:input.reason,comment:input.comment};
   }else{
    if(!only('ref','revision','decision','evidence')||!['closed','violation'].includes(input.decision)||!str(input.evidence,input.decision==='violation'?3:0,500))return null;
    p={ref:input.ref,revision:input.revision,decision:input.decision,evidence:input.evidence};
   }
  }else if(id==='dovSave'){
   if(role!=='ТМ'||!only('period','code','pct','revision')||input.period!=='2026-12'||!str(input.code,1,160)||!own(input,'pct')||!pct(input.pct)||!rev(input.revision))return null;
   p={period:input.period,code:input.code,pct:input.pct,revision:input.revision};
  }else if(id==='newsMark'){
   if(!only('entries')||!Array.isArray(input.entries)||!input.entries.length||input.entries.length>50||new Set(input.entries.map(x=>x?.id)).size!==input.entries.length||input.entries.some(x=>!obj(x)||Object.keys(x).length!==2||typeof x.id!=='string'||!/^[a-zA-Z0-9_-]{1,120}$/.test(x.id)||!hex(x.revision,64)))return null;
   p={entries:input.entries.map(x=>({id:x.id,revision:x.revision}))};
  }else if(id==='vmrSave'){
   if(!manager||!only('code','targetKey','date','answers','comment','scen','act','requestId','revision')||!str(input.code,1,160)||!str(input.targetKey,role==='ТМ'?1:0,160)||norm(input.targetKey)!==input.targetKey||!dateOK(input.date)||!obj(input.answers)||!str(input.comment,3,1000)||!hex(input.requestId,32)||!rev(input.revision))return null;
   const answers={};for(const [k,v] of Object.entries(input.answers)){if(![...scored,'4','6.3','10','12'].includes(k)||![0,1,null].includes(v))return null;answers[k]=v;}
   if(!scored.some(k=>answers[k]===0||answers[k]===1)||own(input,'scen')&&!str(input.scen,0,80)||own(input,'act')&&!str(input.act,0,500))return null;
   // Images on manual questionnaires remain excluded until separate sanitization.
   p={code:input.code,targetKey:input.targetKey,date:input.date,answers,comment:input.comment,scen:input.scen??'',act:input.act??'',requestId:input.requestId,revision:input.revision};
  }else{
   if(!manager||!only('reviewRef','criterion','text')||!hex(input.reviewRef,64)||!scored.includes(input.criterion)||!str(input.text,5,600))return null;
   p={reviewRef:input.reviewRef,criterion:input.criterion,text:input.text};
  }
  return {id,action:routes[id],params:p};
 }
 // Only explicitly documented pre-mutation errors are safe to call rejections.
 // DOV source_unavailable and transport loss are deliberately unknown.
 const rejects=Object.freeze({
  auth:'signed_out',forbidden:'forbidden',scope_changed:'scope_changed',
  feature_disabled:'unavailable',busy:'busy',bad_request:'invalid_request',bad_value:'invalid_request',bad_image:'invalid_request',
  bad_target:'invalid_request',bad_date:'invalid_request',bad_comment:'invalid_request',bad_review:'invalid_request',bad_text:'invalid_request',bad_criterion:'invalid_request',
  conflict:'conflict',revision_conflict:'conflict',revision_changed:'conflict',source_changed:'conflict',request_conflict:'conflict',already_assigned:'conflict',comment_required:'conflict',legacy_review_required:'conflict',history_full:'conflict',history_limit:'conflict',
  not_found:'unavailable',scope_unavailable:'unavailable',schema_unavailable:'unavailable',state_invalid:'unavailable'
 });
 function acknowledge(prepared,raw){
  if(!obj(prepared)||!own(routes,prepared.id)||prepared.action!==routes[prepared.id]||!obj(prepared.params)||!obj(raw))return fail('unknown_write');
  if(own(raw,'error'))return raw.ok===true?fail('unknown_write'):fail(typeof raw.error==='string'&&own(rejects,raw.error)?rejects[raw.error]:'unknown_write');
  if(raw.ok!==true)return fail('unknown_write');
  const {id,params:p}=prepared;let data;
  if(id==='avatarSet'||id==='avatarDelete'){
   if(!hex(raw.key,32)||own(p,'key')&&raw.key!==p.key||typeof raw.own!=='boolean'||!own(p,'key')&&raw.own!==true||raw.hasAvatar!==(id==='avatarSet')||typeof raw.cleanupPending!=='boolean')return fail('unknown_write');
   data={key:raw.key,own:raw.own,hasAvatar:raw.hasAvatar,cleanupPending:raw.cleanupPending};
  }else if(id==='receiptComment'||id==='receiptDecision'){
   if(raw.ref!==p.ref||raw.revision!==p.revision||typeof raw.repeat!=='boolean'||raw.notificationDelivered!==false)return fail('unknown_write');
   data={ref:p.ref,revision:p.revision,repeat:raw.repeat,notificationDelivered:false};
  }else if(id==='dovSave'){
   if(raw.period!==p.period||raw.code!==p.code||!str(raw.salon,1,200)||raw.pct!==p.pct||!rev(raw.revision)||![p.revision,p.revision+1].includes(raw.revision)||raw.payrollConfirmed!==false)return fail('unknown_write');
   data={period:p.period,code:p.code,salon:raw.salon,pct:p.pct,revision:raw.revision,payrollConfirmed:false};
  }else if(id==='newsMark'){
   if(JSON.stringify(raw.entries)!==JSON.stringify(p.entries)||!Number.isSafeInteger(raw.saved)||raw.saved<0||raw.saved>p.entries.length||raw.readbackConfirmed!==true||raw.deliveryConfirmed!==false)return fail('unknown_write');
   data={entries:p.entries,saved:raw.saved,deliveryConfirmed:false};
  }else if(id==='vmrSave'){
   if(typeof raw.duplicate!=='boolean'||!rev(raw.revision)||raw.revision<1||raw.revision!==p.revision+1||raw.bonusEligible!==false||raw.notificationStatus!=='pending_review')return fail('unknown_write');
   data={duplicate:raw.duplicate,revision:raw.revision,bonusEligible:false,notificationStatus:'pending_review'};
  }else{
   if(typeof raw.duplicate!=='boolean'||!uuid(raw.id)||raw.bonusEligible!==false||raw.notificationStatus!=='pending_review')return fail('unknown_write');
   data={id:raw.id,duplicate:raw.duplicate,bonusEligible:false,notificationStatus:'pending_review'};
  }
  // Ack is not readback, not payroll confirmation, and not delivery.
  return {state:'acknowledged',data,serverAcknowledged:true,readbackConfirmed:false,productionReady:false};
 }
 return Object.freeze({routes,prepare,acknowledge});
});

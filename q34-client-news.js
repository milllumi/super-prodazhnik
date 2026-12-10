/* v59f1: authenticated news and onboarding candidate. Read-only, no push or storage. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-rating.js'));
 else root.Q34ClientNews=factory(root.Q34ClientRating);
})(typeof globalThis==='object'?globalThis:this,function factory(Rating){
 'use strict';
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k),str=(s,a,b)=>typeof s==='string'&&s.length>=a&&s.length<=b&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s);
 const roles=['ТМ','РТТ','УТТ','СП','ПТТ','НОВИЧОК'],sellers=['СП','ПТТ','НОВИЧОК'];
 const fail=state=>({state,data:null,productionReady:false}),good=r=>r&&['ready','partial'].includes(r.state)&&r.data;
 const safe=r=>fail(['signed_out','scope_changed','forbidden','unavailable','conflict','invalid_request','invalid_response','stale','cleanup_failed'].includes(r?.state)?r.state:'invalid_response');
 const idOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(s),count=n=>Number.isSafeInteger(n)&&n>=0;
 function date(s){
  if(typeof s!=='string'||!/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}$/.test(s))return null;
  const [d,m,y,h,min]=s.split(/[. :]/),t=Date.parse(y+'-'+m+'-'+d+'T'+h+':'+min+':00+03:00');
  return Number.isFinite(t)&&new Date(t+10800000).toISOString()===y+'-'+m+'-'+d+'T'+h+':'+min+':00.000Z'?t:null;
 }
 function project(raw,role,actor,now){
  if(!roles.includes(role)||typeof actor!=='function'||!Number.isFinite(now))return fail('invalid_request');
  if(!obj(raw)||own(raw,'error')||raw.ok!==true||raw.format!=='q34-news-v1'||!obj(raw.profile)||!str(raw.profile.name,1,160)||raw.profile.role!==role||raw.profile.manager!==!sellers.includes(role)||!Array.isArray(raw.items)||raw.items.length>120||!Array.isArray(raw.mandatory)||!count(raw.unread)||raw.readTrackingAvailable!==true||typeof raw.canMarkRead!=='boolean'||raw.attachmentsAvailable!==false||raw.canModerate!==false||raw.canPublish!==false||raw.deliveryConfirmed!==false||(role==='ТМ'?!count(raw.moderationPending)||raw.moderationPending+raw.items.length>120:raw.moderationPending!==null))return fail('invalid_response');
  if(!actor(raw.profile.name))return fail('scope_changed');
  const at=Date.parse(raw.asOf);
  if(typeof raw.asOf!=='string'||!Number.isFinite(at)||new Date(at).toISOString()!==raw.asOf||Math.abs(now-at)>300000)return fail('invalid_response');
  const ids=new Set(),items=[];
  for(const x of raw.items){
   const t=date(x?.date);
   if(!obj(x)||!idOK(x.id)||typeof x.revision!=='string'||!/^[a-f0-9]{64}$/.test(x.revision)||ids.has(x.id)||t===null||t>at||!str(x.author,1,160)||!str(x.role,1,80)||!str(x.title,1,200)||!str(x.text,1,5000)||typeof x.read!=='boolean'||x.must!==(t>=at-14*86400000)||!count(x.attachmentCount)||x.attachmentCount>3)return fail('invalid_response');
   ids.add(x.id);items.push({id:x.id,revision:x.revision,date:x.date,author:x.author,role:x.role,title:x.title,text:x.text,read:x.read,must:x.must,attachmentCount:x.attachmentCount});
  }
  const mandatory=items.filter(x=>x.must&&!x.read).map(x=>x.id),unread=items.filter(x=>!x.read).length;
  if(JSON.stringify(mandatory)!==JSON.stringify(raw.mandatory)||unread!==raw.unread)return fail('invalid_response');
  return {state:'ready',data:{asOf:raw.asOf,items,mandatory,unread,moderationPending:raw.moderationPending,canMarkRead:raw.canMarkRead,attachmentsAvailable:false,deliveryConfirmed:false,productionReady:false}};
 }
 function stage(news,avatar,role){
  if(!good(news))return {phase:'news_unavailable',canEnter:false,promptAvatar:false,productionReady:false};
  if(news.data.mandatory.length)return {phase:'news_required',canEnter:false,promptAvatar:false,mandatory:news.data.mandatory.slice(),productionReady:false};
  if(!sellers.includes(role))return {phase:'workspace_candidate',canEnter:true,promptAvatar:false,productionReady:false};
  if(!good(avatar)||avatar.data.unavailable)return {phase:'avatar_unavailable',canEnter:false,promptAvatar:false,productionReady:false};
  if(avatar.data.missing)return {phase:'avatar_required',canEnter:false,promptAvatar:true,productionReady:false};
  return {phase:'workspace_candidate',canEnter:true,promptAvatar:false,productionReady:false};
 }
 // Local counts are not unread counts when the underlying inbox has no read tracking.
 function counters(news,vmr,receipts,role){
  const n=good(news)?news.data.unread:null;
  const v=good(vmr)&&Array.isArray(vmr.data.items)?vmr.data.items.length:null;
  const r=role==='ТМ'&&good(receipts)&&Number.isSafeInteger(receipts.data.total)?receipts.data.total:null;
  return {newsUnread:n,vmrVisibleEvents:v,receiptPendingEvents:r,tasksBadge:role==='ТМ'?r:null,baseTasksHidden:sellers.includes(role),exactUnreadTotal:null,deliveryConfirmed:false,productionReady:false};
 }
 function create(session,clearView,now=Date.now){
  if(typeof session?.status!=='function'||typeof session.capture!=='function'||typeof session.matchesActor!=='function'||typeof session.read!=='function'||typeof session.discardScope!=='function'||typeof clearView!=='function'||typeof now!=='function')throw new TypeError('Session and synchronous cleanup required');
  let serial=0;
  const cancel=()=>{serial++;};
  async function load(period){
   const id=++serial;
   try{const c=clearView();if(c===false||c&&typeof c.then==='function')return fail('cleanup_failed');}catch(e){return fail('cleanup_failed');}
   const status=session.status(),role=status.roleTitle;
   if(status.state!=='active')return fail('signed_out');
   if(!roles.includes(role)||status.role!==(sellers.includes(role)?'seller':'manager')||typeof period!=='string'||!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(period))return fail('invalid_request');
   const guard=session.capture(),live=()=>id===serial&&guard();
   async function read(a){if(!live())return fail('stale');let r;try{r=await session.read(a,{},'q34-news-reader');}catch(e){return fail(live()?'unavailable':'stale');}return !live()?fail('stale'):good(r)?r:safe(r);}
   async function news(){const r=await read('q34_news_get');if(!good(r))return r;const x=project(r.data,role,session.matchesActor,now());if(x.state==='scope_changed'){session.discardScope();return fail('scope_changed');}return x;}
   const first=await news();if(!good(first))return first;
   let avatar=null;
   if(!first.data.mandatory.length&&sellers.includes(role)){
    const r=await read('q34_avatar_self_get');if(!live())return fail('stale');
    avatar=good(r)?Rating.self(r.data,period):r;
    const second=await news();if(!good(second))return second;
    if(JSON.stringify(first.data.items)!==JSON.stringify(second.data.items)||JSON.stringify(first.data.mandatory)!==JSON.stringify(second.data.mandatory))return fail('conflict');
   }
   if(!live())return fail('stale');
   return {state:'ready',data:{period,news:first.data,onboarding:stage(first,avatar,role),productionReady:false}};
  }
  return Object.freeze({load,cancel});
 }
 return Object.freeze({project,stage,counters,create});
});

/* v59f2: scoped release inbox and explicitly confirmed news-read test adapter. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-news.js'));
 else root.Q34ClientNotification=factory(root.Q34ClientNews);
})(typeof globalThis==='object'?globalThis:this,function notificationFactory(News){
 'use strict';
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k),good=r=>r&&['ready','partial'].includes(r.state)&&r.data;
 const fail=state=>({state,data:null,productionReady:false});
 const roles=['ТМ','РТТ','УТТ','СП','ПТТ','НОВИЧОК'],managers=['ТМ','РТТ','УТТ'];
 const periodOK=p=>typeof p==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p);
 const text=(x,max)=>typeof x==='string'&&x.length>0&&x.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(x);
 const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString()===s;
 function project(raw,role,actor,now,period){
  if(!roles.includes(role)||typeof actor!=='function'||!Number.isFinite(now)||!periodOK(period))return fail('invalid_request');
  if(!obj(raw)||own(raw,'error')||raw.ok!==true||raw.format!=='q34-notification-v1'||!obj(raw.profile)||raw.profile.role!==role||raw.profile.manager!==managers.includes(role)||!text(raw.profile.name,160)||!iso(raw.asOf)||Math.abs(Date.parse(raw.asOf)-now)>300000||raw.sourceStatus!=='partial_observed'||raw.readTrackingAvailable!==false||raw.unread!==null||raw.deliveryConfirmed!==false||typeof raw.truncated!=='boolean'||!Array.isArray(raw.items)||raw.items.length>40||raw.truncated&&raw.items.length!==40)return fail('invalid_response');
  if(!actor(raw.profile.name))return fail('scope_changed');
  const at=Date.parse(raw.asOf),seen=new Set(),items=[];
  for(const x of raw.items){
   if(!obj(x)||typeof x.id!=='string'||!/^[a-zA-Z0-9_-]{1,120}$/.test(x.id)||seen.has(x.id)||!['news','release'].includes(x.kind)||x.kind==='release'&&!x.id.startsWith('rel-')||x.tab!=='news'||x.delivery!=='in_app_only'||!iso(x.at)||Date.parse(x.at)>at||Date.parse(x.at)<at-30*86400000||!text(x.title,200)||!text(x.text,1500))return fail('invalid_response');
   const prev=items.at(-1);if(prev&&(x.at>prev.at||x.at===prev.at&&prev.id.localeCompare(x.id)>0))return fail('invalid_response');
   seen.add(x.id);items.push({id:x.id,at:x.at,kind:x.kind,title:x.title,text:x.text,tab:'news',delivery:'in_app_only'});
  }
  return {state:'partial',data:{period,asOf:raw.asOf,items,truncated:raw.truncated,visibleCount:items.length,unread:null,readTrackingAvailable:false,deliveryConfirmed:false,productionReady:false}};
 }
 function create(session,clearView,now=Date.now){
  let serial=0;
  async function load(period){
   const id=++serial;
   try{const c=clearView();if(c===false||c&&typeof c.then==='function')return fail('cleanup_failed');}catch(e){return fail('cleanup_failed');}
   const status=session.status();if(status.state!=='active')return fail('signed_out');
   if(!periodOK(period)||!roles.includes(status.roleTitle))return fail('invalid_request');
   const guard=session.capture(),live=()=>id===serial&&guard();
   let r;try{r=await session.read('q34_notification_get',{},'q34-notification');}catch(e){return fail(live()?'unavailable':'stale');}
   if(!live())return fail('stale');if(!good(r))return fail(r.state);
   const p=project(r.data,status.roleTitle,session.matchesActor,now(),period);
   if(p.state==='scope_changed')session.discardScope();
   return p;
  }
  return Object.freeze({load,cancel:()=>{serial++;}});
 }
 // Only for the opt-in write test session. No automatic retry or synthetic mark.
 // Entries must originate from the exact displayed news projection.
 function markReader(session,now=Date.now){
  let pending=false,locked=false;
  async function mark(entries,confirmed){
   if(locked)return fail('unknown_write');if(pending)return fail('busy');if(confirmed!==true)return fail('confirmation_required');
   if(!Array.isArray(entries)||!entries.length||entries.length>50||new Set(entries.map(x=>x?.id)).size!==entries.length||entries.some(x=>!obj(x)||Object.keys(x).length!==2||typeof x.id!=='string'||!/^[a-zA-Z0-9_-]{1,120}$/.test(x.id)||typeof x.revision!=='string'||!/^[a-f0-9]{64}$/.test(x.revision)))return fail('invalid_request');
   const wanted=entries.map(x=>({id:x.id,revision:x.revision})),status=session.status();if(status.state!=='active')return fail('signed_out');
   const guard=session.capture();pending=true;let dispatched=false;
   async function fetchNews(){
    const r=await session.read('q34_news_get',{},'q34-mark-read');
    if(!good(r))return r;
    const p=News.project(r.data,status.roleTitle,session.matchesActor,now());if(p.state==='scope_changed')session.discardScope();return p;
   }
   try{
    const first=await fetchNews();if(!guard())return fail('stale');if(!good(first))return fail(first.state);
    if(!first.data.canMarkRead)return fail('unavailable');
    if(wanted.some(x=>!first.data.items.some(n=>n.id===x.id&&n.revision===x.revision)))return fail('conflict');
    dispatched=true;
    const ack=await session.write('newsMark',{entries:wanted},true);
    if(!['acknowledged','unknown_write'].includes(ack.state)){if(ack.state==='stale')locked=true;return fail(ack.state);}
    const post=session.capture();
    if(ack.state==='unknown_write')locked=true;
    const second=await fetchNews();
    if(!post()){locked=true;return fail('stale');}
    const match=good(second)&&wanted.every(x=>second.data.items.some(n=>n.id===x.id&&n.revision===x.revision&&n.read));
    if(!match){locked=true;return fail('unknown_write');}
    if(ack.state!=='acknowledged')return {state:'observed_unattributed',data:null,readbackConfirmed:false,productionReady:false};
    return {state:'verified',data:{news:second.data,readbackConfirmed:true},productionReady:false};
   }catch(e){if(dispatched)locked=true;return fail(dispatched?'unknown_write':'unavailable');}
   finally{pending=false;}
  }
  return Object.freeze({mark,status:()=>({pending,locked,productionReady:false})});
 }
 return Object.freeze({project,create,markReader});
});

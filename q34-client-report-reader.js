/* v59d2: session-bound read-only report orchestration; no endpoint or cache. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-reports.js'));
 else root.Q34ClientReportReader=factory(root.Q34ClientReports);
})(typeof globalThis==='object'?globalThis:this,function factory(reports){
 'use strict';
 const fail=state=>({state,data:null});
 const ok=r=>r&&(r.state==='ready'||r.state==='partial')&&r.data;
 const errors=['signed_out','scope_changed','forbidden','unavailable','conflict','invalid_request','invalid_response','stale','cleanup_failed','unknown_write'];
 const safeError=r=>fail(errors.includes(r?.state)?r.state:'invalid_response');
 const periodOK=p=>typeof p==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p);
 const canonical=s=>JSON.stringify([s.period,s.section??null,s.actor??null,s.salons.map(x=>[x.code,x.name,x.brand]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)]);
 function create(session,clearView){
  if(typeof session?.status!=='function'||typeof session.capture!=='function'||typeof session.matchesActor!=='function'||typeof session.read!=='function'||typeof session.discardScope!=='function'||typeof clearView!=='function')throw new TypeError('Session and synchronous view cleanup required');
  let serial=0;
  async function load(type,period,selector){
   const id=++serial;
   try{const c=clearView();if(c===false||c&&typeof c.then==='function')return fail('cleanup_failed');}catch(e){return fail('cleanup_failed');}
   const status=session.status();
   if(id!==serial)return fail('stale');
   if(status.state!=='active')return fail('signed_out');
   if(status.role!=='manager'||status.roleTitle!=='ТМ')return fail('forbidden');
   if(!periodOK(period)||!(type==='daily'?['dayres','dayplan']:['eco','op']).includes(selector))return fail('invalid_request');
   const guard=session.capture(),live=()=>id===serial&&guard();
   const scopeAction=type==='daily'?'q34_scope_get':'q34_data_get';
   const scopeParams=type==='daily'?{section:selector}:{};
   const reportAction=type==='daily'?'q34_daily_get':'q34_kpi_get';
   const reportParams=type==='daily'?{section:selector}:{kind:selector};
   const projectScope=r=>type==='daily'?reports.scope(r,period,selector):reports.tmScope(r,period);
   const request=async(action,params)=>{
    if(!live())return fail('stale');
    let r;try{r=await session.read(action,params,'q34-report-reader');}catch(e){return fail(live()?'unavailable':'stale');}
    if(id!==serial)return fail('stale');
    if(!ok(r))return safeError(r);
    return live()?r:fail('stale');
   };
   const first=await request(scopeAction,scopeParams);if(!ok(first))return first;
   const before=projectScope(first.data);if(!ok(before))return safeError(before);
   if(type==='kpi'&&!session.matchesActor(before.data.actor))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
   const raw=await request(reportAction,reportParams);if(!ok(raw))return raw;
   const last=await request(scopeAction,scopeParams);if(!ok(last))return last;
   if(!live())return fail('stale');
   const after=projectScope(last.data);if(!ok(after))return safeError(after);
   if(type==='kpi'&&!session.matchesActor(after.data.actor)||canonical(before.data)!==canonical(after.data)){
    return fail(session.discardScope()?'scope_changed':'cleanup_failed');
   }
   const result=type==='daily'?reports.daily(raw.data,before.data):reports.kpi(raw.data,before.data,selector);
   if(!live())return fail('stale');
   return ok(result)?result:safeError(result);
  }
  return Object.freeze({daily:(period,section)=>load('daily',period,section),kpi:(period,kind)=>load('kpi',period,kind),cancel:()=>{serial++;}});
 }
 return Object.freeze({create});
});

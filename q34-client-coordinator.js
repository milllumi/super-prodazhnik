/* v59d4: single report coordinator; no DOM, endpoint, storage or raw API. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-session.js'),require('./q34-client-navigation.js'),require('./q34-client-report-reader.js'),require('./q34-client-personal.js'),require('./q34-client-operational.js'),require('./q34-client-rut.js'),require('./q34-client-rating.js'),require('./q34-client-receipts.js'),require('./q34-client-news.js'),require('./q34-client-notification.js'));
 else root.Q34ClientCoordinator=factory(root.Q34ClientSession,root.Q34ClientNavigation,root.Q34ClientReportReader,root.Q34ClientPersonal,root.Q34ClientOperational,root.Q34ClientRut,root.Q34ClientRating,root.Q34ClientReceipts,root.Q34ClientNews,root.Q34ClientNotification);
})(typeof globalThis==='object'?globalThis:this,function factory(Session,Navigation,Reports,Personal,Operational,Rut,Rating,Receipts,News,Notification){
 'use strict';
 const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
 const periodOK=p=>typeof p==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p);
 const seller=['СП','ПТТ'],local=['РТТ','УТТ'],tm=['ТМ'],all=[...seller,...local,...tm];
 // Explicit integration registry, not a permission grant. All readers recheck server scope.
 // No raw transport, section names, or actions are accepted from the UI.
 const entry=(section,roles,reader,method,args=[])=>({section,roles,reader,method,args});
 const registry=Object.freeze({
  personal:entry('main',seller,'personal','personal'),
  point:entry('point',seller,'personal','point'),
  motivation:entry('bonus',seller,'personal','motivation'),
  managerPersonal:entry('results',local,'personal','personal'),
  dayResults:entry('dayres',tm,'reports','daily',['dayres']),
  dayPlan:entry('dayres',tm,'reports','daily',['dayplan']),
  eco:entry('reports',tm,'reports','kpi',['eco']),
  op:entry('reports',tm,'reports','kpi',['op']),
  team:entry('dl',tm,'operational','team'),
  pulse:entry('pulse',tm,'operational','pulse'),
  vmrOfficial:entry('vmr',all,'operational','official'),
  vmrManual:entry('vmr',all,'operational','manual'),
  vmrAnalytics:entry('vmr',all,'operational','analytics',['filter']),
  vmrCoach:entry('vmr',all,'operational','coach'),
  vmrInbox:entry('vmr',all,'operational','inbox'),
  dov:entry('reports',tm,'operational','dov',['code']),
  dovHistory:entry('reports',tm,'operational','dovHistory',['code']),
  rut:entry('managerbonus',local,'rut','snapshot'),
  rutScenario:entry('managerbonus',local,'rut','scenario',['scenario']),
  tmRating:entry('tmrating',tm,'rating','rating',['nomination']),
  sellerRating:entry('rating',seller,'rating','sellerRating',['nomination']),
  avatarSelf:entry('avatar',[...all,'НОВИЧОК'],'rating','self'),
  avatarRoster:entry('avatars',tm,'rating','roster'),
  avatarAdmin:entry('avatars',tm,'rating','admin',['key']),
  attachment:entry('attach',all,'receipts','analytics',['receiptOptions']),
  attachmentReview:entry('attach',all,'receipts','reviewList',['receiptOptions']),
  attachmentHistory:entry('attach',all,'receipts','history',['receiptOptions']),
  receiptAnalytics:entry('receiptanalytics',[...tm,...local],'receipts','analytics',['receiptOptions']),
  receiptTasks:entry('tasks',[...tm,...local],'receipts','tasks',['receiptOptions']),
  receiptHistory:entry('tasks',[...tm,...local],'receipts','history',['receiptOptions']),
  receiptInbox:entry('tasks',tm,'receipts','inbox',['receiptOptions']),
  news:entry('news',[...all,'НОВИЧОК'],'news','load'),
  notifications:entry('notifications',[...all,'НОВИЧОК'],'notification','load')
 });
 const fail=(state,report=null)=>({state,report,data:null,productionReady:false});
 const validRole=s=>s?.state==='active'&&((s.role==='seller'&&[...seller,'НОВИЧОК'].includes(s.roleTitle))||(s.role==='manager'&&[...tm,...local].includes(s.roleTitle)));
 function permitted(s,id,desktop=false){
  if(!validRole(s)||!own(registry,id))return false;
  const r=registry[id],nav=Navigation.resolve(s,r.section,desktop);
  return r.roles.includes(s.roleTitle)&&nav.id===r.section&&['read_candidate','unavailable'].includes(nav.state);
 }
 function catalog(status,desktop=false){
  const nav=Navigation.view(status,desktop),reports=Object.keys(registry).filter(id=>permitted(status,id,desktop)).map(id=>({id,section:registry[id].section,state:'integration_candidate'}));
  return {state:nav.state,menu:nav.menu,pinned:nav.pinned,defaultId:nav.defaultId,reports,newsGate:nav.newsGate,productionReady:false};
 }
 function create(transport,options){
  if(typeof transport!=='function'||typeof options?.purge!=='function'||typeof options?.clearView!=='function')throw new TypeError('Transport and synchronous purge/clearView required');
  let serial=0,readers=null;
  function cancelReaders(){serial++;if(readers)for(const r of Object.values(readers))r.cancel();}
  if(options.bindIsolatedGrantDispatch!==undefined&&(options.isolatedGrantWrite!==true||typeof options.bindIsolatedGrantDispatch!=='function'))throw new TypeError('Explicit isolated grant assembly required');
  const session=Session.create(transport,{now:options.now,purge:reason=>{cancelReaders();return options.purge(reason);},...(options.bindIsolatedGrantDispatch===undefined?{}:{isolatedGrantWrite:true,bindIsolatedGrantDispatch:dispatch=>options.bindIsolatedGrantDispatch(req=>{cancelReaders();return dispatch(req)})})});
  // Trusted audit assembly only: expose a narrow session-bound read capability, never token or writes.
  if(options.bindIsolatedReadBridge!==undefined){
   if(options.isolatedReadBridge!==true||typeof options.bindIsolatedReadBridge!=='function')throw new TypeError('Explicit isolated read bridge required');
   const allowed=new Set(['q34_auth_activity_get','q34_source_registry_get','q34_tariff_catalog_get','q34_data_get','q34_team_get','q34_grant_get','q34_manager_roster_get','q34_discrepancy_get','q34_management_month_get','q34_selected_report_get']);
   options.bindIsolatedReadBridge(Object.freeze({status:session.status,capture:session.capture,matchesActor:session.matchesActor,discardScope:session.discardScope,
    readLocalScope:()=>{const s=session.status();if(s.state!=='active')return Promise.resolve(fail('signed_out'));if(s.role!=='manager'||!local.includes(s.roleTitle))return Promise.resolve(fail('forbidden'));return session.read('q34_personal_get',{},'isolated-local-scope')},
    readLocalReconciliation:()=>{const s=session.status();if(s.state!=='active')return Promise.resolve(fail('signed_out'));if(s.role!=='manager'||!local.includes(s.roleTitle))return Promise.resolve(fail('forbidden'));return session.read('q34_reconciliation_get',{},'isolated-local-reconciliation')},
    readSystem:(action,params)=>{if(!allowed.has(action))return Promise.resolve(fail('invalid_request'));const s=session.status();if(s.state!=='active')return Promise.resolve(fail('signed_out'));if(s.role!=='manager'||s.roleTitle!=='ТМ')return Promise.resolve(fail('forbidden'));if(['q34_data_get','q34_team_get','q34_manager_roster_get','q34_management_month_get'].includes(action)&&(!obj(params)||Object.keys(params).length!==0))return Promise.resolve(fail('invalid_request'));return session.read(action,params,'isolated-system-'+action)}}));
  }
  // One coordinator owns view clearing; readers remain isolated and never render directly.
  const noop=()=>true;
  readers={reports:Reports.create(session,noop),personal:Personal.create(session,noop),operational:Operational.create(session,noop),rut:Rut.create(session,noop),rating:Rating.create(session,noop),receipts:Receipts.create(session,noop),news:News.create(session,noop,options.now??Date.now),notification:Notification.create(session,noop,options.now??Date.now)};
  function clear(){cancelReaders();try{const r=options.clearView();return !(r===false||r&&typeof r.then==='function');}catch(e){return false;}}
  async function load(id,period,params={}){
   if(!clear())return fail('cleanup_failed');
   const seq=serial,s=session.status();
   if(seq!==serial)return fail('stale');
   if(!validRole(s))return fail(s.state==='cleanup_failed'?'cleanup_failed':'signed_out');
   if(!own(registry,id)||!obj(params)||!periodOK(period))return fail('invalid_request');
   if(!permitted(s,id))return fail('forbidden');
   const spec=registry[id],keys=spec.args.filter(x=>['filter','code','scenario','nomination','key','receiptOptions'].includes(x));
   if(Object.keys(params).some(k=>!keys.includes(k)))return fail('invalid_request');
   if(keys.includes('filter')&&own(params,'filter')&&!obj(params.filter)||keys.includes('code')&&(typeof params.code!=='string'||!params.code.trim())||keys.includes('scenario')&&!obj(params.scenario)||keys.includes('nomination')&&own(params,'nomination')&&typeof params.nomination!=='string'||keys.includes('key')&&typeof params.key!=='string'||keys.includes('receiptOptions')&&own(params,'receiptOptions')&&!obj(params.receiptOptions))return fail('invalid_request');
   let copied;
   try{copied=structuredClone(params);}catch(e){return fail('invalid_request');}
   const args=spec.args.map(x=>keys.includes(x)?(x==='filter'?copied.filter??{}:x==='nomination'?copied.nomination??'all':x==='receiptOptions'?copied.receiptOptions??{}:copied[x]):x),guard=session.capture();
   let r;try{r=await readers[spec.reader][spec.method](period,...args);}catch(e){return fail(seq===serial&&guard()?'unavailable':'stale');}
   // Server revocation or forbidden may synchronously purge and advance serial.
   if(seq!==serial||!guard())return fail('stale');
   if(!r||!['ready','partial'].includes(r.state)||!r.data)return fail(['signed_out','scope_changed','forbidden','unavailable','conflict','invalid_request','invalid_response','stale','cleanup_failed','unknown_write'].includes(r?.state)?r.state:'invalid_response',id);
   if(r.data.productionReady!==false||r.data.period!==period)return fail('invalid_response',id);
   return {state:r.state,report:id,data:r.data,productionReady:false};
  }
  // No raw session.read or token exposed. The UI must render only the current returned result.
  return Object.freeze({status:session.status,menu:desktop=>catalog(session.status(),desktop),login:session.login,logout:session.logout,revokeAll:session.revokeAll,load,cancel:()=>clear()});
 }
 return Object.freeze({catalog,create});
});

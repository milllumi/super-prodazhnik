'use strict';
// Isolated composition root, not browser deployment or permission grant.
const Coordinator=require('../q34-client-coordinator.js'),Hub=require('./management-read-hub-p3.cjs'),Reports=require('../q34-client-reports.js'),Operational=require('../q34-client-operational.js'),LocalRecon=require('./management-local-reconciliation-p3.cjs');
function createUnified(transport,options,Coordinator,Hub,Reports,Operational,LocalRecon){
 const deny=()=>{throw Error("isolated_scope_denied")};
 if(options?.isolatedReadBridge!==true||typeof transport!=="function"||!["purge","clearView","readContext","readReport"].every(k=>typeof options[k]==="function"))throw TypeError("explicit isolated host required");
 const grantEnabled=options.isolatedGrantWrite===true;
 if(grantEnabled&&(typeof options.grantStore?.compareAndSwap!=='function'||typeof options.grantNonce!=='function'))throw TypeError('Explicit isolated grant store required');
 const grantStore=grantEnabled?options.grantStore:null,grantNonce=grantEnabled?options.grantNonce.bind(options):null;
 let session=null,hub=null,sessionGuard=null,serial=0,grantDispatch=null,editor=null;
 const destroyEditor=()=>{const old=editor;editor=null;old?.destroy()};
 const invalidate=()=>{serial++;destroyEditor();hub?.close();hub=null;sessionGuard=null};
 const core=Coordinator.create(transport,{now:options.now,clearView:options.clearView,purge:reason=>{invalidate();return options.purge(reason)},isolatedReadBridge:true,bindIsolatedReadBridge:s=>{session=s},...(grantEnabled?{isolatedGrantWrite:true,bindIsolatedGrantDispatch:d=>{grantDispatch=d}}:{})});
 const sections={auth:"auth",links:"links",access:"access",tariffs:"tariffs",summary:"pivot",discrepancy:"receiptquality",tmBonus:"tmbonus",reports:"reports"};
 const active=()=>session.status().state==="active";
 function switchView(){serial++;destroyEditor();hub?.cancel();return serial}
 const current=seq=>seq===serial&&active()&&seq===serial;
 const wrap=(v,seq,id)=>{
  const live=()=>current(seq)&&v.capture()();
  const guarded=fn=>async(...args)=>{if(!live())return deny();const result=await fn(...args);if(!live())return deny();return result};
  // This bridge is read-only, including access. Explicit grant mutations stay in P3 isolated writer.
  if(id==="discrepancy"){
   let ticket=0;
   return Object.freeze({capture:()=>live,load:guarded(async(params={})=>{
    const n=++ticket;if(!params||Object.getPrototypeOf(params)!==Object.prototype||!(Object.keys(params).length===0||Object.keys(params).length===2&&Object.hasOwn(params,"filter")&&Object.hasOwn(params,"page")))return deny();
    const q={filter:params.filter??"all",page:params.page??1},r=await session.readSystem("q34_discrepancy_get",q);
    if(!live()||n!==ticket||!r||r.state!=="ready"||!r.data)return deny();
    if(!session.matchesActor(r.data.actor)){session.discardScope();return deny()}
    return {...r.data.report,scopePolicy:"matched-territory-period-only"};
   })});
  }
  if(id==="summary"||id==="tmBonus"||id==="reports")return Object.freeze({capture:()=>live,load:guarded(v.load)});
  return Object.freeze({capture:()=>live,readScope:guarded(v.readScope),read:guarded(v.read)});
 };
 function getHub(){
  if(hub&&sessionGuard?.())return hub;
  hub?.close();sessionGuard=session.capture();const guard=sessionGuard;let territory=null,membership=null,managerMembership=null;
  hub=Hub.create({isolatedWriteTest:true,capture:()=>guard,readContext:async()=>{
   if(!guard()||session.status().roleTitle!=="ТМ")return deny();
   const seq=serial,c=await options.readContext();
   if(!guard()||seq!==serial)return deny();
   if(!c||!session.matchesActor(c.actor)||c.role!=="TM"){session.discardScope();return deny()}
   // The independently supplied source context cannot enlarge authenticated territory.
   const r=await session.readSystem("q34_data_get",{});
   if(!guard()||seq!==serial)return deny();
   if(!r||!["ready","partial"].includes(r.state)||!r.data)return deny();
   const v=Reports.tmScope(r.data,c.period);
   if(v.state!=="ready"||!session.matchesActor(v.data.actor)){session.discardScope();return deny()}
   const list=v.data.salons,signature=JSON.stringify(list.map(s=>[s.code,s.name,s.brand]).sort((a,b)=>a[0].localeCompare(b[0])));
   const same=(z,s)=>z.code===s.code&&z.name===s.name&&z.brand===s.brand;
   if(territory!==null&&territory!==signature||
      c.access!==null&&(!Array.isArray(c.access?.targets)||!c.access.targets.every(t=>Array.isArray(t?.salons)&&t.salons.every(z=>list.some(s=>same(z,s)))))||
      c.summary!==null&&(!Array.isArray(c.summary?.shops)||c.summary.shops.length!==list.length||!c.summary.shops.every(z=>list.some(s=>s.code===z?.code&&s.name===z.label)))||
      c.discrepancy!==null&&(!Array.isArray(c.discrepancy?.shops)||!c.discrepancy.shops.every(z=>list.some(s=>s.code===z)))||
      c.tmBonus!=null&&(!Array.isArray(c.tmBonus.shops)||c.tmBonus.shops.length!==list.length||!c.tmBonus.shops.every(z=>list.some(s=>s.code===z?.code&&s.name===z.label&&s.brand===z.brand)))||
      c.reports!=null&&(!Array.isArray(c.reports.scope?.shops)||c.reports.scope.shops.length!==list.length||!c.reports.scope.shops.every(z=>list.some(s=>same(z,s))))){
    session.discardScope();return deny()
   }
   // q34_team_get is the observed worked roster, not historical or complete staffing.
   if(c.access!==null||c.system!==null){
    const t=await session.readSystem("q34_team_get",{});
    if(!guard()||seq!==serial)return deny();
    if(!t||!["ready","partial"].includes(t.state)||!t.data)return deny();
    const team=Operational.team(t.data,{...v.data,role:"ТМ"});
    if(team.state!=="partial"||!team.data){session.discardScope();return deny()}
    const norm=s=>typeof s==="string"?s.toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim():"";
    const rows=team.data.rows,stamp=JSON.stringify(rows.map(z=>[norm(z.name),z.name,z.role,z.code]).sort((a,b)=>a[0].localeCompare(b[0])));
    const seller=(name,role)=>rows.some(z=>z.name===name&&z.role===role);
    const validTargets=c.access===null||c.actor===norm(c.actor)&&c.access.targets.every(z=>z.key===norm(z.label)&&seller(z.label,"СП")&&z.salons.length===list.length&&new Set(z.salons.map(q=>q.code)).size===list.length&&z.salons.every(q=>q.key===norm(q.name)));
    let verifiedManagers=[];
    if(c.system!==null&&Array.isArray(c.system?.people)&&c.system.people.some(z=>["РТТ","УТТ"].includes(z?.role))){
     const m=await session.readSystem("q34_manager_roster_get",{});
     if(!guard()||seq!==serial)return deny();
     if(!m||m.state!=="ready"||!m.data)return deny();
     if(m.data.period!==c.period||!session.matchesActor(m.data.actor)){session.discardScope();return deny()}
     verifiedManagers=m.data.people;
     const mark=JSON.stringify(verifiedManagers.map(z=>[z.name,z.role]).sort((a,b)=>a[0].localeCompare(b[0])));
     if(managerMembership!==null&&managerMembership!==mark){session.discardScope();return deny()}
     managerMembership=mark;
    }
    const validPeople=c.system===null||Array.isArray(c.system?.people)&&c.system.people.every(z=>z?.role==="ТМ"?session.matchesActor(z.name):["СП","ПТТ"].includes(z?.role)?seller(z.name,z.role):verifiedManagers.some(m=>m.name===z?.name&&m.role===z?.role));
    if(membership!==null&&membership!==stamp||!validTargets||!validPeople){session.discardScope();return deny()}
    membership=stamp;
   }
   territory=signature;return c;
  },read:async request=>{
   if(!guard())return deny();
   const {action,...params}=request;if(!['q34_auth_activity_get','q34_source_registry_get','q34_tariff_catalog_get','q34_grant_get'].includes(action))return deny();const r=await session.readSystem(action,params);
   if(!guard()||!r||!["ready","partial"].includes(r.state)||!r.data)return deny();
   return r.data;
  },readReport:async id=>{if(!guard())return deny();const r=await options.readReport(id);if(!guard())return deny();return r},
  write:async()=>deny(),nonce:()=>deny(),store:{compareAndSwap:async()=>false}});
  return hub;
 }
 async function openGrant(seq,period){
   if(!grantEnabled||!grantDispatch||!current(seq)||period!=="2026-12"||session.status().roleTitle!=="ТМ"||!core.menu().menu.some(x=>x.id==="access"))return deny();
   const v=await getHub().open("access"),live=()=>current(seq)&&v.capture()();
   if(!live())return deny();
   const p=require('./management-provider-p3.cjs').create({isolatedWriteTest:true,capture:()=>live,readScope:v.readScope,read:v.read,write:async req=>{if(!live())return deny();return grantDispatch(req)},nonce:grantNonce,store:grantStore});
   const writer=require('./management-grant-write-p2.cjs').create(p);
   // No raw write, token, reservation or storage capability leaves the trusted assembly.
   return {live,provider:p,writer};
  }
 async function mountAccessEditor(root,period="2026-12"){
  const seq=switchView();if(!core.cancel())return deny();
  const {live,provider:p,writer}=await openGrant(seq,period);
  if(!live())return deny();
  const m=require('./management-grant-ui-p2.cjs').mountConfirmed(root,{isolatedWriteTest:true,capture:()=>live,readScope:p.readScope,read:p.read},writer);
  editor=m;
  if(!await m.load()||!live()||editor!==m){m.destroy();if(editor===m)editor=null;return deny()}
  // UI owns confirmation token; callers can only check/close the mounted view.
  return Object.freeze({checkSession:()=>editor===m&&m.checkSession(),destroy(){if(editor===m)editor=null;m.destroy()}});
 }
 async function mountLocalReconciliation(root,period="2026-12"){
  if(options.isolatedServerReconciliation!==true)return deny();
  const v=await open("reconciliation",period);
  if(!v.capture()())return deny();
  const m=v.mount(root);editor=m;
  if(!await m.load()||editor!==m||!m.checkSession()){m.destroy();if(editor===m)editor=null;return deny()}
  return Object.freeze({checkSession:()=>editor===m&&m.checkSession(),destroy(){if(editor===m)editor=null;m.destroy()}});
 }
 async function open(id,period="2026-12"){
  const seq=switchView();if(!core.cancel())return deny();
  if(id==="accessWrite"){
   const {live,writer}=await openGrant(seq,period);
   return Object.freeze({capture:()=>live,prepare:input=>writer.prepare(input),commit:writer.commit,state:writer.state,cancel:writer.cancel});
  }
  if(id==="selectedReports"){
   if(!current(seq)||period!=="2026-12"||session.status().roleTitle!=="ТМ"||!core.menu().menu.some(x=>x.id==="reports"))return deny();
   return require('./management-selected-provider-p3.cjs').create(session,()=>current(seq),period);
  }
  if(id==="month"){
   if(!current(seq)||period!=="2026-12"||session.status().roleTitle!=="ТМ"||!core.menu().menu.some(x=>x.id==="results"))return deny();
   return require('./management-month-provider-p3.cjs').create(session,()=>current(seq),period);
  }
  if(id==="reconciliation"){
   if(!current(seq)||period!=="2026-12"||!["РТТ","УТТ"].includes(session.status().roleTitle)||!core.menu().menu.some(x=>x.id==="recon"))return deny();
   const v=options.isolatedServerReconciliation===true?require('./management-local-server-provider-p3.cjs').open(session,()=>current(seq),period,options.now??Date.now):await LocalRecon.open(session,options,()=>current(seq),period);
   if(!current(seq)||!v.capture()())return deny();return v;
  }
  if(!current(seq)||session.status().roleTitle!=="ТМ"||!Object.hasOwn(sections,id)||period!=="2026-12"||!core.menu().menu.some(x=>x.id===sections[id]))return deny();
  const v=await getHub().open(id);if(!current(seq)||!v.capture()())return deny();return wrap(v,seq,id);
 }
 async function load(id,period,params={}){
  const seq=switchView(),r=await core.load(id,period,params);
  if(r.data!==null&&!current(seq))return {state:"stale",report:null,data:null,productionReady:false};
  return r;
 }
 return Object.freeze({status:core.status,menu:core.menu,login:core.login,logout:core.logout,revokeAll:core.revokeAll,load,open,...(grantEnabled?{mountAccessEditor}:{}),...(options.isolatedServerReconciliation===true?{mountLocalReconciliation}:{}),cancel(){switchView();return core.cancel()},checkSession:()=>active()});
}
module.exports={create:(transport,options)=>createUnified(transport,options,Coordinator,Hub,Reports,Operational,LocalRecon)};

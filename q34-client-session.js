/* v59b: isolated session lifecycle. Transport and UI purge are supplied by the caller. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-contract.js'),require('./q34-client-write.js'));
 else root.Q34ClientSession=factory(root.Q34ClientContract,root.Q34ClientWrite);
})(typeof globalThis==='object'?globalThis:this,function(contract,writes){
 'use strict';
 const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
 const fail=(state,message)=>({state,message,data:null});
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const roles=Object.freeze({seller:['СП','ПТТ','НОВИЧОК'],manager:['ТМ','РТТ','УТТ']});
 function loginResponse(r,now){
  if(!r||typeof r!=='object'||Array.isArray(r)||own(r,'error')||r.ok!==true||!uuid(r.token)||!own(roles,r.role)||!roles[r.role].includes(r.roleTitle)||typeof r.expires!=='string')return null;
  if(!Number.isFinite(now))return null;
  const expires=Date.parse(r.expires);
  if(!Number.isFinite(expires)||new Date(expires).toISOString()!==r.expires||expires<=now||expires>now+21660000)return null;
  return {token:r.token,role:r.role,roleTitle:r.roleTitle,expires};
 }
 function create(transport,options){
  if(typeof transport!=='function'||typeof options?.purge!=='function'||!contract?.create)throw new TypeError('Transport and synchronous purge required');
  const now=typeof options.now==='function'?options.now:Date.now,client=contract.create(transport);
  let current=null,phase='signed_out',generation=0,cleanupOK=true;
  // Disabled by default; coordinator never opts in. An unknown write locks this instance.
  const writeEnabled=options.enableWrites===true;let writeLocked=false,writePending=false,grantPending=false;
  const norm=s=>typeof s==='string'?s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim():'';
  function matchesActor(name){expire();return !!current&&phase==='active'&&!!norm(name)&&norm(name)===current.actorKey;}
  function invalidate(reason,next='signed_out'){
   current=null;generation++;client.clear();phase=next;
   try{const result=options.purge(reason);cleanupOK=!(result===false||result&&typeof result.then==='function');}
   catch(e){cleanupOK=false;}
   if(!cleanupOK)phase='cleanup_failed';
   return cleanupOK;
  }
  function expire(){
   if(current&&(!Number.isFinite(now())||current.expires<=now()))invalidate('expired');
  }
  function status(){
   expire();
   return {state:phase,role:current?.role??null,roleTitle:current?.roleTitle??null,expires:current?new Date(current.expires).toISOString():null};
  }
  // A closure binds a multi-request operation to this exact session generation.
  function capture(){expire();const g=generation,active=current!==null&&phase==='active';return ()=>{expire();return active&&generation===g&&current!==null&&phase==='active';};}
  function discardScope(){expire();return current&&phase==='active'?invalidate('scope_changed'):false;}
  async function login(login,pin){
   expire();
   if(grantPending||phase==='authenticating'||phase==='ending')return fail('busy','Дождитесь завершения операции');
   if(current)return fail('already_signed_in','Сначала завершите текущую сессию');
   if(typeof login!=='string'||!login.trim()||login.length>160||typeof pin!=='string'||!/^\d{4}$/.test(pin))return fail('invalid_request','Проверьте ФИО и PIN');
   if(!invalidate('before_login','authenticating'))return fail('cleanup_failed','Не удалось очистить данные предыдущего сеанса');
   const g=generation;
   let response;
   try{response=await transport({action:'q34_session_login',login:login.trim(),pin});}
   catch(e){if(g!==generation)return fail('stale','Запрос устарел');phase='signed_out';return fail('unavailable','Не удалось подтвердить вход');}
   if(g!==generation)return fail('stale','Запрос устарел');
   if(response&&own(response,'error')){
    phase='signed_out';
    if(response.error==='bad_credentials')return fail('bad_credentials','Неверные данные или доступ не подтверждён');
    if(response.error==='locked')return fail('locked','Вход временно заблокирован');
    return fail('unavailable','Вход недоступен');
   }
   const next=loginResponse(response,now());
   if(!next||!client.start(next.token)){phase='signed_out';return fail('invalid_response','Не удалось подтвердить вход');}
   current={...next,actorKey:norm(login)};phase='active';
   return {state:'active',message:null,data:status()};
  }
  async function read(action,params={},channel=action){
   if(grantPending)return fail('busy','Сохранение уже выполняется');
   expire();if(!current||phase!=='active')return fail('signed_out','Войдите снова');
   const g=generation,result=await client.read(action,params,channel);
   expire();
   if(g!==generation||!current)return fail('stale','Запрос устарел');
   if(result.state==='signed_out'||result.state==='scope_changed'){
    if(!invalidate(result.state))return fail('cleanup_failed','Не удалось очистить данные сеанса');
    return result;
   }
   if(result.state==='forbidden'){
    // A denied report must not leave the previous report on screen. Invalidate
    // all in-flight reads, but preserve the currently authenticated account.
    const active=current;
    if(!invalidate('forbidden'))return fail('cleanup_failed','Не удалось очистить данные сеанса');
    if(active.expires<=now()||!client.start(active.token))return fail('signed_out','Войдите снова');
    current=active;phase='active';
   }
   return result;
  }
  async function write(id,input,confirmed){
   expire();
   if(!writeEnabled||!writes?.prepare||!writes?.acknowledge)return fail('unavailable','Сохранение ещё недоступно');
   if(writePending||grantPending)return fail('busy','Сохранение уже выполняется');
   if(!current||phase!=='active')return fail('signed_out','Войдите снова');
   if(writeLocked)return fail('unknown_write','Результат предыдущего сохранения не подтверждён; требуется сверка');
   if(confirmed!==true)return fail('confirmation_required','Подтвердите сохранение');
   const p=writes.prepare(id,input,status());if(!p)return fail('invalid_request','Некорректное сохранение');
   // Invalidate all in-flight reads before dispatch, and purge the previous view.
   const active=current;
   if(!invalidate('before_write','writing'))return fail('cleanup_failed','Не удалось очистить данные');
   current=active;phase='writing';const g=generation;writePending=true;
   let raw;try{raw=await transport({action:p.action,token:active.token,...p.params});}catch(e){raw=null;}
   finally{writePending=false;}
   const result=writes.acknowledge(p,raw);
   expire();
   if(g!==generation||!current){
    // No result for an old account, even if the operation may have committed.
    if(result.state==='unknown_write'||result.state==='acknowledged')writeLocked=true;
    return fail('stale','Сеанс изменился; результат записи требует сверки');
   }
   if(result.state==='unknown_write')writeLocked=true;
   if(['signed_out','scope_changed'].includes(result.state)){
    if(!invalidate(result.state))return fail('cleanup_failed','Не удалось очистить данные');
    return result;
   }
   if(!client.start(active.token)){invalidate('write_session_invalid');return fail('signed_out','Войдите снова');}
   phase='active';
   return result;
  }
  // Private isolated grant transport; trusted writer owns confirmation, CAS and readback.
  // Never expose this capability or the session token through the public object.
  if(options.bindIsolatedGrantDispatch!==undefined){
   if(options.isolatedGrantWrite!==true||typeof options.bindIsolatedGrantDispatch!=='function')throw new TypeError('Explicit isolated grant bridge required');
   options.bindIsolatedGrantDispatch(async request=>{
    expire();
    if(grantPending||writePending||writeLocked||!current||phase!=='active'||current.role!=='manager'||current.roleTitle!=='ТМ')return null;
    const exact=(x,k)=>x&&Object.getPrototypeOf(x)===Object.prototype&&Object.getOwnPropertySymbols(x).length===0&&Object.getOwnPropertyNames(x).length===k.length&&k.every(z=>{const p=Object.getOwnPropertyDescriptor(x,z);return p?.enumerable&&own(p,'value')});
    const string=x=>typeof x==='string'&&x.length>0&&x.length<=200&&!/[\x00-\x1f]/.test(x)&&norm(x)===x;
    const list=a=>Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length>0&&a.length<=2000&&Object.getOwnPropertySymbols(a).length===0&&Object.getOwnPropertyNames(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>{const p=Object.getOwnPropertyDescriptor(a,String(i));return p?.enumerable&&own(p,'value')&&string(p.value)}).every(Boolean)&&new Set(a).size===a.length;
    const action=Object.getOwnPropertyDescriptor(request??{},'action')?.value,issue=action==='q34_grant_issue';
    if(!(issue||action==='q34_grant_revoke')||!exact(request,issue?['action','target','revision','until','sections','shopKeys']:['action','target','revision'])||!string(request.target)||!Number.isSafeInteger(request.revision)||request.revision<(issue?0:1)||request.revision>=(issue?39:40))return null;
    const stamp=now();
    if(issue&&(!Number.isSafeInteger(request.until)||request.until<=stamp||request.until>stamp+60*86400000||!list(request.sections)||!request.sections.every(x=>['dayres','dayplan'].includes(x))||!list(request.shopKeys)))return null;
    const req=JSON.parse(JSON.stringify(request)),active=current,g=generation;
    grantPending=true;client.clear();
    let response=null;
    try{response=await transport({...req,token:active.token})}catch{}
    finally{grantPending=false}
    expire();
    if(g!==generation||current!==active||phase!=='active')return null;
    if(response&&['auth','forbidden','scope_changed'].includes(response.error)){invalidate('scope_changed');return null}
    if(!client.start(active.token)){invalidate('write_session_invalid');return null}
    return response;
   });
  }
  async function end(all,confirmed){
   expire();
   if(phase==='authenticating'||phase==='ending')return fail('busy','Дождитесь завершения операции');
   if(!current)return fail('signed_out','Войдите снова');
   if(all&&confirmed!==true)return fail('confirmation_required','Подтвердите завершение всех сеансов');
   const token=current.token,action=all?'q34_session_revoke_all':'q34_session_logout';
   const clean=invalidate(all?'revoke_all':'logout','ending'),g=generation;
   // Even if UI cleanup failed, try the explicitly requested server operation
   // once. Never expose the token again and never automatically retry.
   phase='ending';
   let r;
   try{r=await transport({action,token});}catch(e){r=null;}
   if(g!==generation)return fail('stale','Запрос устарел');
   phase=clean?'signed_out':'cleanup_failed';
   const confirmedServer=!!r&&typeof r==='object'&&!own(r,'error')&&r.ok===true&&r.allSessions===all;
   if(!clean)return {state:'cleanup_failed',message:'Не удалось очистить данные сеанса',data:null,serverConfirmed:confirmedServer};
   if(!confirmedServer)return {state:'unknown_write',message:'Локальный доступ закрыт. Серверное завершение не подтверждено',data:null,serverConfirmed:false};
   return {state:'signed_out',message:null,data:null,serverConfirmed:true,allSessions:all};
  }
  return Object.freeze({status,capture,matchesActor,discardScope,login,read,write,logout:()=>end(false,true),revokeAll:confirmed=>end(true,confirmed)});
 }
 return Object.freeze({create,loginResponse});
});

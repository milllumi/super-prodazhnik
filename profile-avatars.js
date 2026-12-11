/* Photos are kept in page memory. Authorization and storage belong to Apps Script. */
(() => {
 'use strict';
 const KEY=/^[0-9a-f]{32}$/, B64=/^\/9j\/[A-Za-z0-9+/]*={0,2}$/, limit=24*1024;
 const photos=new Map(), samplePhotos=new Map(), demoIds=new Map();
 let startupPhoto=null;
 let identity='', dialog=null, generation=0, inflight=0, ownPhoto=null, selfRequest=null, selfSnapshot=null, welcome=null, manualOpens=0;
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const photo=x=>typeof x==='string'&&x.length<=32768&&x.length%4===0&&B64.test(x)?x:'';
 const src=x=>'data:image/jpeg;base64,'+x;
 const initials=n=>String(n||'').trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]||'').join('').toLocaleUpperCase('ru-RU')||'•';
 const now=()=>Date.now();
 const who=c=>c?JSON.stringify([c.token,c.login,c.role,c.tm,c.demo]):'';
 function credentials(){
  return (typeof DATA!=='undefined'&&DATA&&typeof store!=='undefined'&&!document.querySelector('#app')?.hidden)?{
    token:String(store.get('token')||''),login:String(store.get('login')||''), name:DATA.name,
    role:String(DATA.role||''),tm:DATA.roleTitle==='ТМ' && DATA.role==='manager',
    demo:typeof DEMO!=='undefined'&&DEMO,
  }:null;
 }
 function reset(){
  try{sessionStorage.removeItem('profile-avatar-prompt-seen');}catch(_){}
  welcome?.cleanup?.();welcome=null;manualOpens++;
  startupPhoto=null;generation++;inflight=0;activeRefresh=null;ownPhoto=null;selfRequest=null;selfSnapshot=null;identity='';photos.clear();samplePhotos.clear();demoIds.clear();
  if(dialog?.open)dialog.close();
  const toast=document.querySelector('#profileAvatarToast');if(toast){clearTimeout(toastTimer);toast.remove();}
 }
 const check=c=>{
  if(!c?.token||!c.login)return false;
  const k=who(c);
  if(identity!==k){generation++;inflight=0;activeRefresh=null;ownPhoto=null;selfRequest=null;selfSnapshot=null;photos.clear();identity=k;}
  return true;
 };
 const live=(c,g)=>g===generation&&identity===who(c)&&identity===who(credentials());
 function demoKey(name){
  const n=String(name||'').trim().toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
  if(!demoIds.has(n))demoIds.set(n,(demoIds.size+1).toString(16).padStart(32,'0'));
  return demoIds.get(n);
 }
 async function request(c,body){

  if(!c.demo){
   if(body.action==='avatar_self')return readOwn(c);
   return api({...body,token:c.token});
  }
  const own=demoKey(c.name), target=body.key||own;
  if((/^avatar_admin/.test(body.action)||body.key&&target!==own)&&!c.tm)return {error:'forbidden'};
  if(body.action==='avatar_admin'){
   const names=[{name:c.name,role:'ТМ'},{name:'Иванов Демо',role:'ПТТ'},{name:'Тюрин Демо',role:'РТТ'}];
   return {ok:true,users:names.map(u=>({...u,key:demoKey(u.name)}))};
  }
  if(body.action==='avatar_list')return {ok:true,avatars:Object.fromEntries(body.keys.filter(k=>samplePhotos.has(k)).map(k=>[k,samplePhotos.get(k)]))};
  if(body.action==='avatar_set')samplePhotos.set(target,photo(body.avatar));
  if(body.action==='avatar_delete')samplePhotos.delete(target);
  return {ok:true,avatar:samplePhotos.get(target)||''};
 }
 function mark(row,demo){
  const key=KEY.test(row?.avatarKey||'')?row.avatarKey:demo?demoKey(row?.name):'';
  return '<span class="rating-avatar" aria-hidden="true"'+(key?' data-avatar-key="'+key+'"':'')+
    (row?.me?' data-avatar-own="1"':'')+'><span>'+esc(initials(row?.name))+'</span></span>';
 }
 function paint(container){
  container.querySelectorAll('.rating-avatar').forEach(n=>{
   const value=(n.hasAttribute('data-avatar-own')&&ownPhoto?ownPhoto.v:photos.get(n.dataset.avatarKey)?.v)||'',old=n.querySelector('img');
   if(!value){old?.remove();n.classList.remove('has-photo');return;}
   const uri=src(value);
   if(old?.getAttribute('src')===uri){
    // A cached image may already be decoded when the rating is repainted.
    if(old.complete&&old.naturalWidth)n.classList.add('has-photo');
    return;
   }
   old?.remove();n.classList.remove('has-photo');
   const im=document.createElement('img');im.alt='';im.decoding='async';
   im.addEventListener('load',()=>{if(im.isConnected&&im.parentElement===n)n.classList.add('has-photo');},{once:true});
   im.addEventListener('error',()=>{if(im.parentElement===n){im.remove();n.classList.remove('has-photo');}},{once:true});
   im.src=uri;n.prepend(im);
  });
 }
 const ratingVisible=el=>!!(el?.isConnected&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'&&!document.hidden);
 const expired=(record,age)=>!record||record.at<now()-age;
 let activeRefresh=null, channel=null;
 function prefetchStartup(token,login){
  if(!token||!login||navigator.onLine===false)return null;
  const job={token,login,at:now(),response:null};
  startupPhoto=job;
  job.response=api({action:'avatar_self',token},{signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(6500):undefined}).catch(()=>null);
  return job.response.then(async r=>{
   const v=r?.ok&&!r.unavailable?photo(r.avatar):'';
   if(!v||startupPhoto!==job||store.get('token')!==token||store.get('login')!==login)return null;
   const img=new Image();img.alt='';img.decoding='async';img.src=src(v);
   try{await img.decode();}catch(_){return null;}
   return startupPhoto===job&&store.get('token')===token&&store.get('login')===login?img:null;
  });
 }
 async function readOwn(c){
  const k=who(c);
  if(selfSnapshot?.k===k&&!expired(selfSnapshot,3000))return selfSnapshot.response;
  if(selfRequest?.k===k)return selfRequest.pending;
  const g=generation, job={k,pending:null};
  selfRequest=job;
  const preload=startupPhoto?.token===c.token&&startupPhoto.login===c.login&&!startupPhoto.claimed&&!expired(startupPhoto,3000)?startupPhoto.response:null;
  if(preload)startupPhoto.claimed=true;
  job.pending=(preload||api({action:'avatar_self',token:c.token})).then(r=>{
   if(selfRequest===job&&live(c,g)&&r?.ok){
    selfSnapshot={k,at:now(),response:r};
    cacheOwn(r);
    const el=document.querySelector('#ratingCard');if(ratingVisible(el))paint(el);
   }
   return r;
  }).finally(()=>{if(selfRequest===job)selfRequest=null;});
  return job.pending;
 }

 try{channel=typeof BroadcastChannel==='function'?new BroadcastChannel('suprod-avatar-invalidation'):null;}catch(_){}
 async function refresh(container,fresh=false){
  const c=credentials();if(c?.role!=='seller'||!ratingVisible(container)||!check(c))return;
  // Painting session-scoped memory does not require network access. Demo
  // requests also use only samplePhotos; keep real remote reads offline-safe.
  paint(container);
  if(!c.demo&&navigator.onLine===false)return;
  const age=fresh?3000:45000;
  const nodes=[...container.querySelectorAll('[data-avatar-key]')], keyNodes=nodes.filter(e=>KEY.test(e.dataset.avatarKey));
  const visibleKeys=[...new Set(keyNodes.map(e=>e.dataset.avatarKey))];
  const scope=JSON.stringify([...visibleKeys].sort());
  const keys=visibleKeys.filter(k=>expired(photos.get(k),age));
  const own=container.querySelector('[data-avatar-own]');
  const ownKey=own?.dataset.avatarKey;
  // A pre-upgrade rating may not carry the logged-in seller's opaque key.
  const needOwn=!!(own&&!KEY.test(ownKey||'')&&typeof GATE_DONE!=='undefined'&&GATE_DONE&&!document.querySelector('#newsGate')&&expired(ownPhoto,age));
  if(!keys.length&&!needOwn)return;
  // After earlier batches complete, the remaining key set is a subset of
  // the active request. A redraw must not restart that pending batch.
  if(activeRefresh&&activeRefresh.scope===scope&&activeRefresh.ownKey===ownKey&&(!needOwn||activeRefresh.needOwn)&&keys.every(k=>activeRefresh.pending.has(k)))return;
  const g=generation, requestId=++inflight;
  activeRefresh={id:requestId,scope,ownKey,needOwn,pending:new Set(keys)};
  const valid=()=>live(c,g)&&requestId===inflight;
  const draw=()=>{const current=document.querySelector('#ratingCard');if(ratingVisible(current))paint(current);};
  try{
   if(needOwn){
    let r;try{r=await request(c,{action:'avatar_self'});}catch(_){}
    if(!valid())return;
    activeRefresh.needOwn=false;
    if(r?.ok){ownPhoto={v:photo(r.avatar),at:now()};draw();}
   }
   for(let i=0;i<keys.length;i+=24){
    // The rating may be remounted during a same-signature refresh. Keep
    // reading its remaining authorized keys while the current card is visible.
    if(!valid()||!ratingVisible(document.querySelector('#ratingCard'))||(!c.demo&&navigator.onLine===false))return;
    const batch=keys.slice(i,i+24);
    let r;try{r=await request(c,{action:'avatar_list',keys:batch});}catch(_){return;}
    if(!valid()||!r?.ok)return;
    for(const k of batch){
     const record={v:photo(r.avatars?.[k]),at:now()};
     photos.set(k,record);activeRefresh.pending.delete(k);
     if(k===ownKey)ownPhoto=record;
    }
    draw();
   }
  }finally{if(activeRefresh?.id===requestId)activeRefresh=null;}
 }
 function cacheOwn(r){
   if(r?.ok)ownPhoto={v:photo(r.avatar),at:now()};
 }
 function recheck(fresh){
   const el=document.querySelector('#ratingCard');
   if(ratingVisible(el))refresh(el,fresh);
 }
 // The signal never contains a name, token, opaque key or photo, only a request to refresh.
 if(channel)channel.onmessage=e=>{
   if(e.data!=='changed')return;
   const pending=welcome&&welcome.state!=='done';
  if(pending){welcome.cleanup();welcome=null;}
  startupPhoto=null;ownPhoto=null;selfRequest=null;selfSnapshot=null;photos.clear();inflight++;activeRefresh=null;recheck(true);
  if(pending)offerAfterNews();
 };
 document.addEventListener('visibilitychange',()=>recheck(true));
 window.addEventListener('focus',()=>recheck(true));
 window.addEventListener('online',()=>recheck(true));
 matchMedia('(min-width:1024px)').addEventListener?.('change',()=>recheck(true));
 async function encode(file){
  if(!file||!(/^image\/(jpeg|png|webp)$/i.test(file.type)||(!file.type&&/\.(?:jpe?g|png|webp)$/i.test(file.name)))||file.size>8*1024*1024)throw Error('Выберите JPG, PNG или WebP размером до 8 МБ.');
  const url=URL.createObjectURL(file), image=new Image();
  try{
   image.src=url;try{await image.decode();}catch(_){throw Error('Не удалось открыть фото. Выберите другой файл.');}
   const w=image.naturalWidth,h=image.naturalHeight,side=Math.min(w,h);
   if(!side||w*h>32e6)throw Error('Слишком большое разрешение фото.');
   const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{alpha:false});
   for(const size of [160,136,112,96]){
    canvas.width=canvas.height=size;
    ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);
    ctx.drawImage(image,(w-side)/2,(h-side)/2,side,side,0,0,size,size);
    for(const q of [.85,.73,.60,.48]){
     const v=canvas.toDataURL('image/jpeg',q).split(',')[1]||'';
     if(v.length<=Math.floor(limit/3)*4&&photo(v))return v;
    }
   }
   throw Error('Не удалось уменьшить фото. Выберите другой файл.');
  }finally{URL.revokeObjectURL(url);}
 }
 // The news flow arms this once per authenticated account. Don't lose that request
 // while the app, a deep link or a menu is still opening.
 const offerBlocked=()=>document.hidden||[...document.querySelectorAll('dialog[open],[role="dialog"]:not(dialog)')].some(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden')||document.activeElement?.matches('input:not([type=button]):not([type=submit]),textarea,select,[contenteditable=true]');
 function runWelcome(a){
  if(welcome!==a)return;
  clearTimeout(a.timer);
  a.timer=0;
  if(!live(a.c,a.g)||a.manual!==manualOpens){a.cleanup();welcome=null;return;}
  if(a.state==='read'||a.state==='done'||document.hidden)return;
  if(a.state==='missing'){
   const delay=Math.max(0,650-(performance.now()-a.lastAction));
   if(offerBlocked()||delay){a.timer=setTimeout(()=>runWelcome(a),Math.max(300,delay));return;}
   // A check cached while another dialog was open isn't evidence that photo is still absent.
   if(now()-a.checked<12000){
    a.state='done';
    open(null,true);
    a.cleanup();
    return;
   }
   a.state='idle';
  }
  a.state='read';
  void (async()=>{
   let r;
   try{r=await request(a.c,{action:'avatar_self'});}catch(_){}
   if(welcome!==a)return;
   if(!live(a.c,a.g)||a.manual!==manualOpens){runWelcome(a);return;}
   if(r?.ok===true&&r.missing===true&&r.hasAvatar===false&&r.avatar===''&&!r.unavailable){
    a.state='missing';a.checked=now();runWelcome(a);return;
   }
   // Retry one temporary failure without waiting for a manual reload, but never
   // treat an older/ambiguous/unavailable photo response as a missing avatar.
   if(!r?.ok&&r?.error!=='auth'&&r?.error!=='forbidden'){
    if(a.retries++===0){a.state='idle';a.timer=setTimeout(()=>runWelcome(a),1100);return;}
    a.cleanup();welcome=null;return;
   }
   a.state='done';a.cleanup();
  })();
 }
 function offerAfterNews(){
  const c=credentials();
  if(!c||c.demo||c.role!=='seller'||DATA.guest||!check(c))return;
  const id=who(c);
  if(welcome?.id===id)return;
  try{if(sessionStorage.getItem('profile-avatar-prompt-seen')===c.login)return;}catch(_){}
  welcome?.cleanup?.();
  const a={id,c,g:generation,manual:manualOpens,state:'idle',retries:0,timer:0,lastAction:-Infinity,checked:0};
  const activity=()=>{a.lastAction=performance.now();};
  const resume=()=>runWelcome(a);
  for(const name of ['pointerdown','keydown','wheel'])document.addEventListener(name,activity,{capture:true,passive:true});
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('online',resume);
  a.cleanup=()=>{
   clearTimeout(a.timer);
   for(const name of ['pointerdown','keydown','wheel'])document.removeEventListener(name,activity,true);
   document.removeEventListener('visibilitychange',resume);
   window.removeEventListener('online',resume);
  };
  welcome=a;runWelcome(a);
 }
 let toastTimer=0;
 function avatarToast(message){
  let el=document.querySelector('#profileAvatarToast');
  if(!el){
   el=document.createElement('div');el.id='profileAvatarToast';el.setAttribute('role','status');el.setAttribute('aria-live','polite');document.body.append(el);
  }
  clearTimeout(toastTimer);el.hidden=false;el.textContent=message;
  toastTimer=setTimeout(()=>{el.hidden=true;el.textContent='';},4200);
 }
 function open(trigger,onboarding=false){
  const c=credentials();if(!check(c)||dialog?.open)return;
  if(!onboarding){manualOpens++;welcome?.cleanup?.();welcome=null;}
  const g=generation;
  dialog=document.createElement('dialog');dialog.id='profileAvatarDialog';dialog.setAttribute('aria-labelledby','profileAvatarTitle');
  dialog.innerHTML='<header><div><h2 id="profileAvatarTitle"></h2><p data-av-help></p></div><button type="button" class="btn ghost" data-av-close aria-label="Закрыть">×</button></header>'
  +'<label data-av-select-wrap hidden>Чья аватарка<select data-av-target><option value="">Моя аватарка</option></select></label>'
  +'<div class="av-editor-preview"><span data-av-initial aria-hidden="true"></span><img data-av-photo alt="Предпросмотр аватарки" hidden></div>'
  +'<input type="file" data-av-file accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" hidden>'
  +'<p data-av-status role="status" aria-live="polite"></p>'
  +'<footer><button type="button" class="btn" data-av-choose>Выбрать фото</button><button type="button" class="btn" data-av-save hidden>Сохранить фото</button>'
  +'<div class="av-secondary"><button type="button" class="btn ghost" data-av-replace hidden>Выбрать другое</button><button type="button" class="btn ghost" data-av-delete hidden>Удалить фото</button>'
  +'<button type="button" class="btn ghost" data-av-later hidden>Позже</button></div></footer>';
  const d=dialog;
  if(onboarding)d.dataset.avOnboarding='';
  document.body.append(d);
  const get=s=>d.querySelector(s), pick=get('[data-av-target]'), file=get('[data-av-file]'), choose=get('[data-av-choose]'), replace=get('[data-av-replace]'), save=get('[data-av-save]'), del=get('[data-av-delete]'), later=get('[data-av-later]'), close=get('[data-av-close]'), status=get('[data-av-status]'), im=get('[data-av-photo]');
  let existing=onboarding?'':(ownPhoto?.v||''),pending='',targetRev=0,users=new Map(),busy='';
  const present=()=>d.open&&live(c,g);
  const authorized=i=>present()&&targetRev===i;
  get('#profileAvatarTitle').textContent=onboarding?'Добавьте аватарку':c.tm?'Аватарки пользователей':'Моя аватарка';
  get('[data-av-help]').textContent=(c.tm?'Выберите свою аватарку или сотрудника.':'Фото появится рядом с вашим именем в рейтинге.')+(c.demo?' Это деморежим.':'');
  const paint=()=>{
   const value=pending||existing;
   if(value){const uri=src(value);if(im.getAttribute('src')!==uri)im.src=uri;im.hidden=false;}else{im.hidden=true;im.removeAttribute('src');}
   get('[data-av-initial]').textContent=initials(users.get(pick.value)?.name||c.name);
   choose.hidden=!!pending;choose.disabled=!!busy;choose.textContent=existing?'Заменить фото':'Выбрать фото';
   save.hidden=!pending;save.disabled=!!busy||!pending;save.textContent=busy==='write'?'Сохраняем…':'Сохранить фото';
   replace.hidden=!pending;replace.disabled=!!busy;
   del.hidden=onboarding||!existing||!!pending;del.disabled=!!busy;
   later.hidden=!onboarding;later.disabled=busy==='write';close.disabled=busy==='write';pick.disabled=!!busy;
  };
  const statusOf=(r,remove)=>r?.error==='auth'?'Сессия истекла. Войдите снова.':r?.error==='forbidden'?'У этой роли нет доступа к выбранной аватарке.':r?.error==='bad_image'?'Не удалось принять фото. Выберите другой файл.':remove?'Не удалось удалить фото. Попробуйте ещё раз.':'Не удалось сохранить фото. Попробуйте ещё раз.';
  async function load(){
   const i=++targetRev,key=pick.value;existing=key?'':(ownPhoto?.v||'');pending='';status.textContent='';paint();
   let r;try{r=await request(c,key?{action:'avatar_admin_get',key}:{action:'avatar_self'});}catch(_){}
   if(!authorized(i))return;
   if(r?.ok){
    existing=photo(r.avatar);
    if(!key){cacheOwn(r);recheck(false);}
   }
   if(!busy&&!pending&&(!r?.ok||r.unavailable))status.textContent='Текущее фото недоступно. Можно выбрать новое.';
   paint();
  }
  pick.onchange=load;
  const browse=()=>{if(!busy){file.value='';file.click();}};
  choose.onclick=replace.onclick=browse;
  file.onchange=async()=>{
   const chosen=file.files[0];if(!chosen||busy)return;
   const i=targetRev;
   busy='prepare';status.textContent='Подготавливаем фото…';paint();
   try{
    const v=await encode(chosen);if(!authorized(i))return;
    pending=v;status.textContent='Фото готово к сохранению.';
   }catch(e){if(!authorized(i))return;status.textContent=e.message||'Не удалось открыть изображение.';}
   if(authorized(i)){
    busy='';paint();
    if(document.activeElement===document.body||document.activeElement===choose||document.activeElement===replace||document.activeElement===file)(pending?save:choose).focus({preventScroll:true});
   }
  };
  async function update(remove){
   if(busy||(remove?!existing:!pending))return;
   const i=++targetRev,key=pick.value;
   busy='write';status.textContent=remove?'Удаляем фото…':'Сохраняем фото…';paint();
   const body={action:remove?'avatar_delete':'avatar_set',...(key?{key}:{}),...(!remove?{avatar:pending}:{})};
   let r;try{r=await request(c,body);}catch(_){}
   if(!authorized(i))return;
   busy='';
   if(r?.ok){
    existing=photo(r.avatar);pending='';file.value='';inflight++;activeRefresh=null;
    const committed={v:existing,at:now()};
    const own=!key || r.own===true;
    if(own){startupPhoto=null;selfRequest=null;selfSnapshot=null;cacheOwn(r);}
    const matching=KEY.test(r.key||'')?r.key:key;
    if(KEY.test(matching||''))photos.set(matching,committed);
    if(!c.demo){try{channel?.postMessage('changed');}catch(_){}}
    const message=(remove?'Аватарка удалена.':'Аватарка сохранена.')+(r.cleanupPending?' Предыдущее фото ещё не удалено из закрытого хранилища.':'');
    recheck(false);
    if(!remove&&!c.tm){d.close();avatarToast(message);return;}
    status.textContent=message;
   }else status.textContent=statusOf(r,remove);
   paint();
   if(r?.ok)choose.focus({preventScroll:true});else (remove?del:save).focus({preventScroll:true});
  }
  save.onclick=()=>update(false);del.onclick=()=>update(true);
  later.onclick=close.onclick=()=>{if(busy!=='write')d.close();};
  d.addEventListener('cancel',e=>{if(busy==='write')e.preventDefault();});
  d.addEventListener('close',()=>{d.remove();if(dialog===d)dialog=null;if(trigger?.getClientRects().length)trigger.focus({preventScroll:true});else document.querySelector('#btnTheme')?.focus({preventScroll:true});},{once:true});
  paint();d.showModal();choose.focus({preventScroll:true});
  if(onboarding){try{sessionStorage.setItem('profile-avatar-prompt-seen',c.login);}catch(_){}}else load();
  if(c.tm)request(c,{action:'avatar_admin'}).then(r=>{
   if(!present()||!r?.ok||!Array.isArray(r.users))return;
   for(const u of r.users)if(KEY.test(u.key||'')&&!users.has(u.key)){
    users.set(u.key,u);pick.add(new Option(String(u.name||'')+' · '+String(u.role||''),u.key));
   }
   get('[data-av-select-wrap]').hidden=false;
  }).catch(()=>{});
 }
 globalThis.ThemeAvatars={reset,mark,refresh,open,offerAfterNews,prefetchStartup};
})();

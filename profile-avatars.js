/* Photos are kept in page memory. Authorization and storage belong to Apps Script. */
(() => {
 'use strict';
 const KEY=/^[0-9a-f]{32}$/, B64=/^\/9j\/[A-Za-z0-9+/]*={0,2}$/, limit=24*1024;
 const photos=new Map(), samplePhotos=new Map(), demoIds=new Map();
 let identity='', dialog=null, generation=0, inflight=0;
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
  generation++;inflight=0;identity='';photos.clear();samplePhotos.clear();demoIds.clear();
  if(dialog?.open)dialog.close();
 }
 const check=c=>{
  if(!c?.token||!c.login)return false;
  const k=who(c);
  if(identity!==k){generation++;inflight=0;photos.clear();identity=k;}
  return true;
 };
 const live=(c,g)=>g===generation&&identity===who(c)&&identity===who(credentials());
 function demoKey(name){
  const n=String(name||'').trim().toLocaleLowerCase('ru-RU').replace(/ё/g,'е');
  if(!demoIds.has(n))demoIds.set(n,(demoIds.size+1).toString(16).padStart(32,'0'));
  return demoIds.get(n);
 }
 async function request(c,body){
  if(!c.demo)return api({...body,token:c.token});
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
  return '<span class="rating-avatar" aria-hidden="true"'+(key?' data-avatar-key="'+key+'"':'')+'><span>'+esc(initials(row?.name))+'</span></span>';
 }
 function paint(container){
  container.querySelectorAll('[data-avatar-key]').forEach(n=>{
   const value=photos.get(n.dataset.avatarKey)?.v||'',old=n.querySelector('img');
   if(!value){old?.remove();n.classList.remove('has-photo');return;}
   const uri=src(value);
   if(old?.getAttribute('src')===uri)return;
   old?.remove();n.classList.remove('has-photo');
   const im=document.createElement('img');im.alt='';im.decoding='async';
   im.addEventListener('load',()=>{if(im.isConnected)n.classList.add('has-photo');},{once:true});
   im.addEventListener('error',()=>{im.remove();n.classList.remove('has-photo');},{once:true});
   im.src=uri;n.prepend(im);
  });
 }
 async function refresh(container){
  const c=credentials();if(!container||!check(c)||c.role!=='seller'||document.querySelector('#wrap')?.dataset.tab!=='rating')return;
  paint(container);
  const keys=[...new Set([...container.querySelectorAll('[data-avatar-key]')].map(e=>e.dataset.avatarKey).filter(k=>KEY.test(k)))].filter(k=>!photos.has(k)||photos.get(k).at<now()-45000);
  if(!keys.length)return;
  const g=generation, requestId=++inflight;
  for(let i=0;i<keys.length;i+=24){
   if(!live(c,g)||requestId!==inflight)return;
   const batch=keys.slice(i,i+24);
   let r;try{r=await request(c,{action:'avatar_list',keys:batch});}catch(_){return;}
   if(!live(c,g)||requestId!==inflight||!r?.ok)return;
   batch.forEach(k=>photos.set(k,{v:photo(r.avatars?.[k]),at:now()}));
   paint(container);
  }
 }
 async function encode(file){
  if(!file||!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>8*1024*1024)throw Error('Выберите JPG, PNG или WebP размером до 8 МБ.');
  const url=URL.createObjectURL(file), image=new Image();
  try{
   image.src=url;await image.decode();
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
 function open(trigger){
  const c=credentials();if(!check(c)||dialog?.open)return;
  const g=generation;
  dialog=document.createElement('dialog');dialog.id='profileAvatarDialog';dialog.setAttribute('aria-labelledby','profileAvatarTitle');
  dialog.innerHTML='<header><div><h2 id="profileAvatarTitle">Аватарка</h2><p data-av-help></p></div><button type="button" class="btn ghost" data-av-close aria-label="Закрыть">×</button></header>'
  +'<label data-av-select-wrap hidden>Чью аватарку изменить<select data-av-target><option value="">Моя аватарка</option></select></label>'
  +'<div class="av-editor-preview"><span data-av-initial aria-hidden="true"></span><img data-av-photo alt="Предпросмотр аватарки" hidden></div>'
  +'<label class="av-file">Новое фото <input type="file" data-av-file accept="image/jpeg,image/png,image/webp"></label><p data-av-status role="status" aria-live="polite"></p>'
  +'<footer><button type="button" class="btn ghost" data-av-delete disabled>Удалить фото</button><button type="button" class="btn" data-av-save disabled>Сохранить фото</button></footer>';
  const d=dialog;
  document.body.append(d);
  const get=s=>d.querySelector(s), pick=get('[data-av-target]'), file=get('[data-av-file]'), save=get('[data-av-save]'), del=get('[data-av-delete]'), status=get('[data-av-status]'), im=get('[data-av-photo]');
  let existing='',pending='', rev=0, users=new Map(), ready=false, busy=false;
  get('[data-av-help]').textContent=(c.tm?'Вы можете менять свою аватарку и фото других пользователей.':'Вы можете менять только свою аватарку.')+(c.demo?' Это деморежим.':'');
  const paint=()=>{
   const value=pending||existing;
   if(value){im.src=src(value);im.hidden=false;}else{im.hidden=true;im.removeAttribute('src');}
   get('[data-av-initial]').textContent=initials(users.get(pick.value)?.name||c.name);
   save.disabled=busy||!ready||!pending;del.disabled=busy||!ready||!existing;file.disabled=busy||!ready;pick.disabled=busy;
  };
  const authorized=i=>d.open&&live(c,g)&&rev===i;
  const statusOf=r=>r?.error==='auth'?'Сессия истекла. Войдите снова.':r?.error==='forbidden'?'У этой роли нет доступа к выбранной аватарке.':r?.error==='bad_image'?'Не удалось принять фото. Выберите другой файл.':r?.error==='bad_request'?'Не удалось открыть аватарку. Проверьте обновление сервера.':'Не удалось сохранить или загрузить фото. Попробуйте ещё раз.';
  async function load(){
   const i=++rev,key=pick.value;existing='';pending='';ready=false;file.value='';status.textContent='Загружаем…';paint();
   let r;try{r=await request(c,key?{action:'avatar_admin_get',key}:{action:'avatar_self'});}catch(_){}
   if(!authorized(i))return;
   ready=!!r?.ok;existing=photo(r?.avatar);status.textContent=ready?'':statusOf(r);paint();
  }
  pick.onchange=load;
  file.onchange=async()=>{
   const i=++rev, chosen=file.files[0];pending='';status.textContent='';paint();
   if(!chosen)return;
   busy=true;status.textContent='Подготавливаем фото…';paint();
   try{const v=await encode(chosen);if(!authorized(i))return;pending=v;status.textContent='Предпросмотр. Нажмите «Сохранить фото».';
   }catch(e){if(!authorized(i))return;status.textContent=e.message||'Не удалось открыть изображение.';}
   if(authorized(i)){busy=false;paint();}
  };
  async function update(remove){
   const i=++rev,key=pick.value;
   busy=true;status.textContent=remove?'Удаляем фото…':'Сохраняем фото…';paint();
   const body={action:remove?'avatar_delete':'avatar_set',...(key?{key}:{}),...(!remove?{avatar:pending}:{})};
   let r;try{r=await request(c,body);}catch(_){}
   if(!authorized(i))return;
   busy=false;
   if(r?.ok){existing=photo(r.avatar);pending='';file.value='';photos.clear();inflight++;status.textContent=(remove?'Аватарка удалена.':'Аватарка сохранена.')+(r.cleanupPending?' Предыдущее фото ещё не удалено из закрытого хранилища.':'');refresh(document.querySelector('#ratingCard'));}
   else status.textContent=statusOf(r);
   paint();
  }
  save.onclick=()=>update(false);del.onclick=()=>update(true);get('[data-av-close]').onclick=()=>d.close();
  d.addEventListener('close',()=>{d.remove();if(dialog===d)dialog=null;if(trigger?.getClientRects().length)trigger.focus({preventScroll:true});else document.querySelector('#btnTheme')?.focus({preventScroll:true});},{once:true});
  d.showModal();load();
  if(c.tm)request(c,{action:'avatar_admin'}).then(r=>{
   if(!d.open||!live(c,g)||!r?.ok||!Array.isArray(r.users))return;
   for(const u of r.users)if(KEY.test(u.key||'')&&!users.has(u.key)){
    users.set(u.key,u);pick.add(new Option(String(u.name||'')+' · '+String(u.role||''),u.key));
   }
   get('[data-av-select-wrap]').hidden=false;
  }).catch(()=>{});
 }
 globalThis.ThemeAvatars={reset,mark,refresh,open};
})();

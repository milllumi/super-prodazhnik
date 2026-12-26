(() => {
'use strict';
/* Local search. No AI or external service. Terms/aliases are intentionally
 * curated for this demo; TM can add keywords for each real material. */
const searchAliases = [
 ['esim','есим','эсим','e-сим','е-сим','e sim','электронная сим','виртуальная сим'],
 ['sim','сим','симка','симкарта','simcard','sim карта','сим карта','сим-карта'],
 ['mnp','мнп','перенос номера','смена оператора','сохранение номера'],
 ['combo','комбо','combo sim','комплект'],
 ['android','андроид'],
 ['iphone','айфон','ios','айос'],
 ['wifi','вайфай','wi-fi','вай-фай'],
 ['internet','интернет','мобильный интернет','моб интернет'],
 ['smartphone','смартфон','телефон','мобильник'],
 ['service','услуга','услуги','услуг','услугу','услугами','сервис'],
 ['package','пакет','пакета','пакету','пакетных','пакетные','пакетная','пакетную'],
 ['data transfer','перенос данных','копирование данных','перемещение данных']
];
const normalized = s => String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
const stopWords=new Set(['как','что','где','для','по','на','в','и','с','из','у','к','или','ли','это','можно','надо','нужно']);
const kbAliasPairs=searchAliases.flatMap(([canonical,...alts])=>[canonical,...alts].map(a=>[normalized(a),canonical.replace(/ /g,'')])).sort((a,b)=>b[0].length-a[0].length);
const kbIndex=new WeakMap();
function kbTokens(s){
 let v=normalized(s);
 // Match whole phrases, longest first, to avoid e.g. SIM inside eSIM.
 for(const [a,canon] of kbAliasPairs){
  v=(' '+v+' ').replaceAll(' '+a+' ',' '+canon+' ').trim();
 }
 return v.split(' ').filter(Boolean);
}
function kbEdit(a,b){
 if(Math.abs(a.length-b.length)>1)return 2;
 if(a===b)return 0;
 let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;
 if(a.length===b.length){
  if(i+1<a.length&&a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))return 1;
  return a.slice(i+1)===b.slice(i+1)?1:2;
 }
 return a.length>b.length ? (a.slice(i+1)===b.slice(i)?1:2):(a.slice(i)===b.slice(i+1)?1:2);
}
function kbWordScore(query,field) {
 if(query===field)return 6;
 if(query.length>=3&&field.startsWith(query))return 4;
 // Match Russian inflections conservatively: common prefix of >=5 letters, not generic substring.
 if(query.length>=5&&field.length>=5&&/^[а-я]+$/.test(query)&&/^[а-я]+$/.test(field)){
  let i=0;while(i<query.length&&i<field.length&&query[i]===field[i])i++;
  if(i>=5&&query.length-i<=3&&field.length-i<=3)return 3;
 }
 if(query.length>=4&&field.length>=4&&kbEdit(query,field)===1)return 2;
 return 0;
}
function kbFieldWords(v){
 const base=kbTokens(v);const aliasWords=searchAliases.filter(g=>base.includes(g[0].replace(/ /g,''))).flatMap(g=>g.flatMap(a=>normalized(a).split(' ')));
 return [...new Set([...base,...normalized(v).split(' ').filter(Boolean),...aliasWords])];
}
function kbSearchScore(item,query,category){
 const raw=kbTokens(query), terms=raw.filter(t=>!stopWords.has(t));if(!raw.length)return 0;if(!terms.length)return -1;
 let cached=kbIndex.get(item);if(!cached||cached.category!==category){cached={category,fields:[[item.title,5],[item.keywords,5],[item.summary,3],[globalThis.ReferenceSchema?.unpack(item.body)?globalThis.ReferenceSchema.text(globalThis.ReferenceSchema.unpack(item.body)):item.body,1],[category,1]].map(([v,w])=>[kbFieldWords(v),w]),phrase:kbTokens(item.title).join(' ')};kbIndex.set(item,cached)}const fields=cached.fields;
 let total=0;
 for(const t of terms){let best=0;for(const [words,w] of fields)for(const word of words)best=Math.max(best,kbWordScore(t,word)*w);
  if(!best)return -1;total+=best;
 }
 const phrase=cached.phrase;if(phrase.includes(terms.join(' ')))total+=24;
 return total;
}
function kbSearch(items,query,categoryFor){
 return items.map((item,index)=>({item,index,score:kbSearchScore(item,query,categoryFor(item))})).filter(x=>x.score>=0).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.item);
}
/* Demo category management. In production these same checks must be enforced
 * on server-side authenticated actor; role-switching itself is only a mock. */
function kbCategoryChange(role, categories, materials, action){
 if(role!=='ТМ')return {ok:false,reason:'denied'};
 const fail=reason=>({ok:false,reason});
 const next=categories.map(x=>[...x]);
 const id=action.id, index=next.findIndex(x=>x[0]===id);
 const name=typeof action.name==='string'?action.name.trim().replace(/\s+/g,' '):'';
 const key=x=>x.toLowerCase().replace(/ё/g,'е');
 if(action.type==='add'||action.type==='rename'){
  if(!name||name.length>40)return fail('invalid_name');
  if(next.some(x=>x[0]!==id&&key(x[1])===key(name)))return fail('duplicate_name');
 }
 if(action.type==='add'){
  if(typeof id!=='string'||!/^cat-[a-z0-9-]+$/.test(id)||index>=0)return fail('invalid_id');
  next.push([id,name,'▤']);
 }else{
  if(index<=0)return fail('protected_category');
  if(action.type==='rename')next[index][1]=name;
  else if(action.type==='move'){
   const to=index+action.direction;if(![-1,1].includes(action.direction)||to<1||to>=next.length)return fail('boundary');
   [next[index],next[to]]=[next[to],next[index]];
  }else if(action.type==='delete'){
   if(materials.some(x=>x.cat===id))return fail('category_not_empty');
   next.splice(index,1);
  }else return fail('unknown_action');
 }
 return {ok:true,categories:next};
}
function kbTagList(text){
 const raw=String(text??'').split(/[,;\n]+/).map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean);
 const seen=new Set(),tags=[];
 for(const tag of raw){const key=tag.toLowerCase().replace(/ё/g,'е');if(!seen.has(key)){seen.add(key);tags.push(tag)}}
 return tags;
}
let dispose=null;
const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function mount(host,opts){
 close();
 let dead=false,epoch=0,controller=new AbortController(),state=null,view='all',category='all',kind='all',query='',fav=[],recent=[],pending=false,mediaController=null;
 const mediaStop=()=>{mediaController?.abort();mediaController=null};
 dispose=()=>{dead=true;epoch++;mediaStop();controller.abort();host.querySelectorAll('dialog[open]').forEach(x=>x.close());host.replaceChildren()};
 const valid=()=>!dead&&opts.valid(), key='super:reference:'+opts.localKey;
 try{const x=JSON.parse(localStorage.getItem(key)||'{}');fav=Array.isArray(x.fav)?x.fav:[];recent=Array.isArray(x.recent)?x.recent:[]}catch(_){}
 const saveLocal=()=>{try{localStorage.setItem(key,JSON.stringify({fav,recent}))}catch(_){}};
 const get=s=>host.querySelector(s), getCat=id=>state.categories.find(c=>c[0]===id)?.[1]||'', uid=()=>crypto.randomUUID();
 const err=r=>({auth:'Сессия истекла',forbidden:'Доступ закрыт',revision_conflict:'Материалы изменились. Обнови список и повтори.',category_not_empty:'В категории есть материалы',duplicate_name:'Такое название уже есть',bad_media:'Проверь ссылку на видео',bad_value:'Проверь поля',capacity:'Достигнут лимит хранилища',busy:'Справочник занят, повтори позже'})[r?.error]||'Справочник пока недоступен';
 function failure(r){if(!valid())return;mediaStop();state=null;host.innerHTML='<div class="ref-card ref-empty" role="status">'+e(err(r))+' <button type="button" class="ref-button" data-retry>Повторить</button></div>';get('[data-retry]').onclick=load;if(r?.error==='auth')opts.onAuth();}
 function accept(r){if(!r?.ok||!Array.isArray(r.categories)||!Array.isArray(r.items)||!Number.isSafeInteger(r.revision))return false;
  state=r;return true;
 }
 async function load(){if(!valid())return;mediaStop();const seq=++epoch;host.innerHTML=opts.loader();try{const r=await opts.request({action:'reference_list'},controller.signal);if(!valid()||seq!==epoch)return;if(!accept(r))return failure(r);render()}catch(_){if(valid()&&seq===epoch)failure()}}
 async function write(command,fields,keepEditor=false){if(!valid()||!state?.canManage||pending)return null;pending=true;const seq=epoch,optsButtons=[...host.querySelectorAll('button:not(:disabled)')];optsButtons.forEach(x=>x.disabled=true);
  try{const r=await opts.request({action:'reference_write',command,revision:state.revision,opId:uid(),...fields},controller.signal);if(!valid()||seq!==epoch)return null;
   if(!accept(r)){if(r?.error==='auth'||r?.error==='forbidden')failure(r);else{let status=get('.ref-status');if(status)status.textContent=err(r);const msg=get('dialog[open] .ref-msg');if(msg)msg.textContent=err(r)}return null}
   if(!keepEditor)render();return r;
  }catch(_){if(valid()){let msg=get('dialog[open] .ref-msg')||get('.ref-status');if(msg)msg.textContent='Не удалось подтвердить сохранение. Обнови список.'}return null}
  finally{pending=false;optsButtons.forEach(x=>{if(x.isConnected)x.disabled=false})}
 }
 function render(){if(!valid()||!state)return;mediaStop();const admin=state.canManage; if(!admin&&view==='admin')view='all';if(!state.categories.some(x=>x[0]===category))category='all';
  const keep=document.activeElement?.id==='ref-query', cursor=keep?document.activeElement.selectionStart:null;
  host.innerHTML='<div class="ref-header"><div><h1>Справочник</h1><p>Инструкции, которые всегда под рукой.</p></div>'+(admin?'<div class="ref-actions"><button class="ref-button" data-category-new>＋ Категория</button><button class="ref-button ref-primary" data-new>＋ Материал</button></div>':'')+'</div><div class="ref-nav">'+[['all','Все материалы'],['favorites','Избранное'],['recent','Недавние'],...(admin?[['admin','Управление']]:[])].map(([v,n])=>'<button class="ref-button '+(view===v?'ref-on':'')+'" data-ref-view="'+v+'" aria-pressed="'+(v===view)+'">'+n+'</button>').join('')+'</div><div class="ref-status" role="status"></div><div class="ref-body"></div><dialog class="ref-dialog" aria-label="Материал"></dialog>';
  if(view==='admin')renderAdmin();else renderCatalog();
  if(keep&&get('#ref-query')){get('#ref-query').focus({preventScroll:true});try{get('#ref-query').setSelectionRange(cursor,cursor)}catch(_){}}
 }
 const published=()=>state.items.filter(x=>x.status==='published');
 function renderCatalog(){
  let list=published();
  if(view==='favorites')list=list.filter(x=>fav.includes(x.id));
  if(view==='recent')list=list.filter(x=>recent.includes(x.id)).sort((a,b)=>recent.indexOf(a.id)-recent.indexOf(b.id));
  if(category!=='all')list=list.filter(x=>x.cat===category);
  if(kind!=='all')list=list.filter(x=>x.type===kind);
  if(query.trim())list=kbSearch(list,query,x=>getCat(x.cat));
  else if(view==='all')list=list.slice().sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
  get('.ref-body').innerHTML='<div class="ref-hero"><h2>Что нужно настроить?</h2><label class="ref-search"><span aria-hidden="true">⌕</span><input id="ref-query" type="search" aria-label="Поиск материалов" placeholder="Например, eSIM, Комбо, перенос номера…" value="'+e(query)+'"><button class="ref-button" type="button" data-clear aria-label="Очистить поиск">×</button></label></div><div class="ref-categories">'+state.categories.map(([id,n,icon])=>'<button class="ref-button ref-category '+(category===id?'ref-on':'')+'" data-cat="'+e(id)+'" aria-pressed="'+(category===id)+'"><b>'+e(icon)+'</b>'+e(n)+'</button>').join('')+'</div><div class="ref-bar"><h2 aria-live="polite">'+(query.trim()?'Результаты поиска · '+list.length:view==='favorites'?'Избранное':view==='recent'?'Недавние материалы':'Недавно обновлённые')+'</h2><div class="ref-filters">'+[['all','Все'],['video','Видео'],['article','Статьи']].map(([k,n])=>'<button class="ref-button '+(kind===k?'ref-on':'')+'" data-kind="'+k+'" aria-pressed="'+(kind===k)+'">'+n+'</button>').join('')+'</div></div><div class="ref-grid">'+(list.length?list.map(x=>'<article class="ref-card"><button class="ref-thumb" data-open="'+e(x.id)+'" aria-label="Открыть '+e(x.title)+'"><span>'+ (x.type==='video'?'▶ Видео':'▤ Статья')+'</span><b>'+ (x.type==='video'?'▶':'▤')+'</b><small>'+e(x.duration)+'</small></button><div class="ref-cardbody"><small>'+e(getCat(x.cat))+'</small><button class="ref-title" data-open="'+e(x.id)+'">'+e(x.title)+'</button><p>'+e(x.summary)+'</p><div class="ref-foot"><span>'+e(x.updated)+'</span><button class="ref-button" data-fav="'+e(x.id)+'" aria-pressed="'+fav.includes(x.id)+'" aria-label="Избранное">'+(fav.includes(x.id)?'★':'☆')+'</button></div></div></article>').join(''):'<div class="ref-empty ref-card">'+(query.trim()?'Ничего не найдено. Попробуй другой запрос.':'Материалов пока нет.')+'</div>')+'</div>';
  get('#ref-query').oninput=ev=>{if(ev.isComposing)return;query=ev.target.value;renderCatalog();get('#ref-query').focus({preventScroll:true})};get('#ref-query').oncompositionend=ev=>{query=ev.target.value;renderCatalog();get('#ref-query').focus({preventScroll:true})};
 }
 function renderAdmin(){if(!state.canManage)return;get('.ref-body').innerHTML='<div class="ref-bar"><h2>Материалы</h2><span>'+state.items.length+'</span><button class="ref-button" data-refresh>Обновить</button></div><div class="ref-card">'+state.items.map(x=>'<div class="ref-row"><div><small>'+ (x.status==='published'?'Опубликовано':'Черновик')+'</small><b>'+e(x.title)+'</b><small>'+e(getCat(x.cat))+'</small></div><button class="ref-button" data-edit="'+e(x.id)+'">Редактировать</button><button class="ref-button" data-toggle="'+e(x.id)+'">'+(x.status==='published'?'Снять':'Опубликовать')+'</button></div>').join('')+'</div><div class="ref-bar"><h2>Категории</h2><button class="ref-button ref-primary" data-category-new>＋ Категория</button></div><div class="ref-card">'+state.categories.slice(1).map(([id,n,icon],i)=>{const count=state.items.filter(x=>x.cat===id).length;return '<div class="ref-row"><div><b>'+e(icon)+' '+e(n)+'</b><small>Материалов: '+count+'</small></div><button class="ref-button" data-rename="'+e(id)+'">Переименовать</button><button class="ref-button" data-up="'+e(id)+'" '+(i===0?'disabled':'')+' aria-label="Выше">↑</button><button class="ref-button" data-down="'+e(id)+'" '+(i===state.categories.length-2?'disabled':'')+' aria-label="Ниже">↓</button><button class="ref-button" data-delete="'+e(id)+'" '+(count?'disabled':'')+'>Удалить</button></div>'}).join('')+'</div>'}
 function modal(title,body){if(!valid())return null;mediaStop();mediaController=new AbortController();const m=mediaController,d=get('dialog');d.addEventListener('close',()=>m.abort(),{once:true});d.classList.remove('ref-editor-dialog');d.innerHTML='<div class="ref-modalhead"><b>'+e(title)+'</b><button type="button" class="ref-button" data-close>Закрыть ×</button></div><div class="ref-modalbody">'+body+'<p class="ref-msg" role="status"></p></div>';d.showModal();return d}
 function mediaAccess(item){return item?.id&&mediaController?{materialId:item.id,signal:mediaController.signal,request:opts.request,valid,onAuth:()=>{mediaStop();opts.onAuth()}}:null;}
 function renderBody(target,item,access=mediaAccess(item)){
  const rich=globalThis.ReferenceSchema?.unpack(item.body);
  if(rich){target.classList.add('ref-article');globalThis.ReferenceRich.render(target,rich,{access})}
  else target.innerHTML='<div class="ref-steps">'+String(item.body||'').split('\n').filter(Boolean).map((t,i)=>'<div><b>'+String(i+1).padStart(2,'0')+'</b><span>'+e(t)+'</span></div>').join('')+'</div>';
 }
 function detail(x){
  if(!x||x.status!=='published')return;
  recent=[x.id,...recent.filter(id=>id!==x.id)].slice(0,20);saveLocal();
  const d=modal(x.title,'<p class="ref-muted">'+e(getCat(x.cat))+' · '+e(x.duration)+'</p><h2>'+e(x.title)+'</h2><p>'+e(x.summary)+'</p><div data-video-host></div><div data-article-host></div><button class="ref-button" data-fav="'+e(x.id)+'">'+(fav.includes(x.id)?'★ В избранном':'☆ В избранное')+'</button>');
  if(x.type==='video'&&x.link)d.querySelector('[data-video-host]').append(globalThis.ReferenceRich.player(x.link,null,mediaAccess(x)));
  renderBody(d.querySelector('[data-article-host]'),x);
 }
 function editor(x){if(!state.canManage)return;
  if(!globalThis.ReferenceSchema||!globalThis.ReferenceRich||!globalThis.ReferenceClientUpload){get('.ref-status').textContent='Редактор не загрузился. Обнови страницу.';return}
  const categories=cat=>state.categories.slice(1).map(([id,n])=>'<option value="'+e(id)+'" '+(cat===id?'selected':'')+'>'+e(n)+'</option>').join('');
  const d=modal(x?'Редактирование':'Новый материал','<form class="ref-form"><label>Название<input name="title" maxlength="100" required value="'+e(x?.title)+'"></label><div class="ref-inline-cat"><label>Категория<select name="cat">'+categories(x?.cat)+'</select></label><button type="button" class="ref-button" data-inline-cat>＋ Категория</button></div><div class="ref-inline-cat" data-new-cat-box hidden><label>Новая категория<input name="newCat" maxlength="40"></label><button type="button" class="ref-button ref-primary" data-create-cat>Создать</button></div><label>Тип<select name="type"><option value="article" '+(x?.type!=='video'?'selected':'')+'>Статья</option><option value="video" '+(x?.type==='video'?'selected':'')+'>Видео</option></select></label><label>Ключевые слова<input name="keywords" maxlength="240" value="'+e(x?.keywords)+'" placeholder="Через запятую"></label><label>Короткое описание<textarea name="summary" required maxlength="220">'+e(x?.summary)+'</textarea></label><div data-video-fields><div class="ref-nav" role="group" aria-label="Источник видео"><button type="button" class="ref-button" data-video-mode="upload" aria-pressed="true">Загрузить с устройства</button><button type="button" class="ref-button" data-video-mode="link" aria-pressed="false">Добавить ссылку</button></div><div class="ref-file-field" data-upload-box><label>Выбрать видео<input type="file" accept="video/mp4,video/webm,video/quicktime" data-video-file></label><div class="ref-file-status" role="status" data-upload-state>До 512 МБ; файл хранится в закрытой папке сайта.</div></div><label data-link-box>Ссылка на видео<input name="link" type="url" value="'+e(x?.link)+'" placeholder="Google Drive, YouTube, Vimeo, VK Видео, Rutube, MP4…"></label><p class="ref-muted" data-link-state></p><label>Дополнительная инструкция<textarea name="videoBody" rows="4" maxlength="12000">'+e(x?.type==='video'?x.body:'')+'</textarea></label></div><div data-rich-box><h3>Текст статьи</h3><div data-rich-editor></div></div><div class="ref-actions"><button type="button" class="ref-button" data-preview>Предпросмотр</button><button type="button" class="ref-button" data-draft>Сохранить черновик</button><button class="ref-button ref-primary" type="submit">Опубликовать</button></div></form>');
  d.classList.add('ref-editor-dialog');
  const form=d.querySelector('form'),schema=globalThis.ReferenceSchema;
  const abort=new AbortController();controller.signal.addEventListener('abort',()=>abort.abort(),{once:true});d.addEventListener('close',()=>abort.abort(),{once:true});
  let uploading=false,mode=x?.link?'link':'upload';
  const pageMsg=(message)=>{const a=d.querySelector('.ref-msg');if(a)a.textContent=message};
  // One owner-authorised uploader; the server verifies the folder and current role on every call.
  const upload=async(file,progress)=>{if(uploading)throw Error('Дождись завершения текущей загрузки.');uploading=true;try{return await globalThis.ReferenceClientUpload.upload(file,(req,signal)=>opts.request(req,signal),progress,abort.signal)}finally{uploading=false}};
  const rich=globalThis.ReferenceRich.mount(d.querySelector('[data-rich-editor]'),{body:x?.type==='article'?x.body:'',upload,onChange:()=>pageMsg('')});
  const updateSource=()=>{const r=schema.resolve(form.elements.link.value);d.querySelector('[data-link-state]').textContent=r?(r.kind==='external'?'Этот сайт не поддерживает встроенное воспроизведение. Видео откроется отдельно.':'Источник: '+r.provider+'. '+(r.provider==='Google Drive'?'Файл должен находиться в закрытой папке сайта.':'Доступ вне сайта определяет владелец видео.')+''):(form.elements.link.value?'Проверь HTTPS-ссылку на видео.':'')};
  function showMode(next){mode=next;for(const btn of d.querySelectorAll('[data-video-mode]')){btn.classList.toggle('ref-on',btn.dataset.videoMode===mode);btn.setAttribute('aria-pressed',String(btn.dataset.videoMode===mode))}d.querySelector('[data-upload-box]').hidden=mode!=='upload';d.querySelector('[data-link-box]').hidden=mode!=='link';updateSource()}
  function sync(){const isVideo=form.elements.type.value==='video';d.querySelector('[data-video-fields]').hidden=!isVideo;d.querySelector('[data-rich-box]').hidden=isVideo;form.elements.link.disabled=!isVideo;showMode(mode)}
  for(const btn of d.querySelectorAll('[data-video-mode]'))btn.onclick=()=>showMode(btn.dataset.videoMode);
  form.elements.type.onchange=sync;form.elements.link.oninput=updateSource;
  d.querySelector('[data-video-file]').onchange=async ev=>{const file=ev.target.files[0];if(!file)return;const st=d.querySelector('[data-upload-state]');try{st.textContent='Подготовка загрузки…';const link=await upload(file,p=>{st.textContent='Загрузка: '+Math.round(p*100)+'%'});if(!valid()||abort.signal.aborted)return;form.elements.link.value=link;st.textContent=(opts.demo?'В макете выбран файл: ':'Загружено: ')+file.name;updateSource()}catch(e){st.textContent=e.message||'Не удалось загрузить видео.'}};
  d.querySelector('[data-inline-cat]').onclick=()=>{const box=d.querySelector('[data-new-cat-box]');box.hidden=!box.hidden;if(!box.hidden)form.elements.newCat.focus()};
  d.querySelector('[data-create-cat]').onclick=async()=>{const name=form.elements.newCat.value.trim();if(!name){pageMsg('Укажи название категории.');return}const id='cat-'+uid(),r=await write('category_add',{id,name},true);if(r&&valid()&&d.open){form.elements.cat.innerHTML=categories(id);form.elements.cat.value=id;form.elements.newCat.value='';d.querySelector('[data-new-cat-box]').hidden=true;pageMsg('Категория добавлена.')}};
  sync();
  function fields(status){
    if(uploading){pageMsg('Дождись окончания загрузки.');return null}
    if(!form.reportValidity())return null;
    const type=form.elements.type.value,body=type==='article'?rich.body():form.elements.videoBody.value;
    if(body===null||type==='article'&&(!body||body.length>12000)){pageMsg('Проверь структуру и размер статьи.');return null}
    let link=type==='video'?form.elements.link.value.trim():'';
    if(link){const resolved=schema.resolve(link);if(!resolved){pageMsg('Проверь ссылку.');return null}link=resolved.href}
    if(type==='video'&&status==='published'&&!link){pageMsg('Загрузи видео или добавь ссылку.');return null}
    return {title:form.elements.title.value,cat:form.elements.cat.value,type,keywords:kbTagList(form.elements.keywords.value).join(', '),summary:form.elements.summary.value,body,link};
  }
  const submit=status=>{const o=fields(status);if(o)write('material_save',{...o,id:x?.id??uid(),status})};
  form.onsubmit=ev=>{ev.preventDefault();submit('published')};d.querySelector('[data-draft]').onclick=()=>submit('draft');
  d.querySelector('[data-preview]').onclick=()=>{const o=fields('draft');if(!o)return;d.querySelector('.ref-preview')?.remove();const box=document.createElement('section');box.className='ref-card ref-preview';box.innerHTML='<small>Предпросмотр · не опубликовано</small><h2>'+e(o.title)+'</h2><p>'+e(o.summary)+'</p><div data-preview-video></div><div data-preview-body></div>';if(o.type==='video'&&o.link)box.querySelector('[data-preview-video]').append(globalThis.ReferenceRich.player(o.link,null,mediaAccess(x)));renderBody(box.querySelector('[data-preview-body]'),o,mediaAccess(x));form.append(box);box.scrollIntoView({block:'nearest'});};
 }
 function categoryEditor(x){if(!state.canManage)return;const d=modal(x?'Переименовать категорию':'Новая категория','<form class="ref-form"><label>Название<input name="name" required maxlength="40" value="'+e(x?.[1])+'"></label><button class="ref-button ref-primary">Сохранить</button></form>');d.querySelector('form').onsubmit=ev=>{ev.preventDefault();write(x?'category_rename':'category_add',{id:x?.[0]??'cat-'+uid(),name:ev.currentTarget.elements.name.value})}}
 const handler=ev=>{const b=ev.target.closest('button');if(!b||!state||!valid())return;const d=b.dataset;
  if(d.refView){if(d.refView==='admin'&&!state.canManage)return;view=d.refView;category='all';kind='all';query='';render()}
  else if(d.cat){category=d.cat;render()}
  else if(d.kind){kind=d.kind;render()}
  else if('clear'in d){query='';render();get('#ref-query')?.focus()}
  else if(d.open)detail(state.items.find(x=>x.id===d.open))
  else if(d.fav){if(!published().some(x=>x.id===d.fav))return;fav=fav.includes(d.fav)?fav.filter(x=>x!==d.fav):[...fav,d.fav];saveLocal();if(get('dialog[open]'))b.textContent=fav.includes(d.fav)?'★ В избранном':'☆ В избранное';else render()}
  else if('close'in d){mediaStop();get('dialog')?.close()}
  else if(state.canManage){
   if('new'in d)editor(null);else if(d.edit)editor(state.items.find(x=>x.id===d.edit));
   else if(d.toggle){const x=state.items.find(x=>x.id===d.toggle);if(x)write('material_status',{id:x.id,status:x.status==='published'?'draft':'published'})}
   else if('refresh'in d)load();else if('categoryNew'in d)categoryEditor(null);else if(d.rename)categoryEditor(state.categories.find(x=>x[0]===d.rename));
   else if(d.up||d.down)write('category_move',{id:d.up||d.down,direction:d.up?-1:1});
   else if(d.delete)write('category_delete',{id:d.delete});
  }
 };
 host.addEventListener('click',handler);const baseDispose=dispose;dispose=()=>{host.removeEventListener('click',handler);baseDispose()};
 load();
}
function close(){if(dispose){dispose();dispose=null}}
globalThis.ReferenceGuide={mount,close};
})();

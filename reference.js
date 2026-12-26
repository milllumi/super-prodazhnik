(() => {
'use strict';
/* Local, bounded Russian search. Independent conservative suffix stemmer,
 * not Snowball, a full lemmatiser or Yandex's proprietary ranking. */
const searchAliases = [
 ['esim','есим','эсим','э-сим','e-сим','е-сим','e sim','электронная сим','виртуальная сим'],
 ['sim','сим','симка','симкарта','simcard','sim карта','сим карта','сим-карта'],
 ['mnp','мнп','перенос номера','смена оператора','сохранение номера'],
 ['combo','комбо','combo sim','комбо sim','комбо сим','combo сим'],
 ['android','андроид'],['iphone','айфон','ios','айос'],['wifi','вайфай','wi-fi','вай-фай'],
 ['internet','интернет','мобильный интернет','моб интернет'],
 ['smartphone','смартфон','телефон','мобильник'],
 ['service','услуга','услуги','услуг','услугу','услугами','сервис'],
 ['package','пакет','пакета','пакету','пакетных','пакетные','пакетная','пакетную'],
 ['data transfer','перенос данных','копирование данных','перемещение данных'],
 ['credit','кредит','кредиты','кредита','кредитование','кредитный','кредитная','кредитное','кредитные','кредитных','кредитного'],
 ['installment','рассрочка','рассрочки','рассрочку','рассрочке','рассрочек'],
 ['tradein','trade in','trade-in','трейд ин','трейд-ин','трейдин','обмен устройства'],
 ['settings','настройка','настройки','настроить','настройку','настроек'],
 ['оформление','оформить','оформлять','оформлял','оформили'],
 ['activation','активация','активировать','активации'],
 ['payment','оплата','оплатить','платеж','платежи'],
 ['tariff','тариф','тарифы','тарифа'],['password','пароль','пароля','пароли']
];
const normalized=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е');
const kbWords=s=>normalized(s).match(/[\p{L}\p{N}]+/gu)||[];
const stopWords=new Set(['как','что','где','для','по','на','в','и','с','из','у','к','или','ли','это','можно','надо','нужно']);
const kbSuffixes=('иями ьями ями ами ьими ыми ими ого его ому ему аешь яешь ешь уешь ющий ющему ящий ащий ящих ющих ые ие ых их ой ей ый ий ая яя ое ее ую юю ить ать ять еть ыть уть ила или ило илы ала али ало яла яли яло йте ите ете ишь ешь тся ться ся ься ах ях ам ям ом ем ов ев ью ией ием иям иях ии ьям ьях ия ию ие ий ьей а я ы и у ю е о ь й').split(' ').filter(Boolean).sort((a,b)=>b.length-a.length);
function kbStem(w){
 if(!/^[а-я]{4,}$/.test(w))return w;
 // At most one explicit inflection ending; leave at least three letters and
 // one vowel. No unrestricted substring or derivational guessing.
 for(const tail of kbSuffixes)if(w.endsWith(tail)){
  const s=w.slice(0,-tail.length);
  if(s.length>=3&&/[аеёиоуыэюя]/.test(s))return s;
 }
 return w;
}
const kbAliasRaw=new Map(),kbAliasStem=new Map(),kbAliasVocabulary=new Set(),kbAliasFirst=new Set();
let kbAliasMax=1;
for(const group of searchAliases){
 const canonical=group[0].replace(/\s+/g,'');
 for(const name of group){
  const words=kbWords(name);if(!words.length)continue;
  kbAliasMax=Math.max(kbAliasMax,words.length);
  kbAliasRaw.set(words.join(' '),canonical);kbAliasFirst.add(words[0]);kbAliasFirst.add(kbStem(words[0]));
  const stemmed=words.map(kbStem).join(' ');
  // Never create a shortcut for a stem collision between two concepts.
  if(!kbAliasStem.has(stemmed))kbAliasStem.set(stemmed,canonical);
  else if(kbAliasStem.get(stemmed)!==canonical)kbAliasStem.set(stemmed,null);
  words.forEach(w=>kbAliasVocabulary.add(w));
 }
}
function kbUnits(words,stem=kbStem){
 const out=[],wordStems=words.map(stem);
 for(let i=0;i<words.length;){
  let found=null;
  if(kbAliasFirst.has(words[i])||kbAliasFirst.has(wordStems[i]))for(let size=Math.min(kbAliasMax,words.length-i);size>=1;size--){
   const part=words.slice(i,i+size);
   const canonical=kbAliasRaw.get(part.join(' '))||kbAliasStem.get(wordStems.slice(i,i+size).join(' '));
   if(canonical){found={key:canonical,kind:'alias',size,surface:part.join(' ')};break}
  }
  if(found){out.push(found);i+=found.size}
  else {if(!stopWords.has(words[i])&&words[i].length<=64)out.push({key:words[i],kind:'word',size:1});i++}
 }
 return out;
}
function kbEdit(a,b){
 if(a===b)return 0;
 if(Math.abs(a.length-b.length)>1)return 2;
 let i=0;while(i<a.length&&i<b.length&&a[i]===b[i])i++;
 if(a.length===b.length){
  if(i+1<a.length&&a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2))return 1;
  return a.slice(i+1)===b.slice(i+1)?1:2;
 }
 return a.length>b.length ? (a.slice(i+1)===b.slice(i)?1:2):(a.slice(i)===b.slice(i+1)?1:2);
}
function kbKeyboard(w){
 const en="qwertyuiop[]asdfghjkl;'zxcvbnm,.",ru='йцукенгшщзхъфывапролджэячсмитьбю';
 if(!/[a-zа-я]/.test(w)||(/[a-z]/.test(w)&&/[а-я]/.test(w)))return '';
 const src=/[a-z]/.test(w)?en:ru,dst=src===en?ru:en;
 return Array.from(w,c=>src.includes(c)?dst[src.indexOf(c)]:c).join('');
}
function kbMixedAlias(w){
 if(!/[a-z]/.test(w)||!/[а-я]/.test(w))return '';
 if(/^[mм][nн][pп]$/.test(w))return 'mnp';
 if(/^[sс][iи][mм]$/.test(w))return 'sim';
 if(/^[eеэ][sс][iи][mм]$/.test(w))return 'esim';
 return '';
}
function kbPackageService(units){
 return units.some((u,i)=>i>0&&u.kind==='alias'&&u.key==='service'&&units[i-1].kind==='alias'&&units[i-1].key==='package');
}
function kbParseQuery(q){
 const text=String(q??'').slice(0,200),phrases=[];
 const rest=text.replace(/"([^"]+)"|«([^»]+)»/g,(_m,a,b)=>{
  const words=kbWords(a??b);if(words.length)phrases.push(words.slice(0,20));return ' ';
 });
 const words=kbWords(rest).slice(0,20);
 // Preserve a bounded, known wrong-layout word containing an internal
 // punctuation key (e.g. rjv,j → комбо); never alter the literal query.
 const layout=normalized(rest).split(/\s+/).map(w=>{
  if(!/^[a-z]{1,16}(?:[,.][a-z]{1,16}){1,2}$/.test(w)||w.length>32)return w;
  const switched=kbKeyboard(w);
  return kbAliasVocabulary.has(switched)?switched:w;
 }).join(' ');
 const alternate=kbWords(layout).slice(0,20);
 const layoutWords=alternate.join(' ')!==words.join(' ')?alternate:null;
 const seen=new Set(),terms=kbUnits(words).filter(t=>{const k=t.kind+':'+t.key;if(seen.has(k))return false;seen.add(k);return true}).slice(0,16);
 return{phrases,terms,words,layoutWords};
}
function kbContainsPhrase(field,phrase){
 // Word boundaries and order, not substring matching.
 if(phrase.length>field.length)return false;
 outer:for(let i=0;i<=field.length-phrase.length;i++){for(let j=0;j<phrase.length;j++)if(field[i+j]!==phrase[j])continue outer;return true}
 return false;
}
function kbBuildIndex(items,categoryFor){
 const raw=new Map(),stems=new Map(),aliases=new Map(),aliasExact=new Map(),docs=new Map(),stemMemo=new Map();
 function stem(w){if(stemMemo.has(w))return stemMemo.get(w);const v=kbStem(w);if(stemMemo.size<25000)stemMemo.set(w,v);return v;}
 function add(index,key,id,weight){
  let post=index.get(key);if(!post)index.set(key,post=new Map());
  post.set(id,Math.max(weight,post.get(id)||0));
 }
 for(const item of items){
  if(item?.status!=='published'||!item.id)continue;
  const rich=globalThis.ReferenceSchema?.unpack(item.body);
  const fieldValues=[[item.title,12],[item.keywords,10],[item.summary,4],[rich?globalThis.ReferenceSchema.text(rich):item.body,1],[categoryFor(item),2]];
  const fields=[];
  for(const [text,weight]of fieldValues){
   const words=kbWords(text),dedup=new Set(words),units=kbUnits(words,stem);fields.push({words,weight,servicePackage:kbPackageService(units)});
   for(const w of dedup)if(w.length<=64){
    add(raw,w,item.id,weight);
    if(!stopWords.has(w))add(stems,stem(w),item.id,weight);
   }
   for(const u of units)if(u.kind==='alias'){
    add(aliases,u.key,item.id,weight);
    if(weight>=10)add(aliasExact,u.key+'\u001f'+u.surface,item.id,weight);
   }
  }
  docs.set(item.id,fields);
 }
 const vocabulary=[...new Set([...raw.keys(),...stems.keys(),...kbAliasVocabulary])].filter(w=>w.length>=4&&w.length<=64&&!stopWords.has(w)&&/^[a-zа-я]+$/.test(w));
 const buckets=new Map();
 for(const w of vocabulary){let b=buckets.get(w.length);if(!b)buckets.set(w.length,b=[]);b.push(w)}
 const memo=new Map();
 function postings(t,prefix=false){
  const key=t.kind+':'+t.key+':'+(t.surface||'')+':'+(prefix?'p':'');
  if(memo.has(key))return memo.get(key);
  const out=new Map(),merge=(post,quality)=>{for(const[id,weight]of post||[])out.set(id,Math.max(out.get(id)||0,weight*quality))};
  if(t.kind==='alias'){
   merge(aliases.get(t.key),4);
   // Direct title/keyword alias evidence outranks a synonymous phrase.
   merge(aliasExact.get(t.key+'\u001f'+t.surface),7);
  }
  else{
   merge(raw.get(t.key),5);
   merge(stems.get(stem(t.key)),3);
   if(prefix&&t.key.length>=3)for(const[w,post]of raw)if(w.startsWith(t.key))merge(post,2);
  }
  if(memo.size>=128)memo.delete(memo.keys().next().value);
  memo.set(key,out);return out;
 }
 function rank(list,parsed,prefixLast=false){
  if(!parsed.terms.length&&!parsed.phrases.length)return[];
  const resultSet=new Map();let seeded=false;
  function intersect(post){
   if(!seeded){for(const [id,v]of post)resultSet.set(id,v);seeded=true;return}
   for(const [id,total]of resultSet)if(!post.has(id))resultSet.delete(id);else resultSet.set(id,total+post.get(id));
  }
  for(const [i,t]of parsed.terms.entries()){
   intersect(postings(t,prefixLast&&i===parsed.terms.length-1));
   if(!resultSet.size)return[];
  }
  for(const phrase of parsed.phrases){
   const candidates=raw.get(phrase[0]);if(!candidates)return[];
   const post=new Map();
   for(const id of candidates.keys()){
    let weight=0;
    for(const f of docs.get(id)||[])if(kbContainsPhrase(f.words,phrase))weight=Math.max(weight,f.weight);
    if(weight)post.set(id,weight*8*phrase.length);
   }
   intersect(post);if(!resultSet.size)return[];
  }
  const whole=parsed.words,packageService=kbPackageService(parsed.terms);
  return list.map((item,order)=>{
   if(item?.status!=='published'||!resultSet.has(item.id)||!docs.has(item.id))return null;
   if(packageService&&!docs.get(item.id).some(f=>f.servicePackage))return null;
   let score=resultSet.get(item.id);
   if(whole.length>1){let phrase=0;for(const f of docs.get(item.id))if(kbContainsPhrase(f.words,whole))phrase=Math.max(phrase,f.weight);score+=phrase*5;}
   return{item,order,score};
  }).filter(Boolean).sort((a,b)=>b.score-a.score||a.order-b.order).map(x=>x.item);
 }
 function corrected(list,parsed){
  const ids=new Set(list.filter(x=>x?.status==='published').map(x=>x.id));
  const present=post=>!!post&&[...post.keys()].some(id=>ids.has(id));
  const visibleWord=w=>present(raw.get(w))||present(stems.get(stem(w)))||kbUnits([w]).some(u=>u.kind==='alias'&&present(aliases.get(u.key)));
  const candidates=w=>{
   if(stopWords.has(w)||visibleWord(w))return[{word:w,cost:0}];
   const options=new Map([[w,0]]);
   const mixed=kbMixedAlias(w);
   if(mixed&&present(aliases.get(mixed)))options.set(mixed,1);
   const switched=kbWords(kbKeyboard(w)).join(' ');
   if(switched&&switched!==w&&(visibleWord(switched)||kbAliasVocabulary.has(switched)))options.set(switched,1);
   if(w.length>=4&&w.length<=64&&/^[a-zа-я]+$/.test(w)){
    const near=[];
    for(const len of [w.length-1,w.length,w.length+1])for(const cand of buckets.get(len)||[]){
     if(cand!==w&&kbEdit(w,cand)===1&&(kbAliasVocabulary.has(cand)||present(raw.get(cand))||present(stems.get(cand))))near.push(cand);
    }
    near.sort((a,b)=>Math.max(raw.get(b)?.size||0,stems.get(b)?.size||0)-Math.max(raw.get(a)?.size||0,stems.get(a)?.size||0)||a.localeCompare(b,'ru'));
    for(const cand of near.slice(0,3))if(!options.has(cand))options.set(cand,2);
   }
   return [...options].map(([word,cost])=>({word,cost}));
  };
  // Bounded search: at most 48 candidate phrases, no arbitrary substitutions.
  let beam=[{words:[],cost:parsed.layoutWords?1:0}];
  for(const w of parsed.layoutWords||parsed.words){
   const options=candidates(w);
   beam=beam.flatMap(x=>options.map(c=>({words:[...x.words,c.word],cost:x.cost+c.cost})))
      .sort((a,b)=>a.cost-b.cost||a.words.join(' ').localeCompare(b.words.join(' '),'ru')).slice(0,48);
  }
  const original=parsed.words.join(' ');
  for(const alt of beam){
   if(alt.cost===0)continue;
   const candidate=alt.words.join(' ');if(candidate===original)continue;
   const hits=rank(list,kbParseQuery(candidate));
   if(hits.length)return{items:hits,correction:{query:candidate}};
  }
  return null;
 }
 function searchDetailed(list,query,{originalOnly=false}={}){
  const parsed=kbParseQuery(query),exact=rank(list,parsed);
  if(exact.length||parsed.phrases.length||(!parsed.terms.length))return{items:exact,correction:null};
  // Completion is lexical, not a spelling correction.
  const prefix=rank(list,parsed,true);
  if(prefix.length)return{items:prefix,correction:null};
  if(originalOnly)return{items:[],correction:null};
  return corrected(list,parsed)||{items:[],correction:null};
 }
 return{searchDetailed,search:(list,q,opts)=>searchDetailed(list,q,opts).items};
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
 let dead=false,epoch=0,controller=new AbortController(),state=null,view='all',category='all',kind='all',query='',searchOriginal=false,fav=[],recent=[],pending=false,mediaController=null,searchIndex=null;
 const mediaStop=()=>{mediaController?.abort();mediaController=null};
 dispose=()=>{dead=true;epoch++;mediaStop();controller.abort();host.querySelectorAll('dialog[open]').forEach(x=>x.close());host.replaceChildren()};
 const valid=()=>!dead&&opts.valid(), key='super:reference:'+opts.localKey;
 const onSessionStorage=ev=>{
  if(ev.storageArea!==localStorage||(ev.key!==null&&ev.key!=='token'&&ev.key!=='login')||valid())return;
  close();
  if(!host.hidden){
   const note=document.createElement('p');note.className='ref-card ref-empty';note.setAttribute('role','status');
   note.textContent='Сеанс изменился в другой вкладке. Откройте справочник снова.';host.append(note);
  }
 };
 window.addEventListener('storage',onSessionStorage,{signal:controller.signal});
 try{const x=JSON.parse(localStorage.getItem(key)||'{}');fav=Array.isArray(x.fav)?x.fav:[];recent=Array.isArray(x.recent)?x.recent:[]}catch(_){}
 const saveLocal=()=>{try{localStorage.setItem(key,JSON.stringify({fav,recent}))}catch(_){}};
 const get=s=>host.querySelector(s), getCat=id=>state.categories.find(c=>c[0]===id)?.[1]||'', uid=()=>crypto.randomUUID();
 const err=r=>({auth:'Сессия истекла',forbidden:'Доступ закрыт',revision_conflict:'Материалы изменились. Обнови список и повтори.',category_not_empty:'В категории есть материалы',duplicate_name:'Такое название уже есть',bad_media:'Проверь ссылку на видео',bad_value:'Проверь поля',capacity:'Достигнут лимит хранилища',busy:'Справочник занят, повтори позже'})[r?.error]||'Справочник пока недоступен';
 function failure(r){if(!valid())return;mediaStop();state=null;searchIndex=null;host.innerHTML='<div class="ref-card ref-empty" role="status">'+e(err(r))+' <button type="button" class="ref-button" data-retry>Повторить</button></div>';get('[data-retry]').onclick=load;if(r?.error==='auth')opts.onAuth();}
 function accept(r){if(!r?.ok||!Array.isArray(r.categories)||!Array.isArray(r.items)||!Number.isSafeInteger(r.revision))return false;
  state=r;searchIndex=null;return true;
 }
 async function load(){if(!valid())return;mediaStop();const seq=++epoch;host.innerHTML=opts.loader();try{const r=await opts.request({action:'reference_list'},controller.signal);if(!valid()||seq!==epoch)return;if(!accept(r))return failure(r);render()}catch(_){if(valid()&&seq===epoch)failure()}}
 async function write(command,fields,keepEditor=false){if(!valid()||!state?.canManage||pending)return null;pending=true;const seq=epoch,optsButtons=[...host.querySelectorAll('button:not(:disabled)')];optsButtons.forEach(x=>x.disabled=true);
  try{const r=await opts.request({action:'reference_write',command,revision:state.revision,opId:uid(),...fields},controller.signal);if(!valid()||seq!==epoch)return null;
   if(!accept(r)){if(r?.error==='auth'||r?.error==='forbidden')failure(r);else{let status=get('.ref-status');if(status)status.textContent=err(r);const msg=get('dialog[open] .ref-msg');if(msg)msg.textContent=err(r)}return null}
   if(!keepEditor)render();return r;
  }catch(_){if(valid()){let msg=get('dialog[open] .ref-msg')||get('.ref-status');if(msg)msg.textContent='Не удалось подтвердить сохранение. Обнови список.'}return null}
  finally{pending=false;optsButtons.forEach(x=>{if(x.isConnected)x.disabled=false})}
 }
 function render(focusSelector=null){if(!valid()||!state)return;mediaStop();const admin=state.canManage; if(!admin&&view==='admin')view='all';if(!state.categories.some(x=>x[0]===category))category='all';
  const keep=document.activeElement?.id==='ref-query', cursor=keep?document.activeElement.selectionStart:null;
  host.innerHTML='<div class="ref-header"><div><h1>Справочник</h1><p>Инструкции, которые всегда под рукой.</p></div>'+(admin?'<div class="ref-actions"><button class="ref-button" data-category-new>＋ Категория</button><button class="ref-button ref-primary" data-new>＋ Материал</button></div>':'')+'</div><div class="ref-nav">'+[['all','Все материалы'],['favorites','Избранное'],['recent','Недавние'],...(admin?[['admin','Управление']]:[])].map(([v,n])=>'<button class="ref-button '+(view===v?'ref-on':'')+'" data-ref-view="'+v+'" aria-pressed="'+(v===view)+'">'+n+'</button>').join('')+'</div><div class="ref-status" role="status"></div><div class="ref-body"></div><dialog class="ref-dialog" aria-label="Материал"></dialog>';
  if(view==='admin')renderAdmin();else renderCatalog();
  if(keep&&get('#ref-query')){get('#ref-query').focus({preventScroll:true});try{get('#ref-query').setSelectionRange(cursor,cursor)}catch(_){}}
  else if(focusSelector)get(focusSelector)?.focus({preventScroll:true});
 }
 const published=()=>state.items.filter(x=>x.status==='published');
 function renderCatalog(){
  let list=published();
  if(view==='favorites')list=list.filter(x=>fav.includes(x.id));
  if(view==='recent')list=list.filter(x=>recent.includes(x.id)).sort((a,b)=>recent.indexOf(a.id)-recent.indexOf(b.id));
  if(category!=='all')list=list.filter(x=>x.cat===category);
  if(kind!=='all')list=list.filter(x=>x.type===kind);
  let correctionHtml='';
  if(query.trim()){
   if(!searchIndex)searchIndex=kbBuildIndex(published(),x=>getCat(x.cat));
   const result=searchIndex.searchDetailed(list,query,{originalOnly:searchOriginal});
   list=result.items;
   if(result.correction)correctionHtml='<div class="ref-search-notice"><span role="status">Ищем по запросу: <strong>'+e(result.correction.query)+'</strong></span><button type="button" class="ref-button" data-search-original>Искать как введено</button></div>';
   else if(searchOriginal)correctionHtml='<div class="ref-search-notice"><span role="status">Поиск без исправлений</span><button type="button" class="ref-button" data-search-original>Разрешить исправления</button></div>';
  }
  else if(view==='all')list=list.slice().sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
  get('.ref-body').innerHTML='<div class="ref-hero"><h2>Что нужно настроить?</h2><label class="ref-search"><span aria-hidden="true">⌕</span><input id="ref-query" type="search" maxlength="200" aria-label="Поиск материалов" placeholder="Например, eSIM, Комбо, перенос номера…" value="'+e(query)+'"><button class="ref-button" type="button" data-clear aria-label="Очистить поиск">×</button></label>'+correctionHtml+'</div><div class="ref-categories">'+state.categories.map(([id,n,icon])=>'<button class="ref-button ref-category '+(category===id?'ref-on':'')+'" data-cat="'+e(id)+'" aria-pressed="'+(category===id)+'"><b>'+e(icon)+'</b>'+e(n)+'</button>').join('')+'</div><div class="ref-bar"><h2 aria-live="polite">'+(query.trim()?'Результаты поиска · '+list.length:view==='favorites'?'Избранное':view==='recent'?'Недавние материалы':'Недавно обновлённые')+'</h2><div class="ref-filters">'+[['all','Все'],['video','Видео'],['article','Статьи']].map(([k,n])=>'<button class="ref-button '+(kind===k?'ref-on':'')+'" data-kind="'+k+'" aria-pressed="'+(kind===k)+'">'+n+'</button>').join('')+'</div></div><div class="ref-grid">'+(list.length?list.map(x=>'<article class="ref-card"><button class="ref-thumb" data-open="'+e(x.id)+'" aria-label="Открыть '+e(x.title)+'"><span>'+ (x.type==='video'?'▶ Видео':'▤ Статья')+'</span><b>'+ (x.type==='video'?'▶':'▤')+'</b><small>'+e(x.duration)+'</small></button><div class="ref-cardbody"><small>'+e(getCat(x.cat))+'</small><button class="ref-title" data-open="'+e(x.id)+'">'+e(x.title)+'</button><p>'+e(x.summary)+'</p><div class="ref-foot"><span>'+e(x.updated)+'</span><button class="ref-button" data-fav="'+e(x.id)+'" aria-pressed="'+fav.includes(x.id)+'" aria-label="Избранное">'+(fav.includes(x.id)?'★':'☆')+'</button></div></div></article>').join(''):'<div class="ref-empty ref-card">'+(query.trim()?'Ничего не найдено. Попробуй другой запрос.':'Материалов пока нет.')+'</div>')+'</div>';
  function applyQuery(ev){if(!valid()||!state||!ev.target?.isConnected||ev.target!==get('#ref-query'))return;const cursor=ev.target.selectionStart;query=ev.target.value;searchOriginal=false;renderCatalog();const field=get('#ref-query');field.focus({preventScroll:true});try{field.setSelectionRange(cursor,cursor)}catch(_){}}
  get('#ref-query').oninput=ev=>{if(!ev.isComposing)applyQuery(ev)};get('#ref-query').addEventListener('compositionend',applyQuery);
 }
 function renderAdmin(){if(!state.canManage)return;get('.ref-body').innerHTML='<div class="ref-bar"><h2>Материалы</h2><span>'+state.items.length+'</span><button class="ref-button" data-refresh>Обновить</button></div><div class="ref-card">'+state.items.map(x=>'<div class="ref-row"><div><small>'+ (x.status==='published'?'Опубликовано':'Черновик')+'</small><b>'+e(x.title)+'</b><small>'+e(getCat(x.cat))+'</small></div><button class="ref-button" data-edit="'+e(x.id)+'">Редактировать</button><button class="ref-button" data-toggle="'+e(x.id)+'">'+(x.status==='published'?'Снять':'Опубликовать')+'</button></div>').join('')+'</div><div class="ref-bar"><h2>Категории</h2><button class="ref-button ref-primary" data-category-new>＋ Категория</button></div><div class="ref-card">'+state.categories.slice(1).map(([id,n,icon],i)=>{const count=state.items.filter(x=>x.cat===id).length;return '<div class="ref-row"><div><b>'+e(icon)+' '+e(n)+'</b><small>Материалов: '+count+'</small></div><button class="ref-button" data-rename="'+e(id)+'">Переименовать</button><button class="ref-button" data-up="'+e(id)+'" '+(i===0?'disabled':'')+' aria-label="Выше">↑</button><button class="ref-button" data-down="'+e(id)+'" '+(i===state.categories.length-2?'disabled':'')+' aria-label="Ниже">↓</button><button class="ref-button" data-delete="'+e(id)+'" '+(count?'disabled':'')+'>Удалить</button></div>'}).join('')+'</div>'}
 function modal(title,body,video=false){
  if(!valid())return null;mediaStop();mediaController=new AbortController();const m=mediaController,d=get('dialog'),previous=document.activeElement;
  d.classList.remove('ref-editor-dialog','ref-video-page','ref-story-editor','ref-story-reader');d.classList.toggle('ref-video-page',video);
  d.setAttribute('aria-label',title);
  d.addEventListener('close',()=>{m.abort();d.classList.remove('ref-video-page');if(previous?.isConnected)previous.focus({preventScroll:true})},{once:true});
  d.addEventListener('cancel',()=>m.abort(),{once:true,signal:m.signal});
  d.innerHTML='<div class="ref-modalhead">'+(video?'<button type="button" class="ref-button ref-video-back" data-close autofocus aria-label="Назад к справочнику">‹ Назад</button>':'')+'<b>'+e(title)+'</b>'+(!video?'<button type="button" class="ref-button" data-close>Закрыть ×</button>':'')+'</div><div class="ref-modalbody">'+body+'<p class="ref-msg" role="status"></p></div>';
  d.showModal();d.scrollTop=0;return d;
 }
 function mediaAccess(item,signal=mediaController?.signal){return signal?{materialId:item?.id||'',signal,request:opts.request,valid:()=>!signal.aborted&&valid(),onAuth:()=>{mediaStop();opts.onAuth()}}:null;}
 function renderBody(target,item,access=mediaAccess(item)){
  const rich=globalThis.ReferenceSchema?.unpack(item.body);
  if(rich||item.type==='article'){target.classList.add('ref-article');globalThis.ReferenceRich.render(target,rich||globalThis.ReferenceRich.oldDoc(item.body),{access})}
  else target.innerHTML='<div class="ref-steps">'+String(item.body||'').split('\n').filter(Boolean).map((t,i)=>'<div><b>'+String(i+1).padStart(2,'0')+'</b><span>'+e(t)+'</span></div>').join('')+'</div>';
 }
 function detail(x){
  if(!x||x.status!=='published')return;
  recent=[x.id,...recent.filter(id=>id!==x.id)].slice(0,20);saveLocal();
  const isVideo=x.type==='video',heart='<button class="ref-button" data-fav="'+e(x.id)+'" aria-pressed="'+fav.includes(x.id)+'">'+(fav.includes(x.id)?'★ В избранном':'☆ В избранное')+'</button>';
  const reading=isVideo?'<p class="ref-muted">'+e(getCat(x.cat))+' · '+e(x.duration)+'</p><div data-video-host></div><p>'+e(x.summary)+'</p><div data-article-host></div>'+heart:
   '<article class="ref-story-document"><h1>'+e(x.title)+'</h1>'+(x.author||x.updated?'<p class="ref-byline">'+e(x.author)+(x.author&&x.updated?' · ':'')+e(x.updated)+'</p>':'')+'<div data-article-host></div></article><div class="ref-story-footer">'+heart+'</div>';
  const d=modal(x.title,reading,isVideo);if(!d)return;d.classList.toggle('ref-story-reader',!isVideo);
  if(x.type==='video'&&x.link)d.querySelector('[data-video-host]').append(globalThis.ReferenceRich.player(x.link,null,mediaAccess(x)));
  renderBody(d.querySelector('[data-article-host]'),x);
 }
 function editor(x){if(!state.canManage)return;
  if(!globalThis.ReferenceSchema||!globalThis.ReferenceRich||!globalThis.ReferenceClientUpload){get('.ref-status').textContent='Редактор не загрузился. Обнови страницу.';return}
  const categories=cat=>state.categories.slice(1).map(([id,n])=>'<option value="'+e(id)+'" '+(cat===id?'selected':'')+'>'+e(n)+'</option>').join('');
  const d=modal(x?'Редактирование':'Новый материал','<form class="ref-form"><label class="ref-story-title">Название<input name="title" placeholder="Название" maxlength="100" required value="'+e(x?.title)+'"></label><label data-author-box>Автор<input name="author" maxlength="120" placeholder="Автор (необязательно)" value="'+e(x?.author||'')+'" autocomplete="off"></label><div data-rich-box><div data-rich-editor></div></div><details class="ref-story-meta" data-story-meta><summary>Тип и параметры материала</summary><div class="ref-story-meta-fields"><label>Тип<select name="type"><option value="article" '+(x?.type!=='video'?'selected':'')+'>Статья</option><option value="video" '+(x?.type==='video'?'selected':'')+'>Видео</option></select></label><div class="ref-inline-cat"><label>Категория<select name="cat">'+categories(x?.cat)+'</select></label><button type="button" class="ref-button" data-inline-cat>＋ Категория</button></div><div class="ref-inline-cat" data-new-cat-box hidden><label>Новая категория<input name="newCat" maxlength="40"></label><button type="button" class="ref-button ref-primary" data-create-cat>Создать</button></div><label>Ключевые слова<input name="keywords" maxlength="240" value="'+e(x?.keywords)+'" placeholder="Через запятую"></label><label>Короткое описание<textarea name="summary" maxlength="220" placeholder="Для статьи можно оставить пустым">'+e(x?.summary)+'</textarea></label></div></details><div data-video-fields><div class="ref-nav" role="group" aria-label="Источник видео"><button type="button" class="ref-button" data-video-mode="upload" aria-pressed="true">Загрузить с устройства</button><button type="button" class="ref-button" data-video-mode="link" aria-pressed="false">Добавить ссылку</button></div><div class="ref-file-field" data-upload-box><label>Выбрать видео<input type="file" accept="video/mp4,video/webm,video/quicktime" data-video-file></label><div class="ref-file-status" role="status" data-upload-state>До 512 МБ; файл хранится в закрытой папке сайта.</div></div><label data-link-box>Ссылка на видео<input name="link" type="url" value="'+e(x?.link)+'" placeholder="Google Drive, YouTube, Vimeo, VK Видео, Rutube, MP4…"></label><p class="ref-muted" data-link-state></p><label>Дополнительная инструкция<textarea name="videoBody" rows="4" maxlength="12000">'+e(x?.type==='video'?x.body:'')+'</textarea></label></div><div class="ref-actions"><button type="button" class="ref-button" data-preview>Предпросмотр</button><button type="button" class="ref-button" data-draft>Сохранить черновик</button><button class="ref-button ref-primary" type="submit">Опубликовать</button></div></form>');
  d.classList.add('ref-editor-dialog');
  const form=d.querySelector('form'),schema=globalThis.ReferenceSchema;
  const abort=new AbortController(),closeSignal=mediaController.signal;closeSignal.addEventListener('abort',()=>abort.abort(),{once:true});d.addEventListener('close',()=>abort.abort(),{once:true,signal:closeSignal});
  let previewController=null;abort.signal.addEventListener('abort',()=>previewController?.abort(),{once:true});
  let uploading=false,mode=x?.link?'link':'upload',selectedFileLink='';
  const activeVideoLink=()=>mode==='upload'?selectedFileLink:form.elements.link.value;
  const pageMsg=(message)=>{const a=d.querySelector('.ref-msg');if(a)a.textContent=message};
  // One owner-authorised uploader; the server verifies the folder and current role on every call.
  const upload=async(file,progress)=>{if(uploading)throw Error('Дождись завершения текущей загрузки.');uploading=true;try{return await globalThis.ReferenceClientUpload.upload(file,(req,signal)=>opts.request(req,signal),progress,abort.signal)}finally{uploading=false}};
  const rich=globalThis.ReferenceRich.mount(d.querySelector('[data-rich-editor]'),{body:x?.type==='article'?x.body:'',upload,signal:abort.signal,onChange:()=>pageMsg('')});
  const updateSource=()=>{const link=activeVideoLink(),r=schema.resolve(link);d.querySelector('[data-link-state]').textContent=r?(r.kind==='external'?'Этот сайт не поддерживает встроенное воспроизведение. Видео откроется отдельно.':'Источник: '+r.provider+'. '+(r.provider==='Google Drive'?'Файл должен находиться в закрытой папке сайта.':'Доступ вне сайта определяет владелец видео.')+''):(link?'Проверь HTTPS-ссылку на видео.':'')};
  function showMode(next){mode=next;for(const btn of d.querySelectorAll('[data-video-mode]')){btn.classList.toggle('ref-on',btn.dataset.videoMode===mode);btn.setAttribute('aria-pressed',String(btn.dataset.videoMode===mode))}d.querySelector('[data-upload-box]').hidden=mode!=='upload';d.querySelector('[data-link-box]').hidden=mode!=='link';form.elements.link.disabled=form.elements.type.value!=='video'||mode!=='link';updateSource()}
  function sync(){const isVideo=form.elements.type.value==='video';d.classList.toggle('ref-story-editor',!isVideo);d.querySelector('[data-author-box]').hidden=isVideo;form.elements.summary.required=isVideo;if(isVideo)d.querySelector('[data-story-meta]').open=true;d.querySelector('[data-video-fields]').hidden=!isVideo;d.querySelector('[data-rich-box]').hidden=isVideo;showMode(mode)}
  for(const btn of d.querySelectorAll('[data-video-mode]'))btn.onclick=()=>showMode(btn.dataset.videoMode);
  form.elements.type.onchange=sync;form.elements.link.oninput=updateSource;
  d.querySelector('[data-video-file]').onchange=async ev=>{const file=ev.target.files[0];if(!file)return;const st=d.querySelector('[data-upload-state]');try{st.textContent='Подготовка загрузки…';const link=await upload(file,p=>{st.textContent='Загрузка: '+Math.round(p*100)+'%'});if(!valid()||abort.signal.aborted)return;selectedFileLink=link;st.textContent=(opts.demo?'В макете выбран файл: ':'Загружено: ')+file.name;updateSource()}catch(e){st.textContent=e.message||'Не удалось загрузить видео.'}};
  d.querySelector('[data-inline-cat]').onclick=()=>{const box=d.querySelector('[data-new-cat-box]');box.hidden=!box.hidden;if(!box.hidden)form.elements.newCat.focus()};
  d.querySelector('[data-create-cat]').onclick=async()=>{const name=form.elements.newCat.value.trim();if(!name){pageMsg('Укажи название категории.');return}const id='cat-'+uid(),r=await write('category_add',{id,name},true);if(r&&valid()&&d.open){form.elements.cat.innerHTML=categories(id);form.elements.cat.value=id;form.elements.newCat.value='';d.querySelector('[data-new-cat-box]').hidden=true;pageMsg('Категория добавлена.')}};
  form.addEventListener('invalid',ev=>{const box=ev.target.closest?.('[data-story-meta]');if(box)box.open=true},true);
  sync();
  function fields(status){
    if(uploading){pageMsg('Дождись окончания загрузки.');return null}
    if(!form.reportValidity())return null;
    const type=form.elements.type.value,body=type==='article'?rich.body():form.elements.videoBody.value;
    if(body===null||type==='article'&&(!body||body.length>12000)){pageMsg('Проверь структуру и размер статьи.');return null}
    let link=type==='video'?activeVideoLink().trim():'';
    if(link){const resolved=schema.resolve(link);if(!resolved){pageMsg('Проверь ссылку.');return null}link=resolved.href}
    if(type==='video'&&status==='published'&&!link){pageMsg('Загрузи видео или добавь ссылку.');return null}
    return {title:form.elements.title.value,cat:form.elements.cat.value,type,...(type==='article'?{author:form.elements.author.value}:{}),keywords:kbTagList(form.elements.keywords.value).join(', '),summary:form.elements.summary.value,body,link};
  }
  const submit=status=>{const o=fields(status);if(o)write('material_save',{...o,id:x?.id??uid(),status})};
  form.onsubmit=ev=>{ev.preventDefault();submit('published')};d.querySelector('[data-draft]').onclick=()=>submit('draft');
  d.querySelector('[data-preview]').onclick=()=>{const o=fields('draft');if(!o)return;previewController?.abort();previewController=new AbortController();const previewAccess=mediaAccess(x,previewController.signal);d.querySelector('.ref-preview')?.remove();const box=document.createElement('section');box.className=o.type==='article'?'ref-preview ref-story-document':'ref-card ref-preview';box.innerHTML='<small>Предпросмотр · не опубликовано</small><h2>'+e(o.title)+'</h2>'+(o.type==='article'?(o.author?'<p class="ref-byline">'+e(o.author)+'</p>':''):'<p>'+e(o.summary)+'</p>')+'<div data-preview-video></div><div data-preview-body></div>';if(o.type==='video'&&o.link)box.querySelector('[data-preview-video]').append(globalThis.ReferenceRich.player(o.link,null,previewAccess));renderBody(box.querySelector('[data-preview-body]'),o,previewAccess);form.append(box);box.scrollIntoView({block:'nearest'});};
 }
 function categoryEditor(x){if(!state.canManage)return;const d=modal(x?'Переименовать категорию':'Новая категория','<form class="ref-form"><label>Название<input name="name" required maxlength="40" value="'+e(x?.[1])+'"></label><button class="ref-button ref-primary">Сохранить</button></form>');d.querySelector('form').onsubmit=ev=>{ev.preventDefault();write(x?'category_rename':'category_add',{id:x?.[0]??'cat-'+uid(),name:ev.currentTarget.elements.name.value})}}
 const handler=ev=>{const b=ev.target.closest('button');if(!b||!state||!valid())return;const d=b.dataset;
  if(d.refView){if(d.refView==='admin'&&!state.canManage)return;view=d.refView;category='all';kind='all';query='';searchOriginal=false;render('[data-ref-view][aria-pressed="true"]')}
  else if(d.cat){category=d.cat;render('[data-cat][aria-pressed="true"]')}
  else if(d.kind){kind=d.kind;render('[data-kind][aria-pressed="true"]')}
  else if('clear'in d){query='';searchOriginal=false;render();get('#ref-query')?.focus()}
  else if('searchOriginal'in d){searchOriginal=!searchOriginal;renderCatalog();(get('[data-search-original]')||get('#ref-query'))?.focus({preventScroll:true})}
  else if(d.open)detail(state.items.find(x=>x.id===d.open))
  else if(d.fav){if(!published().some(x=>x.id===d.fav))return;fav=fav.includes(d.fav)?fav.filter(x=>x!==d.fav):[...fav,d.fav];saveLocal();if(get('dialog[open]')){b.textContent=fav.includes(d.fav)?'★ В избранном':'☆ В избранное';b.setAttribute('aria-pressed',String(fav.includes(d.fav)))}else render(view==='favorites'&&!fav.includes(d.fav)?'[data-ref-view="favorites"]':'[data-fav="'+CSS.escape(d.fav)+'"]')}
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

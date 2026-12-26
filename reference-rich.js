(() => {
'use strict';
const S=globalThis.ReferenceSchema;
const el=(tag,attrs={},children=[])=>{const x=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')x.className=v;else if(v!==null&&v!==undefined)x.setAttribute(k,String(v));}for(const c of children)x.append(typeof c==='string'?document.createTextNode(c):c);return x};
const btn=(label,title,action)=>{const b=el('button',{type:'button',class:'ref-button ref-rich-btn','aria-label':title,title},[label]);b.addEventListener('mousedown',e=>e.preventDefault());b.addEventListener('click',action);return b};
function fitVideoStage(stage,video){
 const apply=()=>{
   if(!stage.contains(video))return;
   const w=Number(video.videoWidth),h=Number(video.videoHeight);
   if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0){delete stage.dataset.refVideoRatio;stage.style.removeProperty('--ref-video-ratio');return}
   const ratio=w/h;if(!Number.isFinite(ratio)||ratio<=0)return;
   stage.dataset.refVideoRatio=String(ratio);stage.style.setProperty('--ref-video-ratio',String(ratio));
 };
 video.addEventListener('loadedmetadata',apply);video.addEventListener('resize',apply);apply();
 return ()=>{video.removeEventListener('loadedmetadata',apply);video.removeEventListener('resize',apply);delete stage.dataset.refVideoRatio;stage.style.removeProperty('--ref-video-ratio')};
}
function privateNode(m,kind,alt,access){
 const wrap=el('div',{class:'ref-embed'}),stage=el('div',{class:'ref-embed-stage'});
 const status=el('small',{class:'ref-rich-muted',role:'status'},['Закрытый файл · вход через SUPER PROдажник']);
 const action=btn(kind==='video'?'▶ Смотреть видео':'Открыть изображение',kind==='video'?'Смотреть видео':'Открыть изображение',async()=>{
   action.disabled=true;let prepared=null;
   try{
    if(!access||!globalThis.ReferencePrivateMedia)throw Error('Сначала сохрани материал как черновик.');
    const progress=p=>{status.textContent='Подготовка: '+Math.round(p*100)+'%'};
    if(kind==='video'&&globalThis.ReferenceStream){
     status.textContent='Подключение защищённого потока…';
     try{prepared=await globalThis.ReferenceStream.prepare(m.href,access,progress)}
     catch(e){if(e.code!=='worker_unavailable'&&e.message!=='Потоковое видео пока недоступно.')throw e;try{prepared=await globalThis.ReferencePrivateMedia.prepare(m.href,access,progress)}catch(fallback){if(e.code==='worker_unavailable')throw e;throw fallback}}
    }else prepared=await globalThis.ReferencePrivateMedia.prepare(m.href,access,progress);
    if(access.signal.aborted||!access.valid()||!stage.isConnected){prepared.revoke();return}
    if(!prepared.mime.startsWith(kind+'/')){prepared.revoke();throw Error('Неверный тип файла.')}
    const media=kind==='video'?el('video',{src:prepared.url,controls:'',playsinline:'',preload:'metadata',controlslist:'nodownload noremoteplayback',disablepictureinpicture:''}):el('img',{src:prepared.url,alt:alt||''});
    let timer=0,stopped=false,clearRatio=()=>{};
    const stop=()=>{if(stopped)return;stopped=true;clearInterval(timer);clearRatio();window.removeEventListener('storage',verify);document.removeEventListener('visibilitychange',verify);try{media.pause?.();media.removeAttribute('src');media.load?.();media.remove()}catch(_){}prepared.revoke()};
    const verify=()=>{if(access.signal.aborted||!access.valid()||!stage.isConnected)stop()};
    access.signal.addEventListener('abort',stop,{once:true});window.addEventListener('storage',verify);document.addEventListener('visibilitychange',verify);timer=setInterval(verify,1000);
    stage.replaceChildren(media);if(kind==='video')clearRatio=fitVideoStage(stage,media);status.textContent=prepared.stream?'Поток · доступно в рабочей сессии':'Доступно в рабочей сессии';
    if(kind==='video'){media.addEventListener('error',()=>{if(stopped)return;stop();stage.replaceChildren(action);action.disabled=false;status.textContent='Не удалось открыть видео. Повтори попытку.'},{once:true});media.play().catch(()=>{})}
   }catch(e){if(!access?.signal.aborted){status.textContent=e?.message||'Файл недоступен.';action.disabled=false}}
 });
 stage.append(el('span',{class:'ref-rich-provider'},['Закрытый файл']),action);wrap.append(stage,status);return wrap;
}
function player(url,caption,access){
 const m=S.resolve(url);if(!m)return el('p',{class:'ref-rich-muted'},['Видео недоступно']);
 if(m.provider==='Google Drive'){const node=privateNode(m,'video','',access);if(caption)node.append(el('small',{class:'ref-rich-muted'},[caption]));return node}
 const wrap=el('div',{class:'ref-embed'}),stage=el('div',{class:'ref-embed-stage'}),open=el('a',{class:'ref-button ref-rich-link',href:m.href,target:'_blank',rel:'noopener noreferrer'},['Открыть отдельно ↗']);
 const load=()=>{if(access&&(access.signal?.aborted||!access.valid()))return;stage.replaceChildren();if(m.kind==='iframe'){const f=el('iframe',{src:m.src,title:'Видео · '+m.provider,allow:'fullscreen; picture-in-picture; encrypted-media',allowfullscreen:'',loading:'lazy',referrerpolicy:'strict-origin-when-cross-origin'});stage.append(f);access?.signal?.addEventListener('abort',()=>{f.removeAttribute('src');f.remove()},{once:true})}
 else if(m.kind==='video'){const f=el('video',{src:m.src,controls:'',playsinline:'',preload:'metadata'});stage.append(f);const detach=fitVideoStage(stage,f);access?.signal?.addEventListener('abort',()=>{detach();f.pause();f.removeAttribute('src');f.load();f.remove()},{once:true})}
 else stage.append(el('p',{},['Этот сайт открывается отдельно.']))};
 stage.append(el('span',{class:'ref-rich-provider'},[m.provider+' · внешний источник']),btn('▶ Смотреть видео','Смотреть видео',load));wrap.append(stage,open,el('small',{class:'ref-rich-muted'},['Права доступа к внешнему видео определяет его владелец.']));if(caption)wrap.append(el('small',{class:'ref-rich-muted'},[caption]));return wrap;
}
function imageNode(src,alt,access){
 const m=S.resolve(src),isDrive=m?.provider==='Google Drive';
 if(isDrive)return privateNode(m,'image',alt,access);
 const block=el('div',{class:'ref-embed'});block.append(el('img',{src,alt:alt||'',loading:'lazy',referrerpolicy:'no-referrer'}));return block;
}
function renderNode(n,editable=false,access=null){
 if(typeof n==='string')return document.createTextNode(n);
 if(n.tag==='video'||n.tag==='img'){
  if(editable){const box=el('span',{class:'ref-rich-token',contenteditable:'false','data-ref-media':n.tag,'data-src':n.attrs.src,'data-alt':n.attrs.alt||''});box.append(el('span',{},[(n.tag==='video'?'▶ ':'▧ ')+(S.resolve(n.attrs.src)?.provider||'Изображение')]),el('small',{},[n.attrs.src]),btn('×','Удалить медиа',()=>{box.remove()}));return box;}
  return n.tag==='video'?player(n.attrs.src,null,access):imageNode(n.attrs.src,n.attrs.alt,access);
 }
 const tag=n.tag,attrs=tag==='a'?{href:n.attrs.href,rel:'noopener noreferrer',target:'_blank'}:{};
 return el(tag,attrs,(n.children||[]).map(x=>renderNode(x,editable,access)));
}
function render(container,nodes,{editable=false,access=null}={}){container.replaceChildren(...nodes.map(n=>renderNode(n,editable,access)));return container}
function oldDoc(body){const n=S.unpack(body);if(n)return n;return String(body||'').split('\n').filter(Boolean).map(t=>({tag:'p',children:[t]}))}
function readDOM(root){
 const fmt={'DIV':'p','H1':'h3','H2':'h4','H3':'h3','H4':'h4','P':'p','B':'b','STRONG':'b','I':'i','EM':'i','U':'u','S':'s','STRIKE':'s','CODE':'code','PRE':'pre','A':'a','BLOCKQUOTE':'blockquote','ASIDE':'aside','OL':'ol','UL':'ul','LI':'li','BR':'br','HR':'hr','FIGURE':'figure','FIGCAPTION':'figcaption'};
 const block=new Set(['p','h3','h4','blockquote','aside','ul','ol','pre','hr','figure','video','img']);
 function parse(node){
  if(node.nodeType===3)return [node.textContent];if(node.nodeType!==1)return [];
  if(node.matches('[data-ref-media]')){const t=node.dataset.refMedia,src=node.dataset.src;return t==='video'||t==='img'?[{tag:t,attrs:{src,...(t==='img'?{alt:node.dataset.alt||''}:{})}}]:[]}
  const tag=fmt[node.tagName];if(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','FORM','INPUT','BUTTON','SVG','MATH'].includes(node.tagName))return [];
  let children=Array.from(node.childNodes).flatMap(parse);
  if(!tag){if(node.tagName==='IMG'){const src=S.image(node.getAttribute('src'));return src?[{tag:'img',attrs:{src,alt:node.getAttribute('alt')||''}}]:[];}return children}
  if(tag==='a'){const href=S.cleanLink(node.getAttribute('href'));return href?[{tag,attrs:{href},children}]:children}
  if(tag==='br'||tag==='hr')return [{tag}];
  if(tag==='p'&&children.some(c=>typeof c!=='string'&&block.has(c.tag))){let out=[],row=[];for(const child of children){if(typeof child!=='string'&&block.has(child.tag)){if(row.length){out.push({tag:'p',children:row});row=[]}out.push(child)}else row.push(child)}if(row.length)out.push({tag:'p',children:row});return out}
  return [{tag,children}];
 }
 let out=[],inline=[];for(const n of Array.from(root.childNodes).flatMap(parse)){if(typeof n!=='string'&&block.has(n.tag)){if(inline.length){out.push({tag:'p',children:inline});inline=[]}out.push(n)}else inline.push(n)}if(inline.length)out.push({tag:'p',children:inline});
 return S.normalize(out);
}
function mount(host,{body='',upload=null,onChange=()=>{},signal}={}){
 host.classList.add('ref-rich');
 const toolbar=el('div',{class:'ref-rich-toolbar',role:'toolbar','aria-label':'Форматирование статьи'}),editor=el('div',{class:'ref-rich-edit',contenteditable:'true',role:'textbox','aria-multiline':'true','aria-label':'Текст статьи','data-placeholder':'Начни писать историю…'}),panel=el('div',{class:'ref-rich-insert ref-story-pop',hidden:'',role:'group','aria-label':'Вставка в статью'}),status=el('p',{class:'ref-rich-msg',role:'status'});
 const life=new AbortController(),conf={signal:life.signal};
 const stop=()=>life.abort();if(signal?.aborted)stop();else signal?.addEventListener('abort',stop,{once:true,signal:life.signal});
 const controls=el('div',{class:'ref-story-tools'}),menu=el('div',{class:'ref-story-plus-menu ref-story-pop',hidden:'',role:'group','aria-label':'Вставка блока'});
 let range=null,dismissed=null,pinned=false,insertBusy=false;
 const format=btn('Aa','Форматирование',()=>{if(insertBusy)return;const open=toolbar.hidden;save();if(!panel.hidden)closePanel();setMenu(false);pinned=open;dismissed=open?null:range?.cloneRange();if(!open)focus();follow();if(open)toolbar.querySelector('button')?.focus({preventScroll:true})});
 const plus=btn('＋','Добавить блок',()=>{if(insertBusy)return;save();if(!panel.hidden)closePanel();pinned=false;setMenu(menu.hidden);follow();if(!menu.hidden)menu.querySelector('button')?.focus({preventScroll:true});else focus()});
 controls.append(plus,format);toolbar.hidden=true;toolbar.classList.add('ref-story-pop');
 for(const b of [plus,format])b.setAttribute('aria-expanded','false');
 host.replaceChildren(controls,editor,toolbar,menu,panel,status);
 const save=()=>{const sel=getSelection(),next=sel?.rangeCount?sel.getRangeAt(0):null;if(next&&editor.contains(next.startContainer)&&editor.contains(next.endContainer)){range=next.cloneRange();return next}return null};
 function setMenu(show){menu.hidden=!show;plus.setAttribute('aria-expanded',String(show))}
 function place(node,anchor){
  if(node.hidden)return;
  const vp=window.visualViewport,d=host.closest('dialog')?.getBoundingClientRect();
  const left=Math.max(vp?.offsetLeft||0,d?.left||0)+8,top=Math.max(vp?.offsetTop||0,d?.top||0)+8;
  const right=Math.min((vp?.offsetLeft||0)+(vp?.width||window.innerWidth),d?.right||window.innerWidth)-8;
  const bottom=Math.min((vp?.offsetTop||0)+(vp?.height||window.innerHeight),d?.bottom||window.innerHeight)-8;
  node.style.setProperty('--ref-pop-width',Math.max(1,right-left)+'px');node.style.setProperty('--ref-pop-height',Math.max(44,bottom-top)+'px');
  const box=node.getBoundingClientRect(),gap=6;
  const x=Math.max(left,Math.min(anchor.left+(anchor.width-box.width)/2,right-box.width));
  const y=anchor.top-box.height-gap>=top?anchor.top-box.height-gap:Math.max(top,Math.min(anchor.bottom+gap,bottom-box.height));
  node.style.left=x+'px';node.style.top=y+'px';
 }
 function follow(){
  if(!host.isConnected)return;
  const live=save(),caret=range?.getBoundingClientRect(),origin=controls.getBoundingClientRect();
  const anchor=caret?.width||caret?.height?caret:origin;
  const active=document.activeElement,editorFocused=editor.contains(active)||editor===active;
  const d=host.closest('dialog')?.getBoundingClientRect();
  const visible=anchor.bottom>(d?.top??0)&&anchor.top<(d?.bottom??window.innerHeight);
  const same=live&&dismissed&&live.startContainer===dismissed.startContainer&&live.endContainer===dismissed.endContainer&&live.startOffset===dismissed.startOffset&&live.endOffset===dismissed.endOffset;
  if(live&&!same)dismissed=null;
  toolbar.hidden=!panel.hidden||!menu.hidden||!(pinned||toolbar.contains(active)||!!(live&&!same&&!live.collapsed&&editorFocused&&visible));
  format.setAttribute('aria-expanded',String(!toolbar.hidden));
  if(!toolbar.hidden)place(toolbar,pinned&&!visible?origin:anchor);
  if(!menu.hidden)place(menu,plus.getBoundingClientRect());
  if(!panel.hidden)place(panel,visible?anchor:origin);
 }
 document.addEventListener('selectionchange',follow,conf);
 document.addEventListener('scroll',follow,{capture:true,...conf});
 window.addEventListener('resize',follow,conf);
 window.visualViewport?.addEventListener('resize',follow,conf);
 window.visualViewport?.addEventListener('scroll',follow,conf);
 document.addEventListener('pointerdown',ev=>{if(controls.contains(ev.target)||toolbar.contains(ev.target)||menu.contains(ev.target)||panel.contains(ev.target))return;pinned=false;setMenu(false);follow()},conf);
 host.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'&&(!panel.hidden||!menu.hidden||!toolbar.hidden)){
   ev.preventDefault();ev.stopPropagation();if(!panel.hidden&&!insertBusy)closePanel();setMenu(false);pinned=false;
   dismissed=range?.cloneRange();toolbar.hidden=true;format.setAttribute('aria-expanded','false');focus();return;
  }
  if(!toolbar.contains(ev.target)||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(ev.key))return;
  const buttons=[...toolbar.querySelectorAll('button:not(:disabled)')],i=buttons.indexOf(ev.target);
  if(i<0)return;ev.preventDefault();const ix=ev.key==='Home'?0:ev.key==='End'?buttons.length-1:(i+(['ArrowRight','ArrowDown'].includes(ev.key)?1:buttons.length-1))%buttons.length;buttons[ix].focus();
 },conf);
 const focus=()=>{editor.focus({preventScroll:true});if(range&&editor.contains(range.commonAncestorContainer)){const sel=getSelection();sel.removeAllRanges();sel.addRange(range)}};
 const changed=()=>{save();editor.dataset.empty=String(!editor.textContent.trim()&&!editor.querySelector('[data-ref-media],img,hr'));onChange();status.textContent='';follow()};
 const cmd=(name,value)=>()=>{focus();try{document.execCommand('styleWithCSS',false,false)}catch(_){}document.execCommand(name,false,value||null);changed()};
 for(const [label,title,command,value] of [['B','Полужирный','bold'],['I','Курсив','italic'],['U','Подчеркнуть','underline'],['S̶','Зачеркнуть','strikeThrough'],['H1','Заголовок','formatBlock','h3'],['H2','Подзаголовок','formatBlock','h4'],['“','Цитата','formatBlock','blockquote'],['•','Маркированный список','insertUnorderedList'],['1.','Нумерованный список','insertOrderedList'],['〈/〉','Код','formatBlock','pre']])toolbar.append(btn(label,title,cmd(command,value)));
 const addButton=(label,title,fn)=>toolbar.append(btn(label,title,fn));
 function insertNode(n){focus();const node=renderNode(n,true),selection=getSelection();let cur=selection?.anchorNode;if(cur?.nodeType===3)cur=cur.parentNode;while(cur&&cur.parentNode!==editor&&cur!==editor)cur=cur.parentNode;if(!cur||cur===editor)editor.append(node);else cur.after(node);const p=el('p',{},[el('br')]);node.after(p);const r=document.createRange();r.setStart(p,0);r.collapse(true);selection?.removeAllRanges();selection?.addRange(r);range=r;changed()}
 function closePanel(){if(insertBusy)return;panel.hidden=true;panel.replaceChildren();focus();follow()}
 function openPanel(kind){
  save();pinned=false;setMenu(false);panel.hidden=false;panel.replaceChildren(el('strong',{},[kind==='link'?'Добавить ссылку':kind==='img'?'Добавить изображение':'Добавить видео']));
  const url=el('input',{type:'text',inputmode:'url',placeholder:'https://…','aria-label':'Ссылка'}),caption=el('input',{type:'text',placeholder:'Подпись (необязательно)','aria-label':'Подпись'}),error=el('p',{role:'status',class:'ref-rich-msg'}),row=el('div',{class:'ref-rich-insert-actions'});
  const apply=(raw)=>{
   if(kind==='link'){const href=S.cleanLink(raw);if(!href){error.textContent='Нужна корректная HTTPS-ссылка.';return;}focus();if(getSelection()?.isCollapsed){const a=el('a',{href},[href]);document.execCommand('insertHTML',false,a.outerHTML)}else document.execCommand('createLink',false,href);closePanel();changed();return}
   const value=kind==='img'?S.image(raw):S.resolve(raw)?.kind!=='external'&&S.resolve(raw)?.href;
   if(!value){error.textContent=kind==='video'?'Этот адрес нельзя встроить. Добавь его как обычную ссылку.':'Выбери изображение JPEG, PNG, GIF, WebP или закрытую ссылку Drive.';return}
   const media={tag:kind,attrs:{src:value,...(kind==='img'?{alt:caption.value}: {})}};
   const block=caption.value.trim()?{tag:'figure',children:[media,{tag:'figcaption',children:[caption.value.trim()]}]}:media;
   insertNode(block);closePanel()
  };
  row.append(btn('Вставить','Вставить ссылку или медиа',()=>{if(!insertBusy)apply(url.value)}),btn('Отмена','Отменить вставку',closePanel));panel.append(url);
  if(kind!=='link'){panel.append(caption);if(upload){const file=el('input',{type:'file',accept:kind==='img'?'image/png,image/jpeg,image/gif,image/webp':'video/mp4,video/webm,video/quicktime','aria-label':kind==='img'?'Загрузить изображение':'Загрузить видео'});file.addEventListener('change',async()=>{if(!file.files[0]||insertBusy)return;file.disabled=true;insertBusy=true;try{const link=await upload(file.files[0],p=>{error.textContent='Загрузка '+Math.round(p*100)+'%'});insertBusy=false;if(!life.signal.aborted&&panel.contains(file)){if(link)apply(link);else error.textContent='Загрузка не подтверждена.'}}catch(e){if(!life.signal.aborted)error.textContent=e?.message||'Не удалось загрузить файл.'}finally{insertBusy=false;file.disabled=false}});panel.append(file)}}
  panel.append(row,error);const insertOnEnter=ev=>{if(ev.key==='Enter'){ev.preventDefault();if(!insertBusy)apply(url.value)}};url.addEventListener('keydown',insertOnEnter);caption.addEventListener('keydown',insertOnEnter);follow();url.focus();follow();
 }
 addButton('◂','Выноска',()=>{save();const selected=getSelection()?.toString()||'Выноска';insertNode({tag:'aside',children:[selected]})});addButton('🔗','Добавить ссылку',()=>openPanel('link'));menu.append(btn('▧ Изображение','Добавить изображение',()=>openPanel('img')),btn('▶ Видео','Встроить видео',()=>openPanel('video')),btn('— Разделитель','Разделитель',()=>{setMenu(false);insertNode({tag:'hr'})}));addButton('↶','Отменить',cmd('undo'));addButton('↷','Повторить',cmd('redo'));
 const initial=oldDoc(body);render(editor,initial.length?initial:[{tag:'p',children:[{tag:'br'}]}],{editable:true});editor.dataset.empty=String(!editor.textContent.trim()&&!editor.querySelector('[data-ref-media],img,hr'));editor.addEventListener('input',changed,conf);editor.addEventListener('focus',follow,conf);
 editor.addEventListener('paste',ev=>{ev.preventDefault();const html=ev.clipboardData?.getData('text/html');if(html){const doc=new DOMParser().parseFromString(html,'text/html'),safe=readDOM(doc.body);if(safe){const tmp=el('div');render(tmp,safe,{editable:true});document.execCommand('insertHTML',false,tmp.innerHTML);changed();return}}document.execCommand('insertText',false,ev.clipboardData?.getData('text/plain')||'');changed()});
 return {body:()=>{const nodes=readDOM(editor);return nodes?S.pack(nodes):null},nodes:()=>readDOM(editor),preview(target){const nodes=readDOM(editor);if(!nodes){status.textContent='Проверь форматирование и объём статьи';return false;}target.classList.add('ref-article');render(target,nodes);return true},destroy(){stop();host.replaceChildren()}};
}
globalThis.ReferenceRich={mount,render,readDOM,oldDoc,player};
})();

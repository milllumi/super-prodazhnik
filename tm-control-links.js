/* TM table-source cards. Uses the existing authorized links_get/links_set actions. */
(() => {
  'use strict';
  const states=new WeakMap();
  const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
  const rows=r=>Array.isArray(r?.links)?r.links.filter(x=>x&&Number.isSafeInteger(x.row)&&x.row>0).map(x=>({
    row:x.row,name:String(x.name??''),value:String(x.value??'')
  })):[];
  const stateOf=r=>r?.error==='auth'||r?.error==='forbidden'?'Доступ к источникам недоступен.':r?.error?'Не удалось загрузить список источников.':'';
  function view(list) {
    return `<header class="tcl-title"><div class="eyebrow">Рабочее место ТМ · Контроль</div><h2>Ссылки</h2><p>Таблицы, из которых сайт получает данные.</p></header>
      <p class="tcl-notice"><b>Изменения применяются для всех пользователей.</b> Метка «Указана» означает, что значение сохранено, а не что таблица проверена.</p>
      ${list.length?`<div class="tcl-grid">${list.map(l=>{
        const set=!!l.value.trim();
        return `<section class="card tcl-card"><header><span class="tcl-icon" aria-hidden="true">▤</span><h3>${esc(l.name)}</h3><span class="tcl-pill ${set?'':'missing'}">${set?'Указана':'Не указана'}</span></header>
          <div class="tcl-value">${set?esc(l.value):'Нет сохранённого значения'}</div><footer><button type="button" class="tcl-btn" data-tcl-edit="${l.row}">${set?'Изменить':'Добавить ссылку'}</button></footer></section>`;
      }).join('')}</div>`:'<div class="card empty">Источники не найдены.</div>'}
      <p class="tcl-message" role="status" aria-live="polite"></p>`;
  }
  function isCurrent(root,s){return states.get(root)===s && s.valid();}
  function notify(root,text){
    const node=root.querySelector('.tcl-message');
    if(node)node.textContent=text;
  }
  function paint(root,s,msg=''){
    if(!isCurrent(root,s))return;
    if(s.dialog?.open)s.dialog.close();
    root.innerHTML=view(s.list);
    if(msg)notify(root,msg);
    root.querySelectorAll('[data-tcl-edit]').forEach(b=>b.onclick=()=>{
      const item=s.list.find(l=>l.row===Number(b.dataset.tclEdit));
      if(item&&isCurrent(root,s))edit(root,s,item,b);
    });
  }
  function edit(root,s,item,trigger){
    if(s.dialog?.open || s.busy)return;
    const d=document.createElement('dialog');
    s.dialog=d;
    d.className='tcl-dialog';
    d.setAttribute('aria-labelledby','tcl-dialog-title');
    const chosen=item.value.trim();
    d.innerHTML=`<form><h3 id="tcl-dialog-title">${esc(item.name)}</h3>
      <p>Замена источника повлияет на всех пользователей сайта.</p>
      <label>Ссылка на таблицу или ID<input type="text" name="value" value="${esc(item.value)}" maxlength="500" spellcheck="false" autocomplete="off"></label>
      <small>Чтобы убрать ссылку у источника, очистите поле и подтвердите сохранение.</small>
      <p class="tcl-form-feedback" role="status" aria-live="polite"></p>
      <footer><button type="button" class="tcl-btn" data-tcl-cancel>Отмена</button><button type="submit" class="tcl-btn primary" data-tcl-save disabled>Подтвердить замену</button></footer></form>`;
    root.append(d);
    const form=d.querySelector('form'), input=form.elements.namedItem('value'), cancel=d.querySelector('[data-tcl-cancel]'), save=d.querySelector('[data-tcl-save]'), feedback=d.querySelector('.tcl-form-feedback');
    const update=()=>{
      const v=input.value.trim();
      save.disabled=s.busy||v===chosen||v.length>500||/^[=+@-]/.test(v);
      save.textContent=v?'Подтвердить сохранение':'Подтвердить удаление ссылки';
    };
    input.addEventListener('input',()=>{
      feedback.textContent=/^[=+@-]/.test(input.value.trim())?'Формулы не допускаются. Введите ссылку или ID.':'';
      update();
    });
    cancel.onclick=()=>d.close();
    d.addEventListener('cancel',e=>{ if(s.busy)e.preventDefault(); });
    d.addEventListener('close',()=>{d.remove();if(s.dialog===d)s.dialog=null;if(isCurrent(root,s)&&trigger.isConnected)trigger.focus({preventScroll:true});});
    form.onsubmit=async e=>{
      e.preventDefault();
      const value=input.value.trim();
      if(!isCurrent(root,s)||s.busy||save.disabled||value===chosen||value.length>500||/^[=+@-]/.test(value))return;
      s.busy=true; input.disabled=true;cancel.disabled=true;update();feedback.textContent='Сверяем сохранённое значение…';
      try{
        const before=await s.request({action:'links_get'});
        if(!isCurrent(root,s))return;
        if(!before||before.error||!Array.isArray(before.links)){
          feedback.textContent=stateOf(before)||'Не удалось проверить сохранённое значение. Попробуйте ещё раз.';
          return;
        }
        const fresh=rows(before), latest=fresh.find(l=>l.row===item.row);
        if(!latest||latest.name!==item.name||latest.value!==item.value){
          s.list=fresh;
          paint(root,s,'Список источников изменился. Проверьте текущее значение и откройте нужную карточку снова.');
          return;
        }
        feedback.textContent='Сохраняем…';
        const r=await s.request({action:'links_set',row:item.row,value});
        if(!isCurrent(root,s))return;
        if(!r?.ok){
          feedback.textContent=r?.error==='bad_value'?'Сервер не принял значение. Проверьте ссылку или ID.':stateOf(r)||'Не удалось сохранить. Попробуйте ещё раз.';
          return;
        }
        s.list=fresh.map(x=>x.row===item.row?{...x,value}:x);
        paint(root,s,'Сохранено: '+item.name);
        root.querySelector(`[data-tcl-edit="${item.row}"]`)?.focus({preventScroll:true});
        s.onSaved?.();
      }catch(_){
        if(isCurrent(root,s))feedback.textContent='Нет связи. Проверьте текущее значение перед повтором.';
      }finally{
        s.busy=false;
        if(d.isConnected){input.disabled=false;cancel.disabled=false;update();}
      }
    };
    update();
    d.showModal();
  }
  async function mount(root, options){
    states.get(root)?.dialog?.close();
    const s={...options,list:[],dialog:null,busy:false};
    states.set(root,s);
    if(!s.valid())return;
    root.innerHTML=(globalThis.SiteBootLoader?.wait?.('links','Загружаем источники…') ?? '<div class="card empty" role="status">Загружаем источники…</div>');
    try{
      const r=await s.request({action:'links_get'});
      if(!isCurrent(root,s))return;
      if(r?.error||!Array.isArray(r?.links)){
        root.innerHTML='<div class="card empty" role="status">'+esc(stateOf(r)||'Не удалось загрузить список источников.')+'</div>';
        return;
      }
      s.list=rows(r);paint(root,s);
    }catch(_){
      if(isCurrent(root,s))root.innerHTML='<div class="card empty" role="status">Нет связи. Откройте раздел ещё раз.</div>';
    }
  }
  function dismiss(root){if(!root)return;const s=states.get(root);states.delete(root);s?.dialog?.close();root.replaceChildren();}
  window.TMControlLinks=Object.freeze({mount,dismiss});
})();

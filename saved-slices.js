/* Срезы — только параметры отображения, не источники данных и не права. */
(function(root,factory){
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.SavedSlices=api;
})(typeof globalThis==='undefined'?this:globalThis,function(){
  'use strict';
  const base=(kind)=>kind==='vmr'?{period:'all',quality:'all',src:'all',y:'all',m:'all',w:'all',tt:[],fio:'all',tm:'all',sc:'all'}:{period:'all',receiptStatus:'all'};
  const allowed={
    vmr:{period:['all','today','7d','30d'],quality:['all','low','pass'],src:['all','manual','official']},
    receipts:{period:['all','today','7d','30d'],receiptStatus:['all','pending','review','confirmed']}
  };
  const presets={
    vmr:[{label:'7 дней · ВМР ниже 80%',state:{period:'7d',quality:'low'}},{label:'Ручные замеры · 30 дней',state:{period:'30d',src:'manual'}}],
    receipts:[{label:'Только телефон · сегодня',state:{period:'today'}},{label:'Ждут комментария · 7 дней',state:{period:'7d',receiptStatus:'pending'}}]
  };
  const dateRules={y:/^\d{4}$/,m:/^(?:\d{4}|unknown)-(?:0[1-9]|1[0-2])$/,w:/^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/};
  function valid(kind,s={},local=false){
    if (!Object.hasOwn(allowed,kind)) return null;
    const out=base(kind);
    for(const [k,opts] of Object.entries(allowed[kind])) if(opts.includes(s?.[k]))out[k]=s[k];
    if(kind==='vmr'){
      for(const [k,re] of Object.entries(dateRules)) if (typeof s?.[k]==='string' && re.test(s[k]))out[k]=s[k];
      if (local) {
        for(const k of ['fio','tm','sc'])if(typeof s?.[k]==='string'&&s[k].length<=180)out[k]=s[k];
        if(Array.isArray(s?.tt))out.tt=[...new Set(s.tt.filter(v=>typeof v==='string'&&v.length>0&&v.length<=180))].slice(0,100);
      }
    }
    return out;
  }
  function hash(kind,state){
    const val=valid(kind,state);
    if(!val) return '';
    const p=new URLSearchParams({slice:kind});
    for(const [k,v] of Object.entries(val)) if(typeof v==='string'&&v!=='all')p.set(k,v);
    return '#'+p;
  }
  function parse(fragment){
    if(typeof fragment!=='string'||fragment.length>1200||!fragment.startsWith('#slice='))return null;
    const p=new URLSearchParams(fragment.slice(1)),kind=p.get('slice'),state=valid(kind,Object.fromEntries(p));
    if(!state||p.getAll('slice').length!==1)return null;
    return {kind,state};
  }
  function url(current,kind,state){
    const u=new URL(current);
    // Old query strings can contain record deep-links. Share only the site path and this slice.
    u.search='';u.hash=hash(kind,state);
    return u.href;
  }
  function key(kind,account){
    return 'saved-slices:v1:'+kind+':'+encodeURIComponent(String(account||'').trim().toLowerCase());
  }
  function load(storage,kind,account){
    try{
      const data=JSON.parse(storage.getItem(key(kind,account))||'[]');
      return Array.isArray(data)?data.filter(v=>typeof v?.label==='string'&&v.label.length<=55&&v.state).slice(0,12).map(v=>({label:v.label,state:valid(kind,v.state,true)})):[];
    }catch(_){return [];}
  }
  function save(storage,kind,account,list){
    try{storage.setItem(key(kind,account),JSON.stringify(list.slice(0,12)));return true;}catch(_){return false;}
  }
  // Salons use Moscow time. A "last 7 days" slice includes today and six preceding dates.
  function today(now=new Date()){
    const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
    const get=k=>p.find(x=>x.type===k).value;
    return get('year')+'-'+get('month')+'-'+get('day');
  }
  function inPeriod(iso,period,end=today()){
    if(!period||period==='all')return true;
    if(typeof iso!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(iso)||iso>end)return false;
    const days=({today:1,'7d':7,'30d':30})[period];
    if(!days)return true;
    const first=new Date(Date.parse(end+'T00:00:00Z')-(days-1)*86400000).toISOString().slice(0,10);
    return iso>=first;
  }
  function addUI(el,kind,options){
    if(!el||!presets[kind]) return;
    let list=load(options.storage,kind,options.account), open=false;
    const draw=()=>{
      el.replaceChildren();
      const det=document.createElement('details');det.className='slices-panel';det.open=open;
      det.addEventListener('toggle',()=>{if(det.isConnected)open=det.open;});
      const make=(tag,label,parent=det)=>{const x=document.createElement(tag);x.textContent=label;parent.appendChild(x);return x;};
      make('summary','Сохранённые срезы');
      const grid=make('div',''); grid.className='slices-grid';
      const btn=(text,handler,parent=grid)=>{const b=make('button',text,parent);b.type='button';b.className='chipb';b.onclick=handler;return b;};
      const doApply=state=>options.apply(valid(kind,state,true));
      for(const p of presets[kind])btn(p.label,()=>doApply(p.state));
      for(const [i,p] of list.entries()){
        const row=make('div','',grid);row.className='slices-row';
        btn(p.label,()=>doApply(p.state),row);
        const del=btn('Удалить',()=>{
          const next=list.filter((_,idx)=>idx!==i);
          if(save(options.storage,kind,options.account,next)){list=next;open=true;draw();el.querySelector('summary')?.focus();}
          else status.textContent='Не удалось удалить срез.';
        },row);del.setAttribute('aria-label','Удалить срез «'+p.label+'»');
      }
      const form=make('form','');form.className='slices-row slices-form';
      const field=make('input','',form);field.placeholder='Название среза';field.maxLength=55;field.required=true;field.setAttribute('aria-label','Название среза');
      const submit=btn('Сохранить текущий',()=>{},form);submit.type='submit';
      form.onsubmit=e=>{
        e.preventDefault();
        const label=field.value.trim();if(!label){status.textContent='Введите название среза.';return;}
        const next=[{label,state:valid(kind,options.get(),true)},...list.filter(i=>i.label!==label)].slice(0,12);
        if(save(options.storage,kind,options.account,next)){list=next;open=true;draw();el.querySelector('summary')?.focus();}
        else status.textContent='Хранилище недоступно. Срез не сохранён.';
      };
      const copy=btn('Скопировать ссылку',async()=>{
        const value=url(location.href,kind,options.get());
        try{await navigator.clipboard.writeText(value);status.textContent='Ссылка скопирована.';}
        catch(_){share.value=value;share.hidden=false;share.focus();share.select();}
      },det);
      copy.dataset.copySlice='';
      const share=make('input','');share.readOnly=true;share.hidden=true;share.setAttribute('aria-label','Ссылка на срез');
      if(kind==='vmr')make('small','Ссылка передаёт период, источник и порог. Выбор сотрудника, ТМ, сценария и салона остаётся на устройстве.');
      const status=make('small','');status.setAttribute('role','status');
      el.appendChild(det);
    };
    draw();
  }
  return {valid,hash,parse,url,load,save,today,inPeriod,addUI};
});

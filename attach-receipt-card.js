/* Local receipt-card filters and joins. Never infer comment permission from the analytics labels. */
(() => {
  'use strict';
  const iso=d=>{
    const m=/^(\d{2})\.(\d{2})\.(\d{4})/.exec(String(d??''));
    if(!m)return '';
    const s=m[3]+'-'+m[2]+'-'+m[1], n=Date.parse(s+'T00:00:00Z');
    return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?s:'';
  };
  function week(d){
    const s=iso(d);
    if(!s)return '';
    const day=new Date(s+'T00:00:00Z');
    day.setUTCDate(day.getUTCDate()-(day.getUTCDay()+6)%7);
    return day.toISOString().slice(0,10);
  }
  function weekLabel(start){
    const end=new Date(start+'T00:00:00Z');
    end.setUTCDate(end.getUTCDate()+6);
    const label=z=>z.slice(8,10)+'.'+z.slice(5,7);
    const e=end.toISOString().slice(0,10);
    return label(start)+'–'+label(e)+(start.slice(0,4)!==e.slice(0,4)?' '+e.slice(0,4):'');
  }
  const managerName=c=>String(c?.m??'').trim();
  const managerKey=c=>{
    const v=managerName(c);
    return v?'name:'+v.toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/\s+/gu,' '):'unassigned';
  };
  function weeks(rows){return [...new Set(rows.map(c=>week(c.d)).filter(Boolean))].sort().reverse();}
  function managers(rows){
    const by=new Map();
    for(const c of rows){const key=managerKey(c);if(!by.has(key))by.set(key,managerName(c)||'Без привязки');}
    return [...by].sort(([a,x],[b,y])=>a==='unassigned'?1:b==='unassigned'?-1:x.localeCompare(y,'ru'));
  }
  function pick(rows,w,m,hasManagers){
    return rows.filter(c=>(!w||week(c.d)===w)&&(!hasManagers||!m||managerKey(c)===m));
  }
  const key=c=>JSON.stringify([c.c,c.s,c.d]);
  const normalized=c=>JSON.stringify([c.c,String(c.s??'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/gu,' '),iso(c.d)||c.d]);
  // Use the canonical server task ID. A duplicate fallback key is intentionally ambiguous.
  function taskIndex(tasks){
    const exact=new Map(),alternate=new Map();
    for(const t of tasks||[]){
      if(!t||typeof t.id!=='string'||!t.id||!t.c||!t.s||!t.d)continue;
      exact.set(key(t),t);const k=normalized(t);
      alternate.set(k,alternate.has(k)?null:t);
    }
    return {get:c=>exact.get(key(c))||alternate.get(normalized(c))||null};
  }
  window.AttachReceiptCard=Object.freeze({iso,week,weekLabel,weeks,managers,pick,managerKey,taskIndex});
})();

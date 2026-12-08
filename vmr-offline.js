/* One manual VMR draft per tab/account. No token, PIN, or unrelated report data. */
(function (root) {
  'use strict';
  const KEY = 'super-prodazhnik:vmr-draft:v1';
  const TTL = 7 * 86400000;
  const validId = id => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
  const fields = p => ({
    date: String(p.date || ''), tt: String(p.tt || '').slice(0, 400),
    scen: String(p.scen || '').slice(0, 200), fio: String(p.fio || '').slice(0, 400),
    act: String(p.act || '').slice(0, 1000), comment: String(p.comment || '').slice(0, 1000),
    answers: Object.fromEntries(Object.entries(p.answers || {}).filter(([k,v])=>/^\d{1,2}(?:\.\d)?$/.test(k) && (v===1 || v===0 || v===null))),
    img: typeof p.img === 'string' && p.img.length<=45000 && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(p.img) ? p.img : ''
  });
  const cleanContext = ctx => ({ tm: !!ctx.tm, ...(ctx.crossSalon ? {crossSalon: true} : {}), salons: (Array.isArray(ctx.salons) ? ctx.salons : []).map(x=>String(x).slice(0,400)).filter(Boolean).slice(0,200) });
  function make(storage, clock = Date.now, crypto = root.crypto) {
    let memory = null, active = null, durable = true;
    const write = r => {
      memory = r;
      try {
        if (r) storage().setItem(KEY, JSON.stringify(r));
        else storage().removeItem(KEY);
        durable = true; return true;
      } catch (_) {
        // Remove a stale on-disk copy when a newer, larger edit could not be saved.
        try { storage().removeItem(KEY); } catch (_) {}
        durable = false; return false;
      }
    };
    const get = scope => {
      let r = memory;
      if (!r) {
        try { r = JSON.parse(storage().getItem(KEY) || 'null'); } catch (_) {}
      }
      if (!r) return null;
      if (!scope || scope!==r.scope) return null;
      if (!Number.isFinite(r.at) || clock()-r.at>=TTL ||
          !['draft','pending'].includes(r.state) || !r.payload || !r.context ||
          !/^\d{2}\.\d{2}\.\d{4}$/.test(r.payload.date) || (r.state==='pending' && !validId(r.id))) {
        write(null); return null;
      }
      return {scope:r.scope,at:r.at,state:r.state,id:r.id,durable,context:cleanContext(r.context),payload:fields(r.payload)};
    };
    function draft(scope, payload, context) {
      if (!scope || get(scope)?.state==='pending') return false;
      return write({scope, at:clock(), state:'draft', context:cleanContext(context), payload:fields(payload)});
    }
    function queue(scope, payload, context) {
      if (!scope) return null;
      const current = get(scope);
      if (current?.state==='pending') return current;
      if (!crypto || typeof crypto.getRandomValues!=='function') return null;
      const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('');
      return {scope, at:clock(), state:'pending', id, context:cleanContext(context), payload:fields(payload), durable:write({scope, at:clock(), state:'pending', id, context:cleanContext(context), payload:fields(payload)})};
    }
    function send(scope, transport) {
      const current = get(scope);
      if (!current || current.state!=='pending') return Promise.resolve({kind:'idle'});
      if (active && active.scope===scope && active.id===current.id) return active.promise;
      const keep = () => get(scope)?.id===current.id;
      const p = Promise.resolve().then(()=>transport({...current.payload,requestId:current.id})).then(r=>{
        if (!keep()) return {kind:'idle'};
        if (r?.ok) { write(null); return {kind:'accepted',r}; }
        if (r?.error==='auth') return {kind:'auth'};
        if (['bad_comment','bad_image','bad_target','forbidden','bad_date','bad_value','bad_request'].includes(r?.error)) {
          const durable=write({...current, id:undefined, state:'draft'});
          return {kind:'rejected',error:r.error,durable};
        }
        return {kind:'waiting'};
      }, ()=>keep() ? {kind:'waiting'} : {kind:'idle'}).finally(()=>{
        if (active?.promise===p) active=null;
      });
      active={scope,id:current.id,promise:p};
      return p;
    }
    return {get,draft,queue,send,clear:()=>write(null),sending:scope=>active?.scope===scope};
  }
  const api = {make};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.VmrOffline=api;
})(globalThis);

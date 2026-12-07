(function () {
  'use strict';
  const sections = [['reports','Отчёты'],['dl','Сотрудники ДЛ'],['dayplan','План на день'],['dayres','Итоги дня'],['cards','Карточки'],['analytics','Аналитика'],['vmr','ВМР']];
  const terms = [[1,'1 день'],[3,'3 дня'],[7,'7 дней'],[14,'14 дней'],[30,'30 дней'],[0,'До даты']];
  const dayMs = 864e5, zone = 'Europe/Moscow';
  let snapshot = null, view = 'active';
  const accessSession = () => {
    if (typeof tmControlSession !== 'function') return null;
    const s = tmControlSession('access');
    return s?.token && s.valid() ? s : null;
  };
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  function isoDay(time) {
    const p = new Intl.DateTimeFormat('ru-RU',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(time));
    const get = k => p.find(x=>x.type===k).value;
    return get('year')+'-'+get('month')+'-'+get('day');
  }
  function fmt(time) {
    const d = new Date(time);
    return time && Number.isFinite(+d) ? d.toLocaleString('ru-RU',{timeZone:zone,day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})+' МСК' : 'время не указано';
  }
  const endOf = date => Date.parse(date+'T23:59:59+03:00');
  const latest = now => {
    const candidate = isoDay(now + 120*dayMs);
    return endOf(candidate) <= now + 120*dayMs ? candidate : isoDay(now + 119*dayMs);
  };
  const labelsFor = ids => sections.filter(([id])=>ids.includes(id)).map(([,label])=>label);
  const labelsList = ids => labelsFor(ids).map(label=>'<li>'+esc(label)+'</li>').join('');
  const scopesOf = ids => {
    const network = labelsFor(ids.filter(id=>id!=='vmr'));
    return [network.length && ('По всей сети: '+network.join(', ')+'.'), ids.includes('vmr') && 'ВМР: только закреплённые за сотрудником салоны.'].filter(Boolean).join(' ');
  };
  const row = (g,i) => {
    const status = g.active === true ? 'Действует' : g.revoked === true ? 'Отозван' : 'Истёк';
    const datePrefix = g.active === true ? 'До ' : g.revoked === true ? 'Отозван ' : 'Истёк ';
    const secs = Array.isArray(g.sections) ? labelsList(g.sections) : '';
    return '<li class="grc-row"><div class="grc-row-main"><div class="grc-row-person"><strong>'+esc(g.name)+'</strong><span class="grc-pill">'+esc(g.role)+'</span></div><p class="grc-sub">'+datePrefix+esc(fmt(g.until))+' · выдал '+esc(g.by||'—')+'</p>'+
      (secs?'<ul class="grc-tags" aria-label="Открытые разделы">'+secs+'</ul>':'<p class="grc-sub">Разделы не указаны</p>')+
      '</div><div class="grc-row-actions"><span class="grc-pill'+(g.active===true?' grc-active':'')+'">'+status+'</span>'+
      (g.active===true && g.key?'<button class="grc-button" type="button" data-grrev="'+esc(g.key)+'" data-gr-index="'+i+'" aria-label="Отозвать доступ: '+esc(g.name)+'">Отозвать</button>':'')+'</div></li>';
  };
  function renderRows(grants, tab) {
    const rows = grants.map((g,i)=>[g,i]).filter(([g])=>(g.active===true)===(tab==='active')).map(([g,i])=>row(g,i));
    return rows.length ? rows.join('') : '<li class="grc-helper">'+(tab==='active'?'Действующих временных доступов нет.':'В истории пока нет записей.')+'</li>';
  }
  const heading = '<header class="grc-header"><p class="grc-eyebrow">Рабочее место ТМ · Контроль</p><h1>Доступы</h1><p class="grc-sub">Выдача и отзыв временного доступа к разделам сайта.</p></header>';
  function pane(r) {
    const access = accessSession();
    if (!access) { snapshot = null; view = 'active'; return '<div class="card empty">Раздел доступен только ТМ.</div>'; }
    if (!snapshot || snapshot.id!==access.id) view = 'active';
    snapshot = null;
    if (!r || r.error || !Array.isArray(r.grants) || !Array.isArray(r.people)) {
      if (r?.error==='forbidden') return '<div class="card empty">Раздел доступен только ТМ.</div>';
      if (r?.error==='auth') return '<div class="card empty">Сессия истекла. Войдите снова.</div>';
      return heading+'<div class="card empty grc-error">Не удалось загрузить доступы. <button class="grc-button" type="button" data-gr-refresh>Обновить</button></div>';
    }
    const people = r.people.filter(p=>p && ['РТТ','УТТ'].includes(p.role) && typeof p.key==='string' && p.key);
    const grants = r.grants.filter(g=>g && typeof g === 'object');
    const serverTime=Date.parse(r.now), offset=Number.isFinite(serverTime)?serverTime-Date.now():0;
    snapshot = {people,grants,id:access.id,now:()=>Date.now()+offset};
    const now = snapshot.now(), acts = grants.filter(g=>g.active===true).length;
    return heading+'<div class="grc-grid">'+
      '<section class="card grc-card" aria-labelledby="grcListTitle"><h2 id="grcListTitle">Временные доступы</h2><p class="grc-sub">Сотрудник, срок и разделы видны в одной строке.</p>'+
      '<div class="grc-list-tools"><div class="grc-seg" role="group" aria-label="Статус доступа"><button type="button" data-gr-view="active" aria-pressed="'+(view==='active')+'">Действующие · '+acts+'</button>'+
      '<button type="button" data-gr-view="history" aria-pressed="'+(view==='history')+'">История · '+(grants.length-acts)+'</button></div><button class="grc-button" type="button" data-gr-refresh>Обновить список</button></div>'+
      '<ul class="grc-list" id="grcList" aria-label="Временные доступы">'+renderRows(grants,view)+'</ul></section>'+
      '<section class="card grc-card" aria-labelledby="grcIssueTitle"><h2 id="grcIssueTitle">Выдать доступ</h2><p class="grc-sub">Только для РТТ и УТТ</p>'+
      '<form class="grc-form" id="grcForm"><label for="grWho">Сотрудник</label><select required class="grc-field" id="grWho"><option value="">Выберите сотрудника</option>'+
      people.map(p=>'<option value="'+esc(p.key)+'">'+esc(p.name)+' · '+esc(p.role)+'</option>').join('')+'</select>'+
      '<div class="grc-term"><span>Срок доступа</span><div class="grc-seg" role="group" aria-label="Срок доступа">'+terms.map(([n,s])=>'<button type="button" data-grd="'+n+'" aria-pressed="'+(n===7)+'">'+s+'</button>').join('')+'</div></div>'+
      '<label for="grDate" id="grDateW" hidden>Включительно до, по Москве<input class="grc-field" type="date" id="grDate" min="'+isoDay(now)+'" max="'+latest(now)+'" value="'+isoDay(now+dayMs)+'" disabled></label>'+
      '<fieldset><legend>Какие разделы открыть</legend>'+sections.map(([key,label])=>'<label class="grc-check"><input type="checkbox" data-grs="'+key+'">'+label+'</label>').join('')+'</fieldset>'+
      '<button class="grc-button grc-primary" id="grGo" type="submit"'+(!people.length?' disabled':'')+'>Проверить и выдать</button></form>'+
      '<p class="grc-helper"><strong>Выбранные разделы откроются по всей сети.</strong> ВМР остаётся только по закреплённым салонам. Доступ закроется автоматически. «Бонус ТМ», «Входы», «Ссылки», «Weekly Pulse» и «Доступы» не выдаются.</p>'+
      '<p role="status" id="grMsg"></p></section></div>'+
      '<dialog id="grConfirm" class="grc-dialog" aria-labelledby="grcConfirmTitle"><form method="dialog" class="grc-dialog-form"><h2 id="grcConfirmTitle"></h2><dl class="grc-confirm-spec"></dl>'+
      '<p class="grc-scope"></p><p class="grc-dialog-message" role="status"></p><div class="grc-dialog-actions"><button class="grc-button" type="button" data-gr-cancel autofocus>Отмена</button><button class="grc-button grc-primary" type="submit" data-gr-confirm></button></div></form></dialog>';
  }

  function bind() {
    const host = document.querySelector('#m-access');
    const access = accessSession();
    if (!host || !access) return;
    const token = access.token, state = snapshot;
    const current = () => access.valid() && document.querySelector('#m-access')===host;
    const refresh = host.querySelector('[data-gr-refresh]');
    if (refresh) refresh.onclick = () => { if (current()) loadAccess(true); };
    if (!state || state.id!==access.id) return;
    const form = host.querySelector('#grcForm'), list = host.querySelector('#grcList'), dialog = host.querySelector('#grConfirm');
    if (!form || !list || !dialog) return;
    const live = () => current() && host.contains(form);
    const date = form.querySelector('#grDate'), dateWrap = form.querySelector('#grDateW'), who = form.querySelector('#grWho');
    const pageMsg = host.querySelector('#grMsg'), dialogMsg = dialog.querySelector('.grc-dialog-message');
    const cancel = dialog.querySelector('[data-gr-cancel]'), confirm = dialog.querySelector('[data-gr-confirm]');
    let term=7, pending=null, busy=false, trigger=null;
    const say = t => { pageMsg.textContent=t; };
    const validDate = dv => {
      const now=state.now(), end=endOf(dv);
      return /^\d{4}-\d{2}-\d{2}$/.test(dv) && Number.isFinite(end) && isoDay(end)===dv && end>now && end<=now+120*dayMs;
    };
    const spec = (label,value) => '<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>';
    const open = (intent, button) => {
      if (!live() || busy || dialog.open || !intent.person) return;
      pending=intent; trigger=button;
      const revoke = intent.body.revoke===true, currentGrant=intent.grant;
      const activeSections = revoke ? (Array.isArray(currentGrant.sections)?currentGrant.sections:[]) : intent.body.sections;
      const until = revoke ? fmt(currentGrant.until) : (intent.body.untilDate ? fmt(endOf(intent.body.untilDate)) : terms.find(t=>t[0]===intent.body.days)[1]+' с момента подтверждения');
      dialog.querySelector('h2').textContent = revoke ? 'Отозвать доступ?' : currentGrant ? 'Проверить изменение доступа' : 'Проверить доступ';
      dialog.querySelector('dl').innerHTML = spec('Сотрудник',intent.person.name+' · '+intent.person.role)+
        spec(revoke?'Действует до':'Срок',until)+spec('Разделы',labelsFor(activeSections).join(', ') || 'Не указаны');
      const explain = dialog.querySelector('.grc-scope');
      explain.textContent = revoke ? 'Сотрудник сразу потеряет этот временный доступ.' :
        ((currentGrant?'Новый срок и разделы заменят текущий доступ. ':'')+scopesOf(activeSections));
      dialogMsg.textContent=''; confirm.textContent=revoke?'Отозвать':'Выдать доступ';
      confirm.classList.toggle('grc-danger',revoke); confirm.disabled=false; cancel.disabled=false;
      dialog.showModal();
    };
    host.querySelectorAll('[data-gr-view]').forEach(button=>button.onclick=()=>{
      if (!live() || busy) return;
      view = button.dataset.grView === 'history' ? 'history' : 'active';
      host.querySelectorAll('[data-gr-view]').forEach(x=>x.setAttribute('aria-pressed',String(x===button)));
      list.innerHTML=renderRows(state.grants,view);
    });
    list.onclick = e => {
      const button=e.target.closest('[data-grrev]');
      const grant=button && state.grants[Number(button.dataset.grIndex)];
      if (!button || !grant || !live() || grant.active!==true || grant.key!==button.dataset.grrev) return;
      open({person:grant,grant,body:{key:grant.key,revoke:true}},button);
    };
    form.querySelectorAll('[data-grd]').forEach(button=>button.onclick=()=>{
      if (!live() || busy) return;
      term=Number(button.dataset.grd);
      form.querySelectorAll('[data-grd]').forEach(x=>x.setAttribute('aria-pressed',String(x===button)));
      date.disabled=term!==0; date.required=term===0; dateWrap.hidden=term!==0;
      say('');
    });
    form.oninput=()=>say('');
    form.onsubmit=e=>{
      e.preventDefault();
      if (!live() || busy) return;
      const person = state.people.find(p=>p.key===who.value);
      if (!person) { say('Выберите сотрудника'); who.focus(); return; }
      const selected=sections.map(([k])=>k).filter(k=>form.querySelector('[data-grs="'+k+'"]').checked);
      if (!selected.length) { say('Отметьте хотя бы один раздел'); form.querySelector('[data-grs]').focus(); return; }
      const body={key:person.key,sections:selected};
      if (term===0) {
        if (!validDate(date.value)) { say('Укажите дату в пределах ближайших 120 дней по Москве.'); date.focus(); return; }
        body.untilDate=date.value;
      } else body.days=term;
      say('');
      open({person,body,grant:state.grants.find(g=>g.key===person.key && g.active===true)},e.submitter||form.querySelector('#grGo'));
    };
    cancel.onclick=()=>{ if (!busy) dialog.close(); };
    dialog.oncancel=e=>{ if (busy) e.preventDefault(); };
    dialog.onclose=()=>{ pending=null; if (live() && trigger?.isConnected) trigger.focus(); trigger=null; };
    dialog.querySelector('form').onsubmit=async e=>{
      e.preventDefault();
      if (!live() || busy || !pending) return;
      if (pending.body.untilDate && !validDate(pending.body.untilDate)) {
        dialogMsg.textContent='Дата больше недоступна. Закройте окно и выберите новый срок.'; confirm.disabled=true; return;
      }
      const body = pending.body;
      busy=true; confirm.disabled=true; cancel.disabled=true; dialogMsg.textContent=body.revoke?'Отзываем доступ…':'Выдаём доступ…';
      let result;
      const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),15000);
      try { result=await api({action:'grants_set',token,...body},{signal:controller.signal}); }
      catch (e) { result={error:'net'}; }
      finally { clearTimeout(timeout); }

      if (!live()) return;
      if (result?.ok===true) {
        view='active'; dialog.close();
        try { await loadAccess(true); } catch (e) {}
        if (current()) {
          const message = host.querySelector('#grMsg');
          if (message) message.textContent=body.revoke?'Доступ отозван.':'Доступ открыт до '+fmt(result.until)+'.';
        }
        return;
      }
      busy=false; cancel.disabled=false;
      const err = result?.error;
      confirm.disabled=['forbidden','auth','bad_date','net'].includes(err);
      dialogMsg.textContent=err==='forbidden'?'У этой учётной записи нет права изменять доступы.':
        err==='auth'?'Сессия истекла. Войдите снова.':
        err==='bad_date'?'Дата недоступна. Закройте окно и выберите другой срок.':
        err==='net'?'Нет подтверждения от сервера. Закройте окно и обновите список перед повтором.':'Не удалось изменить доступ. Попробуйте ещё раз.';
    };
  }
  function reset() {
    snapshot=null; view='active';
    document.querySelector('#m-access #grConfirm[open]')?.close();
  }
  globalThis.TMControlAccess={pane,bind,reset};
})();

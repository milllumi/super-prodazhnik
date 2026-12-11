'use strict';
// Combined, isolated tab shell. Actual existing typed projections remain the source.
// No runtime import, live network, or new grant. The existing detailed chart host is
// unchanged; this shell provides a tabular read and selected-view text/XLSX workflow.
const {details}=require('./management-sales-details-c1d.cjs'),{tariffKpi}=require('./management-sim-kpi-b6b.cjs'),recon=require('./management-reconciliation-client-c2c.cjs');
const labels={sales:"Детали продаж",sim:"SIM-тарифы",recon:"Сопоставления"};
const roles={TM:"ТМ",RTT:"РТТ",UTT:"УТТ"};
const own=(o,k)=>Object.hasOwn(o,k),exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const dense=(a,n)=>Array.isArray(a)&&a.length<=n&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
const str=x=>typeof x==="string"&&x.length>0&&x.length<=400&&x.trim()===x&&!/[\x00-\x1f]/.test(x);
const esc=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),rightsOK=r=>exact(r,["text","xlsx"])&&Object.values(r).every(x=>typeof x==="boolean");
function scopeOK(s){
 return exact(s,["role","period","shops","canPlan","tabs","actions"])&&own(roles,s.role)&&s.period==="2026-12"&&typeof s.canPlan==="boolean"&&dense(s.shops,2000)&&s.shops.length>0&&new Set(s.shops.map(x=>x.code)).size===s.shops.length&&s.shops.every(x=>exact(x,["code","name","brand"])&&Object.values(x).every(str))&&exact(s.tabs,Object.keys(labels))&&Object.values(s.tabs).every(x=>typeof x==="boolean")&&exact(s.actions,Object.keys(labels))&&Object.values(s.actions).every(rightsOK);
}
function report(s,p,tab,selection=null){
 try{
 if(!scopeOK(s)||!own(labels,tab)||!s.tabs[tab]||!exact(p,["sales","sim","recon"])||Object.keys(labels).some(k=>!s.tabs[k]&&p[k]!==null))return null;
 const x=p[tab];if(!exact(x,["scope","packet"]))return null;
 const e=x.scope,tables=[],add=(title,headers,rows)=>tables.push({title,headers,rows});
 let filters,notice,asOf,actions=s.actions[tab];
 const shopMatch=z=>dense(z,2000)&&z.length===s.shops.length&&new Set(z.map(q=>q.code)).size===z.length&&z.every(q=>s.shops.some(a=>a.code===q.code&&a.name===q.name&&a.brand===q.brand));
 if(tab!=="recon"){
  if(e.role!==roles[s.role]||e.period!==s.period||!shopMatch(e.shops)||tab==="sales"&&e.canPlan!==s.canPlan)return null;
  const v=tab==="sales"?details(x.packet,e,{selection}):tariffKpi(x.packet,e,{selection});
  if(!v)return null;filters=v.filters.map(z=>({code:z.code,label:z.name}));notice=v.notice;asOf=v.asOf;
  if(tab==="sales"){
   for(const d of v.directions){
    const headers=["Салон","Наблюдаемая сумма","Наблюдений","Ожидается","Факт","Прогноз",...(s.canPlan?["План месяца","Цель на дату","Отставание (набл.)","Прогноз (набл.), %","Основание плана"]:[])];
    const row=(name,z,known,expected)=>[name,z.observedSubtotal,known,expected,z.fact,z.forecast,...(s.canPlan?[z.plan.monthly,z.plan.target,z.plan.observedGap,z.plan.observedForecastPct,z.plan.state]:[])];
    add(d.label+" · "+(d.unit==="count"?"шт.":"₽"),headers,[...d.rows.map(r=>row(r.shop.name,r,r.knownDays,r.expectedDays)),row("Итого · выбор",d,d.knownCells,d.expectedCells)]);
    add(d.label+" · динамика",["День","Наблюдаемая сумма","Наблюдений","Ожидается","Статус","Факт",...(s.canPlan?["Доля","План","Набл. выполнение, %"]:[])],d.daily.map(r=>[r.day,r.observed,r.known,r.expected,r.state,r.fact,...(s.canPlan?[r.reference.weight,r.reference.plan,r.reference.observedClosurePct]:[])]));
   }
   add("Диагностика",["Показатель","Значение"],Object.entries(v.diagnostics));
  }else{
   add("Салонные итоги · исключение 0",["Салон",...v.groups.map(g=>g.label??g.state),"Наблюдаемая сумма","Факт"],v.rows.map(r=>[r.shop.name,...v.groups.map(g=>r.cells.find(z=>z.id===g.id).observed),r.observedSubtotal,r.fact]));
   add("Группы и дневная динамика · исключения 0 и 1",["Группа","Статус","Салонная сумма","Дневная сумма",...Array.from({length:v.groups[0]?.daily.length??0},(_,i)=>String(i+1))],v.groups.map(g=>[g.label??g.state,g.state,g.observed,g.dailySubtotal,...g.daily]));
   const krows=(name,k)=>Object.entries(k).map(([id,z])=>[name,id,z.mappedGroups,z.observed,z.share,z.fact]);
   add("KPI SIM",["Салон","Показатель","Групп","Наблюдения","Доля","Факт"],[...krows("Итого",v.kpi.overall),...v.kpi.bySalon.flatMap(z=>krows(z.shop.name,z.kpi))]);
   add("Баракат · все категории исключения",["Салон","Наблюдения","Факт",...v.barakat.daily.map((_,i)=>String(i+1))],[...v.barakat.rows.map(z=>[z.shop.name,z.observed,z.fact,...z.daily]),["Итого",v.barakat.observed,v.barakat.fact,...v.barakat.daily]]);
   add("Покрытие",["Показатель","Значение"],[...Object.entries(v.population),...Object.entries(v.diagnostics),["Салонная сумма",v.observedSubtotal],["Дневная сумма",v.dailySubtotal]]);
  }
 }else{
  if(e.role!==s.role||e.period!==s.period||e.canPlan!==s.canPlan||!dense(e.own,2000)||e.own.length!==s.shops.length||new Set(e.own.map(z=>z.code)).size!==e.own.length||!e.own.every(z=>s.shops.some(a=>a.code===z.code&&a.name===z.label)))return null;
  const v=recon.view(x.packet,e,selection??"all");if(!v)return null;
  filters=v.filters.filter(z=>z.code!=="all").map(z=>({code:z.code,label:z.label}));notice=v.notice;asOf=v.days.at(-1)??null;
  actions={text:actions.text&&v.actions.text,xlsx:actions.xlsx&&v.actions.xlsx};
  add("Итоги выбранного объекта",["Показатель","Наблюдение"],Object.entries(v.month));
  add("Динамика и покрытие",["Дата","Показатель","Значение","Наблюдаемая сумма","Наблюдений","Пропусков","Статус","Основание"],v.days.flatMap((day,i)=>Object.entries(v.series).map(([k,z])=>[day,k,z[i].value,z[i].observedSubtotal,z[i].observed,z[i].unknown,z[i].sourceStatus,z[i].basis])));
  add("Производные показатели",["Дата",...Object.keys(v.derived)],v.days.map((day,i)=>[day,...Object.values(v.derived).map(z=>typeof z[i]==="boolean"?z[i]?"Да":"Нет":z[i])]));
  add("Предупреждения · вся территория",["Статус","Проверено","Неизвестно"],[[v.alert.state,v.alert.assessed,v.alert.unknown]]);
  add("Трафик есть — продаж нет",["Салон","Дата","Трафик"],v.alert.hits.map(z=>[z.label,z.date,z.traffic]));
 }
 return {tab,selection,filters,asOf,period:s.period,notice,tables,actions};
 }catch{return null}
}
const table=t=>'<h3>'+esc(t.title)+'</h3><div class="dm-scroll" tabindex="0" role="region" aria-label="'+esc(t.title)+'"><table class="dm-table"><thead><tr>'+t.headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+t.rows.map(r=>'<tr>'+r.map((v,i)=>i===0?'<th scope="row">'+esc(v)+'</th>':'<td>'+esc(v)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
function renderReport(v,tabs){
 const tab=v.tab,selection=v.selection,option=(k,l,yes)=>'<option value="'+esc(k)+'"'+(yes?' selected':'')+'>'+esc(l)+'</option>';
 return '<section class="card dm-card"><h2>Отчёты</h2><p role="status">'+esc(v.notice)+' · '+esc(v.asOf)+'</p><div class="dy-controls dm-toolbar"><label>Отчёт<select data-reports-tab aria-label="Отчёт">'+Object.entries(labels).filter(([k])=>tabs[k]).map(([k,l])=>option(k,l,k===tab)).join("")+'</select></label><label>Салон<select data-reports-shop aria-label="Салон">'+option("","Все салоны",selection===null)+v.filters.map(z=>option(z.code,z.label,z.code===selection)).join("")+'</select></label></div>'+v.tables.map(table).join("")+'<div class="dm-tools rb-daily-rail">'+["text","xlsx"].filter(k=>v.actions[k]).map(k=>'<button type="button" class="dy-btn" data-reports-export="'+k+'">'+(k==="text"?"Текст":"Excel")+'</button>').join("")+'</div></section>';
}
function mount(root,s,p,guard,deliver,engine){
 let dead=false,tab=null,selection=null,m=null,busy=false;
 const live=()=>{try{return !dead&&guard()===true}catch{return false}},cancel=()=>{dead=true;m=null;root.replaceChildren();return false};
 function change(k,x){if(!live())return cancel();if(busy)return false;const nt=k==="tab"?x:tab,ns=k==="tab"?null:x;if(!["tab","shop"].includes(k))return false;
 const v=report(s,p,nt,ns);if(!v)return false;tab=nt;selection=ns;m=v;
 root.innerHTML=renderReport(v,s.tabs);return true;
 }
 function action(k){if(!live())return cancel();if(busy||!m||!["text","xlsx"].includes(k)||!m.actions[k])return false;busy=true;try{const v=report(s,p,tab,selection);if(!v||!same(m,v))return cancel();const rows=v.tables.flatMap(t=>[[t.title],t.headers,...t.rows]),context=[v.notice,v.period,v.asOf??"—",labels[tab],v.filters.find(z=>z.code===selection)?.label??"Все салоны"];const safe=x=>typeof x==="string"?(/^[\s]*[=+\-@]/.test(x)?"'":"")+x.replace(/[\t\r\n]/g," "):x??"—";const value=k==="text"?[context,...rows].map(r=>r.map(safe).join("\t")).join("\n"):engine.workbook({title:labels[tab]+" · аудит",context,chart:null,table:{title:"Выбранный отчёт",headers:["Показатели"],rows}});return live()&&deliver(k,value,live)===true}catch{return false}finally{busy=false}}
 const changed=e=>{if(!root.contains(e.target))return;const k=e.target.matches("[data-reports-tab]")?"tab":e.target.matches("[data-reports-shop]")?"shop":null;if(k&&change(k,e.target.value||null))root.querySelector?.(k==="tab"?"[data-reports-tab]":"[data-reports-shop]")?.focus({preventScroll:true})},clicked=e=>{const b=e.target.closest?.("[data-reports-export]");if(b&&root.contains(b)&&!b.disabled)action(b.getAttribute("data-reports-export"))};
 root.addEventListener("change",changed);root.addEventListener("click",clicked);if(!scopeOK(s)||!change("tab",Object.keys(labels).find(k=>s.tabs[k])))cancel();
 return {change,action,cancel,checkSession:()=>live()||cancel(),destroy(){cancel();root.removeEventListener("change",changed);root.removeEventListener("click",clicked)}};
}
module.exports={report,mount,scopeOK,renderReport};

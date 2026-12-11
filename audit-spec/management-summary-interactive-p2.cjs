'use strict';
// Isolated DOM integration using approved shared report control/card classes.
// A trusted host supplies scope, packet, action rights and synchronous session guard.
const {build}=require('./management-summary-p2.cjs');
const labels={sim:"SIM",phones:"Телефоны",acc:"Аксессуары",serv:"Услуги",ins:"Страховки"};
const columns=[["monthly","План месяца"],["baseDay","Базовый план дня"],["observedSubtotal","Наблюдаемые продажи"],["coverage","Наблюдений"],["should","Цель на дату"],["gap","Отставание"],["adjusted","План с коррекцией"],["forecast","Прогноз, %"]];
const esc=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const rightsOK=r=>r&&Object.getPrototypeOf(r)===Object.prototype&&Object.keys(r).length===2&&["text","xlsx"].every(k=>Object.hasOwn(r,k)&&typeof r[k]==="boolean");
const cell=(k,x)=>k==="coverage"?x.observed+" / "+x.expected:k==="forecast"?x.forecast===null?null:x.forecast*100:x[k];
function model(scope,packet,selection="all",metric="all"){
 if(metric!=="all"&&!Object.hasOwn(labels,metric))return null;
 const x=build(scope,packet,selection);if(!x)return null;
 const keys=metric==="all"?Object.keys(labels):[metric],headers=["Салон","Направление","Единица",...columns.map(c=>c[1])];
 const rows=x.rows.flatMap(r=>keys.map(k=>[r.label,labels[k],r.directions[k].unit==="rub"?"₽":"шт.",...columns.map(([c])=>cell(c,r.directions[k]))]));
 const totals=keys.map(k=>["Итого · доступная территория",labels[k],x.scopeTotal[k].unit==="rub"?"₽":"шт.",...columns.map(([c])=>cell(c,x.scopeTotal[k]))]);
 return {title:"Сводная таблица · аудит",period:x.period,cutoff:x.cutoff,horizon:x.horizon,cumulative:x.cumulative,selection,metric,headers,rows,totals,notice:"Наблюдаемые продажи не являются подтверждённым фактом. Прогноз условный; полнота источника не подтверждена."};
}
const fmt=x=>x===null?"—":typeof x==="number"?x!==0&&Math.abs(x)<.005?x.toExponential(2).replace(".",","):new Intl.NumberFormat("ru-RU",{useGrouping:false,maximumFractionDigits:2}).format(x):x;
const safe=x=>typeof x==="string"&&/^[\s]*[=+\-@]/.test(x)?"'"+x:x;
function exportModel(m){return {title:m.title,context:[m.notice,m.period+" · день "+m.cutoff+" · горизонт "+(m.horizon??"—")+" · доля "+(m.cumulative??"—")],table:{title:m.title,headers:m.headers,rows:[...m.rows,...m.totals]},chart:null};}
function text(m){return [m.title,...exportModel(m).context,m.headers.join("\t"),...[...m.rows,...m.totals].map(r=>r.map(x=>String(safe(x??"—")).replace(/[\t\r\n]/g," ")).join("\t"))].join("\n")}
function markup(m,scope,rights){
 const options=(xs,sel)=>xs.map(([k,l])=>'<option value="'+esc(k)+'"'+(k===sel?' selected':'')+'>'+esc(l)+'</option>').join("");
 const row=r=>'<tr>'+r.map((x,i)=>i===0?'<th scope="row">'+esc(x)+'</th>':'<td'+(typeof x==="number"?' title="Исходное значение: '+esc(x)+'"':'')+'>'+esc(fmt(x))+'</td>').join("")+'</tr>';
 return '<section class="card dm-card" data-summary-audit><header class="dy-heading"><h2>Сводная таблица</h2><p class="dy-note">'+esc(m.period)+' · день '+m.cutoff+' · планирование на '+esc(m.horizon??"—")+' дн. · накопительная доля '+esc(m.cumulative??"—")+'</p></header><p class="dy-note" role="status">'+esc(m.notice)+'</p><div class="dy-controls dm-toolbar"><label>Салон<select aria-label="Салон" data-summary-shop>'+options([["all","Все салоны"],...scope.shops.map(s=>[s.code,s.label])],m.selection)+'</select></label><label>Направление<select aria-label="Направление" data-summary-metric>'+options([["all","Все направления"],...Object.entries(labels)],m.metric)+'</select></label></div><div class="dm-scroll" tabindex="0" role="region" aria-label="Сводная таблица"><table class="dm-table"><thead><tr>'+m.headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+m.rows.map(row).join("")+'</tbody><tfoot>'+m.totals.map(row).join("")+'</tfoot></table></div><div class="dm-tools rb-daily-rail" role="group" aria-label="Действия">'+(rightsOK(rights)?[["text","Текст"],["xlsx","Excel"]].filter(([k])=>rights[k]).map(([k,l])=>'<button type="button" class="dy-btn" data-summary-export="'+k+'">'+l+'</button>').join(""):"")+'</div><p role="status" data-summary-status></p></section>';
}
function mount(root,scope,packet,rights,guard,deliver,engine){
 let dead=false,invalid=false,selection="all",metric="all",m=null,busy=false;
 const live=()=>{try{return !dead&&!invalid&&typeof guard==="function"&&guard()===true}catch{return false}};
 const say=s=>{const el=root.querySelector?.("[data-summary-status]");if(el)el.textContent=s};
 function cancel(){invalid=true;m=null;root.replaceChildren();return false}
 function paint(){if(!live())return cancel();m=model(scope,packet,selection,metric);if(!m)return cancel();root.innerHTML=markup(m,scope,rights);return true}
 function change(k,x){if(!live())return cancel();if(busy)return false;const s=k==="shop"?x:selection,t=k==="metric"?x:metric;if(!["shop","metric"].includes(k)||!model(scope,packet,s,t))return false;selection=s;metric=t;return paint()}
 function action(k){if(!live())return cancel();if(busy||!m||!rightsOK(rights)||!["text","xlsx"].includes(k)||!rights[k]||typeof deliver!=="function")return false;busy=true;try{const current=model(scope,packet,selection,metric);if(!current||JSON.stringify(current)!==JSON.stringify(m))return cancel();const value=k==="text"?text(current):engine?.workbook(exportModel(current));if(k==="xlsx"&&(!(value instanceof Uint8Array)||!value.length)||!live())return cancel();const ok=deliver(k,value,live)===true;if(live())say(ok?"Экспорт передан обработчику":"Экспорт недоступен");return ok}catch{if(live())say("Экспорт недоступен");return false}finally{busy=false}}
 const onChange=e=>{if(!root.contains(e.target))return;const key=e.target.matches("[data-summary-shop]")?"shop":e.target.matches("[data-summary-metric]")?"metric":null;if(key&&change(key,e.target.value))root.querySelector?.(key==="shop"?"[data-summary-shop]":"[data-summary-metric]")?.focus({preventScroll:true})};
 const onClick=e=>{const b=e.target.closest?.("[data-summary-export]");if(b&&root.contains(b)&&!b.disabled)action(b.getAttribute("data-summary-export"))};
 root.addEventListener("change",onChange);root.addEventListener("click",onClick);paint();
 return {change,action,cancel,checkSession:()=>live()||cancel(),destroy(){dead=true;cancel();root.removeEventListener("change",onChange);root.removeEventListener("click",onClick)}};
}
module.exports={model,markup,text,exportModel,mount};

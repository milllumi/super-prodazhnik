'use strict';
// Isolated DOM audit view; no live routes, shared layout classes and trusted expected scope.
const client=require('./management-reconciliation-client-c2c.cjs'),adapter=require('./management-reconciliation-combined-export-c2c.cjs');
function makeView(client,adapter){
 const panels=["alert","main","operator"],titles={alert:"Трафик есть — продаж нет",main:"SIM 1С, трафик и конверсия",operator:"SIM у оператора"},actions={chart:"График",card:"Карточка",text:"Текст",xlsx:"Excel"};
 const statuses={dated:"Даты периода распознаны",stale:"Устаревший источник",undated:"Период не подтверждён",missing:"Источник отсутствует",ambiguous:"Неоднозначный источник"};
 const bases={"withheld-unverified-aggregate":"Итоговая строка не подтверждена","verified-manager-row":"Проверенная строка ТМ · справочно","sum-observed-shops":"Сумма наблюдений","individual-conversion-row":"Строка салона","weighted-observed-traffic":"Взвешенная оценка","partial-or-unknown-operator":"Частичные или неизвестные регистрации","legacy-active-inactive-or-registration":"Актив + не актив или регистрации","derived-observed":"Расчёт по наблюдениям"};
 // Display only; preserve exact projection, chart geometry and export values.
 const numberFormat=new Intl.NumberFormat("ru-RU",{useGrouping:false,maximumFractionDigits:2});
 const screenNumber=x=>x===0?"0":Number.isInteger(x)?String(x):Math.abs(x)<0.005?x.toExponential(2).replace(".",","):numberFormat.format(x);
 const alertStatuses={unknown:"Недостаточно данных","observed-hits":"Есть наблюдаемые случаи","no-observed-hits":"Нет наблюдаемых случаев"};
 const fmt=x=>x===null?"—":typeof x==="number"?screenNumber(x):statuses[x]||bases[x]||String(x);
 const {chartModel,geometry,annotations,recentObservation}=require('./management-reconciliation-chart-c2c.cjs');
 function mount(root,b,e,selection,callbacks){
  const fail=()=>{root?.replaceChildren?.();return null};
  try{
   if(!root?.ownerDocument||!callbacks||!["select","exportAction","checkCurrent"].every(k=>typeof callbacks[k]==="function"))return fail();
   const v=client.view(b,e,selection);if(!v)return fail();
   const d=root.ownerDocument,el=(tag,cls="",t)=>{const a=d.createElement(tag);if(cls)a.className=cls;if(t!==undefined)a.textContent=String(t);return a},sv=(tag,attrs)=>{const a=d.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,x] of Object.entries(attrs))a.setAttribute(k,String(x));return a};
   let dead=false,busy=false;const controls=[],states={},page=el("section","recon-view stack reconciliation-audit");page.setAttribute("data-reconciliation-audit","");
   const live=()=>{try{return !dead&&!busy&&callbacks.checkCurrent()===true}catch{return false}};
   const button=(p,label,attr,value,fn,off=()=>false)=>{const a=el("button","",label);a.type="button";a.setAttribute(attr,value);a.addEventListener("click",()=>{if(live()&&!off())fn()});p.append(a);controls.push({a,off});return a};
   const head=el("header","rc-head"),intro=el("div");intro.append(el("h1","","Сопоставления 1С и рег."),el("p","muted",v.notice),el("p","muted","Период: "+v.period));if(typeof callbacks.sourceNotice==='string'&&callbacks.sourceNotice.length<=1000)intro.append(el("p","muted",callbacks.sourceNotice));head.append(intro);
   const label=el("label","rc-salon","Салон"),sel=el("select");sel.setAttribute("aria-label","Салон");sel.setAttribute("data-recon-salon","");
   for(const [group,title] of [["own","Закреплённые салоны"],["near","Смежные салоны · тот же адрес, другой бренд"]]){
    const options=v.filters.filter(f=>f.group===group);if(!options.length)continue;const og=el("optgroup");og.setAttribute("label",title);
    for(const f of options){const o=el("option","",f.label);o.value=f.code;og.append(o)}sel.append(og);
   }
   sel.value=selection;sel.addEventListener("change",()=>{if(live()&&v.filters.some(f=>f.code===sel.value))callbacks.select(sel.value);else sel.value=selection});controls.push({a:sel,off:()=>false});label.append(sel);
   if(v.selectionKind==="near-shop"){const parent=v.filters.find(f=>f.code===v.filters.find(f=>f.code===selection).parent);label.append(el("small","rc-near-tip","Рядом: "+parent.label+" · не входит в итог территории"))}
   head.append(label);page.append(head);
   const displayScope={...e,actions:{chart:false,card:false,text:true,xlsx:false}};
   const exactNumber=(node,value)=>{if(typeof value==="number")node.setAttribute("title","Исходное значение: "+String(value));return node};
   function table(t,kind){const wrap=el("div","tbl mtable rc-table");wrap.setAttribute("data-recon-table-kind",kind);wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label",t.title);const a=el("table","rc-t"),h=el("thead"),tr=el("tr"),body=el("tbody");for(const x of t.headers){const th=el("th","",x);th.setAttribute("scope","col");tr.append(th)}h.append(tr);
    for(const row of t.rows){const r=el("tr");row.forEach((x,i)=>{const c=exactNumber(el(i===0?"th":"td",typeof x==="number"?"num":x===null?"muted":"",kind==="alert-summary"&&i===0?alertStatuses[x]||fmt(x):fmt(x)),x);if(i===0)c.setAttribute("scope","row");r.append(c)});body.append(r)}a.append(h,body);wrap.append(a);return wrap;}
   function chart(card,panel){
    const m=chartModel(v,panel),g=geometry(m);if(!g){card.append(el("p","muted","Нет дат для графика"));return null}
    const box=el("div","rp-chart chart"),legend=el("div","rp-cl rc-legend"),plot=el("div","rc-plot chart-plot"),svg=sv("svg",{viewBox:"0 0 640 240",preserveAspectRatio:"xMidYMid meet","aria-hidden":"true"}),detail=el("output","chart-detail"),axis=el("div","chart-axis");
    const color=Object.fromEntries(g.series.map(s=>[s.key,"var(--recon-"+s.key+")"]));
    for(const s of g.series){const item=el("span");const sw=el("i","rc-key");sw.setAttribute("data-series",s.key);item.append(sw,el("span","",s.label));legend.append(item)}
    const recent=recentObservation(m,panel),recentBox=el("section","rc-recent");
    recentBox.setAttribute("data-recon-recent",panel);
    recentBox.append(el("h3","","Последний день с наблюдаемым фактом"));
    if(!recent)recentBox.append(el("p","muted","Нет наблюдаемых фактов"));
    else{
     const date=el("p","muted",recent.date+" · полнота не подтверждена");date.setAttribute("data-recon-recent-date",recent.date);recentBox.append(date);
     const items=el("div","rc-recent-grid");for(const row of recent.rows){const item=el("div","rc-recent-item");item.setAttribute("data-recon-recent-metric",row.key);item.append(el("span","muted",row.label));const fact=exactNumber(el("b","",fmt(row.fact)),row.fact);fact.setAttribute("data-recon-recent-fact","");item.append(el("span","rc-recent-value","Факт"),fact);
      if(Object.hasOwn(row,"plan")){const plan=exactNumber(el("b","",fmt(row.plan)),row.plan);plan.setAttribute("data-recon-recent-plan","");item.append(el("span","rc-recent-value","План"),plan)}items.append(item)}
     recentBox.append(items);
    }
    const notes=annotations(m,g);
    for(let i=0;i<5;i++){const y=g.top+(g.bottom-g.top)*i/4;svg.append(sv("line",{x1:g.left,x2:g.right,y1:y,y2:y,class:"chart-grid"}))}
    for(const a of notes.ticks){const t=sv("text",{x:a.axis==="count"?g.left-5:g.right+5,y:a.y+4,"text-anchor":a.axis==="count"?"end":"start",fill:"currentColor","font-size":"12","data-recon-tick":a.axis});t.textContent=a.label;svg.append(t)}
    for(const a of notes.dates){const t=sv("text",{x:a.x,y:232,"text-anchor":"middle",fill:"currentColor","font-size":"13","data-recon-date":a.index});t.textContent=a.label;svg.append(t)}
    const highlight=sv("rect",{x:g.left,y:g.top,width:g.step,height:g.bottom-g.top,class:"chart-highlight"});svg.append(highlight);
    for(const s of g.series){for(const r of s.rects)svg.append(sv("rect",{x:r.x,y:r.y,width:r.width,height:r.height===0?2:r.height,fill:color[s.key],"data-index":r.index,"data-series":s.key}));for(const path of s.paths)svg.append(sv("path",{d:path,fill:"none",stroke:color[s.key],"stroke-width":2,"stroke-dasharray":s.style==="dashed"?"4 4":"none"}));if(!["bar","stack"].includes(s.style))for(const p of s.points.filter(Boolean))svg.append(sv("circle",{cx:p.x,cy:p.y,r:3,fill:color[s.key],"data-index":p.index,"data-series":s.key}))}
    for(const a of notes.values){const t=sv("text",{x:a.x,y:a.y,"text-anchor":"middle",fill:color[a.key],"font-size":"12",class:"rc-value-label","data-recon-value":a.key,"data-index":a.index});t.textContent=a.label;const title=sv("title",{});title.textContent="Исходное значение: "+String(a.value);t.append(title);svg.append(t)}
    const cursor=sv("line",{x1:0,x2:0,y1:g.top,y2:g.bottom,class:"chart-cursor"});svg.append(cursor);plot.append(svg);axis.append(el("span","",m.labels[0]),el("span","",m.labels.at(-1)));
    plot.tabIndex=0;plot.setAttribute("role","slider");plot.setAttribute("aria-label","Выбор дня · "+titles[panel]);plot.setAttribute("aria-description","График можно прокрутить по горизонтали; стрелки меняют день. Все значения доступны ниже.");plot.setAttribute("aria-valuemin","1");plot.setAttribute("aria-valuemax",m.labels.length);
    let index=m.labels.length-1,locked=false;
    const apply=(i,l)=>{if(!Number.isSafeInteger(i)||i<0||i>=m.labels.length||typeof l!=="boolean")return false;index=i;locked=l;const x=g.left+g.step*(i+.5);highlight.setAttribute("x",g.left+g.step*i);cursor.setAttribute("x1",x);cursor.setAttribute("x2",x);detail.textContent=m.labels[i]+" · "+m.detail.map(s=>s.label+": "+fmt(s.values[i])).join(" · ")+(l?" · День зафиксирован":"");plot.setAttribute("aria-valuenow",i+1);plot.setAttribute("aria-valuetext",detail.textContent);plot.dataset.selected=String(i+1);plot.dataset.locked=String(l);return true};
    // Reveal a keyboard/button-selected day within the local scroll region only.
    const reveal=i=>{const r=svg.getBoundingClientRect?.(),p=plot.getBoundingClientRect?.();if(!r||!p||!Number.isFinite(plot.scrollLeft)||!(plot.scrollWidth>plot.clientWidth))return;const x=r.left+(g.left+g.step*(i+.5))*r.width/640,margin=16;if(x<p.left+margin)plot.scrollLeft+=x-p.left-margin;else if(x>p.right-margin)plot.scrollLeft+=x-p.right+margin};
    const choose=(i,l,show=false)=>{const j=Math.max(0,Math.min(m.labels.length-1,i));if(!live()||!apply(j,l))return false;if(show)reveal(j);return true};
    const at=ev=>{const r=svg.getBoundingClientRect?.();if(!r||!(r.width>0)||!Number.isFinite(ev.clientX))return null;return Math.floor(((ev.clientX-r.left)*640/r.width-g.left)/g.step)};
    let gesture=null,suppressClick=false;
    plot.addEventListener("pointerdown",ev=>{suppressClick=false;gesture=ev.pointerType==="touch"?{id:ev.pointerId,x:ev.clientX,y:ev.clientY}:null});
    plot.addEventListener("pointermove",ev=>{if(gesture&&ev.pointerId===gesture.id&&Math.hypot(ev.clientX-gesture.x,ev.clientY-gesture.y)>10)suppressClick=true;const i=at(ev);if(i!==null&&!locked&&ev.pointerType!=="touch")choose(i,false)});
    plot.addEventListener("pointercancel",()=>{if(gesture)suppressClick=true;gesture=null});
    plot.addEventListener("pointerup",()=>{gesture=null});
    plot.addEventListener("pointerleave",()=>{if(!locked&&!gesture)choose(m.labels.length-1,false)});
    plot.addEventListener("click",ev=>{if(suppressClick){suppressClick=false;return}const i=at(ev);if(i!==null)choose(i,true)});
    plot.addEventListener("keydown",ev=>{let i=index,l=locked;if(["ArrowRight","ArrowUp"].includes(ev.key))i++;else if(["ArrowLeft","ArrowDown"].includes(ev.key))i--;else if(ev.key==="Home")i=0;else if(ev.key==="End")i=m.labels.length-1;else if(ev.key==="Enter"||ev.key===" ")l=true;else if(ev.key==="Escape"){i=m.labels.length-1;l=false}else return;ev.preventDefault();choose(i,l,true)});
    const nav=el("div","report-controls chart-controls");button(nav,"‹ День","data-recon-day",panel+":prev",()=>choose(index-1,true,true));button(nav,"День ›","data-recon-day",panel+":next",()=>choose(index+1,true,true));button(nav,"Снять фиксацию","data-recon-day",panel+":unlock",()=>choose(m.labels.length-1,false,true));
    box.append(legend,el("p","muted",panel==="main"?"Левая шкала: количество (чел. и шт.); правая: %":"Шкала: шт. · неполные регистрации отмечены в таблице"),recentBox,plot,axis,detail,nav);if(!g.hasData)box.append(el("p","muted","Нет наблюдаемых значений"));card.append(box);apply(index,false);
    return {plot,apply,get:()=>({index,locked})};
   }
   for(const panel of panels){
    const m=client.exportModel(b,displayScope,selection,panel,"text");if(!m)return fail();const card=el("article","card rp-dir rc-panel stack"),body=el("div","stack"),rail=el("div","report-controls export-controls");card.setAttribute("data-recon-panel",panel);rail.setAttribute("role","group");rail.setAttribute("aria-label","Экспорт · "+titles[panel]);body.append(el("h2","",titles[panel]),el("p","muted",panel==="alert"?"Закреплённая территория · последние 7 дней":v.selectionLabel));
    if(panel==="alert"){body.append(el("p","rc-alert-copy",v.alert.state==="unknown"?"Недостаточно данных для оценки":v.alert.state==="observed-hits"?"Наблюдаемые случаи · полнота не подтверждена":"В наблюдаемой выборке случаев нет · полнота не подтверждена"),table(m.summary,"alert-summary"),table(m.table,"alert-hits"))}
    else{
     const kp=el("div","rc-kp num");for(const [name,value] of m.summary.rows){const a=el("div");a.append(el("span","",name),exactNumber(el("b","",fmt(value)),value));kp.append(a)}body.append(kp);
     if(panel==="operator"&&["active","inactive","simOp"].some(k=>v.series[k].some(d=>d.sourceStatus==="stale")))body.append(el("p","rp-note","Выгрузка оператора за прошлый период; текущие регистрации не подтверждены."));
     if(panel==="main"&&v.selectedLegacyReferences.traffic.basis==="withheld-unverified-aggregate")body.append(el("p","rp-note","Итоговая строка трафика не подтверждена; наблюдения отдельно в таблице."));
     if(panel==="main"&&e.canPlan){const p=b.projections.find(x=>x.selection===selection).selectedTotals.planConv,r=v.selectedLegacyReferences.planConv;body.append(el("p","rp-note","План конверсии: "+fmt(r.basis)+" · "+fmt(p.sourceStatus)+" · наблюдаемая оценка "+fmt(p.observedWeightedReference)+" · салонов в оценке "+p.eligible+" / "+(p.eligible+p.unknown)))}
     const chartState=chart(body,panel);states[panel]={chart:chartState,pages:{}};
     const group=el("div","stack"),toggle=button(body,"Таблица по датам","data-recon-table",panel,()=>{group.hidden=!group.hidden;toggle.setAttribute("aria-expanded",String(!group.hidden))});toggle.setAttribute("aria-expanded","true");group.append(table(m.chart,"daily"),table(m.table,"coverage"));body.append(group);
    }
    states[panel]??={chart:null,pages:{}};
    for(const kind of ["chart","card","text","xlsx"]){
     if(!v.actions[kind]||kind==="chart"&&panel==="alert")continue;
     if(["card","chart"].includes(kind)){
      const info=adapter.pageInfo(b,e,selection,panel,kind);if(!info)return fail();if(!info.total)continue;
      const p={info,index:0,status:el("span","muted")};states[panel].pages[kind]=p;const nav=el("div","report-controls");p.status.setAttribute("role","status");
      const move=delta=>{p.index+=delta;sync()};button(nav,"‹ "+actions[kind],"data-recon-page",panel+":"+kind+":prev",()=>move(-1),()=>p.index===0);button(nav,actions[kind]+" ›","data-recon-page",panel+":"+kind+":next",()=>move(1),()=>p.index===info.total-1);nav.append(p.status);rail.append(nav);
     }
     button(rail,actions[kind],"data-recon-export",panel+":"+kind,()=>callbacks.exportAction(panel,kind,states[panel].pages[kind]?.index??null));
    }
    card.append(body,rail);page.append(card);
   }
   function sync(){for(const {a,off} of controls)a.disabled=busy||off();page.setAttribute("aria-busy",String(busy));for(const z of Object.values(states)){z.chart?.plot.setAttribute("aria-disabled",String(busy));for(const [k,p] of Object.entries(z.pages))p.status.textContent=actions[k]+" "+(p.index+1)+" / "+p.info.total+" · Excel и текст полностью"}}
   root.replaceChildren(page);sync();
   function destroy(){if(dead)return;dead=true;if(page.parentNode===root||root.children?.[0]===page)root.replaceChildren()}
   return Object.freeze({setBusy:x=>{if(!dead){busy=x===true;sync()}},destroy,state:()=>Object.fromEntries(Object.entries(states).map(([k,z])=>[k,{chart:z.chart?.get()??null,pages:Object.fromEntries(Object.entries(z.pages).map(([k,p])=>[k,p.index]))}]))});
  }catch{return fail()}
 }
 return {mount,chartModel,geometry};
}
module.exports=makeView(client,adapter);

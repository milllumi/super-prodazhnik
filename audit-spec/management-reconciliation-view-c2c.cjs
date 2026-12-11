'use strict';
// Isolated DOM audit view; no live routes, shared layout classes and trusted expected scope.
const client=require('./management-reconciliation-client-c2c.cjs'),adapter=require('./management-reconciliation-export-c2c.cjs');
function makeView(client,adapter){
 const panels=["alert","main","operator"],titles={alert:"Трафик есть — продаж нет",main:"SIM 1С, трафик и конверсия",operator:"SIM у оператора"},actions={chart:"График",card:"Карточка",text:"Текст",xlsx:"Excel"};
 const statuses={dated:"Даты периода распознаны",stale:"Устаревший источник",undated:"Период не подтверждён",missing:"Источник отсутствует",ambiguous:"Неоднозначный источник"};
 const bases={"withheld-unverified-aggregate":"Итоговая строка не подтверждена","verified-manager-row":"Проверенная строка ТМ · справочно","sum-observed-shops":"Сумма наблюдений","individual-conversion-row":"Строка салона","weighted-observed-traffic":"Взвешенная оценка","partial-or-unknown-operator":"Частичные или неизвестные регистрации","legacy-active-inactive-or-registration":"Актив + не актив или регистрации","derived-observed":"Расчёт по наблюдениям"};
 const fmt=x=>x===null?"—":statuses[x]||bases[x]||String(x);
 function chartModel(v,panel){
  const n=v.days.length;if(!n||panel==="alert")return null;
  const make=(key,label,axis,style,values)=>({key,label,axis,style,values});
  const get=k=>v.series[k]?v.series[k].map(d=>d.value):v.derived[k];
  const series=panel==="main"?[make("traffic","Трафик, чел.","count","bar",get("traffic")),make("sim1c","SIM 1С, шт.","count","bar",get("sim1c")),make("conversion","Конверсия, %","percent","line",get("conversion")),...(v.series.plan?[make("plan","План SIM, шт.","count","dashed",get("plan")),make("planConv","План конверсии, %","percent","dashed",get("planConv"))]:[])]:[make("active","Актив, шт.","count","stack",get("active")),make("inactive","Не актив, шт.","count","stack",get("inactive")),make("operatorTotal","Всего у оператора, шт.","count","line",get("operatorTotal"))];
  const detail=panel==="main"?[...series,...(v.series.plan?[make("trafficPlan","План трафика, чел.","count","detail",get("trafficPlan")),make("trafficPct","Трафик к плану, %","percent","detail",get("trafficPct"))]:[])]:[...series,make("simOp","Регистрации оператора, шт.","count","detail",get("simOp")),make("sim1c","SIM 1С, шт.","count","detail",get("sim1c"))];
  return {labels:v.days.slice(),series,detail};
 }
 function geometry(m){
  if(!m)return null;
  const left=64,right=576,top=20,bottom=204,n=m.labels.length,step=(right-left)/n,center=i=>left+step*(i+.5);
  const known=m.series.flatMap(s=>s.values.filter(x=>x!==null));
  const axis={};
  for(const a of ["count","percent"]){
   const series=m.series.filter(s=>s.axis===a);if(!series.length)continue;
   const vals=series.flatMap(s=>s.values.filter(x=>x!==null));
   const stacked=series.filter(s=>s.style==="stack");if(stacked.length)for(let i=0;i<n;i++)vals.push(stacked.reduce((t,s)=>t+(s.values[i]??0),0));
   let lo=Math.min(0,...vals),hi=Math.max(0,...vals);if(hi===lo)hi=lo+1;
   axis[a]={lo,hi,y:x=>bottom-(x-lo)/(hi-lo)*(bottom-top)};
  }
  const bars=m.series.filter(s=>s.style==="bar"),stack=m.series.filter(s=>s.style==="stack"),out=m.series.map(s=>{
   const y=axis[s.axis].y,points=s.values.map((v,i)=>v===null?null:{x:center(i),y:y(v),index:i,value:v}),rects=[],paths=[];
   if(s.style==="bar"||s.style==="stack")for(const q of points.filter(Boolean)){
    const i=q.index,w=step*.65/(s.style==="bar"?bars.length:1),j=bars.indexOf(s),offset=s.style==="stack"?stack.slice(0,stack.indexOf(s)).reduce((t,z)=>t+(z.values[i]??0),0):0;
    const start=y(offset),end=y(offset+q.value);rects.push({index:i,value:q.value,x:center(i)+(s.style==="bar"?(j-(bars.length-1)/2)*w:0)-w/2,y:Math.min(start,end),width:w*.9,height:Math.abs(start-end)});
   }else{let path="";for(const q of points){if(!q){if(path)paths.push(path);path="";continue;}path+=(path?" L":"M")+q.x+" "+q.y;}if(path)paths.push(path);}
   return {...s,points,rects,paths};
  });
  return {left,right,top,bottom,step,axes:Object.fromEntries(Object.entries(axis).map(([k,a])=>[k,{lo:a.lo,hi:a.hi,zero:a.y(0)}])),series:out,hasData:known.length>0};
 }
 function mount(root,b,e,selection,callbacks){
  const fail=()=>{root?.replaceChildren?.();return null};
  try{
   if(!root?.ownerDocument||!callbacks||!["select","exportAction","checkCurrent"].every(k=>typeof callbacks[k]==="function"))return fail();
   const v=client.view(b,e,selection);if(!v)return fail();
   const d=root.ownerDocument,el=(tag,cls="",t)=>{const a=d.createElement(tag);if(cls)a.className=cls;if(t!==undefined)a.textContent=String(t);return a},sv=(tag,attrs)=>{const a=d.createElementNS("http://www.w3.org/2000/svg",tag);for(const [k,x] of Object.entries(attrs))a.setAttribute(k,String(x));return a};
   let dead=false,busy=false;const controls=[],states={},page=el("section","recon-view stack reconciliation-audit");page.setAttribute("data-reconciliation-audit","");
   const live=()=>{try{return !dead&&!busy&&callbacks.checkCurrent()===true}catch{return false}};
   const button=(p,label,attr,value,fn,off=()=>false)=>{const a=el("button","",label);a.type="button";a.setAttribute(attr,value);a.addEventListener("click",()=>{if(live()&&!off())fn()});p.append(a);controls.push({a,off});return a};
   const head=el("header","rc-head"),intro=el("div");intro.append(el("h1","","Сопоставления 1С и рег."),el("p","muted",v.notice),el("p","muted","Период: "+v.period));head.append(intro);
   const label=el("label","rc-salon","Салон"),sel=el("select");sel.setAttribute("aria-label","Салон");sel.setAttribute("data-recon-salon","");
   for(const [group,title] of [["own","Закреплённые салоны"],["near","Смежные салоны · тот же адрес, другой бренд"]]){
    const options=v.filters.filter(f=>f.group===group);if(!options.length)continue;const og=el("optgroup");og.setAttribute("label",title);
    for(const f of options){const o=el("option","",f.label);o.value=f.code;og.append(o)}sel.append(og);
   }
   sel.value=selection;sel.addEventListener("change",()=>{if(live()&&v.filters.some(f=>f.code===sel.value))callbacks.select(sel.value);else sel.value=selection});controls.push({a:sel,off:()=>false});label.append(sel);
   if(v.selectionKind==="near-shop"){const parent=v.filters.find(f=>f.code===v.filters.find(f=>f.code===selection).parent);label.append(el("small","rc-near-tip","Рядом: "+parent.label+" · не входит в итог территории"))}
   head.append(label);page.append(head);
   const displayScope={...e,actions:{chart:false,card:false,text:true,xlsx:false}};
   function table(t){const wrap=el("div","tbl mtable rc-table");wrap.tabIndex=0;wrap.setAttribute("role","region");wrap.setAttribute("aria-label",t.title);const a=el("table","rc-t"),h=el("thead"),tr=el("tr"),body=el("tbody");for(const x of t.headers){const th=el("th","",x);th.setAttribute("scope","col");tr.append(th)}h.append(tr);
    for(const row of t.rows){const r=el("tr");row.forEach((x,i)=>{const c=el(i===0?"th":"td",typeof x==="number"?"num":x===null?"muted":"",fmt(x));if(i===0)c.setAttribute("scope","row");r.append(c)});body.append(r)}a.append(h,body);wrap.append(a);return wrap;}
   function chart(card,panel){
    const m=chartModel(v,panel),g=geometry(m);if(!g){card.append(el("p","muted","Нет дат для графика"));return null}
    const box=el("div","rp-chart chart"),legend=el("div","rp-cl rc-legend"),plot=el("div","rc-plot chart-plot"),svg=sv("svg",{viewBox:"0 0 640 224",preserveAspectRatio:"xMidYMid meet","aria-hidden":"true"}),detail=el("output","chart-detail"),axis=el("div","chart-axis");
    const color={traffic:"var(--muted)",sim1c:"var(--blue)",conversion:"var(--orange)",plan:"var(--pink)",planConv:"var(--purple)",active:"var(--green)",inactive:"var(--orange)",operatorTotal:"var(--blue)"};
    for(const s of g.series){const item=el("span");const sw=el("i","rc-key");sw.setAttribute("style","background:"+color[s.key]);item.append(sw,el("span","",s.label));legend.append(item)}
    for(let i=0;i<5;i++){const y=g.top+(g.bottom-g.top)*i/4;svg.append(sv("line",{x1:g.left,x2:g.right,y1:y,y2:y,class:"chart-grid"}));for(const [k,a] of Object.entries(g.axes)){const t=sv("text",{x:k==="count"?g.left-5:g.right+5,y:y+4,"text-anchor":k==="count"?"end":"start",fill:"currentColor","font-size":"10"});t.textContent=String(Number((a.hi-(a.hi-a.lo)*i/4).toPrecision(4)));svg.append(t)}}
    const highlight=sv("rect",{x:g.left,y:g.top,width:g.step,height:g.bottom-g.top,class:"chart-highlight"});svg.append(highlight);
    for(const s of g.series){for(const r of s.rects)svg.append(sv("rect",{x:r.x,y:r.y,width:r.width,height:r.height===0?2:r.height,fill:color[s.key],"data-index":r.index,"data-series":s.key}));for(const path of s.paths)svg.append(sv("path",{d:path,fill:"none",stroke:color[s.key],"stroke-width":2,"stroke-dasharray":s.style==="dashed"?"4 4":"none"}));if(!["bar","stack"].includes(s.style))for(const p of s.points.filter(Boolean))svg.append(sv("circle",{cx:p.x,cy:p.y,r:3,fill:color[s.key],"data-index":p.index,"data-series":s.key}))}
    const cursor=sv("line",{x1:0,x2:0,y1:g.top,y2:g.bottom,class:"chart-cursor"});svg.append(cursor);plot.append(svg);axis.append(el("span","",m.labels[0]),el("span","",m.labels.at(-1)));
    plot.tabIndex=0;plot.setAttribute("role","slider");plot.setAttribute("aria-label","Выбор дня · "+titles[panel]);plot.setAttribute("aria-valuemin","1");plot.setAttribute("aria-valuemax",m.labels.length);
    let index=m.labels.length-1,locked=false;
    const apply=(i,l)=>{if(!Number.isSafeInteger(i)||i<0||i>=m.labels.length||typeof l!=="boolean")return false;index=i;locked=l;const x=g.left+g.step*(i+.5);highlight.setAttribute("x",g.left+g.step*i);cursor.setAttribute("x1",x);cursor.setAttribute("x2",x);detail.textContent=m.labels[i]+" · "+m.detail.map(s=>s.label+": "+fmt(s.values[i])).join(" · ")+(l?" · День зафиксирован":"");plot.setAttribute("aria-valuenow",i+1);plot.setAttribute("aria-valuetext",detail.textContent);plot.dataset.selected=String(i+1);plot.dataset.locked=String(l);return true};
    const choose=(i,l)=>live()&&apply(Math.max(0,Math.min(m.labels.length-1,i)),l);
    const at=ev=>{const r=svg.getBoundingClientRect?.();if(!r||!(r.width>0)||!Number.isFinite(ev.clientX))return null;return Math.floor(((ev.clientX-r.left)*640/r.width-g.left)/g.step)};
    plot.addEventListener("pointermove",ev=>{const i=at(ev);if(i!==null&&!locked&&ev.pointerType!=="touch")choose(i,false)});
    plot.addEventListener("pointerleave",()=>{if(!locked)choose(m.labels.length-1,false)});
    plot.addEventListener("click",ev=>{const i=at(ev);if(i!==null)choose(i,true)});
    plot.addEventListener("keydown",ev=>{let i=index,l=locked;if(["ArrowRight","ArrowUp"].includes(ev.key))i++;else if(["ArrowLeft","ArrowDown"].includes(ev.key))i--;else if(ev.key==="Home")i=0;else if(ev.key==="End")i=m.labels.length-1;else if(ev.key==="Enter"||ev.key===" ")l=true;else if(ev.key==="Escape"){i=m.labels.length-1;l=false}else return;ev.preventDefault();choose(i,l)});
    const nav=el("div","report-controls chart-controls");button(nav,"‹ День","data-recon-day",panel+":prev",()=>choose(index-1,true));button(nav,"День ›","data-recon-day",panel+":next",()=>choose(index+1,true));button(nav,"Снять фиксацию","data-recon-day",panel+":unlock",()=>choose(m.labels.length-1,false));
    box.append(legend,el("p","muted",panel==="main"?"Левая шкала: количество (чел. и шт.); правая: %":"Шкала: шт. · неполные регистрации отмечены в таблице"),plot,axis,detail,nav);if(!g.hasData)box.append(el("p","muted","Нет наблюдаемых значений"));card.append(box);apply(index,false);
    return {plot,apply,get:()=>({index,locked})};
   }
   for(const panel of panels){
    const m=client.exportModel(b,displayScope,selection,panel,"text");if(!m)return fail();const card=el("article","card rp-dir rc-panel stack"),body=el("div","stack"),rail=el("div","report-controls export-controls");card.setAttribute("data-recon-panel",panel);rail.setAttribute("role","group");rail.setAttribute("aria-label","Экспорт · "+titles[panel]);body.append(el("h2","",titles[panel]),el("p","muted",panel==="alert"?"Закреплённая территория · последние 7 дней":v.selectionLabel));
    if(panel==="alert"){body.append(el("p","rc-alert-copy",v.alert.state==="unknown"?"Недостаточно данных для оценки":v.alert.state==="observed-hits"?"Наблюдаемые случаи · полнота не подтверждена":"В наблюдаемой выборке случаев нет · полнота не подтверждена"),table(m.summary),table(m.table))}
    else{
     const kp=el("div","rc-kp num");for(const [name,value] of m.summary.rows){const a=el("div");a.append(el("span","",name),el("b","",fmt(value)));kp.append(a)}body.append(kp);
     if(panel==="operator"&&["active","inactive","simOp"].some(k=>v.series[k].some(d=>d.sourceStatus==="stale")))body.append(el("p","rp-note","Выгрузка оператора за прошлый период; текущие регистрации не подтверждены."));
     if(panel==="main"&&v.selectedLegacyReferences.traffic.basis==="withheld-unverified-aggregate")body.append(el("p","rp-note","Итоговая строка трафика не подтверждена; наблюдения отдельно в таблице."));
     if(panel==="main"&&e.canPlan){const p=b.projections.find(x=>x.selection===selection).selectedTotals.planConv,r=v.selectedLegacyReferences.planConv;body.append(el("p","rp-note","План конверсии: "+fmt(r.basis)+" · "+fmt(p.sourceStatus)+" · наблюдаемая оценка "+fmt(p.observedWeightedReference)+" · салонов в оценке "+p.eligible+" / "+(p.eligible+p.unknown)))}
     const chartState=chart(body,panel);states[panel]={chart:chartState,pages:{}};
     const group=el("div","stack"),toggle=button(body,"Таблица по датам","data-recon-table",panel,()=>{group.hidden=!group.hidden;toggle.setAttribute("aria-expanded",String(!group.hidden))});toggle.setAttribute("aria-expanded","true");group.append(table(m.chart),table(m.table));body.append(group);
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

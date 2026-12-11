'use strict';
// Isolated adapter for the existing shared print and workbook engine; no DOM actions or live deployment.
const client=require('./management-reconciliation-client-c2c.cjs');
const {interactionContext}=require('./management-reconciliation-chart-c2c.cjs');
function makeExport(client){
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const safeCell=x=>x===null||typeof x==="number"&&Number.isFinite(x)||typeof x==="string"&&x.length<=32767&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(x);
 const copy=x=>JSON.parse(JSON.stringify(x));
 const validTable=t=>t&&typeof t.title==="string"&&Array.isArray(t.headers)&&t.headers.length>0&&t.headers.every(safeCell)&&Array.isArray(t.rows)&&t.rows.every(r=>Array.isArray(r)&&r.length===t.headers.length&&r.every(safeCell));
 function neutral(b,e,s,panel,kind){
  const m=client.exportModel(b,e,s,panel,kind);
  if(!m||!validTable(m.table)||!validTable(m.summary)||m.chart&&!validTable(m.chart)||!m.context.every(safeCell))return null;
  // Preserve scalar plan-conversion provenance separately from day-level chart data.
  if(panel==="main"&&e.canPlan){
   const v=client.view(b,e,s),p=b.projections.find(x=>x.selection===s),r=v.selectedLegacyReferences.planConv,c=p.selectedTotals.planConv;
   m.summary.rows.push(["План конверсии · основание",r.basis],["План конверсии · статус источника",c.sourceStatus],["План конверсии · взвешенная наблюдаемая оценка, %",c.observedWeightedReference],["План конверсии · салонов в оценке",c.eligible],["План конверсии · салонов вне оценки",c.unknown],["План конверсии · подтверждённое значение",null]);
  }
  return m;
 }
 const safeText=v=>v===null?"—":typeof v==="number"?String(v):(/^[=+\-@\t\r]/.test(String(v).trimStart())?"'":"")+String(v).replace(/[\t\r\n]/g," ");
 function text(m){return [m.title,...m.context,...[m.chart,m.table,m.summary].filter(Boolean).flatMap(t=>[t.title,t.headers.map(safeText).join("\t"),...t.rows.map(r=>r.map(safeText).join("\t"))])].join("\n")}
 // Shared workbook supports at most two worksheets. Preserve all sections as typed rows.
 function workbookModel(m){
  const width=Math.max(m.table.headers.length,m.summary.headers.length);
  const pad=r=>Array.from({length:width},(_,i)=>i<r.length?r[i]:null);
  return {...m,table:{title:m.table.title,headers:pad(m.table.headers),rows:[...m.table.rows.map(pad),pad([]),pad([m.summary.title]),pad(m.summary.headers),...m.summary.rows.map(pad)]},summary:null};
 }
 function chartPages(m){
  if(!m.chart||!m.chart.rows.length)return [];
  // One series per page: existing print engine has one scale and only three fixed colors.
  // Never combine percentages and counts or use indistinguishable colored lines.
  return m.chart.headers.slice(1).map((label,i)=>({
   label,index:i+1,unit:label.includes("%")?"%":label==="Трафик"||label==="План трафика"?"чел.":"шт.",
   values:m.chart.rows.map(r=>r[i+1]),labels:m.chart.rows.map(r=>r[0])
  }));
 }
 function cardPages(m){
  const pages=[];
  for(const [section,t] of [["chart-data",m.chart],["coverage",m.table],["summary",m.summary]]){
   if(!t)continue;
   const k=Math.min(section==="coverage"&&t.headers[0]==="Дата"?2:1,t.headers.length),identity=Array.from({length:k},(_,i)=>i),rest=Array.from({length:t.headers.length-k},(_,i)=>i+k);
   const bands=[];for(let i=0;i<rest.length;i+=5-k)bands.push([...identity,...rest.slice(i,i+5-k)]);
   if(!bands.length)bands.push(identity);
   for(let band=0;band<bands.length;band++)for(let start=0;start<Math.max(1,t.rows.length);start+=12){
    const columns=bands[band],end=Math.min(start+12,t.rows.length);
    pages.push({section,band,bandCount:bands.length,start,end,columns,table:{title:t.title,headers:columns.map(i=>t.headers[i]),rows:t.rows.slice(start,end).map(r=>columns.map(i=>r[i]))}});
   }
  }
  return pages;
 }
 function pageInfo(b,e,s,panel,kind){
  try{const m=neutral(b,e,s,panel,kind);if(!m||!["card","chart"].includes(kind))return null;
   const p=kind==="card"?cardPages(m):chartPages(m);
   return {total:p.length,pages:p.map((x,i)=>kind==="card"?{page:i,section:x.section,band:x.band,start:x.start,end:x.end,columns:x.columns.slice()}:{page:i,series:x.label,unit:x.unit,index:x.index})};
  }catch{return null}
 }
 const fail=(format,state,extra={})=>({state,format,...extra});
 function exportFor(b,e,s,panel,kind,page,engine,geometry,doc,interaction=null){
  try{
   const m=neutral(b,e,s,panel,kind);if(!m)return null;
   const picked=interactionContext(client.view(b,e,s),panel,interaction);if(!picked)return null;m.context.push(...picked.lines);
   if(kind==="text")return page===null?text(m):null;
   if(kind==="xlsx"){
    if(page!==null||!engine||typeof engine.workbook!=="function")return null;
    const w=workbookModel(m),tabs=[w.chart,w.table].filter(Boolean);
    if(tabs.some(t=>t.rows.length+w.context.length+3>1048576||t.headers.length>16384)||tabs.reduce((n,t)=>n+(t.rows.length+1)*t.headers.length,0)>1000000)return fail(kind,"size_limit");
    try{const bytes=engine.workbook(w);return bytes instanceof Uint8Array&&bytes.length>0?{state:"ready",format:kind,bytes}:fail(kind,"engine_error");}catch{return fail(kind,"engine_error")}
   }
   if(!["chart","card"].includes(kind)||!engine||typeof engine.image!=="function"||!doc||typeof geometry!=="function")return null;
   const pages=kind==="card"?cardPages(m):chartPages(m);
   if(!pages.length)return page===null?fail(kind,"no_data"):null;
   if(!Number.isSafeInteger(page)||page<0||page>=pages.length)return null;
   const p=pages[page],meta={page,total:pages.length};
   let input;
   if(kind==="card"){
    Object.assign(meta,{section:p.section,band:p.band,start:p.start,end:p.end,columns:p.columns.slice()});
    const section=[p.table.title,"Строки: "+(p.end?p.start+1:0)+"–"+p.end,"Группа столбцов "+(p.band+1)+" из "+p.bandCount].join(" · ");
    input={...m,context:[...m.context,"Страница "+(page+1)+" из "+pages.length,section],chart:null,table:p.table,summary:null,selected:null,m:null};
   }else{
    Object.assign(meta,{series:p.label,unit:p.unit,index:p.index});
    const g={labels:p.labels,series:[{id:"fact",label:p.label,style:"line",values:p.values}],unit:p.unit,kind:"comparison",subject:p.label,defaultIndex:picked.index??p.labels.length-1,asOf:p.labels.at(-1)};
    if(!geometry(g))return fail(kind,"engine_error",meta);
    // Single series, actual units in title, no fake zero for missing observations.
    input={...m,context:[...m.context,"График "+(page+1)+" из "+pages.length,"Единица: "+p.unit,...(p.values.every(x=>x===null)?["Нет наблюдаемых значений"]:[])],chart:{title:p.label+" · "+p.unit,headers:["Дата",p.label],rows:p.labels.map((d,i)=>[d,p.values[i]])},table:{title:"Данные",headers:["Дата",p.label],rows:[]},summary:null,selected:g.defaultIndex,m:g};
   }
   try{
    const canvas=engine.image(input,kind,doc,geometry);
    if(!canvas||!Number.isSafeInteger(canvas.width)||!Number.isSafeInteger(canvas.height)||canvas.width<=0||canvas.height<=0)return fail(kind,"engine_error",meta);
    if(canvas.width>4096||canvas.height>8192||canvas.width*canvas.height>16000000)return fail(kind,"size_limit",meta);
    return {state:"ready",format:kind,...meta,canvas};
   }catch(err){return fail(kind,err?.message==="size"?"size_limit":"engine_error",meta)}
  }catch{return null}
 }
 return {exportFor,pageInfo};
}
module.exports=makeExport(client);

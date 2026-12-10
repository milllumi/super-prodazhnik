'use strict';
const combined=require('./management-analytics-combined-b6c.cjs');
// Isolated export adapter, explicit card pagination and hard limits; never truncates data.
function exportFor(d,s,q,section,kind,rights,page,engine,geometry,doc,interaction=null){
 try{
 const m=combined.model(d,s,q,section,kind,rights,interaction);if(!m)return null;
 if(kind==='text'){if(page!==null)return null;return combined.exportText(d,s,q,section,rights,interaction);}
 if(kind==='xlsx'){
  if(page!==null||!engine||typeof engine.workbook!=='function')return null;
  const tabs=[m.chart,m.table].filter(Boolean);if(tabs.some(t=>t.rows.length+m.context.length+3>1048576||t.headers.length>16384)||tabs.reduce((n,t)=>n+(t.rows.length+1)*t.headers.length,0)>1000000)return {state:'size_limit',format:'xlsx',suggestion:'Уточните фильтр или используйте текст'};
  const bytes=engine.workbook(m);return bytes instanceof Uint8Array?{state:'ready',format:'xlsx',bytes}:null;
 }
 if(!['chart','card'].includes(kind)||!engine||typeof engine.image!=='function'||typeof geometry!=='function'||!doc)return null;
 if(kind==='chart'){if(page!==null||!m.m||!geometry(m.m))return null;return {state:'ready',format:'chart',canvas:engine.image(m,kind,doc,geometry)};}
 // The shared table-only renderer has exactly five column widths. Repeat identity
 // columns in each horizontal band, and never slice a cell or silently drop a row.
 const t=m.table,keys=['staff','staffSalons','risk','tariffSalons'].includes(section)?2:1,identity=Array.from({length:Math.min(keys,t.headers.length)},(_,i)=>i),rest=Array.from({length:Math.max(0,t.headers.length-identity.length)},(_,i)=>i+identity.length),bands=[];
 for(let i=0;i<rest.length;i+=5-identity.length)bands.push([...identity,...rest.slice(i,i+5-identity.length)]);
 if(!bands.length)bands.push(identity);
 const chunks=Math.max(1,Math.ceil(t.rows.length/12)),total=bands.length*chunks;
 if(!Number.isSafeInteger(page)||page<0||page>=total)return null;
 const band=Math.floor(page/chunks),chunk=page%chunks,cols=bands[band],start=chunk*12,end=Math.min(start+12,t.rows.length);
 const table={title:t.title,headers:cols.map(i=>t.headers[i]),rows:t.rows.slice(start,end).map(r=>cols.map(i=>r[i]))};
 const context=[...m.context,'Страница '+(page+1)+' из '+total+' · строки '+(t.rows.length?start+1:0)+'–'+end+' из '+t.rows.length,'Группа столбцов '+(band+1)+' из '+bands.length];
 // Card uses the chart only on the first page; all other pages retain full context.
 const first=page===0&&m.chart!==null,p={...m,context,table,chart:first?m.chart:null,m:first?m.m:null,selected:first?m.selected:null};
 try{return {state:'ready',format:'card',page,total,start,end,columns:cols,canvas:engine.image(p,'card',doc,geometry)};}
 catch(_){return {state:'size_limit',format:'card',page,total,start,end,columns:cols,suggestion:'Карточка не помещается. Используйте Excel или текст; данные не сокращены.'};}
 }catch(_){return null;}
}
function pageInfo(d,s,q,section,rights){
 const m=combined.model(d,s,q,section,'card',rights);if(!m)return null;
 const k=['staff','staffSalons','risk','tariffSalons'].includes(section)?2:1,n=m.table.headers.length,keys=Math.min(k,n),bands=Math.max(1,Math.ceil((n-keys)/(5-keys))),chunks=Math.max(1,Math.ceil(m.table.rows.length/12));return {rows:m.table.rows.length,columns:n,bands,chunks,total:bands*chunks};
}
module.exports={exportFor,pageInfo};

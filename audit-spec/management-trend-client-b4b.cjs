'use strict';
// v59h2b4b: isolated trend selection + typed export. No transport or grants.
const {trend}=require('./management-trend-b4a.cjs');
const kinds=['chart','card','text','xlsx'],own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const exact=(o,k)=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const rightsOK=r=>exact(r,kinds)&&kinds.every(k=>typeof r[k]==='boolean');
const indexOK=i=>Number.isSafeInteger(i)&&i>=0&&i<31;
function state(snapshot,scope,request,interaction=null){
 const v=trend(snapshot,scope,request);if(!v)return null;
 const i=interaction===null?v.chart.defaultIndex:interaction.index,locked=interaction===null?false:interaction.locked;
 if(interaction!==null&&(!exact(interaction,['index','locked'])||!indexOK(i)||typeof locked!=='boolean'))return null;
 return {...v,interaction:{index:i,locked},selectedPoint:v.points[i]};
}
function transition(snapshot,scope,request,current,event){
 const v=state(snapshot,scope,request,current);
 if(!v||!event||typeof event!=='object')return null;
 const {index,locked}=v.interaction;
 if(exact(event,['type'])&&['leave','unlock'].includes(event.type))return event.type==='unlock'||!locked?{index:v.chart.defaultIndex,locked:false}:{index,locked};
 if(!exact(event,['type','index'])||!indexOK(event.index)||!['hover','lock','keyboard'].includes(event.type))return null;
 if(event.type==='hover'&&locked)return {index,locked};
 return {index:event.index,locked:event.type==='lock'||locked};
}
function model(snapshot,scope,request,interaction,kind,rights){
 if(!rightsOK(rights)||!kinds.includes(kind)||!rights[kind])return null;
 const v=state(snapshot,scope,request,interaction);if(!v)return null;
 const selected=v.interaction.index,p=v.selectedPoint;
 const chart={title:'По дням · '+v.chart.subject,headers:['Дата',...v.chart.series.map(s=>s.label+' ('+v.unit+')')],rows:v.points.map((p,i)=>[p.date,...v.chart.series.map(s=>s.values[i])])};
 const headers=['Дата','Наблюдения за день','Накоплено наблюдений','Известно','Ожидалось','Накоплено известных','Накоплено ожидаемых',...(scope.canPlan?['Календарный ориентир']:[]),'Статус'];
 const table={title:'Наблюдения · '+v.unit,headers,rows:v.points.map(p=>[p.date,p.observedDaily,p.observedCumulative,p.known,p.expected,p.cumulativeKnown,p.cumulativeExpected,...(scope.canPlan?[p.calendarTarget]:[]),!p.historical?'Будущая дата':p.known===0?'Нет наблюдений за день':p.unknown?'Неполные наблюдения':'Наблюдения · факт не подтверждён'])};
 const context=[v.notice,'Период: '+v.period+' · Источник: '+v.asOf,'Выбор: '+v.chart.subject,'Выбранная дата: '+p.date+' · '+(v.interaction.locked?'зафиксирована':'не зафиксирована'),'Единица: '+v.unit,'Ряд: '+v.mode];
 return {title:'SUPER PROдажник · По дням · аудит',context,chart,table,selected,m:v.chart};
}
const safe=x=>x===null?'—':typeof x==='number'?String(x):(/^[=+\-@\t\r\n]/.test(String(x).trimStart())?"'":"")+String(x).replace(/[\t\r\n]/g,' ');
function exportFor(snapshot,scope,request,interaction,kind,rights,engine,doc,geometry){
 const m=model(snapshot,scope,request,interaction,kind,rights);if(!m)return null;
 if(kind==='text')return [m.title,...m.context,...[m.chart,m.table].flatMap(t=>[t.title,t.headers.map(safe).join('\t'),...t.rows.map(r=>r.map(safe).join('\t'))])].map(s=>s.replace(/[\r\n]/g,' ')).join('\n');
 if(kind==='xlsx')return engine&&typeof engine.workbook==='function'?engine.workbook(m):null;
 if(!engine||typeof engine.image!=='function'||typeof geometry!=='function'||!doc)return null;
 // Compact card keeps all coverage fields and avoids canvas size limit.
 const table={title:m.table.title,headers:['Дата','День / накоплено','Покрытие дня','Покрытие накопления','Ориентир / статус'],rows:m.table.rows.map(r=>[r[0],safe(r[1])+' / '+safe(r[2]),safe(r[3])+' / '+safe(r[4]),safe(r[5])+' / '+safe(r[6]),(scope.canPlan?safe(r[7])+' · ':'')+r.at(-1)])};
 return engine.image({...m,table},kind,doc,geometry);
}
module.exports={state,transition,model,exportFor};

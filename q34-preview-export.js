/* v59g3b: typed preview export, local only. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.Q34PreviewExport=factory();})(typeof globalThis==='object'?globalThis:this,function factory(){
 'use strict';
 const finite=Number.isFinite,keys=['phones','acc','serv','sim','ins'],labels={phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',sim:'SIM',ins:'Страховки',credRev:'Кредитная выручка',creditApps:'Кредитные заявки',sellOut:'Sell-out',combo:'Комбо',bp:'Кнопочные телефоны',packages:'Пакеты',insuranceShare:'Доля страхования',sim1:'SIM 1',sim2:'SIM 2',simT:'SIM всего',mnp:'MNP',shpd:'ШПД'};
 const units={rub:'₽',count:'шт.',percent:'%'},num=v=>finite(v)?v:null,day=(d,i)=>String(i+1).padStart(2,'0')+'.'+d.period.slice(5),unit=k=>k==='sim'?'шт.':'₽';
 const fmt=v=>v===null?'Нет данных':typeof v==='number'?v.toLocaleString('ru-RU',{maximumFractionDigits:2}):String(v);
 function model(d,m,metric,selected,tableDay){
  if(!d||!m||!Number.isInteger(selected)||selected<0||selected>=m.labels.length||!Array.isArray(d.shops)||!labels[metric])return null;
  const title='SUPER PROдажник · '+(d.pointView===true?'Мой салон':({dayres:'Итоги дня',dayplan:'План день',eco:'Экономические KPI',op:'Операторские KPI'}[d.section??d.kind]??'KPI'));
  const chart={title:'График · '+m.subject+' · '+labels[metric],headers:['Дата / салон',...m.series.map(s=>s.label+' ('+m.unit+')')],rows:m.labels.map((v,i)=>[v,...m.series.map(s=>num(s.values[i]))])};
  let table;
  if(d.section==='dayres'){
   if(!Number.isInteger(tableDay)||tableDay<0||tableDay>=d.day)return null;
   table={title:'Факт за '+day(d,tableDay),headers:['Салон',...keys.map(k=>labels[k]+' ('+unit(k)+')')],rows:d.shops.map(s=>[s.name,...keys.map(k=>num(s.directions[k]?.actual?.[tableDay]))])};
  }else if(d.section==='dayplan'){
   table={title:'План день · подтверждённые значения и оценки',headers:['Салон','Показатель','Ед.',...Array.from({length:d.day},(_,i)=>[day(d,i)+' план',day(d,i)+' оценка']).flat()],rows:d.shops.flatMap(s=>keys.map(k=>[s.name,labels[k],unit(k),...Array.from({length:d.day},(_,i)=>{const a=s.directions[k]?.[i];return [a?.verified===true?num(a.value):null,a?.verified===false?num(a.estimate):null];}).flat()]))};
  }else table={title:'План и факт по KPI',headers:['Салон','Показатель','Ед.','План','Факт'],rows:d.shops.flatMap(s=>Object.entries(s.metrics).map(([k,v])=>[s.name,labels[k]??k,units[v.unit]??'',num(v.plan),num(v.fact)]))};
  const context=['ТЕСТОВЫЕ ДАННЫЕ · не начисление зарплаты','Период: '+d.period+' · Источник на '+d.asOf,'Выбранная точка: '+m.labels[selected]+' · '+m.series.map(s=>s.label+': '+fmt(s.values[selected])+(s.values[selected]===null?'':' '+m.unit)).join(' · ')];
  const missing=(d.missing??[]).map(s=>s.name);if(missing.length)context.push('Не подтверждены: '+missing.join(', '));
  return {title,context,chart,table,selected,m};
 }
 const safeText=v=>fmt(v).replace(/[\r\n\t]+/g,' ');
 function text(m){return [m.title,...m.context,...[m.chart,m.table].filter(Boolean).flatMap(t=>['',t.title,t.headers.map(safeText).join('\t'),...t.rows.map(r=>r.map(safeText).join('\t'))])].join('\n');}
 const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const col=i=>{let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
 function sheet(rows){return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>{const a=col(j)+(i+1);return v===null?'':finite(v)?'<c r="'+a+'"><v>'+String(v)+'</v></c>':'<c r="'+a+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>';}).join('')+'</row>').join('')+'</sheetData></worksheet>';}
 // UTF-8 encoder works in isolated test runner and browser; replace lone surrogates.
 function utf8(s){const a=[];for(const ch of s){let c=ch.codePointAt(0);if(c>=0xd800&&c<=0xdfff)c=0xfffd;if(c<128)a.push(c);else if(c<2048)a.push(192|(c>>6),128|(c&63));else if(c<65536)a.push(224|(c>>12),128|((c>>6)&63),128|(c&63));else a.push(240|(c>>18),128|((c>>12)&63),128|((c>>6)&63),128|(c&63));}return Uint8Array.from(a);}
 const crcTable=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
 const crc=b=>{let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
 function zip(entries){
  const local=[],central=[];let offset=0,size=0;
  const buf=(n,write)=>{const b=new Uint8Array(n),v=new DataView(b.buffer);write((i,x)=>v.setUint16(i,x,true),(i,x)=>v.setUint32(i,x,true));return b;};
  for(const [name,value] of entries){const f=utf8(name),b=utf8(value),c=crc(b);
   const h=buf(30,(w,d)=>{d(0,0x04034b50);w(4,20);w(6,0x800);w(12,33);d(14,c);d(18,b.length);d(22,b.length);w(26,f.length);});
   const ch=buf(46,(w,d)=>{d(0,0x02014b50);w(4,20);w(6,20);w(8,0x800);w(14,33);d(16,c);d(20,b.length);d(24,b.length);w(28,f.length);d(42,offset);});
   local.push(h,f,b);central.push(ch,f);offset+=h.length+f.length+b.length;size+=ch.length+f.length;}
  const end=buf(22,(w,d)=>{d(0,0x06054b50);w(8,entries.length);w(10,entries.length);d(12,size);d(16,offset);});
  const out=new Uint8Array(offset+size+22);let p=0;for(const b of [...local,...central,end]){out.set(b,p);p+=b.length;}return out;
 }
 function workbook(m){
  const tabs=[m.chart,m.table].filter(Boolean);
  const ns='http://schemas.openxmlformats.org',rel=ns+'/package/2006/relationships',office=ns+'/officeDocument/2006/relationships',ss=ns+'/spreadsheetml/2006/main';
  return zip([
   ['[Content_Types].xml','<Types xmlns="'+ns+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+(tabs.length===2?'<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>':'')+'</Types>'],
   ['_rels/.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+office+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
   ['xl/workbook.xml','<workbook xmlns="'+ss+'" xmlns:r="'+office+'"><sheets>'+(m.chart?'<sheet name="График" sheetId="1" r:id="rId1"/><sheet name="Таблица" sheetId="2" r:id="rId2"/>':'<sheet name="Таблица" sheetId="1" r:id="rId1"/>')+'</sheets></workbook>'],
   ['xl/_rels/workbook.xml.rels','<Relationships xmlns="'+rel+'"><Relationship Id="rId1" Type="'+office+'/worksheet" Target="worksheets/sheet1.xml"/>'+(tabs.length===2?'<Relationship Id="rId2" Type="'+office+'/worksheet" Target="worksheets/sheet2.xml"/>':'')+'</Relationships>'],
   ...tabs.map((t,i)=>['xl/worksheets/sheet'+(i+1)+'.xml',sheet([[m.title],...m.context.map(x=>[x]),[t.title],t.headers,...t.rows])])
  ]);
 }
 // Neutral light print style, from the authorized projection, not DOM capture.
 function image(m,kind,doc,geometry){
  if(!m.chart)return tableImage(m,doc);
  const g=geometry(m.m);if(!g)throw Error('chart');
  const chartOnly=kind==='chart',rows=chartOnly?[]:[m.table.headers,...m.table.rows],columns=m.table.headers.length,w=Math.max(1000,chartOnly?1000:columns*150+64);
  if(w>4096||rows.length>300)throw Error('size');
  const canvas=doc.createElement('canvas'),probe=canvas.getContext('2d');if(!probe)throw Error('canvas');
  probe.font='16px sans-serif';const cw=(w-64)/Math.max(1,columns);
  function wrap(s,max){const a=[];let line='';for(const ch of Array.from(String(s))){if(ch==='\n'||line&&probe.measureText(line+ch).width>max){a.push(line);line='';if(ch==='\n')continue;}line+=ch;}a.push(line);return a;}
  const prepared=rows.map(r=>r.map(v=>wrap(fmt(v),cw-18))),heights=prepared.map(r=>Math.max(34,Math.max(...r.map(x=>x.length))*22+12)),context=m.context.flatMap(s=>wrap(s,w-64)),h=500+context.length*22+(chartOnly?0:60+heights.reduce((s,v)=>s+v,0));
  if(h>8192||w*h>16000000)throw Error('size');
  canvas.width=w;canvas.height=h;const c=canvas.getContext('2d'),colors={plan:'#0a84ff',fact:'#249b60',estimate:'#74747b'};
  c.fillStyle='#fff';c.fillRect(0,0,w,h);c.fillStyle='#1d1d1f';c.font='bold 27px sans-serif';c.fillText(m.title,32,42);
  c.font='16px sans-serif';let yy=75;for(const s of context){c.fillText(s,32,yy);yy+=22;}
  c.font='bold 21px sans-serif';c.fillText(m.chart.title,32,yy+22);yy+=40;
  c.save();c.translate(32,yy);c.scale((w-64)/640,1.15);c.strokeStyle='#e2e2e7';c.lineWidth=1;for(let i=0;i<5;i++){const y=g.top+(g.bottom-g.top)*i/4;c.beginPath();c.moveTo(g.left,y);c.lineTo(g.right,y);c.stroke();}
  c.fillStyle='#ededf1';c.fillRect(g.left+g.step*m.selected,g.top,g.step,g.bottom-g.top);c.strokeStyle='#888';c.beginPath();c.moveTo(g.left,g.zero);c.lineTo(g.right,g.zero);c.stroke();
  for(const s of g.series){c.fillStyle=c.strokeStyle=colors[s.id]??'#555';for(const r of s.rects){if(r.height===0)c.fillRect(r.x,g.zero,r.width,2);else c.fillRect(r.x,r.y,r.width,r.height);}
   if(s.style!=='bar'||m.m.kind==='fact'){c.lineWidth=2;c.setLineDash(s.style==='dashed'||m.m.kind==='fact'?[3,5]:[]);for(const path of s.paths)c.stroke(new doc.defaultView.Path2D(path));c.setLineDash([]);for(const q of s.points.filter(Boolean)){c.beginPath();c.arc(q.x,q.y,3.5,0,Math.PI*2);c.fill();}}}
  c.restore();yy+=265;c.font='16px sans-serif';c.fillStyle='#555';c.fillText(m.m.labels[0],32,yy);if(m.m.labels.length>1){c.textAlign='right';c.fillText(m.m.labels.at(-1),w-32,yy);c.textAlign='left';}
  yy+=26;for(const s of m.m.series){c.fillStyle=colors[s.id]??'#555';c.fillText(s.label,32,yy);yy+=22;}
  if(!chartOnly){yy+=20;c.fillStyle='#1d1d1f';c.font='bold 20px sans-serif';c.fillText(m.table.title,32,yy);yy+=15;c.font='16px sans-serif';for(let i=0;i<prepared.length;i++){c.fillStyle=i===0?'#e7e7ed':i%2?'#f7f7fa':'#fff';c.fillRect(32,yy,w-64,heights[i]);c.fillStyle='#1d1d1f';for(let j=0;j<prepared[i].length;j++)prepared[i][j].forEach((s,k)=>c.fillText(s,40+j*cw,yy+22+k*22));yy+=heights[i];}}
  return canvas;
 }
 function tableImage(m,doc){
  const rows=[m.table.headers,...m.table.rows],widths=[190,250,265,280,95],w=widths.reduce((a,b)=>a+b,64);
  if(rows.length>300)throw Error('size');
  const canvas=doc.createElement('canvas'),probe=canvas.getContext('2d');if(!probe)throw Error('canvas');probe.font='16px sans-serif';
  function wrap(value,limit){const a=[];let line='';for(const ch of Array.from(String(value))){if(ch==='\n'||line&&probe.measureText(line+ch).width>limit){a.push(line);line='';if(ch==='\n')continue;}line+=ch;}a.push(line);return a;}
  const heading=wrap(m.title,w-64),context=m.context.flatMap(s=>wrap(s,w-64)),prepared=rows.map(r=>r.map((v,i)=>wrap(fmt(v),widths[i]-16))),heights=prepared.map(r=>Math.max(34,Math.max(...r.map(x=>x.length))*22+12));
  const h=84+heading.length*30+context.length*22+heights.reduce((s,v)=>s+v,0);if(h>8192||w*h>16000000)throw Error('size');canvas.width=w;canvas.height=h;const c=canvas.getContext('2d');
  c.fillStyle='#fff';c.fillRect(0,0,w,h);c.fillStyle='#1d1d1f';c.font='bold 24px sans-serif';let y=38;for(const s of heading){c.fillText(s,32,y);y+=30;}c.font='16px sans-serif';for(const s of context){c.fillText(s,32,y);y+=22;}y+=12;
  for(let i=0;i<prepared.length;i++){c.fillStyle=i===0?'#e7e7ed':i%2?'#f7f7fa':'#fff';c.fillRect(32,y,w-64,heights[i]);c.fillStyle='#1d1d1f';let x=40;for(let j=0;j<prepared[i].length;j++){prepared[i][j].forEach((s,k)=>c.fillText(s,x,y+22+k*22));x+=widths[j];}y+=heights[i];}
  return canvas;
 }
 function mount(host,getModel,geometry,options={}){
  const doc=host.ownerDocument,win=doc.defaultView,bar=doc.createElement('div'),status=doc.createElement('p');bar.className='report-controls export-controls';bar.setAttribute('role','group');bar.setAttribute('aria-label',options.label??'Экспорт отчёта');if(options.tableOnly)bar.classList.add('table-export');status.className='muted export-status';status.setAttribute('role','status');
  let busy=false;
  function download(blob,name){const url=win.URL.createObjectURL(blob),a=doc.createElement('a');a.href=url;a.download=name;doc.body.append(a);a.click();a.remove();win.setTimeout(()=>win.URL.revokeObjectURL(url),1000);}
  for(const [label,desc,id] of [['График','Копировать график как изображение','chart'],['Карточка','Копировать карточку как изображение','card'],['Текст','Копировать текст отчёта','text'],['Excel','Скачать таблицу в Excel','xlsx']]){
   if(options.tableOnly&&id==='chart')continue;
   const b=doc.createElement('button');b.type='button';b.textContent=label;b.title=desc;b.setAttribute('aria-label',desc);b.dataset.export=id;
   b.addEventListener('click',async()=>{if(busy)return;const m=getModel();if(!m){status.textContent='Данные недоступны';return;}busy=true;bar.setAttribute('aria-busy','true');status.textContent='Подготовка…';
    try{if(id==='xlsx'){download(new win.Blob([workbook(m)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'SUPER-demo.xlsx');if(host.isConnected)status.textContent='Excel подготовлен к скачиванию';}
     else if(id==='text'){await win.navigator.clipboard.writeText(text(m));if(host.isConnected)status.textContent='Текст скопирован';}
     else{const canvas=image(m,id,doc,geometry),blob=new Promise((resolve,reject)=>canvas.toBlob(x=>x?resolve(x):reject(Error('PNG')),'image/png'));await win.navigator.clipboard.write([new win.ClipboardItem({'image/png':blob})]);if(host.isConnected)status.textContent='Изображение скопировано';}
    }catch(e){if(host.isConnected)status.textContent='Экспорт не выполнен. Проверьте разрешения браузера или размер отчёта.';}finally{busy=false;bar.removeAttribute('aria-busy');}
   });bar.append(b);
  }host.append(bar,status);
 }
 return Object.freeze({model,text,sheet,workbook,image,mount});
});

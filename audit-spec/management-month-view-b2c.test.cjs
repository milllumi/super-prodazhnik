'use strict';
const fs=require('node:fs'),path=require('node:path');
const a=fs.readFileSync(path.join(__dirname,'management-month-b2a.cjs'),'utf8');
const ui=require('./management-month-view-b2c.cjs'),engine=require('../q34-preview-export.js');
const harness=a.slice(0,a.indexOf('function run('))+a.slice(a.indexOf('function run('),a.indexOf('module.exports=')).replace('const build=(s=snap,t=scope,f=null)=>month(s,t,f),o=build();','exercise(snap,scope,month); return 0;\n const build=(s=snap,t=scope,f=null)=>month(s,t,f),o=build();')+'\nrun();';
function exercise(snap,scope,month){
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;},clone=x=>JSON.parse(JSON.stringify(x));
 const d=month(snap,scope),rights={text:true,xlsx:true,png:true},deny={text:false,xlsx:false,png:false};
 // Independent ZIP local header parser for the existing stored XLSX writer.
 function unzip(bytes){
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out={};
  let pos=0;while(dv.getUint32(pos,true)===0x04034b50){
   const size=dv.getUint32(pos+18,true),len=dv.getUint16(pos+26,true),extra=dv.getUint16(pos+28,true);
   const name=String.fromCharCode(...bytes.slice(pos+30,pos+30+len)),start=pos+30+len+extra;
   const body=bytes.slice(start,start+size);out[name]=decodeURIComponent(Array.from(body,x=>'%'+x.toString(16).padStart(2,'0')).join(''));pos=start+size;
  }return out;
 }
 // Canvas command recorder: verifies geometry, columns and labels, not pixels.
 function mockDoc(){let canvas;const calls=[];const ctx={measureText:s=>({width:String(s).length*8}),fillRect:(...a)=>calls.push(['rect',...a]),fillText:(...a)=>calls.push(['text',...a])};return {calls,createElement(t){if(t!=='canvas')throw Error('canvas');canvas={width:0,height:0,getContext:()=>ctx};return canvas;}};}
 ck(ui.render(d,scope).actions.length===0,'default deny');
 ck(ui.render(d,scope,null,'phones',false,deny).actions.length===0,'deny');
 ck(ui.render(d,scope,null,'phones',false,{text:true,xlsx:false,png:false}).actions.join()==='text','individual rights');
 ck(ui.render(d,scope,'foreign')===null,'foreign filter');
 ck(ui.render(d,scope,null,'phones',false,rights).actions.length===3,'permitted actions');
 const markup=ui.render(d,scope,null,'phones',false,rights).content;
 ck(markup.includes('dm-table')&&markup.includes('dy-heading')&&markup.includes('rb-daily-rail'),'existing classes');
 ck(markup.includes('Наблюдаемые продажи (не факт)')&&markup.includes('полнота выгрузки не подтверждена'),'audit labels');
 ck((markup.match(/<tbody>[\s\S]*?<\/tbody>/)[0].match(/<tr>/g)||[]).length===11,'all salons');
 ck(ui.exportFor(d,scope,null,'phones',false,'xlsx',deny,engine)===null,'xlsx denied');
 ck(ui.exportFor(d,scope,null,'phones',false,'png',null,engine)===null,'png denied');
 ck(ui.exportFor(d,scope,null,'phones',false,'text',deny,engine)===null,'text denied');
 for(const id of ['phones','acc','serv','sim','ins'])for(const selected of [null,scope.shops[0].code])for(const full of [false,true]){
  const h=ui.render(d,scope,selected,id,full,rights);ck(!!h,'render');
  const bytes=ui.exportFor(d,scope,selected,id,full,'xlsx',rights,engine);ck(bytes instanceof Uint8Array&&bytes[0]===80&&bytes[1]===75,'xlsx actual zip bytes');
  const z=unzip(bytes),xml=z['xl/worksheets/sheet1.xml'];ck(Object.keys(z).length===5&&!!xml,'xlsx parts');ck(xml.includes('Наблюдаемые продажи (не факт)')&&!xml.includes('<f>'),'xlsx safe inline strings');ck(xml.includes('<v>0</v>'),'zero numeric');
  const text=ui.exportFor(d,scope,selected,id,full,'text',rights,engine);ck(text.includes('не факт')&&text.includes('—'),'safe text');
  const doc=mockDoc(),canvas=ui.exportFor(d,scope,selected,id,full,'png',rights,engine,doc);ck(canvas.width>0&&canvas.height>0&&canvas.height<=8192,'canvas bounds');ck(doc.calls.filter(x=>x[0]==='text').every(x=>Number.isFinite(x[2])&&Number.isFinite(x[3])),'finite canvas coordinates');
  ck(doc.calls.some(x=>x[0]==='text'&&String(x[1]).includes('Наблюдаемые')),'png observed label');
  if(selected!==null){ck(!xml.includes('Демо 2')&&!text.includes('Демо 2')&&!h.content.match(/<tbody>[\s\S]*?<\/tbody>/)[0].includes('Демо 2'),'selection scoped');}
 }
 const evil=clone(snap),es=clone(scope);evil.shops[0].shop.name='<img src=x onerror=alert(1)>';es.shops[0].name=evil.shops[0].shop.name;
 const e=ui.render(month(evil,es),es).content;ck(!e.includes('<img')&&e.includes('&lt;img'),'escaped markup');
 const bad=clone(d);bad.rows[0].directions.phones.fact=0;ck(ui.render(bad,scope)===null&&ui.exportFor(bad,scope,null,'phones',false,'xlsx',rights,engine)===null,'forged fact rejected');
 console.log('PASS '+n+' management monthly view/export integration assertions');
}
new Function('exercise',harness)(exercise);

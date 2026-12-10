'use strict';
const assert=require('node:assert/strict'),E=require('../q34-preview-export.js');
function exercise(E,eq){
 const d={period:'2026-12',asOf:'03.12.2026',section:'dayres',day:3,shops:[{name:'Демо',code:'001',directions:{phones:{actual:[0,null,-1.25]}}}],missing:[]},m={subject:'Демо',labels:['01.12','02.12','03.12'],series:[{id:'fact',label:'Факт',style:'bar',values:[0,null,-1.25]}],unit:'₽'};
 const o=E.model(d,m,'phones',0,0);eq(o.table.rows[0][1],0);eq(o.chart.rows[1][1],null);eq(o.chart.rows[2][1],-1.25);eq(E.model(d,m,'phones',2,2).table.rows[0][1],-1.25);eq(E.model(d,m,'phones',3,0),null);eq(E.text(o).includes('Нет данных'),true);
 const xml=E.sheet([[0,null,-1.25,'=2+2','<&','001']]);eq(xml.includes('<c r="A1"><v>0</v></c>'),true);eq(xml.includes('r="B1"'),false);eq(xml.includes('<c r="C1"><v>-1.25</v></c>'),true);eq(xml.includes('<f>'),false);eq(xml.includes('&lt;&amp;'),true);eq(xml.includes('>001</t>'),true);
 const zip=E.workbook(o),view=new DataView(zip.buffer);let p=0,count=0;
 function crc(b){let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;}return (c^0xffffffff)>>>0;}
 while(view.getUint32(p,true)===0x04034b50){const size=view.getUint32(p+18,true),nl=view.getUint16(p+26,true),start=p+30+nl+view.getUint16(p+28,true);eq(crc(zip.subarray(start,start+size)),view.getUint32(p+14,true));count++;p=start+size;}
 eq(count,6);eq(view.getUint32(p,true),0x02014b50);eq(view.getUint32(zip.length-22,true),0x06054b50);
 const plan={...d,section:'dayplan',shops:[{...d.shops[0],directions:{phones:[{verified:true,value:0,estimate:null},{verified:false,value:null,estimate:15},{verified:true,value:2,estimate:null}]}}]};
 const pm=E.model(plan,{...m,series:[{id:'plan',label:'План',values:[0,null,2]},{id:'estimate',label:'Оценка',values:[null,15,null]}]},'phones',1,1);
 eq(pm.table.rows[0].slice(3),[0,null,null,15,2,null]);eq(pm.chart.rows[1],['02.12',null,15]);
 return o;
}
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;};const o=exercise(E,eq);const bytes=Buffer.from(E.workbook(o));eq(bytes.includes(Buffer.from('<v>-1.25</v>')),true);eq(bytes.includes(Buffer.from('Факт за 01.12')),true);console.log('PASS '+n+' Q34 preview export assertions');

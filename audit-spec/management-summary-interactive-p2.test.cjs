'use strict';
const ui=require('./management-summary-interactive-p2.cjs'),engine=require('../q34-preview-export.js');
function run(){
 let checks=0,cases=0;const ck=(x,m)=>{checks++;if(!x)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m);
 const dirs=["sim","phones","acc","serv","ins"],shop=[{code:"A",label:"=Demo <img>"},{code:"B",label:"Демо Б"}];
 const scope={role:"TM",period:"2026-12",asOf:"2026-12-11",cutoff:2,shops:shop,canPlan:true},packet={period:scope.period,cutoff:2,horizon:4,cumulative:.4,sourceComplete:false,rows:shop.map((s,i)=>({code:s.code,directions:Object.fromEntries(dirs.map(k=>[k,{monthly:i?0:100,baseDay:10,daily:i?[null,0]:[0,-2]}]))}))};
 function unzip(bytes){const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out={};let p=0;while(dv.getUint32(p,true)===0x04034b50){const size=dv.getUint32(p+18,true),len=dv.getUint16(p+26,true),extra=dv.getUint16(p+28,true),name=String.fromCharCode(...bytes.slice(p+30,p+30+len)),start=p+30+len+extra;out[name]=decodeURIComponent(Array.from(bytes.slice(start,start+size),x=>"%"+x.toString(16).padStart(2,"0")).join(""));p=start+size}return out}
 for(const selection of ["all","A","B"])for(const metric of ["all",...dirs])for(const text of [true,false])for(const xlsx of [true,false]){
  cases++;const m=ui.model(scope,packet,selection,metric),rights={text,xlsx},h=ui.markup(m,scope,rights);
  ck(!!m,"model");eq(m.rows.length,(selection==="all"?2:1)*(metric==="all"?5:1),"row count");eq(m.totals.length,metric==="all"?5:1,"total directions");ck(h.includes("Наблюдаемые")&&h.includes("условный")&&!h.includes("<img"),"status and escape");
  eq(h.includes('data-summary-export="text"'),text,"text right");eq(h.includes('data-summary-export="xlsx"'),xlsx,"xlsx right");
  eq(m.headers.length,11,"historical plus coverage");for(const r of [...m.rows,...m.totals])eq(r.length,11,"all fields");
  const t=ui.text(m);ck(t.includes("Итого · доступная территория")&&t.includes("—"),"export totals unknown");if(selection!=="B")ck(t.includes("'=Demo <img>"),"TSV injection escape");
  const data=engine.workbook(ui.exportModel(m));ck(data instanceof Uint8Array&&data[0]===80&&data[1]===75,"xlsx bytes");const z=unzip(data),xml=z["xl/worksheets/sheet1.xml"];ck(Object.keys(z).length===5&&!!xml,"parts");ck(xml.includes("Прогноз условный")&&xml.includes("горизонт 4")&&!xml.includes("<f>"),"context/safe");eq(xml.includes("<v>0</v>"),[...m.rows,...m.totals].some(r=>r.includes(0)),"zero iff present");
  if(selection==="B")ck(!xml.includes("=Demo")&&!t.includes("=Demo"),"selected export");
 }
 const events={},out=[];let active=true,focuses=0;
 const root={innerHTML:"",addEventListener(k,f){events[k]=f},removeEventListener(k){delete events[k]},contains(){return true},replaceChildren(){this.innerHTML=""},querySelector(){return {focus(){focuses++}}}};
 const mounted=ui.mount(root,scope,packet,{text:true,xlsx:false},()=>active,(k,value,guard)=>{if(!guard())return false;out.push([k,value]);return true},engine);
 ck(root.innerHTML.includes("Сводная таблица"),"mount");
 const target={value:"B",matches:s=>s==="[data-summary-shop]"};events.change({target});ck(root.innerHTML.includes('value="B" selected'),"event filter");eq(focuses,1,"focus restored");
 const b={disabled:false,getAttribute:()=>"text"};events.click({target:{closest:()=>b}});eq(out.length,1,"actual event export");ck(!out[0][1].includes("=Demo"),"selected export");
 ck(!mounted.action("xlsx"),"denied action");ck(!mounted.change("shop","FOREIGN"),"foreign filter");active=false;ck(!mounted.checkSession()&&!root.innerHTML,"revocation clears");active=true;ck(!mounted.change("shop","A")&&!mounted.action("text"),"no resurrection");mounted.destroy();eq(Object.keys(events).length,0,"cleanup");
 eq(ui.model({...scope,role:"RTT"},packet),null,"role");eq(ui.model(scope,packet,"FOREIGN"),null,"scope");eq(ui.model(scope,packet,"A","bad"),null,"direction");
 return {checks,cases};
}
if(require.main===module)console.log(run());
module.exports={run};

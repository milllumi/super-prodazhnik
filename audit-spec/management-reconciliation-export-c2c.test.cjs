'use strict';
const adapter=require('./management-reconciliation-export-c2c.cjs'),client=require('./management-reconciliation-client-c2c.cjs'),{reconcile}=require('./management-reconciliation-refs-c2a.cjs'),engine=require('../q34-preview-export.js'),charts=require('../q34-preview-charts.js');
 function fixture(role,canPlan,cutoff,mode,seed,actions={chart:true,card:true,text:true,xlsx:true}){
  const own=[{code:"A",label:"Тест А"},{code:"B",label:"Тест Б"}],near=role==="TM"?[]:[{code:"C",label:"Тест В",parent:"A"}];
  const e={role,period:"2026-12",cutoff,canPlan,own,near,actions};
  const s={role,period:e.period,asOf:"2026-12-11",cutoff,canPlan,own:own.map(x=>x.code),near:near.map(({code,parent})=>({code,parent}))};
  const auth={role,period:s.period,asOf:s.asOf,own:s.own,canPlan,nearGrants:s.near.map(x=>({...x,relation:"same-address-other-brand",allowed:true}))};
  const codes=[...s.own,...s.near.map(x=>x.code)];
  const source=(k,scalar=false)=>{const status=mode==="stale"&&["traffic","simOp","inactive","active","planConv"].includes(k)?k==="traffic"||scalar?"undated":"stale":"dated";return {status,period:status==="dated"?s.period:status==="stale"?"2026-10":null,asOf:status==="dated"?s.asOf:null,throughDay:status==="dated"?cutoff:0,revision:"private-test-revision",rows:codes.map((code,j)=>({code,identity:"exact",values:Array.from({length:scalar?1:cutoff},(_,i)=>status!=="dated"?null:mode==="partial"&&(i+j+seed)%4===0?null:scalar?seed%2===0?0:10: k==="traffic"?10+j: k==="sim1c"?(i+seed)%3===0?0:2+j:k==="plan"?4+j:k==="active"?3:k==="inactive"?0:5)}))}};
  const fields=["sim1c","traffic","simOp","inactive","active",...(canPlan?["plan"]:[])],packet={period:s.period,cutoff,sourceComplete:false,series:Object.fromEntries(fields.map(k=>[k,source(k)])),...(canPlan?{conversion:source("planConv",true)}:{})};
  const agg=k=>mode==="stale"||mode==="partial"?{state:"unverified",period:null,asOf:null,revision:null,coveredCodes:null,values:null}:{state:mode==="named"?"verified":"absent",period:s.period,asOf:s.asOf,revision:"private-test-revision",coveredCodes:s.own,values:mode==="named"?Array.from({length:k==="planConv"?1:cutoff},(_,i)=>k==="planConv"?5:k==="traffic"?21:i===0?null:11):null};
  const a=role==="TM"?Object.fromEntries(["traffic",...(canPlan?["plan","planConv"]:[])].map(k=>[k,agg(k)])):null;
  const bundle={format:"reconciliation-audit-bundle-v1",projections:["all",...codes].map(k=>reconcile(s,packet,auth,a,k))};
  return {e,bundle};
 }
function run(adapter,client,reconcile,engine,charts,fixture){
 let checks=0,workbooks=0,cards=0,images=0,cases=0;
 const ck=(ok,msg)=>{checks++;if(!ok)throw Error(checks+" "+msg)};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),eq=(a,b,msg)=>ck(same(a,b),msg);
 const decode=b=>decodeURIComponent(Array.from(b,x=>"%"+x.toString(16).padStart(2,"0")).join(""));
 const crc=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=c&1?(c>>>1)^0xedb88320:c>>>1;}return (c^0xffffffff)>>>0;};
 function unzip(b){const dv=new DataView(b.buffer,b.byteOffset,b.byteLength),u16=i=>dv.getUint16(i,true),u32=i=>dv.getUint32(i,true),out=new Map(),locals=new Map();let i=0;while(u32(i)===0x04034b50){const off=i,n=u16(i+26),extra=u16(i+28),size=u32(i+18),name=decode(b.slice(i+30,i+30+n)),data=b.slice(i+30+n+extra,i+30+n+extra+size);ck(u16(i+8)===0&&u32(i+22)===size&&crc(data)===u32(i+14),"stored CRC");ck(!out.has(name),"unique ZIP entry");out.set(name,decode(data));locals.set(name,off);i+=30+n+extra+size;}const central=i;let entries=0;while(u32(i)===0x02014b50){const n=u16(i+28),extra=u16(i+30),comment=u16(i+32),name=decode(b.slice(i+46,i+46+n));ck(locals.get(name)===u32(i+42),"central offset");entries++;i+=46+n+extra+comment;}ck(u32(i)===0x06054b50&&u16(i+10)===entries&&u32(i+16)===central&&i+22===b.length,"ZIP end");return out;}
 const col=i=>{let s="";for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
 const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
 function sheet(xml,rows){const rr=[...xml.matchAll(/<row r="(\d+)">([\s\S]*?)<\/row>/g)];eq(rr.length,rows.length,"rows");ck(!/<f(?:\s|>)/.test(xml),"no formulas");for(let i=0;i<rows.length;i++){ck(+rr[i][1]===i+1,"row number");const cells=new Map([...rr[i][2].matchAll(/<c r="([A-Z]+\d+)"([^>]*)>([\s\S]*?)<\/c>/g)].map(m=>[m[1],m]));eq(cells.size,rows[i].filter(v=>v!==null).length,"cell count");for(let j=0;j<rows[i].length;j++){const v=rows[i][j],c=cells.get(col(j)+(i+1));ck(v===null?!c:typeof v==="number"?c?.[2]===""&&c[3]==="<v>"+v+"</v>":c?.[2]===' t="inlineStr"'&&c[3]==='<is><t xml:space="preserve">'+esc(v)+"</t></is>","typed cell");}}}
 function doc(){return {defaultView:{Path2D:class{constructor(path){ck(!/NaN|Infinity/.test(path),"finite path");}}},createElement(tag){ck(tag==="canvas","canvas");const c={width:0,height:0,draws:[],getContext(){return ctx;}},ctx={measureText:s=>({width:Array.from(String(s)).length*8}),fillText:(s,x,y)=>{ck(Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&y>=0&&x<=c.width&&y<=c.height,"text origin bounds");c.draws.push(String(s));},fillRect:(...a)=>ck(a.every(Number.isFinite),"finite rect"),beginPath(){},moveTo:(...a)=>ck(a.every(Number.isFinite),"finite move"),lineTo:(...a)=>ck(a.every(Number.isFinite),"finite line"),bezierCurveTo:(...a)=>ck(a.every(Number.isFinite),"finite curve"),stroke(){},save(){},restore(){},translate(){},scale(){},setLineDash(){},arc:(...a)=>ck(a.every(Number.isFinite),"finite arc"),fill(){}};return c;}};}
 function expected(b,e,s,panel){
  const m=client.exportModel(b,e,s,panel,"xlsx");
  if(panel==="main"&&e.canPlan){const p=b.projections.find(p=>p.selection===s),c=p.selectedTotals.planConv,r=p.selectedLegacyReferences.planConv;m.summary.rows.push(["План конверсии · основание",r.basis],["План конверсии · статус источника",c.sourceStatus],["План конверсии · взвешенная наблюдаемая оценка, %",c.observedWeightedReference],["План конверсии · салонов в оценке",c.eligible],["План конверсии · салонов вне оценки",c.unknown],["План конверсии · подтверждённое значение",null]);}return m;
 }
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const cutoff of [0,1,7,10])for(const mode of ["named","partial","stale"]){
  const {bundle:b,e}=fixture(role,canPlan,cutoff,mode,1);e.own[0].label="=Тест & <А>";
  const before=JSON.stringify([b,e]);
  for(const s of b.projections.map(p=>p.selection)){
   cases++;
   for(const panel of ["main","operator","alert"]){
    const m=expected(b,e,s,panel),w=adapter.exportFor(b,e,s,panel,"xlsx",null,engine,charts.geometry,null);
    ck(w?.state==="ready","xlsx");const z=unzip(w.bytes),width=Math.max(m.table.headers.length,m.summary.headers.length),pad=r=>Array.from({length:width},(_,i)=>r[i]??null);
    const tabs=[m.chart,{title:m.table.title,headers:pad(m.table.headers),rows:[...m.table.rows.map(pad),pad([]),pad([m.summary.title]),pad(m.summary.headers),...m.summary.rows.map(pad)]}].filter(Boolean);
    eq(z.size,4+tabs.length,"ZIP entries");tabs.forEach((t,i)=>sheet(z.get("xl/worksheets/sheet"+(i+1)+".xml"),[[m.title],...m.context.map(x=>[x]),[t.title],t.headers,...t.rows]));workbooks++;
    const info=adapter.pageInfo(b,e,s,panel,"card"),covered=new Set(),sections={"chart-data":m.chart,coverage:m.table,summary:m.summary};
    ck(info.total>0,"card pages");
    for(const p of info.pages){
     let captured;const spy={image(input,...args){captured=input;return engine.image(input,...args)}};
     const out=adapter.exportFor(b,e,s,panel,"card",p.page,spy,charts.geometry,doc());
     ck(out?.state==="ready","card");ck(out.canvas.draws.length>0&&out.canvas.width*out.canvas.height<=16000000,"actual renderer");const t=sections[p.section];eq(captured.table.headers,p.columns.map(i=>t.headers[i]),"header band");eq(captured.table.rows,t.rows.slice(p.start,p.end).map(r=>p.columns.map(i=>r[i])),"page cells");ck(captured.context.some(x=>x.includes("Страница "+(p.page+1)+" из "+info.total)),"page context");
     for(let i=p.start;i<p.end;i++)for(const j of p.columns)covered.add(p.section+":"+i+":"+j);cards++;
    }
    eq(covered.size,Object.values(sections).filter(Boolean).reduce((n,t)=>n+t.rows.length*t.headers.length,0),"all table cells covered");
    eq(adapter.exportFor(b,e,s,panel,"card",info.total,engine,charts.geometry,doc()),null,"invalid page");
    const txt=adapter.exportFor(b,e,s,panel,"text",null,engine,charts.geometry,null);ck(typeof txt==="string"&&txt.includes(m.summary.title),"text summary");ck(!txt.includes("private-test-revision"),"no private metadata");
    if(s==="A"&&panel!=="alert")ck(txt.includes("=Тест & <А>"),"label");
    if(panel!=="alert"){
     const ci=adapter.pageInfo(b,e,s,panel,"chart");eq(ci.total,cutoff?m.chart.headers.length-1:0,"chart pages");
     if(!cutoff)eq(adapter.exportFor(b,e,s,panel,"chart",null,engine,charts.geometry,doc())?.state,"no_data","empty date range");
     for(const p of ci.pages){
      let captured;const out=adapter.exportFor(b,e,s,panel,"chart",p.page,{image(input,...args){captured=input;return engine.image(input,...args)}},charts.geometry,doc());
      ck(out?.state==="ready","chart renderer");eq(captured.m.series[0].values,m.chart.rows.map(r=>r[p.index]),"chart values");eq(captured.m.unit,p.unit,"unit");ck(out.canvas.draws.includes(p.series),"series label");
      const g=charts.geometry(captured.m);eq(g.series[0].points.map(x=>x?.value??null),m.chart.rows.map(r=>r[p.index]),"geometry preserves gaps");images++;
     }
    }else eq(adapter.pageInfo(b,e,s,panel,"chart"),null,"alert no chart");
    for(const kind of ["chart","card","text","xlsx"]){const denied={...e,actions:{...e.actions,[kind]:false}};eq(adapter.exportFor(b,denied,s,panel,kind,kind==="card"||kind==="chart"?0:null,engine,charts.geometry,doc()),null,"denied");}
   }
  }
  eq(JSON.stringify([b,e]),before,"immutability");
 }
 const {bundle:b,e}=fixture("RTT",true,10,"named",1);
 eq(adapter.exportFor(b,e,"all","main","card",0,{image(){throw Error("size")}},charts.geometry,doc())?.state,"size_limit","size");
 eq(adapter.exportFor(b,e,"all","main","card",0,{image(){throw Error("canvas")}},charts.geometry,doc())?.state,"engine_error","error");
 eq(adapter.exportFor(b,e,"all","main","xlsx",null,{workbook(){throw Error("zip")}},charts.geometry,null)?.state,"engine_error","xlsx error");
 eq(adapter.exportFor(b,e,"foreign","main","xlsx",null,engine,charts.geometry,null),null,"foreign");
 return {checks,cases,workbooks,cards,images};
}
console.log(run(adapter,client,reconcile,engine,charts,fixture));

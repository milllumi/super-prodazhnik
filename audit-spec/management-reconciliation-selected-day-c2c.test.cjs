'use strict';
const fs=require('node:fs'),path=require('node:path'),chart=require('./management-reconciliation-chart-c2c.cjs'),adapter=require('./management-reconciliation-combined-export-c2c.cjs'),client=require('./management-reconciliation-client-c2c.cjs'),{reconcile}=require('./management-reconciliation-refs-c2a.cjs');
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
function run(chart,adapter,client,fixture,shared,css){
 let checks=0,cases=0,exports=0,minContrast=Infinity;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(checks+" "+m)},ok=(a,m)=>eq(!!a,true,m);
 function doc(){return {createElement(){const canvas={width:0,height:0,draws:[],getContext(){return c}},c={measureText:s=>({width:String(s).length*8}),fillRect(x,y,w,h){ok(x>=0&&y>=0&&w>=0&&h>=0&&x+w<=canvas.width+1&&y+h<=canvas.height+1,"rect bounds");canvas.draws.push(["rect",x,y,w,h,c.fillStyle])},fillText(s,x,y){ok(x>=0&&x<=canvas.width&&y>=0&&y<=canvas.height,"text bounds");canvas.draws.push(["text",s])},beginPath(){},moveTo(){},lineTo(){},bezierCurveTo(){},stroke(){},setLineDash(){},arc(){},fill(){}};return canvas}}}
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const cutoff of [0,1,7,10])for(const mode of ["named","partial","stale"]){
  const {bundle:b,e}=fixture(role,canPlan,cutoff,mode,1);const before=JSON.stringify([b,e]);
  for(const s of b.projections.map(p=>p.selection)){
   const v=client.view(b,e,s);cases++;
   for(const panel of ["main","operator","alert"]){
    const unselected=adapter.exportFor(b,e,s,panel,"text",null,null,null,null);
    if(panel==="alert"||!cutoff){eq(adapter.exportFor(b,e,s,panel,"text",null,null,null,null,{index:0,locked:true}),null,"no selected day");continue}
    for(const index of [...new Set([0,cutoff-1])])for(const locked of [false,true]){
     const interaction={index,locked},picked=chart.interactionContext(v,panel,interaction),date="Выбранная дата: "+v.days[index]+" · "+(locked?"День зафиксирован":"Без фиксации");
     eq(picked.lines[0],date,"date label");eq(picked.lines.slice(1),chart.chartModel(v,panel).detail.map(z=>z.label+": "+(z.values[index]===null?"—":String(z.values[index]))),"exact detail");
     const t=adapter.exportFor(b,e,s,panel,"text",null,null,null,null,interaction);ok(t.includes(date),"text date");eq(t.split("\n").filter(l=>!picked.lines.includes(l)).join("\n"),unselected,"complete original text");
     let w;const out=adapter.exportFor(b,e,s,panel,"xlsx",null,{workbook(m){w=m;return new Uint8Array([1])}},null,null,interaction);
     eq(out.state,"ready","xlsx");ok(w.context.includes(date),"xlsx context");
     let baseline;adapter.exportFor(b,e,s,panel,"xlsx",null,{workbook(m){baseline=m;return new Uint8Array([1])}},null,null);
     eq(w.chart,baseline.chart,"same chart cells");eq(w.table,baseline.table,"same table cells");
     let card;const c=adapter.exportFor(b,e,s,panel,"card",0,{image(m){card=m;return {width:1000,height:500}}},()=>({}),doc(),interaction);
     eq(c.state,"ready","card");ok(card.context.includes(date),"card context");
     const combined=adapter.exportFor(b,e,s,panel,"chart",0,null,null,doc(),interaction);
     eq(combined.state,"ready","combined");ok(combined.canvas.draws.some(x=>x[0]==="text"&&x[1]===date),"combined date");
     ok(combined.canvas.draws.some(x=>x[0]==="rect"&&x[5]==="#ededf1"),"highlight");
     let single;const one=adapter.exportFor(b,e,s,panel,"chart",1,{image(m){single=m;return {width:1000,height:500}}},()=>({}),doc(),interaction);
     eq(one.state,"ready","individual");eq(single.selected,index,"selected index");ok(single.context.includes(date),"individual context");exports+=5;
    }
    for(const bad of [{index:-1,locked:true},{index:cutoff,locked:false},{index:0,locked:"true"},{index:0,locked:true,extra:1}]){
     eq(adapter.exportFor(b,e,s,panel,"text",null,null,null,null,bad),null,"bad text context");eq(adapter.exportFor(b,e,s,panel,"chart",0,null,null,doc(),bad),null,"bad chart context");
    }
   }
  }
  eq(JSON.stringify([b,e]),before,"immutable");
 }
 const props=(str,selector)=>{const a=str.indexOf(selector+"{");if(a<0)throw Error(selector);const body=str.slice(a+selector.length+1,str.indexOf("}",a));return Object.fromEntries([...body.matchAll(/(--[\w-]+):([^;]+)/g)].map(x=>[x[1],x[2].trim()]))};
 const color=x=>{if(/^#[0-9a-f]{3}$/i.test(x))x="#"+Array.from(x.slice(1),v=>v+v).join("");if(/^#[0-9a-f]{6}$/i.test(x))return [...x.slice(1).matchAll(/../g)].map(m=>parseInt(m[0],16)).concat(1);const m=/^rgba\(([^)]+)\)$/.exec(x);if(m)return m[1].split(",").map(Number);throw Error(x)};
 const lum=c=>c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 for(const dark of [false,true]){
  const p=props(css.slice(css.indexOf("/* Audit chart only:")),dark?":root[data-theme=dark] [data-reconciliation-audit]":"[data-reconciliation-audit]");
  for(const theme of ["classic","pixel","style","comic"]){
   const t={...props(shared,":root"),...(dark?props(shared,":root[data-theme=dark]"):{}),...(theme==="classic"?{}:props(shared,":root[data-pre="+theme+"]")),...(theme==="classic"||!dark?{}:props(shared,":root[data-pre="+theme+"][data-theme=dark]"))};
   const bg=color(t["--card"]),track=color(t["--track"]),alpha=track[3]*.65,highlight=bg.slice(0,3).map((v,i)=>v*(1-alpha)+track[i]*alpha);
   for(const key of Object.keys(chart.palette)){const c=color(p["--recon-"+key]);for(const x of [bg,highlight]){const r=contrast(c,x);minContrast=Math.min(minContrast,r);ok(r>=3,"chart contrast "+theme+" "+key)}}
   for(const keys of [["traffic","sim1c","conversion","plan","planConv"],["active","inactive","operatorTotal"]])eq(new Set(keys.map(k=>p["--recon-"+k])).size,keys.length,"distinct colors");
  }
 }
 return {checks,cases,exports,minContrast:Number(minContrast.toFixed(3))};
}
console.log(run(chart,adapter,client,fixture,fs.readFileSync(path.join(__dirname,'..','q34-preview.css'),'utf8'),fs.readFileSync(path.join(__dirname,'management-reconciliation-preview-c2c.css'),'utf8')));

 // Independent cubic-control and missing-run check; does not replace any existing tests.
function checkSmoothGeometry(chart){
 let checks=0,cases=0,segments=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m)};
 for(let n=1;n<=31;n++)for(let seed=0;seed<256;seed++){
  const values=(shift,scale)=>Array.from({length:n},(_,i)=>(i*13+seed+shift)%7===0?null:((i*17+seed*3+shift)%19)*scale);
  const model={labels:Array.from({length:n},(_,i)=>String(i+1)),series:[{key:"traffic",axis:"count",style:"bar",values:values(0,100)},{key:"sim1c",axis:"count",style:"bar",values:values(1,10)},{key:"conversion",axis:"percent",style:"line",values:values(2,5)},{key:"plan",axis:"count",style:"dashed",values:values(3,10)},{key:"planConv",axis:"percent",style:"dashed",values:values(4,5)}]};
  const g=chart.geometry(model);cases++;
  for(const s of g.series){eq(s.points.map(p=>p?.value??null),s.values,"exact original values");
   if(s.style==="bar"){eq(s.paths.length,0,"bar no line");eq(s.rects.length,s.values.filter(x=>x!==null).length,"bar count");continue}
   const runs=[];let current=null;for(const p of s.points){if(!p){current=null;continue}if(!current){current=[];runs.push(current)}current.push(p)}
   eq(s.paths.length,runs.length,"gap count");for(let j=0;j<runs.length;j++){
    const run=runs[j],ops=[...s.paths[j].matchAll(/([MC])([0-9.e+-]+) ([0-9.e+-]+)(?: ([0-9.e+-]+) ([0-9.e+-]+) ([0-9.e+-]+) ([0-9.e+-]+))?/g)];
    eq(ops.length,run.length,"point count");eq([ops[0][1],+ops[0][2],+ops[0][3]],["M",run[0].x,run[0].y],"initial");
    for(let i=1;i<run.length;i++){const a=run[i-1],b=run[i],mid=(a.x+b.x)/2;segments++;eq(ops[i][1],"C","cubic");eq(ops[i].slice(2,8).map(Number),[mid,a.y,mid,b.y,b.x,b.y],"control points and endpoint");}
   }
  }
 }
 return {checks,cases,segments};
}
console.log("smooth geometry",checkSmoothGeometry(chart));

 // Independent actual XLSX ZIP/XML readback, not a workbook spy.
function checkWorkbookContents(chart,adapter,client,fixture,engine){
 let checks=0,books=0,sheets=0,cells=0,scenarios=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,200))};const ok=(a,m)=>eq(!!a,true,m);
 const decode=b=>decodeURIComponent(Array.from(b,x=>"%"+x.toString(16).padStart(2,"0")).join(""));
 function unzip(b){const d=new DataView(b.buffer,b.byteOffset,b.byteLength),o={};let p=0;while(d.getUint32(p,true)===0x04034b50){eq(d.getUint16(p+8,true),0,"stored zip");const size=d.getUint32(p+18,true),len=d.getUint16(p+26,true),extra=d.getUint16(p+28,true),name=decode(b.slice(p+30,p+30+len)),start=p+30+len+extra;ok(!Object.hasOwn(o,name),"unique entry");o[name]=decode(b.slice(start,start+size));p=start+size}eq(d.getUint32(p,true),0x02014b50,"central directory");eq(d.getUint32(b.length-22,true),0x06054b50,"end directory");return o}
 const unesc=s=>s.replace(/&(?:amp|lt|gt|quot|apos);/g,x=>({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"}[x]));
 function rows(xml){return [...xml.matchAll(/<row r="(\d+)">([\s\S]*?)<\/row>/g)].map(m=>{const r={};for(const c of m[2].matchAll(/<c r="([A-Z]+)\d+"(?: t="inlineStr")?>([\s\S]*?)<\/c>/g)){const val=c[2].match(/<v>(.*?)<\/v>/);r[c[1]]=val?Number(val[1]):unesc(c[2].match(/<t xml:space="preserve">([\s\S]*?)<\/t>/)[1]);cells++}return r})}
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const cutoff of [0,1,7,10])for(const mode of ["named","partial","stale"]){
  const {bundle:b,e}=fixture(role,canPlan,cutoff,mode,1);for(const s of b.projections.map(p=>p.selection)){scenarios++;const v=client.view(b,e,s);
   for(const panel of ["main","operator","alert"]){const base=adapter.exportFor(b,e,s,panel,"xlsx",null,engine,null,null);eq(base.state,"ready","baseline");const z=unzip(base.bytes);books++;
    for(const [name,xml] of Object.entries(z).filter(([k])=>k.startsWith("xl/worksheets/"))){sheets++;ok(!/<f(?:\s|>)/.test(xml),"no formulas");ok(rows(xml).length>0,"rows")}
    if(panel==="alert"||!cutoff)continue;
    for(const index of [...new Set([0,cutoff-1])])for(const locked of [false,true]){const interaction={index,locked},picked=chart.interactionContext(v,panel,interaction),x=adapter.exportFor(b,e,s,panel,"xlsx",null,engine,null,null,interaction);eq(x.state,"ready","selected");const zip=unzip(x.bytes);books++;
     for(const [name,xml] of Object.entries(zip).filter(([k])=>k.startsWith("xl/worksheets/"))){sheets++;const rr=rows(xml),old=rows(z[name]);eq(rr.length,old.length+picked.lines.length,"rows count");for(const line of picked.lines)eq(rr.filter(r=>r.A===line).length,1,"exact selected context");eq(rr.filter(r=>!picked.lines.includes(r.A)),old,"all original rows and typed cells unchanged");ok(!/<f(?:\s|>)/.test(xml),"no formulas")}
    }
   }
  }
 }
 return {checks,books,sheets,cells,scenarios};
}
console.log("actual workbook contents",checkWorkbookContents(chart,adapter,client,fixture,require('../q34-preview-export.js')));

 // Calendar variation of the original fixture; existing December cases remain unchanged.
function checkCalendar(reconcile,client,adapter){
 let checks=0,scenarios=0,dates=0,rejections=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,150))};const ok=(a,m)=>eq(!!a,true,m),copy=x=>JSON.parse(JSON.stringify(x));
 // Reuse the same source shape and value rules, varying only trusted dates.
 const source=fixture.toString().replaceAll('"2026-12-11"','asOf').replaceAll('"2026-12"','period').replaceAll('"2026-10"','stalePeriod');
 const factory=new Function("reconcile","period","asOf","stalePeriod",source+";return fixture");
 for(const year of [2026,2027,2028])for(let month=1;month<=12;month++){
  const mm=String(month).padStart(2,"0"),period=year+"-"+mm,max=new Date(Date.UTC(year,month,0)).getUTCDate(),asOf=period+"-"+max,stale=new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,7);
  for(const role of ["TM","RTT","UTT"])for(const plan of [true,false])for(const cutoff of [0,1,max])for(const mode of ["named","partial","stale"]){
   const {e,bundle}=factory(reconcile,period,asOf,stale)(role,plan,cutoff,mode,1);scenarios++;
   for(const p of bundle.projections){const v=client.view(bundle,e,p.selection);ok(v,"valid view");eq(v.days.length,cutoff,"day length");
    for(let i=0;i<cutoff;i++){eq(v.days[i],String(i+1).padStart(2,"0")+"."+mm+"."+year,"day label");dates++}
    eq(client.view(bundle,e,"UNAUTHORIZED"),null,"foreign salon");rejections++;
    const altered=copy(e);altered.cutoff=max+1;eq(client.view(bundle,altered,p.selection),null,"bad cutoff");rejections++;
    const wrong=copy(e);wrong.period=stale;eq(client.view(bundle,wrong,p.selection),null,"cross month");rejections++;
    if(cutoff){const text=adapter.exportFor(bundle,e,p.selection,"main","text",null,null,null,null,{index:cutoff-1,locked:true});ok(text.includes(v.days.at(-1)),"actual date in export")}
    if(!plan)eq(Object.hasOwn(v.series,"plan"),false,"plan denied");
   }
  }
 }
 return {checks,scenarios,dates,rejections};
}
console.log("calendar regression",checkCalendar(reconcile,client,adapter));

 // Full-month render and export regression: recorded canvas operations, actual workbook engine.
function checkFullMonth(chart,adapter,client,reconcile,engine){
 let checks=0,scenarios=0,draws=0,curves=0,books=0,rows=0,labels=0;
 const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,150))},ok=(a,m)=>eq(!!a,true,m),close=(a,b,m)=>{checks++;if(!Number.isFinite(a)||Math.abs(a-b)>1e-7)throw Error(m+" "+a+" "+b)};
 const source=fixture.toString().replaceAll('"2026-12-11"','asOf').replaceAll('"2026-12"','period').replaceAll('"2026-10"','stalePeriod');
 const factory=new Function("reconcile","period","asOf","stalePeriod",source+";return fixture");
 function doc(){
  const ops=[],canvas={width:0,height:0,getContext:()=>c};let start,dash=[];
  const c={measureText:s=>({width:Array.from(String(s)).length*10}),fillRect(...a){ops.push(["rect",...a,this.fillStyle])},fillText(s,x,y){ops.push(["text",s,x,y,this.textAlign])},beginPath(){},moveTo(x,y){start=[x,y]},lineTo(){},bezierCurveTo(...a){ops.push(["curve",...start,...a,this.strokeStyle,dash.slice()])},stroke(){},setLineDash(a){dash=a},arc(){},fill(){}};
  return {ops,canvas,createElement:()=>canvas}
 }
 for(const [period,cutoff] of [["2027-02",28],["2028-02",29],["2027-04",30],["2027-12",31]])for(const role of ["TM","RTT","UTT"])for(const plan of [true,false])for(const mode of ["named","partial","stale"]){
  const {e,bundle}=factory(reconcile,period,period+"-"+cutoff,"2026-10")(role,plan,cutoff,mode,1);scenarios++;
  for(const p of bundle.projections){const v=client.view(bundle,e,p.selection);ok(v,"valid view");
   for(const panel of ["main","operator","alert"]){
    const interaction=panel==="alert"?null:{index:cutoff-1,locked:true};let captured=null;
    const out=adapter.exportFor(bundle,e,p.selection,panel,"xlsx",null,{workbook(m){captured=m;return engine.workbook(m)}},null,null,interaction);
    eq(out.state,"ready","actual workbook");ok(out.bytes.length>100,"workbook bytes");eq(new DataView(out.bytes.buffer,out.bytes.byteOffset,out.bytes.byteLength).getUint32(0,true),0x04034b50,"zip");books++;
    if(panel==="alert"){eq(captured.chart,null,"alert has no chart");continue}
    eq(captured.chart.rows.length,cutoff,"all days");eq(captured.chart.rows.map(r=>r[0]),v.days,"all dates");rows+=captured.chart.rows.length;
    ok(captured.context.includes("Выбранная дата: "+v.days.at(-1)+" · День зафиксирован"),"locked date");
    const model=chart.chartModel(v,panel),g=chart.geometry(model);
    for(const i of [0,cutoff-1]){
     const d=doc();chart.render(v,panel,d,{index:i,locked:true});draws++;
     const actual=d.ops.filter(x=>x[0]==="curve");let n=0;
     for(const s of g.series){if(["bar","stack"].includes(s.style))continue;
      for(const path of s.paths){const matches=[...path.matchAll(/([MC])([0-9.e+-]+) ([0-9.e+-]+)(?: ([0-9.e+-]+) ([0-9.e+-]+) ([0-9.e+-]+) ([0-9.e+-]+))?/g)];let p=[+matches[0][2],+matches[0][3]];
       for(const z of matches.slice(1)){const a=actual[n++];curves++;ok(a,"curve exists");eq(a[9],chart.palette[s.key],"color");eq(a[10],s.style==="dashed"?[8,6]:[],"dash");
        const coords=[...p,...z.slice(2,8).map(Number)];for(let j=0;j<8;j+=2)close(a[j+1],40+coords[j]*1320/640,"x parity");const y0=a[2]-coords[1]*1.9;for(let j=1;j<8;j+=2)close(a[j+1],y0+coords[j]*1.9,"y parity");p=[+z[6],+z[7]];
       }
      }
     }eq(actual.length,n,"curve count");
     const ticks=d.ops.filter(x=>x[0]==="text"&&/^\d{2}\.\d{2}$/.test(x[1])&&x[4]==="center");labels+=ticks.length;
     eq(ticks[0][1],v.days[0].slice(0,5),"first day");eq(ticks.at(-1)[1],v.days.at(-1).slice(0,5),"last day");
     for(let j=1;j<ticks.length;j++)ok(ticks[j][2]-ticks[j-1][2]>=50+8-1e-7,"date labels do not overlap under measured width");
     for(const op of d.ops)for(const v of op.slice(1))if(typeof v==="number")ok(Number.isFinite(v),"finite drawing coordinate");
    }
   }
  }
 }
 return {checks,scenarios,draws,curves,books,rows,labels};
}
console.log("full month and canvas parity",checkFullMonth(chart,adapter,client,reconcile,require('../q34-preview-export.js')));

 // Boundary geometry and export permission regression. Synthetic input, not authorization integration.
function checkExtremeGeometryAndRights(chart,adapter,client,fixture){
 let checks=0,geometryCases=0,denials=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,150))},ok=(a,m)=>eq(!!a,true,m);
 const max=Number.MAX_SAFE_INTEGER;
 const cases=[null,0,1,-1,max,-max,Number.MIN_VALUE,-Number.MIN_VALUE,1e-200,-1e-200];
 for(let n=1;n<=31;n++)for(const a of cases)for(const b of cases){
  const values=Array.from({length:n},(_,i)=>i%3===0?a:i%3===1?b:null),nonneg=values.map(x=>x===null?null:Math.abs(x));
  const m={labels:Array.from({length:n},(_,i)=>String(i+1)),series:[{key:"sim1c",axis:"count",style:"bar",values},{key:"plan",axis:"count",style:"dashed",values:nonneg},{key:"conversion",axis:"percent",style:"line",values}]};
  const g=chart.geometry(m);geometryCases++;
  for(const axis of Object.values(g.axes)){ok([axis.lo,axis.hi,axis.zero].every(Number.isFinite),"finite axis");ok(axis.lo<axis.hi,"ordered axis");ok(axis.zero>=g.top-1e-8&&axis.zero<=g.bottom+1e-8,"zero within bounds")}
  for(const s of g.series){eq(s.points.map(p=>p?.value??null),s.values,"exact values");for(const p of s.points.filter(Boolean))ok(Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.y>=g.top-1e-8&&p.y<=g.bottom+1e-8,"point bounds");
   for(const r of s.rects)ok([r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.width>=0&&r.height>=0&&r.y>=g.top-1e-8&&r.y+r.height<=g.bottom+1e-8,"rectangle bounds");
   ok(s.paths.every(p=>!/NaN|Infinity/.test(p)),"finite path");
  }
 }
 for(const role of ["TM","RTT","UTT"])for(const plan of [true,false])for(const mode of ["named","partial","stale"])for(const kind of ["chart","card","text","xlsx"]){
  const actions={chart:true,card:true,text:true,xlsx:true,[kind]:false},f=fixture(role,plan,10,mode,1,actions);
  for(const p of f.bundle.projections)for(const panel of ["main","operator","alert"]){
   const page=["chart","card"].includes(kind)?0:null;
   eq(adapter.exportFor(f.bundle,f.e,p.selection,panel,kind,page,null,null,null),null,"denied export");denials++;
   const engine={workbook:()=>new Uint8Array([1,2]),image:()=>({width:1000,height:500})},geometry=()=>({}),doc={createElement(){const c={measureText:s=>({width:String(s).length*8}),fillRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},bezierCurveTo(){},stroke(){},setLineDash(){},arc(){},fill(){}};return {width:0,height:0,getContext:()=>c}}};
   const allowed={...f.e,actions:{chart:true,card:true,text:true,xlsx:true}};
   const positive=adapter.exportFor(f.bundle,allowed,p.selection,panel,kind,page,engine,geometry,doc);
   if(panel==="alert"&&kind==="chart")eq(positive,null,"alert chart forbidden");else if(kind==="text")ok(typeof positive==="string"&&positive.length>0,"positive text control");else eq(positive?.state,"ready","positive export control");
   eq(adapter.exportFor(f.bundle,f.e,p.selection,panel,kind,page,engine,geometry,doc),null,"denied with working engine");denials++;

   eq(client.view(f.bundle,f.e,"foreign"),null,"foreign selection");denials++;
  }
 }
 return {checks,geometryCases,denials};
}
console.log("extreme geometry and permissions",checkExtremeGeometryAndRights(chart,adapter,client,fixture));

 // Full-month actual XLSX readback, independently compare typed XML cells to the export model.
function checkFullMonthXML(chart,adapter,client,reconcile,engine){
 let checks=0,books=0,sheets=0,cells=0,blanks=0,scenarios=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,200))};const ok=(a,m)=>eq(!!a,true,m);
 const decode=b=>decodeURIComponent(Array.from(b,x=>"%"+x.toString(16).padStart(2,"0")).join(""));
 const unesc=s=>s.replace(/&(?:amp|lt|gt|quot|apos);/g,x=>({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"}[x]));
 const col=i=>{let a="";for(i++;i;i=Math.floor((i-1)/26))a=String.fromCharCode(65+(i-1)%26)+a;return a};
 function unzip(b){const d=new DataView(b.buffer,b.byteOffset,b.byteLength),o={};let p=0;while(d.getUint32(p,true)===0x04034b50){eq(d.getUint16(p+8,true),0,"stored zip");const size=d.getUint32(p+18,true),len=d.getUint16(p+26,true),extra=d.getUint16(p+28,true),name=decode(b.slice(p+30,p+30+len)),start=p+30+len+extra;ok(!Object.hasOwn(o,name),"unique entry");ok(start+size<=b.length,"entry bounds");o[name]=decode(b.slice(start,start+size));p=start+size}eq(d.getUint32(p,true),0x02014b50,"central directory");eq(d.getUint32(b.length-22,true),0x06054b50,"end directory");return o}
 function compare(xml,expected){const rr=[...xml.matchAll(/<row r="(\d+)">([\s\S]*?)<\/row>/g)];eq(rr.length,expected.length,"row count");ok(!/<f(?:\s|>)/.test(xml),"no formulas");
  for(let i=0;i<rr.length;i++){eq(Number(rr[i][1]),i+1,"row index");const actual={};for(const c of rr[i][2].matchAll(/<c r="([A-Z]+)(\d+)"(?: t="(inlineStr)")?>([\s\S]*?)<\/c>/g)){eq(Number(c[2]),i+1,"cell row");ok(!Object.hasOwn(actual,c[1]),"unique cell");const val=c[4].match(/<v>(.*?)<\/v>/);actual[c[1]]=val?Number(val[1]):unesc(c[4].match(/<t xml:space="preserve">([\s\S]*?)<\/t>/)[1]);eq(c[3]||null,val?null:"inlineStr","type");cells++}
   const wanted={};for(let j=0;j<expected[i].length;j++){const v=expected[i][j];if(v===null){eq(Object.hasOwn(actual,col(j)),false,"blank cell remains blank");blanks++}else wanted[col(j)]=v}eq(actual,wanted,"exact typed row");
  }
 }
 const source=fixture.toString().replaceAll('"2026-12-11"','asOf').replaceAll('"2026-12"','period').replaceAll('"2026-10"','stalePeriod');
 const factory=new Function("reconcile","period","asOf","stalePeriod",source+";return fixture");
 for(const [period,cutoff] of [["2027-02",28],["2028-02",29],["2027-04",30],["2027-12",31]])for(const role of ["TM","RTT","UTT"])for(const plan of [true,false])for(const mode of ["named","partial","stale"]){
  const {e,bundle}=factory(reconcile,period,period+"-"+cutoff,"2026-10")(role,plan,cutoff,mode,1);scenarios++;
  for(const p of bundle.projections){const v=client.view(bundle,e,p.selection);
   for(const panel of ["main","operator","alert"]){
    const interactions=panel==="alert"?[null]:[null,{index:0,locked:false},{index:cutoff-1,locked:true}];
    for(const interaction of interactions){let model;const out=adapter.exportFor(bundle,e,p.selection,panel,"xlsx",null,{workbook(m){model=m;return engine.workbook(m)}},null,null,interaction);eq(out.state,"ready","actual workbook");books++;const z=unzip(out.bytes);
     const tabs=[model.chart,model.table].filter(Boolean);eq(Object.keys(z).filter(k=>k.startsWith("xl/worksheets/")).length,tabs.length,"sheet count");
     for(let i=0;i<tabs.length;i++){const t=tabs[i];sheets++;const expected=[[model.title],...model.context.map(x=>[x]),[t.title],t.headers,...t.rows];compare(z["xl/worksheets/sheet"+(i+1)+".xml"],expected)}
     if(panel!=="alert"){eq(model.chart.rows.map(r=>r[0]),v.days,"all dates");if(interaction)ok(model.context.includes("Выбранная дата: "+v.days[interaction.index]+" · "+(interaction.locked?"День зафиксирован":"Без фиксации")),"selection context")}
    }
   }
  }
 }
 return {checks,books,sheets,cells,blanks,scenarios};
}
console.log("full month actual XML",checkFullMonthXML(chart,adapter,client,reconcile,require('../q34-preview-export.js')));

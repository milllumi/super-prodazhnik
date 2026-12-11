'use strict';
const chart=require('./management-reconciliation-chart-c2c.cjs'),adapter=require('./management-reconciliation-combined-export-c2c.cjs'),base=require('./management-reconciliation-export-c2c.cjs'),client=require('./management-reconciliation-client-c2c.cjs'),view=require('./management-reconciliation-view-c2c.cjs'),{reconcile}=require('./management-reconciliation-refs-c2a.cjs');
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
function run(chart,adapter,base,client,view,fixture,engine,sharedGeometry){
 let checks=0,cases=0,images=0,single=0;
 const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(checks+" "+m)},ok=(x,m)=>eq(!!x,true,m);
 function doc(){
  return {createElement(tag){eq(tag,"canvas","canvas");const canvas={width:0,height:0,draws:[],getContext(){return c}},finite=(...x)=>ok(x.every(Number.isFinite),"finite");const c={measureText:s=>({width:String(s).length*8}),fillRect(x,y,w,h){finite(x,y,w,h);ok(x>=0&&y>=0&&w>=0&&h>=0&&x+w<=canvas.width+1&&y+h<=canvas.height+1,"rect bounds");canvas.draws.push(["rect",x,y,w,h,c.fillStyle])},fillText(s,x,y){finite(x,y);ok(x>=0&&x<=canvas.width&&y>=0&&y<=canvas.height,"text origin");canvas.draws.push(["text",s])},beginPath(){},moveTo:finite,lineTo:finite,bezierCurveTo(...a){finite(...a);canvas.draws.push(['cubic',...a])},stroke(){},setLineDash(){},arc:finite,fill(){}};return canvas}};
 }
 const rights={chart:true,card:true,text:true,xlsx:true};
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const cutoff of [0,1,7,10])for(const mode of ["named","partial","stale"]){
  const {bundle:b,e}=fixture(role,canPlan,cutoff,mode,1,rights);
  for(const p of b.projections){
   const s=p.selection,v=client.view(b,e,s);cases++;
   for(const panel of ["main","operator"]){
    const orig=base.pageInfo(b,e,s,panel,"chart"),info=adapter.pageInfo(b,e,s,panel,"chart");
    eq(info.total,orig.total+(cutoff?1:0),"preserve all pages");
    if(!cutoff){eq(adapter.exportFor(b,e,s,panel,"chart",null,engine,sharedGeometry,doc())?.state,"no_data","empty");continue}
    eq(info.pages.slice(1).map(x=>({...x,page:x.page-1})),orig.pages,"individual pages intact");
    const model=chart.chartModel(v,panel),g=chart.geometry(model);
    eq(model,view.chartModel(v,panel),"shared model");eq(g,view.geometry(model),"shared geometry");
    eq(Object.keys(g.axes),panel==="main"?["count","percent"]:["count"],"axes");
    for(const z of g.series){eq(z.points.map(x=>x?.value??null),z.values,"exact values");ok(z.points.filter(Boolean).every(x=>x.y>=g.top-1e-8&&x.y<=g.bottom+1e-8),"point bounds");}
    const out=adapter.exportFor(b,e,s,panel,"chart",0,engine,sharedGeometry,doc());
    eq(out?.state,"ready","combined render");eq(out.total,info.total,"combined page count");ok(out.canvas.width*out.canvas.height<=16000000,"size");
    for(const z of g.series)ok(out.canvas.draws.some(x=>x[0]==="text"&&x[1]===z.label),"legend");
    ok(out.canvas.draws.some(x=>x[0]==="text"&&String(x[1]).includes("Полнота не подтверждена")),"audit notice");
    const sx=(out.canvas.width-80)/640,sy=1.9,curves=g.series.flatMap(z=>z.curves.flatMap(r=>r.segments));
    const drawn=out.canvas.draws.filter(x=>x[0]==="cubic");
    eq(drawn.length,curves.length,"all shared cubic segments drawn");
    curves.forEach((z,i)=>{eq(drawn[i].slice(1).filter((_,j)=>j%2===0),[z.c1.x,z.c2.x,z.to.x].map(x=>40+x*sx),"same cubic x");const y=drawn[i].slice(1).filter((_,j)=>j%2===1);ok(Math.abs((y[1]-y[0])-(z.c2.y-z.c1.y)*sy)<1e-8&&Math.abs((y[2]-y[0])-(z.to.y-z.c1.y)*sy)<1e-8,"same cubic relative y")});
    images++;
    // Test forwarding all individual chart pages without replacing prior suite.
    for(const page of orig.pages){
      const o=adapter.exportFor(b,e,s,panel,"chart",page.page+1,engine,sharedGeometry,doc());
      eq(o?.state,"ready","individual forwarding");eq(o.page,page.page+1,"index");eq(o.series,page.series,"series");eq(o.total,info.total,"total");single++;
    }
    const denied={...e,actions:{...e.actions,chart:false}};
    eq(adapter.pageInfo(b,denied,s,panel,"chart"),null,"denied info");eq(adapter.exportFor(b,denied,s,panel,"chart",0,engine,sharedGeometry,doc()),null,"denied image");
    eq(adapter.exportFor(b,e,s,panel,"chart",info.total,engine,sharedGeometry,doc()),null,"invalid page");
   }
   eq(adapter.pageInfo(b,e,s,"alert","chart"),null,"no alert chart");
  }
 }
 return {checks,cases,images,single};
}
const engine={image(input){if(!input.m?.series?.length)throw Error('model');return {width:1000,height:500}}},sharedGeometry=()=>({});
console.log(run(chart,adapter,base,client,view,fixture,engine,sharedGeometry));

function historicalGeometry(){
 const daily=require('../chart-daily.js');let checks=0,cases=0;
 const ck=(ok,msg)=>{checks++;if(!ok)throw Error("historical geometry "+checks+" "+msg)};
 const near=(a,b)=>Math.abs(a-b)<1e-8;
 const sequence=[null,-17,0,4,4,1,25,null,0,9,2,2,null];
 for(let n=1;n<=31;n++)for(let seed=0;seed<sequence.length;seed++){
  const values=Array.from({length:n},(_,i)=>sequence[(i+seed)%sequence.length]),traffic=values.map(x=>x===null?null:Math.abs(x)*2),labels=values.map((_,i)=>String(i+1));
  const m={labels,series:[{key:"traffic",axis:"count",style:"bar",values:traffic},{key:"sim1c",axis:"count",style:"bar",values},{key:"conversion",axis:"percent",style:"line",values},{key:"plan",axis:"count",style:"dashed",values},{key:"planConv",axis:"percent",style:"dashed",values:values.map(x=>x===null?null:10)}]};
  const g=chart.geometry(m);cases++;
  const [tr,sm]=g.series;for(const z of [tr,sm])for(const r of z.rects){ck(near(r.x+r.width/2,g.left+g.step*(r.index+.5)),"centered bars");ck(near(r.width/g.step,z.key==="traffic"?.68:.4),"historical bar width");ck(r.y>=g.top-1e-8&&r.y+r.height<=g.bottom+1e-8,"signed rect bounded");ck(r.value===z.values[r.index],"raw bar value")}
  for(const z of g.series.filter(s=>["conversion","plan"].includes(s.key))){
   const old=daily.curve(z.values,i=>g.left+g.step*(i+.5),v=>g.bottom-(v-g.axes[z.axis].lo)/(g.axes[z.axis].hi-g.axes[z.axis].lo)*(g.bottom-g.top));
   const num=s=>(s.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)||[]).map(Number);
   const oldPaths=old.d?old.d.split(/ (?=M)/):[],actual=z.paths.filter(p=>p.includes(" C"));
   ck(oldPaths.length===actual.length,"historical gap split");
   actual.forEach((p,i)=>{const a=num(p),b=num(oldPaths[i]);ck(a.length===b.length&&a.every((x,j)=>Math.abs(x-b[j])<=.00500001),"historical control coordinates")});
   const expected=z.values.reduce((n,x,i)=>n+Number(i>0&&x!==null&&z.values[i-1]!==null),0);
   ck(z.curves.reduce((n,r)=>n+r.segments.length,0)===expected,"no gap bridging");
   for(const r of z.curves){ck(z.values[r.start.index]===r.start.value,"real start");for(const p of r.segments){ck(p.to.index===p.from.index+1,"adjacent only");ck(p.from.x<p.c1.x&&p.c1.x<p.c2.x&&p.c2.x<p.to.x,"monotone x");const lo=Math.min(p.from.y,p.to.y),hi=Math.max(p.from.y,p.to.y);ck(p.c1.y>=lo-1e-8&&p.c1.y<=hi+1e-8&&p.c2.y>=lo-1e-8&&p.c2.y<=hi+1e-8,"no overshoot");for(let j=0;j<=16;j++){const t=j/16,u=1-t,y=u*u*u*p.from.y+3*u*u*t*p.c1.y+3*u*t*t*p.c2.y+t*t*t*p.to.y;ck(y>=lo-1e-8&&y<=hi+1e-8,"sampled bounds")}}}
  }
 }
 return {checks,cases};
}
console.log(historicalGeometry());

function annotationRegression(){
 let checks=0,cases=0;const ck=(ok,msg)=>{checks++;if(!ok)throw Error("annotation "+checks+" "+msg)};
 const data=[null,-100000000000,0,0.000001,3.141592,100,14,100000000000,null,-2,7];
 for(let n=1;n<=31;n++)for(let seed=0;seed<data.length;seed++){
  const values=Array.from({length:n},(_,i)=>data[(i+seed)%data.length]),labels=values.map((_,i)=>String(i+1).padStart(2,"0")+".12.2026");
  const m={labels,series:[{key:"traffic",axis:"count",style:"bar",values:values.map(x=>x===null?null:Math.abs(x))},{key:"sim1c",axis:"count",style:"bar",values},{key:"conversion",axis:"percent",style:"line",values}]};
  const g=chart.geometry(m),before=JSON.stringify(g),a=chart.annotations(m,g);cases++;
  ck(a.ticks.length===10,"dual axes");for(const tick of a.ticks){ck(Number.isFinite(tick.value)&&tick.y>=g.top&&tick.y<=g.bottom,"tick bounds");ck(tick.label.endsWith("%")===(tick.axis==="percent"),"axis unit");ck(!/NaN|Infinity/.test(tick.label),"finite label")}
  ck(a.dates[0].index===0&&a.dates.at(-1).index===n-1,"date endpoints");a.dates.forEach((d,i)=>{ck(d.label===labels[d.index].slice(0,5),"exact date");if(i)ck(d.x-a.dates[i-1].x>=54-1e-8||a.dates.length===2,"date spacing")});
  for(const [i,l] of a.values.entries()){const s=g.series.find(s=>s.key===l.key),b=l.box;ck(s.values[l.index]===l.value&&l.value!==null,"actual observed label");ck(l.label.endsWith("%")===(s.axis==="percent"),"value unit");ck(l.value===0?/^0%?$/.test(l.label):!/^0%?$/.test(l.label),"zero distinct");ck(b.left>=g.left&&b.right<=g.right&&b.top>=g.top&&b.bottom<=g.bottom,"label bounds");ck(a.values.slice(0,i).every(x=>!(b.left<x.box.right+3&&b.right>x.box.left-3&&b.top<x.box.bottom+3&&b.bottom>x.box.top-3)),"label collision")}
  ck(JSON.stringify(g)===before,"immutable geometry");
 }
 return {checks,cases};
}
console.log(annotationRegression());

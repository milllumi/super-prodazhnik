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
  return {createElement(tag){eq(tag,"canvas","canvas");const canvas={width:0,height:0,draws:[],getContext(){return c}},finite=(...x)=>ok(x.every(Number.isFinite),"finite");const c={measureText:s=>({width:String(s).length*8}),fillRect(x,y,w,h){finite(x,y,w,h);ok(x>=0&&y>=0&&w>=0&&h>=0&&x+w<=canvas.width+1&&y+h<=canvas.height+1,"rect bounds");canvas.draws.push(["rect",x,y,w,h,c.fillStyle])},fillText(s,x,y){finite(x,y);ok(x>=0&&x<=canvas.width&&y>=0&&y<=canvas.height,"text origin");canvas.draws.push(["text",s])},beginPath(){},moveTo:finite,lineTo:finite,bezierCurveTo:finite,stroke(){},setLineDash(){},arc:finite,fill(){}};return canvas}};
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

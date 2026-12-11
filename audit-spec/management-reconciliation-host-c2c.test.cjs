'use strict';
const host=require('./management-reconciliation-host-c2c.cjs'),{reconcile}=require('./management-reconciliation-refs-c2a.cjs');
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
async function run(host,fixture){
 let checks=0,cases=0;const ck=(ok,msg)=>{checks++;if(!ok)throw Error(checks+" "+msg)},eq=(a,b,msg)=>ck(JSON.stringify(a)===JSON.stringify(b),msg+" "+JSON.stringify(a)),clone=x=>JSON.parse(JSON.stringify(x));
 function dom(){const d={createElement:t=>node(t),createElementNS:(_,t)=>node(t)};
  function node(tag){if(tag==="canvas"){const c={measureText:s=>({width:String(s).length*8}),fillRect(){},fillText(){},beginPath(){},moveTo(){},lineTo(){},bezierCurveTo(){},stroke(){},setLineDash(){},arc(){},fill(){}};return {width:0,height:0,getContext:()=>c};}return {tag,ownerDocument:d,children:[],attrs:{},events:{},dataset:{},textContent:"",className:"",value:"",disabled:false,hidden:false,append(...x){for(const z of x){z.parentNode=this;this.children.push(z)}},replaceChildren(...x){for(const z of this.children)z.parentNode=null;this.children=[];this.append(...x)},setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]??null},addEventListener(k,f){this.events[k]=f},getBoundingClientRect(){return {width:640,left:0}}}}
  return node("main");
 }
 const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
 function scenario(role,canPlan,mode,rights){
  const f=fixture(role,canPlan,10,mode,1,rights),packet={revision:"test-rev",scope:f.e,bundle:f.bundle};
  let authorized=true,p=packet,scopeRead=null,reportRead=null,delivery=null,mutateEngine=false,leases=0,ended=0;const effects=[];
  const root=dom(),providers={capture:()=>()=>authorized,readScope:()=>scopeRead?scopeRead():clone(p.scope),readReport:()=>reportRead?reportRead():clone({revision:p.revision,bundle:p.bundle}),current:()=>clone(p)};
  const engine={workbook(){if(mutateEngine)p={...p,revision:"changed"};return new Uint8Array([1,2])},image(){return {width:10,height:10}}};
  const h=host.mount(root,providers,engine,()=>({}),async(kind,out,guard,meta)=>{if(delivery)await delivery.promise;if(!guard())return false;effects.push({kind,meta});return true},{start(){leases++;return {paint:async()=>{},end(){ended++}}}});
  return {h,root,effects,packet,change:()=>p={...p,revision:p.revision+"x"},revoke:()=>authorized=false,setScope:f=>scopeRead=f,setReport:f=>reportRead=f,setDelivery:d=>delivery=d,mutate:()=>mutateEngine=true,leases:()=>[leases,ended]};
 }
 const rights={chart:true,card:true,text:true,xlsx:true};
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const mode of ["named","partial","stale"]){
  const z=scenario(role,canPlan,mode,rights);cases++;
  eq(await z.h.load(),{state:"ready"},"load");eq(z.leases(),[1,1],"loader balanced");
  eq(z.h.snapshot().selection,"all","default");eq(z.h.select("A"),{state:"ready"},"selection");eq(z.h.snapshot().selection,"A","selected");
  eq(z.h.select("foreign"),{state:"invalid_request"},"foreign");eq(z.h.snapshot().selection,"A","unchanged");
  eq(await z.h.exportAction("main","text",null),{state:"delivered"},"text");eq(z.effects.at(-1).meta.selection,"A","correct selection");
  eq(await z.h.exportAction("main","xlsx",null),{state:"delivered"},"xlsx");
  eq(await z.h.exportAction("operator","card",0),{state:"delivered"},"card");eq(await z.h.exportAction("main","chart",0),{state:"delivered"},"chart");
  eq(await z.h.exportAction("alert","chart",0),{state:"forbidden"},"alert chart");eq(await z.h.exportAction("main","card",9999),{state:"invalid_request"},"page");
  z.change();eq(z.h.check(),false,"revision change");eq(z.h.snapshot(),null,"clear stale");eq(z.root.children[0].children.length,0,"no stale DOM");
  eq(await z.h.exportAction("main","text",null),{state:"stale"},"stale export");eq(z.effects.length,4,"no stale side effect");z.h.destroy();eq(z.root.children.length,0,"destroy");
 }
 for(const k of Object.keys(rights)){const z=scenario("UTT",true,"named",{...rights,[k]:false});eq(await z.h.load(),{state:"ready"},"denied load");eq(await z.h.exportAction("main",k,["card","chart"].includes(k)?0:null),{state:"forbidden"},"denied export");eq(z.effects.length,0,"no effect");z.h.destroy();}
 {
 const z=scenario("TM",true,"named",rights);z.revoke();eq(await z.h.load(),{state:"signed_out"},"auth");eq(z.h.snapshot(),null,"auth cleared");z.h.destroy();
 }
 {
 const z=scenario("TM",true,"named",rights);await z.h.load();z.mutate();eq(await z.h.exportAction("main","xlsx",null),{state:"scope_changed"},"engine race");eq(z.effects.length,0,"no engine race effect");z.h.destroy();
 }
 {
 const z=scenario("TM",true,"named",rights);await z.h.load();const d=deferred();z.setDelivery(d);const p=z.h.exportAction("main","text",null);eq(z.h.select("B"),{state:"busy"},"selection busy");eq(await z.h.exportAction("main","text",null),{state:"busy"},"duplicate");z.revoke();d.resolve();eq(await p,{state:"scope_changed"},"delivery revoked");eq(z.effects.length,0,"guard stopped");eq(z.h.snapshot(),null,"revoked cleared");z.h.destroy();
 }
 {
 const z=scenario("TM",true,"named",rights);const d=deferred();let count=0;z.setReport(()=>++count===1?d.promise:clone({revision:z.packet.revision,bundle:z.packet.bundle}));const p=z.h.load("A");while(count===0)await Promise.resolve();eq(await z.h.load("B"),{state:"ready"},"new load");d.resolve({revision:z.packet.revision,bundle:z.packet.bundle});eq(await p,{state:"stale"},"old load");eq(z.h.snapshot().selection,"B","new retained");eq(z.leases(),[2,2],"overlap leases");z.h.destroy();
 }
 {
 const z=scenario("TM",true,"named",rights);let n=0;z.setScope(()=>{const s=clone(z.packet.scope);if(++n===2)s.actions.text=false;return s});eq(await z.h.load(),{state:"scope_changed"},"scope changed between reads");eq(z.h.snapshot(),null,"no changed scope");z.h.destroy();
 }
 {
 const z=scenario("TM",true,"named",rights);z.setReport(()=>{const b=clone(z.packet.bundle);b.projections.pop();return {revision:"x",bundle:b}});eq(await z.h.load(),{state:"invalid_response"},"invalid DTO");eq(z.h.snapshot(),null,"invalid clear");z.h.destroy();
 }
 {
 const z=scenario("TM",true,"named",rights);const d=deferred();let read=false;z.setReport(()=>{read=true;return d.promise});const p=z.h.load();while(!read)await Promise.resolve();z.h.cancel();d.resolve({revision:z.packet.revision,bundle:z.packet.bundle});eq(await p,{state:"stale"},"cancel pending");eq(z.leases(),[1,1],"cancel loader");z.h.destroy();
 }

 const baselineChecks=checks;let extraCases=0;
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const mode of ["named","partial","stale"])for(const kind of Object.keys(rights))for(const event of ["revoke","revision","cancel","destroy"]){
   const z=scenario(role,canPlan,mode,rights);extraCases++;
   eq(await z.h.load("A"),{state:"ready"},"extra ready");
   const d=deferred();z.setDelivery(d);const p=z.h.exportAction("main",kind,["chart","card"].includes(kind)?0:null);
   eq(z.h.select("B"),{state:"busy"},"selection blocked");
   if(event==="revoke")z.revoke();else if(event==="revision")z.change();else if(event==="cancel")z.h.cancel();else z.h.destroy();
   d.resolve();
   eq(await p,{state:["cancel","destroy"].includes(event)?"stale":"scope_changed"},"revoked export");
   eq(z.effects.length,0,"no effect after invalidation");
   eq(z.h.snapshot(),null,"no snapshot");
   eq(z.leases(),[1,1],"loader balanced");
   z.h.destroy();eq(z.root.children.length,0,"no DOM");
 }
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const mode of ["named","partial","stale"])for(const event of ["revoke","cancel","destroy"]){
   const z=scenario(role,canPlan,mode,rights);extraCases++;const d=deferred();let started=false;
   z.setReport(()=>{started=true;return d.promise});const p=z.h.load("A");while(!started)await Promise.resolve();
   if(event==="revoke")z.revoke();else if(event==="cancel")z.h.cancel();else z.h.destroy();
   d.resolve({revision:z.packet.revision,bundle:z.packet.bundle});eq(await p,{state:"stale"},"invalidated load");
   eq(z.h.snapshot(),null,"no stale snapshot");eq(z.effects.length,0,"no side effects");eq(z.leases(),[1,1],"lease balanced");
   z.h.destroy();eq(z.root.children.length,0,"no stale DOM");
 }
 return {checks,cases,baselineChecks,extraChecks:checks-baselineChecks,extraCases};
}
run(host,fixture).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});

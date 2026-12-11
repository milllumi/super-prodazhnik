'use strict';
const {createDelivery}=require('./management-reconciliation-delivery-c2c.cjs');
async function run(createDelivery){
 let checks=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(checks+" "+m+" "+JSON.stringify(a))};
 const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
 function fake(){
  let valid=true,failAt="",callback=null,delay=null;const effects=[],urls=new Set(),timers=[],anchors=new Set(),calls=[];
  const doc={body:{append(a){anchors.add(a);if(failAt==="append")valid=false}},createElement(){return {click(){if(failAt==="click")throw Error("click");effects.push(["xlsx",this.download]);},remove(){anchors.delete(this)}}}};
  const win={Blob:class{constructor(parts,opts){this.type=opts.type;this.size=parts.reduce((s,p)=>s+p.length,0)}},URL:{createObjectURL(b){calls.push(b.type);urls.add("blob:test");if(failAt==="url")valid=false;return "blob:test"},revokeObjectURL(u){urls.delete(u)}},setTimeout:f=>timers.push(f),ClipboardItem:class{constructor(x){this.x=x;if(failAt==="item")valid=false}},navigator:{clipboard:{writeText(t){if(failAt==="text")throw Error("permission");effects.push(["text",t]);return delay?.promise||Promise.resolve()},async write(items){if(failAt==="write")throw Error("permission");const b=await items[0].x["image/png"];effects.push(["png",b.size]);}}}};
  const canvas={toBlob(cb){callback=cb;if(failAt==="encode")throw Error("encode")}};
  return {deliver:createDelivery(doc,win),guard:()=>valid,revoke:()=>valid=false,fail:x=>failAt=x,wait:d=>delay=d,effects,urls,anchors,timers,calls,canvas,finish:b=>callback?.(b),pending:()=>!!callback};
 }
 const meta={panel:"main",selection:"A",page:null,period:"2026-12"},bytes={bytes:new Uint8Array([1,2,3])},png={type:"image/png",size:9};
 for(const panel of ["main","operator","alert"]){
  const z=fake();eq(await z.deliver("xlsx",bytes,z.guard,{...meta,panel}),true,"xlsx");
  eq(z.effects,[["xlsx","SUPER-reconciliation-"+panel+"-2026-12-audit.xlsx"]],"filename");eq(z.anchors.size,0,"anchor removed");eq(z.urls.size,1,"deferred revoke");z.timers[0]();eq(z.urls.size,0,"url revoked");
 }
 for(const step of ["url","append","click"]){const z=fake();z.fail(step);eq(await z.deliver("xlsx",bytes,z.guard,meta),false,"failure");eq(z.effects.length,0,"no effect");eq(z.urls.size,0,"no URL leak");eq(z.anchors.size,0,"no anchor leak");}
 {const z=fake();z.revoke();for(const kind of ["xlsx","text","chart","card"])eq(await z.deliver(kind,kind==="xlsx"?bytes:kind==="text"?"test":{canvas:z.canvas},z.guard,meta),false,"revoked");eq(z.effects.length,0,"none");}
 {const z=fake();eq(await z.deliver("text","тест",z.guard,meta),true,"text");eq(z.effects,[["text","тест"]],"text value");}
 {const z=fake();z.fail("text");eq(await z.deliver("text","test",z.guard,meta),false,"text denied");}
 {const z=fake(),d=deferred();z.wait(d);const p=z.deliver("text","test",z.guard,meta);z.revoke();d.resolve();eq(await p,false,"pending text not reported success");eq(z.effects.length,1,"already dispatched text cannot retract");}
 for(const kind of ["chart","card"]){const z=fake(),p=z.deliver(kind,{canvas:z.canvas},z.guard,meta);eq(z.pending(),true,"encoding");z.finish(png);eq(await p,true,"PNG delivered");eq(z.effects,[["png",9]],"blob");}
 for(const mode of ["revoked","null","wrong","zero","item","write","encode"]){
  const z=fake();if(["item","write","encode"].includes(mode))z.fail(mode);const p=z.deliver("chart",{canvas:z.canvas},z.guard,meta);
  if(mode==="revoked")z.revoke();z.finish(mode==="null"?null:mode==="wrong"?{type:"text/plain",size:9}:mode==="zero"?{type:"image/png",size:0}:png);
  eq(await p,false,"PNG "+mode);eq(z.effects.length,0,"no PNG effect");
 }
 {const z=fake();eq(await z.deliver("xlsx",{bytes:[]},z.guard,meta),false,"invalid bytes");eq(await z.deliver("text","x",z.guard,{...meta,period:"../../bad"}),false,"bad metadata");eq(await z.deliver("unknown","x",z.guard,meta),false,"bad kind");eq(await z.deliver("text",null,z.guard,meta),false,"bad text");eq(await z.deliver("text","x",()=>{throw Error("guard")},meta),false,"throw guard");eq(z.effects.length,0,"no invalid effect");}
 return checks;
}
run(createDelivery).then(n=>console.log('PASS '+n+' assertions')).catch(e=>{console.error(e);process.exitCode=1;});

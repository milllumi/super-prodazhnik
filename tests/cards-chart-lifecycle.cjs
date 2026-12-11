const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','cards-charts.js'),'utf8');
function run(scenario){
 let observed=new Set(),pending=new Map(),seq=0,cancels=0;
 const scope={}; class RO{observe(x){observed.add(x)}unobserve(x){observed.delete(x)}}
 const create=()=>{const events=new Map(),parent={isConnected:true},svg={getBoundingClientRect:()=>({width:0}),setAttribute(){},addEventListener(k,f){if(!events.has(k))events.set(k,new Set());events.get(k).add(f)},removeEventListener(k,f){events.get(k)?.delete(f)}},host={isConnected:true,parentElement:parent,dataset:{cardsChart:JSON.stringify({recent:0,labels:['01.12'],actual:[0],plan:null})},querySelector:()=>svg};return {host,parent,svg,events};};
 let x=create(),hosts=[x.host],report={id:'m-cards',querySelectorAll:()=>hosts};
 const av=new Function('globalThis','ResizeObserver','requestAnimationFrame','cancelAnimationFrame',source+'\nreturn globalThis.CardsCharts;')(scope,RO,f=>{pending.set(++seq,f);return seq},id=>{if(pending.delete(id))cancels++});
 av.bind(report);
 const single=()=>x.events.size===5&&[...x.events.values()].every(s=>s.size===1);
 if(scenario==='repeat'){av.bind(report);return single();}
 if(scenario==='clear'){for(const f of x.events.get('pointermove'))f({pointerType:'mouse',clientX:1,clientY:2});av.unbind?.(report);hosts=[];x.host.isConnected=false;x.host.parentElement=null;return observed.size===0&&pending.size===0&&cancels===1&&[...x.events.values()].every(s=>s.size===0);}
 if(scenario==='replace'){const prev=x;x=create();hosts=[x.host];prev.host.isConnected=false;prev.host.parentElement=null;av.bind(report);return observed.size===2&&observed.has(x.host)&&observed.has(x.parent)&&[...prev.events.values()].every(s=>s.size===0)&&single();}
 if(scenario==='payload'){x.host.dataset.cardsChart=JSON.stringify({recent:0,labels:['01.12'],actual:[12],plan:null});av.bind(report);return observed.size===2&&single();}
 return observed.size===2&&single();
}
for(const s of ['initial','repeat','clear','replace','payload']){assert.ok(run(s),s);console.log('PASS',s);}

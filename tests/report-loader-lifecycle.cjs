const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','site-loader.js'),'utf8');
function fixture(source,scenario){
 const observers=new Set(),pages={};
 class MO{constructor(fn){this.fn=fn;this.targets=new Set();}observe(target){this.targets.add(target);observers.add(this);}disconnect(){this.targets.clear();observers.delete(this);}}
 const makeTarget=initial=>{const attrs=new Map(initial===null?[]:[['aria-busy',initial]]);return {isConnected:true,parentNode:null,children:[],getAttribute:k=>attrs.get(k)??null,setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),prepend(p){p.parentNode=this;this.children.unshift(p);},clear(){for(const p of [...this.children])p.remove();}};};
 const doc={hidden:false,documentElement:{dataset:{ios:'px',theme:'light'},toggleAttribute(){}},addEventListener(){},createElement(){const panel={parentNode:null,remove(){if(this.parentNode){const t=this.parentNode;t.children=t.children.filter(x=>x!==this);this.parentNode=null;}}};return {content:{firstElementChild:panel},set innerHTML(x){}};}};
 const root={};const av=new Function('globalThis','document','matchMedia','addEventListener','MutationObserver',source+'\nreturn globalThis.SiteBootLoader;')(root,doc,()=>({matches:false,addEventListener(){}}),(k,f)=>pages[k]=f,MO);
 const flush=()=>{for(const o of [...observers])o.fn();};
 const a=makeTarget(null),b=makeTarget('false');
 const parent={parentNode:null},newParent={parentNode:null};a.parentNode=parent;
 const one=av.track(a,'cards'),two=av.track(b,'details');
 const ok=(t,initial)=>t.children.length===0&&t.getAttribute('aria-busy')===initial;
 if(scenario==='normal'){one();two();return ok(a,null)&&ok(b,'false')&&observers.size===0;}
 if(scenario==='overlap'){const three=av.track(a,'cards');one();flush();const still=a.children.length===1&&a.getAttribute('aria-busy')==='true';three();two();return still&&ok(a,null)&&ok(b,'false')&&observers.size===0;}
 if(scenario==='redraw'){a.clear();flush();const cleared=ok(a,null);one();two();return cleared&&ok(b,'false')&&observers.size===0;}
 if(scenario==='reset'){av.resetReports?.();const cleared=ok(a,null)&&ok(b,'false');const three=av.track(a,'cards');one();two();flush();const still=a.children.length===1&&a.getAttribute('aria-busy')==='true';three();return cleared&&still&&ok(a,null)&&observers.size===0;}
 if(scenario==='pagehide'){pages.pagehide();const cleared=ok(a,null)&&ok(b,'false');one();two();return cleared&&observers.size===0;}
 if(scenario==='detach'){a.isConnected=false;a.parentNode=null;flush();const cleared=ok(a,null);one();two();return cleared&&ok(b,'false')&&observers.size===0;}
 if(scenario==='reparent'){const before=[...observers].find(o=>o.targets.has(a));if(!before?.targets.has(parent))return false;a.parentNode=newParent;flush();const rebound=before.targets.has(newParent)&&!before.targets.has(parent)&&a.children.length===1&&a.getAttribute('aria-busy')==='true';one();two();return rebound&&ok(a,null)&&ok(b,'false')&&observers.size===0;}
 if(scenario==='never-mounted'){const c=makeTarget('false');c.isConnected=false;const end=av.track(c,'cards');end();const unchanged=ok(c,'false')&&observers.size===2;one();two();return unchanged&&observers.size===0;}
 if(scenario==='redraw-overlap'){a.clear();const three=av.track(a,'cards');flush();one();const still=a.children.length===1&&a.getAttribute('aria-busy')==='true';three();two();return still&&ok(a,null)&&ok(b,'false')&&observers.size===0;}
}
for(const s of ['normal','overlap','redraw','reset','pagehide','redraw-overlap','detach','reparent','never-mounted']){assert.ok(fixture(source,s),s);console.log('PASS',s);}

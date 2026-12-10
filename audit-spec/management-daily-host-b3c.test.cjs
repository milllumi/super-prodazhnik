'use strict';
const {mount}=require('./management-daily-host-b3c.cjs'),{daily}=require('./management-daily-b3a.cjs'),calc=require('../day-sheet-calculator.js'),engine=require('../q34-preview-export.js');
const clone=x=>JSON.parse(JSON.stringify(x)),date=d=>String(d).padStart(2,'0')+'.12.2026',ids=['phones','acc','serv','sim','ins'];
const defer=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return {promise,resolve,reject};};
async function flush(){for(let i=0;i<30;i++)await Promise.resolve();}
function fixture(role='ТМ',count=11){
 const shops=Array.from({length:count},(_,i)=>({name:'Демо '+i,code:'S'+i,brand:'т2'})),scope={period:'2026-12',role,shops,canResults:true,canPlan:true},weights=Array.from({length:31},(_,i)=>i===30?null:(i+1)/31);
 const snap={format:'management-snapshot-audit-v1',period:scope.period,asOf:date(10),day:10,role,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:weights,conversionDaily:Array(31).fill(.03)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map(k=>{const v=[0,-5,20][i]??null;return [k,{unit:k==='sim'?'count':'rub',monthly:i?100:0,planState:'matched',days:Array.from({length:10},(_,j)=>({day:j+1,value:j===0?v:null,observation:j===0&&v!==null?'observed_raw':'unknown',comparison:j===0&&v!==null?'raw_only':'both_absent'})),observedDays:v===null?0:1,observedSubtotal:v,fact:null,pct:null,forecast:null,complete:false}];}))}))};
 const inputs={period:scope.period,asOf:snap.asOf,day:10,divisor:4,weights,shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map(k=>[k,{monthly:i?100:0,base:4,pivot:[0,1,2,3,4,5,6,7,8,9],override:i===1?0:null}]))}))};
 const make=r=>daily(snap,r.mode==='dayplan'?inputs:null,{period:scope.period,role,shops,canPlan:true},{mode:r.mode,day:+r.date.slice(0,2),selection:null},calc);
 return {scope,snap,inputs,make};
}
function scenario(){
 const f=fixture(),cfg={context:{scope:f.scope,asOf:f.snap.asOf},rights:{png:true,text:true,xlsx:true}},records=[],urls=[],revoked=[],timers=[],clipboard=[],pngCallbacks=[];
 let valid=true,epoch=0,scopeReads=0,dataReads=0,rightsReads=0;const requests=[];
 const clipboardGate=()=>{const g=defer();clipboard.push(g);return g;};
 const win={Blob:class{constructor(parts,opts){this.parts=parts;this.type=opts.type;}},ClipboardItem:class{constructor(parts){this.parts=parts;}},URL:{createObjectURL:b=>{urls.push(b);return 'blob:test-'+urls.length;},revokeObjectURL:u=>revoked.push(u)},setTimeout:f=>timers.push(f),navigator:{clipboard:{writeText:t=>{records.push(['text',t]);return clipboardGate().promise;},write:a=>{records.push(['png',a]);const g=clipboardGate();a[0].parts['image/png'].then(()=>g.resolve(),()=>g.reject(Error('stale')));return g.promise;}}}};
 function el(tag){
 const x={tag,ownerDocument:null,children:[],attrs:{},events:{},disabled:false,value:'',textContent:'',_html:'',controls:[{disabled:false},{disabled:false}],
 setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k]??null;},replaceChildren(...a){this.children=a;this._html='';this.textContent='';},
 append(a){this.children.push(a);a.parent=this;},remove(){if(this.parent)this.parent.children=this.parent.children.filter(y=>y!==this);},click(){records.push(['download',this.download]);},
 querySelectorAll(){return this._html?this.controls:this.children.flatMap(x=>['button','select'].includes(x.tag)?[x]:x.querySelectorAll());},contains(t){return t===this||t.owner===this||this.children.some(x=>x.contains(t));},
 addEventListener(k,f){this.events[k]=f;},removeEventListener(k,f){if(this.events[k]===f)delete this.events[k];},
 get innerHTML(){return this._html;},set innerHTML(s){this._html=s;},getContext(){return {measureText:s=>({width:String(s).length*8}),fillRect(){},fillText(){}};},toBlob(cb){pngCallbacks.push(cb);}
 };return x;
 }
 const doc={defaultView:win,body:el('body'),createElement(tag){const x=el(tag);x.ownerDocument=this;return x;}};
 const root=doc.createElement('main');
 const providers={capture:()=>{const e=epoch;return ()=>valid&&e===epoch;},readContext:()=>{scopeReads++;return cfg.onScope?cfg.onScope(scopeReads):clone(cfg.context);},readReport:r=>{dataReads++;requests.push(clone(r));return cfg.onData?cfg.onData(dataReads,r):f.make(r);},readRights:r=>{rightsReads++;return cfg.onRights?cfg.onRights(rightsReads,r):clone(cfg.rights);}};
 const h=mount(root,providers,engine),nav=root.children[0],content=root.children[1],status=root.children[2];
 function event(kind,key,value){const t={owner:content,value,disabled:false,matches:s=>s===key,getAttribute:k=>k==='aria-pressed'?value:k==='data-daily-export'?value:null};t.closest=()=>t;content.events[kind]({target:t});}
 function tab(mode){const t=nav.children.find(x=>x.getAttribute('data-daily-mode')===mode);if(!t)return false;t.closest=()=>t;nav.events.click({target:t});return true;}
 function select(d){const t=nav.children.at(-1).children[0];t.matches=x=>x==='[data-daily-date]';t.value=d;nav.events.change({target:t});}
 return {h,cfg,f,root,nav,content,status,records,urls,revoked,timers,clipboard,pngCallbacks,event,requests,tab,select,logout:()=>{valid=false;epoch++;},swap:()=>{valid=true;epoch++;},counts:()=>({scopeReads,dataReads,rightsReads})};
}

async function run(){
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 const res={mode:'dayres',date:date(1)},plan={mode:'dayplan',date:date(31)};
 let s=scenario();ck((await s.h.load(res)).state==='ready','load');ck(s.content.innerHTML.includes('За день'),'render');
 ck(s.nav.children.filter(x=>x.tag==='button').length===2,'two authorized tabs');
 ck(s.nav.children.at(-1).children[0].children.length===10,'result dates cutoff');
 ck(s.counts().scopeReads===3,'three context reads');
 s.select(date(5));await flush();ck(s.requests.at(-1).date===date(5)&&s.content.innerHTML.includes(date(5)),'date event');
 ck(s.tab('dayplan'),'switch plan');await flush();ck(s.requests.at(-1).mode==='dayplan'&&s.requests.at(-1).date===date(5),'preserve date');
 ck(s.nav.children.at(-1).children[0].children.length===31,'plan calendar');
 s.select(date(31));await flush();ck(s.requests.at(-1).date===date(31),'future plan');
 ck(s.tab('dayres'),'switch results');await flush();ck(s.requests.at(-1).mode==='dayres'&&s.requests.at(-1).date===date(10),'clamp future date');
 s.event('change','[data-daily-salon]','S0');ck(s.content.innerHTML.split('<tbody>')[1].split('</tbody>')[0].includes('Демо 0')&&!s.content.innerHTML.split('<tbody>')[1].split('</tbody>')[0].includes('Демо 1'),'delegated salon');
 s.event('change','[data-daily-metric]','sim');ck(s.content.innerHTML.includes('value="sim" selected'),'metric');
 s.event('click','[data-daily-full]','true');ck(s.content.innerHTML.includes('aria-pressed="false"'),'single report');
 s.event('click','[data-daily-export]','text');await flush();ck(s.records.length===1&&s.records[0][0]==='text','delegated text');ck(s.content.attrs['aria-busy']==='true','locked pending');ck(s.nav.children[0].disabled,'tab locked');ck((await s.h.exportAction('xlsx')).state==='busy','duplicate denied');ck(s.h.change('metric','phones').state==='busy','filter locked');ck(!s.status.textContent.includes('скопирован'),'no premature success');
 s.clipboard[0].resolve();await flush();ck(s.content.attrs['aria-busy']==='false'&&s.status.textContent==='Текст скопирован'&&!s.nav.children[0].disabled,'actual settlement');
 ck((await s.h.exportAction('xlsx')).state==='dispatched','xlsx dispatch');ck(s.urls[0].parts[0] instanceof Uint8Array,'xlsx bytes');ck(s.records.at(-1)[1]==='SUPER-dayres-10-12-2026-audit.xlsx','date bound filename');s.timers.forEach(f=>f());ck(s.revoked.length===1,'url cleanup');
 ck((await s.h.exportAction('png')).state==='dispatched','png dispatch');ck(s.pngCallbacks.length===1&&s.content.attrs['aria-busy']==='true','png pending');s.pngCallbacks[0]({type:'image/png'});await flush();ck(s.status.textContent==='Изображение скопировано','png settlement');
 s=scenario();s.cfg.context.scope.canPlan=false;await s.h.load(res);ck(s.nav.children.filter(x=>x.tag==='button').length===1&&!s.tab('dayplan'),'denied tab hidden');ck((await s.h.load(plan)).state==='forbidden'&&!s.content.innerHTML&&!s.nav.children.length,'direct plan denied');
 s=scenario();s.cfg.context.scope.canResults=false;await s.h.load(plan);ck(!s.tab('dayres'),'results denied tab hidden');
 s=scenario();await s.h.load(res);s.cfg.rights.text=false;ck((await s.h.exportAction('text')).state==='forbidden'&&s.records.length===0,'revoked rights');ck(!s.content.innerHTML&&!s.nav.children.length,'cleared revoked');
 s=scenario();await s.h.load(res);let g=defer();s.cfg.onData=(i,r)=>i===2?g.promise:s.f.make(r);let p=s.h.exportAction('text');await flush();s.logout();s.h.cancel();g.resolve(s.f.make({...res,asOf:date(10)}));ck((await p).state==='stale'&&s.records.length===0,'logout during recheck');
 s=scenario();await s.h.load(res);await s.h.exportAction('png');s.logout();ck(!s.h.checkSession()&&!s.content.innerHTML&&!s.nav.children.length,'session check purges');s.pngCallbacks[0]({type:'image/png'});await flush();ck(s.status.textContent==='','stale PNG no success');
 s=scenario();await s.h.load(res);await s.h.exportAction('text');s.clipboard[0].reject(Error('permission'));await flush();ck(s.status.textContent.includes('Экспорт не выполнен'),'permission failure');ck(s.content.attrs['aria-busy']==='false','unlock failure');
 s=scenario();g=defer();s.cfg.onData=(i,r)=>i===1?g.promise:s.f.make(r);p=s.h.load(res);await flush();s.swap();ck((await s.h.load(plan)).state==='ready','new load');g.resolve(s.f.make({...res,asOf:date(10)}));ck((await p).state==='stale'&&s.content.innerHTML.includes('План день'),'old response cannot clear new report');
 s=scenario();await s.h.load(res);await s.h.exportAction('png');ck((await s.h.load(plan)).state==='ready','switch while pending PNG');s.pngCallbacks[0]({type:'image/png'});await flush();ck(s.status.textContent===''&&s.content.innerHTML.includes('План день'),'old PNG cannot update new view');
 s=scenario();await s.h.load(res);s.h.destroy();ck(s.root.children.length===0&&Object.keys(s.content.events).length===0&&Object.keys(s.nav.events).length===0,'destroy detach');ck((await s.h.load(res)).state==='stale','destroy no reload');
 return n;
}
module.exports={run};
if(require.main===module)run().then(n=>console.log('PASS '+n+' daily host assertions')).catch(e=>{console.error(e);process.exitCode=1;});

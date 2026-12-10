'use strict';
const {mount}=require('./management-month-host-b2c.cjs'),{month}=require('./management-month-b2a.cjs'),engine=require('../q34-preview-export.js');
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(){
 const shops=[{name:'Демо А',code:'A',brand:'т2'},{name:'Демо Б',code:'B',brand:'блн'}],scope={period:'2026-12',role:'РТТ',shops},ids=['phones','acc','serv','sim','ins'];
 const snap={format:'management-snapshot-audit-v1',period:scope.period,asOf:'10.12.2026',day:10,role:scope.role,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:Array(31).fill(null),conversionDaily:Array(31).fill(.03)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map(k=>[k,{unit:k==='sim'?'count':'rub',monthly:i?100:0,planState:'matched',days:Array.from({length:10},(_,j)=>({day:j+1,value:j===0?i?-5:0:null,observation:j===0?'observed_raw':'unknown',comparison:j===0?'raw_only':'both_absent'})),observedDays:1,observedSubtotal:i?-5:0,fact:null,pct:null,forecast:null,complete:false}]))}))};
 return {scope,data:month(snap,scope)};
}
const defer=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
async function flush(){for(let i=0;i<30;i++)await Promise.resolve();}
function scenario(){
 const f=fixture(),cfg={scope:f.scope,data:f.data,rights:{png:true,text:true,xlsx:true}},records=[],urls=[],revoked=[],timers=[],clipboard=[],pngCallbacks=[];
 let valid=true,epoch=0,scopeReads=0,dataReads=0,rightsReads=0;
 const clipboardGate=()=>{const g=defer();clipboard.push(g);return g;};
 const win={Blob:class{constructor(parts,opts){this.parts=parts;this.type=opts.type;}},ClipboardItem:class{constructor(parts){this.parts=parts;}},URL:{createObjectURL:b=>{urls.push(b);return 'blob:test-'+urls.length;},revokeObjectURL:u=>revoked.push(u)},setTimeout:f=>timers.push(f),navigator:{clipboard:{writeText:t=>{records.push(['text',t]);return clipboardGate().promise;},write:a=>{records.push(['png',a]);const g=clipboardGate();a[0].parts['image/png'].then(()=>g.resolve(),()=>g.reject(Error('stale')));return g.promise;}}}};
 function el(tag){
 const x={tag,ownerDocument:null,children:[],attrs:{},events:{},disabled:false,value:'',textContent:'',_html:'',controls:[{disabled:false},{disabled:false}],
 setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k]??null;},replaceChildren(...a){this.children=a;this._html='';this.textContent='';},
 append(a){this.children.push(a);a.parent=this;},remove(){if(this.parent)this.parent.children=this.parent.children.filter(y=>y!==this);},click(){records.push(['download',this.download]);},
 querySelectorAll(){return this._html?this.controls:[];},contains(t){return t===this||t.owner===this;},
 addEventListener(k,f){this.events[k]=f;},removeEventListener(k,f){if(this.events[k]===f)delete this.events[k];},
 get innerHTML(){return this._html;},set innerHTML(s){this._html=s;},getContext(){return {measureText:s=>({width:String(s).length*8}),fillRect(){},fillText(){}};},toBlob(cb){pngCallbacks.push(cb);}
 };return x;
 }
 const doc={defaultView:win,body:el('body'),createElement(tag){const x=el(tag);x.ownerDocument=this;return x;}};
 const root=doc.createElement('main');
 const providers={capture:()=>{const e=epoch;return ()=>valid&&e===epoch;},readScope:()=>{scopeReads++;return cfg.onScope?cfg.onScope(scopeReads):clone(cfg.scope);},readReport:()=>{dataReads++;return cfg.onData?cfg.onData(dataReads):clone(cfg.data);},readRights:()=>{rightsReads++;return cfg.onRights?cfg.onRights(rightsReads):clone(cfg.rights);}};
 const h=mount(root,providers,engine),content=root.children[0],status=root.children[1];
 function event(kind,key,value){const t={owner:content,value,disabled:false,matches:s=>s===key,getAttribute:k=>k==='aria-pressed'?value:k==='data-month-export'?value:null};t.closest=()=>t;content.events[kind]({target:t});}
 return {h,cfg,root,content,status,records,urls,revoked,timers,clipboard,pngCallbacks,event,logout:()=>{valid=false;epoch++;},swap:()=>{valid=true;epoch++;},counts:()=>({scopeReads,dataReads,rightsReads})};
}
async function run(){
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 let s=scenario();ck((await s.h.load()).state==='ready','load');ck(s.content.innerHTML.includes('За месяц'),'render');ck(s.counts().scopeReads===2,'two independent scopes');
 s.event('change','[data-month-salon]','A');ck(s.content.innerHTML.split('<tbody>')[1].split('</tbody>')[0].includes('Демо А')&&!s.content.innerHTML.split('<tbody>')[1].split('</tbody>')[0].includes('Демо Б'),'delegated salon');
 s.event('change','[data-month-metric]','sim');ck(s.content.innerHTML.includes('value="sim" selected'),'metric');
 s.event('click','[data-month-full]','false');ck(s.content.innerHTML.includes('aria-pressed="true"'),'full report');
 s.event('click','[data-month-export]','text');await flush();ck(s.records.length===1&&s.records[0][0]==='text','delegated text');ck(s.content.attrs['aria-busy']==='true','locked pending');ck((await s.h.exportAction('xlsx')).state==='busy','duplicate denied');ck(s.h.change('metric','phones').state==='busy','filter locked');ck(!s.status.textContent.includes('скопирован'),'no premature success');
 s.clipboard[0].resolve();await flush();ck(s.content.attrs['aria-busy']==='false'&&s.status.textContent==='Текст скопирован','actual settlement');
 ck((await s.h.exportAction('xlsx')).state==='dispatched','xlsx dispatch');ck(s.urls[0].parts[0] instanceof Uint8Array,'xlsx bytes');ck(s.records.at(-1)[1]==='SUPER-month-audit.xlsx','download name');s.timers.forEach(f=>f());ck(s.revoked.length===1,'url cleanup');
 ck((await s.h.exportAction('png')).state==='dispatched','png dispatch');ck(s.pngCallbacks.length===1&&s.content.attrs['aria-busy']==='true','png pending');s.pngCallbacks[0](new s.urls[0].constructor([],{}));await flush();ck(s.status.textContent==='Изображение скопировано','png settlement');
 s=scenario();await s.h.load();s.cfg.rights.text=false;ck((await s.h.exportAction('text')).state==='forbidden'&&s.records.length===0,'revoked rights');ck(!s.content.innerHTML,'cleared revoked');
 s=scenario();await s.h.load();let g=defer();s.cfg.onData=i=>i===2?g.promise:s.cfg.data;let p=s.h.exportAction('text');await flush();s.logout();s.h.cancel();g.resolve(s.cfg.data);ck((await p).state==='stale'&&s.records.length===0,'logout during recheck');
 s=scenario();await s.h.load();await s.h.exportAction('png');s.logout();ck(!s.h.checkSession()&&!s.content.innerHTML,'session check purges');s.pngCallbacks[0]({type:'image/png'});await flush();ck(s.status.textContent==='','stale PNG no success');
 s=scenario();await s.h.load();await s.h.exportAction('text');s.clipboard[0].reject(Error('permission'));await flush();ck(s.status.textContent.includes('Экспорт не выполнен'),'permission failure');ck(s.content.attrs['aria-busy']==='false','unlock failure');
 s=scenario();g=defer();s.cfg.onData=i=>i===1?g.promise:s.cfg.data;p=s.h.load();await flush();s.swap();ck((await s.h.load()).state==='ready','new load');g.resolve(s.cfg.data);ck((await p).state==='stale'&&s.content.innerHTML.includes('За месяц'),'old response cannot clear new report');
 s=scenario();await s.h.load();s.h.destroy();ck(s.root.children.length===0&&Object.keys(s.content.events).length===0,'destroy detach');ck((await s.h.load()).state==='stale','destroy no reload');
 return n;
}
module.exports={run};
if(require.main===module)run().then(n=>console.log('PASS '+n+' month host assertions')).catch(e=>{console.error(e);process.exitCode=1;});

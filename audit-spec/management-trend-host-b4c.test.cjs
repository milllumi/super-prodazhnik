'use strict';
const {mount}=require('./management-trend-host-b4c.cjs'),{fixture}=require('./management-trend-b4a.test.cjs'),charts=require('../q34-preview-charts.js'),engine=require('../q34-preview-export.js');
const all={chart:true,card:true,text:true,xlsx:true},q={selection:null,metric:'phones',mode:'cumulative'},clone=x=>JSON.parse(JSON.stringify(x));
const defer=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return {promise,resolve,reject};};
async function flush(){for(let i=0;i<40;i++)await Promise.resolve();}
function scenario(role='ТМ',count=11){
 const f=fixture(role,count),cfg={context:{scope:f.scope,asOf:f.snapshot.asOf},snapshot:f.snapshot,rights:{...all}},records=[],png=[],clipboard=[],urls=[],revoked=[],timers=[],draw=[];
 let valid=true,epoch=0,reads=0;
 const win={Blob:class{constructor(parts,opts){this.parts=parts;this.type=opts.type;}},ClipboardItem:class{constructor(parts){this.parts=parts;}},Path2D:class{constructor(path){this.path=path;}},URL:{createObjectURL:b=>{urls.push(b);return 'blob:test-'+urls.length;},revokeObjectURL:u=>revoked.push(u)},setTimeout:f=>timers.push(f),navigator:{clipboard:{writeText:t=>{records.push(['text',t]);const g=defer();clipboard.push(g);return g.promise;},write:a=>{records.push(['png',a]);const g=defer();clipboard.push(g);a[0].parts['image/png'].then(g.resolve,g.reject);return g.promise;}}}};
 function descend(x){return x.children.flatMap(z=>[z,...descend(z)]);}
 const ctx={measureText:s=>({width:String(s).length*8})};
 for(const k of ['fillRect','fillText','save','restore','translate','scale','beginPath','moveTo','lineTo','stroke','setLineDash','arc','fill'])ctx[k]=(...a)=>{if(a.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite canvas');draw.push([k,...a]);};
 function el(tag){return {tag,ownerDocument:doc,children:[],attrs:{},events:{},dataset:{},textContent:'',className:'',value:'',disabled:false,append(...a){this.children.push(...a);for(const x of a)x.parent=this;},replaceChildren(...a){this.children=a;for(const x of a)x.parent=this;},remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);},click(){if(this.tag==='a')records.push(['download',this.download]);else this.events.click?.({});},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},addEventListener(k,f){this.events[k]=f;},getBoundingClientRect(){return {left:0,width:640};},querySelectorAll(q){return descend(this).filter(x=>q.split(',').includes(x.tag));},getContext(){return ctx;},toBlob(cb){png.push({cb,width:this.width,height:this.height});}};}
 const doc={defaultView:win,createElement:t=>el(t),createElementNS:(_ns,t)=>el(t)};doc.body=el('body');const root=el('main');
 const providers={capture:()=>{const e=epoch;return ()=>valid&&e===epoch;},readContext:()=>clone(cfg.context),readSnapshot:()=>{reads++;return cfg.onSnapshot?cfg.onSnapshot(reads):clone(cfg.snapshot);},readRights:()=>clone(cfg.rights)};
 const h=mount(root,providers,engine,charts),content=root.children[0],status=root.children[1];
 return {h,cfg,root,content,status,records,png,clipboard,urls,revoked,timers,draw,find:f=>descend(content).find(f),findAll:f=>descend(content).filter(f),logout:()=>{valid=false;epoch++;}};
}
async function run(){
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 for(const [role,count] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const canPlan of [true,false]){
 const s=scenario(role,count);s.cfg.context.scope.canPlan=canPlan;
 ck((await s.h.load(q)).state==='ready','load');const plot=s.find(x=>x.className==='chart-plot'),card=s.find(x=>x.getAttribute('data-trend-audit')!==null);
 ck(plot.dataset.selected==='10','source date');ck(s.h.interact({type:'lock',index:2}).state==='ready'&&plot.dataset.locked==='true','lock');
 s.find(x=>x.getAttribute('data-trend-export')==='text').click();await flush();
 ck(s.records[0][0]==='text'&&s.records[0][1].includes('03.12.2026'),'selected text');ck(canPlan||!s.records[0][1].includes('Календарный ориентир'),'no plan leak');
 ck(card.getAttribute('aria-busy')==='true'&&plot.getAttribute('aria-disabled')==='true','busy');
 ck((await s.h.exportAction('xlsx')).state==='busy'&&s.h.interact({type:'lock',index:9}).state==='busy','duplicate and date frozen');
 ck(!s.status.textContent.includes('скопирован'),'no early success');s.clipboard[0].resolve();await flush();ck(s.status.textContent==='Текст скопирован'&&card.getAttribute('aria-busy')==='false','settlement');
 ck((await s.h.exportAction('xlsx')).state==='dispatched','xlsx');ck(s.urls[0].parts[0] instanceof Uint8Array&&s.records.at(-1)[1]==='SUPER-trend-phones-cumulative-03-12-2026-audit.xlsx','xlsx selection');s.timers.forEach(f=>f());ck(s.revoked.length===1,'url cleanup');
 for(const k of ['chart','card']){
 ck((await s.h.exportAction(k)).state==='dispatched','image '+k);const p=s.png.at(-1);
 ck(p.width>0&&p.height>0&&p.width*p.height<=16000000,'canvas bounds');ck(card.getAttribute('aria-busy')==='true','pending PNG');
 p.cb({type:'image/png'});await flush();ck(s.status.textContent==='Изображение скопировано'&&card.getAttribute('aria-busy')==='false','image settlement');
 }
 ck(s.draw.some(x=>x[0]==='fillText'&&String(x[1]).includes('03.12.2026')),'canvas selected date');
 ck(s.h.cancel()&&!s.content.children.length,'clear');
 }
 let s=scenario();await s.h.load(q);s.cfg.rights.chart=false;ck((await s.h.exportAction('chart')).state==='forbidden'&&!s.records.length&&!s.content.children.length,'revoked right');
 s=scenario();await s.h.load(q);await s.h.exportAction('card');s.logout();ck(!s.h.checkSession()&&!s.content.children.length,'logout');s.png[0].cb({type:'image/png'});await flush();ck(s.status.textContent==='','stale PNG no success');
 s=scenario();await s.h.load(q);await s.h.exportAction('text');s.clipboard[0].reject(Error('permission'));await flush();ck(s.status.textContent.includes('Экспорт не выполнен'),'failure explicit');ck(s.find(x=>x.className==='chart-plot').getAttribute('aria-disabled')==='false','unlocked');
 s=scenario();await s.h.load(q);await s.h.exportAction('chart');ck((await s.h.load({...q,metric:'sim'})).state==='ready','switch while pending');s.png[0].cb({type:'image/png'});await flush();ck(s.status.textContent===''&&s.find(x=>x.className==='chart-plot').dataset.selected==='10','new view survives');ck(s.find(x=>x.tag==='select'&&x.getAttribute('aria-label')==='Направление').value==='sim','new filter');
 s=scenario();let g=defer();s.cfg.onSnapshot=i=>i===1?g.promise:s.cfg.snapshot;let p=s.h.load(q);await flush();ck((await s.h.load({...q,metric:'sim'})).state==='ready','new load');g.resolve(s.cfg.snapshot);ck((await p).state==='stale'&&s.find(x=>x.tag==='select'&&x.getAttribute('aria-label')==='Направление').value==='sim','stale request');
 s=scenario();await s.h.load(q);const old=s.find(x=>x.className==='chart-plot');s.h.destroy();ck(!s.root.children.length,'destroy');old.events.click({clientX:50});ck(!s.root.children.length&&(await s.h.load(q)).state==='stale','destroyed guard');
 return n;
}
module.exports={run};
if(require.main===module)run().then(n=>console.log('PASS '+n+' trend host assertions')).catch(e=>{console.error(e);process.exitCode=1;});

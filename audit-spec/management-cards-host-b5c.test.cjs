'use strict';
const {mount}=require('./management-cards-host-b5c.cjs'),{fixture}=require('./management-cards-b5a.test.cjs'),charts=require('../q34-preview-charts.js'),engine=require('../q34-preview-export.js');
const {cards}=require('./management-cards-b5a.cjs');
const all={chart:true,card:true,text:true,xlsx:true},q={selection:null,by:'salons'},clone=x=>JSON.parse(JSON.stringify(x));
const defer=()=>{let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j;});return {promise,resolve,reject};};
async function flush(){for(let i=0;i<40;i++)await Promise.resolve();}
function scenario(role='ТМ',count=11){
 const f=fixture(role,count,'DEMO OWNER'),{ownerTag,...scope}=f.scope,cfg={context:{scope,asOf:f.packet.asOf},rights:{...all}},records=[],png=[],clipboard=[],urls=[],revoked=[],timers=[],draw=[];
 let valid=true,epoch=0,reads=0;
 const win={Blob:class{constructor(parts,opts){this.parts=parts;this.type=opts.type;}},ClipboardItem:class{constructor(parts){this.parts=parts;}},Path2D:class{constructor(path){this.path=path;}},URL:{createObjectURL:b=>{urls.push(b);return 'blob:test-'+urls.length;},revokeObjectURL:u=>revoked.push(u)},setTimeout:f=>timers.push(f),navigator:{clipboard:{writeText:t=>{records.push(['text',t]);const g=defer();clipboard.push(g);return g.promise;},write:a=>{records.push(['png',a]);const g=defer();clipboard.push(g);a[0].parts['image/png'].then(g.resolve,g.reject);return g.promise;}}}};
 function descend(x){return x.children.flatMap(z=>[z,...descend(z)]);}
 const ctx={measureText:s=>({width:String(s).length*8})};
 for(const k of ['fillRect','fillText','save','restore','translate','scale','beginPath','moveTo','lineTo','stroke','setLineDash','arc','fill'])ctx[k]=(...a)=>{if(a.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('nonfinite canvas');draw.push([k,...a]);};
 function el(tag){return {tag,ownerDocument:doc,children:[],attrs:{},events:{},dataset:{},textContent:'',className:'',value:'',disabled:false,append(...a){this.children.push(...a);for(const x of a)x.parent=this;},replaceChildren(...a){this.children=a;for(const x of a)x.parent=this;},remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);},click(){if(this.tag==='a')records.push(['download',this.download]);else this.events.click?.({});},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},addEventListener(k,f){this.events[k]=f;},getBoundingClientRect(){return {left:0,width:640};},querySelectorAll(q){return descend(this).filter(x=>q.split(',').includes(x.tag));},getContext(){return ctx;},toBlob(cb){png.push({cb,width:this.width,height:this.height});}};}
 const doc={defaultView:win,createElement:t=>el(t),createElementNS:(_ns,t)=>el(t)};doc.body=el('body');const root=el('main');
 const providers={capture:()=>{const e=epoch;return ()=>valid&&e===epoch;},readContext:()=>clone(cfg.context),readReport:q=>{reads++;return cfg.onReport?cfg.onReport(reads,q):cards(f.packet,f.scope,q);},readRights:()=>clone(cfg.rights)};
 const h=mount(root,providers,engine,charts),content=root.children[0],status=root.children[1];
 return {h,cfg,f,root,content,status,records,png,clipboard,urls,revoked,timers,draw,find:f=>descend(content).find(f),findAll:f=>descend(content).filter(f),logout:()=>{valid=false;epoch++;}};
}
async function run(){
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 for(const [role,count] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const by of ['salons','emp']){
 const s=scenario(role,count),query={...q,by};ck((await s.h.load(query)).state==='ready','load');const page=s.find(x=>x.getAttribute('data-cards-audit')!==null);
 ck(s.findAll(x=>x.tag==='article').length===7,'seven cards');
 if(by==='salons'){const plots=s.findAll(x=>x.className==='chart-plot');ck(s.h.select('screen',2,true).state==='ready'&&plots[0].dataset.selected==='3'&&plots[1].dataset.selected==='10','independent dates');ck((await s.h.exportAction('screen','text',9)).state==='invalid_request','forged date');}
 else ck((await s.h.exportAction('screen','chart')).state==='forbidden','no employee chart');
 const index=by==='salons'?2:null;
 ck((await s.h.exportAction('screen','text',index)).state==='dispatched','text');
 ck(s.records[0][1].includes(by==='salons'?'03.12.2026':'знаменатель предварительный'),'export context');
 ck(page.getAttribute('aria-busy')==='true'&&(await s.h.exportAction('pzu','xlsx')).state==='busy'&&s.h.select('pzu',0,true).state==='busy','lock');
 ck(!s.status.textContent.includes('скопирован'),'no premature success');s.clipboard[0].resolve();await flush();ck(s.status.textContent==='Текст скопирован'&&page.getAttribute('aria-busy')==='false','settlement');
 ck((await s.h.exportAction('screen','xlsx')).state==='dispatched','xlsx');ck(s.urls[0].parts[0] instanceof Uint8Array&&s.records.at(-1)[1]==='SUPER-cards-screen-'+by+'-'+(by==='salons'?'03':'10')+'-12-2026-audit.xlsx','filename');
 s.timers.forEach(f=>f());ck(s.revoked.length===1,'url cleanup');
 for(const k of by==='salons'?['chart','card']:['card']){ck((await s.h.exportAction('screen',k)).state==='dispatched','png');const p=s.png.at(-1);ck(p.width>0&&p.height>0&&p.width*p.height<=16000000,'size');p.cb({type:'image/png'});await flush();ck(s.status.textContent==='Изображение скопировано','settlement');}
 ck(s.h.cancel()&&!s.content.children.length,'clear');
 }
 let s=scenario();s.cfg.context.scope.canStaff=false;s.cfg.context.scope.staff=[];ck((await s.h.load({...q,by:'emp'})).state==='forbidden','staff denied');ck((await s.h.load(q)).state==='ready'&&!s.find(x=>x.getAttribute('data-cards-by')==='emp'),'staff hidden');
 s=scenario();await s.h.load(q);s.cfg.rights.text=false;ck((await s.h.exportAction('screen','text')).state==='forbidden'&&!s.records.length&&!s.content.children.length,'revoked rights');
 s=scenario();await s.h.load(q);await s.h.exportAction('screen','card');s.logout();ck(!s.h.checkSession()&&!s.content.children.length,'logout');s.png[0].cb({type:'image/png'});await flush();ck(s.status.textContent==='','stale PNG');
 s=scenario();await s.h.load(q);await s.h.exportAction('screen','text');s.clipboard[0].reject(Error('permission'));await flush();ck(s.status.textContent.includes('Экспорт не выполнен'),'failure');
 s=scenario();await s.h.load(q);await s.h.exportAction('screen','chart');ck((await s.h.load({...q,by:'emp'})).state==='ready','new mode');s.png[0].cb({type:'image/png'});await flush();ck(s.status.textContent===''&&!s.find(x=>x.className==='chart-plot'),'old PNG cannot overwrite');
 s=scenario();let g=defer();s.cfg.onReport=(i,r)=>i===1?g.promise:cards(s.f.packet,s.f.scope,r);let p=s.h.load(q);await flush();ck((await s.h.load({...q,selection:'S0'})).state==='ready','new filter');g.resolve(cards(s.f.packet,s.f.scope,q));ck((await p).state==='stale'&&s.find(x=>x.tag==='select').value==='S0','old response cannot overwrite');
 s=scenario();await s.h.load(q);const old=s.find(x=>x.getAttribute('data-cards-export')==='text');s.h.destroy();old.click();ck(!s.root.children.length&&!s.records.length&&(await s.h.load(q)).state==='stale','destroy');
 return n;
}
module.exports={run};
if(require.main===module)run().then(n=>console.log('PASS '+n+' cards host assertions')).catch(e=>{console.error(e);process.exitCode=1;});

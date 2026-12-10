'use strict';
const view=require('./management-trend-view-b4c.cjs'),{create}=require('./management-trend-controller-b4c.cjs'),{fixture}=require('./management-trend-b4a.test.cjs'),charts=require('../q34-preview-charts.js'),engine=require('../q34-preview-export.js');
const all={chart:true,card:true,text:true,xlsx:true},clone=x=>JSON.parse(JSON.stringify(x));
function dom(){
 const doc={createElement:t=>node(t),createElementNS:(_ns,t)=>node(t)};
 function node(tag){return {tag,ownerDocument:doc,children:[],attrs:{},events:{},dataset:{},textContent:'',className:'',value:'',disabled:false,append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},addEventListener(k,f){this.events[k]=f;},getBoundingClientRect(){return {left:0,width:640};},querySelectorAll(q){return descend(this).filter(x=>q.split(',').includes(x.tag));}};}
 function descend(x){return x.children.flatMap(z=>[z,...descend(z)]);}
 const root=node('main');return {root,find:f=>descend(root).find(f),findAll:f=>descend(root).filter(f)};
}
async function run(){
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 for(const [role,count] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const canPlan of [true,false])for(const mode of ['daily','cumulative']){
 const f=fixture(role,count);f.scope.canPlan=canPlan;
 const d=dom(),rights={...all,card:false},sent=[],calls=[];let mounted=null,c,valid=true;
 const host={capture:()=>()=>valid,readContext:()=>({scope:f.scope,asOf:f.snapshot.asOf}),readSnapshot:()=>f.snapshot,readRights:()=>rights,
 clear:()=>{if(mounted)mounted.destroy();mounted=null;d.root.replaceChildren();return true;},paint:(v,r)=>{mounted=view.mount(d.root,v,r,charts,{load:q=>{calls.push(q);},interact:e=>c.interact(e),exportAction:k=>{sent.push(k);}});return !!mounted;},
 select:(i,p)=>mounted.select(i,p),deliver:()=>true,engine,geometry:charts.geometry};c=create(host);
 ck((await c.load({selection:null,metric:'phones',mode})).state==='ready','load view');
 const plot=d.find(x=>x.className==='chart-plot'),detail=d.find(x=>x.className==='chart-detail'),rows=d.findAll(x=>x.tag==='tr');
 ck(plot.dataset.selected==='10'&&plot.dataset.locked==='false','source selection');
 ck(rows.length===32,'full timeline');ck(rows[0].children.some(x=>x.textContent==='Ориентир')===canPlan,'plan rights');
 ck(d.findAll(x=>x.getAttribute('data-trend-export')!==null).length===3&&!d.find(x=>x.getAttribute('data-trend-export')==='card'),'export rights');
 ck(d.find(x=>x.tag==='select'&&x.getAttribute('aria-label')==='Салон').children.length===count+1,'authorized selector');
 const pointX=i=>20+600/31*(i+.5);
 plot.events.pointermove({clientX:pointX(0),pointerType:'mouse'});ck(plot.dataset.selected==='1'&&detail.textContent.includes('01.12.2026'),'hover');
 plot.events.click({clientX:pointX(2)});ck(plot.dataset.selected==='3'&&plot.dataset.locked==='true'&&rows[3].getAttribute('aria-selected')==='true','click gap');
 plot.events.pointermove({clientX:pointX(5),pointerType:'mouse'});ck(plot.dataset.selected==='3','locked hover');
 plot.events.pointerleave();ck(plot.dataset.selected==='3','locked leave');
 plot.events.keydown({key:'ArrowRight',preventDefault(){}});ck(plot.dataset.selected==='4','keyboard');
 mounted.setBusy(true);plot.events.keydown({key:'End',preventDefault(){}});ck(plot.dataset.selected==='4'&&plot.getAttribute('aria-disabled')==='true','busy');
 ck(d.findAll(x=>['button','select'].includes(x.tag)).every(x=>x.disabled),'controls locked');
 mounted.setBusy(false);plot.events.keydown({key:'Escape',preventDefault(){}});ck(plot.dataset.selected==='10'&&plot.dataset.locked==='false','unlock');
 const filter=d.find(x=>x.tag==='select'&&x.getAttribute('aria-label')==='Салон');filter.value='S0';filter.events.change();ck(calls.at(-1).selection==='S0'&&calls.at(-1).mode===mode,'filter callback');
 d.find(x=>x.getAttribute('data-trend-export')==='text').events.click();ck(sent.at(-1)==='text','export callback');
 valid=false;plot.events.click({clientX:pointX(0)});ck(d.root.children.length===0,'stale cleared');
 }
 return n;
}
module.exports={run};
if(require.main===module)run().then(n=>console.log('PASS '+n+' trend DOM assertions')).catch(e=>{console.error(e);process.exitCode=1;});

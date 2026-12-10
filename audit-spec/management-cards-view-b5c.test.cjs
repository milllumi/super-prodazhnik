'use strict';
const {mount}=require('./management-cards-view-b5c.cjs'),{cards}=require('./management-cards-b5a.cjs'),client=require('./management-cards-client-b5c.cjs'),{fixture}=require('./management-cards-b5a.test.cjs'),charts=require('../q34-preview-charts.js');
const all={chart:true,card:true,text:true,xlsx:true},scopeOf=({ownerTag,...s})=>s;
function dom(){
 const doc={createElement:t=>node(t),createElementNS:(_ns,t)=>node(t)};
 function node(tag){return {tag,ownerDocument:doc,children:[],attrs:{},events:{},dataset:{},textContent:'',className:'',value:'',disabled:false,append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},addEventListener(k,f){this.events[k]=f;},getBoundingClientRect(){return {left:0,width:640};},querySelectorAll(q){return descend(this).filter(x=>q.split(',').includes(x.tag));}};}
 function descend(x){return x.children.flatMap(z=>[z,...descend(z)]);}
 const root=node('main');return {root,find:(x,f)=>descend(x).find(f),findAll:(x,f)=>descend(x).filter(f)};
}
function run(){
 let n=0,cases=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 const fmt=x=>x===null?'—':x.toLocaleString('ru-RU',{maximumFractionDigits:2});
 for(const [role,count] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,count,'DEMO OWNER'),s=scopeOf(f.scope);
 for(const selection of [null,...s.shops.map(x=>x.code)])for(const by of ['salons','emp'])for(const schedule of [f.packet.schedule,null]){
 const q={by,selection},d=cards({...f.packet,schedule},f.scope,q),o=dom(),calls=[],exports=[],chosen=[];let h;
 h=mount(o.root,d,s,q,all,charts,{load:v=>calls.push(v),select:(id,i,l)=>{chosen.push([id,i,l]);h.select(id,i,l);},exportAction:(id,k,i)=>exports.push([id,k,i])});cases++;
 ck(!!h,'mounted');const articles=o.findAll(o.root,x=>x.tag==='article');
 ck(articles.length===7,'seven visible cards');
 ck(o.findAll(o.root,x=>x.getAttribute('data-cards-by')!==null).length===2,'authorized tabs');
 ck(o.find(o.root,x=>x.tag==='select').children.length===count+1,'full scope selector');
 for(const [j,c] of d.cards.entries()){
 const a=articles[j],body=a.children[0],rail=a.children[1],rows=o.findAll(body,x=>x.tag==='tbody')[0].children;
 ck(a.getAttribute('data-card-id')===c.id,'stable card id');
 ck(body.className.includes('cards-audit-body')&&rail.className.includes('cards-audit-actions'),'separate action area');
 ck(rows.length===c.rows.length,'all rows visible');
 ck(o.find(body,x=>x.className==='rp-big num').textContent===fmt(c.selectedSubtotal),'same total');
 ck(o.findAll(rail,x=>x.tag==='button').length===(by==='salons'?4:3),'correct actions');
 for(let i=0;i<rows.length;i++){
 const r=c.rows[i],cells=rows[i].children;ck(cells[0].textContent===(by==='salons'?r.shop.name:r.employee.name),'rank order');
 if(by==='salons')ck(cells[1].textContent===fmt(r.observedSubtotal)&&cells[2].textContent===fmt(r.values.at(-1)),'initial day');
 else ck(cells[1].textContent===fmt(r.days)&&cells[2].textContent===fmt(r.observedSubtotal)&&cells[3].textContent===fmt(r.perShift),'staff ratio and count');
 }
 if(by==='salons'){
 const plot=o.find(body,x=>x.className==='chart-plot'),detail=o.find(body,x=>x.className==='chart-detail');
 ck(plot.dataset.selected==='10'&&plot.dataset.locked==='false','source default');
 ck(!o.find(body,x=>x.tag==='circle'&&x.getAttribute('data-index')==='2'),'gap not drawn');
 const at=i=>20+600/10*(i+.5);
 plot.events.pointermove({clientX:at(0),pointerType:'mouse'});ck(plot.dataset.selected==='1','hover');
 plot.events.click({clientX:at(2)});ck(plot.dataset.selected==='3'&&plot.dataset.locked==='true'&&detail.textContent.includes('03.12.2026'),'locked gap');
 ck(rows.every(r=>r.children[2].textContent==='—'),'selected gap remains unknown');
 plot.events.pointermove({clientX:at(4),pointerType:'mouse'});plot.events.pointerleave();ck(plot.dataset.selected==='3','locked hover and leave');
 plot.events.keydown({key:'ArrowRight',preventDefault(){}});ck(plot.dataset.selected==='4'&&plot.dataset.locked==='true','keyboard');
 ck(rows.every((r,i)=>r.children[2].textContent===fmt(c.rows[i].values[3])),'day matches row');
 const m=client.model(d,s,q,c.id,3,'text',all);
 ck(m.table.rows.every((r,i)=>fmt(r[2])===rows[i].children[2].textContent),'same export selection');
 o.find(rail,x=>x.getAttribute('data-cards-export')==='text').events.click();ck(JSON.stringify(exports.at(-1))===JSON.stringify([c.id,'text',3]),'export event includes exact card/day');
 plot.events.keydown({key:'Escape',preventDefault(){}});ck(plot.dataset.selected==='10'&&plot.dataset.locked==='false','unlock');
 }else{
 ck(!o.find(body,x=>x.className==='chart-plot'),'no fake employee graph');
 ck(!o.find(rail,x=>x.getAttribute('data-cards-export')==='chart'),'no employee chart button');
 o.find(rail,x=>x.getAttribute('data-cards-export')==='text').events.click();ck(JSON.stringify(exports.at(-1))===JSON.stringify([c.id,'text',null]),'employee export no date selection');
 }
 }
 if(by==='salons'){
 const p0=o.find(articles[0],x=>x.className==='chart-plot'),p1=o.find(articles[1],x=>x.className==='chart-plot');
 ck(h.select('screen',0,true)&&p0.dataset.selected==='1'&&p1.dataset.selected==='10','independent card dates');
 ck(!h.select('screen',99,true)&&!h.select('foreign',0,true),'invalid selection');
 }
 const filter=o.find(o.root,x=>x.tag==='select');filter.value='S0';filter.events.change();ck(calls.at(-1).selection==='S0'&&calls.at(-1).by===by,'filter event');
 h.setBusy(true);const before=exports.length;o.find(articles[0],x=>x.getAttribute('data-cards-export')==='text').events.click();ck(exports.length===before&&!h.select('screen',0,true),'busy guarded');
 ck(o.findAll(o.root,x=>['button','select'].includes(x.tag)).every(x=>x.disabled),'busy controls');
 h.setBusy(false);ck(o.findAll(o.root,x=>['button','select'].includes(x.tag)).every(x=>!x.disabled),'unlock controls');
 const old=o.find(articles[0],x=>x.getAttribute('data-cards-export')==='text');h.destroy();old.events.click();ck(!o.root.children.length&&exports.length===before,'destroy old event');
 }
 const q={by:'salons',selection:null},d=cards(f.packet,f.scope,q),o=dom();
 const h=mount(o.root,d,{...s,canStaff:false,staff:[]},q,{chart:false,card:false,text:true,xlsx:false},charts,{load(){},select(){},exportAction(){}});
 ck(!!h&&o.findAll(o.root,x=>x.getAttribute('data-cards-by')!==null).length===1,'staff tab denied');
 ck(o.findAll(o.root,x=>x.getAttribute('data-cards-export')!==null).length===7,'only text allowed');
 ck(!JSON.stringify(d).includes('Демо Сотрудник'),'redacted salon DTO');
 h.destroy();
 ck(mount(o.root,d,s,q,null,charts,{load(){},select(){},exportAction(){}})===null,'default deny');
 const bad={...d,servingReady:true};ck(mount(o.root,bad,s,q,all,charts,{load(){},select(){},exportAction(){}})===null&&!o.root.children.length,'bad DTO no render');
 }
 return {assertions:n,cases};
}
module.exports={run};
if(require.main===module)console.log(run());

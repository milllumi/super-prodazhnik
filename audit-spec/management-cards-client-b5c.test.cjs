'use strict';
const {cards}=require('./management-cards-b5a.cjs'),ui=require('./management-cards-client-b5c.cjs'),{fixture}=require('./management-cards-b5a.test.cjs'),charts=require('../q34-preview-charts.js'),engine=require('../q34-preview-export.js');
const rights={chart:true,card:true,text:true,xlsx:true},clone=x=>JSON.parse(JSON.stringify(x));
const scopeOf=({ownerTag,...s})=>s;
function run(){
 let assertions=0,cases=0,exports=0;
 const ck=(x,label)=>{if(!x)throw Error('assertion '+(assertions+1)+': '+label);assertions++;};
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,n,'DEMO OWNER'),s=scopeOf(f.scope);
 for(const selection of [null,...s.shops.map(x=>x.code)])for(const by of ['salons','emp'])for(const schedule of [f.packet.schedule,null]){
 const q={by,selection},d=cards({...f.packet,schedule},f.scope,q);cases++;
 ck(!!ui.read(d,s,q),'valid DTO');
 for(const c of d.cards){
 const index=by==='salons'?2:null,v=ui.state(d,s,q,c.id,index);
 ck(v&&v.card.id===c.id&&v.card.rows.length===c.rows.length,'rows preserved');
 ck(v.cards.length===7&&v.filters.length===n,'all selectors');
 ck(v.card.selectedSubtotal===c.selectedSubtotal,'total');
 ck(v.shiftNotice!==null===(by==='emp'),'shift provenance');
 if(by==='salons'){
 ck(v.chart.series[0].values[2]===null&&v.selected===2,'gap selection');
 ck(v.chart.series[0].style==='dashed'&&charts.geometry(v.chart).series[0].points[2]===null,'dotted gaps');
 ck(v.card.rows.every((r,i)=>r.selectedValue===c.rows[i].values[2]),'selected values');
 }else ck(v.chart===null&&v.selected===null&&v.card.rows.every(r=>r.confirmedPerShift===null),'no fake staff trend');
 const m=ui.model(d,s,q,c.id,index,'xlsx',rights);ck(m&&m.table.rows.length===c.rows.length,'export rows');
 for(let i=0;i<c.rows.length;i++){
 const r=c.rows[i],x=m.table.rows[i];
 if(by==='salons'){ck(x[0]===r.shop.name&&x[1]===r.observedSubtotal&&x[2]===r.values[2],'export selected and total');ck(JSON.stringify(x.slice(6))===JSON.stringify(r.values),'full hidden daily matrix');}
 else ck(x[0]===r.employee.name&&x[3]===r.days&&x[5]===r.observedSubtotal&&x[6]===r.perShift&&x[7]===null,'export staff basis');
 }
 const text=ui.exportFor(d,s,q,c.id,index,'text',rights);ck(text.includes(d.notice)&&text.includes(c.title),'text audit context');ck(by==='salons'||text.includes('действующая формула не изменена'),'shift caveat');
 const b=ui.exportFor(d,s,q,c.id,index,'xlsx',rights,engine);ck(b instanceof Uint8Array&&b[0]===80&&b[1]===75,'actual workbook');exports++;
 for(const k of Object.keys(rights))ck(ui.model(d,s,q,c.id,index,k,{...rights,[k]:false})===null,'denied '+k);
 for(const k of ['chart','card']){
 let called=0;const out=ui.exportFor(d,s,q,c.id,index,k,rights,{image:(a,kind,doc,g)=>{called++;ck(kind===k&&a.table.headers.length===5&&a.table.rows.length===c.rows.length,'compact image table');ck(by==='emp'?a.m===null:g(a.m)!==null,'image geometry');return 'canvas';}}, {},charts.geometry);
 ck(by==='emp'&&k==='chart'?out===null&&called===0:out==='canvas'&&called===1,'image format');
 }
 }
 }
 const q={by:'emp',selection:null},d=cards(f.packet,f.scope,q);ck(ui.read(d,{...s,canStaff:false},q)===null,'staff permission');
 const salon=cards(f.packet,f.scope,{by:'salons',selection:null});ck(ui.read(salon,{...s,canStaff:false},{by:'salons',selection:null})!==null,'salons without staff rights');
 }
 const f=fixture('ТМ',11,'DEMO OWNER'),s=scopeOf(f.scope),q={by:'salons',selection:null},d=cards(f.packet,f.scope,q);
 for(const mutate of [x=>x.servingReady=true,x=>x.cards.pop(),x=>x.cards[0].rows.pop(),x=>x.cards[0].rows[0].shop.code='foreign',x=>x.cards[0].rows[0].observedSubtotal=999,x=>x.cards[0].daily[2]=0,x=>x.cards[0].rows[0].fact=0,x=>x.cards[0].rows[0].noSaleDays=2,x=>x.cards[0].plan[0]=1,x=>x.cards[0].rows[0].values[0]=NaN,x=>x.filters.reverse(),x=>x.cards[0].rows[0].secret='demo',x=>delete x.cards[0].rows[0].values[2],x=>delete x.cards[0].plan[0],x=>delete x.cards[0].daily[2]]){
 const z=clone(d);mutate(z);ck(ui.read(z,s,q)===null,'reject forged DTO');
 }
 const eQ={by:'emp',selection:null},e=cards(f.packet,f.scope,eQ);
 for(const mutate of [x=>x.cards[0].rows[0].employee.id='foreign',x=>x.cards[0].rows[0].days=999,x=>x.cards[0].rows[0].perShift=999,x=>x.cards[0].rows[0].confirmedPerShift=0,x=>x.cards[0].rows.pop(),x=>x.cards[0].rows[0].daySource='actual',x=>x.cards[0].unattributedSubtotal=999]){
 const z=clone(e);mutate(z);ck(ui.read(z,s,eQ)===null,'reject forged staff DTO');
 }
 ck(ui.state(d,s,q,'screen',10)===null&&ui.state(e,s,eQ,'screen',0)===null,'invalid date');
 ck(ui.model(d,s,q,'screen',null,'xlsx',null)===null,'default deny');
 const spoof=clone(s);spoof.shops[0].name='Чужой салон';ck(ui.read(d,spoof,q)===null,'independent scope');
 const empty=cards({...f.packet,rows:[],schedule:null},f.scope,q);ck(ui.read(empty,s,q)!==null&&ui.state(empty,s,q,'screen').chart.series[0].values.every(x=>x===null),'empty remains null');
 const g=fixture('РТТ',1,'DEMO OWNER');g.scope.shops[0].name='=DEMO';const z=cards(g.packet,g.scope,q);ck(ui.exportFor(z,scopeOf(g.scope),q,'screen',null,'text',rights).includes("'=DEMO\t"),'formula-safe text');
 return {assertions,cases,exports};
}
module.exports={run};
if(require.main===module)console.log(run());

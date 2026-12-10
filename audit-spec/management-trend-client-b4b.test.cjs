'use strict';
const ui=require('./management-trend-client-b4b.cjs'),{fixture}=require('./management-trend-b4a.test.cjs'),charts=require('../q34-preview-charts.js'),engine=require('../q34-preview-export.js');
const ids=['phones','acc','serv','sim','ins'],rights={chart:true,card:true,text:true,xlsx:true};
function run(){
 let n=0,cases=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 for(const [role,count] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,count);
 for(const selection of [null,...f.scope.shops.map(s=>s.code)])for(const metric of ids)for(const mode of ['daily','cumulative'])for(const canPlan of [true,false]){
 const q={selection,metric,mode},scope={...f.scope,canPlan},v=ui.state(f.snapshot,scope,q);cases++;
 ck(v.interaction.index===9&&!v.interaction.locked,'default source date');
 const act=(current,event)=>ui.transition(f.snapshot,scope,q,current,event);
 let s=act(v.interaction,{type:'hover',index:0});ck(s.index===0&&!s.locked,'hover');
 s=act(s,{type:'lock',index:2});ck(s.index===2&&s.locked,'lock gap');
 ck(act(s,{type:'hover',index:7}).index===2&&act(s,{type:'leave'}).index===2,'preserve lock');
 ck(act(s,{type:'keyboard',index:30}).index===30,'keyboard future');
 ck(act(s,{type:'unlock'}).index===9&&!act(s,{type:'unlock'}).locked,'unlock');
 ck(act(s,{type:'hover',index:31})===null,'bad index');
 for(const k of Object.keys(rights))ck(ui.model(f.snapshot,scope,q,s,k,{...rights,[k]:false})===null,'denied '+k);
 const m=ui.model(f.snapshot,scope,q,s,'xlsx',rights);ck(m.selected===2&&m.context.some(x=>x.includes('03.12.2026')&&x.includes('зафиксирована')),'selected context');
 ck(m.chart.rows.length===31&&m.table.rows.length===31,'full timeline');
 ck(m.table.headers.includes('Календарный ориентир')===canPlan,'plan rights');
 for(let i=0;i<31;i++){
 ck(m.chart.rows[i][0]===v.points[i].date&&m.table.rows[i][0]===v.points[i].date,'dates');
 ck(m.chart.rows[i].slice(1).every((x,j)=>x===v.chart.series[j].values[i]),'exact chart');
 ck(m.table.rows[i][1]===v.points[i].observedDaily&&m.table.rows[i][2]===v.points[i].observedCumulative,'exact data');
 }
 ck(m.chart.rows[2].at(-1)===null,'gap remains null');
 const t=ui.exportFor(f.snapshot,scope,q,s,'text',rights);ck(t.includes('03.12.2026')&&t.includes('зафиксирована')&&t.includes(v.notice),'text context');
 const b=ui.exportFor(f.snapshot,scope,q,s,'xlsx',rights,engine);ck(b instanceof Uint8Array&&b[0]===80&&b[1]===75,'actual xlsx bytes');
 // The renderer receives the very same chart/selection and compact card rows.
 for(const k of ['chart','card']){
 let called=0;const result=ui.exportFor(f.snapshot,scope,q,s,k,rights,{image:(a,kind,doc,g)=>{called++;ck(kind===k&&a.selected===2&&a.m.series.length===m.m.series.length,'image scope');ck(JSON.stringify(a.m)===JSON.stringify(m.m)&&g(a.m)!==null,'image exact geometry');ck(a.table.rows.length===31&&a.table.headers.length===5,'compact table');return 'canvas';}}, {},charts.geometry);
 ck(called===1&&result==='canvas','image adapter');
 }
 }
 }
 const f=fixture('ТМ',11),q={selection:null,metric:'phones',mode:'daily'};
 ck(ui.state(f.snapshot,f.scope,q,{index:0,locked:1})===null,'invalid lock');
 ck(ui.model(f.snapshot,f.scope,q,null,'text',null)===null,'default deny');
 ck(ui.state(f.snapshot,{...f.scope,canResults:false},q)===null,'result denied');
 return {assertions:n,cases};
}
module.exports={run};
if(require.main===module)console.log(run());

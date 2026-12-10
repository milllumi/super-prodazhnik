'use strict';
const {create}=require('./management-trend-controller-b4c.cjs'),{fixture}=require('./management-trend-b4a.test.cjs'),engine=require('../q34-preview-export.js'),charts=require('../q34-preview-charts.js');
const clone=x=>JSON.parse(JSON.stringify(x)),all={chart:true,card:true,text:true,xlsx:true},query={selection:null,metric:'phones',mode:'cumulative'};
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
async function flush(){for(let i=0;i<30;i++)await Promise.resolve();}
function scenario(role='ТМ',count=11){
 const f=fixture(role,count),cfg={context:{scope:f.scope,asOf:f.snapshot.asOf},snapshot:f.snapshot,rights:{...all}},paints=[],selections=[],deliveries=[],requests=[];
 let epoch=0,valid=true,cReads=0,sReads=0,rReads=0;
 const host={capture:()=>{const e=epoch;return ()=>valid&&e===epoch;},readContext:()=>{cReads++;return cfg.onContext?cfg.onContext(cReads):clone(cfg.context);},readSnapshot:()=>{sReads++;return cfg.onSnapshot?cfg.onSnapshot(sReads):clone(cfg.snapshot);},readRights:q=>{rReads++;requests.push(q);return cfg.onRights?cfg.onRights(rReads,q):clone(cfg.rights);},paint:(v,r)=>{paints.push({v,r});return cfg.paintResult??true;},select:(i,p)=>{selections.push({i,p});return cfg.selectResult??true;},clear:()=>{paints.length=0;selections.length=0;return cfg.clearResult??true;},deliver:(kind,v,g,q,i)=>{if(!g())throw Error('stale');deliveries.push({kind,v,g,q,i});return cfg.deliverResult??true;},engine,geometry:charts.geometry};
 return {c:create(host),cfg,paints,selections,deliveries,requests,logout:()=>{valid=false;epoch++;},counts:()=>({cReads,sReads,rReads})};
}
async function run(){
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 for(const [role,count] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const canPlan of [true,false]){
 const s=scenario(role,count);s.cfg.context.scope.canPlan=canPlan;
 for(const mode of ['daily','cumulative'])for(const selection of [null,'S0']){
 const q={...query,mode,selection,metric:'sim'};
 ck((await s.c.load(q)).state==='ready','load');const v=s.paints.at(-1).v;
 ck(v.chart.series.length===(mode==='cumulative'&&canPlan?2:1),'plan rights');
 ck(v.filters.length===count+1&&!('shops' in v)&&!('calendar' in v),'only projected data');
 ck(canPlan||v.points.every(p=>p.calendarTarget===null),'no plan target');
 ck(s.c.interact({type:'hover',index:0}).state==='ready'&&s.selections.at(-1).i.index===0,'hover');
 ck(s.c.interact({type:'lock',index:2}).state==='ready'&&s.selections.at(-1).i.locked,'lock gap');
 ck(s.c.interact({type:'hover',index:4}).state==='ready'&&s.selections.at(-1).i.index===2,'locked hover');
 ck(s.c.interact({type:'leave'}).state==='ready'&&s.selections.at(-1).i.index===2,'locked leave');
 ck(s.c.interact({type:'keyboard',index:4}).state==='ready'&&s.selections.at(-1).i.index===4,'keyboard');
 ck(s.c.interact({type:'hover',index:31}).state==='invalid_request','invalid index');
 ck((await s.c.exportAction('text')).state==='dispatched','text');
 const t=s.deliveries.at(-1);ck(t.i.index===4&&t.i.locked&&t.v.includes('05.12.2026')&&t.q.metric==='sim','exact selected export');
 ck(canPlan||!t.v.includes('Календарный ориентир'),'plan export denied');
 ck((await s.c.exportAction('xlsx')).state==='dispatched'&&s.deliveries.at(-1).v instanceof Uint8Array,'xlsx');
 ck(s.c.interact({type:'unlock'}).state==='ready'&&s.selections.at(-1).i.index===9,'unlock');
 }
 ck(s.c.cancel()&&s.deliveries.every(x=>!x.g()),'cancel invalidates');
 }
 for(const [label,mut,q,expected] of [
 ['no result right',s=>s.cfg.context.scope.canResults=false,query,'forbidden'],['foreign',()=>{},{...query,selection:'foreign'},'forbidden'],['bad scope',s=>s.cfg.context.scope.shops=[],query,'scope_unavailable'],
 ['bad date',s=>s.cfg.context.asOf='32.12.2026',query,'scope_unavailable'],['logout',s=>s.logout(),query,'signed_out'],['invalid metric',()=>{},{...query,metric:'bad'},'invalid_request']
 ]){const s=scenario();mut(s);ck((await s.c.load(q)).state===expected,label);ck(s.counts().sReads===0&&!s.paints.length,'no read');}
 for(const [label,mut,expected] of [
 ['wrong cutoff',s=>s.cfg.context.asOf='11.12.2026','invalid_response'],['fake readiness',s=>s.cfg.snapshot.servingReady=true,'invalid_response'],
 ['drift',s=>s.cfg.onContext=i=>i===2?{...s.cfg.context,asOf:'11.12.2026'}:s.cfg.context,'scope_changed'],
 ['drift after rights',s=>s.cfg.onContext=i=>i===3?{...s.cfg.context,asOf:'11.12.2026'}:s.cfg.context,'scope_changed'],
 ['bad rights',s=>s.cfg.rights={text:true},'forbidden'],['paint failure',s=>s.cfg.paintResult=false,'cleanup_failed']
 ]){const s=scenario();mut(s);ck((await s.c.load(query)).state===expected,label);ck(!s.paints.length&&!s.deliveries.length,'clear');}
 for(const [label,mut,expected] of [
 ['context drift',s=>s.cfg.context.asOf='11.12.2026','scope_changed'],['rights revoked',s=>s.cfg.rights.text=false,'forbidden'],
 ['final rights',s=>s.cfg.onRights=i=>({...all,text:i!==3}),'forbidden'],['last context',s=>s.cfg.onContext=i=>i===6?{...s.cfg.context,asOf:'11.12.2026'}:s.cfg.context,'scope_changed'],
 ['snapshot changed',s=>s.cfg.snapshot.calendar.goalsCumulative[0]=0,'source_changed']
 ]){const s=scenario();await s.c.load(query);mut(s);ck((await s.c.exportAction('text')).state===expected,label);ck(!s.deliveries.length&&!s.paints.length,'clear revoked');}
 let s=scenario(),g=defer();s.cfg.onSnapshot=i=>i===1?g.promise:s.cfg.snapshot;let p=s.c.load(query);await flush();
 ck((await s.c.load({...query,metric:'sim'})).state==='ready','new filter');g.resolve(s.cfg.snapshot);ck((await p).state==='stale'&&s.paints.length===1&&s.paints[0].v.metric==='sim','old response cannot clear');
 s=scenario();await s.c.load(query);g=defer();s.cfg.onRights=i=>i===2?g.promise:all;p=s.c.exportAction('text');await flush();ck(s.c.interact({type:'lock',index:0}).state==='busy','lock during export');ck((await s.c.exportAction('xlsx')).state==='busy','duplicate blocked');s.logout();s.c.cancel();g.resolve(all);ck((await p).state==='stale'&&!s.deliveries.length,'logout in export');
 s=scenario();await s.c.load(query);s.cfg.selectResult=false;ck(s.c.interact({type:'hover',index:0}).state==='cleanup_failed'&&!s.paints.length,'selection failure');
 return n;
}
module.exports={run};
if(require.main===module)run().then(n=>console.log('PASS '+n+' trend controller assertions')).catch(e=>{console.error(e);process.exitCode=1;});

'use strict';
const controller=require('./management-analytics-export-controller-b6c.cjs'),adapter=require('./management-analytics-export-b6c.cjs'),combined=require('./management-analytics-combined-b6c.cjs'),{analytics}=require('./management-analytics-b6a.cjs'),{staffContribution:staff}=require('./management-staff-contribution-b6b.cjs'),{tariffKpi:sim}=require('./management-sim-kpi-b6b.cjs'),{fixture}=require('./management-trend-b4a.test.cjs'),engine=require('../q34-preview-export.js'),charts=require('../q34-preview-charts.js');
const source=require('node:fs').readFileSync(require.resolve('./management-analytics-export-b6c.cjs'),'utf8');const adapterWithModel=m=>{const mod={exports:{}};Function('module','require',source)(mod,()=>({model:()=>m}));return mod.exports;};
function run(controller,adapter,combined,analytics,staff,sim,fixture,engine,charts,adapterWithModel){
 let checks=0,cases=0,dispatches=0,stressCells=0;const ck=(ok,msg)=>{checks++;if(!ok)throw Error(checks+' '+msg);},clone=x=>JSON.parse(JSON.stringify(x));
 const sections=['daily','weekly','risk','staff','staffSalons','tariffs','tariffSalons','simKpi','barakat'],rights={chart:true,card:true,text:true,xlsx:true};
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]]){const f=fixture(role,n),shops=f.scope.shops,base={period:f.scope.period,role,shops};
 for(const selection of [null,...shops.map(sh=>sh.code)])for(const canPlan of [true,false]){
 const source={...base,canPace:true,canPlan,canRisk:true,canStaff:true,canSim:true},q={selection,metric:'phones',week:null,riskState:'all'},qq={selection},cutoffs={pace:f.snapshot.asOf,staff:'08.12.2026',sim:'09.12.2026'},roster=shops.map(sh=>({name:'Демо',shop:sh.code})),scope={...source,cutoffs,staff:roster.filter(r=>selection===null||r.shop===selection)};
 const packet=(day,asOf)=>({period:base.period,day,asOf,sourceComplete:false}),data={pace:analytics(f.snapshot,source,q),staff:staff({...packet(8,cutoffs.staff),roster,rows:shops.map((sh,i)=>({name:'Демо',shop:sh.code,ownerTag:'owner',day:8,metric:'phones',value:i-1}))},{...base,ownerTag:'owner',canStaff:true},qq),sim:sim({...packet(9,cutoffs.sim),rows:shops.map((sh,i)=>({shop:sh.code,ownerTag:'owner',day:9,product:'T',quantity:i-1})),tariffs:[{product:'T',group:'Premium'}],exclusions:[]},{...base,ownerTag:'owner',canSim:true},qq)};
 for(const section of sections){cases++;let session=true,revision='r1',v={revision,data,scope,query:q,rights:{...rights}},sent=[],hook=null;
 const c=controller.create({capture:()=>()=>session,read:()=>v},{workbook:m=>{if(hook)hook();return engine.workbook(m);},image:()=>({fake:true})},charts.geometry,{},(kind,value,guard,meta)=>{ck(guard(),'guard at dispatch');sent.push({kind,meta,guard});dispatches++;return true;});
 let r=c.refresh(section);ck(r.state==='ready'&&r.page===0,'initial page');const info=adapter.pageInfo(data,scope,q,section,rights);ck(r.pages.total===info.total,'page count');ck(c.navigate(info.total-1).page===info.total-1,'last page');ck(c.navigate(-1).state==='invalid_request'&&c.navigate(info.total).state==='invalid_request','page bounds');
 ck(c.exportAction('card').state==='dispatched'&&sent.at(-1).meta.page===info.total-1,'selected page');
 const delayed=sent.at(-1).guard;ck(delayed(),'delivery guard valid');if(info.total>1){c.navigate(0);ck(!delayed(),'page change invalidates delivery');c.navigate(info.total-1);}const prior=v;v={...v,rights:{...rights,card:false}};ck(!delayed(),'delivery rechecks rights');v=prior;
 ck(c.exportAction('text').state==='dispatched'&&sent.at(-1).meta.page===null,'text full');ck(c.exportAction('xlsx').state==='dispatched','workbook');
 ck(c.exportAction('chart').state===(['daily','barakat'].includes(section)?'dispatched':'forbidden'),'chart rights');
 ck(c.refresh(section).page===0,'refresh reset');v={...v,revision:'r2'};const before=sent.length;ck(!sent.at(-1).guard(),'delayed guard rejects revised source');ck(c.exportAction('text').state==='source_changed'&&sent.length===before,'revision changed');
 ck(c.refresh(section).state==='ready','refresh after revision');v={...v,rights:{...rights,text:false}};ck(c.exportAction('text').state==='source_changed','rights revocation');ck(c.refresh(section).state==='ready'&&c.exportAction('text').state==='forbidden','denied fresh');
 v={...v,rights:{...rights}};ck(c.refresh(section).state==='ready','restore rights');hook=()=>{session=false;};ck(c.exportAction('xlsx').state==='stale','session changes during engine');ck(sent.length===before,'no stale dispatch');hook=null;session=true;ck(c.refresh(section).state==='ready','new session');v={...v,query:{...q,week:4}};ck(c.navigate(0).state==='source_changed','filter changes clear page');
 v={revision,data,scope,query:q,rights:{...rights,card:false}};ck(c.refresh(section).pages===null&&c.exportAction('card').state==='forbidden','no card right');ck(c.navigate(0).state==='invalid_request','no pages');c.cancel();ck(c.exportAction('text').state==='stale','cancel');c.destroy();ck(c.refresh(section).state==='stale','destroy');
 }
 }}
 // Exercise actual adapter guard at exact cell limits without materializing a producer-sized payload.
 // Repeated rows are intentional synthetic model inputs at the adapter boundary.
 const table=(n,w)=>({title:'Stress',headers:Array.from({length:w},(_,i)=>'C'+i),rows:Array(n).fill(Array(w).fill(0))});
 for(const [n,w,expected] of [[9999,100,'ready'],[10000,100,'size_limit'],[0,16385,'size_limit'],[1048574,1,'size_limit'],[24999,40,'ready'],[25000,40,'size_limit']]){
  let invoked=0;const m={title:'Stress',context:[],chart:null,table:table(n,w),selected:null,m:null},a=adapterWithModel(m);
  const out=a.exportFor(null,null,null,'daily','xlsx',rights,null,{workbook(){invoked++;return new Uint8Array([80,75]);}},charts.geometry,null);
  ck(out?.state===expected,'workbook boundary');ck(invoked===(expected==='ready'?1:0),'guard before engine');stressCells=Math.max(stressCells,(n+1)*w);
 }
 // Actual workbook engine at moderate size, all numeric cells (not stub).
 const rows=table(12000,12),model={title:'Stress',context:['12000 rows'],chart:null,table:rows,selected:null,m:null},a=adapterWithModel(model),out=a.exportFor(null,null,null,'daily','xlsx',rights,null,engine,charts.geometry,null);
 ck(out?.state==='ready'&&out.bytes.length>1000000,'actual large workbook');ck(out.bytes[0]===80&&out.bytes[1]===75,'large ZIP header');
 const large=adapterWithModel({title:'Stress',context:[],chart:null,table:table(301,34),selected:null,m:null}),info=large.pageInfo(null,null,null,'staff',rights),coverage=new Set();let pageCalls=0;
 for(let page=0;page<info.total;page++){const r=large.exportFor(null,null,null,'staff','card',rights,page,{image(m){pageCalls++;ck(m.table.headers.length<=5&&m.table.rows.length<=12,'page bounds stress');return {fake:true};}},charts.geometry,{});ck(r.state==='ready','large page');for(let i=r.start;i<r.end;i++)for(const j of r.columns)coverage.add(i+':'+j);}
 ck(coverage.size===301*34&&pageCalls===info.total,'large page full coverage');return {checks,cases,dispatches,stressCells,largeWorkbookBytes:out.bytes.length,largeCardPages:info.total};
}
console.log(run(controller,adapter,combined,analytics,staff,sim,fixture,engine,charts,adapterWithModel));

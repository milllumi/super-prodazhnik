'use strict';
const {create}=require('./management-daily-controller-b3c.cjs'),{daily}=require('./management-daily-b3a.cjs'),calc=require('../day-sheet-calculator.js'),engine=require('../q34-preview-export.js');
const clone=x=>JSON.parse(JSON.stringify(x)),date=d=>String(d).padStart(2,'0')+'.12.2026',ids=['phones','acc','serv','sim','ins'];
const defer=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
async function flush(){for(let i=0;i<30;i++)await Promise.resolve();}
function fixture(role='ТМ',count=11){
 const shops=Array.from({length:count},(_,i)=>({name:'Демо '+i,code:'S'+i,brand:'т2'})),scope={period:'2026-12',role,shops,canResults:true,canPlan:true},weights=Array.from({length:31},(_,i)=>i===30?null:(i+1)/31);
 const snap={format:'management-snapshot-audit-v1',period:scope.period,asOf:date(10),day:10,role,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:weights,conversionDaily:Array(31).fill(.03)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map(k=>{const v=[0,-5,20][i]??null;return [k,{unit:k==='sim'?'count':'rub',monthly:i?100:0,planState:'matched',days:Array.from({length:10},(_,j)=>({day:j+1,value:j===0?v:null,observation:j===0&&v!==null?'observed_raw':'unknown',comparison:j===0&&v!==null?'raw_only':'both_absent'})),observedDays:v===null?0:1,observedSubtotal:v,fact:null,pct:null,forecast:null,complete:false}];}))}))};
 const inputs={period:scope.period,asOf:snap.asOf,day:10,divisor:4,weights,shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(ids.map(k=>[k,{monthly:i?100:0,base:4,pivot:[0,1,2,3,4,5,6,7,8,9],override:i===1?0:null}]))}))};
 const make=r=>daily(snap,r.mode==='dayplan'?inputs:null,{period:scope.period,role,shops,canPlan:true},{mode:r.mode,day:+r.date.slice(0,2),selection:null},calc);
 return {scope,snap,inputs,make};
}
function scenario(role,count){
 const f=fixture(role,count),cfg={context:{scope:f.scope,asOf:f.snap.asOf},rights:{dayres:{text:true,xlsx:true,png:false},dayplan:{text:false,xlsx:true,png:false}}},paints=[],deliveries=[],requests=[],rightRequests=[];
 let epoch=0,valid=true,contexts=0,reports=0,rights=0;
 const host={capture:()=>{const e=epoch;return ()=>valid&&e===epoch;},readContext:()=>{contexts++;return cfg.onContext?cfg.onContext(contexts):clone(cfg.context);},readReport:r=>{reports++;requests.push(clone(r));return cfg.onReport?cfg.onReport(reports,r):f.make(r);},readRights:r=>{rights++;rightRequests.push(clone(r));return cfg.onRights?cfg.onRights(rights,r):clone(cfg.rights[r.mode]);},paint:v=>{paints.push(v);return cfg.paintResult??true;},clear:()=>{paints.length=0;return cfg.clearResult??true;},deliver:(k,v,g,r)=>{if(!g())throw Error('stale');deliveries.push({k,v,r,g});return cfg.deliverResult??true;},engine};
 return {c:create(host),f,cfg,paints,deliveries,requests,rightRequests,counts:()=>({contexts,reports,rights}),logout:()=>{valid=false;epoch++;},swap:()=>{valid=true;epoch++;}};
}
async function run(){
 let n=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 const res={mode:'dayres',date:date(1)},plan={mode:'dayplan',date:date(10)};
 for(const [role,count] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const s=scenario(role,count);
 for(const q of [res,{mode:'dayres',date:date(10)},plan,{mode:'dayplan',date:date(11)},{mode:'dayplan',date:date(31)}]){
 ck((await s.c.load(q)).state==='ready','load '+role);ck(s.requests.at(-1).asOf===date(10),'trusted cutoff');ck(s.paints.at(-1).content.includes(q.date),'date label');
 ck(s.paints.at(-1).actions.includes('text')===(q.mode==='dayres'),'section action rights');
 for(const k of ids)ck(s.c.change('metric',k).state==='ready','metric');
 ck(s.c.change('full',false).state==='ready','single');ck(s.c.change('selection','S0').state==='ready','selection');ck(s.c.change('selection','foreign').state==='invalid_request','foreign');
 ck((await s.c.exportAction('xlsx')).state==='dispatched','xlsx');ck(s.deliveries.at(-1).v instanceof Uint8Array,'xlsx bytes');ck(s.deliveries.at(-1).r.mode===q.mode&&s.deliveries.at(-1).r.date===q.date,'exact export query');
 ck((await s.c.exportAction('text')).state===(q.mode==='dayres'?'dispatched':'forbidden'),'text policy');
 ck(s.c.change('date',date(2)).state==='invalid_request','date not local');ck(s.c.change('mode','dayplan').state==='invalid_request','mode not local');
 }
 ck(s.c.cancel()&&!s.paints.length,'cancel');ck(s.deliveries.every(x=>!x.g()),'all prior guards invalid');
 }
 for(const [label,q,mut,expected] of [
 ['future result',{mode:'dayres',date:date(11)},()=>{},'forbidden'],['plan denied',plan,s=>s.cfg.context.scope.canPlan=false,'forbidden'],['result denied',res,s=>s.cfg.context.scope.canResults=false,'forbidden'],
 ['extra cutoff',{...res,asOf:date(31)},()=>{},'invalid_request'],['bad month',{mode:'dayres',date:'01.11.2026'},()=>{},'invalid_request'],['invalid context',res,s=>s.cfg.context.scope.shops=[], 'scope_unavailable'],
 ['signed out',res,s=>s.logout(),'signed_out'],['clear fail',res,s=>s.cfg.clearResult=false,'cleanup_failed']
 ]){const s=scenario();mut(s);ck((await s.c.load(q)).state===expected,label);ck(s.counts().reports===0&&!s.paints.length,'no report read '+label);}
 for(const [label,mut,expected] of [
 ['wrong date',s=>s.cfg.onReport=(_i,r)=>s.f.make({...r,date:date(2)}),'invalid_response'],
 ['wrong mode',s=>s.cfg.onReport=(_i,r)=>s.f.make({...r,mode:'dayplan'}),'invalid_response'],
 ['forged readiness',s=>s.cfg.onReport=(_i,r)=>({...s.f.make(r),servingReady:true}),'invalid_response'],
 ['NaN',s=>s.cfg.onReport=(_i,r)=>{const a=s.f.make(r);a.rows[3].directions.phones.observed=NaN;return a;},'unavailable'],
 ['scope changed',s=>s.cfg.onContext=i=>i===2?{...s.cfg.context,asOf:date(11)}:s.cfg.context,'scope_changed'],
 ['scope after rights',s=>s.cfg.onContext=i=>i===3?{...s.cfg.context,asOf:date(11)}:s.cfg.context,'scope_changed'],
 ['bad rights',s=>s.cfg.rights.dayres={text:true},'forbidden'],['paint fail',s=>s.cfg.paintResult=false,'cleanup_failed']
 ]){const s=scenario();mut(s);ck((await s.c.load(res)).state===expected,label);ck(!s.paints.length&&!s.deliveries.length,'no stale output');}
 for(const [label,mut,expected] of [
 ['cutoff drift',s=>s.cfg.context.asOf=date(11),'scope_changed'],
 ['plan revoked',s=>s.cfg.context.scope.canResults=false,'scope_changed'],
 ['right revoked',s=>s.cfg.rights.dayres.text=false,'forbidden'],
 ['final rights',s=>s.cfg.onRights=i=>({text:i!==3,xlsx:true,png:false}),'forbidden'],
 ['last context',s=>s.cfg.onContext=i=>i===6?{...s.cfg.context,asOf:date(11)}:s.cfg.context,'scope_changed'],
 ['changed report',s=>s.cfg.onReport=(_i,r)=>s.f.make({...r,date:date(2)}),'source_changed'],
 ['delivery denied',s=>s.cfg.deliverResult=false,'unavailable']
 ]){const s=scenario();await s.c.load(res);mut(s);ck((await s.c.exportAction('text')).state===expected,label);if(label!=='delivery denied')ck(!s.deliveries.length,'no dispatch');}
 let s=scenario(),g=defer();s.cfg.onReport=(i,r)=>i===1?g.promise:s.f.make(r);
 let p=s.c.load(res);await flush();ck(s.requests.length===1,'old request started');ck((await s.c.load(plan)).state==='ready','new mode ready');g.resolve(s.f.make({...res,asOf:date(10)}));ck((await p).state==='stale','old result rejected');ck(s.paints.length===1&&s.paints[0].content.includes('План день'),'new plan retained');
 s=scenario();await s.c.load(res);g=defer();s.cfg.onRights=(i,r)=>i===2?g.promise:s.cfg.rights[r.mode];p=s.c.exportAction('text');await flush();ck((await s.c.exportAction('xlsx')).state==='busy','duplicate blocked');ck(s.c.change('metric','sim').state==='busy','filter locked');s.logout();s.c.cancel();g.resolve(s.cfg.rights.dayres);ck((await p).state==='stale'&&!s.deliveries.length,'logout in export');
 s=scenario();await s.c.load(res);g=defer();s.cfg.onReport=(i,r)=>i===2?g.promise:s.f.make(r);p=s.c.exportAction('text');await flush();ck((await s.c.load(plan)).state==='ready','switch while export pending');g.resolve(s.f.make({...res,asOf:date(10)}));ck((await p).state==='stale'&&!s.deliveries.length,'old export blocked');ck(s.paints.length===1&&s.paints[0].content.includes('План день'),'new view survives');
 return n;
}
module.exports={run};
if(require.main===module)run().then(n=>console.log('PASS '+n+' daily controller assertions')).catch(e=>{console.error(e);process.exitCode=1;});

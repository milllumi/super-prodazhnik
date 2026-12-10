'use strict';
const assert=require('node:assert/strict'),P=require('../q34-client-personal.js'),S=require('../q34-client-session.js');
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;},ok=a=>{assert.ok(a);n++;};
const period='2026-12',name='Демо СП',role='СП',shop={name:'Демо А',code:'001',brand:'блн'},other={name:'Демо Б',code:'002',brand:'т2'},token='12345678-1234-1234-1234-123456789abc',actor=x=>x===name;
const person={ok:true,format:'q34-personal-v1',period,profile:{name,role,manager:false},shops:[shop,other],work:{hours:100,mainHours:70,mainSalon:shop.name,salonCount:2},salesBonusEstimate:null,sourceStatus:'unconfirmed',incomplete:true,payrollConfirmed:false};
const dir=(id,plan,actual)=>{const observedDays=actual.filter(v=>v!==null).length,observedSubtotal=observedDays?actual.reduce((s,v)=>s+(v??0),0):null,complete=observedDays===3,fact=complete?observedSubtotal:null;return {id,unit:id==='sim'?'count':'rub',plan,actual,observedDays,observedSubtotal,complete,fact,pct:fact===null?null:fact/plan*100};};
const raw={ok:true,format:'q34-point-v1',period,asOf:'03.12.2026',day:3,profile:person.profile,shop,directions:[dir('phones',100,[0,20,-5]),dir('acc',50,[0,null,5]),dir('serv',null,[null,null,null]),dir('sim',10,[0,0,0]),dir('ins',25,[1,2,3])],sourceStatus:'partial',provisional:true,payrollConfirmed:false,private:'secret'};
const expected=P.personal(person,period,role,actor).data;
const project=r=>P.point(r,period,role,actor,expected);
(async()=>{
 const p=project(raw);eq(p.state,'partial');eq(p.data.shop,shop);eq(p.data.directions[0].fact,15);eq(p.data.directions[1].fact,null);eq(p.data.directions[1].observedSubtotal,5);eq(p.data.directions[3].fact,0);eq(p.data.productionReady,false);ok(!JSON.stringify(p).includes('secret'));ok(!JSON.stringify(p).includes(other.name));
 for(const patch of [{period:'2026-11'},{asOf:'31.02.2026'},{day:4},{sourceStatus:'observed'},{payrollConfirmed:true},{provisional:false},{shop:{...shop,code:1}},{directions:raw.directions.slice(1)},{directions:[raw.directions[0],...raw.directions.slice(0,4)]}])eq(project({...raw,...patch}).data,null);
 for(const patch of [{actual:[0,20,'-5']},{plan:0},{fact:0},{observedDays:2},{observedSubtotal:0},{pct:100},{complete:false},{unit:'count'}])eq(project({...raw,directions:[{...raw.directions[0],...patch},...raw.directions.slice(1)]}).data,null);
 eq(project({...raw,shop:other}).state,'scope_changed');eq(project({...raw,profile:{...raw.profile,name:'Другой'}}).state,'scope_changed');
 const E=require('../q34-preview-report-export.js'),X=require('../q34-preview-export.js'),G=require('../q34-preview-charts.js'),C=require('../q34-client-coordinator.js');
 const full=E.project('point',p.data);eq(full.table.rows.length,45);ok(full.table.rows.some(r=>r[2]==='Факт'&&r[3]===null));ok(full.table.rows.some(r=>r[2]==='03.12'&&r[3]===-5));ok(X.text(full).includes('Наблюдаемая сумма'));ok(!X.text(full).includes(other.name));
 const daily={section:'dayres',pointView:true,period,asOf:raw.asOf,day:3,shops:[{...shop,directions:Object.fromEntries(p.data.directions.map(r=>[r.id,{actual:r.actual}]))}],missing:[]};const graph=G.daily(daily,shop.code,'phones'),exp=X.model(daily,graph,'phones',0,0);eq(graph.series[0].values,[0,20,-5]);ok(exp.title.includes('Мой салон'));eq(exp.table.rows[0],[shop.name,0,0,null,0,1]);
 for(const roleTitle of ['НОВИЧОК','ТМ','РТТ','УТТ','СП','ПТТ']){const cat=C.catalog({state:'active',roleTitle,role:['ТМ','РТТ','УТТ'].includes(roleTitle)?'manager':'seller'});eq(cat.reports.some(r=>r.id==='point'),['СП','ПТТ'].includes(roleTitle));}
 let queue=[],calls=[],purges=[];
 const s=S.create(async b=>{calls.push(b);if(!queue.length)throw Error('unexpected');return queue.shift();},{now:()=>Date.parse('2026-12-10T12:00:00Z'),purge:r=>{purges.push(r);return true;}});
 const reader=P.create(s,()=>true);
 queue.push({ok:true,token,role:'seller',roleTitle:role,expires:'2026-12-10T18:00:00.000Z'});await s.login(name,'1234');calls.length=0;
 queue.push(person,raw,person);eq((await reader.point(period)).data.shop,shop);eq(calls.map(x=>x.action),['q34_personal_get','q34_point_get','q34_personal_get']);ok(calls.every(x=>Object.keys(x).sort().join(',')==='action,token'));
 queue.push(person,raw,{...person,work:{...person.work,mainSalon:other.name}});eq((await reader.point(period)).data,null);eq(s.status().state,'signed_out');
 console.log('PASS '+n+' Q34 client point assertions');
})().catch(e=>{console.error(e);process.exitCode=1;});

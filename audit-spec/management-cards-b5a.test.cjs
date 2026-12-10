'use strict';
const {cards}=require('./management-cards-b5a.cjs');
const ids=['screen','pzu','watch','head','bp','clean','pack'];
const products=['Защитная плёнка','Защитное стекло','Внешний аккумулятор','Смарт-часы','Умные часы','Беспроводные наушники','Наушники','Безлимитная подписка','Чистка','Услуга чистка','Пакет услуг','Смартфон Демо','Неизвестный товар'];
const clone=x=>JSON.parse(JSON.stringify(x));
function fixture(role,n,ownerTag){
 const shops=Array.from({length:n},(_,i)=>({name:'Демо салон '+i,code:'S'+i,brand:'т2'}));
 const staff=Array.from({length:n+1},(_,i)=>({id:'E'+i,name:'Демо Сотрудник '+i,shops:i===n?shops.map(s=>s.code):[shops[i].code]}));
 const scope={period:'2026-12',role,ownerTag,shops,staff,canCards:true,canStaff:true},rows=[],schedule=[];
 for(let i=0;i<n;i++){
  for(let d=1;d<=10;d++)for(let j=0;j<products.length;j++){
   if((d+i+j)%4===0||d===3)continue;
   rows.push({shop:'S'+i,employee:(d+j)%7===0?null:(d+j)%3===0?'E'+n:'E'+i,day:d,product:products[j],quantity:[0,-2,3,1][(i+j+d)%4],ownerTag});
  }
  for(const d of [1,2,4,10,11])schedule.push({employee:'E'+i,shop:'S'+i,day:d,shift:'I'});
 }
 return {scope,packet:{period:scope.period,asOf:'10.12.2026',day:10,rows,schedule,sourceComplete:false}};
}
function run(legacy){
 let assertions=0,cases=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(assertions+1)+': '+label);assertions++;};
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,n,legacy.ownerTag);
 for(const selection of [null,...f.scope.shops.map(s=>s.code)])for(const by of ['salons','emp'])for(const schedule of [f.packet.schedule,null]){
 const packet={...f.packet,schedule},v=cards(packet,f.scope,{by,selection});cases++;
 ck(v&&v.cards.length===7&&!v.sourceComplete&&!v.servingReady,'seven unconfirmed cards');
 const shops=f.scope.shops.filter(s=>selection===null||s.code===selection),codes=new Set(shops.map(s=>s.code)),map=new Map(shops.map(s=>[s.code,s.name])),staff=new Map(f.scope.staff.map(e=>[e.id,e.name]));
 const legacyRows=packet.rows.filter(r=>codes.has(r.shop)).map((r,i)=>({g:'Аксессуары',n:r.product,tm:r.ownerTag,s:map.get(r.shop),e:staff.get(r.employee)||'',d:String(r.day).padStart(2,'0')+'.12.2026',q:r.quantity,k:0,c:'demo'+i}));
 const agg=legacy.aggregate({rows:legacyRows,excl:{}});
 for(const [i,id] of ids.entries()){
 const c=v.cards[i],total=shops.reduce((s,z)=>s+Object.values(agg.cards[id]?.[z.name]||{}).reduce((a,b)=>a+b,0),0);
 ck(c.id===id&&c.unit==='count'&&c.fact===null&&!c.complete,'identity');ck((c.selectedSubtotal??0)===total,'legacy selected total');
 if(by==='salons'){
 ck(c.rows.length===shops.length,'all selected salons');ck(c.legacyMonthTotal===total,'legacy comparison');
 let prior=Infinity,unknown=false;
 for(const r of c.rows){
 const vals=Array.from({length:10},(_,i)=>agg.cards[id]?.[r.shop.name]?.[i+1]??null);
 ck(JSON.stringify(r.values)===JSON.stringify(vals),'legacy daily cells');
 const known=vals.filter(x=>x!==null),sum=known.length?known.reduce((a,b)=>a+b,0):null;
 ck(r.observedSubtotal===sum&&r.legacyMonthTotal===(sum??0),'signed sum');ck(r.knownDays===known.length&&r.expectedDays===10,'coverage');ck(r.fact===null&&r.noSaleDays===null,'no false days without sales');
 if(sum===null)unknown=true;else{ck(!unknown&&sum<=prior,'rank descending');prior=sum;}
 }
 for(let d=0;d<10;d++){const a=shops.map(z=>agg.cards[id]?.[z.name]?.[d+1]).filter(x=>x!==undefined);ck(c.daily[d]===(a.length?a.reduce((s,x)=>s+x,0):null),'chart parity');}
 ck(c.daily[2]===null&&c.plan.every(x=>x===null),'gap and no invented plan');
 }else{
 ck(c.rows.length===Object.keys(agg.empSalons).length,'active employee set');let prev=Infinity,unknown=false;
 for(const r of c.rows){
 const e=r.employee,raw=agg.ecards[id]?.[e.name]||{},values=Object.values(raw).flatMap(Object.values),observed=values.length?values.reduce((a,b)=>a+b,0):null;
 const receiptDays=Object.keys(agg.empDays[e.name]).length,shifts=schedule?.filter(x=>x.employee===e.id&&codes.has(x.shop)&&x.day<packet.day).length||null;
 ck(r.observedSubtotal===observed&&r.legacyCount===(observed??0),'employee count parity');
 ck(r.receiptDays===receiptDays&&r.scheduleShifts===shifts&&r.days===(shifts??receiptDays),'scope denominator');
 ck(r.perShift===(observed===null?null:observed/(shifts??receiptDays))&&r.confirmedPerShift===null,'preliminary ratio');
 if(r.perShift===null)unknown=true;else{ck(!unknown&&r.perShift<=prev,'shift ranking');prev=r.perShift;}
 }
 ck((c.attributedSubtotal??0)+(c.unattributedSubtotal??0)===total,'attribution reconciliation');
 }
 }
 }
 ck(cards(f.packet,{...f.scope,canCards:false},{by:'salons',selection:null})===null,'cards denied');
 ck(cards(f.packet,{...f.scope,canStaff:false},{by:'emp',selection:null})===null,'employees denied');
 const red=cards(f.packet,{...f.scope,canStaff:false},{by:'salons',selection:null});ck(red&&!JSON.stringify(red).includes('Демо Сотрудник'),'no employee data in salon projection');
 ck(cards(f.packet,f.scope,{by:'salons',selection:'foreign'})===null,'foreign filter');
 }
 const f=fixture('ТМ',11,legacy.ownerTag),q={by:'salons',selection:null};
 for(const mutate of [p=>p.sourceComplete=true,p=>p.rows[0].shop='foreign',p=>p.rows[0].ownerTag='foreign',p=>p.rows[0].employee='foreign',p=>p.rows[0].day=11,p=>p.rows[0].quantity=NaN,p=>p.schedule.push(p.schedule[0]),p=>p.schedule[0].shift='О']){
 const p=clone(f.packet);mutate(p);ck(cards(p,f.scope,q)===null,'invalid packet');
 }
 const v=cards({...f.packet,rows:[],schedule:null},f.scope,q);ck(v.cards.every(c=>c.selectedSubtotal===null&&c.legacyMonthTotal===0&&c.rows.length===11&&c.rows.every(r=>r.values.every(x=>x===null))),'empty not zero');
 const e=fixture('ТМ',2,legacy.ownerTag),t={...e.packet,rows:[
 {shop:'S0',employee:'E0',day:1,product:'Защитное стекло',quantity:0,ownerTag:legacy.ownerTag},
 {shop:'S0',employee:'E0',day:2,product:'Защитная плёнка',quantity:-2,ownerTag:legacy.ownerTag},
 {shop:'S0',employee:'E0',day:2,product:'Внешний аккумулятор',quantity:-9,ownerTag:legacy.ownerTag},
 {shop:'S1',employee:'E2',day:1,product:'Внешний аккумулятор',quantity:3,ownerTag:legacy.ownerTag},
 {shop:'S0',employee:'E2',day:1,product:'Смартфон Демо',quantity:1,ownerTag:legacy.ownerTag}
 ],schedule:[{employee:'E2',shop:'S1',day:1,shift:'I'},{employee:'E2',shop:'S1',day:2,shift:'I'}]};
 const z=cards(t,e.scope,q),screen=z.cards[0],pzu=z.cards[1];
 ck(screen.rows[0].shop.code==='S0'&&screen.rows[0].observedSubtotal===-2&&screen.rows[0].values[0]===0&&screen.rows[0].values[1]===-2&&screen.rows[0].values[2]===null,'explicit zero negative missing');
 ck(screen.rows[1].observedSubtotal===null&&screen.rows[1].legacyMonthTotal===0,'unknown distinct from zero');
 ck(pzu.selectedSubtotal===2,'legacy line count even negative quantity');
 const local=cards(t,e.scope,{by:'emp',selection:'S0'}).cards[1].rows.find(r=>r.employee.id==='E2');
 ck(local.days===1&&local.scheduleShifts===null&&local.observedSubtotal===null&&local.perShift===null,'exclude other salon schedule and sales');
 const full=cards(t,e.scope,{by:'emp',selection:null}).cards[1].rows.find(r=>r.employee.id==='E2');
 ck(full.days===2&&full.perShift===.5&&full.confirmedPerShift===null,'scoped schedule provisional');
 return {assertions,cases};
}
module.exports={run,fixture};
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 const code=fs.readFileSync(path.resolve(__dirname,'../Code.gs'),'utf8');
 const legacy=Function(code+'\nreturn {ownerTag:RAW_.TM,aggregate:salesAgg_};')();
 console.log(run(legacy));
}

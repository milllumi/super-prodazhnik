'use strict';
const {staffContribution}=require('./management-staff-contribution-b6b.cjs');
function runTests(project){
 let checks=0;const eq=(a,b)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('assertion '+checks+': '+JSON.stringify([a,b]));};
 const metrics=['phones','acc','serv','sim','ins'],shops=[{code:'a',name:'A',brand:'x'},{code:'b',name:'B',brand:'x'},{code:'c',name:'C',brand:'x'}];
 for(const role of ['ТМ','РТТ','УТТ'])for(const day of [1,11,31])for(const size of [1,2,3])for(const seed of [0,1,2,3,4,5,6,7]){
 const ss=shops.slice(0,size),s={period:'2026-12',role,ownerTag:'owner',shops:ss,canStaff:true};
 const p={period:s.period,day,asOf:String(day).padStart(2,'0')+'.12.2026',sourceComplete:false,roster:ss.flatMap(x=>[{name:'Тест Один',shop:x.code},{name:'Тест Два',shop:x.code}]),rows:ss.flatMap((x,i)=>metrics.flatMap((m,j)=>[{name:'тест один',shop:x.code,ownerTag:'owner',day,metric:m,value:seed-i-j},{name:'Тест Два',shop:x.code,ownerTag:'owner',day:1,metric:m,value:j===0?0:seed+j},{name:'Не найден',shop:x.code,ownerTag:'owner',day:1,metric:m,value:-j}]))};
 for(const selection of [null,...ss.map(x=>x.code)]){
 const chosen=ss.filter(x=>selection===null||x.code===selection),out=project(p,s,{selection});
 eq(out!==null,true);eq(out.rows.length,chosen.length*2);eq(out.salons.length,chosen.length);eq(out.servingReady,false);eq(out.legacyComparison.state,'source_unverified');
 for(const sh of chosen)for(const m of metrics){
 const rr=p.rows.filter(r=>r.shop===sh.code&&r.metric===m),sal=out.salons.find(r=>r.shop.code===sh.code);
 eq(sal.observed[m],rr.reduce((a,r)=>a+r.value,0));eq(sal.unattributed[m],rr.find(r=>r.name==='Не найден').value);
 for(const name of ['Тест Один','Тест Два']){const row=out.rows.find(r=>r.shop===sh.code&&r.name===name);eq(row.observed[m],rr.find(r=>r.name.toLowerCase()===name.toLowerCase()).value);eq(row.fact,null);eq(row.shares,null);eq(row.tags,null);}
 }
 eq(project(p,{...s,canStaff:false},{selection}),null);eq(project(p,s,{selection:'outside'}),null);
 eq(project({...p,rows:[...p.rows,{...p.rows[0],ownerTag:'foreign'}]},s,{selection}),null);
 eq(project({...p,rows:[...p.rows,{...p.rows[0],shop:'outside'}]},s,{selection}),null);
 eq(project({...p,rows:[...p.rows,{...p.rows[0],day:day+1}]},s,{selection}),null);
 eq(project({...p,rows:[...p.rows,{...p.rows[0],value:NaN}]},s,{selection}),null);
 eq(project({...p,sourceComplete:true},s,{selection}),null);
 eq(project({...p,roster:[...p.roster,{...p.roster[0],name:p.roster[0].name.toLowerCase()}]},s,{selection}),null);
 const empty=project({...p,rows:[]},s,{selection});eq(empty.rows.length,0);eq(empty.salons.every(r=>Object.values(r.observed).every(v=>v===null)),true);
 }
 }
 return checks;
}
console.log('staff contribution assertions: '+runTests(staffContribution));

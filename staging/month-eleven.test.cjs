'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {eleven:F}=require('./month-source.cjs');
const Builder=require('../audit-spec/management-source-b1d.cjs');
const Kernel=require('../audit-spec/management-month-b2a.cjs');
const {create}=require('./server.cjs');
const ids=['phones','acc','serv','sim','ins'];
const core=vm.createContext({});
vm.runInContext(fs.readFileSync(require.resolve('../Code.gs'),'utf8'),core);
vm.runInContext('RAW_.TM = '+JSON.stringify(F.actor),core);
let n=0;
function eq(x,y){assert.deepStrictEqual(x,y);n++}
const read=(a,b=structuredClone(a))=>F.project(a,b,F.scope(),F.scope(),F.scope());
function compare(input){
  const first=input.packet,second=structuredClone(first),scope=F.scope();
  const local=Builder.pair(first,second,scope,core);
  const snapshot=read(input);
  assert.ok(local&&snapshot);
  const month=Kernel.month(snapshot,{period:F.period,role:'ТМ',shops:F.territory()});
  assert.ok(month);
  // Construct all records inside the Apps Script realm for exact prototype checks.
  core.input=JSON.stringify({first,second,scope});
  const result=vm.runInContext(`(()=>{
    const {first,second,scope}=JSON.parse(input);
    const bundle=q34ManagementBuildPair_(first,second,scope);
    const view=q34ManagementProject_(bundle,bundle,scope,scope,scope);
    const report=q34ManagementMonthProject_(view,{period:scope.period,role:scope.role,shops:scope.shops});
    return JSON.stringify([bundle,view,report]);
  })()`,core);
  const [server,projected,report]=JSON.parse(result);
  eq(server,local);eq(projected,snapshot);eq(report,month);
  return month;
}
const original=F.source(),base=compare(original);
eq(base.scopeShopCount,11);eq(base.day,10);
for(const [j,id] of ids.entries()){
  const m=base.scopeTotals[id];
  eq(m.monthly,null);eq(m.planStates,{matched:9,conflict:1,unconfirmed:1});
  eq(m.plannedSubtotal,590*(j+1));eq(m.observedSubtotal,59*(j+1)-8);
  eq([m.observedCells,m.expectedCells,m.unknownCells],[18,110,92]);
  eq([m.fact,m.pct,m.forecast],[null,null,null]);
}
for(const label of ['Итого','Всего','Закрытие']){
  const a=F.source();
  for(const start of [0,36,72,108,144]){
    a.packet.pivot[start+3][13]=label;
    a.packet.pivot[start+5][13]=999999;
    a.packet.pivot[start+13][13]=-123;
    a.packet.pivot[start+14][2]='Итого';
    a.packet.pivot[start+14][3]=999999;
  }
  const changed=compare(a);
  for(const id of ids){
    const t=changed.scopeTotals[id];
    eq(t.observedSubtotal,base.scopeTotals[id].observedSubtotal);
    eq(t.comparison.raw_only,4);eq(t.comparison.matched,14);
  }
  eq(JSON.stringify(changed).includes('999999'),false);
}
for(const mutate of [
 p=>p.pivot[5][2]='',p=>{p.pivot[4][2]='';p.pivot[4][4]=0},
 p=>p.pivot[3][13]='',p=>p.pivot[3][3]='Итого',
 p=>p.pivot[3][12]=p.pivot[3][11],p=>p.pivot[5][4]='#REF!',
 p=>p.pivot[5][2]=' Итого ',p=>p.pivot[5][2]='Итого',p=>{p.pivot[14][2]='Итого';p.pivot[15][2]='Итого'},
 p=>p.goals[0][0]='09.12.2026',p=>p.goals[0][0]='01.01.2027',
 p=>p.period='2027-01',p=>p.sales[1][7]='11.12.2026',
 p=>p.sales[1][7]='01.11.2026',p=>p.plan[11][4]=p.plan[10][4]
]){
  const a=F.source();mutate(a.packet);eq(read(a)===null,true);
}
const later=F.source();later.packet.goals[0][0]='11.12.2026';
eq(read(original,later),null);
const advanced=compare(later);
eq(advanced.scopeTotals.sim.expectedCells,121);eq(advanced.scopeTotals.sim.unknownCells,103);
eq(advanced.scopeTotals.sim.observedSubtotal,base.scopeTotals.sim.observedSubtotal);
const incomplete=F.source();
incomplete.packet.plan[2][8]='';
eq(compare(incomplete).scopeTotals.phones.planStates.unconfirmed,2);
const shifted=F.source();shifted.mapping[0].code='999';eq(read(shifted),null);
// A shifted pivot must change comparison coverage, never the raw subtotal.
for(const day of [10,11,31]){
  const shifted=F.source();
  shifted.packet.goals[0][0]=day+'.12.2026';
  for(const start of [0,36,72,108,144]){
    const pivot=shifted.packet.pivot;
    pivot[start+13][2]='09.12.2026';
    pivot[start+3][13]='Итого';
    pivot[start+13][13]=888888;
  }
  const month=compare(shifted);
  for(const id of ids){
    const t=month.scopeTotals[id];
    eq(t.observedSubtotal,base.scopeTotals[id].observedSubtotal);
    eq(t.comparison,{matched:7,different:0,raw_only:11,pivot_only:7,both_absent:11*day-25});
    eq([t.expectedCells,t.unknownCells],[11*day,11*day-18]);
    eq([t.fact,t.pct,t.forecast],[null,null,null]);
  }
}
for(const start of [0,36,72,108,144]){
  for(const date of ['02.12.2026','11.12.2026','01.01.2027']){
    const a=F.source();a.packet.pivot[start+13][2]=date;
    eq(read(a),null);
  }
}
for(const profile of [require('./month-source.cjs'),F]){
  for(const index of [35,71,107,143]){
    for(const [date,value] of [['',0],['11.12.2026',''],['01.12.2026',1]]){
      const a=profile.source(),scope=profile.scope();
      a.packet.pivot[index][2]=date;a.packet.pivot[index][3]=value;
      eq(profile.project(a,structuredClone(a),scope,scope,scope),null);
    }
  }
}
// Independently reorder rows, plan identifiers, and the five pivot blocks.
for(const shift of [1,5,10]){
  const a=F.source(),p=a.packet;
  const rotate=(xs,k)=>xs.slice(k).concat(xs.slice(0,k));
  p.plan.splice(1,11,...rotate(p.plan.slice(1),shift));
  p.goals.splice(4,11,...rotate(p.goals.slice(4,15),11-shift));
  p.sales.splice(1,p.sales.length-1,...p.sales.slice(1).reverse());
  for(const [j,start] of [0,36,72,108,144].entries()){
    for(const row of p.pivot.slice(start+3,start+35))
      row.splice(3,11,...rotate(row.slice(3),(shift+j)%11));
  }
  eq(compare(a),base);
}
const mixed=F.source();
for(const [j,start] of [0,36,72,108,144].entries()){
  mixed.packet.pivot[start+13][2]=String(10-j).padStart(2,'0')+'.12.2026';
}
const mixedReport=compare(mixed);
for(const [j,id] of ids.entries()){
  const m=mixedReport.scopeTotals[id];
  eq(m.observedSubtotal,base.scopeTotals[id].observedSubtotal);
  eq(m.comparison,j?{matched:8,different:0,raw_only:10,pivot_only:8,both_absent:84}:base.scopeTotals[id].comparison);
}
for(const profile of [require('./month-source.cjs'),F]){
  for(const mutate of [
    (a,n)=>a.packet.goals[4+n]=a.packet.goals[4].slice(),
    a=>a.packet.goals[28][1]=0,
    a=>a.packet.goals[5][0]=a.packet.goals[4][0],
    a=>a.mapping[1].code=a.mapping[0].code,
    a=>a.mapping[1].name=a.mapping[0].name,
    a=>a.packet.plan[2][2]=a.packet.plan[1][2],
    a=>a.packet.pivot[39][4]=a.packet.pivot[39][3]
  ]){
    const a=profile.source(),scope=profile.scope();mutate(a,a.mapping.length);
    eq(profile.project(a,structuredClone(a),scope,scope,scope),null);
  }
}
// Read boundaries: reject changing mappings even when names and sales agree.
for(const profile of [require('./month-source.cjs'),F]){
  const capture=(a,b,scopes=[profile.scope(),profile.scope(),profile.scope()])=>profile.project(a,b,...scopes);
  for(const key of ['main','mapping']){
    const a=profile.source(),b=structuredClone(a);
    b.packet.revisions[key]+='-next';
    eq(capture(a,b),null);eq(capture(b,a),null);
    eq(capture(b,structuredClone(b)),capture(a,structuredClone(a)));
    b.packet.revisions[key]=' ';eq(capture(b,structuredClone(b)),null);
  }
  for(const step of [0,1,2])for(const field of ['shops','ownerShops']){
    const scopes=[profile.scope(),profile.scope(),profile.scope()];
    scopes[step][field][0].code='998';
    eq(capture(profile.source(),profile.source(),scopes),null);
  }
  const a=profile.source(),changed=structuredClone(a);
  changed.mapping.reverse();eq(capture(a,changed),null);
  const sparse=profile.source();sparse.packet.goals[30][2]='';
  const snapshot=capture(sparse,structuredClone(sparse));
  eq(snapshot.calendar.goalsCumulative[0],null);
  eq(snapshot.calendar.conversionDaily[0],1/31);
  eq(capture(a,sparse),null);
  for(const edit of [p=>p.conversion.pop(),p=>p.conversion[1][1]='',
    p=>p.conversion[2][0]=p.conversion[1][0],p=>p.goals[31][0]=p.goals[30][0]]){
    const sample=profile.source();edit(sample.packet);eq(capture(sample,structuredClone(sample)),null);
  }
}
// Restrict both sources to the same day. Count only observed cells.
for(const day of [1,2,9,10,15,31]){
  const a=F.source(),p=a.packet;
  p.goals[0][0]=String(day).padStart(2,'0')+'.12.2026';
  p.sales=p.sales.filter((r,i)=>!i||Number(r[7].slice(0,2))<=day);
  for(const start of [0,36,72,108,144]){
    for(let d=day+1;d<=31;d++)p.pivot[start+3+d].fill('');
  }
  const result=compare(a),observed=day===1?2:day<10?10:18;
  for(const [j,id] of ids.entries()){
    const t=result.scopeTotals[id];
    eq(t.observedCells,observed);eq(t.expectedCells,day*11);
    eq(t.unknownCells,day*11-observed);
    eq(t.observedSubtotal,(day===1?-1:59)*(j+1)-(day<10?0:8));
    eq([t.fact,t.pct,t.forecast],[null,null,null]);
  }
}
// Equal totals can hide two opposite pivot errors. Check each shop/day.
for(const [index,id] of ids.entries()){
  for(const acrossDays of [false,true]){
    const a=F.source(),start=index*36;
    const left=a.packet.pivot[start+5],right=a.packet.pivot[start+(acrossDays?13:5)];
    const other=acrossDays?6:7,prior=left[6]+right[other];
    left[6]+=3;right[other]-=3;
    eq(left[6]+right[other],prior);
    const changed=compare(a),total=changed.scopeTotals[id];
    eq(total.observedSubtotal,base.scopeTotals[id].observedSubtotal);
    eq(total.comparison,{matched:14,different:2,raw_only:2,pivot_only:0,both_absent:92});
    eq([total.fact,total.pct,total.forecast],[null,null,null]);
    for(const [i,entry] of changed.rows.entries()){
      const errors=i===3?(acrossDays?2:1):i===4&&!acrossDays?1:0;
      eq(entry.directions[id].comparison.different,errors);
      eq(entry.directions[id].observedSubtotal,base.rows[i].directions[id].observedSubtotal);
    }
    for(const unaffected of ids.filter(key=>key!==id))eq(changed.scopeTotals[unaffected],base.scopeTotals[unaffected]);
    const snapshot=read(a),scope={period:F.period,role:'ТМ',shops:F.territory()};
    for(const code of ['504','505','506']){
      const selected=Kernel.month(snapshot,scope,code);
      eq(selected.scopeTotals[id],total);
      eq(selected.selectedTotals[id],changed.rows.find(r=>r.shop.code===code).directions[id]);
    }
  }
}
// A full observation grid does not certify the underlying sources.
const filled=F.source(),grid=filled.packet;
grid.goals[0][0]='31.12.2026';
const products=['Телефоны и планшеты','Аксессуары','Услуги','Сим-карты','Страхование и защита'];
const templates=products.map(group=>grid.sales.find(r=>r[0]===group));
grid.sales.length=1;
for(const [j,id] of ids.entries()){
  for(const [i,shop] of F.territory().entries()){
    const plan=(i+1)*100;
    grid.plan[i+1][[8,9,12,5,13][j]]=plan;
    grid.goals[i+4][[1,4,7,13,10][j]]=plan;
    for(let d=1;d<=31;d++){
      const date=String(d).padStart(2,'0')+'.12.2026';
      const cell=grid.pivot[36*j+3+d],value=(j+1)*(i+1);
      cell[2]=date;cell[i+3]=value;
      const sale=templates[j].slice();
      sale[4]=shop.name;sale[6]='all-'+grid.sales.length;sale[7]=date;
      sale[9]=id==='sim'?value:1;sale[10]=id==='sim'?0:value;
      grid.sales.push(sale);
    }
  }
}
const complete=compare(filled);
for(const [j,id] of ids.entries()){
  const full=complete.scopeTotals[id];
  eq(full.monthly,6600);eq(full.planComplete,true);
  eq([full.observedCells,full.expectedCells,full.unknownCells],[341,341,0]);
  eq(full.observedSubtotal,31*66*(j+1));
  eq(full.comparison,{matched:341,different:0,pivot_only:0,raw_only:0,both_absent:0});
  eq([full.fact,full.pct,full.forecast,full.complete],[null,null,null,false]);
  for(const source of ['raw','pivot','both']){
    const sample=structuredClone(filled),p=sample.packet;
    const i=2*j,d=[1,10,15,20,31][j],index=1+341*j+31*i+d-1;
    const lost=source!=='pivot'?1:0;
    if(lost)p.sales.splice(index,1);
    if(source!=='raw')p.pivot[36*j+3+d][i+3]='';
    const result=compare(sample),t=result.scopeTotals[id];
    eq(t.observedSubtotal,full.observedSubtotal-lost*(i+1)*(j+1));
    eq([t.observedCells,t.expectedCells,t.unknownCells],[341-lost,341,lost]);
    eq(t.comparison,{matched:340,different:0,pivot_only:+(source==='raw'),
      raw_only:+(source==='pivot'),both_absent:+(source==='both')});
    eq([t.fact,t.pct,t.forecast,t.complete],[null,null,null,false]);
    for(const [k,r] of result.rows.entries()){
      if(i===k)eq(r.directions[id].unknownCells,lost);
      else eq(r,complete.rows[k]);
    }
    for(const key of ids.filter(key=>key!==id))eq(result.scopeTotals[key],complete.scopeTotals[key]);
  }
}
// A sale and an equal return must stay observable even if removing both
// would leave the exact same monthly subtotal.
const netZero=structuredClone(filled),withoutPair=structuredClone(filled);
for(const [j,id] of ids.entries()){
  const index=1+341*j+15,record=netZero.packet.sales[index];
  const refund=record.slice();refund[6]+='-return';refund[9]*=-1;refund[10]*=-1;
  netZero.packet.sales.push(refund);
  netZero.packet.pivot[36*j+19][3]=0;
  withoutPair.packet.pivot[36*j+19][3]=0;
}
for(let j=4;j>=0;j--)withoutPair.packet.sales.splice(1+341*j+15,1);
const withReturns=compare(netZero),missingRaw=compare(withoutPair);
for(const [j,id] of ids.entries()){
  const a=withReturns.scopeTotals[id],b=missingRaw.scopeTotals[id];
  eq(a.observedSubtotal,complete.scopeTotals[id].observedSubtotal-(j+1));
  eq(b.observedSubtotal,a.observedSubtotal);
  eq([a.observedCells,a.unknownCells,a.comparison.matched],[341,0,341]);
  eq([b.observedCells,b.unknownCells,b.comparison.pivot_only],[340,1,1]);
  eq(withReturns.rows[0].directions[id].unknownCells,0);
  eq(missingRaw.rows[0].directions[id].unknownCells,1);
  eq([a.fact,b.fact],[null,null]);
}
// A single conflicting plan must not erase the other ten plans or any sales.
for(const [j,id] of ids.entries()){
  const i=j*2+1,shop=F.territory()[i],previous=(i+1)*100;
  for(const side of ['plan','goals']){
    const sample=structuredClone(filled),p=sample.packet;
    if(side==='plan')p.plan[i+1][[8,9,12,5,13][j]]+=1;
    else p.goals[i+4][[1,4,7,13,10][j]]+=1;
    const report=compare(sample),total=report.scopeTotals[id];
    eq(total.planStates,{matched:10,conflict:1,unconfirmed:0});
    eq([total.monthly,total.planComplete,total.plannedSubtotal],[null,false,6600-previous]);
    eq([total.observedCells,total.unknownCells,total.comparison.matched],[341,0,341]);
    eq(total.observedSubtotal,complete.scopeTotals[id].observedSubtotal);
    eq([total.fact,total.pct,total.forecast],[null,null,null]);
    const snapshot=read(sample),scope={period:F.period,role:'ТМ',shops:F.territory()};
    for(const [k,row] of report.rows.entries()){
      const selected=Kernel.month(snapshot,scope,row.shop.code);
      eq(selected.scopeTotals[id],total);
      eq(selected.selectedTotals[id],row.directions[id]);
      if(k===i){
        eq(row.shop.code,shop.code);
        eq(row.directions[id].monthly,null);
        eq(row.directions[id].planStates.conflict,1);
        eq(row.directions[id].observedSubtotal,complete.rows[k].directions[id].observedSubtotal);
      }else eq(row,complete.rows[k]);
    }
    for(const other of ids.filter(key=>key!==id))eq(report.scopeTotals[other],complete.scopeTotals[other]);
  }
}
// Simultaneous zero, missing and conflicting plans in one direction.
for(const [j,id] of ids.entries()){
  for(const gap of [0,1,2,10]){
    const sample=structuredClone(filled),p=sample.packet;
    const pi=[8,9,12,5,13][j],gi=[1,4,7,13,10][j];
    p.plan[1][pi]=0;p.goals[4][gi]=0;
    if(gap%2)p.goals[5][gi]='';else p.plan[2][pi]='';
    if(gap%2)p.plan[3][pi]=0;else p.goals[6][gi]=0;
    const day=[1,10,15,20,31][j];
    p.sales.splice(1+341*j+31*gap+day-1,1);
    const report=compare(sample),total=report.scopeTotals[id];
    eq(total.planStates,{matched:9,unconfirmed:1,conflict:1});
    eq([total.monthly,total.plannedSubtotal,total.planComplete],[null,6000,false]);
    eq([total.observedCells,total.unknownCells,total.comparison.pivot_only],[340,1,1]);
    eq(total.observedSubtotal,complete.scopeTotals[id].observedSubtotal-(j+1)*(gap+1));
    const snapshot=read(sample),scope={period:F.period,role:'ТМ',shops:F.territory()};
    for(const [i,r] of report.rows.entries()){
      const selected=Kernel.month(snapshot,scope,r.shop.code);
      const t=selected.selectedTotals[id];
      eq(selected.scopeTotals[id],total);eq(t,r.directions[id]);
      eq(t.monthly,i===0?0:i<3?null:100*(i+1));
      eq(t.plannedSubtotal,t.monthly);
      eq(t.planStates[i===1?'unconfirmed':i===2?'conflict':'matched'],1);
      eq(t.unknownCells,+(i===gap));eq(t.observedCells,i===gap?30:31);
      eq([t.fact,t.pct,t.forecast],[null,null,null]);
    }
    for(const key of ids.filter(key=>key!==id))eq(report.scopeTotals[key],complete.scopeTotals[key]);
  }
}
async function http(){
  const password='local-synthetic-eleven-server-test-key';
  assert.throws(()=>create({password,monthFixture:'invalid'}));
  const app=create({password,monthFixture:'eleven'});
  try{
    const origin=await app.listen();
    const post=async body=>{
      const response=await fetch(origin+'/api/staging',{method:'POST',
        headers:{origin,'content-type':'application/json',authorization:'Basic '+Buffer.from('staging:'+password).toString('base64')},
        body:JSON.stringify(body)});
      return {status:response.status,...await response.json()};
    };
    const login=async login=>(await post({action:'login',login,pin:'0000'})).token;
    const token=await login('demo-tm'),query={action:'month',selection:null,metric:'phones',token};
    eq((await post({...query,selection:'201'})).status,403);
    eq((await post({...query,monthFixture:'three'})).status,400);
    eq((await post({...query,token:await login('demo-rtt')})).status,403);
    const local=(token,selection)=>post({action:'reconciliation',token,selection});
    eq((await local(token,'all')).status,403);
    for(const [role,codes,values,traffic] of [
      ['rtt',['001'],[0,null,3,null],[10,12,15,null]],
      ['utt',['002','003'],[3,null,4,null],[6,8,20,null]]
    ]){
      const key=await login('demo-'+role);
      const all=await local(key,'all');
      eq(all.status,200);eq(all.report.filters.map(f=>f.code),['all',...codes]);
      eq(all.report.series.sim1c.map(d=>d.value),values);
      eq(all.report.series.traffic.map(d=>d.value),traffic);
      eq(all.report.series.sim1c[2].unknown,codes.length-1);
      for(const code of ['001','002','003','201','301',...F.territory().map(s=>s.code)]){
        const res=await local(key,code);
        if(codes.includes(code)){
          eq(res.status,200);eq(res.report.selection,code);
          eq(res.report.series.sim1c.map(v=>v.value),{'001':values,'002':[2,null,4,null],'003':[1,null,null,null]}[code]);
        }else eq(res,{status:403,error:'forbidden'});
        eq((await post({...query,token:key,selection:code})).status,403);
      }
      await post({action:'logout',token:key});
      eq((await local(key,'all')).status,401);
    }
    for(const metric of ids){
      const res=await post({...query,metric});
      eq(res.status,200);eq(res.report.rows.length,11);eq(res.report.asOf,'10.12.2026');
      eq(res.report.territoryTotal,base.scopeTotals[metric]);
      for(const row of base.rows){
        const selected=await post({...query,metric,selection:row.shop.code});
        eq(selected.status,200);
        eq(selected.report.rows.length,1);eq(selected.report.rows[0].code,row.shop.code);
        eq(selected.report.selectedTotal,row.directions[metric]);
        eq(selected.report.territoryTotal,base.scopeTotals[metric]);
        eq(selected.report.rights,{text:false,xlsx:false,png:false});
      }
    }
    await post({action:'logout',token});eq((await post(query)).status,401);
  }finally{await app.close()}
}
http().then(()=>console.log('PASS '+n+' eleven-shop assertions, paired backend and HTTP')).catch(e=>{console.error(e);process.exitCode=1});

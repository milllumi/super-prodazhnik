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

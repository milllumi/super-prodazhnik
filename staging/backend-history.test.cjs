'use strict';
// Additional provenance and differential tests. Never replaces site-regression.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const design='4c7336fc24006f0bf296174153de97c534d26523';
const functional='f8de1f5874f3d7da0c1a2e48022365aee74d0f66';
const source=(commit,file)=>execFileSync('git',['show',commit+':'+file],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024});
const current=fs.readFileSync(path.join(root,'Code.gs'),'utf8');
const previous=source(design,'Code.gs');
const baseline=source(design,'tests/calculation-baseline.json');
assert.equal(fs.readFileSync(path.join(root,'tests/calculation-baseline.json'),'utf8'),baseline);
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
assert.equal(sha(current),sha(source(functional,'Code.gs')),'Backend diverged from functional branch. Review before changing any reference.');

// Run the original backend assertions verbatim against their own design snapshot.
const suite=source(design,'tests/site-regression.cjs');
const start=suite.indexOf('const backend = fs.readFileSync');
const end=suite.indexOf('assert.doesNotMatch(html',start);
assert.ok(start>=0&&end>start);
const historical=JSON.parse(baseline);
assert.equal(Object.keys(historical.backendFunctions).length,17);
vm.runInNewContext(suite.slice(start,end),{
  fs:{readFileSync:file=>{assert.equal(file,path.join(root,'Code.gs'));return previous}},
  path,root,vm,assert,baseline:historical,hash:sha
});
function load(code){
  const c=vm.createContext({});
  vm.runInContext(code,c);
  return c;
}
const old=load(previous),now=load(current);
const changed=Object.keys(historical.backendFunctions).filter(k=>old[k].toString()!==now[k].toString());
assert.deepEqual(changed.sort(),['dlBonusCompute_','salaryBook_','salonResults_','sellerData_']);
assert.doesNotMatch(current,/^const SEASON_ =/m);
for(const key of ['bonusSeason_','bonusSeasonConfig_'])assert.equal(typeof now[key],'function');

// Compare every historical payroll output field for unaffected pre-December inputs.
function payroll(c,grade,wt,planH,earned){
  const rateRow=[];
  rateRow[6]='Демо';rateRow[7]=50;rateRow[10]=150;rateRow[11]=120;rateRow[12]=100;
  rateRow[14]='Тест';rateRow[17]=grade;
  c.cached_=(_key,_ttl,read)=>read();
  c.sheetByName_=()=>({getDataRange:()=>({getDisplayValues:()=>[[],rateRow]})});
  c.dlModel_=()=>({rows:[{name:'Тест',k:'тест',rated:true,tt:'Демо',role:'СП',wt,planH}]});
  c.incomeModel_=()=>({month:'Ноябрь 2026',byName:{тест:{gtotal:earned,groups:[{name:'Демо',v:earned}],days:[{d:'01.11.2026',v:earned}]}}});
  const result=c.dlBonusCompute_({});
  assert.equal(result.rows.length,1);
  delete result.at;
  return JSON.parse(JSON.stringify(result));
}
let cases=0;
for(const grade of ['A','B','C',''])for(const hours of [0,1,160,180,190]){
  for(const plan of [0,160,200])for(const amount of [-100,0,1000,19200,30000]){
    const args=[grade,hours,plan,amount];
    const expected=payroll(old,...args),actual=payroll(now,...args);
    assert.equal(actual.rows[0].protectionProvisional,false);
    delete actual.rows[0].protectionProvisional;
    assert.deepEqual(actual,expected,JSON.stringify(args));
    cases++;
  }
}
console.log('PASS historical 17 functions + SEASON_, exact functional backend, '+cases+' November payroll comparisons');

// Original C08, before Q42, for the historical November payout only.
class November extends Date { constructor(...args){super(...(args.length?args:['2026-11-30T12:00:00Z']))} }
const legacy=vm.createContext({Date:November});
vm.runInContext(previous,legacy);
legacy.catFor_=()=>'A';
const gold=vm.runInContext('GOLD_',legacy);
const rates={[gold.toLowerCase()]:{A:100},'абонемент':{A:20}};
const value=legacy.rowBonus_({g:'Сим-карты',n:'Тариф',d:'02.11.2026'},{excl:0},
  {rates,tariffs:{тариф:{grp:gold,abon:'Абонемент'}}});
assert.ok(Math.abs(value-108)<1e-8);
console.log('PASS historical C08 November golden tariff');

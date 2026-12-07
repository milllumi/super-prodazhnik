const assert=require('node:assert/strict'), vm=require('node:vm'), path=require('node:path'), fs=require('node:fs');
const src=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','Code.gs'),'utf8');
const owner='Кукмор Ленина 30Б БЛН ТЦ Ратмир',peer='Кукмор Ленина 19 Т2',same='Кукмор Ленина 30Б МФ ТЦ Ратмир';
const pair=[
 [owner,'БЛН','DEMO-BLN'],[same,'МФ','MF123'],[peer,'Т2','DEMO-T2',20.5,26.2,.042,.0153]
];
const elsewhere=[
 ['Кукмор Ленина 21 Т2','Т2','T2OTHER'],
 ['Арск Ленина 19 Т2','Т2','DEMO-T2'], // wrong name, reused synthetic code
 ['Кукмор Ленина 19А Т2','Т2','DEMO-19A'],
 ['Кукмор Гафури 2 БЛН','БЛН','BLN2'],
 ['Кукмор Гафури 2 МФ','МФ','MF2'],
 ['Казань Ленина 30Б БЛН ТЦ Ратмир','БЛН','BLN3'],
 ['Казань Ленина 30Б МФ ТЦ Ратмир','МФ','MF3']
];
function fakeSheet(rows,days=6){
 const g=Array.from({length:5},()=>Array(14).fill(''));
 g[1][0]=30;g[1][4]=days;g[1][7]='7.12.2026';
 g[3][0]='ТМ';g[3][3]='Бренд';g[3][8]='Трафик';g[3][11]='Конв';
 ['План, чел','Факт, чел','Откл, %','План, %','Факт, %'].forEach((v,i)=>g[4][8+i]=v);
 for(const [name,brand,code,p,f,cvp,cvf] of rows){
  g.push(['','','',brand,code,'','',name,p??10,f??11,'',cvp??.01,cvf??.01]);
 }
 return g;
}
let grid=fakeSheet(pair.concat(elsewhere)),shopKeys={},cacheSalt='';
const ctx=vm.createContext({
 kpiBook_:()=>({}),readResSheet_:()=>grid,kpiShops_:()=>shopKeys,
 PropertiesService:{getScriptProperties:()=>({getProperty:()=>''})},
 Utilities:{DigestAlgorithm:{SHA_256:'sha'},computeDigest:(k,v)=>(cacheSalt=v,[0])}
});
function extract(start,end){const a=src.indexOf(start),b=src.indexOf(end,a+start.length);assert.ok(a>=0&&b>a);return src.slice(a,b);}
vm.runInContext(
 extract('function norm_(s)', '\n')+
 '\n'+extract('function pctVal_', 'function opColsTargets_')+
 '\n'+extract('const NEAR_BRANDS_', '/* ---------- руководитель')+
 '\n'+extract('function userScopeSignature_', 'function ss_()'),ctx);
const calc=(names,extra)=>(JSON.parse(JSON.stringify(ctx.nearSalons_(null,names,extra))));
const all=calc([owner,elsewhere[3][0],elsewhere[5][0]],true).groups;
assert.deepEqual(all.map(g=>g.near.map(x=>x.name)),[[same,peer],[elsewhere[4][0]],[elsewhere[6][0]]]);
assert.equal(all[0].near[0].relation,undefined);
assert.equal(all[0].near[1].relation,'nearby-address');
assert.equal(all[0].near[1].code,'DEMO-T2');
assert.deepEqual(all[0].near[1].tr,{plan:20.5,fact:26.2,dev:null,fc:131});
assert.deepEqual(all[0].near[1].cv,{plan:.042,fact:.0153});
assert.deepEqual(calc([owner]).groups[0].near.map(x=>x.name),[same]);
assert.deepEqual(calc([same],true).groups[0].near.map(x=>x.name),[owner]);
assert.deepEqual(calc([peer],true).groups,[]); // no reciprocal access or pairing
assert.equal(calc(['  КУКМОР   Ленина 30Б БЛН ТЦ Ратмир  '],true).groups[0].near.length,2);
assert.equal(calc([owner,owner],true).groups.length,1);
grid=fakeSheet(pair.filter((_,i)=>i!==2).concat(elsewhere)); // incorrect lookalikes don't get selected
assert.deepEqual(calc([owner],true).groups[0].near.map(x=>x.name),[same]);
for (const rows of [
 [pair[0],pair[1],[peer,'МФ','WRONG-BRAND']],
 [[owner,'','UNKNOWN-BRAND'],...pair.slice(1)],
 [pair[0],pair[1],[peer,'','UNKNOWN-BRAND']],
 [...pair,[peer.toLowerCase(),'Т2','DEMO-DUP-PEER']],
 [...pair,[peer,'МФ','DEMO-DUP-PEER-WRONG-BRAND']],
 [...pair,[owner.toLowerCase(),'БЛН','DEMO-DUP-OWNER']],
 pair.slice(1), // owning KPI row missing
]){
 grid=fakeSheet(rows);
 assert.ok(calc([owner],true).groups[0].near.every(x=>x.relation!=='nearby-address'));
}
grid=fakeSheet(pair,0);
assert.deepEqual(calc([owner],true).groups[0].near.map(x=>x.name),[same,peer]);
assert.equal(calc([owner],true).groups[0].near[1].tr.fc,null);
shopKeys={u:[owner],o:[elsewhere[3][0]]};
ctx.userDataKey_(null,{key:'u',manager:true},[]);assert.ok(cacheSalt.endsWith('|analytics-forecast-v1|near-kukmor2'));
ctx.userDataKey_(null,{key:'o',manager:true},[]);assert.ok(cacheSalt.endsWith('|analytics-forecast-v1'));
ctx.userDataKey_(null,{key:'u',manager:false},[]);assert.ok(cacheSalt.endsWith('|avatar-keys-v2'));
assert.match(src,/near: \(function \(\) \{ try \{ return nearSalons_\(ss, names, true\)/);
assert.match(src,/const ng = nearSalons_\(ss, names\);/);
console.log('PASS exact Kukmor owner/peer and brands, ambiguous labels rejected, same address or recon unaffected, forecast/unknown, scoped cache');

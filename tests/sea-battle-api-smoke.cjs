const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'release-notice.json'),'utf8'));
const source=fs.readFileSync(path.join(root,'index.html'),'utf8');
const live=source.match(/const API_URL = '(https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec)'/)[1];
// Separate user-created v103 deployment, as shown in Apps Script; not a production API switch.
const candidate='https://script.google.com/macros/s/AKfycbzbZs2BAEPHVyyOcyfOUMR0YgEgW1y7U2cCIdvK7PGscTEJrYvrSYfcSZSx3v-5NU6X/exec';
async function json(url,init,label){
  let response;
  try{response=await fetch(url,{...init,signal:AbortSignal.timeout(45000),redirect:'follow'});}
  catch(e){throw Error(label+': network request failed: '+e.name);}
  assert.equal(response.ok,true,label+': HTTP '+response.status);
  let data;try{data=await response.json();}catch{throw Error(label+': expected JSON');}
  return data;
}
async function main(){
  selfTest();
  for(const [label,url] of [['current',live],['candidate',candidate]]){
    const data=await json(url+'?release=1',{},label+' release');
    assert.equal(data.release,manifest.backend,label+': release marker matches manifest');
    console.log('PASS',label,'release marker');
  }
  // Read-only requests. Do not print response bodies or session tokens, even on failure.
  for(const token of ['', 'invalid-sea-battle-smoke-token']){
    const data=await requestReport(token);
    requireError(data,'auth','anonymous/invalid session');
  }
  console.log('PASS candidate rejects anonymous and invalid sessions');
  if(process.argv.includes('--authorized')) await authorizedSmoke();
  else console.log('NOT RUN: authorized roles and source reconciliation (local --authorized required)');
}
function requestReport(token){
  return json(candidate,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action:'sea_battle',token})},'candidate authorization');
}
function requireError(data,code,label){
  assert.ok(data && typeof data==='object' && Object.keys(data).length===1 && data.error===code,label+': expected server denial');
}
function verifyReport(data,expected){
  assert.ok(data && data.version===2 && data.role==='ТМ' && data.first==='2026-12-07','TM response contract');
  assert.ok(Array.isArray(data.salons) && Array.isArray(data.checks),'TM response arrays');
  assert.ok(data.salons.every(s=>s && typeof s.id==='string' && s.id && typeof s.n==='string'),'salon schema');
  const allowed=new Set(data.salons.map(s=>s.id));
  assert.ok(allowed.size===data.salons.length && allowed.size===expected.salonIds.length && expected.salonIds.every(id=>allowed.has(id)),'exact authorized salon scope');
  assert.ok(typeof data.latest==='string' && /^\d{4}-\d{2}-\d{2}$/.test(data.latest) && data.latest>=expected.through,'source snapshot covers comparison interval');
  const seen=new Set(), counts={smart:0,pack:0};
  for(const row of data.checks){
    assert.ok(row && allowed.has(row.s) && ['smart','pack'].includes(row.type) && typeof row.c==='string' && row.c && typeof row.id==='string' && row.id,'check schema and scope');
    assert.ok(typeof row.d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(row.d) && row.d>=data.first && row.d<=data.latest,'check date boundary');
    assert.ok(typeof row.e==='string' && typeof row.n==='string' && row.n,'employee attribution schema');
    const key=JSON.stringify([row.s,row.d,row.c,row.type]);
    assert.ok(!seen.has(key),'duplicate check in one direction');
    seen.add(key);
    if(row.d<=expected.through) counts[row.type]++;
  }
  assert.ok(counts.smart===expected.smart && counts.pack===expected.pack,'independent source totals do not match');
}
function selfTest(){
  const expected={through:'2026-12-09',smart:1,pack:1,salonIds:['test-shop']};
  const fixture={version:2,role:'ТМ',first:'2026-12-07',latest:'2026-12-10',salons:[{id:'test-shop',n:'Тест'}],checks:[
    {id:'test-1',type:'smart',s:'test-shop',d:'2026-12-07',c:'001',e:'test-person',n:'Тестовый сотрудник'},
    {id:'test-1',type:'pack',s:'test-shop',d:'2026-12-07',c:'001',e:'test-person',n:'Тестовый сотрудник'},
    {id:'test-2',type:'smart',s:'test-shop',d:'2026-12-10',c:'002',e:'',n:'Не определён'}
  ]};
  verifyReport(fixture,expected);
  const invalid=change=>{const copy=structuredClone(fixture);change(copy);assert.throws(()=>verifyReport(copy,expected));};
  invalid(x=>{x.role='РТТ';});
  invalid(x=>{x.salons.push({id:'other',n:'Чужой'});});
  invalid(x=>{x.checks[0].s='other';});
  invalid(x=>{x.checks.push({...x.checks[0]});});
  invalid(x=>{x.checks[0].d='2026-12-06';});
  invalid(x=>{x.latest='2026-12-08';});
  invalid(x=>{x.checks.splice(0,1);});
  requireError({error:'forbidden'},'forbidden','synthetic role');
  assert.throws(()=>requireError({error:'forbidden',checks:[]},'forbidden','synthetic data leak'));
  console.log('PASS synthetic verifier: independent directions, dates, role, scope, duplicate, totals and denial');
}
async function authorizedSmoke(){
  // Local, explicit opt-in only. Obtain sessions through normal authorized login.
  // Never place credentials in the repository, CI logs, command arguments or chat.
  const roles=['TM','RTT','UTT','SELLER'];
  const tokens=roles.map(role=>process.env['SEA_BATTLE_'+role+'_SESSION']);
  assert.ok(tokens.every(t=>typeof t==='string' && t.trim()) && new Set(tokens).size===roles.length,'four distinct authorized test sessions required');
  let expected;
  try{expected=JSON.parse(process.env.SEA_BATTLE_EXPECTED||'');}
  catch{throw Error('independently verified source snapshot required');}
  assert.ok(expected && Array.isArray(expected.salonIds) && expected.salonIds.length>0 && expected.salonIds.every(id=>typeof id==='string' && id) && new Set(expected.salonIds).size===expected.salonIds.length,'expected salon scope required');
  assert.ok(typeof expected.through==='string' && /^\d{4}-\d{2}-\d{2}$/.test(expected.through) && expected.through>='2026-12-07' && ['smart','pack'].every(k=>Number.isSafeInteger(expected[k]) && expected[k]>=0),'expected date and independent totals required');
  verifyReport(await requestReport(tokens[0]),expected);
  console.log('PASS authorized TM contract, exact scope, unique checks and independent totals');
  for(let i=1;i<roles.length;i++){
    requireError(await requestReport(tokens[i]),'forbidden',roles[i]);
    console.log('PASS authorized non-TM role denied:',roles[i]);
  }
}

main().catch(e=>{console.error(e.message);process.exitCode=1;});

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'release-notice.json'),'utf8'));
const source=fs.readFileSync(path.join(root,'index.html'),'utf8');
const live=source.match(/const API_URL = '(https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec)'/)[1];
// Separate user-created v103 deployment, as shown in Apps Script; not a production API switch.
const candidate='https://script.google.com/macros/s/AKfycbzbZs2BAEPHVyyOcyfOUMR0YgEgW1y7U2cCldvK7PGscTEJrYvrSYfcSZSx3v-5NU6X/exec';
async function json(url,init,label){
  let response;
  try{response=await fetch(url,{...init,signal:AbortSignal.timeout(45000),redirect:'follow'});}
  catch(e){throw Error(label+': network request failed: '+e.name);}
  assert.equal(response.ok,true,label+': HTTP '+response.status);
  let data;try{data=await response.json();}catch{throw Error(label+': expected JSON');}
  return data;
}
async function main(){
  for(const [label,url] of [['current',live],['candidate',candidate]]){
    const data=await json(url+'?release=1',{},label+' release');
    assert.equal(data.release,manifest.backend,label+': release marker matches manifest');
    console.log('PASS',label,'release marker');
  }
  // Read-only, anonymous request; no real user token, PIN, employee name or data in logs.
  for(const token of ['', 'invalid-sea-battle-smoke-token']){
    const data=await json(candidate,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action:'sea_battle',token})},'candidate authorization');
    assert.deepEqual(data,{error:'auth'},'new action is installed and rejects anonymous/invalid sessions');
  }
  console.log('PASS candidate rejects anonymous and invalid sessions');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

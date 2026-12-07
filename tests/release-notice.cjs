const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const root=process.argv[2]||path.resolve(__dirname,'..');
const code=fs.readFileSync(path.join(root,'Code.gs'),'utf8');
const meta=JSON.parse(fs.readFileSync(path.join(root,'release-notice.json'),'utf8'));
const base=Date.parse(meta.releaseDate+'T00:00:00Z'), props=new Map(), actions=[], logs=[], triggers=[], cache=new Map();
const staff=[{key:'current-account-a',reset:false},{key:'current-account-b'},{key:'ambiguous-account-x'},{key:'ambiguous-account-x'},{key:'reset-account-x',reset:true}];
const privateSentinel='DO-NOT-LOG-MOCK-CONFIG-SECRET-8123';
let depth=0, createAttempt=0, what='waiting_pages', breakBell=false, fakeNow=base+3600000, provider={http:500,body:{errors:['mock upstream']}}, onceInside=null, lockBusy=false;
const mk=(kind)=>{
 const data=[['Header']];
 const o={data,getLastRow:()=>data.length,getRange:(row,col,nr,nc)=>{
  const rg={
   setNumberFormat:()=>rg,
   setValues:rows=>{
    if(kind==='bell'&&breakBell){breakBell=false;throw Error('mock quota interruption after first row');}
    rows.forEach((v,i)=>{data[row-1+i]=v.slice();});return rg;
   },
   getValues:()=>data.slice(row-1,row-1+nr).map(v=>v.slice(col-1,col-1+nc)),
   createTextFinder:id=>{const f={matchEntireCell:()=>f,matchCase:()=>f,useRegularExpression:()=>f,
    findNext:()=>{const hit=data.slice(row-1,row-1+nr).findIndex(v=>v[col-1]===id);return hit<0?null:{getRow:()=>row+hit};}};return f;}
  };return rg;}};return o;
};
const news=mk('news'), bell=mk('bell'), ss={getSheetByName:n=>n==='Уведомления'?bell:null};
const response=(n,b,h)=>({getResponseCode:()=>n,getContentText:()=>JSON.stringify(b),getAllHeaders:()=>h||{}});
const ctx=vm.createContext({
 CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
 PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k)||null,setProperty:(k,v)=>props.set(k,v)})},
 LockService:{getScriptLock:()=>({tryLock:()=>{if(depth||lockBusy)return false;depth++;return true;},releaseLock:()=>{assert.equal(depth,1);depth--;}})},
 SpreadsheetApp:{flush:()=>assert.equal(depth,1)},
 ScriptApp:{getProjectTriggers:()=>triggers.slice(),deleteTrigger:t=>{triggers.splice(triggers.indexOf(t),1);},newTrigger:n=>{
   const t={getHandlerFunction:()=>n},f={timeBased:()=>f,everyMinutes:m=>{assert.equal(m,5);return f;},create:()=>{createAttempt++;triggers.push(t);}};return f;} },
 UrlFetchApp:{fetch:(url,opts)=>{
  assert.equal(depth,0,'external network must never run under Apps Script lock');
  if(url.startsWith('https://api.onesignal.com/')){
   actions.push({type:'post',data:JSON.parse(opts.payload)});
   assert.equal(opts.headers.Authorization,'Key '+privateSentinel);
   if(onceInside){const run=onceInside;onceInside=null;run();}
   return response(provider.http,provider.body,provider.headers);
  }
  if(url.includes('release-notice.json')){actions.push({type:'pages'});return what==='waiting_pages'?response(404,{}):response(200,meta);}
  if(url.includes('/exec?release=1&check=')){actions.push({type:'backend'});return response(200,{release:what==='waiting_backend'?'previous-build':meta.backend});}
  throw Error('unexpected network URL');
 }},
 Utilities:{getUuid:()=>crypto.randomUUID(),formatDate:()=> '07.12.2026 10:00'},
 Logger:{log:x=>logs.push(x)}
});
vm.runInContext(code,ctx);
vm.runInContext('Date.now = () => testDateNow();',Object.assign(ctx,{testDateNow:()=>fakeNow}));
let watched=0, dropped=0;
Object.assign(ctx,{ss_:()=>ss,newsSheet_:()=>news,notifSheet_:()=>bell,newsDrop_:()=>dropped++,
 readAccessRaw_:()=>staff,vmrWatch_:()=>watched++,sessionUser_:()=>staff[0],
 cached_:(_,__,fn)=>fn()});
const descriptor=vm.runInContext('ACTIVE_RELEASE_NOTICE_',ctx), stateKey='release:notice:v1:'+descriptor.id;
assert.equal(descriptor.id,meta.announcement);
assert.equal(descriptor.backend,meta.backend);
assert.equal(descriptor.releaseDate,meta.releaseDate);
const clone=o=>JSON.parse(JSON.stringify(o));
const run=(t=fakeNow,release=descriptor)=>clone(ctx.releaseNoticeWork_(ss,release,t));
const postCount=()=>actions.filter(x=>x.type==='post').length;
const reset=()=>{
 props.clear();actions.length=0;news.data.splice(1);bell.data.splice(1);what='live';provider={http:200,body:{id:crypto.randomUUID(),recipients:2}};
};
const config=()=>{props.set('ONESIGNAL_APP_ID',descriptor.pushApp);props.set('ONESIGNAL_API_KEY',privateSentinel);};
assert.equal(run().phase,'waiting_pages');
assert.equal(news.data.length,1);assert.equal(bell.data.length,1);
assert.deepEqual(actions.map(a=>a.type),['pages']);
assert.equal(props.has(stateKey),false);
what='waiting_backend'; assert.equal(run().phase,'waiting_backend');
assert.equal(news.data.length,1);assert.equal(bell.data.length,1);
assert.deepEqual(actions.map(a=>a.type),['pages','pages','backend']);
assert.equal(run(base-1).phase,'outside_window');assert.equal(run(base+172800001).phase,'outside_window');
assert.equal(postCount(),0);
ctx.maintain_(ss);
assert.equal(watched,1);assert.equal(news.data.length,1);
assert.equal(postCount(),0);
ctx.installReleaseNoticeTrigger();ctx.installReleaseNoticeTrigger();
assert.equal(createAttempt,1);assert.equal(postCount(),0);
ctx.releaseNoticeTimer_({});assert.equal(postCount(),0);
const beforeStatus=actions.length;
assert.equal(ctx.releaseNoticeStatus().configuration,'configuration_missing');
assert.equal(actions.length,beforeStatus);
what='live';
const queued=run();
assert.equal(queued.phase,'in_app_ready');assert.equal(queued.push,'configuration_missing');
assert.equal(postCount(),0);
const id='rel-'+descriptor.id;
assert.deepEqual([...news.data[1]],[id,'07.12.2026 10:00','SUPER PROдажник','Обновление',descriptor.title,descriptor.text,'опубликовано','авто','']);
assert.deepEqual([...bell.data[1]],[id,new Date(fakeNow).toISOString(),'*','release',descriptor.title,descriptor.bell,'news']);
assert.equal(dropped,1);
const savedUid=JSON.parse(props.get(stateKey)).uid;
assert.equal(run(fakeNow+300000).phase,'waiting_retry');
config(); provider={http:429,body:{errors:['mock quota']},headers:{'Retry-After':'500'}};
onceInside=()=>assert.equal(run(fakeNow+1810000).phase,'waiting_retry'); // concurrent run while provider request is in flight
const retry=run(fakeNow+1810000);
assert.equal(retry.phase,'retry_scheduled');assert.equal(retry.providerCode,429);assert.equal(retry.attempts,1);
assert.equal(postCount(),1);assert.equal(run(fakeNow+2307000).phase,'waiting_retry');
provider={http:200,body:{id:crypto.randomUUID(),recipients:2}};
const accepted=run(fakeNow+2320000);
assert.equal(accepted.push,'accepted');assert.equal(accepted.recipients,2);assert.equal(accepted.attempts,2);
assert.equal(postCount(),2);
const delivered=actions.filter(a=>a.type==='post').map(a=>a.data);
assert.ok(delivered.every(body=>body.idempotency_key===savedUid&&body.url===descriptor.site&&body.isAnyWeb===true&&body.app_id===descriptor.pushApp));
assert.deepEqual(delivered[0].include_aliases.external_id,['current-account-a','current-account-b']);
assert.ok(!JSON.stringify(props.get(stateKey)).includes(privateSentinel));
assert.ok(!JSON.stringify(props.get(stateKey)).includes(staff[0].key));
assert.ok(!JSON.stringify(logs).includes('DO-NOT-LOG'));
assert.equal(run(fakeNow+3200000).phase,'done');
assert.equal(news.data.length,2);assert.equal(bell.data.length,2);assert.equal(postCount(),2);
// The real notification endpoint keeps the global release even after 400 unobservable rows.
for(let i=0;i<405;i++)bell.data.push(['private-'+i,new Date(fakeNow+1000+i).toISOString(),'another-account','vmr','X','Test','vmr']);
const listed=clone(ctx.notifList_({token:'fake'}));
assert.equal(listed.items.length,1);assert.equal(listed.items[0].id,id);
props.delete(stateKey);
assert.equal(run(fakeNow+4000000).push,'already_queued');assert.equal(postCount(),2);assert.equal(news.data.length,2);
// Interruption between news and bell records is recoverable without a duplicated news record.
reset();config();breakBell=true;
assert.throws(()=>run(),/mock quota/);
assert.equal(news.data.length,2);assert.equal(bell.data.length,1);
assert.equal(run().push,'accepted');assert.equal(news.data.length,2);assert.equal(bell.data.length,2);assert.equal(postCount(),1);
reset();config();provider={http:200,body:{id:'',errors:['All included players are not subscribed']}};
const noSubs=run();assert.equal(noSubs.push,'no_recipients');assert.equal(noSubs.recipients,0);assert.equal(run().phase,'done');
reset(); config(); provider={http:401,body:{errors:['invalid authentication']}};
assert.equal(run().push,'provider_auth');assert.equal(run(fakeNow+60000).phase,'done');assert.equal(postCount(),1);
reset();props.set(stateKey,'damaged previous attempt');config();
assert.equal(run().phase,'damaged_state');assert.equal(postCount(),0);assert.equal(news.data.length,1);
reset();config();provider={http:500,body:{}};
let t=fakeNow;
for(let i=0;i<6;i++) { assert.equal(run(t).push,'retry'); t=JSON.parse(props.get(stateKey)).next+1;}
assert.equal(run(t).push,'retry_exhausted');assert.equal(postCount(),6);
assert.equal(depth,0);
console.log('PASS release worker: both live gates, 48h expiry, legacy route isolation, idempotent Sheets, interruption recovery, push retry/replay limits, authorized audience, no duplicates/secrets, active Bell retention and installer trigger idempotence.');

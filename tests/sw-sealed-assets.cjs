const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),scope='https://example.test/super-prodazhnik/';
const script=fs.readFileSync(path.join(root,'sw.js'),'utf8'),index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const x=/chart-theme\.js\?v=sha256-([a-f0-9]{64})/.exec(index);
assert.ok(x?.[0]&&script.includes(x[0]));
assert.equal(x[1],crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'chart-theme.js'))).digest('hex'));
const handlers={},requests=[],posted=[],put=[];
const response=tag=>({ok:true,headers:new Map([['etag',tag]]),clone(){return response(tag)}});
let hit=true;
const cache={match:async()=>hit?response('old'):undefined,put:(r,res)=>put.push([r.url,res.headers.get('etag')])};
const self={registration:{scope},addEventListener:(name,fn)=>handlers[name]=fn};
const context={self,URL,location:{origin:new URL(scope).origin},caches:{open:async()=>cache,match:async()=>undefined},fetch:async r=>{requests.push(r.url);return response('new');}};
vm.runInNewContext(script,context);
async function request(asset,mode='same-origin'){
  let deliver;const tasks=[];
  handlers.fetch({request:{method:'GET',url:new URL(asset,scope).href,mode},respondWith:p=>deliver=p,waitUntil:p=>tasks.push(p)});
  const res=await deliver;await Promise.all(tasks);return res.headers.get('etag');
}
(async()=>{
  assert.equal(await request(x[0]),'old');
  assert.equal(requests.length,0,'exact cached asset with signed content address stays off network');
  assert.equal(await request(x[0]+'&changed=1'),'old');
  assert.equal(requests.length,1,'extra query does not reuse immutable opt-in');
  assert.equal(await request('site-loader.js?v=sl-report-all1'),'old');
  assert.equal(requests.length,2,'ordinary version label still revalidates');
  await request('index.html?v=button-fix','navigate');
  assert.equal(requests.length,3,'index navigation retains publication detection');
  assert.equal(put.length,3);
  const notices=[];handlers.message({data:'hello',source:{postMessage:x=>posted.push(x)},waitUntil:p=>notices.push(p)});
  await Promise.all(notices);
  assert.deepEqual(posted,['shell-updated']);
  hit=false;
  assert.equal(await request(x[0]),'new','sealed cache miss falls back to network');
  assert.equal(requests.length,4);
  console.log('PASS exact content addressed SW cache, mutable revalidation, release banner, cache miss');
})().catch(err=>{console.error(err);process.exit(1);});

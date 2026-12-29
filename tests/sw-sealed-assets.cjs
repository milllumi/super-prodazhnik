'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),scope='https://example.test/super-prodazhnik/';
const script=fs.readFileSync(path.join(root,'sw.js'),'utf8'),index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const x=/chart-theme\.js\?v=sha256-([a-f0-9]{64})/.exec(index), release=/const RELEASE = '([^']+)'/.exec(script)?.[1];
assert.ok(x?.[0]&&script.includes(x[0])&&release);
const chartBytes=fs.readFileSync(path.join(root,'chart-theme.js'));
assert.equal(x[1],crypto.createHash('sha256').update(chartBytes).digest('hex'));
const handlers={},requests=[],posted=[],put=[],slots=new Map(),imports=[];
const url=v=>typeof v==='string'?new URL(v,scope).href:v.url;
const response=(body,tag,mime='text/html')=>new Response(body,{status:200,headers:{'etag':tag,'content-type':mime}});
const html=(rel,tag)=>response('<meta name="app-release" content="'+rel+'"><h1>'+tag+'</h1>',tag);
const cache={match:async r=>slots.get(url(r))?.clone(),put:async(r,res)=>{const u=url(r);slots.set(u,res.clone());put.push([u,res.headers.get('etag')]);}};
let online=true, networkTag='new', chartInvalid=false, otherRelease=false;
const self={registration:{scope},addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
const context=vm.createContext({self,URL,Request,Response,crypto:crypto.webcrypto,setTimeout,clearTimeout,location:{origin:new URL(scope).origin},caches:{open:async()=>cache,match:async()=>undefined},fetch:async r=>{requests.push(r.url);if(!online)throw Error('offline');const u=new URL(r.url);if(u.pathname.endsWith('/chart-theme.js'))return response(chartInvalid?'corrupted':chartBytes,networkTag,'application/javascript');if(u.pathname.endsWith('.js'))return response('ordinary asset',networkTag,'application/javascript');return html(otherRelease?'other-release':release,networkTag);}});
context.importScripts=src=>{const u=new URL(src,scope);if(u.origin!==new URL(scope).origin)throw Error('external provider excluded by loopback-only fixture');const m=/^\/super-prodazhnik\/reference-stream-sw\.js$/.test(u.pathname)&&/^sha256-[a-f0-9]{64}$/.test(u.searchParams.get('v')||'');assert.ok(m,'unexpected local import');const bytes=fs.readFileSync(path.join(root,'reference-stream-sw.js'));assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),u.searchParams.get('v').slice(7));imports.push(u.pathname);vm.runInContext(bytes.toString('utf8'),context);};
vm.runInContext(script,context);assert.equal(imports.length,1);assert.equal(typeof context.ReferenceStreamSw.handle,'function');
const home=new URL('index.html',scope).href;
slots.set(url(x[0]),response(chartBytes,'old','application/javascript'));slots.set(url(x[0]+'&changed=1'),response(chartBytes,'old','application/javascript'));slots.set(url('site-loader.js?v=sl-report-all1'),response('ordinary old','old','application/javascript'));slots.set(home,html(release,'old'));
async function request(asset,mode='same-origin'){let deliver;const tasks=[];for(const h of handlers.fetch)h({request:{method:'GET',url:url(asset),mode},respondWith:p=>{assert.equal(deliver,undefined);deliver=p},waitUntil:p=>tasks.push(p)});const res=await deliver;await Promise.all(tasks);return res;}
async function hello(){const notices=[];for(const h of handlers.message)h({data:'hello',source:{postMessage:x=>posted.push(x)},waitUntil:p=>notices.push(p)});await Promise.all(notices);}
const tag=r=>r.headers.get('etag');
(async()=>{
 assert.equal(tag(await request(x[0])),'old');assert.equal(requests.length,0);
 assert.equal(tag(await request(x[0]+'&changed=1')),'old');assert.equal(requests.length,1);
 assert.equal(tag(await request('site-loader.js?v=sl-report-all1')),'old');assert.equal(requests.length,2);
 assert.equal(tag(await request('index.html?v=button-fix','navigate')),'new');assert.equal(requests.length,3);assert.equal(put[2][0],home);assert.equal(put.length,3);
 await hello();assert.deepEqual(posted,[]);
 networkTag='newer';assert.equal(tag(await request('','navigate')),'new');await hello();assert.deepEqual(posted,['shell-updated']);
 otherRelease=true;networkTag='wrong-release';assert.equal(tag(await request('?v=rollback','navigate')),'newer');assert.equal(tag(slots.get(home)),'newer');
 online=false;assert.equal(tag(await request('?v=login39','navigate')),'newer');assert.equal(tag(await request('','navigate')),'newer');
 online=true;otherRelease=false;networkTag='fresh-chart';slots.delete(url(x[0]));chartInvalid=true;assert.equal((await request(x[0])).type,'error');assert.equal(slots.has(url(x[0])),false);
 chartInvalid=false;assert.equal(tag(await request(x[0])),'fresh-chart');assert.equal(crypto.createHash('sha256').update(Buffer.from(await slots.get(url(x[0])).clone().arrayBuffer())).digest('hex'),x[1]);
 console.log('PASS model: verified local worker import, sealed hit/miss good or corrupt, mutable queries, current HTML banner, cross-release rejection, canonical offline shell');
})().catch(err=>{console.error(err);process.exit(1)});

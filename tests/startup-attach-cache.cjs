const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const s=fs.readFileSync(path.join(root,'Code.gs'),'utf8');
const range=(a,b)=>{const i=s.indexOf(a), j=s.indexOf(b,i);assert.ok(i>=0&&j>i);return s.slice(i,j)};
assert.doesNotMatch(range('function data_(req)','// Обновление кэша'),/maintain_\(/);
const warm=range('function warm_(fresh,prepareJournal)','function kpiShopsDrop_');
assert.match(warm,/maintain_\(ss\)/);
assert.match(warm,/if \(prepareJournal && !cut && Date\.now\(\)-T0<180000\) prepareReceiptQualityJournal\(\)/);
assert.match(s,/function warmHourly_\(\) \{ warm_\(false,true\); \}/);
assert.match(s,/function warmAfterImport_\(\) \{[^\n]*warm_\(true,true\); \}/);
assert.match(s,/function warmMore_\(\) \{ warm_\(false\); \}/);
assert.match(s,/function warmCache\(\) \{ warm_\(true\); \}/);
assert.match(range('function maintReq_(req)','function maintain_'),/maintain_\(ss\)/);
let snapshot={generation:'initial',rows:[{e:'работник а',s:'Салон А'},{e:'работник б',s:'Салон Б'}],unnamed:[],excl:{}};
const staff=[{key:'ртт а',name:'РТТ А',roleTitle:'РТТ',manager:true},{key:'работник а',name:'Работник А',roleTitle:'СП'},{key:'работник б',name:'Работник Б',roleTitle:'СП'}];
let permitted=['Салон А'], comment='исходный', models=0, checks=0, authReads=0, authorized=true;
const mem=new Map();
const ctx=vm.createContext({
 ss_:()=>({}),sessionUser_:(ss,token,out)=>{authReads++;if(!authorized)return null;out.access=staff;return staff.find(x=>x.key===token)},
 salesRows_:()=>snapshot, norm_:s=>String(s).toLowerCase(), sameSalon_:(a,b)=>a===b,
 kpiShops_:()=>({'ртт а':permitted}),
 cached_:(k,ttl,make)=>{assert.equal(ttl,300);if(!mem.has(k))mem.set(k,JSON.stringify(make()));return JSON.parse(mem.get(k));},
 Utilities:{DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(algo,content)=>Array.from(crypto.createHash(algo).update(content).digest())},
 attachModel_:rows=>{models++;return {checks:[],total:rows.length,salons:rows.map(r=>r.s)}},
 attTaskAccess_:(ss,u,verified)=>{assert.equal(verified,staff);return {scope:u.manager?'tt':'me',access:verified,shops:new Set(permitted.map(x=>x.toLowerCase())),tmOf:new Map()};},
 attTaskChecks_:(rows,u,ctx)=>{checks++;return rows.filter(r=>ctx.scope==='tt'?ctx.shops.has(r.s.toLowerCase()):r.e===u.key).map(r=>({s:r.s,c:r.s,id:r.s}));},
 attComAll_:()=>({'Салон А':{text:comment},'Салон Б':{text:comment}}),attTaskKey_:(c,s,d)=>c,attTaskCommentMatch_:()=>true
});
vm.runInContext(range('function attSnapshot_(', '/* ---------- комментарии к чекам'),ctx);
const read=t=>JSON.parse(JSON.stringify(ctx.attachReport_({token:t})));
let a=read('ртт а');assert.equal(a.total,1);assert.deepEqual(a.salons,['Салон А']);assert.equal(a.taskComments['Салон А'].text,'исходный');
comment='изменён';a=read('ртт а');assert.equal(models,1);assert.equal(checks,1);assert.equal(a.taskComments['Салон А'].text,'изменён');
permitted=['Салон Б'];a=read('ртт а');assert.deepEqual(a.salons,['Салон Б']);assert.deepEqual(a.taskChecks.map(x=>x.s),['Салон Б']);assert.equal(models,2);assert.equal(checks,2);
assert.deepEqual(read('работник а').salons,['Салон А']);assert.equal(models,3);
snapshot={...snapshot,generation:'replacement',rows:[{e:'работник а',s:'Салон В'}]};
assert.deepEqual(read('работник а').salons,['Салон В']);assert.equal(models,4);
authorized=false;assert.equal(read('работник а').error,'auth');assert.equal(models,4);assert.equal(authReads,6);
console.log('PASS maintenance removed from startup and retained in background; attach reuses exact source/scope, stays live for comments, renews snapshot on changed source or bindings, excludes expired sessions');

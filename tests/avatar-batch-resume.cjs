const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(process.env.AVATAR_SOURCE||path.join(__dirname,'..','profile-avatars.js'),'utf8');
async function scenario(count,kind){
 const key=i=>i.toString(16).padStart(32,'0'),ids=Array.from({length:count},(_,i)=>i+1),calls=[],pending=[];
 const make=items=>({isConnected:true,getClientRects(){return this.isConnected?[{}]:[]},querySelectorAll(sel){return sel==='[data-avatar-key]'?items.map(i=>({dataset:{avatarKey:key(i)}})):[]},querySelector(){return null}});
 let card=make(ids);const net={onLine:true};
 const doc={hidden:false,querySelector(sel){return sel==='#ratingCard'?card:sel==='#app'?{hidden:false}:null},addEventListener(){}};
 const api=body=>{assert.equal(body.action,'avatar_list');assert.equal(body.token,'fixture-token');assert.ok(body.keys.length<=24);calls.push([...body.keys]);return new Promise(resolve=>pending.push(resolve));};
 const scope={},av=new Function('document','window','navigator','matchMedia','BroadcastChannel','getComputedStyle','DATA','DEMO','store','api','globalThis',source+'\nreturn globalThis.ThemeAvatars;')(doc,{addEventListener(){}},net,()=>({addEventListener(){}}),undefined,()=>({visibility:'visible'}),{name:'Fixture',role:'seller'},false,{get:k=>k==='token'?'fixture-token':'fixture-login'},api,scope);
 const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
 const release=async()=>{pending.shift()?.({ok:true,avatars:{}});await settle();};
 const drain=async()=>{for(let i=0;i<20&&pending.length;i++)await release();assert.equal(pending.length,0);};
 const first=av.refresh(card);await settle();assert.equal(calls.length,1);
 if(kind==='offline'){
  net.onLine=false;await release();const paused=calls.length===1;
  // Complete any erroneous pending call before asserting so the test never hangs.
  await drain();await first;
  net.onLine=true;const second=av.refresh(card);await drain();await second;
  assert.ok(paused,'no later batch starts while offline');
 }else{
  await release();assert.equal(calls.length,2,'second batch must be in flight');
  card.isConnected=false;card=make(kind==='new-key'?[...ids,9999]:kind==='subset'?ids.slice(0,25):kind==='reorder'?[...ids].reverse():ids);
  const second=av.refresh(card);await settle();const noDuplicate=calls.length===2;
  await drain();await Promise.all([first,second]);
  if(kind==='remount'||kind==='reorder')assert.ok(noDuplicate,'same remaining keys must reuse pending second batch');
  if(kind==='subset'){assert.ok(!noDuplicate,'changed rating membership must have its own refresh');assert.deepEqual(calls.at(-1),[key(25)]);assert.equal(calls.length,3,'superseded refresh must not launch later batches');return calls.map(x=>x.length);}
 }
 const wanted=(kind==='new-key'?[...ids,9999]:ids).map(key).sort();
 assert.deepEqual([...new Set(calls.flat())].sort(),wanted);
 if(kind!=='new-key')assert.equal(calls.flat().length,count,'no duplicated keys');
 return calls.map(x=>x.length);
}
(async()=>{let fail=0,pass=0;for(const count of [25,50,73])for(const kind of ['remount','offline','new-key','subset','reorder']){if(kind==='subset'&&count===25)continue;try{console.log('PASS',count,kind,await scenario(count,kind));pass++;}catch(e){fail++;console.error('FAIL',count,kind,e.message);}}console.log('TOTAL',pass,fail);assert.equal(fail,0);})().catch(e=>{console.error(e);process.exitCode=1;});

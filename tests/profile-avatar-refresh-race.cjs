const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','profile-avatars.js'),'utf8');
async function run(count,replaceCard,changeKeys=false,offlineFirst=false){
 const key=i=>i.toString(16).padStart(32,'0');
 const make=ids=>({isConnected:true,getClientRects(){return this.isConnected?[{}]:[]},querySelectorAll(sel){return sel==='[data-avatar-key]'?ids.map(i=>({dataset:{avatarKey:key(i)}})):[]},querySelector(){return null}});
 const ids=Array.from({length:count},(_,i)=>i+1);
 let card=make(ids),calls=[],release;
 const first=new Promise(r=>release=r);
 const doc={hidden:false,querySelector(sel){return sel==='#ratingCard'?card:sel==='#app'?{hidden:false}:null},addEventListener(){}};
 const api=async body=>{
   assert.equal(body.action,'avatar_list');
   assert.equal(body.token,'fixture-token');
   assert.ok(body.keys.length<=24);
   calls.push(body.keys.slice());
   if(calls.length===1)await first;
   return {ok:true,avatars:{}};
 };
 const scope={},network={onLine:!offlineFirst};
 const av=new Function('document','window','navigator','matchMedia','BroadcastChannel','getComputedStyle','DATA','DEMO','store','api','globalThis',source+'\nreturn globalThis.ThemeAvatars;')(doc,{addEventListener(){}},network,()=>({addEventListener(){}}),undefined,()=>({visibility:'visible'}),{name:'Fixture',role:'seller'},false,{get:k=>k==='token'?'fixture-token':'fixture-login'},api,scope);
 if(offlineFirst){
   await av.refresh(card);assert.equal(calls.length,0,'offline avatar refresh must not contact the backend');
   assert.equal(av.prefetchStartup('fixture-token','fixture-login'),null,'offline startup must not prefetch');
   network.onLine=true;
 }
 const p=av.refresh(card);
 let q;
 if(replaceCard){card.isConnected=false;card=make(changeKeys?[...ids,9999]:ids);q=av.refresh(card);}
 release();await Promise.all([p,q]);
 assert.deepEqual([...new Set(calls.flat())].sort(),(changeKeys?[...ids,9999]:ids).map(key).sort(),'every current authorized avatar key is requested');
 if(!changeKeys)assert.equal(calls.flat().length,count,'same-signature remount must not duplicate requests');
 return calls.map(x=>x.length);
}
(async()=>{
 for(const [count,replaceCard,changeKeys,offlineFirst] of [[24,false,false],[25,false,false],[25,true,false],[50,true,false],[50,true,true],[25,false,false,true],[50,true,true,true]]){
   console.log('PASS avatar batch',count,replaceCard,changeKeys,await run(count,replaceCard,changeKeys,offlineFirst));
 }
})().catch(err=>{console.error(err);process.exitCode=1;});

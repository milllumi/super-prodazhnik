const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const root=process.argv[2]||path.resolve(__dirname,'..');
const code=fs.readFileSync(path.join(root,'Code.gs'),'utf8');
const read=f=>fs.readFileSync(path.join(__dirname,'fixtures',f+'.jpg'));
const photo=read('baseline'), alternate=read('progressive'), oversize=read('large-side');
const hexKey=/^[a-f0-9]{32}$/;
const normalize=name=>String(name).trim().toLowerCase().replace(/ё/g,'е');
const makeUser=(name,roleTitle)=>({name,key:normalize(name),roleTitle,manager:['ТМ','УТТ','РТТ'].includes(roleTitle)});
const tm=makeUser('Глебова Ирина Сергеевна','ТМ'), rtt=makeUser('Синицын Пётр Иванович','РТТ'), utt=makeUser('Боров Алексей Петрович','УТТ');
const seller=makeUser('Петров Пётр Сергеевич','ПТТ'), peer=makeUser('Петров Пётр Ильич','ПТТ');
const prospect=makeUser('Иванова Анна Викторовна','ПТТ');
const duplicates=[makeUser('Дубликат Иван Сергеевич','ПТТ'),makeUser('Дубликат Иван Сергеевич','РТТ')];
let entries=[tm,rtt,utt,seller,peer,prospect,...duplicates];
const prop=new Map(), cache=new Map(), files=new Map(), calls={reads:0,creates:0,trashes:0,plans:0};
const users=new Map(entries.map(u=>[u,crypto.randomUUID()]));
users.forEach((v,u)=>cache.set('t:'+v,JSON.stringify({key:u.key})));
let storageFailure='', lockDepth=0, rated=[seller,peer,duplicates[0]];
const fakeSS={};
const meEmail='deployment-owner@example.test';
const permission=email=>({getEmail:()=>email});
function makeBlob(bytes,mime,name){
 return {getBytes:()=>Array.from(bytes,v=>v>127?v-256:v),getName:()=>name,getContentType:()=>mime};
}
const ctx=vm.createContext({
 CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
 PropertiesService:{getScriptProperties:()=>({
  getProperty:k=>prop.has(k)?prop.get(k):null,
  setProperty:(k,v)=>{if(storageFailure==='property'&&k.startsWith('avatar:v1:file:'))throw Error('private storage diagnostic');prop.set(k,v);},
  deleteProperty:k=>prop.delete(k)
 })},
 LockService:{getScriptLock:()=>({waitLock:()=>{assert.equal(lockDepth,0);lockDepth++;},releaseLock:()=>{assert.equal(lockDepth,1);lockDepth--;}})},
 Utilities:{
  Charset:{UTF_8:'UTF-8'},getUuid:()=>crypto.randomUUID(),
  computeHmacSha256Signature:(value,secret)=>Array.from(crypto.createHmac('sha256',secret).update(value).digest()),
  base64Decode:s=>Array.from(Buffer.from(s,'base64'),v=>v>127?v-256:v),
  base64Encode:b=>Buffer.from(b).toString('base64'),
  newBlob:makeBlob
 },
 DriveApp:{
  Access:{PRIVATE:'PRIVATE',ANYONE:'ANYONE'},
  getFileById:id=>{if(!files.has(id))throw Error('private Drive not found diagnostic');return files.get(id);},
  createFile:blob=>{
   calls.creates++;
   if(storageFailure==='create')throw Error('private Drive exception with access token');
   const internalId='DRIVE-ID-'+crypto.randomUUID();
   const file={id:internalId,owner:meEmail,sharing:storageFailure==='shared'?'ANYONE':'PRIVATE',editors:[],viewers:[],trashed:false,data:blob.getBytes(),name:blob.getName(),
    getId(){return this.id;},getName(){return this.name;},isTrashed(){return this.trashed;},getOwner(){return permission(this.owner);},getMimeType(){return blob.getContentType();},
    getSharingAccess(){return this.sharing;},getEditors(){return this.editors.map(permission);},getViewers(){return this.viewers.map(permission);},
    getSize(){return this.data.length;},getBlob(){calls.reads++;return makeBlob(this.data,'image/jpeg',this.name);},
    setTrashed(v){calls.trashes++;this.trashed=v;}
   };
   files.set(internalId,file);return file;
  }
 },
 Session:{getEffectiveUser:()=>permission(meEmail)},
 ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({text:t,setMimeType(){return this;}})}
});
vm.runInContext(code,ctx);
Object.assign(ctx,{
 ss_:()=>fakeSS,readAccessRaw_:()=>entries.slice(),
 readPlan_:()=>{calls.plans++;return rated.map((p,i)=>({name:p.name,place:i+1,metrics:[{key:'smart',fact:1250-i,planMonth:1000,pct:125-i}],tt:'Демо',hours:{},quality:{},rating:null}));},
 readIncome_:()=>({byName:{},month:'Демо'}),readSchedule_:()=>({people:{},cal:{}}),screenQty_:()=>()=>1,lastCheck_:()=>null,
 kpiShops_:()=>({}),primarySalon_:()=>'',salonResults_:()=>null,salaryBook_:()=>({grade:{}}),next3_:()=>[],
 freshAllowed_:()=>{throw Error('avatar request must not enable bypass of shared rating cache');}
});
const r=(who,action,params={})=>JSON.parse(ctx.doPost({postData:{contents:JSON.stringify({action,...params,token:users.get(who)})}}).text);

const plain=x=>JSON.parse(JSON.stringify(x));
const state=(u,has=false)=>({ok:true,key:ctx.avatarKey_(u.key),avatar:'',hasAvatar:has,missing:!has,unavailable:has});
assert.deepEqual(r({},'avatar_self'),{error:'auth'});
assert.deepEqual(r(seller,'avatar_self'),state(seller));
assert.deepEqual(r(rtt,'avatar_admin'),{error:'forbidden'});
assert.deepEqual(r(seller,'avatar_admin'),{error:'forbidden'});
assert.deepEqual(r(utt,'avatar_admin_get',{key:'a'.repeat(32)}),{error:'forbidden'});
const listing=r(tm,'avatar_admin');
assert.equal(listing.ok,true);assert.equal(listing.users.length,6);
assert.ok(listing.users.every(x=>hexKey.test(x.key)&&Object.keys(x).sort().join(',')==='key,name,role'));
assert.ok(!JSON.stringify(listing).includes('Дубликат'));
const lookup=u=>listing.users.find(x=>x.name===u.name).key;
const own=lookup(seller), their=lookup(peer), outsider=lookup(prospect), manager=lookup(rtt);
assert.notEqual(own,their);
assert.equal(r(tm,'avatar_admin').users.find(x=>x.name===seller.name).key,own);
assert.deepEqual(r(tm,'avatar_admin_get',{key:own}),state(seller));
assert.deepEqual(r(tm,'avatar_admin_get',{key:'1'.repeat(32)}),{error:'bad_request'});
assert.deepEqual(r(tm,'avatar_set',{key:'x',avatar:photo.toString('base64')}),{error:'bad_request'});
assert.deepEqual(r(seller,'avatar_set',{key:their,avatar:photo.toString('base64')}),{error:'forbidden'});
assert.deepEqual(r(seller,'avatar_set',{key:'x',avatar:photo.toString('base64')}),{error:'forbidden'});
assert.deepEqual(r(rtt,'avatar_delete',{key:own}),{error:'forbidden'});
assert.deepEqual(r(seller,'avatar_delete',{key:null}),{error:'forbidden'});
assert.equal(calls.creates,0);
for(const invalid of ['','R0lGODlh','data:image/jpeg;base64,'+photo.toString('base64'),photo.toString('base64')+' ',oversize.toString('base64'),
 'a'.repeat(32772),Buffer.concat([photo,Buffer.from('x')]).toString('base64'),photo.subarray(0,photo.length-2).toString('base64'),
 Buffer.from([255,216,255,217]).toString('base64')]) {
  assert.deepEqual(r(seller,'avatar_set',{avatar:invalid}),{error:'bad_image'},invalid.slice(0,48));
}
const meta=Buffer.from([255,225,0,9,71,80,83,0,1,2,3]); // valid APP1 metadata that must be removed
const input=Buffer.concat([photo.subarray(0,2),meta,photo.subarray(2)]).toString('base64');
const saved=r(seller,'avatar_set',{avatar:input});
assert.equal(saved.ok,true); assert.equal(saved.key,own); assert.equal(saved.own,true); assert.notEqual(saved.avatar,input); assert.ok(!Buffer.from(saved.avatar,'base64').includes(Buffer.from('GPS')));
assert.ok(r(seller,'avatar_self',{key:their}).avatar===saved.avatar,'self ignores target and never returns another user');
assert.equal(r(tm,'avatar_admin_get',{key:own}).avatar,saved.avatar);
assert.ok([...files.values()].every(f=>f.sharing==='PRIVATE'&&f.name.startsWith('private-avatar-v1-')));
const old=[...files.values()][0];
const peerSet=r(peer,'avatar_set',{key:their,avatar:alternate.toString('base64'),fresh:true});
assert.ok(peerSet.ok&&peerSet.avatar.length);
assert.deepEqual(r(rtt,'avatar_list',{keys:[own,their]}),{error:'forbidden'});
assert.deepEqual(r(utt,'avatar_list',{keys:[own,their]}),{error:'forbidden'});
assert.deepEqual(r(tm,'avatar_list',{keys:[own,their]}),{error:'forbidden'});
assert.deepEqual(r(seller,'avatar_list',{keys:Array(25).fill(their)}),{error:'bad_request'});
assert.deepEqual(r(seller,'avatar_list',{keys:['bad']}),{error:'bad_request'});
assert.deepEqual(r(prospect,'avatar_list',{keys:[own,their]}),{error:'forbidden'});
assert.equal(r(prospect,'avatar_set',{avatar:photo.toString('base64')}).ok,true);
assert.equal(r(rtt,'avatar_set',{avatar:photo.toString('base64')}).ok,true);
assert.equal(r(utt,'avatar_set',{avatar:photo.toString('base64')}).ok,true);
assert.deepEqual(r(seller,'avatar_list',{keys:[their,their,own,outsider,manager,'b'.repeat(32)]}),{ok:true,avatars:{[their]:peerSet.avatar,[own]:saved.avatar}});
assert.equal(r(tm,'avatar_set',{key:own,avatar:alternate.toString('base64')}).ok,true);
assert.equal(old.trashed,true);
assert.equal(r(tm,'avatar_set',{key:manager,avatar:alternate.toString('base64')}).ok,true);
assert.equal(r(rtt,'avatar_self').avatar,peerSet.avatar);
const stored=()=>files.get(prop.get('avatar:v1:file:'+own));
const privateCurrent=stored();
privateCurrent.sharing='ANYONE'; assert.deepEqual(r(seller,'avatar_self'),state(seller,true));
privateCurrent.sharing='PRIVATE'; privateCurrent.viewers=['not-owner@example.test']; assert.deepEqual(r(seller,'avatar_self'),state(seller,true));
privateCurrent.viewers=[]; privateCurrent.editors=['editor@example.test']; assert.deepEqual(r(seller,'avatar_self'),state(seller,true));
privateCurrent.editors=[]; privateCurrent.owner='unrelated@example.test'; assert.deepEqual(r(seller,'avatar_self'),state(seller,true));
privateCurrent.owner=meEmail; assert.equal(r(seller,'avatar_self').avatar,peerSet.avatar);
prop.set('avatar:v1:file:'+own,files.get(prop.get('avatar:v1:file:'+their)).id);
assert.deepEqual(r(seller,'avatar_self'),state(seller,true));
prop.set('avatar:v1:file:'+own,privateCurrent.id);
for(const mode of ['create','shared','property']){
 storageFailure=mode;
 const fail=r(seller,'avatar_set',{avatar:photo.toString('base64')});
 assert.deepEqual(fail,{error:'storage'});
 assert.equal(stored(),privateCurrent);
}
storageFailure='';
assert.deepEqual(r(tm,'avatar_delete',{key:own}),{ok:true,avatar:'',key:own,own:false});
assert.equal(privateCurrent.trashed,true);
assert.deepEqual(r(seller,'avatar_self'),state(seller));
assert.deepEqual(r(seller,'avatar_delete',{key:own}),{ok:true,avatar:'',key:own,own:true});
assert.deepEqual(r(rtt,'avatar_delete'),{ok:true,avatar:'',key:manager,own:true});
assert.deepEqual(r(rtt,'avatar_self'),state(rtt));

// Role, resets, removals and ambiguous identity are revalidated on every request.
entries=entries.filter(a=>a!==tm).concat({...tm,manager:true,roleTitle:'РТТ'});
assert.deepEqual(r(tm,'avatar_admin'),{error:'forbidden'});
assert.deepEqual(r(tm,'avatar_delete',{key:their}),{error:'forbidden'});
entries=entries.filter(a=>a.key!==tm.key).concat(tm);
entries=entries.filter(a=>a!==seller).concat({...seller,reset:true});
assert.deepEqual(r(seller,'avatar_self'),{error:'auth'});
entries=entries.filter(a=>a.key!==seller.key).concat(seller);
entries=entries.filter(a=>a!==peer);
assert.deepEqual(r(peer,'avatar_self'),{error:'auth'});
assert.deepEqual(r(tm,'avatar_delete',{key:their}),{error:'bad_request'});
assert.deepEqual(r(seller,'avatar_list',{keys:[their]}),{ok:true,avatars:{}});
entries=entries.concat(peer,{...seller});
assert.deepEqual(r(seller,'avatar_self'),{error:'auth'});
assert.deepEqual(r(duplicates[0],'avatar_self'),{error:'auth'});
entries=entries.filter((a,i)=>a.key!==seller.key||a===seller);
rated=[seller,duplicates[0]];
assert.deepEqual(r(seller,'avatar_list',{keys:[their]}),{ok:true,avatars:{}});
assert.deepEqual(r(peer,'avatar_list',{keys:[own]}),{error:'forbidden'});
rated=[seller,peer,duplicates[0]];

const model=plain(ctx.sellerData_(fakeSS,seller,entries));
const sameName=model.rating.filter(a=>a.name==='Петров Пётр');
assert.deepEqual(sameName.map(a=>a.avatarKey),[own,their]);
assert.equal(model.rating.find(a=>a.name.startsWith('Дубликат')).avatarKey,undefined);
assert.deepEqual(model.ratings.smart.filter(a=>a.name==='Петров Пётр').map(a=>a.avatarKey),[own,their]);
assert.deepEqual(model.ratings.screen.filter(a=>a.name==='Петров Пётр').map(a=>a.avatarKey),[own,their]);
assert.ok(!JSON.stringify(model).includes(saved.avatar)&&!JSON.stringify(model).includes('DRIVE-ID-'));
assert.equal(lockDepth,0);
assert.ok([...cache.values()].every(v=>!v.includes('DRIVE-ID-')&&!v.includes(saved.avatar)));
const release=JSON.parse(fs.readFileSync(path.join(root,'release-notice.json'),'utf8'));
const releaseResponse=JSON.parse(ctx.doGet({parameter:{release:'1'}}).text);
assert.equal(releaseResponse.release,release.backend,'deployed release marker must agree with release manifest');
assert.match(releaseResponse.build,/^journal-warm-/,'server exposes its build marker');
console.log('PASS avatars through doPost: authenticated own/TM access, read-only seller batch, unique & revoked identities, caps/private JPEG, Drive sharing, no photo in site caches, stable ranking keys and release marker');

/* v59e1: scoped rating and private avatar read projections. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-reports.js'),require('./q34-client-operational.js'));
 else root.Q34ClientRating=factory(root.Q34ClientReports,root.Q34ClientOperational);
})(typeof globalThis==='object'?globalThis:this,function factory(reports,operational){
 'use strict';
 const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k),obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const str=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=160;
 const norm=x=>typeof x==='string'?x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim():'';
 const num=Number.isFinite,keyOK=k=>typeof k==='string'&&/^[a-f0-9]{32}$/.test(k);
 const roles=['СП','ПТТ','НОВИЧОК','ТМ','РТТ','УТТ'];
 const periodOK=p=>typeof p==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p);
 const fail=state=>({state,data:null}),good=r=>r&&['ready','partial'].includes(r.state)&&r.data;
 const safe=r=>fail(['signed_out','scope_changed','forbidden','unavailable','conflict','invalid_request','invalid_response','stale','cleanup_failed','unknown_write'].includes(r?.state)?r.state:'invalid_response');
 const specs=[
 ['all','Общий','👑','Звезда команды','rub','По общему обороту в рублях: телефоны, аксессуары, услуги и страховки.'],
 ['smart','Телефоны','📱','Король смартфонов','rub','По обороту телефонов в рублях.'],
 ['acc','Аксессуары','🎧','Волшебник комплекта','rub','По обороту аксессуаров в рублях.'],
 ['screen','Защита экрана','🖥️','Повелитель экранов','count','По количеству проданных плёнок и стёкол.'],
 ['serv','Услуги','🛠️','Золотые руки','rub','По обороту услуг в рублях.'],
 ['ins','Страховки','🛡️','Рыцарь защиты','rub','По обороту страховок в рублях.'],
 ['sim','Сим','📡','Человек-антенна','count','По количеству подключений SIM-карт.']];
 function dateOK(s,p){if(typeof s!=='string'||!/^\d{2}\.\d{2}\.\d{4}$/.test(s))return false;const d=s.split('.').reverse().join('-'),t=Date.parse(d+'T00:00:00Z');return num(t)&&new Date(t).toISOString().slice(0,10)===d&&d.slice(0,7)===p;}
 function ranking(raw,period,names){
  if(!periodOK(period)||!Array.isArray(names)||names.some(n=>!str(n))||new Set(names.map(norm)).size!==names.length)return fail('invalid_request');
  const allowed=new Set(names);
  if(!obj(raw)||own(raw,'error')||raw.ok!==true||raw.format!=='q34-rating-v1'||raw.period!==period||raw.kind!=='turnover'||raw.provisional!==true||raw.payrollConfirmed!==false||raw.sourceStatus!=='partial_observed'||!dateOK(raw.asOf,period)||!Array.isArray(raw.rows)||!Array.isArray(raw.nominations)||raw.nominations.length!==7)return fail('invalid_response');
  const nominations=[];
  for(let i=0;i<specs.length;i++){
   const [id,tab,icon,title,unit,basis]=specs[i],n=raw.nominations[i];
   if(!obj(n)||n.id!==id||n.tab!==tab||n.icon!==icon||n.title!==title||n.unit!==unit||!['partial_observed','unavailable'].includes(n.sourceStatus)||n.leaderConfirmed!==false||!Array.isArray(n.rows)||n.rows.length>allowed.size||n.sourceStatus==='unavailable'&&n.rows.length||id!=='sim'&&n.sourceStatus!=='partial_observed')return fail('invalid_response');
   let prev=null,place=0;const seen=new Set(),rows=[];
   for(let j=0;j<n.rows.length;j++){
    const r=n.rows[j];if(!obj(r)||!allowed.has(r.name)||seen.has(r.name)||!num(r.score)||id!=='all'&&r.score<=0||prev&&r.score>prev.score)return fail('invalid_response');
    if(!prev||r.score!==prev.score)place=j+1;
    if(r.place!==place)return fail('invalid_response');
    seen.add(r.name);rows.push({name:r.name,place,score:r.score,emphasis:place===1?'first':place<=5?'top5':'normal',avatarPosition:'left'});prev=r;
   }
   const tied=rows.length>1&&rows[0].score===rows[1].score,leader=rows.length&&rows[0].score>0&&!tied?rows[0].name:null;
   if(n.tieUnresolved!==tied||n.leaderCandidate!==leader)return fail('invalid_response');
   nominations.push({id,tab,icon,title,unit,basis,sourceStatus:n.sourceStatus,rows,leaderCandidate:leader,leaderConfirmed:false,tieUnresolved:tied});
  }
  const all=nominations[0].rows;
  if(!all.length||raw.rows.length!==all.length||raw.rows.some((r,i)=>!obj(r)||r.name!==all[i].name||r.place!==all[i].place||r.turnover!==all[i].score))return fail('invalid_response');
  const overall=new Set(all.map(r=>r.name));if(nominations.some(n=>n.rows.some(r=>!overall.has(r.name))))return fail('invalid_response');
  return {state:'partial',data:{period,asOf:raw.asOf,nominations,sourceStatus:'partial_observed',payrollConfirmed:false,leaderAwardsConfirmed:false,productionReady:false}};
 }

 function sellerRanking(raw,period,role,actor){
  if(!periodOK(period)||!['СП','ПТТ'].includes(role)||typeof actor!=='function')return fail('invalid_request');
  if(!obj(raw)||own(raw,'error')||raw.ok!==true||raw.format!=='q34-seller-rating-v1'||raw.period!==period||raw.kind!=='turnover'||raw.provisional!==true||raw.payrollConfirmed!==false||raw.sourceStatus!=='partial_observed'||raw.scope!=='own_verified_territory'||!dateOK(raw.asOf,period)||!obj(raw.profile)||!str(raw.profile.name)||raw.profile.role!==role||raw.profile.manager!==false||!Array.isArray(raw.nominations)||raw.nominations.length!==7)return fail('invalid_response');
  if(!actor(raw.profile.name))return fail('scope_changed');
  const short=raw.profile.name.split(/\s+/).slice(0,2).join(' '),nominations=[];
  for(let i=0;i<specs.length;i++){
   const [id,tab,icon,title,unit,basis]=specs[i],n=raw.nominations[i];
   if(!obj(n)||n.id!==id||n.tab!==tab||n.icon!==icon||n.title!==title||n.unit!==unit||!['partial_observed','unavailable'].includes(n.sourceStatus)||id!=='sim'&&n.sourceStatus!=='partial_observed'||n.leaderConfirmed!==false||typeof n.tieUnresolved!=='boolean'||typeof n.ownObserved!=='boolean'||!Number.isSafeInteger(n.totalObserved)||n.totalObserved<0||n.totalObserved>60000||!Array.isArray(n.rows)||n.shown!==n.rows.length||n.shown<Math.min(n.totalObserved,24)||n.shown>Math.min(n.totalObserved,25)||n.sourceStatus==='unavailable'&&n.totalObserved!==0)return fail('invalid_response');
   const seen=new Set(),rows=[];let prev=null,me=0;
   for(let j=0;j<n.rows.length;j++){
    const r=n.rows[j],tail=j===24&&n.totalObserved>24;
    if(!obj(r)||!str(r.name)||r.name.split(/\s+/).length>2||seen.has(norm(r.name))||typeof r.me!=='boolean'||r.me!==(r.name===short)||!num(r.score)||id!=='all'&&r.score<=0||!Number.isSafeInteger(r.place)||r.place<1||r.place>n.totalObserved||prev&&r.score>prev.score||tail&&!r.me)return fail('invalid_response');
    const expected=!prev?1:r.score===prev.score?prev.place:j+1;
    if(!tail&&r.place!==expected||tail&&(r.score===prev.score?r.place!==prev.place:r.place<25))return fail('invalid_response');
    seen.add(norm(r.name));if(r.me)me++;
    rows.push({name:r.name,me:r.me,score:r.score,place:r.place,emphasis:r.place===1?'first':r.place<=5?'top5':'normal',avatarPosition:'left',avatar:null,avatarState:'not_requested'});prev=r;
   }
   if(me>1||n.ownObserved!==(me===1)||n.shown>24&&!n.ownObserved||n.tieUnresolved!==(rows.length>1&&rows[0].score===rows[1].score))return fail('invalid_response');
   nominations.push({id,tab,icon,title,unit,basis,sourceStatus:n.sourceStatus,leaderConfirmed:false,tieUnresolved:n.tieUnresolved,totalObserved:n.totalObserved,shown:n.shown,ownObserved:n.ownObserved,rows});
  }
  if(!nominations[0].totalObserved)return fail('invalid_response');
  return {state:'partial',data:{period,asOf:raw.asOf,profile:{name:raw.profile.name,role,manager:false},scope:'own_verified_territory',sourceStatus:'partial_observed',payrollConfirmed:false,leaderAwardsConfirmed:false,productionReady:false,nominations}};
 }

 // Offline only: historical displayed scores may tie while ordinal places differ.
 // Never feed this projection to sellerRanking, sellerPhotos, or create().
 function legacySellerAudit(raw,period,role,actor){
  if(!periodOK(period)||!['СП','ПТТ'].includes(role)||typeof actor!=='function')return fail('invalid_request');
  const keys=(o,expected)=>obj(o)&&Object.keys(o).sort().join('|')===expected.split(' ').sort().join('|');
  if(!keys(raw,'ok format period asOf profile scope kind provisional payrollConfirmed sourceStatus nominations basis auditOnly servingReady productionReady')||
   raw.ok!==true||raw.format!=='q34-seller-rating-legacy-audit-v1'||raw.basis!=='legacy-common-observed-v1'||raw.auditOnly!==true||raw.servingReady!==false||raw.productionReady!==false||
   raw.period!==period||raw.scope!=='own_verified_territory'||raw.kind!=='turnover'||raw.provisional!==true||raw.payrollConfirmed!==false||raw.sourceStatus!=='partial_observed'||!dateOK(raw.asOf,period)||
   !keys(raw.profile,'name role manager')||!str(raw.profile.name)||raw.profile.role!==role||raw.profile.manager!==false||!Array.isArray(raw.nominations)||raw.nominations.length!==7)return fail('invalid_response');
  if(!actor(raw.profile.name))return fail('scope_changed');
  const short=raw.profile.name.split(/\s+/).slice(0,2).join(' '),nominations=[];
  for(let i=0;i<specs.length;i++){
   const [id,tab,icon,title,unit]=specs[i],n=raw.nominations[i];
   if(!keys(n,'id tab icon title unit sourceStatus leaderConfirmed totalObserved shown ownObserved rows equalDisplayedLeaders')||
    n.id!==id||n.tab!==tab||n.icon!==icon||n.title!==title||n.unit!==unit||n.sourceStatus!=='partial_observed'||n.leaderConfirmed!==false||
    typeof n.equalDisplayedLeaders!=='boolean'||typeof n.ownObserved!=='boolean'||!Number.isSafeInteger(n.totalObserved)||n.totalObserved<0||n.totalObserved>60000||
    !Array.isArray(n.rows)||n.shown!==n.rows.length||n.shown<Math.min(n.totalObserved,24)||n.shown>Math.min(n.totalObserved,25))return fail('invalid_response');
   const seen=new Set(),rows=[];let me=0;
   for(let j=0;j<n.rows.length;j++){
    const r=n.rows[j],tail=j===24,prev=rows[j-1];
    if(!keys(r,'name me score place')||!str(r.name)||r.name.split(/\s+/).length>2||seen.has(norm(r.name))||typeof r.me!=='boolean'||r.me!==(r.name===short)||
     !Number.isSafeInteger(r.score)||id!=='all'&&(id==='screen'?r.score<0:r.score<=0)||!Number.isSafeInteger(r.place)||r.place>n.totalObserved||
     (!tail?r.place!==j+1:r.place<25||!r.me)||prev&&r.score>prev.score)return fail('invalid_response');
    seen.add(norm(r.name));if(r.me)me++;rows.push({name:r.name,me:r.me,score:r.score,place:r.place});
   }
   if(me>1||n.ownObserved!==(me===1)||n.equalDisplayedLeaders!==(rows.length>1&&rows[0].score===rows[1].score))return fail('invalid_response');
   nominations.push({id,tab,icon,title,unit,leaderConfirmed:false,equalDisplayedLeaders:n.equalDisplayedLeaders,totalObserved:n.totalObserved,shown:n.shown,ownObserved:n.ownObserved,rows});
  }
  if(!nominations[0].totalObserved)return fail('invalid_response');
  return {state:'partial',data:{period,asOf:raw.asOf,profile:{name:raw.profile.name,role,manager:false},basis:raw.basis,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,leaderAwardsConfirmed:false,nominations}};
 }

 // Strict structural JPEG validation. Reject metadata, remote URLs, SVG, oversized data,
 // and trailing bytes. UI must still use fixed image/jpeg data source, never HTML.
 function jpeg(value){
  if(typeof value!=='string'||!value||value.length>32768||value.length%4||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))return false;
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',bytes=[];
  for(let i=0;i<value.length;i+=4){const a=alphabet.indexOf(value[i]),b=alphabet.indexOf(value[i+1]),c=value[i+2]==='='?0:alphabet.indexOf(value[i+2]),d=value[i+3]==='='?0:alphabet.indexOf(value[i+3]);bytes.push(a*4+(b>>4));if(value[i+2]!=='=')bytes.push((b&15)*16+(c>>2));else if(b&15)return false;if(value[i+3]!=='=')bytes.push((c&3)*64+d);else if(c&3)return false;}
  const n=bytes.length,u=p=>bytes[p];if(n<24||n>24576||u(0)!==255||u(1)!==216)return false;
  let p=2,frame=false,scan=false,qt=false,ht=false,comps=0;
  while(p<n){
   if(u(p++)!==255)return false;while(p<n&&u(p)===255)p++;if(p>=n)return false;
   const mark=u(p++);if(mark===217)return frame&&scan&&qt&&ht&&p===n;
   if(p+1>=n)return false;const len=u(p)*256+u(p+1),end=p+len;if(len<2||end>n)return false;
   if(mark===192||mark===194){comps=u(p+7);const h=u(p+3)*256+u(p+4),w=u(p+5)*256+u(p+6);if(frame||len<11||u(p+2)!==8||![1,3].includes(comps)||len!==8+3*comps||!w||!h||w>160||h>160)return false;frame=true;}
   else if(mark===219){if(len<67)return false;qt=true;}
   else if(mark===196){if(len<19)return false;ht=true;}
   else if(mark===221){if(len!==4)return false;}
   else if(mark===218){const k=u(p+2);if(!frame||!qt||!ht||!k||k>comps||len!==6+2*k)return false;scan=true;}
   else return false;
   p=end;if(mark!==218)continue;
   const start=p;
   while(p<n){if(u(p)!==255){p++;continue;}let next=p+1;while(next<n&&u(next)===255)next++;if(next>=n)return false;const m=u(next);if(m===0||m>=208&&m<=215){p=next+1;continue;}break;}
   if(p===start)return false;
  }
  return false;
 }
 function avatar(raw){
  if(!obj(raw)||!keyOK(raw.key)||typeof raw.hasAvatar!=='boolean'||typeof raw.missing!=='boolean'||typeof raw.unavailable!=='boolean'||raw.missing===raw.hasAvatar||typeof raw.avatar!=='string'||raw.unavailable!== (raw.hasAvatar&&!raw.avatar)||(!raw.hasAvatar&&raw.avatar)||raw.avatar&&!jpeg(raw.avatar))return null;
  return {key:raw.key,avatar:raw.avatar||null,hasAvatar:raw.hasAvatar,missing:raw.missing,unavailable:raw.unavailable};
 }
 function self(raw,period){
  if(!periodOK(period)||!obj(raw)||raw.ok!==true||own(raw,'error')||raw.format!=='q34-avatar-self-v1')return fail('invalid_response');
  const a=avatar(raw);if(!a)return fail('invalid_response');
  return {state:a.unavailable?'partial':'ready',data:{period,...a,canEdit:false,promptAfterNews:a.missing,newsGate:'pending',productionReady:false}};
 }
 function roster(raw,period){
  if(!periodOK(period)||!obj(raw)||raw.ok!==true||own(raw,'error')||raw.format!=='q34-avatar-admin-list-v1'||!Array.isArray(raw.users)||raw.users.length>2000)return fail('invalid_response');
  const keys=new Set(),names=new Set(),users=[];
  for(const u of raw.users){if(!obj(u)||!keyOK(u.key)||!str(u.name)||!roles.includes(u.role)||keys.has(u.key)||names.has(norm(u.name)))return fail('invalid_response');keys.add(u.key);names.add(norm(u.name));users.push({key:u.key,name:u.name,role:u.role});}
  return {state:'ready',data:{period,users,scope:'global_active_roster',canEdit:false,productionReady:false}};
 }
 function admin(raw,period,expected){
  if(!keyOK(expected)||!obj(raw)||raw.ok!==true||own(raw,'error')||raw.format!=='q34-avatar-admin-get-v1'||raw.key!==expected)return fail('invalid_response');
  const a=avatar(raw);return a?{state:a.unavailable?'partial':'ready',data:{period,...a,canEdit:false,productionReady:false}}:fail('invalid_response');
 }
 function batch(raw,period,names){
  if(!Array.isArray(names)||names.length<1||names.length>24||new Set(names).size!==names.length||names.some(n=>!str(n)))return fail('invalid_request');
  if(!obj(raw)||raw.ok!==true||own(raw,'error')||raw.format!=='q34-avatar-rating-v1'||raw.period!==period||raw.provisional!==true||!Array.isArray(raw.avatars)||raw.avatars.length!==names.length)return fail('invalid_response');
  const seen=new Set(),keys=new Set(),avatars=[];
  for(const r of raw.avatars){const a=avatar(r);if(!a||!names.includes(r.name)||seen.has(r.name)||keys.has(a.key))return fail('invalid_response');seen.add(r.name);keys.add(a.key);avatars.push({name:r.name,...a});}
  return {state:'partial',data:{period,avatars,productionReady:false}};
 }

 function sellerPhotos(raw,expected,period,role,actor,selector){
  if(!obj(raw)||raw.ok!==true||own(raw,'error')||raw.format!=='q34-seller-rating-photos-v1'||raw.period!==period||raw.nomination!==selector||raw.provisional!==true||!Array.isArray(raw.avatars)||!expected)return fail('invalid_response');
  const rank=sellerRanking(raw.ranking,period,role,actor);
  if(!good(rank))return rank;
  if(JSON.stringify(rank.data)!==JSON.stringify(expected))return fail('conflict');
  const names=expected.nominations.find(x=>x.id===selector)?.rows.filter(x=>!x.me).map(x=>x.name);
  if(!names||names.length>24||raw.avatars.length!==names.length)return fail('invalid_response');
  const seen=new Set(),avatars=[];
  for(const a of raw.avatars){
   if(!obj(a)||!names.includes(a.name)||seen.has(a.name)||!['ready','missing','unavailable'].includes(a.state)||typeof a.avatar!=='string'||(a.state==='ready'?!jpeg(a.avatar):a.avatar!==''))return fail('invalid_response');
   seen.add(a.name);avatars.push({name:a.name,avatar:a.avatar||null,state:a.state});
  }
  return {state:'partial',data:{period,avatars,productionReady:false}};
 }

 function create(session,clearView){
  if(typeof session?.status!=='function'||typeof session.capture!=='function'||typeof session.matchesActor!=='function'||typeof session.discardScope!=='function'||typeof session.read!=='function'||typeof clearView!=='function')throw new TypeError('Session and synchronous cleanup required');
  let serial=0;
  async function load(period,kind,selector){
   const id=++serial;try{const c=clearView();if(c===false||c&&typeof c.then==='function')return fail('cleanup_failed');}catch(e){return fail('cleanup_failed');}
   const status=session.status(),role=status.roleTitle,tm=role==='ТМ'&&status.role==='manager';
   if(status.state!=='active')return fail('signed_out');if(!periodOK(period))return fail('invalid_request');if(!roles.includes(role)||status.role!==(['ТМ','РТТ','УТТ'].includes(role)?'manager':'seller')||kind!=='self'&&!(kind==='sellerRating'&&['СП','ПТТ'].includes(role))&&!tm)return fail('forbidden');
   const guard=session.capture(),live=()=>id===serial&&guard();
   async function read(a,params={}){if(!live())return fail('stale');let r;try{r=await session.read(a,params,'q34-rating-reader');}catch(e){return fail(live()?'unavailable':'stale');}if(id!==serial)return fail('stale');return !good(r)?safe(r):live()?r:fail('stale');}
   if(kind==='self'){const r=await read('q34_avatar_self_get');return good(r)&&live()?self(r.data,period):safe(r);}
   if(kind==='sellerRating'){
    if(!specs.some(x=>x[0]===selector))return fail('invalid_request');
    const r=await read('q34_seller_rating_get');if(!good(r))return r;
    const a=sellerRanking(r.data,period,role,session.matchesActor);
    if(a.state==='scope_changed')return fail(session.discardScope()?'scope_changed':'cleanup_failed');if(!good(a))return a;
    let photo=null,photoState='not_requested';
    if(a.data.nominations.some(n=>n.ownObserved)){
     const ar=await read('q34_avatar_self_get');
     if(ar.state==='unavailable')photoState='unavailable';
     else if(!good(ar))return ar;
     else{const av=self(ar.data,period);if(!good(av))return av;photo=av.data.avatar;photoState=av.data.unavailable?'unavailable':av.data.missing?'missing':'ready';}
    }
    let peers=[],peerStatus='not_requested';
    if(a.data.nominations.find(n=>n.id===selector).rows.some(x=>!x.me)){
     const pr=await read('q34_seller_rating_photos_get',{nomination:selector});
     if(pr.state==='unavailable')peerStatus='unavailable';
     else if(!good(pr))return pr;
     else{const projected=sellerPhotos(pr.data,a.data,period,role,session.matchesActor,selector);if(projected.state==='scope_changed')return fail(session.discardScope()?'scope_changed':'cleanup_failed');if(!good(projected))return projected;peers=projected.data.avatars;peerStatus='partial_observed';}
    }
    const final=await read('q34_seller_rating_get');if(!good(final))return final;
    const b=sellerRanking(final.data,period,role,session.matchesActor);if(b.state==='scope_changed')return fail(session.discardScope()?'scope_changed':'cleanup_failed');if(!good(b))return b;
    if(!live())return fail('stale');if(JSON.stringify(a.data)!==JSON.stringify(b.data))return fail('conflict');
    const byName=new Map(peers.map(x=>[x.name,x]));
    return {state:'partial',data:{...a.data,selected:selector,avatarStatus:peerStatus,nominations:a.data.nominations.map(n=>({...n,rows:n.rows.map(x=>({...x,avatar:x.me?photo:n.id===selector?byName.get(x.name)?.avatar??null:null,avatarState:x.me?photoState:n.id===selector?byName.get(x.name)?.state??peerStatus:'not_requested'}))}))}};
   }
   if(kind==='roster'){const r=await read('q34_avatar_admin_list');return good(r)&&live()?roster(r.data,period):safe(r);}
   if(kind==='admin'){
    if(!keyOK(selector))return fail('invalid_request');
    const before=await read('q34_avatar_admin_list');if(!good(before))return before;const a=roster(before.data,period);if(!good(a))return a;
    const target=a.data.users.find(u=>u.key===selector);if(!target)return fail('invalid_request');
    const r=await read('q34_avatar_admin_get',{key:selector});if(!good(r))return r;
    const after=await read('q34_avatar_admin_list');if(!good(after))return after;const b=roster(after.data,period);if(!good(b))return b;
    if(!live())return fail('stale');if(JSON.stringify(target)!==JSON.stringify(b.data.users.find(u=>u.key===selector)))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
    const out=admin(r.data,period,selector);return good(out)?{...out,data:{...out.data,target}}:out;
   }
   if(kind!=='rating'||!specs.some(x=>x[0]===selector))return fail('invalid_request');
   async function scope(){
    const r=await read('q34_data_get');if(!good(r))return r;const s=reports.tmScope(r.data,period);if(!good(s))return safe(s);
    if(!session.matchesActor(s.data.actor))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
    return {state:'ready',data:{...s.data,role:'ТМ'}};
   }
   const before=await scope();if(!good(before))return before;
   const rosterRaw=await read('q34_team_get');if(!good(rosterRaw))return rosterRaw;
   const team=operational.team(rosterRaw.data,before.data);if(!good(team))return safe(team);
   const names=team.data.rows.map(x=>x.name);
   const raw=await read('q34_rating_get');if(!good(raw))return raw;
   const rank=ranking(raw.data,period,names);if(!good(rank))return rank;
   // Load only visible leading rows, never all access records. Limit exact server batch to 24.
   const selected=rank.data.nominations.find(x=>x.id===selector),visible=selected.rows.slice(0,24).map(x=>x.name);
   let avatars=[],avatarStatus='not_requested';
   if(visible.length){
    const ar=await read('q34_avatar_rating_get',{names:visible});
    if(ar.state==='unavailable'){avatarStatus='unavailable';}
    else if(!good(ar))return ar;
    else{const a=batch(ar.data,period,visible);if(!good(a))return a;avatars=a.data.avatars;avatarStatus='partial_observed';}
   }
   const finalRaw=await read('q34_rating_get');if(!good(finalRaw))return finalRaw;
   const finalRank=ranking(finalRaw.data,period,names);if(!good(finalRank))return finalRank;
   const afterTeam=await read('q34_team_get');if(!good(afterTeam))return afterTeam;
   const after=await scope();if(!good(after))return after;
   if(!live())return fail('stale');
   const sig=x=>JSON.stringify([x.actor,x.salons.map(s=>[s.code,s.name,s.brand]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0)]);
   if(sig(before.data)!==sig(after.data))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
   const t=operational.team(afterTeam.data,after.data);if(!good(t))return safe(t);
   const people=x=>JSON.stringify(x.rows.map(r=>[r.name,r.code,r.role,r.hours,r.mainHours,r.salonCount]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));
   if(people(team.data)!==people(t.data))return fail(session.discardScope()?'scope_changed':'cleanup_failed');
   if(JSON.stringify(rank.data)!==JSON.stringify(finalRank.data))return fail('conflict');
   const byName=new Map(avatars.map(x=>[x.name,x]));
   return {state:'partial',data:{...rank.data,selected:selector,avatarStatus,nominations:rank.data.nominations.map(n=>({...n,rows:n.rows.map(r=>({...r,avatar:n.id===selector?byName.get(r.name)?.avatar??null:null,avatarState:n.id!==selector?'not_requested':byName.has(r.name)?byName.get(r.name).unavailable?'unavailable':byName.get(r.name).missing?'missing':'ready':avatarStatus==='unavailable'&&visible.includes(r.name)?'unavailable':'not_requested'}))}))}};
  }
  return Object.freeze({rating:(p,id='all')=>load(p,'rating',id),sellerRating:(p,id='all')=>load(p,'sellerRating',id),self:p=>load(p,'self'),roster:p=>load(p,'roster'),admin:(p,key)=>load(p,'admin',key),cancel:()=>{serial++;}});
 }
 return Object.freeze({ranking,sellerRanking,legacySellerAudit,sellerPhotos,self,roster,admin,batch,jpeg,create});
});

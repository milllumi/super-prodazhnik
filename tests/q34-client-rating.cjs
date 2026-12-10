'use strict';
const assert=require('node:assert/strict'),R=require('../q34-client-rating.js'),C=require('../q34-client-coordinator.js');
function exercise(R,check){
 const period='2026-12',spec=[['all','Общий','👑','Звезда команды','rub'],['smart','Телефоны','📱','Король смартфонов','rub'],['acc','Аксессуары','🎧','Волшебник комплекта','rub'],['screen','Защита экрана','🖥️','Повелитель экранов','count'],['serv','Услуги','🛠️','Золотые руки','rub'],['ins','Страховки','🛡️','Рыцарь защиты','rub'],['sim','Сим','📡','Человек-антенна','count']];
 const names=Array.from({length:7},(_,i)=>'Демо '+(i+1)),rows=names.map((name,i)=>({name,place:i+1,score:7-i}));
 const rating={ok:true,format:'q34-rating-v1',period,kind:'turnover',provisional:true,payrollConfirmed:false,sourceStatus:'partial_observed',asOf:'03.12.2026',rows:rows.map(r=>({name:r.name,place:r.place,turnover:r.score})),nominations:spec.map(([id,tab,icon,title,unit])=>({id,tab,icon,title,unit,sourceStatus:'partial_observed',rows,leaderCandidate:names[0],leaderConfirmed:false,tieUnresolved:false}))};
 let r=R.ranking(rating,period,names);check(r.state==='partial');check(r.data.nominations.length===7);check(r.data.nominations[0].rows[0].emphasis==='first');check(r.data.nominations[0].rows[4].emphasis==='top5');check(r.data.nominations[0].rows[5].emphasis==='normal');check(r.data.nominations[0].rows[0].avatarPosition==='left');check(r.data.leaderAwardsConfirmed===false);
 for(const patch of [{asOf:'31.02.2026'},{payrollConfirmed:true},{nominations:rating.nominations.slice(1)},{rows:rating.rows.slice(1)},{period:'2026-11'}])check(R.ranking({...rating,...patch},period,names).data===null);
 for(const patch of [{leaderConfirmed:true},{leaderCandidate:'Чужой'},{tieUnresolved:true},{tab:'wrong'},{rows:[{...rows[0],name:'Чужой'}]},{rows:[{...rows[0],place:2}]},{rows:[...rows].reverse()},{unit:'count'}])check(R.ranking({...rating,nominations:[{...rating.nominations[0],...patch},...rating.nominations.slice(1)]},period,names).data===null);
 const sim={...rating.nominations[6],sourceStatus:'unavailable',rows:[],leaderCandidate:null};check(R.ranking({...rating,nominations:[...rating.nominations.slice(0,6),sim]},period,names).data.nominations[6].sourceStatus==='unavailable');
 const tied=[rows[0],{...rows[1],place:1,score:7},...rows.slice(2)],tr={...rating,rows:tied.map(r=>({name:r.name,place:r.place,turnover:r.score})),nominations:rating.nominations.map(n=>({...n,rows:tied,leaderCandidate:null,tieUnresolved:true}))};r=R.ranking(tr,period,names);check(r.state==='partial');check(r.data.nominations[0].leaderCandidate===null);check(r.data.nominations[0].rows[1].emphasis==='first');check(r.data.nominations[0].tieUnresolved===true);
 const key='a'.repeat(32),missing={key,avatar:'',hasAvatar:false,missing:true,unavailable:false},self={...missing,ok:true,format:'q34-avatar-self-v1'};
 r=R.self(self,period);check(r.state==='ready');check(r.data.promptAfterNews===true);check(r.data.canEdit===false);
 for(const patch of [{key:'bad'},{avatar:'https://example.com/a.jpg'},{avatar:'PHN2Zz4='},{hasAvatar:true},{missing:false},{unavailable:true}])check(R.self({...self,...patch},period).data===null);
 check(R.self({...self,hasAvatar:true,missing:false,unavailable:true},period).state==='partial');
 const batch={ok:true,format:'q34-avatar-rating-v1',period,provisional:true,avatars:[{...missing,name:names[0]}]};check(R.batch(batch,period,[names[0]]).state==='partial');check(R.batch(batch,period,['Чужой']).data===null);check(R.batch(batch,period,[names[0],names[0]]).state==='invalid_request');
 const roster={ok:true,format:'q34-avatar-admin-list-v1',users:[{key,name:names[0],role:'СП'}]};check(R.roster(roster,period).data.scope==='global_active_roster');check(R.roster({...roster,users:[roster.users[0],{...roster.users[0],key:'b'.repeat(32)}]},period).data===null);
 check(R.admin({...self,format:'q34-avatar-admin-get-v1'},period,key).state==='ready');check(R.admin({...self,format:'q34-avatar-admin-get-v1'},period,'b'.repeat(32)).data===null);
 // A structural synthetic JPEG accepted by server-like parser; not a decoded photo.
 const bytes=[255,216,255,219,0,67,...Array(65).fill(0),255,196,0,19,...Array(17).fill(0),255,192,0,11,8,0,1,0,1,1,1,17,0,255,218,0,8,1,1,0,0,63,0,1,255,217];
 const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/',encode=a=>{let s='';for(let i=0;i<a.length;i+=3){const x=a[i],y=a[i+1]??0,z=a[i+2]??0;s+=abc[x>>2]+abc[(x&3)*16+(y>>4)]+(i+1<a.length?abc[(y&15)*4+(z>>6)]:'=')+(i+2<a.length?abc[z&63]:'=');}return s;};
 check(R.jpeg(encode(bytes)));check(!R.jpeg(encode([...bytes,0])));check(!R.jpeg(encode([255,216,255,224,0,2,...bytes.slice(2)])));check(!R.jpeg('A'.repeat(32772)));
 check(R.self({...self,avatar:encode(bytes),hasAvatar:true,missing:false},period).state==='ready');
 return {period,names,rating,missing,self,batch,roster,key};
}
let n=0;
// Seller projection accepts only the minimized, actor-bound response; never trusts peer avatar bytes.
(function(){
 const period='2026-12',name='Демо СП Тест',short='Демо СП',role='СП',actor=x=>x===name;
 const specs=[['all','Общий','👑','Звезда команды','rub'],['smart','Телефоны','📱','Король смартфонов','rub'],['acc','Аксессуары','🎧','Волшебник комплекта','rub'],['screen','Защита экрана','🖥️','Повелитель экранов','count'],['serv','Услуги','🛠️','Золотые руки','rub'],['ins','Страховки','🛡️','Рыцарь защиты','rub'],['sim','Сим','📡','Человек-антенна','count']];
 const rows=[{name:short,me:true,place:1,score:10},{name:'Демо Другой',me:false,place:2,score:5,avatar:'untrusted'}];
 const raw={ok:true,format:'q34-seller-rating-v1',period,asOf:'10.12.2026',profile:{name,role,manager:false},scope:'own_verified_territory',kind:'turnover',provisional:true,payrollConfirmed:false,sourceStatus:'partial_observed',nominations:specs.map(([id,tab,icon,title,unit])=>({id,tab,icon,title,unit,sourceStatus:'partial_observed',leaderConfirmed:false,tieUnresolved:false,totalObserved:2,shown:2,ownObserved:true,rows}))};
 const project=r=>R.sellerRanking(r,period,role,actor),eq=(a,b)=>{assert.deepEqual(a,b);n++;};
 const x=project(raw);eq(x.state,'partial');eq(x.data.nominations.length,7);eq(x.data.nominations[0].rows[0].emphasis,'first');eq(x.data.nominations[0].rows[1].avatar,null);eq(x.data.nominations[0].rows[0].me,true);
 for(const patch of [{scope:'global'},{payrollConfirmed:true},{asOf:'31.02.2026'},{nominations:raw.nominations.slice(1)},{profile:{...raw.profile,role:'ТМ'}}])eq(project({...raw,...patch}).data,null);
 eq(project({...raw,profile:{...raw.profile,name:'Другой'}}).state,'scope_changed');
 for(const patch of [{name:'Демо Другой Отчество'},{me:false},{place:2},{score:NaN}])eq(project({...raw,nominations:[{...raw.nominations[0],rows:[{...rows[0],...patch},rows[1]]},...raw.nominations.slice(1)]}).data,null);
 const many=Array.from({length:24},(_,i)=>({name:'Демо '+i,me:false,place:i+1,score:100-i}));many.push({name:short,me:true,place:28,score:50});
 const tail={...raw.nominations[0],rows:many,totalObserved:30,shown:25};eq(project({...raw,nominations:[tail,...raw.nominations.slice(1)]}).data.nominations[0].rows.at(-1).place,28);
 eq(project({...raw,nominations:[{...tail,rows:[...many.slice(0,-1),{...many.at(-1),me:false}]},...raw.nominations.slice(1)]}).data,null);
})();
const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
const {period,names,rating,missing,self,batch,roster,key}=exercise(R,b=>eq(b,true));
(async()=>{
 const shop={name:'Демо А',code:'001',brand:'блн'},token='12345678-1234-1234-1234-123456789abc',actor='Демо ТМ',login={ok:true,token,role:'manager',roleTitle:'ТМ',expires:'2026-12-10T18:00:00.000Z'};
 const scope={ok:true,format:'q34-data-v1',period,profile:{name:actor,role:'ТМ',manager:true},shops:[shop],incomplete:true,payrollConfirmed:false};
 const team={ok:true,format:'q34-team-v1',period,payrollConfirmed:false,rows:names.map(name=>({name,role:'СП',salon:shop.name,code:shop.code,hours:10,mainHours:10,salonCount:1,salesBonusEstimate:null,sourceStatus:'unconfirmed',payrollConfirmed:false}))};
 const photos={...batch,avatars:names.map((name,i)=>({...missing,name,key:String(i+1).repeat(32)}))};
 let calls=[],queue=[];
 const c=C.create(async b=>{calls.push(b);return queue.shift();},{now:()=>Date.parse('2026-12-10T12:00:00Z'),purge:()=>{},clearView:()=>{}});
 queue.push(login);await c.login(actor,'1234');calls.length=0;
 queue.push(scope,team,rating,photos,rating,team,scope);let r=await c.load('tmRating',period);eq(r.state,'partial');eq(r.data.nominations[0].rows[0].avatarState,'missing');eq(calls.map(x=>x.action),['q34_data_get','q34_team_get','q34_rating_get','q34_avatar_rating_get','q34_rating_get','q34_team_get','q34_data_get']);eq(calls[3].names,names);
 queue.push(scope,team,rating,{error:'feature_disabled'},rating,team,scope);r=await c.load('tmRating',period,{nomination:'smart'});eq(r.state,'partial');eq(r.data.avatarStatus,'unavailable');
 queue.push(self);eq((await c.load('avatarSelf',period)).data.promptAfterNews,true);
 queue.push(roster);eq((await c.load('avatarRoster',period)).data.users[0].name,names[0]);
 queue.push(roster,{...self,format:'q34-avatar-admin-get-v1'},roster);eq((await c.load('avatarAdmin',period,{key})).data.target.name,names[0]);
 calls.length=0;eq((await c.load('tmRating',period,{names:['Чужой']})).state,'invalid_request');eq(calls.length,0);
 queue.push({ok:true,allSessions:false});await c.logout();queue.push({...login,role:'seller',roleTitle:'СП'});await c.login(names[0],'1234');calls.length=0;
 eq((await c.load('tmRating',period)).state,'forbidden');eq((await c.load('avatarRoster',period)).state,'forbidden');eq(calls.length,0);queue.push(self);eq((await c.load('avatarSelf',period)).state,'ready');
 const ownRank={ok:true,format:'q34-seller-rating-v1',period,asOf:rating.asOf,profile:{name:names[0],role:'СП',manager:false},scope:'own_verified_territory',kind:'turnover',provisional:true,payrollConfirmed:false,sourceStatus:'partial_observed',nominations:rating.nominations.map(x=>({id:x.id,tab:x.tab,icon:x.icon,title:x.title,unit:x.unit,sourceStatus:x.sourceStatus,leaderConfirmed:false,tieUnresolved:x.tieUnresolved,totalObserved:x.rows.length,shown:x.rows.length,ownObserved:true,rows:x.rows.map(y=>({name:y.name,me:y.name===names[0],place:y.place,score:y.score}))}))};
 const photoBatch=id=>({ok:true,format:'q34-seller-rating-photos-v1',period,nomination:id,ranking:ownRank,provisional:true,avatars:ownRank.nominations.find(n=>n.id===id).rows.filter(x=>!x.me).map(x=>({name:x.name,state:'missing',avatar:''}))});
 calls.length=0;queue.push(ownRank,self,photoBatch('sim'),ownRank);r=await c.load('sellerRating',period,{nomination:'sim'});eq(r.state,'partial');eq(r.data.selected,'sim');eq(r.data.nominations[0].rows[0].me,true);eq(r.data.nominations[0].rows[1].avatar,null);eq(calls.map(x=>x.action),['q34_seller_rating_get','q34_avatar_self_get','q34_seller_rating_photos_get','q34_seller_rating_get']);
 calls.length=0;eq((await c.load('sellerRating',period,{names:['Чужой']})).state,'invalid_request');eq(calls.length,0);
 queue.push(ownRank,self,photoBatch('all'),{...ownRank,asOf:'09.12.2026'});eq((await c.load('sellerRating',period)).state,'conflict');
 const expected=R.sellerRanking(ownRank,period,'СП',x=>x===names[0]).data,pr=photoBatch('all');
 const project=x=>R.sellerPhotos(x,expected,period,'СП',a=>a===names[0],'all');
 eq(project(pr).state,'partial');eq(project(pr).data.avatars.length,names.length-1);
 eq(project({...pr,nomination:'sim'}).state,'invalid_response');
 eq(project({...pr,ranking:{...ownRank,asOf:'09.12.2026'}}).state,'conflict');
 eq(project({...pr,avatars:[{...pr.avatars[0],name:names[0]},...pr.avatars.slice(1)]}).state,'invalid_response');
 eq(project({...pr,avatars:[{...pr.avatars[0],state:'ready',avatar:'https://example.com/image.jpg'},...pr.avatars.slice(1)]}).state,'invalid_response');
 eq(project({...pr,avatars:[{...pr.avatars[0],state:'missing',avatar:'bad'},...pr.avatars.slice(1)]}).state,'invalid_response');
 queue.push(ownRank,self,{error:'feature_disabled'},ownRank);r=await c.load('sellerRating',period);eq(r.state,'partial');eq(r.data.avatarStatus,'unavailable');
 for(const roleTitle of ['СП','ПТТ','НОВИЧОК','ТМ','РТТ','УТТ']){const cat=C.catalog({state:'active',roleTitle,role:['ТМ','РТТ','УТТ'].includes(roleTitle)?'manager':'seller'},true);eq(cat.reports.some(x=>x.id==='sellerRating'),['СП','ПТТ'].includes(roleTitle));}
 console.log('PASS '+n+' Q34 client rating/avatar assertions');
})().catch(e=>{console.error(e);process.exitCode=1;});

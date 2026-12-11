'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const src=fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),c=vm.createContext({});vm.runInContext(src,c);
let n=0;const eq=(a,b)=>{assert.equal(a,b);n++;};
const user=(name,roleTitle,manager,row=2)=>({name,key:c.norm_(name),roleTitle,manager,row,reset:false});
const tm=user('Тестов Иван','ТМ',true),sp=user('Сотрудник Один','СП',false),nov=user('Сотрудник Два','НОВИЧОК',false);
let current=sp,access=[tm,sp,nov],mode='',auth=0,reads=0,flag='1',guest='1',secret='fixture-avatar-secret-at-least-32-chars',pointer='file-id-private-test';
const token='12345678-1234-1234-1234-123456789abc';
c.sessionUser_=(_ss,t,ctx)=>{auth++;if(t!==token||mode==='logout'&&auth===3)return null;ctx.access=access;if(mode==='role'&&auth===2){ctx.access=[tm,{...sp,roleTitle:'ПТТ'},nov];return ctx.access[1];}if(mode==='disable'&&auth===3)flag='0';return current;};
c.ss_=()=>({});
c.Utilities={Charset:{UTF_8:'UTF-8'},computeHmacSha256Signature:(value,key)=>[...crypto.createHmac('sha256',key).update(value).digest()]};
const props={getProperty:k=>k==='Q34_GUEST_ENABLED'?guest:k==='Q34_SYSTEM_ENABLED'?flag:k==='avatar:v1:secret'?secret:k.startsWith('avatar:v1:file:')?pointer:null};
c.PropertiesService={getScriptProperties:()=>props};
c.avatarStatus_=(_props,key)=>{reads++;return {key,avatar:pointer?(mode==='changed'&&reads===2?'new-photo':'fixture-photo'):'',hasAvatar:!!pointer,missing:!pointer,unavailable:false};};
eq(c.q34SystemActor_({},token).user.key,sp.key);eq(c.q34SystemActor_({},'wrong').error,'auth');
access=[tm,sp,sp];eq(c.q34SystemActor_({},token).error,'forbidden');access=[tm,sp,nov];
current={...sp,reset:true};access=[tm,current,nov];eq(c.q34SystemActor_({},token).error,'forbidden');current=nov;access=[tm,sp,nov];eq(c.q34SystemActor_({},token).user.roleTitle,'НОВИЧОК');
current=sp;const req={action:'q34_avatar_self_get',token},route=(m='',r=req)=>{mode=m;auth=reads=0;return c.q34AvatarSelfRoute_(r);};
let a=route();eq(a.ok,true);eq(a.hasAvatar,true);eq(a.avatar,'fixture-photo');eq(a.key,crypto.createHmac('sha256',secret).update('super-prodazhnik-avatar-v1:'+sp.key).digest('hex').slice(0,32));eq(JSON.stringify(a).includes(pointer),false);eq(auth,3);eq(reads,2);
eq(route('',{...req,key:tm.key}).error,'bad_request');eq(auth,0);eq(route('role').error,'scope_changed');eq(route('changed').error,'source_changed');eq(route('logout').error,'auth');eq(route('disable').error,'feature_disabled');flag='1';
pointer=null;a=route();eq(a.ok,true);eq(a.missing,true);eq(a.hasAvatar,false);eq(a.avatar,'');
pointer='file-id-private-test';flag='0';eq(route().error,'feature_disabled');eq(auth,0);flag='1';guest='0';eq(route().error,'feature_disabled');guest='1';
const saved=secret;secret='';eq(route().error,'source_unavailable');eq(auth,0);secret=saved;
eq(src.includes("req.action === 'q34_avatar_self_get'"),true);
for(const action of ['avatar_self','avatar_admin','avatar_admin_get','avatar_list','avatar_set','avatar_delete','links_get','links_set','auth_log','tariffs_get','tariffs_set']){guest='0';eq(c.q34LegacyReportBlocked_(action),false);guest='1';eq(c.q34LegacyReportBlocked_(action),true);}
eq(c.q34LegacyReportBlocked_('q34_avatar_self_get'),false);

let admin='1',write='1',roster=[tm,sp,nov],store=new Map(),created=0,trashed=0,cleaned=0,locked=0,released=0,failPrivate=false,failWrite=false,cleanupOK=true;
const props2={getProperty:k=>k==='Q34_GUEST_ENABLED'?guest:k==='Q34_SYSTEM_ENABLED'?flag:k==='Q34_AVATAR_ADMIN_ENABLED'?admin:k==='Q34_AVATAR_WRITE_ENABLED'?write:k==='avatar:v1:secret'?secret:store.get(k)??null,
 setProperty:(k,v)=>{if(failWrite)throw Error('uncertain');store.set(k,v);},deleteProperty:k=>store.delete(k)};
c.PropertiesService={getScriptProperties:()=>props2};
c.readAccessRaw_=()=>roster;
c.sessionUser_=(_ss,t,ctx)=>{auth++;if(t!==token||mode==='logout'&&auth===3)return null;ctx.access=roster;if(mode==='target'&&auth===3)roster=[tm,nov];if(mode==='disable'&&auth===3)write='0';return current;};
c.avatarStatus_=(_p,k)=>{const ptr=props2.getProperty('avatar:v1:file:'+k);return {key:k,avatar:ptr?'fixture-photo':'',hasAvatar:!!ptr,missing:!ptr,unavailable:false};};
c.avatarDecode_=v=>v==='valid'?[1,2,3]:null;
c.Utilities.getUuid=()=> '12345678-1234-1234-1234-123456789abc';c.Utilities.newBlob=()=>({});
c.DriveApp={createFile:()=>{created++;const id='private-fixture-'+created;return {getId:()=>id,setTrashed:()=>{trashed++;}};}};
c.avatarPrivateFile_=()=>!failPrivate;c.avatarTrashManaged_=()=>{cleaned++;return cleanupOK;};
c.LockService={getScriptLock:()=>({tryLock:()=>{locked++;return mode!=='busy'},releaseLock:()=>{released++;}})};
current=tm;mode='';auth=0;flag=guest='1';const spKey=c.q34AvatarKeyRead_(secret,sp.key),tmKey=c.q34AvatarKeyRead_(secret,tm.key);
eq(c.q34AvatarAdminRoster_({},secret).length,3);roster=[tm,sp,sp];eq(c.q34AvatarAdminRoster_({},secret),null);roster=[tm,sp,{...nov,reset:true}];eq(c.q34AvatarAdminRoster_({},secret).length,2);roster=[tm,sp,nov];
const ar={action:'q34_avatar_admin_list',token};const aget={action:'q34_avatar_admin_get',token,key:spKey};
const ad=(r=ar)=>{auth=0;mode='';return c.q34AvatarAdminRoute_(r);};
eq(ad().ok,true);eq(ad().users.length,3);eq(ad().users.some(x=>x.account!==undefined),false);eq(ad(aget).key,spKey);eq(ad(aget).missing,true);current=sp;eq(ad().error,'forbidden');eq(ad(aget).error,'forbidden');current=tm;admin='0';eq(ad().error,'feature_disabled');admin='1';
const set={action:'q34_avatar_set',token,avatar:'valid'},del={action:'q34_avatar_delete',token};
const wr=(r=set,m='')=>{mode=m;auth=created=trashed=cleaned=locked=released=0;return c.q34AvatarWriteRoute_(r);};
current=sp;let w=wr();eq(w.ok,true);eq(w.own,true);eq(w.key,spKey);eq(auth,3);eq(locked,1);eq(released,1);eq(created,1);eq(JSON.stringify(w).includes('private-fixture'),false);
eq(wr({...set,key:tmKey}).error,'forbidden');eq(created,0);
eq(wr({...set,avatar:'bad'}).error,'bad_image');eq(locked,0);
eq(wr(set,'busy').error,'busy');eq(created,0);eq(released,0);
eq(wr(set,'logout').error,'auth');eq(created,1);eq(trashed,1);eq(released,1);
eq(wr(set,'disable').error,'feature_disabled');eq(trashed,1);write='1';
failPrivate=true;eq(wr().error,'storage');eq(trashed,1);failPrivate=false;
failWrite=true;eq(wr().error,'write_unconfirmed');eq(trashed,0);failWrite=false;
eq(wr(del).ok,true);eq(store.has('avatar:v1:file:'+spKey),false);eq(cleaned,1);
current=tm;eq(wr({...set,key:spKey}).own,false);eq(store.has('avatar:v1:file:'+spKey),true);
cleanupOK=false;eq(wr({...del,key:spKey}).cleanupPending,true);cleanupOK=true;
admin='0';eq(wr({...set,key:spKey}).error,'feature_disabled');eq(created,0);eq(wr().ok,true);admin='1';
eq(wr({...set,key:spKey},'target').error,'scope_changed');eq(trashed,1);roster=[tm,sp,nov];
write='0';eq(wr().error,'feature_disabled');eq(locked,0);write='1';
eq(wr({...set,account:sp.key}).error,'bad_request');


let ratingFlag='1',ratingCalls=0,ratingMode='',ratingRoster=[tm,sp,nov];
const rating={format:'q34-rating-v1',period:'2026-12',sourceStatus:'partial_observed',nominations:['all','smart','acc','screen','serv','ins','sim'].map(id=>({id,rows:id==='all'?[{name:sp.name,place:1,score:100}]:id==='sim'?[{name:nov.name,place:1,score:3}]:[]}))};
const selection=(names=[sp.name],r=rating,access=ratingRoster)=>c.q34RatingAvatarSelection_(r,access,names,secret);
eq(selection().rows[0].key,spKey);eq(selection([sp.name,nov.name]).rows.length,2);eq(selection([tm.name]).error,'forbidden');eq(selection(['Не в рейтинге']).error,'forbidden');eq(selection([sp.name.toLowerCase()]).error,'forbidden');eq(selection([sp.name],rating,[tm,sp,sp,nov]).error,'forbidden');eq(selection([sp.name],rating,[tm,{...sp,reset:true},nov]).error,'forbidden');eq(selection([sp.name],{...rating,sourceStatus:'unavailable'}),null);eq(selection([sp.name],{...rating,nominations:rating.nominations.slice(1)}),null);
roster=ratingRoster;current=tm;mode='';store.set('avatar:v1:file:'+spKey,'private-rating-fixture');
c.PropertiesService={getScriptProperties:()=>({...props2,getProperty:k=>k==='Q34_AVATAR_RATING_ENABLED'?ratingFlag:props2.getProperty(k)})};
c.dataRouteFixture=rating;
c.q34DataRoute_=()=>{ratingCalls++;if(ratingMode==='rating'&&ratingCalls===2)return {...rating,asOf:'changed'};if(ratingMode==='error')return {error:'scope_unavailable'};if(ratingMode==='disable'&&ratingCalls===2)ratingFlag='0';return rating;};
const rq={action:'q34_avatar_rating_get',token,names:[sp.name,nov.name]};
const rr=(m='',r=rq)=>{ratingMode=m;ratingCalls=auth=0;mode='';return c.q34RatingAvatarRoute_(r);};
let av=rr();eq(av.ok,true);eq(av.avatars.length,2);eq(av.avatars[0].avatar,'fixture-photo');eq(av.avatars[1].missing,true);eq(JSON.stringify(av).includes('private-rating-fixture'),false);eq(auth,3);eq(ratingCalls,2);
eq(rr('',{...rq,names:[tm.name]}).error,'forbidden');eq(rr('',{...rq,names:[sp.name,sp.name]}).error,'bad_request');eq(rr('',{...rq,names:[]}).error,'bad_request');eq(rr('',{...rq,names:Array.from({length:25},(_,i)=>'Тест '+i)}).error,'bad_request');eq(rr('',{...rq,owner:tm.key}).error,'bad_request');
eq(rr('rating').error,'source_changed');eq(rr('error').error,'scope_unavailable');eq(rr('disable').error,'feature_disabled');ratingFlag='1';current=sp;eq(rr().error,'forbidden');eq(ratingCalls,0);current=tm;ratingFlag='0';eq(rr().error,'feature_disabled');eq(auth,0);ratingFlag='1';


const sourceIds={DATA:'fixture_data_source_id_123456789',SYSTEM:'fixture_system_source_id_123456789',BONUS:'fixture_bonus_source_id_123456789',KPI:'fixture_kpi_source_id_123456789'},prevId='fixture_previous_source_id_123456789';
const sourceCfg={version:1,environment:'audit',period:'2026-12',sources:sourceIds},rawCfg=JSON.stringify(sourceCfg);
const url=id=>'https://docs.google.com/spreadsheets/d/'+id+'/edit?gid=0#gid=0';
eq(c.q34SourceId_(sourceIds.KPI),sourceIds.KPI);eq(c.q34SourceId_(url(sourceIds.KPI)),sourceIds.KPI);eq(c.q34SourceId_('https://docs.google.com/spreadsheets/d/'+sourceIds.KPI+'/edit?usp=drivesdk'),sourceIds.KPI);
for(const value of ['https://evil.example/d/'+sourceIds.KPI,'https://docs.google.com.evil.example/spreadsheets/d/'+sourceIds.KPI,'http://docs.google.com/spreadsheets/d/'+sourceIds.KPI,'https://docs.google.com/spreadsheets/d/'+sourceIds.KPI+'/edit?redirect=x','https://docs.google.com/spreadsheets/d/'+sourceIds.KPI+'/export',' '+sourceIds.KPI,'=HYPERLINK("'+url(sourceIds.KPI)+'")','short',null])eq(c.q34SourceId_(value),null);
const linkGrid=[['Kpi ОСС текущий месяц',url(sourceIds.KPI)],['Kpi ОСС прошлый месяц',url(prevId)]];
eq(c.q34KpiLinkStrict_(linkGrid,'kpi осс текущий месяц'),sourceIds.KPI);eq(c.q34KpiLinkStrict_([...linkGrid,[' KPI ОСС текущий месяц ',url(sourceIds.KPI)]],'kpi осс текущий месяц'),null);eq(c.q34KpiLinkStrict_([linkGrid[1]],'kpi осс текущий месяц'),null);
eq(c.q34SourceRegistryParse_(rawCfg).sources.SYSTEM,sourceIds.SYSTEM);
for(const bad of [{...sourceCfg,environment:'production'},{...sourceCfg,period:'2026-13'},{...sourceCfg,version:2},{...sourceCfg,write:true},{...sourceCfg,sources:{...sourceIds,DATA:sourceIds.SYSTEM}},{...sourceCfg,sources:{...sourceIds,KPI:url(sourceIds.KPI)}},{...sourceCfg,sources:{...sourceIds,SYSTEM:'1F9giGlGwB2laFTTx4t9rwk1ZJc_Tmkv4IstY715HpSY'}},{...sourceCfg,sources:{...sourceIds,OTHER:prevId}}])eq(c.q34SourceRegistryParse_(JSON.stringify(bad)),null);
eq(c.q34SourceRegistryParse_('bad JSON'),null);
let registryFlag='1',registryRaw=rawCfg,registryLinks=linkGrid,registryReads=0,registryMode='',registrySheetCount=1;
const linkSheet={getName:()=> 'Ссылки',getLastRow:()=>registryLinks.length,getLastColumn:()=>2,getSheetId:()=>11,getRange:()=>({getDisplayValues:()=>{registryReads++;return registryMode==='change'&&registryReads===2?[...registryLinks,['Other','changed']]:registryLinks;}})};
const registryBook={getSheets:()=>Array.from({length:registrySheetCount},()=>linkSheet)};
c.ss_=()=>registryBook;
c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_SOURCE_REGISTRY_ENABLED'?registryFlag:k==='Q34_SOURCE_REGISTRY_JSON'?registryRaw:props2.getProperty(k)})};
current=tm;roster=[tm,sp,nov];mode='';
const srq={action:'q34_source_registry_get',token},sr=(m='',r=srq)=>{registryMode=m;registryReads=auth=0;mode='';return c.q34SourceRegistryRoute_(r);};
let reg=sr();eq(reg.ok,true);eq(reg.state,'configured_candidate');eq(reg.slots.length,4);eq(reg.slots.every(x=>x.configured&&!x.connectionVerified&&!x.writeAllowed),true);eq(reg.slots.find(x=>x.name==='SYSTEM').period,null);eq(reg.legacyKpi.current,'valid_unique_link');eq(reg.legacyKpi.matchesCandidate,true);eq(reg.legacyKpi.distinct,true);eq(reg.activeSourceChanged,false);eq(JSON.stringify(reg).includes(sourceIds.KPI),false);eq(auth,3);eq(registryReads,2);
registryRaw=null;eq(sr().state,'unconfigured');registryRaw='bad';eq(sr().state,'invalid');registryRaw=rawCfg;
registryLinks=[...linkGrid,linkGrid[0]];eq(sr().legacyKpi.current,'invalid_or_missing');registryLinks=linkGrid;
eq(sr('change').error,'source_changed');registrySheetCount=2;eq(sr().error,'source_unavailable');registrySheetCount=1;
current=sp;eq(sr().error,'forbidden');eq(registryReads,0);current=tm;registryFlag='0';eq(sr().error,'feature_disabled');eq(auth,0);registryFlag='1';
eq(sr('',{...srq,spreadsheetId:sourceIds.DATA}).error,'bad_request');eq(sr('',{...srq,period:'2027-01'}).error,'bad_request');


const logHead=['Время','Сотрудник','Роль','Событие'],logNow=Date.parse('2026-12-10T12:00:00Z'),dt=v=>vm.runInContext('new Date('+JSON.stringify(v)+')',c);
const logCtx={period:'2026-12',roster:[{key:tm.key,name:tm.name,role:tm.roleTitle},{key:sp.key,name:sp.name,role:sp.roleTitle}]};
const lr=(person,event,date='2026-12-10T09:00:00Z',role=person.roleTitle)=>[dt(date),person.name,role,event];
const logs=[lr(sp,'вход'),lr(tm,'визит','2026-12-10T11:00:00Z'),lr(nov,'вход'),lr(sp,'ошибка PIN'),lr(sp,'PIN задан'),lr(sp,'вход','2026-11-30T20:59:59Z'),lr(sp,'визит','2026-11-30T21:00:00Z'),lr(sp,'вход','2026-12-10T13:00:00Z'),lr(sp,'вход','2026-12-10T08:00:00Z','ПТТ'),[dt('2026-12-10T08:00:00Z'),sp.name.toLowerCase(),'СП','вход'],['invalid',sp.name,'СП','визит']];
const project=(g=logs,h=logHead,p=1,t=logNow,x=logCtx)=>c.q34AuthLogProject_(x,h,g,t,p,false);
let la=project();eq(la.total,3);eq(la.rows[0].event,'visit');eq(la.rows[0].name,tm.name);eq(la.rows[1].event,'login');eq(la.rows[2].at,'2026-11-30T21:00:00.000Z');eq(la.historicalMembershipVerified,false);eq(la.incomplete,true);eq(la.sourceIssues,true);eq(JSON.stringify(la).includes(nov.name),false);eq(JSON.stringify(la).includes('PIN'),false);
eq(project([],logHead).total,0);eq(project(logs,['wrong',...logHead.slice(1)]),null);eq(project(logs,logHead,0),null);eq(project(logs,logHead,81),null);eq(project(logs,logHead,1,Date.parse('2027-01-02T00:00:00Z')),null);
eq(project(logs,logHead,1,logNow,{...logCtx,roster:[...logCtx.roster,logCtx.roster[0]]}),null);
const many=Array.from({length:51},()=>lr(sp,'вход'));eq(project(many).rows.length,50);eq(project(many).pages,2);eq(project(many,logHead,2).rows.length,1);
const rt=user('Руководитель Один','РТТ',true),foreignRt=user('Другой Руководитель','УТТ',true),otherSp=user('Чужой Сотрудник','ПТТ',false);
const area={owner:tm.key,shops:[{key:'салон а',name:'Салон А',code:'001',brand:'т2'}]};
const territory={user:tm,period:'2026-12',index:{valid:true,shops:[{...area.shops[0],owner:tm.key}]},access:[tm,sp,rt,foreignRt,otherSp]};
const originalTeam=c.q34TeamRoster_,originalAssigned=c.rutAssignedSalons_;
c.q34TeamRoster_=()=>[{key:sp.key,name:sp.name,role:'СП',code:'001'},{key:otherSp.key,name:otherSp.name,role:'ПТТ',code:'002'}];
c.rutAssignedSalons_=u=>({valid:true,salons:[{name:u.key===rt.key?'Салон А':'Салон Б',code:u.key===rt.key?'001':'002',brand:'т2'}]});
let rosterLog=c.q34AuthLogRoster_(territory,[],[['x']]);eq(rosterLog.length,3);eq(rosterLog.some(x=>x.key===rt.key),true);eq(rosterLog.some(x=>x.key===foreignRt.key),false);eq(rosterLog.some(x=>x.key===otherSp.key),false);
eq(c.q34AuthLogRoster_({...territory,access:territory.access.map(u=>u.key===sp.key?{...u,reset:true}:u)},[],[['x']]).length,2);
eq(c.q34AuthLogRoster_({...territory,access:[...territory.access,sp]},[],[['x']]).length,2);
eq(c.q34AuthLogRoster_({...territory,user:{...tm,reset:true}},[],[['x']]),null);
c.q34TeamRoster_=originalTeam;c.rutAssignedSalons_=originalAssigned;
let logFlag='1',logMode='',logReads=0,logScopes=0;
c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_AUTH_ACTIVITY_ENABLED'?logFlag:props2.getProperty(k)})};
c.q34AuthLogScope_=()=>{logScopes++;if(logMode==='logout'&&logScopes===3)return {error:'auth'};if(logMode==='disable'&&logScopes===3)logFlag='0';if(logMode==='forbidden')return {error:'forbidden'};return {...logCtx,signature:logMode==='scope'&&logScopes===2?'changed':'scope'};};
c.q34AuthLogRead_=()=>{logReads++;return {out:la,signature:logMode==='source'&&logReads===2?'changed':'source'};};
const lreq={action:'q34_auth_activity_get',token},lroute=(m='',r=lreq)=>{logMode=m;logReads=logScopes=0;return c.q34AuthLogRoute_(r);};
eq(lroute().ok,true);eq(logScopes,3);eq(logReads,2);eq(lroute('scope').error,'scope_changed');eq(lroute('source').error,'source_changed');eq(lroute('logout').error,'auth');eq(lroute('disable').error,'feature_disabled');logFlag='1';
eq(lroute('forbidden').error,'forbidden');eq(logReads,0);eq(lroute('',{...lreq,owner:tm.key}).error,'bad_request');eq(lroute('',{...lreq,page:81}).error,'bad_request');logFlag='0';eq(lroute().error,'feature_disabled');eq(logScopes,0);logFlag='1';



let rosterFlag='1',rosterMode='',rosterReads=0;
c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_MANAGER_ROSTER_ENABLED'?rosterFlag:k==='Q34_AUTH_ACTIVITY_ENABLED'?logFlag:props2.getProperty(k)})};
const managerCtx={period:'2026-12',signature:'scope',roster:[{key:tm.key,name:tm.name,role:'ТМ'},{key:rt.key,name:rt.name,role:'РТТ'},{key:sp.key,name:sp.name,role:'СП'}]};
c.q34AuthLogScope_=()=>{rosterReads++;if(rosterMode==='forbidden')return {error:'forbidden'};if(rosterMode==='logout'&&rosterReads===2)return {error:'auth'};if(rosterMode==='disable'&&rosterReads===2)rosterFlag='0';return {...managerCtx,signature:rosterMode==='drift'&&rosterReads===2?'changed':'scope',roster:rosterMode==='changed'&&rosterReads===2?managerCtx.roster.slice(0,1):managerCtx.roster}};
const mrreq={action:'q34_manager_roster_get',token},mrroute=(m='',r=mrreq)=>{rosterMode=m;rosterReads=0;return c.q34ManagerRosterRoute_(r);};
let mr=mrroute();eq(mr.ok,true);eq(mr.actor,tm.name);eq(mr.people.length,1);eq(mr.people[0].name,rt.name);eq(mr.people[0].role,'РТТ');eq(mr.rosterCompletenessConfirmed,false);eq(rosterReads,2);eq(JSON.stringify(mr).includes(sp.name),false);eq(JSON.stringify(mr).includes('signature'),false);
eq(mrroute('drift').error,'scope_changed');eq(mrroute('changed').error,'scope_changed');eq(mrroute('logout').error,'auth');eq(mrroute('disable').error,'feature_disabled');rosterFlag='1';eq(mrroute('forbidden').error,'forbidden');eq(rosterReads,1);
eq(mrroute('',{...mrreq,actor:tm.name}).error,'bad_request');eq(rosterReads,0);rosterFlag='0';eq(mrroute().error,'feature_disabled');eq(rosterReads,0);rosterFlag='1';
eq(c.q34ManagerRosterProject_({...managerCtx,roster:[...managerCtx.roster,managerCtx.roster[1]]}),null);eq(c.q34ManagerRosterProject_({...managerCtx,roster:managerCtx.roster.slice(1)}),null);
eq(c.q34ManagerRosterProject_({...managerCtx,roster:[...managerCtx.roster,{key:foreignRt.key,name:foreignRt.name,role:'ТМ'}]}),null);
eq(c.q34SessionRouteAllowed_('q34_manager_roster_get'),true);eq(src.includes("req.action === 'q34_manager_roster_get'"),true);


const dqheader=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
const dqctx={user:tm,owner:tm,period:'2026-12',shops:[{...area.shops[0],owner:tm.key}],access:[tm,sp,rt,foreignRt,otherSp],signature:'dq-scope'};
const dqrow=(owner=tm.name,shop='Салон А',day='10.12.2026',employee='',check='0007')=>['Группа','Товар','',owner,shop,employee,check,day,'',1,0];
const dqrows=[dqrow(),dqrow('Чужой ТМ'),dqrow(tm.name,'Чужой салон'),dqrow(tm.name,''),dqrow(tm.name,'Салон А','30.11.2026'),dqrow(tm.name,'Салон А',''),dqrow(tm.name,'Салон А','11.12.2026'),dqrow(tm.name,'Салон А','10.12.2026',sp.name,'')];
const originalDate=c.receiptQualityDate_;c.receiptQualityDate_=x=>typeof x==='string'&&/^\d\d\.\d\d\.\d{4}$/.test(x)?x.split('.').reverse().join('-'):'';
const dqproject=(rows=dqrows,ctx=dqctx,filter='all',page=1)=>c.q34DiscrepancyProject_(ctx,dqheader,rows,'2026-12-10','Europe/Moscow','2026-12-10T12:00:00Z',filter,page,false);
let dq=dqproject();eq(dq.admitted.length,2);eq(dq.report.rawCount,2);eq(dq.report.knownIssues,1);eq(dq.report.unknownIssues,1);eq(dq.report.rows[0].row,9);eq(dq.report.rows[1].row,2);eq(dq.report.history.length,0);eq(dq.report.importStatus,null);eq(dq.report.sourceComplete,false);eq(JSON.stringify(dq.report).includes('Чужой'),false);eq(dqproject(dqrows,dqctx,'employee_missing').report.matched,1);eq(dqproject(dqrows,dqctx,'check_missing',5).report.page,1);eq(dqproject(dqrows,{...dqctx,shops:[...dqctx.shops,...dqctx.shops]}),null);
const foreignTm=user('Тестов Пётр','ТМ',true);eq(dqproject([dqrow('Тестов')],{...dqctx,access:[...dqctx.access,foreignTm]}).report.rawCount,0);
c.receiptQualityDate_=originalDate;
let dqFlag='1',dqMode='',dqReads=0,dqScopes=0;
c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_DISCREPANCY_ENABLED'?dqFlag:k==='Q34_RECEIPT_ENABLED'?'1':props2.getProperty(k)})};
const originalDQScope=c.q34DiscrepancyScope_,originalDQRead=c.q34DiscrepancyRead_,originalSs=c.ss_,originalFormat=c.Utilities.formatDate;
c.ss_=()=>({getSpreadsheetTimeZone:()=> 'Europe/Moscow'});c.Utilities.formatDate=()=> '2026-12-10';
c.q34DiscrepancyScope_=()=>{dqScopes++;if(dqMode==='logout'&&dqScopes===3)return {error:'auth'};if(dqMode==='forbidden')return {error:'forbidden'};if(dqMode==='disable'&&dqScopes===3)dqFlag='0';return {...dqctx,signature:dqMode==='scope'&&dqScopes===2?'changed':dqctx.signature};};
c.q34DiscrepancyRead_=()=>{dqReads++;return {report:dq.report,signature:dqMode==='source'&&dqReads===2?'changed':'source'}};
const dqreq={action:'q34_discrepancy_get',token,filter:'all',page:1},dqroute=(m='',r=dqreq)=>{dqMode=m;dqReads=dqScopes=0;return c.q34DiscrepancyRoute_(r);};
eq(dqroute().ok,true);eq(dqScopes,3);eq(dqReads,2);eq(dqroute('scope').error,'scope_changed');eq(dqroute('source').error,'source_changed');eq(dqroute('logout').error,'auth');eq(dqroute('forbidden').error,'forbidden');eq(dqReads,0);eq(dqroute('disable').error,'feature_disabled');dqFlag='1';eq(dqroute('',{...dqreq,partition:'foreign'}).error,'bad_request');eq(dqScopes,0);dqFlag='0';eq(dqroute().error,'feature_disabled');eq(dqScopes,0);dqFlag='1';
c.q34DiscrepancyScope_=originalDQScope;c.q34DiscrepancyRead_=originalDQRead;c.ss_=originalSs;c.Utilities.formatDate=originalFormat;
eq(c.q34SessionRouteAllowed_('q34_discrepancy_get'),true);

const th=['Тарифы','Группа','Группа для абонемента'],rh=['','Стандарт','Дота1','Дота2','Коэфф сезонности'];
const ratesFixture=[rh,['Экономический блок','','','','0,9'],['Тестовые услуги','0%','12,5%','20%',''],['Операторский блок','','','',''],['Тестовый тариф','40','50','60',''],['Тестовое исключение','-40','-50','-60',''],['Повтор','1','2','3',''],['Повтор','3','4','5',''],['Ошибка','#N/A','5','7','']];
const tariffsFixture=[th,['Тариф А','Тестовый тариф',''],['Тариф Б','Тестовые услуги',''],['Тариф В','Неизвестный',''],['Тариф Г','Повтор',''],['Тариф Д','Ошибка',''],['Тариф Е','Тестовое исключение',''],['Тариф Е','Тестовый тариф',''],['Тариф Ж','тестовый тариф',''],['Тариф З','Тестовый тариф','Неизвестный'],['','Тестовый тариф','']];
eq(c.q34TariffRate_('12,5%').value,.125);eq(c.q34TariffRate_('0%').value,0);eq(c.q34TariffRate_('-40').value,-40);eq(c.q34TariffRate_('1 200,50').value,1200.5);eq(c.q34TariffRate_('12,5%').unit,'percent');eq(c.q34TariffRate_('40').unit,'rub');
for(const bad of ['12abc','#REF!','1,2,3','3e4','Infinity','','NaN','40 руб',null])eq(c.q34TariffRate_(bad),null);
const tp=(g=tariffsFixture,r=ratesFixture,p=1)=>c.q34TariffCatalogProject_(g,r,p);
let tc=tp();eq(tc.total,10);eq(tc.issues,8);eq(tc.rows[0].status,'observed');eq(tc.rows[1].status,'observed');eq(tc.rows[2].groupState,'unknown');eq(tc.rows[3].groupState,'ambiguous');eq(tc.rows[4].groupState,'invalid_rate');eq(tc.rows[5].status,'duplicate');eq(tc.rows[6].status,'duplicate');eq(tc.rows[7].groupState,'non_exact');eq(tc.rows[8].addonState,'unknown');eq(tc.rows[9].status,'invalid_name');
eq(tc.rateGroups.find(x=>x.label==='Тестовые услуги').rates[0].value,0);eq(tc.rateGroups.find(x=>x.label==='Тестовое исключение').rates[0].value,-40);eq(tc.rateGroups.find(x=>x.label==='Тестовый тариф').block,'operator');eq(tc.seasonSource.scope,'economic_only');eq(tc.seasonSource.applied,false);eq(tc.effectiveDateVerified,false);eq(tc.payrollConfirmed,false);eq(tc.writeAllowed,false);
eq(tp([['bad','Группа','Группа для абонемента']]),null);eq(tp(tariffsFixture,[['wrong','Стандарт','Дота1','Дота2','Коэфф сезонности'],['wrong','','','','']]),null);eq(tp(tariffsFixture,ratesFixture,0),null);
const bigTariffs=[th,...Array.from({length:51},(_,i)=>['Тест '+i,'Тестовый тариф',''])];eq(tp(bigTariffs).rows.length,50);eq(tp(bigTariffs).pages,2);eq(tp(bigTariffs,ratesFixture,2).rows.length,1);
c.Utilities.DigestAlgorithm={SHA_256:'sha256'};c.Utilities.computeDigest=(_a,v)=>[...crypto.createHash('sha256').update(v).digest()];
let tg=tariffsFixture,rg=ratesFixture,tariffSheetCount=1,tariffReads=0;
const tSheet={getName:()=> 'Разбивка по тарифам',getLastRow:()=>tg.length,getLastColumn:()=>3,getSheetId:()=>101,getRange:()=>({getDisplayValues:()=>{tariffReads++;return tg;}})};
const rSheet={getName:()=> 'Надстройка',getLastRow:()=>rg.length,getLastColumn:()=>5,getSheetId:()=>102,getRange:()=>({getDisplayValues:()=>rg})};
const tBook={getSheets:()=>[...Array.from({length:tariffSheetCount},()=>tSheet),rSheet]};
const snap=c.q34TariffCatalogRead_(tBook,1);eq(/^[a-f0-9]{64}$/.test(snap.revision),true);eq(c.q34TariffCatalogRead_(tBook,2).revision,snap.revision);
rg=ratesFixture.map((r,i)=>i===4?[r[0],'41',r[2],r[3],r[4]]:r);eq(c.q34TariffCatalogRead_(tBook,1).revision===snap.revision,false);rg=ratesFixture;
tariffSheetCount=2;eq(c.q34TariffCatalogRead_(tBook,1),null);tariffSheetCount=1;
let tariffFlag='1',tariffMode='';
c.ss_=()=>tBook;current=tm;roster=[tm,sp,nov];mode='';
c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_TARIFF_CATALOG_ENABLED'?tariffFlag:props2.getProperty(k)})};
const originalTariffRead=c.q34TariffCatalogRead_;
c.q34TariffCatalogRead_=(ss,page)=>{const a=originalTariffRead(ss,page);if(tariffMode==='change'&&tariffReads===2)return {...a,revision:'0'.repeat(64)};return a;};
const trq={action:'q34_tariff_catalog_get',token},tariffRoute=(m='',r=trq)=>{tariffMode=m;tariffReads=auth=0;mode='';return c.q34TariffCatalogRoute_(r);};
eq(tariffRoute().ok,true);eq(auth,3);eq(tariffReads,2);eq(tariffRoute('',{...trq,revision:snap.revision}).ok,true);eq(tariffRoute('',{...trq,revision:'0'.repeat(64)}).error,'conflict');eq(tariffRoute('change').error,'source_changed');eq(tariffRoute('',{...trq,changes:[]}).error,'bad_request');current=sp;eq(tariffRoute().error,'forbidden');eq(tariffReads,0);current=tm;tariffFlag='0';eq(tariffRoute().error,'feature_disabled');eq(auth,0);tariffFlag='1';


// New VM: exercise real cache record validation and session dispatch helpers.
const sc=vm.createContext({});vm.runInContext(src,sc);
const sk='тест сессии',sessionUser={key:sk,name:'Тест Сессии',roleTitle:'СП',manager:false,row:2,reset:false};
const e1='11111111-1111-1111-1111-111111111111',e2='22222222-2222-2222-2222-222222222222',tok1='33333333-3333-3333-3333-333333333333',tok2='44444444-4444-4444-4444-444444444444';
const saltFixture='fixture-salt',pinHash=p=>crypto.createHash('sha256').update(saltFixture+'|'+sk+'|'+p).digest('hex');
const spStore=new Map([['Q34_SESSION_ENABLED','1'],['Q34_GUEST_ENABLED','1'],['Q34_SYSTEM_ENABLED','1'],['salt',saltFixture],['pin:'+sk,pinHash('1234')],['q34:session-epoch:v1:'+sk,e1]]),sessionCache=new Map();
let sessionRoster=[sessionUser],nextId=tok1,sessionLocks=0,sessionReleases=0,sessionBusy=false;
const sprops={getProperty:k=>spStore.get(k)??null,setProperty:(k,v)=>spStore.set(k,v),deleteProperty:k=>spStore.delete(k)};
sc.PropertiesService={getScriptProperties:()=>sprops};sc.CacheService={getScriptCache:()=>({get:k=>sessionCache.get(k)??null,put:(k,v)=>sessionCache.set(k,v),remove:k=>sessionCache.delete(k)})};
sc.Utilities={DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_a,v)=>[...crypto.createHash('sha256').update(v).digest()],getUuid:()=>nextId};
sc.LockService={getScriptLock:()=>({tryLock:()=>{sessionLocks++;return !sessionBusy;},releaseLock:()=>{sessionReleases++;}})};
sc.readAccessRaw_=()=>sessionRoster;sc.ss_=()=>({});
const loginReq={action:'q34_session_login',login:sessionUser.name,pin:'1234'},login=(p='1234')=>sc.q34SessionLogin_({...loginReq,pin:p}),validate=t=>sc.sessionUser_({},t);
const ek='q34:session-epoch:v1:'+sk,ck=t=>'q34:session:v1:'+t,fk='q34:session-fail:v1:'+sk;
eq(login().ok,true);eq(validate(tok1).key,sk);eq(sessionLocks,1);eq(sessionReleases,1);
eq(JSON.stringify(sessionCache.get(ck(tok1))).includes(pinHash('1234')),false);eq(sc.q34SessionRecord_(sessionCache.get(ck(tok1)),Date.now()+21600001),null);
sessionCache.set('t:'+tok2,JSON.stringify({key:sk}));eq(validate(tok2),null);nextId=tok2;eq(login().ok,true);eq(validate(tok2).key,sk);
sessionRoster=[{...sessionUser,roleTitle:'ПТТ'}];eq(validate(tok1),null);sessionRoster=[sessionUser];spStore.set('pin:'+sk,pinHash('9876'));eq(validate(tok1),null);spStore.set('pin:'+sk,pinHash('1234'));
sessionRoster=[{...sessionUser,reset:true}];eq(validate(tok1),null);sessionRoster=[sessionUser,sessionUser];eq(validate(tok1),null);sessionRoster=[];eq(validate(tok1),null);sessionRoster=[sessionUser];
eq(sc.q34SessionEnd_({action:'q34_session_logout',token:tok1}).ok,true);eq(validate(tok1),null);eq(validate(tok2).key,sk);
nextId=e2;eq(sc.q34SessionEnd_({action:'q34_session_revoke_all',token:tok2}).allSessions,true);eq(spStore.get(ek),e2);eq(validate(tok2),null);
for(let i=0;i<5;i++)eq(login('0000').error,'bad_credentials');eq(login().error,'locked');eq(JSON.parse(spStore.get(fk)).count,5);
spStore.delete(fk);nextId=tok1;eq(login().ok,true);eq(validate(tok1).key,sk);
spStore.delete(ek);eq(validate(tok1),null);eq(login().error,'bad_credentials');spStore.set(ek,e2);
spStore.set('Q34_GUEST_ENABLED','0');eq(validate(tok1),null);eq(login().error,'feature_disabled');spStore.set('Q34_GUEST_ENABLED','1');
spStore.set('Q34_SESSION_ENABLED','0');eq(validate(tok1),null);eq(login().error,'feature_disabled');spStore.set('Q34_SESSION_ENABLED','1');
sessionBusy=true;eq(login().error,'busy');sessionBusy=false;
eq(sc.q34SessionLogin_({...loginReq,role:'ТМ'}).error,'bad_request');eq(sc.q34SessionEnd_({action:'q34_session_revoke_all',token:tok1,target:'другой'}).error,'bad_request');
eq(sc.q34SessionFailureState_('broken',Date.now()),null);eq(sc.q34SessionFailureState_(JSON.stringify({count:1,until:Date.now()-1}),Date.now()).count,0);


// Execute actual dispatch against harmless stubs. No production writes.
const gateVM=vm.createContext({});vm.runInContext(src,gateVM);
let gateGuest='1',gateSession='1',gateCalls=0,gateFresh=0;
gateVM.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_GUEST_ENABLED'?gateGuest:k==='Q34_SESSION_ENABLED'?gateSession:null})};
gateVM.ContentService={MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType:()=>JSON.parse(t)})};
gateVM.freshAllowed_=()=>{gateFresh++;return true;};
const oldActions={recon_get:'reconGet_',maint:'maintReq_',news_list:'newsList_',news_add:'newsAdd_',news_read:'newsRead_',news_file:'newsFileGet_',news_moderate:'newsModerate_',notif_list:'notifList_',import_checks:'importChecks_'};
for(const name of Object.values(oldActions))gateVM[name]=()=>{gateCalls++;return {legacy:true};};
gateVM.q34SessionLogin_=()=>{gateCalls++;return {candidate:true};};
gateVM.start_=()=>{gateCalls++;return {legacy:true};};
const post=(action,extra={})=>{gateCalls=gateFresh=0;return gateVM.doPost({postData:{contents:JSON.stringify({action,...extra})}});};
for(const action of Object.keys(oldActions)){
 gateGuest='1';gateSession='1';eq(post(action,{fresh:true}).error,'territory_route_pending');eq(gateCalls,0);eq(gateFresh,0);
 gateGuest='0';eq(post(action,{fresh:true}).error,'session_route_pending');eq(gateCalls,0);eq(gateFresh,0);
 gateSession='0';eq(post(action).legacy,true);eq(gateCalls,1);
 gateGuest='1';eq(post(action,{fresh:true}).error,'territory_route_pending');eq(gateCalls,0);eq(gateFresh,0);
}
gateGuest='1';gateSession='1';eq(post('q34_session_login',{fresh:true}).candidate,true);eq(gateCalls,1);eq(gateFresh,0);eq(post('start',{fresh:true}).error,'session_route_pending');eq(gateCalls,0);eq(post('q34_unknown').error,'session_route_pending');
gateSession='0';eq(post('start').legacy,true);eq(post('q34_unknown').error,'bad_request');
const dispatchSource=src.slice(src.indexOf('function doPost('),src.indexOf('function doGet('));
const found=new Set([...dispatchSource.matchAll(/req\.action\s*===\s*'([^']+)'/g)].map(m=>m[1]));
for(const match of dispatchSource.matchAll(/\[([^\]]+)\]\.includes\(req\.action\)/g))for(const m of match[1].matchAll(/'([^']+)'/g))found.add(m[1]);
const strictActions=JSON.parse(src.match(/function q34SessionRouteAllowed_\(action\)\{\s*return (\[[^\n]+\])\.includes\(action\);/)[1]);
// 403387c plus the five scoped P3 readers. Check identity as well as count.
const expectedActions = [
  'q34_session_login',
  'q34_session_logout',
  'q34_session_revoke_all',
  'q34_news_get',
  'q34_news_mark_read',
  'q34_notification_get',
  'q34_avatar_self_get',
  'q34_avatar_rating_get',
  'q34_avatar_admin_get',
  'q34_avatar_admin_list',
  'q34_avatar_set',
  'q34_avatar_delete',
  'q34_source_registry_get',
  'q34_pulse_get',
  'q34_auth_activity_get',
  'q34_scope_get',
  'q34_daily_get',
  'q34_kpi_get',
  'q34_team_get',
  'q34_data_get',
  'q34_rating_get',
  'q34_seller_rating_get',
  'q34_seller_rating_photos_get',
  'q34_personal_get',
  'q34_point_get',
  'q34_motivation_get',
  'q34_grant_get',
  'q34_grant_issue',
  'q34_grant_revoke',
  'q34_vmr_get',
  'q34_vmr_manual_get',
  'q34_vmr_manual_save',
  'q34_vmr_coach_get',
  'q34_vmr_coach_assign',
  'q34_vmr_inbox_get',
  'q34_vmr_analytics_get',
  'q34_receipt_analytics_get',
  'q34_receipt_tasks_get',
  'q34_receipt_history_get',
  'q34_receipt_inbox_get',
  'q34_receipt_comment_save',
  'q34_receipt_decision_save',
  'q34_tariff_catalog_get',
  'rut_calculator_get',
  'rut_calculator_scenario',
  'sp_dov_get',
  'sp_dov_save',
  'sp_dov_history',
  'q34_manager_roster_get',
  'q34_discrepancy_get',
  'q34_management_month_get',
  'q34_selected_report_get',
  'q34_reconciliation_get'
];
eq(strictActions.length,53);
eq([...strictActions].sort().join(','),expectedActions.sort().join(','));
eq(new Set(strictActions).size,strictActions.length);
for(const action of strictActions){eq(found.has(action),true);eq(gateVM.q34SessionRouteAllowed_(action),true);}
for(const action of found)if(!strictActions.includes(action))eq(gateVM.q34SessionRouteAllowed_(action),false);
eq(gateVM.q34SessionRouteAllowed_('q34_future_route'),false);

console.log('PASS '+n+' Q34 system authorization assertions');

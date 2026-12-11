'use strict';
const {create}=require('./management-unified-reader-p3.cjs'),Coordinator=require('../q34-client-coordinator.js');
async function runTests(createUnified){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const now=Date.parse("2026-12-10T12:00:00Z"),period="2026-12",token="12345678-1234-1234-1234-123456789abc",token2="abcdefab-1234-1234-1234-123456789abc",shop={name:"Демо А",code:"001",brand:"блн"};
 const reject=async(f,m)=>{let denied=false;try{await f()}catch{denied=true}ck(denied,m)};
 function fixture(title="ТМ"){
  let calls=[],purges=[],clears=0,clock=now,contextReads=0,reportReads=0,grantReads=0;const pending={};
  const context={role:"TM",actor:"демо тм",period,now,access:{role:"TM",canSystem:true,period,actor:"демо тм",now,targets:[{key:"продавец",label:"Продавец",role:"СП",salons:[{key:"демо а",name:shop.name,code:shop.code,brand:shop.brand}]}]},system:{role:"TM",canSystem:true,period,asOf:"2026-12-10T12:00:00.000Z",people:[{name:"Продавец",role:"СП"}]},summary:{role:"TM",period,asOf:"2026-12-10",cutoff:1,shops:[{code:shop.code,label:shop.name}],canPlan:true},discrepancy:null};
  const tm={ok:true,format:"q34-data-v1",period,profile:{name:"Демо ТМ",role:"ТМ",manager:true},shops:[shop],incomplete:true,payrollConfirmed:false};
  const team={ok:true,format:"q34-team-v1",period,payrollConfirmed:false,rows:[{name:"Продавец",role:"СП",salon:shop.name,code:shop.code,hours:10,mainHours:10,salonCount:1,salesBonusEstimate:null,sourceStatus:"unconfirmed",payrollConfirmed:false}]};
  const auth={ok:true,format:"q34-auth-activity-v1",period,scope:"current_team_only",historicalMembershipVerified:false,incomplete:true,sourceIssues:false,sourceWindowTruncated:false,total:1,page:1,pages:1,rows:[{at:"2026-12-10T09:00:00.000Z",name:"Продавец",role:"СП",event:"login"}]};
  const links={ok:true,format:"q34-source-registry-v1",state:"unconfigured",environment:null,period:null,slots:["DATA","SYSTEM","BONUS","KPI"].map(name=>({name,configured:false,connectionVerified:false,writeAllowed:false,period:null})),legacyKpi:{current:"valid_unique_link",previous:"invalid_or_missing",distinct:null,matchesCandidate:null},activeSourceChanged:false,globalWriteAllowed:false};
  const tariff={ok:true,format:"q34-tariff-catalog-v1",period:null,effectiveDateVerified:false,payrollConfirmed:false,writeAllowed:false,sourceStatus:"observed_configuration",categories:["Стандарт","Дота1","Дота2"],rateGroups:[],seasonSource:{raw:"",applied:false,scope:"economic_only"},total:0,issues:0,page:1,pages:1,rows:[],revision:"a".repeat(64)};
  let nextToken=token,forced=null;
  const transport=async b=>{calls.push(copy(b));if(pending[b.action])await pending[b.action]();if(forced?.action===b.action)return copy(forced.value);switch(b.action){
   case "q34_session_login":return {ok:true,token:nextToken,role:["ТМ","РТТ","УТТ"].includes(title)?"manager":"seller",roleTitle:title,expires:new Date(clock+3600000).toISOString()};
   case "q34_session_logout":return {ok:true,allSessions:false};
   case "q34_session_revoke_all":return {ok:true,allSessions:true};
   case "q34_data_get":return copy(tm);
   case "q34_team_get":return copy(team);
   case "q34_manager_roster_get":return {ok:true,period,scopeOnly:true,actor:"Демо ТМ",people:[{name:"Руководитель",role:"РТТ"}],rosterCompletenessConfirmed:false};
   case "q34_grant_get":grantReads++;return {ok:true,target:"продавец",period,revision:0,availableSalons:copy(context.access.targets[0].salons),grant:null,history:[],historyLimit:40};
   case "q34_auth_activity_get":return copy(auth);
   case "q34_source_registry_get":return copy(links);
   case "q34_tariff_catalog_get":return copy(tariff);
   default:return {error:"feature_disabled"}}
  };
  const options={isolatedReadBridge:true,now:()=>clock,purge:r=>{purges.push(r)},clearView:()=>{clears++},readContext:async()=>{contextReads++;return copy(context)},readGrant:async()=>{throw Error("retired callback must never run")},readReport:async()=>{reportReads++;return {period,cutoff:1,horizon:20,cumulative:.1,sourceComplete:false,rows:[{code:"001",directions:Object.fromEntries(["sim","phones","acc","serv","ins"].map(k=>[k,{monthly:10,baseDay:1,daily:[0]}]))}]}}};
  const c=createUnified(transport,options);
  return {c,context,calls,purges,pending,options,transport,force:(action,value)=>forced={action,value},next:()=>{nextToken=token2},advance:n=>clock+=n,get contextReads(){return contextReads},get reportReads(){return reportReads},get grantReads(){return grantReads},get clears(){return clears}};
 }
 const login=async f=>eq((await f.c.login("Демо ТМ","1234")).state,"active","login");
 {cases++;const f=fixture();await reject(()=>f.c.open("auth"),"signed out");eq(f.contextReads,0,"no context before login");await login(f);
  const a=await f.c.open("auth");eq((await a.read({action:"q34_auth_activity_get",page:1})).total,1,"typed auth");eq(f.calls.filter(x=>x.action==="q34_auth_activity_get").at(-1).token,token,"same session token");await reject(()=>a.read({action:"q34_source_registry_get"}),"cross route");
  const t=await f.c.load("team",period);eq(t.state,"partial","existing reader");eq(t.data.rows.map(z=>z.name),["Продавец"],"team data");ck(!a.capture()(),"switch invalidates hub");await reject(()=>a.read({action:"q34_auth_activity_get",page:1}),"old hub read");
  const l=await f.c.open("links");eq((await l.read({action:"q34_source_registry_get"})).globalWriteAllowed,false,"source readonly");ck(!Object.hasOwn(l,"write"),"no write");
  const v=await f.c.open("tariffs");eq((await v.read({action:"q34_tariff_catalog_get",page:1})).total,0,"tariff");
  const g=await f.c.open("access");ck(!Object.hasOwn(g,"write")&&!Object.hasOwn(g,"journal"),"grant read only");eq((await g.read({action:"q34_grant_get",target:"продавец"})).revision,0,"isolated grant");eq(f.grantReads,1,"one authenticated grant read");eq(f.calls.filter(x=>x.action==="q34_grant_get").at(-1).token,token,"grant uses same token");
  const s=await f.c.open("summary");eq((await s.load({selection:"001"})).rows[0].directions.sim.observedSubtotal,0,"summary zero");eq(f.reportReads,2,"two identical scoped report reads");ck(f.c.read===undefined&&f.c.write===undefined,"no public raw session");
  await f.c.logout();ck(!s.capture()(),"logout guard");await reject(()=>s.load(),"old summary");
  f.next();await login(f);const a2=await f.c.open("auth");await a2.read({action:"q34_auth_activity_get",page:1});eq(f.calls.filter(x=>x.action==="q34_auth_activity_get").at(-1).token,token2,"fresh token");ck(!a.capture()(),"old generation never revives")}
 for(const title of ["СП","ПТТ","РТТ","УТТ","НОВИЧОК"]){cases++;const f=fixture(title);await login(f);for(const id of ["auth","links","access","tariffs","summary","discrepancy","tmBonus","reports"])await reject(()=>f.c.open(id),"no manager system access");eq(f.contextReads,0,"no context");eq(f.calls.length,1,"no protected transport");}
 {cases++;const f=fixture();await login(f);f.context.actor="foreign";await reject(()=>f.c.open("auth"),"wrong actor");eq(f.c.status().state,"signed_out","discard session");eq(f.calls.length,1,"no data read")}
 {cases++;const f=fixture();await login(f);const a=await f.c.open("auth");f.force("q34_auth_activity_get",{error:"auth"});await reject(()=>a.read({action:"q34_auth_activity_get",page:1}),"server revocation");eq(f.c.status().state,"signed_out","shared session revoked");ck(!a.capture()(),"hub revoked");eq((await f.c.load("team",period)).state,"signed_out","core revoked")}
 {cases++;const f=fixture();await login(f);const a=await f.c.open("auth");let start,release;const begun=new Promise(r=>start=r),hold=new Promise(r=>release=r);f.pending.q34_auth_activity_get=async()=>{start();await hold};const old=a.read({action:"q34_auth_activity_get",page:1});await begun;const t=await f.c.load("team",period);eq(t.state,"partial","new reader");release();await reject(()=>old,"late auth");ck(!a.capture()(),"old view invalid")}
 {cases++;const f=fixture();await login(f);const a=await f.c.open("auth");f.advance(3600001);ck(!f.c.checkSession(),"expiry");ck(!a.capture()(),"expired view");await reject(()=>a.read({action:"q34_auth_activity_get",page:1}),"expired denied");eq(f.calls.filter(x=>x.action==="q34_auth_activity_get").length,0,"no expired transport")}
 {cases++;const f=fixture();await login(f);await reject(()=>f.c.open("q34_data_get"),"raw route denied");await reject(()=>f.c.open("auth","2026-11"),"period denied");eq(f.contextReads,0,"no context for bad route");ck(f.c.menu(true).productionReady===false,"no production claim")}
 for(const title of ["СП","ПТТ","РТТ","УТТ","НОВИЧОК"]){cases++;let cap,calls=0;const c=Coordinator.create(async()=>{calls++;return {ok:true,token,role:["РТТ","УТТ"].includes(title)?"manager":"seller",roleTitle:title,expires:new Date(now+3600000).toISOString()}},{now:()=>now,purge:()=>{},clearView:()=>{},isolatedReadBridge:true,bindIsolatedReadBridge:x=>cap=x});eq((await c.login("Демо","1234")).state,"active","bridge role login");eq((await cap.readSystem("q34_auth_activity_get",{page:1})).state,"forbidden","direct role denied");eq(calls,1,"no protected transport");}
 {cases++;let cap=null,denied=false;try{Coordinator.create(async()=>null,{purge:()=>{},clearView:()=>{},bindIsolatedReadBridge:x=>cap=x})}catch{denied=true}ck(denied&&!cap,"explicit opt-in required");}
 for(const id of ["access","summary","discrepancy","tmBonus"]){cases++;const f=fixture();await login(f);
 if(id==="access")f.context.access.targets[0].salons[0].code="999";
 if(id==="summary")f.context.summary.shops[0].code="999";
 if(id==="discrepancy")f.context.discrepancy={role:"TM",period,asOf:"2026-12-10",canQuality:true,partition:"fixture-part",shops:["999"],people:[]};
 if(id==="tmBonus")f.context.tmBonus={role:"TM",period,asOf:"2026-12-10",canBonus:true,shops:[{code:"999",label:shop.name,brand:shop.brand}]};
 await reject(()=>f.c.open(id),"foreign territory "+id);eq(f.c.status().state,"signed_out","invalidate foreign scope");eq(f.grantReads+f.reportReads,0,"no data dispatch");}
 {cases++;const f=fixture();await login(f);const a=await f.c.open("auth");f.force("q34_data_get",{ok:true,format:"q34-data-v1",period,profile:{name:"Демо ТМ",role:"ТМ",manager:true},shops:[{name:"Другой",code:"999",brand:"блн"}],incomplete:true,payrollConfirmed:false});await reject(()=>a.read({action:"q34_auth_activity_get",page:1}),"territory changed");eq(f.c.status().state,"signed_out","scope revoked");eq(f.calls.filter(x=>x.action==="q34_auth_activity_get").length,0,"no auth journal dispatch");}
 for(const mode of ["foreign-target","foreign-name","wrong-role","foreign-key"]){cases++;const f=fixture();await login(f);
 if(mode==="foreign-target"){f.context.access.targets[0].key="чужой";f.context.access.targets[0].label="Чужой"}
 if(mode==="foreign-name")f.context.system.people[0].name="Чужой";
 if(mode==="wrong-role")f.context.system.people[0].role="ПТТ";
 if(mode==="foreign-key")f.context.access.targets[0].key="чужой";
 await reject(()=>f.c.open("access"),mode);eq(f.c.status().state,"signed_out","membership denied");eq(f.grantReads,0,"no grant read");}
 {cases++;const f=fixture();await login(f);const a=await f.c.open("access");f.force("q34_team_get",{ok:true,format:"q34-team-v1",period,payrollConfirmed:false,rows:[]});await reject(()=>a.read({action:"q34_grant_get",target:"продавец"}),"membership drift");eq(f.grantReads,0,"no dispatch after drift");eq(f.c.status().state,"signed_out","membership revoked")}
 {cases++;const f=fixture();await login(f);const a=await f.c.open("access");f.force("q34_grant_get",{error:"auth"});await reject(()=>a.read({action:"q34_grant_get",target:"продавец"}),"grant server auth");eq(f.c.status().state,"signed_out","shared session revoked");}
 {cases++;const f=fixture();f.context.tmBonus=null;f.context.reports={ownerTag:"демо тм",asOf:"2026-12-10",scope:{role:"TM",period,shops:[shop],canPlan:false,tabs:{sales:true,sim:false,recon:false},actions:{sales:{text:true,xlsx:false},sim:{text:false,xlsx:false},recon:{text:false,xlsx:false}}}};
 f.options.readReport=async id=>{eq(id,"sales","only selected domain");return {scope:{period,role:"ТМ",shops:[shop],ownerTag:"демо тм",canDetails:true,canPlan:false,receiptAsOf:"10.12.2026",planAsOf:null},packet:{period,asOf:"10.12.2026",day:10,sourceComplete:false,receipts:[{shop:"001",ownerTag:"демо тм",day:10,group:"Телефоны и планшеты",product:"Демо",quantity:0,amount:0}],exclusions:[],plan:null}}};
 await login(f);const v=await f.c.open("reports"),x=await v.load({tab:"sales"});eq(x.tables[0].rows.at(-1)[1],0,"real zero");eq(x.productionReady,false,"audit only");await reject(()=>v.load({tab:"sim"}),"disabled tab");await f.c.load("team",period);ck(!v.capture()(),"switch invalidates reports");}
 {cases++;const f=fixture();f.context.tmBonus=null;f.context.reports={ownerTag:"демо тм",asOf:"2026-12-10",scope:{role:"TM",period,shops:[{...shop,code:"999"}],canPlan:false,tabs:{sales:true,sim:false,recon:false},actions:{sales:{text:true,xlsx:false},sim:{text:false,xlsx:false},recon:{text:false,xlsx:false}}}};
 await login(f);await reject(()=>f.c.open("reports"),"foreign report territory");eq(f.c.status().state,"signed_out","foreign scope revoked");eq(f.reportReads,0,"no report read");}
 {cases++;const f=fixture();f.context.system.people.push({name:"Руководитель",role:"РТТ"});await login(f);const v=await f.c.open("auth");ck(v.capture()(),"verified manager admitted");ck(f.calls.some(x=>x.action==="q34_manager_roster_get"&&x.token===token),"same session roster");
 f.force("q34_manager_roster_get",{ok:true,period,scopeOnly:true,actor:"Демо ТМ",people:[],rosterCompletenessConfirmed:false});await reject(()=>v.read({action:"q34_auth_activity_get",page:1}),"manager removed");eq(f.c.status().state,"signed_out","manager drift purge");eq(f.calls.filter(x=>x.action==="q34_auth_activity_get").length,0,"no log after drift");}
 for(const [name,role] of [["Чужой руководитель","РТТ"],["Руководитель","УТТ"]]){cases++;const f=fixture();f.context.system.people.push({name,role});await login(f);await reject(()=>f.c.open("auth"),"foreign manager or role");eq(f.c.status().state,"signed_out","unverified manager purge");eq(f.calls.filter(x=>x.action==="q34_auth_activity_get").length,0,"no log dispatch");}
 {cases++;const f=fixture();f.context.system.people.push({name:"Руководитель",role:"РТТ"});await login(f);f.force("q34_manager_roster_get",{error:"feature_disabled"});await reject(()=>f.c.open("auth"),"roster flag off");eq(f.calls.filter(x=>x.action==="q34_auth_activity_get").length,0,"no legacy fallback");}
 {cases++;const f=fixture();f.context.system.people.push({name:"Руководитель",role:"РТТ"});await login(f);f.force("q34_manager_roster_get",{ok:true,period,scopeOnly:true,actor:"Другой ТМ",people:[{name:"Руководитель",role:"РТТ"}],rosterCompletenessConfirmed:false});await reject(()=>f.c.open("auth"),"foreign roster actor");eq(f.c.status().state,"signed_out","actor purge");}
 {cases++;const f=fixture();f.context.discrepancy={role:"TM",period,asOf:"2026-12-10",canQuality:true,partition:"fixture-part",shops:["001"],people:[]};await login(f);
 const counts=Object.fromEntries(["shop_missing","shop_unbound","employee_missing","employee_unbound","employee_conflict","check_missing","date_invalid","line_incomplete"].map(k=>[k,{receipts:0,lines:0}]));
 const report={format:"discrepancy-audit-v1",period,at:"2026-12-10T12:00:00Z",bindings:true,truncated:false,rawCount:0,receiptCount:0,first:null,last:null,knownIssues:0,unknownIssues:0,counts,filter:"all",page:1,pages:1,matched:0,rows:[],importStatus:null,history:[],auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false};
 f.force("q34_discrepancy_get",{ok:true,actor:"Демо ТМ",report});const v=await f.c.open("discrepancy");const result=await v.load();eq(result,{...report,scopePolicy:"matched-territory-period-only"},"server projection only");const markup=require('./management-quality-system-p2.cjs').journalMarkup(result);ck(markup.includes("Записи без подтверждённой принадлежности")&&markup.includes("История общей выгрузки не подтверждена"),"explicit scoped limitation");ck(!markup.includes("Нет отметки выгрузки."),"withheld history not absent");eq(f.reportReads,0,"no host packet");eq(f.calls.filter(x=>x.action==="q34_discrepancy_get").at(-1).token,token,"same session");await reject(()=>v.load({partition:"foreign"}),"no client partition");
 f.force("q34_discrepancy_get",{ok:true,actor:"Демо ТМ",report:{...report,history:[{private:true}]}});await reject(()=>v.load(),"global history rejected");
 f.force("q34_discrepancy_get",{error:"feature_disabled"});await reject(()=>v.load(),"no fallback");eq(f.reportReads,0,"still no host packet");
 f.force("q34_discrepancy_get",{ok:true,actor:"Чужой ТМ",report});await reject(()=>v.load(),"foreign actor denied");eq(f.c.status().state,"signed_out","purged");
 }
 {cases++;const f=fixture();await login(f);
 const {month}=require('./management-month-b2a.cjs');
 const expected={period,role:"ТМ",shops:[shop]},snapshot={format:"management-snapshot-audit-v1",period,asOf:"10.12.2026",day:10,role:"ТМ",auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:Array(31).fill(null),conversionDaily:Array(31).fill(.03)},shops:[{shop,directions:Object.fromEntries(["phones","acc","serv","sim","ins"].map(k=>[k,{unit:k==="sim"?"count":"rub",monthly:0,planState:"matched",days:Array.from({length:10},(_,i)=>({day:i+1,value:i===0?0:null,observation:i===0?"observed_raw":"unknown",comparison:i===0?"raw_only":"both_absent"})),observedDays:1,observedSubtotal:0,fact:null,pct:null,forecast:null,complete:false}]))}]};
 const report=month(snapshot,expected);ck(!!report,"actual month projection");f.force("q34_management_month_get",{ok:true,actor:"Демо ТМ",report});
 const v=await f.c.open("month");eq(await v.readReport(),report,"same session month");eq(f.contextReads,0,"no host context");eq(f.reportReads,0,"no host source callback");eq(f.calls.filter(x=>x.action==="q34_management_month_get").at(-1).token,token,"same token");eq(await v.readRights(),{text:false,xlsx:false,png:false},"no unproved export");
 const team=await f.c.load("team",period);eq(team.state,"partial","existing core read after month");ck(!v.capture()(),"switch invalidates month");await reject(()=>v.readReport(),"stale month");}
 for(const title of ["СП","ПТТ","РТТ","УТТ","НОВИЧОК"]){cases++;const f=fixture(title);await login(f);await reject(()=>f.c.open("month"),"no new monthly permission "+title);eq(f.calls.length,1,"no protected request");}

 {cases++;const f=fixture();await login(f);
 const {report}=require('./management-reports-shell-p2.cjs'),ownerTag='демо тм',asOf='10.12.2026',q={tab:'sales',selection:null};
 const s={role:'TM',period,shops:[shop],canPlan:true,tabs:{sales:true,sim:false,recon:false},actions:Object.fromEntries(['sales','sim','recon'].map(k=>[k,{text:false,xlsx:false}]))};
 const entry={scope:{period,role:'ТМ',shops:[shop],ownerTag,canDetails:true,canPlan:true,receiptAsOf:asOf,planAsOf:null},packet:{period,asOf,day:10,sourceComplete:false,receipts:[{shop:'001',ownerTag,day:10,group:'Телефоны и планшеты',product:'Демо',quantity:1,amount:0}],exclusions:[],plan:null}};
 const result={...report(s,{sales:entry,sim:null,recon:null},'sales',null),sourceComplete:false,payrollConfirmed:false,productionReady:false};
 f.force('q34_selected_report_get',{ok:true,actor:'Демо ТМ',report:result});const v=await f.c.open('selectedReports');eq(await v.load(q),result,'actual session selected report');eq(f.contextReads,0,'no host context');eq(f.reportReads,0,'no host data');eq(f.calls.filter(x=>x.action==='q34_selected_report_get').at(-1).token,token,'same token');
 f.force('q34_selected_report_get',{error:'feature_disabled'});await reject(()=>v.load(q),'no fallback');eq(f.reportReads,0,'no callback');await f.c.load('team',period);ck(!v.capture()(),'switch invalidates');await reject(()=>v.load(q),'stale provider');
 }
 for(const title of ['СП','ПТТ','РТТ','УТТ','НОВИЧОК']){cases++;const f=fixture(title);await login(f);await reject(()=>f.c.open('selectedReports'),'no new report permission '+title);eq(f.calls.length,1,'no protected request');}
 return {checks,cases};
}
const run=()=>runTests(create);
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};

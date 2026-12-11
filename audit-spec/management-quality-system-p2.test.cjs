'use strict';
const ui=require('./management-quality-system-p2.cjs'),j=require('./management-discrepancy-p2.cjs');
async function run(){
 let checks=0,cases=0;const ck=(x,m)=>{checks++;if(!x)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),clone=x=>JSON.parse(JSON.stringify(x));
 const dom=()=>{const events={};return {events,innerHTML:"",contains(){return true},replaceChildren(){this.innerHTML=""},addEventListener(k,f){events[k]=f},removeEventListener(k){delete events[k]},querySelector(){return {focus(){}}}}};
 const s={role:"TM",period:"2026-12",asOf:"2026-12-11",canQuality:true,partition:"private-part",shops:["S1"],people:["E1"]};
 const packet={period:s.period,partition:s.partition,at:"2026-12-11T09:00:00Z",bindings:true,truncated:false,sourceComplete:false,rows:Array.from({length:101},(_,i)=>({row:i+2,partition:s.partition,check:"C"+i,shop:"<img src=x>",shopCode:"S1",date:"2026-12-10",employee:null,employeeId:null,item:"item",qty:0,amount:-1})),importStatus:{status:"partial",at:"2026-12-11T08:00:00Z",total:120,seen:101,oldRows:null},history:[]};
 for(const bindings of [true,false])for(const truncated of [true,false]){
  const p={...packet,bindings,truncated},root=dom();let active=true;const m=ui.mountJournal(root,s,p,()=>active);cases++;
  ck(root.innerHTML.includes("101")&&root.innerHTML.includes("Страница 1 из 3")&&root.innerHTML.includes("Выгрузка не завершена")&&root.innerHTML.includes("Полнота выгрузки не подтверждена"),"journal context");ck(!root.innerHTML.includes("<img")&&!root.innerHTML.includes("private-part"),"escape/redact");
  eq(root.innerHTML.includes("value=\"shop_unbound\""),bindings,"binding filter");eq(root.innerHTML.includes("60 000"),truncated,"truncated");
  const next={disabled:false,getAttribute:()=>"next"};root.events.click({target:{closest:()=>next}});ck(root.innerHTML.includes("Страница 2 из 3"),"page event");
  root.events.change({target:{value:"employee_missing",matches:()=>true}});ck(root.innerHTML.includes("Страница 1 из 3"),"filter resets");active=false;ck(!m.checkSession()&&!root.innerHTML,"cancel");active=true;ck(!m.checkSession(),"no resurrection");m.destroy();eq(Object.keys(root.events),[],"remove listeners");
 }
 const scope={role:"TM",canSystem:true,period:"2026-12",asOf:"2026-12-11T12:00:00.000Z",people:[{name:"Demo <img>",role:"СП"}]};
 const auth=(p=1,n=51)=>({ok:true,format:"q34-auth-activity-v1",period:scope.period,scope:"current_team_only",historicalMembershipVerified:false,incomplete:true,sourceIssues:true,sourceWindowTruncated:false,total:n,page:p,pages:Math.max(1,Math.ceil(n/50)),rows:Array.from({length:Math.min(50,n-(p-1)*50)},()=>({at:"2026-12-10T09:00:00.000Z",name:scope.people[0].name,role:"СП",event:"login"}))});
 const links=state=>{const yes=state==="configured_candidate";return {ok:true,format:"q34-source-registry-v1",state,environment:yes?"audit":null,period:yes?scope.period:null,slots:["DATA","SYSTEM","BONUS","KPI"].map(name=>({name,configured:yes,connectionVerified:false,writeAllowed:false,period:yes&&name!=="SYSTEM"?scope.period:null})),legacyKpi:{current:"valid_unique_link",previous:"invalid_or_missing",distinct:null,matchesCandidate:yes?true:null},activeSourceChanged:false,globalWriteAllowed:false}};
 for(const kind of ["auth","links"])for(const mode of ["full","empty","invalid"]){
  const root=dom(),trace=[];let active=true;const providers={capture:()=>()=>active,readScope:async()=>clone(scope),read:async req=>{trace.push(req);return kind==="auth"?auth(req.page,mode==="full"?51:0):links(mode==="full"?"configured_candidate":mode==="empty"?"unconfigured":"invalid")}};
  const m=ui.mountSystem(root,kind,providers);cases++;ck(await m.load(),"load");ck(!root.innerHTML.includes("<img"),"escape");
  eq(trace[0],kind==="auth"?{action:"q34_auth_activity_get",page:1}:{action:"q34_source_registry_get"},"only strict route");
  if(kind==="auth"){ck(root.innerHTML.includes("Историческая принадлежность не подтверждена"),"history notice");if(mode==="full"){ck(await m.load(2),"page2");ck(root.innerHTML.includes("Страница 2 из 2"),"page2 visible")}}
  else ck(root.innerHTML.includes("Подключение и право записи не подтверждены")&&root.innerHTML.includes("SYSTEM"),"no false connectivity");
  active=false;ck(!m.checkSession()&&!root.innerHTML,"logout clears");m.destroy();eq(Object.keys(root.events),[],"cleanup");
 }
 for(const edit of [x=>x.rows[0].pin="1234",x=>x.rows[0].name="Foreign",x=>x.rows[0].event="PIN",x=>x.rows[0].at="2027-01-01T00:00:00.000Z",x=>x.historicalMembershipVerified=true,x=>x.rows.pop(),x=>x.total=4001]){const x=auth();edit(x);eq(ui.validate("auth",scope,x,1),null,"bad auth")}
 for(const edit of [x=>x.slots[0].id="private",x=>x.slots[0].writeAllowed=true,x=>x.slots[0].connectionVerified=true,x=>x.activeSourceChanged=true,x=>x.globalWriteAllowed=true,x=>x.legacyKpi.matchesCandidate="yes",x=>x.slots.reverse()]){const x=links("configured_candidate");edit(x);eq(ui.validate("links",scope,x,1),null,"bad links")}
 for(const mode of ["role","revoked","drift","error","forged"]){
  const root=dom();let active=true,reads=0,scopes=0;const m=ui.mountSystem(root,"auth",{capture:()=>()=>active,readScope:async()=>{scopes++;return {...clone(scope),role:mode==="role"?"RTT":"TM",canSystem:!(mode==="drift"&&scopes>1)}},read:async()=>{reads++;if(mode==="revoked")active=false;if(mode==="error")throw Error("private");return mode==="forged"?{...auth(),token:"secret"}:auth()}});
  ck(!await m.load()&&!root.innerHTML,"deny "+mode);if(mode==="role")eq(reads,0,"no read after denial");m.destroy();
 }
 // Pending request revoked while awaiting a response.
 const root=dom();let active=true,start,release;const started=new Promise(r=>start=r),pending=new Promise(r=>release=r);
 const m=ui.mountSystem(root,"auth",{capture:()=>()=>active,readScope:async()=>scope,read:async()=>{start();await pending;return auth()}});
 const work=m.load();await started;active=false;m.checkSession();release();ck(!await work&&!root.innerHTML,"late reply cannot resurrect");m.destroy();
 return {checks,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};

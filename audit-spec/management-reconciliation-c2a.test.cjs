// Standalone synthetic assertions; run with Node or isolated JS harness.
const {projectReconciliation}=require('./management-reconciliation-c2a.cjs');
function testProject(project) {
  let n=0;
  const eq=(a,b)=>{n++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error("assert "+n+": "+JSON.stringify([a,b]));};
  const rejects=(fn)=>{n++;let bad=false;try{fn()}catch(e){bad=true}if(!bad)throw Error("expected rejection "+n);};
  const clone=x=>JSON.parse(JSON.stringify(x));
  const make=(role,canPlan,cutoff,near)=>{
    const scope={role,period:"2026-12",asOf:"2026-12-11",cutoff,own:["A","B"],near:near?[{code:"C",parent:"A"}]:[],canPlan};
    const codes=[...scope.own,...scope.near.map(x=>x.code)];
    const source=(scalar=false)=>({period:scope.period,asOf:scope.asOf,throughDay:cutoff,revision:"private-test",status:"dated",rows:codes.map((code,j)=>({code,identity:"exact",values:Array.from({length:scalar?1:cutoff},(_,i)=>i%3===0?0:i%3===1?null:j+1)}))});
    const fields=["sim1c","traffic","simOp","inactive","active",...(canPlan?["plan"]:[])];
    return {scope,packet:{period:scope.period,cutoff,sourceComplete:false,series:Object.fromEntries(fields.map(k=>[k,source()])),...(canPlan?{conversion:source(true)}:{})}};
  };
  for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const cutoff of [0,1,2,5,10,11])for(const near of role==="TM"?[false]:[false,true]){
    const {scope,packet}=make(role,canPlan,cutoff,near), before=JSON.stringify([scope,packet]);
    for(const selection of ["all",...scope.own,...scope.near.map(x=>x.code)]){
      const o=project(scope,packet,selection);
      eq(o.auditOnly,true);eq(o.sourceComplete,false);eq(o.servingReady,false);eq(o.productionReady,false);eq(o.payrollConfirmed,false);
      eq(o.ownCodes,scope.own);eq(o.nearOptions,scope.near);eq(o.selectionKind,selection==="all"?"own-total":selection==="C"?"near-shop":"own-shop");
      eq(Object.hasOwn(o.ownTotals,"plan"),canPlan);eq(Object.hasOwn(o.selectedTotals,"planConv"),canPlan);
      eq(JSON.stringify(o).includes("private-test"),false);
      for(const f of Object.keys(packet.series))for(let i=0;i<cutoff;i++){
        const expected=i%3===0?0:i%3===1?null:3;
        const chosen=selection==="all"?expected:i%3===0?0:i%3===1?null:["A","B","C"].indexOf(selection)+1;
        eq(o.ownTotals[f].days[i],{observedSubtotal:expected,observed:expected===null?0:2,unknown:expected===null?2:0,confirmed:null});
        const k=selection==="all"?2:1;
        eq(o.selectedTotals[f].days[i],{observedSubtotal:chosen,observed:chosen===null?0:k,unknown:chosen===null?k:0,confirmed:null});
      }
    }
    eq(JSON.stringify([scope,packet]),before);
  }
  const base=make("RTT",true,10,true);
  for(const metric of Object.keys(base.packet.series)){
    for(const status of ["stale","undated","missing","ambiguous"]){
      const p=clone(base.packet),s=p.series[metric];s.status=status;s.throughDay=0;s.period=status==="stale"?"2026-10":null;s.rows.forEach(r=>r.values.fill(null));
      const o=project(base.scope,p);
      eq(o.ownTotals[metric].sourceStatus,status);
      for(const d of o.ownTotals[metric].days)eq(d,{observedSubtotal:null,observed:0,unknown:2,confirmed:null});
      s.rows[0].values[0]=0;rejects(()=>project(base.scope,p));
    }
    for(const identity of ["missing","ambiguous"]){
      const p=clone(base.packet);p.series[metric].rows[0].identity=identity;
      rejects(()=>project(base.scope,p));p.series[metric].rows[0].values.fill(null);
      eq(project(base.scope,p).ownTotals[metric].days[0],{observedSubtotal:0,observed:1,unknown:1,confirmed:null});
    }
  }
  const mutate=(where,fn)=>{const s=clone(base.scope),p=clone(base.packet);fn(where==="scope"?s:p);rejects(()=>project(s,p));};
  mutate("scope",s=>s.near.push({code:"A",parent:"B"}));mutate("scope",s=>s.near[0].parent="X");
  mutate("scope",s=>s.role="TM");mutate("scope",s=>s.own.push("A"));mutate("scope",s=>s.canPlan=false);
  mutate("scope",s=>s.asOf="2026-12-32");mutate("scope",s=>s.cutoff=12);
  mutate("packet",p=>p.sourceComplete=true);mutate("packet",p=>p.period="2026-10");
  mutate("packet",p=>p.series.traffic.rows[0].code="X");mutate("packet",p=>p.series.traffic.rows[0].code="B");
  mutate("packet",p=>p.series.traffic.period="2026-10");mutate("packet",p=>p.series.traffic.throughDay=1);
  mutate("packet",p=>p.series.traffic.asOf="2026-12-12");mutate("packet",p=>p.series.traffic.rows[0].values[0]=-1);
  mutate("packet",p=>p.series.traffic.rows[0].values[0]="0");mutate("packet",p=>p.conversion.rows[0].values[0]=101);
  rejects(()=>project(base.scope,base.packet,"foreign"));
  const z=clone(base.packet);z.series.sim1c.rows[0].values[0]=-2;
  eq(project(base.scope,z).ownTotals.sim1c.days[0].observedSubtotal,-2);
  eq(project(base.scope,base.packet,"C").ownTotals,project(base.scope,base.packet,"all").ownTotals);

  // Conversion parity diagnostic: weighted by observed positive traffic, never by shop count.
  const weighted=clone(base.packet);
  weighted.conversion.rows[0].values[0]=10;
  weighted.conversion.rows[1].values[0]=20;
  weighted.conversion.rows[2].values[0]=90;
  weighted.series.traffic.rows[0].values=Array(10).fill(10);
  weighted.series.traffic.rows[1].values=Array(10).fill(30);
  weighted.series.traffic.rows[2].values=Array(10).fill(500);
  eq(project(base.scope,weighted).ownTotals.planConv,{sourceStatus:"dated",observedWeightedReference:17.5,eligible:2,unknown:0,confirmed:null});
  eq(project(base.scope,weighted,"C").selectedTotals.planConv.observedWeightedReference,90);
  eq(project(base.scope,weighted,"C").ownTotals.planConv.observedWeightedReference,17.5);
  weighted.series.traffic.rows[0].values.fill(null);
  eq(project(base.scope,weighted).ownTotals.planConv,{sourceStatus:"dated",observedWeightedReference:20,eligible:1,unknown:1,confirmed:null});
  weighted.series.traffic.rows[1].values.fill(0);
  eq(project(base.scope,weighted).ownTotals.planConv,{sourceStatus:"dated",observedWeightedReference:null,eligible:0,unknown:2,confirmed:null});
  weighted.conversion.status="stale";weighted.conversion.period="2026-10";weighted.conversion.throughDay=0;
  weighted.conversion.rows.forEach(r=>r.values.fill(null));
  eq(project(base.scope,weighted).ownTotals.planConv,{sourceStatus:"stale",observedWeightedReference:null,eligible:0,unknown:2,confirmed:null});
  weighted.conversion.rows[0].values[0]=0;
  rejects(()=>project(base.scope,weighted));
  mutate("packet",p=>{delete p.series.traffic.rows;p.series.traffic["rows|status"]=[];delete p.series.traffic.status;});
  return n;
}
console.log('PASS '+testProject(projectReconciliation)+' assertions');

 // Independent boundary fixtures: no business formula change.
function boundaryRegression(project,reconcile,client){
 let checks=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,200))};
 const rejects=(fn,m)=>{let rejected=false;try{fn()}catch{rejected=true}eq(rejected,true,m)};
 const max=Number.MAX_SAFE_INTEGER;
 const fixture=(period,asOf,cutoff,own=["A","B"])=>{
  const scope={role:"RTT",period,asOf,cutoff,own,near:[],canPlan:false};
  const source=()=>({period,asOf,throughDay:cutoff,revision:"boundary-test",status:"dated",rows:own.map(code=>({code,identity:"exact",values:Array(cutoff).fill(0)}))});
  const packet={period,cutoff,sourceComplete:false,series:Object.fromEntries(["sim1c","traffic","simOp","inactive","active"].map(k=>[k,source()]))};
  const authority={role:scope.role,period,asOf,own,canPlan:false,nearGrants:[]};
  const e={role:scope.role,period,cutoff,canPlan:false,own:own.map(code=>({code,label:"Test "+code})),near:[],actions:{chart:true,card:true,text:true,xlsx:true}};
  return {scope,packet,authority,e};
 };
 for(const [period,day] of [["2026-02",28],["2028-02",29],["2100-02",28],["2000-02",29],["2027-04",30],["2027-12",31]]){
  const asOf=period+"-"+day;
  const {scope,packet}=fixture(period,asOf,day);
  eq(project(scope,packet).cutoff,day,"last valid day");
  rejects(()=>project({...scope,asOf:period+"-"+(day+1),cutoff:day+1},packet),"invalid date");
  rejects(()=>project({...scope,cutoff:day+1},packet),"cutoff exceeds asOf");
 }
 for(const metric of ["sim1c","traffic","simOp","inactive","active"]){
  for(const val of [NaN,Infinity,-Infinity,max+1,-max-1,"1",undefined]){
   const {scope,packet}=fixture("2028-02","2028-02-29",1);
   packet.series[metric].rows[0].values[0]=val;
   rejects(()=>project(scope,packet),"invalid number "+metric);
  }
  for(const value of [0,1,max]){
   const {scope,packet}=fixture("2028-02","2028-02-29",1);
   packet.series[metric].rows[0].values[0]=value;
   eq(project(scope,packet).ownTotals[metric].days[0].observedSubtotal,value,"valid boundary");
   packet.series[metric].rows[1].values[0]=max;
   if(value>0)rejects(()=>project(scope,packet),"subtotal overflow");
  }
  const {scope,packet}=fixture("2028-02","2028-02-29",1);
  packet.series[metric].rows[0].values[0]=-1;
  if(metric==="sim1c")eq(project(scope,packet).ownTotals.sim1c.days[0].observedSubtotal,-1,"signed actual preserved");
  else rejects(()=>project(scope,packet),"negative count");
 }
 for(const metric of ["sim1c","traffic","simOp","inactive","active"]){
  const {scope,packet,authority,e}=fixture("2028-02","2028-02-29",2,["A"]);
  packet.series[metric].rows[0].values=[max,1];
  const bundle={format:"reconciliation-audit-bundle-v1",projections:["all","A"].map(s=>reconcile(scope,packet,authority,null,s))};
  eq(client.read(bundle,e)!==null,true,"daily totals valid");
  eq(client.view(bundle,e,"A"),null,"monthly overflow rejected");
 }
 return checks;
}
console.log("numeric and calendar boundary checks",boundaryRegression(projectReconciliation,require('./management-reconciliation-refs-c2a.cjs').reconcile,require('./management-reconciliation-client-c2c.cjs')));

 // Characterization of actual saved server functions with fake Apps Script services. No live session or permissions changed.
function serverBoundaryRegression(code){
 let checks=0,sessionCases=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,200))};
 const take=(a,b)=>{const start=code.indexOf("function "+a+"("),end=code.indexOf("function "+b+"(",start+1);if(start<0||end<0)throw Error("server anchor "+a);return code.slice(start,end)};
 const session=take("q34SessionMode_","q34SessionPinMatch_");
 const now=1000000000,ttl=3600,token="11111111-1111-1111-1111-111111111111",epoch="22222222-2222-2222-2222-222222222222";
 const norm=x=>String(x??"").trim().toLowerCase().replace(/\s+/g," ");
 for(const [roleTitle,manager] of [["ТМ",true],["РТТ",true],["УТТ",true],["СП",false],["ПТТ",false],["НОВИЧОК",false]])for(const mutation of ["none","duplicate","reset","role","row","epoch","pin","salt","cache","expired","future","invalidToken","sessionFlag","guestFlag","systemFlag"]){
  const u={key:"test person",name:"Test Person",row:3,roleTitle,manager,reset:false};let access=[u],raw=null;
  const props=new Map([["Q34_SESSION_ENABLED","1"],["Q34_GUEST_ENABLED","1"],["Q34_SYSTEM_ENABLED","1"],["q34:session-epoch:v1:"+u.key,epoch],["pin:"+u.key,"a".repeat(64)],["salt","test-salt"]]);
  const stamps=new Map(),revision=x=>{const k=JSON.stringify(x);if(!stamps.has(k))stamps.set(k,String(stamps.size+1).padStart(64,"0"));return stamps.get(k)};
  const property={getProperty:k=>props.get(k)??null},cache={get:()=>raw},ctx={};
  const api=new Function("PropertiesService","CacheService","readAccessRaw_","norm_","tariffRevision_","CONFIG","Date", "let AUTH_LIVE_=false;"+session+";return {account:q34SessionAccount_,validate:q34SessionValidate_};")({getScriptProperties:()=>property},{getScriptCache:()=>cache},()=>access,norm,revision,{TOKEN_TTL:ttl},{now:()=>now});
  const account=api.account({},property,u.key);eq(!!account,true,"valid account");
  const rec={version:1,key:u.key,stamp:account.stamp,issued:now-1,expires:now-1+ttl*1000};
  if(mutation==="duplicate")access=[u,{...u,row:4}];
  if(mutation==="reset")access=[{...u,reset:true}];
  if(mutation==="role")access=[{...u,roleTitle:manager?"СП":"ТМ",manager:!manager}];
  if(mutation==="row")access=[{...u,row:4}];
  if(mutation==="epoch")props.set("q34:session-epoch:v1:"+u.key,token);
  if(mutation==="pin")props.set("pin:"+u.key,"b".repeat(64));
  if(mutation==="salt")props.set("salt","changed");
  if(mutation==="expired"){rec.expires=now;rec.issued=now-ttl*1000}
  if(mutation==="future"){rec.issued=now+1;rec.expires=rec.issued+ttl*1000}
  if(mutation==="sessionFlag")props.set("Q34_SESSION_ENABLED","0");
  if(mutation==="guestFlag")props.set("Q34_GUEST_ENABLED","0");
  if(mutation==="systemFlag")props.set("Q34_SYSTEM_ENABLED","0");
  raw=mutation==="cache"?null:JSON.stringify(rec);
  const out=api.validate({},mutation==="invalidToken"?"bad":token,ctx);sessionCases++;
  eq(!!out,mutation==="none","session result "+mutation);eq(Object.hasOwn(ctx,"access"),mutation==="none","context after validation");
 }
 const route=take("q34LegacyReportBlocked_","doPost");
 for(const enabled of [false,true]){const r=new Function("PropertiesService",route+";return {legacy:q34LegacyReportBlocked_,strict:q34SessionRouteAllowed_};")({getScriptProperties:()=>({getProperty:()=>enabled?"1":"0"})});
  eq(r.legacy("recon_get"),enabled,"legacy quarantine");eq(r.strict("recon_get"),false,"legacy not strict");eq(r.strict("q34_recon_get"),false,"candidate route not registered");eq(r.strict("q34_scope_get"),true,"scope route registered");
 }
 const fresh=take("q34FreshContext_","q34Authorize_");
 for(const [roleTitle,manager] of [["ТМ",true],["СП",false],["РТТ",true],["УТТ",true],["ПТТ",false]])for(const title of ["KPI ОСС декабрь 26","KPI ОСС январь 27"]){
  const u={key:"test",roleTitle,manager};const fn=new Function("sessionUser_","kpiSpreadsheetIdRaw_","SpreadsheetApp","readScheduleRaw_","q34Territory_","rutFreshGrid_","sheetByName_",fresh+";return q34FreshContext_;")((ss,t,ctx)=>{ctx.access=[u];return u},()=>"synthetic-book",{openById:()=>({getName:()=>title})},()=>({cal:{year:2026,month:12}}),()=>{throw Error("reached territory")},()=>[],()=>null);
  if(!["ТМ","СП"].includes(roleTitle))eq(fn({},"x"),{error:"forbidden"},"local role not integrated");
  else if(title.includes("январь"))eq(fn({},"x"),{error:"source_unavailable"},"next month not integrated");
  else{let reached=false;try{fn({},"x")}catch(e){reached=e.message==="reached territory"}eq(reached,true,"December reaches territory")}
 }
 // Legacy shift characterization: multiple salon entries on the same day are counted separately.
 const schedule=take("readScheduleRaw_","sameSalon_");
 const grid=Array.from({length:5},()=>Array(40).fill(""));
 grid[0][4]="12";grid[0][7]="2026";grid[0][9]="1";grid[0][10]="2";
 for(const [r,s] of [[1,"Test A"],[3,"Test B"]]){grid[r][0]=s;grid[r][2]="№";grid[r+1][2]="1";grid[r+1][4]="Test Person";grid[r+1][9]="I";grid[r+1][10]="I";}
 const util={formatDate:(d,tz,k)=>({M:"12",yyyy:"2026",d:"2"})[k]};
 const sched=new Function("CONFIG","Utilities","norm_",schedule+";return readScheduleRaw_;")({SHEET_SCHEDULE:"synthetic"},util,norm);
 const result=sched({getSheetByName:()=>({getDataRange:()=>({getDisplayValues:()=>grid})}),getSpreadsheetTimeZone:()=>"Europe/Moscow"});
 eq(result.people["test person"].planned,4,"legacy four planned entries");eq(result.people["test person"].done,2,"legacy same-day entries counted twice");eq(result.people["test person"].left,2,"today remains");
 eq(Object.keys(result.people["test person"].days).length,2,"only two distinct days");
 const card=take("cardsByEmp_","cardsModel_"),loose=take("looseName_","creditRows_");
 const runCards=(ppl)=>new Function("salesModel_","readSchedule_","norm_","short_","EXTRA_CARDS_",loose+card+";return cardsByEmp_;")(()=>({empSalons:{"Test Person Third":{"Test A":true}},empDays:{"Test Person Third":{1:true}},ecards:{}}),()=>({people:ppl}),norm,x=>x,[{key:"test",title:"Test",dir:"test"}])({},{"test a":true})[0].rows[0].days;
 eq(runCards({"test person first":{done:2},"test person second":{done:5}}),5,"legacy last alias wins");
 eq(runCards({"test person second":{done:5},"test person first":{done:2}}),2,"legacy alias order dependence");
 eq(runCards({"test person first":{done:2},"test person third":{done:7}}),7,"exact match first");
 const plan=take("salonWord_","dlRankAvg_");
 const runPlan=mp=>new Function("norm_","planMonthMerged_",plan+";return dlMonthPlanFor_;")(norm,()=>mp)({},"Test 99");
 eq(runPlan({"test 1":{sim:10},"test 2":{sim:20}}).sim,10,"legacy first fuzzy salon");
 eq(runPlan({"test 2":{sim:20},"test 1":{sim:10}}).sim,20,"legacy fuzzy salon order dependence");
 return {checks,sessionCases};
}
console.log("server and legacy boundary characterization",serverBoundaryRegression(require('node:fs').readFileSync(require('node:path').join(__dirname,'..','Code.gs'),'utf8')));

 // Independently bound session/assignment/rights/calendar: synthetic server adapter inputs only.
function authorityRegression(auth,reconcile,client){
 let checks=0,cases=0,denials=0,views=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,200))};const ok=(a,m)=>eq(!!a,true,m),copy=x=>JSON.parse(JSON.stringify(x));
 const now=1000;
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const [period,day] of [["2026-12",31],["2027-02",28],["2028-02",29],["2027-04",30]])for(const right of [true,false])for(const nearEnabled of role==="TM"?[false]:[false,true]){
  const session={actor:"A",role,active:true,revision:"S",expiresAt:2000};
  const own=[{code:"X",label:"Test X",brand:"B1",owner:role==="TM"?"A":"TM1"},{code:"Y",label:"Test Y",brand:"B2",owner:role==="TM"?"A":"TM1"}];
  const assignment={actor:"A",role,revision:"R",book:"B",period,shops:own};
  const near=nearEnabled?[{code:"N",label:"Test N",brand:"B3",parent:"X",relation:"same-address-other-brand",allowed:true}]:[];
  const rights={actor:"A",role,sessionRevision:"S",assignmentRevision:"R",book:"B",period,expiresAt:2000,canPlan,actions:{chart:right,card:right,text:right,xlsx:right},near};
  const calendar={book:"B",period,asOf:period+"-"+day,cutoff:day};const request={selection:"all"},args=[request,session,assignment,rights,calendar,now];cases++;
  const r=auth.resolve(...args);ok(r,"valid independently bound scope");
  eq(r.scope.own,["X","Y"],"own only");eq(r.scope.near,near.map(n=>({code:n.code,parent:n.parent})),"explicit near");
  eq(r.expected.canPlan,canPlan,"plan explicit");eq(r.expected.actions,rights.actions,"actions explicit");
  const codes=[...r.scope.own,...r.scope.near.map(n=>n.code)];
  const source=(scalar=false)=>({period,asOf:calendar.asOf,throughDay:day,revision:"synthetic-source",status:"dated",rows:codes.map((code,j)=>({code,identity:"exact",values:Array(scalar?1:day).fill(scalar?10:j+1)}))});
  const fields=["sim1c","traffic","simOp","inactive","active",...(canPlan?["plan"]:[])],packet={period,cutoff:day,sourceComplete:false,series:Object.fromEntries(fields.map(k=>[k,source()])),...(canPlan?{conversion:source(true)}:{})};
  const unverified=()=>({state:"unverified",period:null,asOf:null,revision:null,coveredCodes:null,values:null});
  const aggregates=role==="TM"?Object.fromEntries(["traffic",...(canPlan?["plan","planConv"]:[])].map(k=>[k,unverified()])):null;
  const bundle={format:"reconciliation-audit-bundle-v1",projections:["all",...codes].map(s=>reconcile(r.scope,packet,r.authority,aggregates,s))};
  for(const selection of ["all",...codes]){const rr=auth.resolve({selection},...args.slice(1));ok(rr,"valid selection");const v=client.view(bundle,rr.expected,selection);ok(v,"actual projected view");views++;eq(v.days.length,day,"calendar");eq(v.actions,rights.actions,"actions projection");eq(Object.hasOwn(v.series,"plan"),canPlan,"plan projection");eq(v.ownTotals.sim1c.days[0].observedSubtotal,3,"near not in own total");if(selection==="N")eq(v.selectedTotals===undefined?v.series.sim1c[0].value:v.selectedTotals.sim1c.days[0].observedSubtotal,3,"near separate")}
  const deny=(index,mutation)=>{const a=copy(args);mutation(a[index]);eq(auth.resolve(...a),null,"deny input "+index);denials++};
  for(const k of ["role","actor","canPlan","book","period","near","actions"])deny(0,x=>x[k]="injected");
  deny(0,x=>x.selection="foreign");deny(1,x=>x.active=false);deny(1,x=>x.expiresAt=now);deny(1,x=>x.role="SP");deny(1,x=>x.revision="changed");
  deny(2,x=>x.actor="foreign");deny(2,x=>x.role="SP");deny(2,x=>x.book="other");deny(2,x=>x.period="2025-01");deny(2,x=>x.revision="changed");deny(2,x=>x.shops.push(copy(x.shops[0])));deny(2,x=>x.shops[1].label="test x");deny(2,x=>x.shops[0].code="");
  deny(3,x=>x.actor="foreign");deny(3,x=>x.role="SP");deny(3,x=>x.sessionRevision="other");deny(3,x=>x.assignmentRevision="other");deny(3,x=>x.book="other");deny(3,x=>x.period="2025-01");deny(3,x=>x.expiresAt=now);deny(3,x=>x.canPlan="true");deny(3,x=>x.actions.text="true");deny(3,x=>x.actions.extra=true);
  deny(4,x=>x.period="2027-13");deny(4,x=>x.asOf=period+"-"+(day+1));deny(4,x=>x.cutoff=day+1);deny(4,x=>x.book="other");
  if(nearEnabled){deny(3,x=>x.near[0].allowed=false);deny(3,x=>x.near[0].parent="foreign");deny(3,x=>x.near[0].brand="B1");deny(3,x=>x.near[0].brand="b1");deny(3,x=>x.near[0].relation="same-name");deny(3,x=>x.near[0].code="X");deny(3,x=>x.near.push(copy(x.near[0])))}
  else {deny(0,x=>x.selection="N");if(role==="TM")deny(3,x=>x.near=[{code:"N",label:"Test N",brand:"B3",parent:"X",relation:"same-address-other-brand",allowed:true}])}
  eq(auth.resolve(...args).scope,r.scope,"no mutation");
 }
 const rows=[{id:"1",name:"Test Person One"},{id:"2",name:"Test Person Two"}];
 for(const r of rows){eq(auth.resolveIdentity(rows,r),r,"exact pair");eq(auth.resolveIdentity(rows.slice().reverse(),r),r,"order independent");eq(auth.resolveIdentity(rows,{id:r.id,name:"Test Person"}),null,"no alias");eq(auth.resolveIdentity([...rows,{id:"3",name:r.name.toLowerCase()}],r),null,"duplicate name");eq(auth.resolveIdentity([...rows,{id:r.id,name:"Other"}],r),null,"duplicate id")}
 eq(auth.resolveIdentity(rows,{id:"1",name:"Test Person Two"}),null,"conflicting pair");
 eq(auth.resolveIdentity(rows,{id:"missing",name:"Test Person One"}),null,"missing id");
 return {checks,cases,denials,views};
}
console.log("independent authority boundary",authorityRegression(require('./management-reconciliation-authority-d12.cjs'),require('./management-reconciliation-refs-c2a.cjs').reconcile,require('./management-reconciliation-client-c2c.cjs')));

 // Paired source reads and independently renewed context. No network or real session.
async function guardedSourceRegression(server,client){
 let checks=0,cases=0,denials=0,views=0,reads=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,200))};const ok=(a,m)=>eq(!!a,true,m),copy=x=>JSON.parse(JSON.stringify(x));
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const [period,day] of [["2026-12",31],["2027-02",28],["2028-02",29],["2027-04",30]])for(const nearEnabled of role==="TM"?[false]:[false,true]){
  const own=[{code:"X",label:"Test X",brand:"B1",owner:role==="TM"?"A":"TM1"},{code:"Y",label:"Test Y",brand:"B2",owner:role==="TM"?"A":"TM1"}],near=nearEnabled?[{code:"N",label:"Test N",brand:"B3",parent:"X",relation:"same-address-other-brand",allowed:true}]:[];
  const session={actor:"A",role,active:true,revision:"S",expiresAt:2000},assignment={actor:"A",role,revision:"R",book:"private-book",period,shops:own},rights={actor:"A",role,sessionRevision:"S",assignmentRevision:"R",book:"private-book",period,expiresAt:2000,canPlan,actions:{chart:true,card:true,text:true,xlsx:true},near},calendar={book:"private-book",period,asOf:period+"-"+day,cutoff:day};
  const context={session,assignment,rights,calendar,sourceRevision:"private-snapshot"},codes=[...own.map(s=>s.code),...near.map(s=>s.code)];
  const series=(scalar=false)=>({period,asOf:calendar.asOf,throughDay:day,revision:"private-metric-revision",status:"dated",rows:codes.map((code,j)=>({code,identity:"exact",values:Array(scalar?1:day).fill(scalar?10:j+1)}))});
  const fields=["sim1c","traffic","simOp","inactive","active",...(canPlan?["plan"]:[])],packet={period,cutoff:day,sourceComplete:false,series:Object.fromEntries(fields.map(k=>[k,series()])),...(canPlan?{conversion:series(true)}:{})};
  const unknown=()=>({state:"unverified",period:null,asOf:null,revision:null,coveredCodes:null,values:null});
  const source={book:calendar.book,revision:context.sourceRevision,packet,aggregates:role==="TM"?Object.fromEntries(["traffic",...(canPlan?["plan","planConv"]:[])].map(k=>[k,unknown()])):null};
  function factory(mode="none"){
   let c=0,s=0,clock=1000,alive=true;const original=JSON.stringify([context,source]);
   return {counts:()=>[c,s],untouched:()=>JSON.stringify([context,source])===original,providers:{
    now:()=>clock,current:()=>alive,
    async readContext(){c++;reads++;const a=copy(context);
     if(mode==="revoked"&&c===2)a.session.active=false;
     if(mode==="expired"&&c===3)clock=2000;
     if(mode==="assignment"&&c===2){a.assignment.revision="changed";a.rights.assignmentRevision="changed"}
     if(mode==="assignmentSameRevision"&&c===3)a.assignment.shops[0].owner="changed";
     if(mode==="plan"&&c===3)a.rights.canPlan=!canPlan;
     if(mode==="action"&&c===3)a.rights.actions.text=false;
     if(mode==="period"&&c===2){a.calendar.period="2029-01";a.calendar.asOf="2029-01-31";a.assignment.period=a.rights.period=a.calendar.period}
     if(mode==="sourceRevision"&&c===3)a.sourceRevision="changed";
     if(mode==="sessionRevision"&&c===3){a.session.revision="new";a.rights.sessionRevision="new"}
     if(mode==="contextError"&&c===2)throw Error("private diagnostic");
     if(mode==="contextCancel"&&c===3)alive=false;
     if(mode==="nearRevoked"&&c===3)a.rights.near=[];
     if(mode==="reordered"&&c>1)return Object.fromEntries(Object.entries(a).reverse());
     return a;
    },
    async readSource(snap){s++;reads++;eq(snap.book,calendar.book,"trusted book");eq(snap.revision,context.sourceRevision,"trusted snapshot revision");eq(snap.scope.own,["X","Y"],"source scoped");eq(snap.scope.canPlan,canPlan,"source plan rights");snap.scope.own.push("injected");const a=copy(source);
     if(mode==="badBook"&&s===1)a.book="foreign";
     if(mode==="revision"&&s===2)a.revision="changed";
     if(mode==="value"&&s===2)a.packet.series.sim1c.rows[0].values[0]=99;
     if(mode==="foreign" )a.packet.series.sim1c.rows.push({code:"foreign",identity:"exact",values:Array(day).fill(1)});
     if(mode==="sourceError"&&s===2)throw Error("private diagnostic");
     if(mode==="sourceCancel"&&s===1)alive=false;
     if(mode==="getter"){Object.defineProperty(a.packet,"period",{enumerable:true,get(){throw Error("getter executed")}})}
     if(mode==="reordered"&&s===2)return Object.fromEntries(Object.entries(a).reverse());
     return a;
    }
   }}
  }
  for(const selection of ["all",...codes])for(const mode of ["none","reordered"]){const f=factory(mode);const r=await server.read({selection},f.providers);cases++;
   eq(r.state,"ready","positive "+mode);eq(f.counts(),[3,2],"paired context/source");ok(f.untouched(),"original unchanged");eq(r.selection,selection,"selection");
   const v=client.view(r.bundle,r.scope,selection);ok(v,"valid projected view");views++;eq(v.days.length,day,"days");eq(v.ownTotals.sim1c.days[0].observedSubtotal,3,"own sum");eq(Object.hasOwn(v.series,"plan"),canPlan,"plan");
   const txt=JSON.stringify(r);for(const secret of ["private-book","private-snapshot","private-metric-revision","sessionRevision","assignmentRevision","expiresAt"])eq(txt.includes(secret),false,"no private metadata");
  }
  const events=[["revoked","scope_changed"],["expired","scope_changed"],["assignment","scope_changed"],["assignmentSameRevision","scope_changed"],["plan","scope_changed"],["action","scope_changed"],["period","scope_changed"],["sourceRevision","scope_changed"],["sessionRevision","scope_changed"],["contextError","source_unavailable"],["contextCancel","scope_changed"],["badBook","source_unavailable"],["revision","source_changed"],["value","source_changed"],["foreign","source_unavailable"],["sourceError","source_unavailable"],["sourceCancel","scope_changed"],["getter","source_unavailable"],...(nearEnabled?[["nearRevoked","scope_changed"]]:[])];
  for(const [mode,error] of events){const f=factory(mode);const r=await server.read({selection:"all"},f.providers);cases++;denials++;eq(r,{error},"fail closed "+mode);ok(f.untouched(),"original unchanged on denial")}
  for(const req of [{selection:"foreign"},{selection:"all",role:"TM"},{selection:"all",period:"2029-01"},null]){const f=factory();const r=await server.read(req,f.providers);cases++;denials++;eq(r,{error:req?.selection==="foreign"?"forbidden":"invalid_request"},"request rejection");eq(f.counts()[1],0,"no data read")}
 }
 return {checks,cases,denials,views,reads};
}
guardedSourceRegression(require('./management-reconciliation-server-d13.cjs'),require('./management-reconciliation-client-c2c.cjs')).then(x=>console.log("guarded server source lifecycle",x)).catch(e=>{console.error(e);process.exitCode=1;});

 // Registry-bound source evidence, with actual source model/client/controller. Synthetic readers only.
async function sourceAdapterRegression(adapter,server,auth,client,code){
 let checks=0,cases=0,views=0,denials=0,unknownCells=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,200))};const ok=(a,m)=>eq(!!a,true,m),copy=x=>JSON.parse(JSON.stringify(x));
 const books={DATA:"D".repeat(30),SYSTEM:"S".repeat(30),BONUS:"B".repeat(30),KPI:"K".repeat(30)},excluded=["P".repeat(30)];
 const start=code.indexOf("function q34SourceRegistryParse_("),end=code.indexOf("function q34SourceLinksRead_",start);if(start<0||end<0)throw Error("registry anchor");
 const legacy=new Function("CONFIG",code.slice(start,end)+";return q34SourceRegistryParse_;")({SPREADSHEET_ID:excluded[0]});
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const [period,day] of [["2026-12",31],["2027-02",28],["2028-02",29],["2027-04",30]])for(const mode of ["dated","partial","stale","undated","missing","ambiguous"]){
  const reg={version:1,environment:"audit",period,sources:books},raw=JSON.stringify(reg),config=adapter.registry(raw,excluded);ok(config,"valid registry");eq(config,reg,"registry contents");ok(legacy(raw),"actual registry parser agrees");
  for(const bad of [{...reg,environment:"production"},{...reg,period:"2027-13"},{...reg,sources:{...books,DATA:books.KPI}},{...reg,sources:{...books,DATA:excluded[0]}},{...reg,sources:{...books,DATA:"https://bad"}},{...reg,extra:true}]){eq(adapter.registry(JSON.stringify(bad),excluded),null,"bad registry");eq(legacy(JSON.stringify(bad)),null,"actual registry parser rejects");denials++}
  const session={actor:"A",role,active:true,revision:"S",expiresAt:2000},assignment={actor:"A",role,revision:"R",book:books.KPI,period,shops:[{code:"X",label:"Test X",brand:"B1",owner:role==="TM"?"A":"TM1"},{code:"Y",label:"Test Y",brand:"B2",owner:role==="TM"?"A":"TM1"}]};
  const rights={actor:"A",role,sessionRevision:"S",assignmentRevision:"R",book:books.KPI,period,expiresAt:2000,canPlan,actions:{chart:true,card:true,text:true,xlsx:true},near:role==="TM"?[]:[{code:"N",label:"Test N",brand:"B3",parent:"X",relation:"same-address-other-brand",allowed:true}]},calendar={book:books.KPI,period,asOf:period+"-"+day,cutoff:day},context={session,assignment,rights,calendar,sourceRevision:"snapshot"};
  const resolved=auth.resolve({selection:"all"},session,assignment,rights,calendar,1000);ok(resolved,"valid scope");
  const snapshot={book:books.KPI,revision:"snapshot",scope:resolved.scope},names=adapter.metrics(resolved.scope),codes=[...resolved.scope.own,...resolved.scope.near.map(x=>x.code)],binding={period,snapshotRevision:"snapshot",metrics:Object.fromEntries(names.map(k=>[k,{slot:k==="plan"||k==="planConv"?"KPI":"DATA",revision:"metric-"+k}]))};
  const ev=Object.fromEntries(names.map(k=>{
   const scalar=k==="planConv",named=role==="TM"&&["traffic","plan","planConv"].includes(k),affected=["traffic","simOp","inactive","active","planConv"].includes(k),status=affected&&["stale","undated","missing","ambiguous"].includes(mode)?mode:"dated",throughDay=status==="dated"?(mode==="partial"?day-1:day):0,p=status==="stale"?"2025-01":status==="dated"?period:null,asOf=status==="dated"?calendar.asOf:null;
   const rows=codes.filter(c=>mode!=="missing"||!affected||c!=="Y").map((c,i)=>({code:c,identity:mode==="ambiguous"&&affected?"ambiguous":"exact",values:Array.from({length:scalar?1:day},(_,j)=>j===0?0:scalar?10:i+1)}));
   return [k,{book:books[binding.metrics[k].slot],period:p,asOf,throughDay,revision:binding.metrics[k].revision,status,rows,aggregate:named?{state:"verified",period:p,asOf,revision:binding.metrics[k].revision,coveredCodes:mode==="partial"?["X"]:resolved.scope.own.slice(),values:Array.from({length:scalar?1:day},(_,j)=>j>=throughDay&&!scalar?null:scalar?10:5)}:null}];
  }));
  const r=adapter.adapt(snapshot,config,binding,ev);cases++;ok(r,"adapted source");
  const monthNames=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"],title=p=>"KPI ОСС "+monthNames[Number(p.slice(5))-1]+" "+p.slice(0,4)+" (рабочая)";
  const links={current:books.KPI,previous:"H".repeat(30)},metadata={current:{id:books.KPI,title:title(period)},previous:{id:links.previous,title:"KPI ОСС февраль 2026 (рабочая)"}};
  const guarded=(l=links,m=metadata,ex=excluded,rr=raw)=>adapter.adaptPeriodBound(snapshot,rr,ex,binding,ev,l,m);
  eq(guarded(),r,"period bound preserves current packet");
  eq(guarded(links,{...metadata,previous:null}),r,"missing historical book does not block current");
  eq(guarded(links,{...metadata,current:{id:books.KPI,title:"KPI ОСС февраль 2026 (рабочая)"}}),null,"wrong month current");
  eq(guarded(links,{...metadata,current:{...metadata.current,id:books.DATA}}),null,"foreign metadata");
  eq(guarded({...links,current:books.DATA},{...metadata,current:{...metadata.current,id:books.DATA}}),null,"link registry mismatch");
  eq(guarded({...links,previous:links.current},{...metadata,previous:metadata.current}),null,"ambiguous same workbook");
  eq(guarded(links,metadata,[...excluded,books.DATA]),null,"excluded book");
  eq(guarded(links,metadata,excluded,JSON.stringify({...reg,environment:"production"})),null,"production registry");
  eq(guarded(links,{...metadata,current:null}),null,"missing current metadata");
  const periodResponse=await server.read({selection:"all"},{now:()=>1000,current:()=>true,readContext:async()=>copy(context),readSource:async s=>adapter.adaptPeriodBound(s,raw,excluded,binding,ev,links,metadata)});
  eq(periodResponse.state,"ready","period-guarded server integration");
  eq(periodResponse.bundle.projections.length,1+codes.length,"period-guarded projection scope");
  const deniedPeriodResponse=await server.read({selection:"all"},{now:()=>1000,current:()=>true,readContext:async()=>copy(context),readSource:async s=>adapter.adaptPeriodBound(s,raw,excluded,binding,ev,links,{...metadata,current:null})});
  eq(deniedPeriodResponse,{error:"source_unavailable"},"missing period evidence fail closed");

  eq(r.packet.sourceComplete,false,"never confirmed");eq(Object.hasOwn(r.packet,"conversion"),canPlan,"plan only when authorized");
  for(const k of names){const actual=k==="planConv"?r.packet.conversion:r.packet.series[k],src=ev[k];eq(actual.rows.map(x=>x.code),codes,"exact scope");
   for(const row of actual.rows){const origin=src.rows.find(x=>x.code===row.code);for(let i=0;i<row.values.length;i++){const expected=src.status==="dated"&&origin?.identity==="exact"&&(k==="planConv"||i<src.throughDay)?origin.values[i]:null;eq(row.values[i],expected,"withhold unproven cells");if(expected===null)unknownCells++}}
   if(role==="TM"&&["traffic","plan","planConv"].includes(k))eq(r.aggregates[k].state,src.status==="dated"&&mode!=="partial"?"verified":"unverified","named coverage");
  }
  const resp=await server.read({selection:"all"},{now:()=>1000,current:()=>true,readContext:async()=>copy(context),readSource:async s=>adapter.adapt(s,config,binding,ev)});eq(resp.state,"ready","controller integration");
  for(const sel of ["all",...codes]){const v=client.view(resp.bundle,resp.scope,sel);ok(v,"client integration");views++;eq(v.days.length,day,"calendar");eq(Object.hasOwn(v.series,"plan"),canPlan,"plan scope")}
  const deny=(idx,fn)=>{const a=copy([snapshot,config,binding,ev]);fn(a[idx]);eq(adapter.adapt(...a),null,"deny evidence");denials++};
  deny(0,x=>x.book=books.DATA);deny(0,x=>x.scope.cutoff=day+1);deny(0,x=>x.scope.own.push("X"));deny(1,x=>x.period="2025-01");deny(1,x=>x.environment="production");deny(1,x=>x.version=2);deny(1,x=>delete x.sources.SYSTEM);deny(1,x=>x.sources.SYSTEM=x.sources.DATA);deny(1,x=>x.sources.SYSTEM="invalid");deny(1,x=>x.extra=true);deny(2,x=>x.snapshotRevision="changed");deny(2,x=>x.metrics.sim1c.slot="BONUS");deny(3,x=>x.sim1c.book=books.SYSTEM);deny(3,x=>x.sim1c.revision="changed");deny(3,x=>x.sim1c.rows.push(copy(x.sim1c.rows[0])));deny(3,x=>x.sim1c.rows[0].code="foreign");deny(3,x=>x.sim1c.rows[0].values[0]="0");deny(3,x=>x.sim1c.period="2025-01");deny(3,x=>x.sim1c.throughDay=day+1);
 }
 return {checks,cases,views,denials,unknownCells};
}
sourceAdapterRegression(require('./management-reconciliation-source-d14.cjs'),require('./management-reconciliation-server-d13.cjs'),require('./management-reconciliation-authority-d12.cjs'),require('./management-reconciliation-client-c2c.cjs'),require('node:fs').readFileSync(require('node:path').join(__dirname,'..','Code.gs'),'utf8')).then(x=>console.log("registry source adapter",x)).catch(e=>{console.error(e);process.exitCode=1;});

// Calendar link metadata guard: no IDs or titles returned from the guard.
function kpiPeriodRegression(adapter){
 let checks=0,cases=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,150))};
 const months=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"],links={current:"C".repeat(30),previous:"P".repeat(30)};
 for(const year of [2026,2027,2028])for(let month=1;month<=12;month++){
  const target=year+"-"+String(month).padStart(2,"0"),prev=new Date(Date.UTC(year,month-2,1));
  for(const style of ["short","long"])for(const actual of ["correct","february","same_month","wrong_id","missing","invalid_title","duplicate_link"]){
   const format=(y,m)=>"KPI ОСС "+months[m-1]+" "+(style==="short"?String(y).slice(-2):y)+" (рабочая)";
   const l={...links},m={current:{id:l.current,title:format(year,month)},previous:{id:l.previous,title:format(prev.getUTCFullYear(),prev.getUTCMonth()+1)}};
   let wanted={current:"title_matches_period",previous:"title_matches_period"};
   if(actual==="february"){m.previous.title=format(2026,2);if(!(prev.getUTCFullYear()===2026&&prev.getUTCMonth()===1))wanted.previous="period_mismatch"}
   if(actual==="same_month"){m.previous.title=m.current.title;wanted.previous="period_mismatch"}
   if(actual==="wrong_id"){m.previous.id=l.current;wanted.previous="unverified"}
   if(actual==="missing"){m.previous=null;wanted.previous="unverified"}
   if(actual==="invalid_title"){m.previous.title="KPI ОСС";wanted.previous="unverified"}
   if(actual==="duplicate_link"){l.previous=l.current;wanted={current:"ambiguous",previous:"ambiguous"}}
   eq(adapter.kpiPeriodStatus(target,l,m),wanted,"calendar link status");cases++;
   eq(Object.keys(adapter.kpiPeriodStatus(target,l,m)),["current","previous"],"no source identifiers");
  }
 }
 eq(adapter.kpiPeriodStatus("2027-13",links,{}),{current:"unverified",previous:"unverified"},"invalid month");
 return {checks,cases};
}
console.log("KPI link period guard",kpiPeriodRegression(require('./management-reconciliation-source-d14.cjs')));

// Separate diagnostic; exact signed minor-unit conservation and source-line duplicate rejection.
function shiftAttributionRegression(diag){
 let checks=0,cases=0,denials=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,200))};const ok=(a,m)=>eq(!!a,true,m),copy=x=>JSON.parse(JSON.stringify(x));
 for(const role of ["TM","RTT","UTT"])for(const [period,dim] of [["2027-02",28],["2028-02",29],["2027-04",30],["2027-12",31]])for(const cutoff of [0,1,7,dim])for(const amount of [-100,0,100,Number.MAX_SAFE_INTEGER])for(const selection of ["all","X","Y"]){
  const scope={period,role,own:["X","Y"],staff:[{id:"employee-a",shops:["X","Y"]},{id:"employee-b",shops:["X","Y"]},{id:"employee-c",shops:["X"]},{id:"employee-d",shops:["X"]}],canDiagnose:true};
  const day=Math.max(1,cutoff),request={selection},packet={period,asOf:period+"-"+String(day).padStart(2,"0"),receiptCutoff:cutoff,scheduleBeforeDay:day,sourceComplete:false,
   shifts:[{employee:"employee-a",shop:"X",day:1},{employee:"employee-a",shop:"Y",day:1},{employee:"employee-a",shop:"X",day:dim},{employee:"employee-b",shop:"X",day:1}],
   primaryHours:[{employee:"employee-a",shop:"X",minutes:60},{employee:"employee-a",shop:"Y",minutes:120},{employee:"employee-b",shop:"X",minutes:60},{employee:"employee-b",shop:"Y",minutes:60},{employee:"employee-d",shop:"Y",minutes:60}],
   observations:[]};
  const rows=[["employee-a","X","phones",amount,"1"],["employee-a","Y","acc",-10,"2"],["employee-b","X","serv",0,"3"],["employee-c","X","sim",2,"4"],["employee-d","X","ins",-5,"5"],[null,"Y","serv",3,"6"],["employee-c","Y","ins",7,"7"]];
  if(cutoff)packet.observations=rows.map(([employee,shop,metric,value,lineId])=>({employee,shop,metric,value,lineId,day:cutoff}));
  const r=diag(scope,packet,request);ok(r,"valid diagnostic");cases++;
  eq(r.auditOnly,true,"audit only");eq(r.payrollConfirmed,false,"not payroll");eq(r.shift.confirmedWorkedShifts,null,"attendance unknown");eq(r.receiptCutoff,cutoff,"receipt cutoff");eq(r.scheduleBeforeDay,day,"schedule cutoff");
  const chosen=selection==="all"?["X","Y"]:[selection];eq(r.cells.map(x=>x.shop),chosen,"scope");
  const selected=packet.observations.filter(x=>chosen.includes(x.shop));
  for(const t of r.totals){const q=selected.filter(x=>x.metric===t.metric);eq(t.receiptLocal,q.length?q.reduce((n,x)=>n+x.value,0):null,"local source total");eq(t.observations,q.length,"observation count");eq(BigInt(t.receiptLocal??0).toString(),(BigInt(t.primaryWithinSelection??0)+BigInt(t.unresolved??0)).toString(),"exact conservation");
   const cs=r.cells.map(c=>c.metrics.find(m=>m.metric===t.metric));eq(cs.flatMap(c=>c.states).reduce((n,x)=>n+x.count,0),q.length,"state count");
   for(const c of cs){eq(BigInt(c.receiptLocal??0).toString(),c.states.reduce((n,x)=>n+BigInt(x.value??0),0n).toString(),"state conservation")}
  }
  if(cutoff&&chosen.includes("X")){const x=r.cells.find(x=>x.shop==="X"),phones=x.metrics[0];eq(phones.states.find(s=>s.state=== (selection==="X"?"outside_selection":"moved")).count,1,"cross-salon allocation");eq(x.metrics[2].states.find(s=>s.state==="ambiguous_primary").count,1,"tie");eq(x.metrics[3].states.find(s=>s.state==="missing_primary").count,1,"missing primary");eq(x.metrics[4].states.find(s=>s.state==="unverified_roster").count,1,"unverified destination")}
  if(cutoff&&chosen.includes("Y")){const y=r.cells.find(x=>x.shop==="Y");eq(y.metrics[2].states.find(s=>s.state==="missing_identity").count,1,"missing identity");eq(y.metrics[4].states.find(s=>s.state==="unverified_roster").count,1,"unverified origin")}
  eq(r.shift.plannedEntries,selection==="all"?4:selection==="X"?3:1,"entry count");eq(r.shift.plannedDates,selection==="all"?3:selection==="X"?3:1,"unique days");eq(r.shift.duplicatePastDateEmployees,selection==="all"&&day>1?1:0,"duplicate day");
  const txt=JSON.stringify(r);for(const n of ["employee-a","employee-b","employee-c","employee-d","lineId","minutes"])eq(txt.includes(n),false,"redacted output");
  const reversed=copy(packet);for(const k of ["shifts","primaryHours","observations"])reversed[k].reverse();eq(diag(scope,reversed,request),r,"order independent");
  const deny=(idx,fn)=>{const a=copy([scope,packet,request]);fn(a[idx]);eq(diag(...a),null,"deny malformed "+idx);denials++};
  deny(0,x=>x.canDiagnose=false);deny(0,x=>x.own.push("X"));deny(0,x=>x.staff.push(copy(x.staff[0])));deny(1,x=>x.sourceComplete=true);deny(1,x=>x.period="2025-01");deny(1,x=>x.receiptCutoff=day+1);deny(1,x=>x.scheduleBeforeDay=0);deny(1,x=>x.shifts[0].day=dim+1);deny(1,x=>x.shifts.push(copy(x.shifts[0])));deny(1,x=>x.primaryHours.push(copy(x.primaryHours[0])));deny(2,x=>x.selection="foreign");
  if(cutoff){deny(1,x=>x.observations.push(copy(x.observations[0])));deny(1,x=>x.observations[0].value=0.1);deny(1,x=>x.observations[0].employee="foreign");deny(1,x=>x.observations[0].shop="foreign");deny(1,x=>x.observations[0].day=cutoff+1);deny(1,x=>x.observations.push({...x.observations[0],metric:"sim",shop:"Y"}));}
 }
 const scope={period:"2027-12",role:"TM",own:["X"],staff:[{id:"e",shops:["X"]}],canDiagnose:true},packet={period:scope.period,asOf:"2027-12-01",receiptCutoff:1,scheduleBeforeDay:1,sourceComplete:false,shifts:[],primaryHours:[{employee:"e",shop:"X",minutes:1}],observations:[{lineId:"a",employee:"e",shop:"X",day:1,metric:"phones",value:Number.MAX_SAFE_INTEGER},{lineId:"b",employee:"e",shop:"X",day:1,metric:"phones",value:1}]};
 eq(diag(scope,packet,{selection:"all"}),null,"overflow rejected");
 packet.observations.push({...packet.observations[1],lineId:"c",value:-1});ok(diag(scope,packet,{selection:"all"}),"exact cancellation without intermediate rounding");
 packet.observations.push({...packet.observations[0],metric:"acc",value:1});ok(diag(scope,packet,{selection:"all"}),"same source line distinct legitimate direction");
 return {checks,cases,denials};
}
console.log("shift attribution diagnostic",shiftAttributionRegression(require('./management-shift-attribution-d18.cjs').diagnose));

// Provenance-bound exact monetary adapter; real legacy classification comparator, synthetic source IDs.
function shiftSourceRegression(adapter,diag,code){
 let checks=0,cases=0,denials=0,decimalCases=0;const eq=(a,b,m)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+" "+JSON.stringify([a,b]).slice(0,200))};const ok=(a,m)=>eq(!!a,true,m),copy=x=>JSON.parse(JSON.stringify(x));
 for(const [x,scale,want] of [["0",2,0],["-0,00",2,0],["1.23",2,123],["-1,23",2,-123],["1 234,56",2,123456],["1\u00a0234.56",2,123456],["1\u202f234.5600",2,123456],["+0.01",2,1],["90071992547409.91",2,Number.MAX_SAFE_INTEGER],["90071992547409.92",2,null],["-90071992547409.91",2,-Number.MAX_SAFE_INTEGER],["1.001",2,null],["1.000",2,100],["1.1",0,null],["1.00",0,1],["1 23",2,null],["1e3",2,null],["1,234.56",2,null],["#N/A",2,null],["",2,null],[null,2,null],[0.12,2,12],[0.1+0.2,2,null],[Infinity,2,null],[Number.MAX_SAFE_INTEGER,2,null],["10",1,null]]){eq(adapter.units(x,scale),want,"exact decimal");decimalCases++}
 for(let cents=-10000;cents<=10000;cents++){const a=Math.abs(cents),s=(cents<0?"-":"")+Math.floor(a/100)+"."+String(a%100).padStart(2,"0");eq(adapter.units(s,2),cents,"cent roundtrip");eq(adapter.units(s.replace(".",","),2),cents,"comma roundtrip");decimalCases+=2}
 const take=n=>{const a=code.indexOf("function "+n+"("),b=code.indexOf("\nfunction ",a+1);if(a<0||b<0)throw Error(n);return code.slice(a,b)};
 const raw=code.match(/^const RAW_ = .*$/m)[0],legacy=new Function([raw,...["words_","lcase_","isPhoneRow_","saleFlags_"].map(take)].join("\n")+";return {flags:saleFlags_,phone:isPhoneRow_,owner:RAW_.TM};")();
 for(const role of ["TM","RTT","UTT"])for(const [period,dim] of [["2027-02",28],["2028-02",29],["2027-04",30],["2027-12",31]])for(const cutoff of [0,1,7,dim])for(const amount of ["-100.01","0","12 345,67","90071992547409.91"])for(const selection of ["all","X","Y"]){
  const scope={period,role,own:["X","Y"],staff:[{id:"e1",shops:["X","Y"]},{id:"e2",shops:["X"]}],canDiagnose:true},request={selection},day=Math.max(1,cutoff);
  const packet={period,asOf:period+"-"+String(day).padStart(2,"0"),receiptCutoff:cutoff,scheduleBeforeDay:day,sourceComplete:false,provenance:{period,revision:"revision",lineIdentity:"verified_upstream_line_id",employeeIdentity:"verified_upstream_employee_id",amountEncoding:"exact_decimal_lexeme",scopeVerified:true},shifts:[{employee:"e1",shop:"X",day:1},{employee:"e1",shop:"Y",day:1}],primaryHours:[{employee:"e1",shop:"Y",minutes:60}],exclusions:[{product:"SIM excluded",flag:1},{product:"SIM blank",flag:null}],receipts:[]};
  const rows=[["e1","X","Телефоны и планшеты","Телефон",amount,"1"],["e1","Y","Аксессуары","Кабель","-12.34","1"],["e2","X","Услуги","Услуга ЦУП","100","1"],["e2","X","Услуги","Услуга обычная","0","1"],["e1","X","Сим-карты","SIM excluded","100","1"],["e1","Y","Сим-карты","SIM blank","0","-1"],[null,"Y","Страхование и защита","Страховка","1.00","1"],["e1","X","нет","Книга","1.00","1"]];
  if(cutoff)packet.receipts=rows.map(([employee,shop,group,product,amount,quantity],i)=>({lineId:"l"+i,employee,shop,day:cutoff,group,product,amount,quantity}));
  const r=adapter.read(scope,packet,request);ok(r,"valid receipt adapter");cases++;
  const obs=[],excl=Object.fromEntries(packet.exclusions.map(x=>[x.product.toLowerCase(),x.flag]));
  for(const x of packet.receipts){const f=legacy.flags({g:x.group,n:x.product,tm:legacy.owner},excl),add=(metric,value)=>obs.push({lineId:x.lineId,employee:x.employee,shop:x.shop,day:x.day,metric,value});const a=adapter.units(x.amount,2),q=adapter.units(x.quantity,0);if(legacy.phone({g:x.group,n:x.product})&&f.tm)add("phones",a);if(x.group==="Аксессуары")add("acc",a);if(x.group==="Услуги"&&f.serv)add("serv",a);if(x.group==="Сим-карты"&&f.simOk)add("sim",q);if(x.group==="Страхование и защита")add("ins",a)}
  eq(r,diag(scope,{period,asOf:packet.asOf,receiptCutoff:cutoff,scheduleBeforeDay:day,sourceComplete:false,shifts:packet.shifts,primaryHours:packet.primaryHours,observations:obs},request),"actual legacy directional classification parity");
  const deny=(idx,fn)=>{const a=copy([scope,packet,request]);fn(a[idx]);eq(adapter.read(...a),null,"deny provenance/input");denials++};
  deny(0,x=>x.canDiagnose=false);deny(1,x=>x.provenance.lineIdentity="receipt_number");deny(1,x=>x.provenance.lineIdentity="row_position");deny(1,x=>x.provenance.employeeIdentity="normalized_name");deny(1,x=>x.provenance.amountEncoding="binary_float");deny(1,x=>x.provenance.period="2025-01");deny(1,x=>x.provenance.scopeVerified=false);deny(1,x=>x.sourceComplete=true);deny(1,x=>x.exclusions.push({product:"SIM excluded",flag:0}));deny(2,x=>x.selection="foreign");
  if(cutoff){deny(1,x=>x.receipts.push(copy(x.receipts.at(-1))));deny(1,x=>x.receipts[0].lineId="");deny(1,x=>x.receipts[0].amount=1);deny(1,x=>x.receipts[0].quantity="1.5");deny(1,x=>x.receipts[0].amount="0.001");deny(1,x=>x.receipts[0].shop="foreign");deny(1,x=>x.receipts[0].employee="unknown");deny(1,x=>x.receipts[0].day=cutoff+1);
   const other=copy(packet);other.receipts.push({...other.receipts.at(-1),lineId:"distinct"});eq(adapter.read(scope,other,request),r,"distinct legitimate line not silently deduplicated; irrelevant group retained outside metric");
  }
 }
 return {checks,cases,denials,decimalCases};
}
console.log("shift source adapter",shiftSourceRegression(require('./management-shift-source-d19.cjs'),require('./management-shift-attribution-d18.cjs').diagnose,require('node:fs').readFileSync(require('node:path').join(__dirname,'..','Code.gs'),'utf8')));

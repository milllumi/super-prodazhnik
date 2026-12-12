'use strict';
function runConsole(source){
 return (async()=>{
 let checks=0;const eq=(a,b)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('console '+checks+' '+JSON.stringify([a,b]))};
 const nodes=new Map(),events={},timers=new Map(),requests=[];let clock=1000,timerId=0;
 function node(tag){return {tag,children:[],textContent:'',disabled:false,value:'',handlers:{},append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a;this.textContent=''},addEventListener(k,f){this.handlers[k]=f}}}
 for(const id of ['account','pin','status','login','check','logout','reportLoad','reportSalon','report','accessRead','accessData','accessSection','accessShop','accessIssue','accessRevoke','accessSummary','accessConfirm','accessCancel','monthLoad','monthShop','monthMetric','monthReport','selectedLoad','selectedTab','selectedShop','selectedReport'])nodes.set(id,node(id));
 const $=id=>nodes.get(id),doc={getElementById:$,createElement:node},Option=function(label,value){return {label,value}};
 const send=(url,opt)=>{if(url!=='/api/staging')throw Error('external');return new Promise(resolve=>requests.push({p:JSON.parse(opt.body),resolve}))};
 const fakeDate=function(t){return new Date(t)};fakeDate.now=()=>clock;const set=(f,delay)=>{timers.set(++timerId,{f,at:clock+delay});return timerId},clear=id=>timers.delete(id);
 new Function('document','Option','fetch','Date','setTimeout','clearTimeout','addEventListener',source)(doc,Option,send,fakeDate,set,clear,(k,f)=>events[k]=f);
 const tick=async()=>{for(let i=0;i<20;i++)await Promise.resolve()};
 const settle=async (idx,v,status=200)=>{requests[idx].resolve({ok:status<300,status,json:async()=>v});await tick()};
 const fire=(id,event='click')=>$(id).handlers[event]();
 const login=async(role,token,expires=10000)=>{$('account').value='demo-rtt';$('pin').value='0000';fire('login');await tick();const i=requests.length-1;eq(requests[i].p.action,'login');await settle(i,{ok:true,synthetic:true,role,token,expires});};
 const report={format:'staging-reconciliation-v1',auditOnly:true,productionReady:false,payrollConfirmed:false,filters:[{code:'all',label:'Всего'},{code:'001',label:'Демо А'}],selection:'all',selectionLabel:'Всего',days:['01.12.2026'],series:Object.fromEntries(['sim1c','traffic','simOp','active','inactive'].map(k=>[k,[{value:k==='sim1c'?0:null}]])),derived:{conversion:[null]},notice:'Тест',actions:{chart:false,card:false,text:false,xlsx:false}};
 await login('РТТ','a');eq($('reportLoad').disabled,false);fire('reportLoad');await tick();eq(requests.at(-1).p,{action:'reconciliation',token:'a',selection:'all'});await settle(requests.length-1,{ok:true,synthetic:true,report});eq($('reportSalon').disabled,false);eq($('report').children[2].children[1].children[0].children.map(x=>x.textContent),['01.12.2026','0','—','—','—','—','—']);
 $('reportSalon').value='001';fire('reportSalon','change');await tick();const pending=requests.length-1;fire('logout');await tick();eq($('report').children.length,0);eq($('reportLoad').disabled,true);await settle(pending,{ok:true,synthetic:true,report});eq($('report').children.length,0);await settle(requests.length-1,{ok:true,synthetic:true});
 await login('СП','b');eq($('reportLoad').disabled,true);const before=requests.length;fire('reportLoad');eq(requests.length,before);
 fire('logout');await tick();await settle(requests.length-1,{ok:true,synthetic:true});await login('УТТ','c',2000);fire('reportLoad');await tick();const late=requests.length-1;clock=2001;for(const [id,t] of [...timers])if(t.at<=clock){timers.delete(id);t.f()}eq($('report').children.length,0);eq($('reportLoad').disabled,true);eq($('status').textContent,'Тестовая сессия истекла');await settle(late,{ok:true,synthetic:true,report});eq($('report').children.length,0);
 await login('РТТ','d',5000);fire('reportLoad');await tick();await settle(requests.length-1,{ok:false,error:'invalid_session'},401);eq($('reportLoad').disabled,true);eq($('report').children.length,0);
 await login('РТТ','e',5000);fire('reportLoad');await tick();const hidden=requests.length-1;events.pagehide();await settle(hidden,{ok:true,synthetic:true,report});eq($('report').children.length,0);eq($('reportLoad').disabled,true);
 const access={format:'staging-access-v1',target:'fixture-sp',label:'Тестовый СП',revision:0,availableSalons:[{key:'fixture-a',name:'А'}],grant:null,history:[],synthetic:true,productionReady:false,affectsPermissions:false};
 await login('ТМ','tm',5000);eq($('accessRead').disabled,false);eq($('reportLoad').disabled,true);fire('accessRead');await tick();eq(requests.at(-1).p.action,'access_read');await settle(requests.length-1,{ok:true,synthetic:true,data:access});eq($('accessIssue').disabled,false);$('accessSection').value='dayres';$('accessShop').value='fixture-a';fire('accessIssue');await tick();eq(requests.at(-1).p.input.sections,['dayres']);eq($('accessConfirm').disabled,true);eq($('accessIssue').disabled,true);eq($('accessRead').disabled,true);const noDuplicate=requests.length;fire('accessIssue');fire('check');eq(requests.length,noDuplicate);const confirmation='a'.repeat(32),summary={action:'issue',employee:'Тестовый СП',sections:['dayres'],salons:['А'],until:100000};await settle(requests.length-1,{ok:true,synthetic:true,data:{status:'confirmation_required',confirmation,summary}});eq($('accessConfirm').disabled,false);eq($('accessSummary').textContent.includes('Тестовый СП'),true);fire('accessConfirm');await tick();eq(requests.at(-1).p,{action:'access_commit',token:'tm',confirmation,confirm:true});eq($('accessConfirm').disabled,true);const writing=requests.length-1;fire('logout');await tick();await settle(writing,{ok:true,synthetic:true,data:{status:'verified',revision:1}});eq($('accessData').children.length,0);eq($('accessRead').disabled,true);eq($('accessConfirm').disabled,true);await settle(requests.length-1,{ok:true,synthetic:true});
 await login('ТМ','tm2',5000);fire('accessRead');await tick();await settle(requests.length-1,{ok:true,synthetic:true,data:access});$('accessSection').value='dayres';$('accessShop').value='fixture-a';fire('accessIssue');await tick();await settle(requests.length-1,{ok:true,synthetic:true,data:{status:'confirmation_required',confirmation,summary}});fire('accessCancel');await tick();eq(requests.at(-1).p,{action:'access_cancel',token:'tm2'});eq($('accessCancel').disabled,true);await settle(requests.length-1,{ok:true,synthetic:true,data:{status:'cancelled'}});eq($('accessConfirm').disabled,true);eq($('status').textContent,'Подготовка отменена');
 const metric={monthly:0,plannedSubtotal:0,planComplete:true,observedSubtotal:0,observedCells:1,expectedCells:4,fact:null,pct:null,forecast:null};const monthly={format:'staging-month-v1',auditOnly:true,productionReady:false,payrollConfirmed:false,filters:[{code:null,label:'Все'},{code:'201',label:'Демо А'}],rows:[{name:'Демо А',code:'201',metric}],selectedTotal:metric,territoryTotal:metric,selection:null,metric:'phones',unit:'₽',notice:'Синтетический',rights:{text:false,xlsx:false,png:false}};
 eq($('monthLoad').disabled,false);fire('monthLoad');await tick();eq(requests.at(-1).p,{action:'month',token:'tm2',selection:null,metric:'phones'});eq($('accessRead').disabled,true);await settle(requests.length-1,{ok:true,synthetic:true,report:monthly});eq($('monthShop').disabled,false);eq($('monthReport').children[1].children[1].children[0].children.map(z=>z.textContent),['Демо А','0','—','0','1/4','—','—','—']);$('monthShop').value='201';$('monthMetric').value='sim';fire('monthMetric','change');await tick();eq(requests.at(-1).p,{action:'month',token:'tm2',selection:'201',metric:'sim'});const pendingMonth=requests.length-1;fire('logout');await tick();await settle(pendingMonth,{ok:true,synthetic:true,report:monthly});eq($('monthReport').children.length,0);eq($('monthLoad').disabled,true);await settle(requests.length-1,{ok:true,synthetic:true});
 await login('ТМ','tm3',5000);eq($('selectedLoad').disabled,false);fire('selectedLoad');await tick();eq(requests.at(-1).p,{action:'selected',token:'tm3',tab:'sales',selection:null});eq($('accessRead').disabled,true);eq($('monthLoad').disabled,true);const blocked=requests.length;fire('accessRead');fire('monthLoad');fire('check');eq(requests.length,blocked);
 const v={tab:'sales',selection:null,sourceComplete:false,productionReady:false,payrollConfirmed:false,actions:{text:false,xlsx:false},filters:[{code:'301',label:'А'}],notice:'Тест',tables:Array.from({length:11},()=>({title:'Тест',headers:['Значение'],rows:[[0],[null]]}))};await settle(requests.length-1,{ok:true,synthetic:true,report:v});eq($('selectedShop').disabled,false);eq($('selectedReport').children[2].children[1].children.map(z=>z.children[0].textContent),['0','—']);$('selectedTab').value='sim';fire('selectedTab','change');await tick();eq(requests.at(-1).p,{action:'selected',token:'tm3',tab:'sim',selection:null});const selectedPending=requests.length-1;fire('logout');await tick();await settle(selectedPending,{ok:true,synthetic:true,report:{...v,tab:'sim',tables:v.tables.slice(0,5)}});eq($('selectedReport').children.length,0);eq($('selectedLoad').disabled,true);await settle(requests.length-1,{ok:true,synthetic:true});
 await login('РТТ','race',5000);fire('reportLoad');await tick();const reconPending=requests.length-1,requestCount=requests.length;fire('check');fire('reportLoad');eq(requests.length,requestCount);eq($('reportLoad').disabled,true);eq($('check').disabled,true);
 await settle(reconPending,{ok:true,synthetic:true,report});eq($('report').children.length,3);eq($('reportLoad').disabled,false);eq($('check').disabled,false);
 fire('check');await tick();const checking=requests.length-1;eq(requests[checking].p,{action:'session',token:'race'});eq($('reportLoad').disabled,true);eq($('reportSalon').disabled,true);const duringCheck=requests.length;fire('reportLoad');fire('reportSalon','change');fire('check');eq(requests.length,duringCheck);
 await settle(checking,{ok:true,synthetic:true,role:'РТТ',expires:5000});eq($('reportLoad').disabled,false);eq($('reportSalon').disabled,false);eq($('report').children.length,3);
 fire('check');await tick();const staleCheck=requests.length-1;fire('logout');await tick();await settle(staleCheck,{ok:true,synthetic:true,role:'РТТ',expires:5000});eq($('reportLoad').disabled,true);eq($('report').children.length,0);await settle(requests.length-1,{ok:true,synthetic:true});
 await login('ТМ','race-tm',5000);fire('check');await tick();const tmCheck=requests.length-1;const tmCount=requests.length;fire('monthLoad');fire('selectedLoad');fire('accessRead');eq(requests.length,tmCount);eq($('monthLoad').disabled,true);eq($('selectedLoad').disabled,true);eq($('accessRead').disabled,true);
 await settle(tmCheck,{ok:true,synthetic:true,role:'ТМ',expires:5000});eq($('monthLoad').disabled,false);eq($('selectedLoad').disabled,false);eq($('accessRead').disabled,false);
 fire('accessRead');await tick();await settle(requests.length-1,{ok:true,synthetic:true,data:access});$('accessSection').value='dayres';$('accessShop').value='fixture-a';fire('accessIssue');await tick();await settle(requests.length-1,{ok:true,synthetic:true,data:{status:'confirmation_required',confirmation,summary}});const draftCount=requests.length;eq($('accessRead').disabled,true);fire('accessRead');eq(requests.length,draftCount);eq($('accessConfirm').disabled,false);fire('accessCancel');await tick();await settle(requests.length-1,{ok:true,synthetic:true,data:{status:'cancelled'}});eq($('accessRead').disabled,false);
 fire('selectedLoad');await tick();await settle(requests.length-1,{ok:true,synthetic:true,report:v});$('selectedTab').value='summary';fire('selectedTab','change');await tick();eq(requests.at(-1).p,{action:'selected',token:'race-tm',tab:'summary',selection:null});
 const summaryView={...v,tab:'summary',filters:[{code:'401',label:'Свод А'}],tables:v.tables.slice(0,1)};await settle(requests.length-1,{ok:true,synthetic:true,report:summaryView});eq($('selectedReport').children.length,3);eq($('selectedTab').value,'summary');$('selectedShop').value='401';fire('selectedShop','change');await tick();eq(requests.at(-1).p,{action:'selected',token:'race-tm',tab:'summary',selection:'401'});await settle(requests.length-1,{ok:true,synthetic:true,report:{...summaryView,selection:'401'}});eq($('selectedShop').value,'401');eq($('selectedReport').children.length,3);
 // Refuse to switch users until the old session is confirmed closed.
 $('account').value='demo-rtt';
 for(const [status,response] of [[503,{}],[401,{error:'gate_required'}],[200,{synthetic:true,ok:false}]]){
   const count=requests.length;
   fire('login');await tick();
   eq(requests.at(-1).p,{action:'logout',token:'race-tm'});
   eq($('selectedReport').children.length,0);
   await settle(count,response,status);
   eq(requests.length,count+1);eq($('accessRead').disabled,true);
 }
 fire('login');await tick();const first=requests.length-1;
 fire('login');await tick();const last=requests.length-1;
 eq(requests[last].p,{action:'logout',token:'race-tm'});
 await settle(first,{ok:true,synthetic:true});eq(requests.length,last+1);
 await settle(last,{error:'invalid_session'},401);
 eq(requests.at(-1).p.action,'login');
 await settle(requests.length-1,{ok:true,synthetic:true,role:'РТТ',token:'switched',expires:5000});
 eq($('reportLoad').disabled,false);eq($('monthLoad').disabled,true);
 fire('logout');await tick();await settle(requests.length-1,{},503);
 fire('login');await tick();eq(requests.at(-1).p,{action:'logout',token:'switched'});
 await settle(requests.length-1,{ok:true,synthetic:true});eq(requests.at(-1).p.action,'login');
 await settle(requests.length-1,{ok:true,synthetic:true,role:'ТМ',token:'gate',expires:5000});
 fire('accessRead');await tick();await settle(requests.length-1,{error:'gate_required'},401);
 eq($('accessRead').disabled,true);
 fire('login');await tick();eq(requests.at(-1).p,{action:'logout',token:'gate'});
 await settle(requests.length-1,{ok:true,synthetic:true});eq(requests.at(-1).p.action,'login');
 await settle(requests.length-1,{ok:true,synthetic:true,role:'ТМ',token:'session-failure',expires:5000});
 fire('check');await tick();await settle(requests.length-1,{},503);
 eq($('accessRead').disabled,true);fire('login');await tick();
 eq(requests.at(-1).p,{action:'logout',token:'session-failure'});
 return checks;
 })();
}
if(require.main===module)runConsole(require('node:fs').readFileSync(require('node:path').join(__dirname,'console.js'),'utf8')).then(n=>console.log('PASS '+n+' synthetic console lifecycle assertions')).catch(e=>{console.error(e);process.exitCode=1});
module.exports={runConsole};

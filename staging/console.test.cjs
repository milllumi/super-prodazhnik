'use strict';
function runConsole(source){
 return (async()=>{
 let checks=0;const eq=(a,b)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('console '+checks+' '+JSON.stringify([a,b]))};
 const nodes=new Map(),events={},timers=new Map(),requests=[];let clock=1000,timerId=0;
 function node(tag){return {tag,children:[],textContent:'',disabled:false,value:'',handlers:{},append(...a){this.children.push(...a)},replaceChildren(...a){this.children=a;this.textContent=''},addEventListener(k,f){this.handlers[k]=f}}}
 for(const id of ['account','pin','status','login','check','logout','reportLoad','reportSalon','report'])nodes.set(id,node(id));
 const $=id=>nodes.get(id),doc={getElementById:$,createElement:node},Option=function(label,value){return {label,value}};
 const send=(url,opt)=>{if(url!=='/api/staging')throw Error('external');return new Promise(resolve=>requests.push({p:JSON.parse(opt.body),resolve}))};
 const fakeDate={now:()=>clock},set=(f,delay)=>{timers.set(++timerId,{f,at:clock+delay});return timerId},clear=id=>timers.delete(id);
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
 return checks;
 })();
}
if(require.main===module)runConsole(require('node:fs').readFileSync(require('node:path').join(__dirname,'console.js'),'utf8')).then(n=>console.log('PASS '+n+' synthetic console lifecycle assertions')).catch(e=>{console.error(e);process.exitCode=1});
module.exports={runConsole};

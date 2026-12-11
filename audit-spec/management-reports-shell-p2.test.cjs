'use strict';
const ui=require('./management-reports-shell-p2.cjs'),{details}=require('./management-sales-details-c1d.cjs'),{tariffKpi}=require('./management-sim-kpi-b6b.cjs'),recon=require('./management-reconciliation-client-c2c.cjs'),{reconcile}=require('./management-reconciliation-refs-c2a.cjs'),engine=require('../q34-preview-export.js');
function run(){
 let checks=0,cases=0;const ck=(x,m)=>{checks++;if(!x)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),clone=x=>JSON.parse(JSON.stringify(x));
 function fixture(role,plan,day,rights){
 const shops=[{code:"A",name:"Демо <img>",brand:"т2"},{code:"B",name:"Демо Б",brand:"мтс"}],period="2026-12",asOf=String(day).padStart(2,"0")+".12.2026",roles={TM:"ТМ",RTT:"РТТ",UTT:"УТТ"},ownerTag="private-owner",ids=["phones","acc","serv","sim","ins"];
 const s={role,period,shops,canPlan:plan,tabs:{sales:true,sim:true,recon:true},actions:Object.fromEntries(["sales","sim","recon"].map(k=>[k,{text:rights,xlsx:rights}]))};
 const sales={scope:{period,role:roles[role],shops,ownerTag,canDetails:true,canPlan:plan,receiptAsOf:asOf,planAsOf:plan?asOf:null},packet:{period,asOf,day,sourceComplete:false,receipts:shops.map((z,i)=>({shop:z.code,ownerTag,day,group:"Телефоны и планшеты",product:"Демо",quantity:i,amount:i?10:0})),exclusions:[],plan:plan?{asOf,basisDay:day,weights:Array(31).fill(.03),cumulative:Array(31).fill(.4),shops:shops.map(z=>({shop:z.code,directions:Object.fromEntries(ids.map(k=>[k,{monthly:100,state:"matched"}]))}))}:null}};
 const sim={scope:{period,role:roles[role],shops,ownerTag,canSim:true},packet:{period,asOf,day,sourceComplete:false,rows:shops.map((z,i)=>({shop:z.code,ownerTag,day,product:"A",quantity:i?-2:0})),tariffs:[{product:"A",group:"Premium"}],exclusions:[{product:"A",flag:0}]}};
 const e={role,period,cutoff:day,canPlan:plan,own:shops.map(z=>({code:z.code,label:z.name})),near:[],actions:{chart:rights,card:rights,text:rights,xlsx:rights}},rs={role,period,asOf:"2026-12-31",cutoff:day,own:shops.map(z=>z.code),near:[],canPlan:plan},authority={role,period,asOf:rs.asOf,own:rs.own,canPlan:plan,nearGrants:[]};
 const source=(k,scalar=false)=>({status:"dated",period,asOf:rs.asOf,throughDay:day,revision:"private-rev",rows:rs.own.map(code=>({code,identity:"exact",values:Array(scalar?1:day).fill(k==="sim1c"?0:10)}))});
 const packet={period,cutoff:day,sourceComplete:false,series:Object.fromEntries(["sim1c","traffic","simOp","inactive","active",...(plan?["plan"]:[])].map(k=>[k,source(k)])),...(plan?{conversion:source("planConv",true)}:{})},agg=role==="TM"?Object.fromEntries(["traffic",...(plan?["plan","planConv"]:[])].map(k=>[k,{state:"unverified",period:null,asOf:null,revision:null,coveredCodes:null,values:null}])):null;
 const bundle={format:"reconciliation-audit-bundle-v1",projections:["all",...rs.own].map(k=>reconcile(rs,packet,authority,agg,k))};
 return {s,p:{sales,sim,recon:{scope:e,packet:bundle}}};
 }
 for(const role of ["TM","RTT","UTT"])for(const plan of [true,false])for(const day of [1,10,31])for(const rights of [true,false]){
 const {s,p}=fixture(role,plan,day,rights);
 for(const tab of ["sales","sim","recon"])for(const selection of [null,"A","B"]){cases++;const r=ui.report(s,p,tab,selection);ck(!!r,"valid "+[role,plan,day,tab,selection]);eq(r.actions,{text:rights,xlsx:rights},"rights");eq(r.filters.length,2,"scope");for(const z of r.tables)ck(z.rows.every(row=>row.length===z.headers.length),"columns");
 if(tab==="sales"){const v=details(p.sales.packet,p.sales.scope,{selection});eq(r.tables[0].rows.at(-1)[1],v.directions[0].observedSubtotal,"details exact");eq(r.tables[0].headers.includes("План месяца"),plan,"plan rights")}
 if(tab==="sim"){const v=tariffKpi(p.sim.packet,p.sim.scope,{selection});eq(r.tables[0].rows.map(z=>z[1]),v.rows.map(z=>z.cells[0].observed),"SIM values");eq(r.tables[1].rows[0].slice(4),v.groups[0].daily,"daily")}
 if(tab==="recon"){const v=recon.view(p.recon.packet,p.recon.scope,selection??"all");eq(r.tables[0].rows,Object.entries(v.month),"recon totals");eq(r.tables[4].rows,v.alert.hits.map(z=>[z.label,z.date,z.traffic]),"territory alert");eq(r.tables[0].rows.some(z=>z[0]==="plan"),plan,"plan rights")}
 }
 }
 const {s,p}=fixture("TM",true,10,true);eq(ui.report(s,p,"sales","FOREIGN"),null,"foreign");eq(ui.report({...s,tabs:{...s.tabs,sim:false}},p,"sales"),null,"disabled packet rejected");eq(ui.report({...s,tabs:{...s.tabs,sim:false}},{...p,sim:null},"sim"),null,"disabled");eq(ui.report(s,{...p,sales:{...p.sales,scope:{...p.sales.scope,canPlan:false}}},"sales"),null,"plan drift");
 let active=true;const events={},out=[],root={innerHTML:"",contains(){return true},replaceChildren(){this.innerHTML=""},addEventListener(k,f){events[k]=f},removeEventListener(k){delete events[k]}};
 const m=ui.mount(root,s,p,()=>active,(k,v,g)=>{if(!g())return false;out.push([k,v]);return true},engine);
 ck(root.innerHTML.includes("Детали продаж")&&!root.innerHTML.includes("<img"),"mount/escape");ck(m.change("shop","A"),"select");ck(m.change("tab","sim"),"switch SIM");ck(root.innerHTML.includes('value="" selected'),"reset selection");ck(m.action("text")&&out[0][1].includes("Баракат"),"export selected");ck(m.change("tab","recon")&&m.action("xlsx")&&out[1][1][0]===80,"actual XLSX bytes");active=false;ck(!m.checkSession()&&!root.innerHTML&&!m.action("text"),"revoke");m.destroy();eq(Object.keys(events),[],"cleanup");
 return {checks,cases};
}
if(require.main===module)console.log(run());
module.exports={run};

'use strict';
const G=require('./access.cjs');
async function run(){
 let n=0,cases=0;const eq=(a,b)=>{n++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('assert '+n+' '+JSON.stringify([a,b]))};
 const rejects=async fn=>{let b=false;try{await fn()}catch{b=true}eq(b,true)};
 let t=1000,seq=0;const make=()=>G.create({now:()=>t,nonce:()=>String(++seq).padStart(32,'0')}),live=()=>true,input=()=>({action:'issue',target:'fixture-sp',until:t+86400000,sections:['dayres','dayplan'],shopKeys:['fixture-b','fixture-a']});
 const g=make(),read=()=>g.read('ТМ',live);
 cases++;eq((await read()).revision,0);eq((await read()).affectsPermissions,false);let p=await g.prepare('s1','ТМ',input(),live);eq(p.status,'confirmation_required');eq((await read()).revision,0);eq(p.summary.sections,['dayplan','dayres']);eq((await g.commit('s2','ТМ',p.confirmation,true,live)).status,'confirmation_required');eq((await g.commit('s1','ТМ',p.confirmation,false,live)).status,'confirmation_required');eq((await read()).revision,0);eq((await g.commit('s1','ТМ',p.confirmation,true,live)).status,'verified');eq((await read()).revision,1);eq((await read()).grant.active,true);eq((await g.commit('s1','ТМ',p.confirmation,true,live)).status,'confirmation_required');
 cases++;p=await g.prepare('s1','ТМ',{action:'revoke',target:'fixture-sp'},live);eq(p.status,'confirmation_required');eq((await g.commit('s1','ТМ',p.confirmation,true,live)).status,'verified');eq((await read()).revision,2);eq((await read()).grant.revoked,true);eq((await read()).history.map(h=>h.action),['issue','revoke']);
 for(const role of ['СП','ПТТ','РТТ','УТТ','НОВИЧОК','TM','__proto__']){cases++;await rejects(()=>g.read(role,live));eq((await g.prepare('s',role,input(),live)).status,'denied');eq((await g.commit('s',role,'x',true,live)).status,'denied')}
 for(const mutate of [x=>x.target='foreign',x=>x.shopKeys=['foreign'],x=>x.sections=['rating'],x=>x.sections=['dayres','dayres'],x=>x.until=t,x=>x.until=t+61*86400000,x=>x.shopKeys=[],x=>x.role='ТМ']){cases++;const x=input();mutate(x);eq((await g.prepare('s1','ТМ',x,live)).status,'denied');eq((await read()).revision,2)}
 cases++;p=await g.prepare('s1','ТМ',input(),live);eq(g.cancel('s1').status,'cancelled');eq((await g.commit('s1','ТМ',p.confirmation,true,live)).status,'confirmation_required');eq((await read()).revision,2);
 cases++;p=await g.prepare('s1','ТМ',input(),live);eq((await g.commit('s1','ТМ',p.confirmation,true,()=>false)).status,'denied');g.dispose('s1');eq((await read()).revision,2);
 cases++;p=await g.prepare('s1','ТМ',input(),live);const other=await g.prepare('s2','ТМ',input(),live);eq((await g.commit('s2','ТМ',other.confirmation,true,live)).status,'verified');eq((await g.commit('s1','ТМ',p.confirmation,true,live)).status,'conflict');eq((await read()).revision,3);
 cases++;p=await g.prepare('s1','ТМ',input(),live);const both=await Promise.all([g.commit('s1','ТМ',p.confirmation,true,live),g.commit('s1','ТМ',p.confirmation,true,live)]);eq(both.map(x=>x.status),['verified','unavailable']);eq((await read()).revision,4);
 cases++;p=await g.prepare('s1','ТМ',input(),live);t+=86400001;eq((await g.commit('s1','ТМ',p.confirmation,true,live)).status,'conflict');eq((await read()).grant.active,false);eq((await read()).revision,4);
 cases++;p=await g.prepare('s1','ТМ',input(),live);const first=g.commit('s1','ТМ',p.confirmation,true,live);eq(g.cancel('s1').status,'unavailable');eq((await first).status,'verified');eq((await read()).revision,5);
 cases++;eq((await make().read('ТМ',live)).revision,0);
 return {checks:n,cases};
}
if(require.main===module)run().then(console.log).catch(e=>{console.error(e);process.exitCode=1});
module.exports={run};

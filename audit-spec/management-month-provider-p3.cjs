'use strict';
// Same-session server-backed monthly report; no browser endpoint or new permission.
const Reports=require('../q34-client-reports.js'),Client=require('./management-month-client-b2b.cjs');
function create(session,current,period){
 const deny=()=>{throw Error('month_scope_denied')};
 if(period!=='2026-12'||typeof current!=='function'||!session||!['capture','status','matchesActor','discardScope','readSystem'].every(k=>typeof session[k]==='function'))return deny();
 const guard=session.capture(),live=()=>{try{return current()===true&&guard()===true&&session.status().state==='active'&&session.status().roleTitle==='ТМ'}catch{return false}};
 let bound=null,serial=0;
 const readScope=async()=>{
  if(!live())return deny();const n=++serial,r=await session.readSystem('q34_data_get',{});
  if(!live()||n!==serial||!r||!['ready','partial'].includes(r.state)||!r.data)return deny();
  const v=Reports.tmScope(r.data,period);
  if(v.state!=='ready'||!session.matchesActor(v.data.actor)){session.discardScope();return deny()}
  const shops=v.data.salons.map(s=>({name:s.name,code:s.code,brand:s.brand})).sort((a,b)=>a.code.localeCompare(b.code));
  const scope={period,role:'ТМ',shops};
  if(bound&&JSON.stringify(bound)!==JSON.stringify(scope)){session.discardScope();return deny()}
  bound=JSON.parse(JSON.stringify(scope));return scope;
 };
 const readReport=async()=>{
  const scope=await readScope();if(!live())return deny();const n=++serial,r=await session.readSystem('q34_management_month_get',{});
  if(!live()||n!==serial||!r||r.state!=='ready'||!r.data)return deny();
  if(!session.matchesActor(r.data.actor)||!Client.read(r.data.report,scope)){session.discardScope();return deny()}
  const data=JSON.parse(JSON.stringify(r.data.report));
  const last=await readScope();if(!live()||JSON.stringify(scope)!==JSON.stringify(last))return deny();
  return data;
 };
 // Existing host supports exports, but this new candidate has no independently
 // established export permission. Do not silently confer one.
 const readRights=async()=>{if(!live())return deny();return {text:false,xlsx:false,png:false}};
 return Object.freeze({capture:()=>live,readScope,readReport,readRights});
}
module.exports={create};

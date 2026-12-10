'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../q34-client-contract.js');let n=0;
const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
const token='12345678-1234-1234-1234-123456789abc',other='abcdefab-1234-1234-1234-123456789abc';
const act='q34_data_get',good={ok:true,format:'q34-data-v1',profile:{name:'Тест'},incomplete:true};
(async()=>{
 eq(Object.keys(C.routes).length,24);
 const server=fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8');
 for(const [a,f] of Object.entries(C.routes)){eq(server.includes("'"+a+"'"),true);eq(server.includes("'"+f+"'"),true);eq(C.classify(a,{ok:true,format:f}).state,'ready');eq(C.classify(a,{ok:true,format:'wrong'}).state,'invalid_response');}
 eq(C.numberCell(0),{state:'value',value:0});eq(C.numberCell(-12.5),{state:'value',value:-12.5});
 for(const v of [null,undefined])eq(C.numberCell(v),{state:'missing',value:null});
 for(const v of ['',false,'0',NaN,Infinity,{}])eq(C.numberCell(v),{state:'invalid',value:null});
 eq(C.classify(act,good).state,'partial');eq(C.classify(act,{...good,sourceStatus:'unavailable'}).data,null);
 for(const [code,state] of [['auth','signed_out'],['forbidden','forbidden'],['scope_changed','scope_changed'],['source_changed','conflict'],['write_unconfirmed','unknown_write'],['write_status_unknown','unknown_write'],['feature_disabled','unavailable']]){
  const v=C.classify(act,{error:code,message:'private server detail'});eq(v.state,state);eq(v.data,null);eq(JSON.stringify(v).includes('private server detail'),false);
 }
 eq(C.classify(act,{format:'q34-data-v1'}).state,'invalid_response');eq(C.classify(act,null).state,'invalid_response');eq(C.classify(act,{ok:true,format:'q34-data-v1',error:'auth'}).state,'signed_out');
 let calls=[];const c=C.create(async body=>{calls.push(body);return good;});
 eq((await c.read(act)).state,'signed_out');eq(c.start('bad'),false);eq(c.start(token),true);
 eq((await c.read(act)).state,'partial');eq(calls[0],{action:act,token});
 for(const a of ['data','news_list','q34_session_login','q34_receipt_comment_save','q34_avatar_set','q34_future_route','constructor'])eq((await c.read(a)).state,'invalid_request');
 for(const p of [{token:other},{fresh:true},{dev:'x'},{action:'data'},{owner:'other'}])eq((await c.read(act,p)).state,'invalid_request');
 eq(calls.length,1);c.clear();eq((await c.read(act)).state,'signed_out');
 let rejected=0;const net=C.create(async()=>{rejected++;throw Error('private error');});net.start(token);eq((await net.read(act)).state,'unavailable');eq(rejected,1);
 let pending=[];const race=C.create(body=>new Promise(resolve=>pending.push({body,resolve})));race.start(token);
 const old=race.read(act),fresh=race.read(act);pending[1].resolve(good);eq((await fresh).state,'partial');pending[0].resolve(good);eq((await old).state,'stale');
 const oldAccount=race.read(act);race.start(other);pending[2].resolve(good);eq((await oldAccount).state,'stale');
 const a=race.read(act,{},'a'),b=race.read(act,{},'b');pending[3].resolve({error:'scope_changed'});eq((await a).state,'scope_changed');pending[4].resolve(good);eq((await b).state,'stale');
 const logout=race.read(act);pending[5].resolve({error:'auth'});eq((await logout).state,'signed_out');eq((await race.read(act)).state,'signed_out');
 console.log('PASS '+n+' Q34 client contract assertions');
})().catch(e=>{console.error(e);process.exitCode=1;});

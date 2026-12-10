'use strict';
const assert=require('node:assert/strict'),R=require('../q34-client-receipts.js'),C=require('../q34-client-coordinator.js');
function exercise(R,check){
 const period='2026-12',shop={code:'001',name:'Демо А',brand:'блн'},e={period,role:'ТМ',actor:'Демо ТМ',salons:[shop]},ref='a'.repeat(64),revision='b'.repeat(64);
 const stats={smart:{checks:1,phoneOnly:1,phoneOnlyRate:1,attachment:{eligibleChecks:1,smartphones:1,addOns:0,withoutQualifiedAddOns:1,itemsPerSmartphone:0,penetration:0},promotion:null},key:{checks:1,phoneOnly:1,phoneOnlyRate:null,attachment:null,promotion:{known:0,applied:null,missed:null,unknown:1,rate:null}},mixed:{checks:0,phoneOnly:0,phoneOnlyRate:null,attachment:null,promotion:null},unknown:{checks:0,phoneOnly:0,phoneOnlyRate:null,attachment:null,promotion:null}};
 const a={ok:true,format:'q34-receipt-analytics-v1',period,filter:{},sourceStatus:'partial_observed',promotionSource:false,promotionEvidence:{sourceStatus:'unconfirmed',sourceAvailable:false,applied:null,missed:null,rate:null,automaticViolation:false},incomplete:true,total:stats,shops:[{name:shop.name,code:shop.code,sourceIssues:false,devices:stats}],weeks:[{week:'2026-11-30',devices:stats}],managers:[],sourceIssues:false};
 let r=R.analytics(a,e);check(r.state==='partial');check(r.data.total.key.promotion.missed===null);check(r.data.total.smart.attachment.addOns===0);check(r.data.promotionEvidence.automaticViolation===false);const projected=r.data;
 for(const p of [{promotionSource:true},{promotionEvidence:{...a.promotionEvidence,missed:0}},{shops:[]},{weeks:[]},{sourceIssues:true},{weeks:[{...a.weeks[0],week:'2026-12-01'}]},{total:{...stats,key:{...stats.key,phoneOnlyRate:1}}},{total:{...stats,smart:{...stats.smart,phoneOnly:0}}}])check(R.analytics({...a,...p},e).data===null);
 for(const f of [{codes:['999']},{codes:[]},{device:'other'},{from:'2026-12-32'},{week:'2026-12-01'},{owner:'other'}])check(R.analytics(a,e,f).state==='invalid_request');
 const t={ref,revision,code:shop.code,shop:shop.name,date:'2026-12-01',type:'key',employee:'Демо СП',quantity:1,phoneOnly:true,reviewStatus:'review',promotionStatus:'unknown',violationConfirmed:false,review:{reason:'promoForgot',reasonLabel:'Забыл про акцию',comment:'Демо комментарий',commentAt:'2026-12-02T10:00:00.000Z',commentRole:'СП',decision:null,evidence:null,decisionAt:null}};
 const rep={basis:'current_signed_decisions',promotionSource:false,payrollConfirmed:false,minimum:2,confirmed:0,employees:[]};
 const tasks={ok:true,format:'q34-receipt-tasks-v1',period,incomplete:true,sourceStatus:'partial_observed',sourceIssues:false,journalStatus:'current_signed_only',reviewFilterAvailable:true,legacyHistoryIncluded:false,total:1,page:1,pages:1,rows:[t],repeated:rep};
 r=R.tasks(tasks,e,{},projected);check(r.state==='partial');check(r.data.rows[0].review.reasonLabel==='Забыл про акцию');check(r.data.canComment===false);check(r.data.rows[0].violationConfirmed===false);
 for(const p of [{code:'999'},{phoneOnly:false},{promotionStatus:'missed'},{violationConfirmed:true},{quantity:0},{reviewStatus:'closed'},{review:{...t.review,reasonLabel:'wrong'}},{revision:'bad'},{date:'2026-11-30'}])check(R.tasks({...tasks,rows:[{...t,...p}]},e,{},projected).data===null);
 check(R.tasks({...tasks,rows:[{...t,reviewStatus:'unknown',review:undefined}],journalStatus:'unavailable',reviewFilterAvailable:false,repeated:null},e,{},projected).state==='partial');
 check(R.tasks({...tasks,rows:[{...t,reviewStatus:'stale',review:null}]},e,{},projected).state==='partial');
 const h={ok:true,format:'q34-receipt-history-v1',period,incomplete:true,sourceStatus:'current_scope_only',legacyHistoryIncluded:false,deliveryConfirmed:false,readTrackingAvailable:false,total:1,page:1,pages:1,rows:[{ref,revision,current:true,comment:{reason:t.review.reason,reasonLabel:t.review.reasonLabel,text:t.review.comment,role:t.review.commentRole,at:t.review.commentAt},decision:null}]};
 check(R.history(h,e,{ref},t).state==='partial');check(R.history({...h,rows:[{...h.rows[0],current:false}]},e,{ref},t).data===null);check(R.history({...h,rows:[{...h.rows[0],comment:{...h.rows[0].comment,text:'Другой текст'}}]},e,{ref},t).data===null);
 const inbox={...h,format:'q34-receipt-inbox-v1',rows:[{id:ref+':'+revision+':comment',kind:'review_requested',ref,revision,code:shop.code,shop:shop.name,employee:t.employee,at:t.review.commentAt}]};
 check(R.inbox(inbox,e,{},projected).state==='partial');check(R.inbox({...inbox,deliveryConfirmed:true},e,{},projected).data===null);check(R.inbox(inbox,{...e,role:'РТТ'}, {},projected).data===null);
 return {period,shop,e,a,t,tasks,h,inbox,ref};
}
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++;};
const {period,shop,e,a,t,tasks,h,inbox,ref}=exercise(R,b=>eq(b,true));
(async()=>{
 const token='12345678-1234-1234-1234-123456789abc',login={ok:true,token,role:'manager',roleTitle:'ТМ',expires:'2026-12-10T18:00:00.000Z'};
 const scope={ok:true,format:'q34-data-v1',period,profile:{name:e.actor,role:'ТМ',manager:true},shops:[shop],incomplete:true,payrollConfirmed:false};
 let calls=[],queue=[];
 const c=C.create(async b=>{calls.push(b);return queue.shift();},{now:()=>Date.parse('2026-12-10T12:00:00Z'),purge:()=>{},clearView:()=>{}});
 queue.push(login);await c.login(e.actor,'1234');calls.length=0;
 queue.push(scope,a,scope);eq((await c.load('receiptAnalytics',period)).state,'partial');
 const f={week:'2026-11-30',codes:[shop.code]},filtered={...a,filter:f};
 queue.push(scope,filtered,scope);const att=await c.load('attachment',period,{receiptOptions:{filter:f}});eq(att.state,'partial');eq(att.report,'attachment');eq(att.data.filter,f);
 const E=require('../q34-preview-report-export.js'),X=require('../q34-preview-export.js'),ex=E.project('attachment',att.data);
 eq(ex.table.rows.length,33);eq(ex.table.rows.filter(r=>r[2]==='Применено акций').every(r=>r[3]===null),true);eq(ex.table.rows.filter(r=>r[2]==='Пропущено акций').every(r=>r[3]===null),true);eq(ex.table.rows.some(r=>r[0]==='Кнопочные телефоны · акции'&&r[2]==='Аттачмент'),false);eq(ex.context.includes('Неделя с 2026-11-30'),true);eq(X.text(ex).includes('Нет данных'),true);
 const manager={key:'демо ртт',name:'Демо РТТ',role:'РТТ',codes:[shop.code]},mf={manager:manager.key};
 queue.push(scope,{...a,filter:mf,managers:[manager]},scope);eq((await c.load('attachment',period,{receiptOptions:{filter:mf}})).data.managers,[manager]);
 queue.push(scope,a,tasks,a,scope);eq((await c.load('receiptTasks',period)).data.rows[0].reviewStatus,'review');
 const detail={...tasks,detail:t};delete detail.rows;
 queue.push(scope,a,detail,h,detail,a,scope);eq((await c.load('receiptHistory',period,{receiptOptions:{ref}})).data.rows[0].current,true);
 queue.push(scope,a,inbox,a,scope);eq((await c.load('receiptInbox',period)).state,'partial');
 queue.push(scope,a,tasks,{...a,sourceIssues:true,shops:[{...a.shops[0],sourceIssues:true}]});eq((await c.load('receiptTasks',period)).state,'conflict');
 calls.length=0;eq((await c.load('receiptTasks',period,{action:'q34_receipt_decision_save'})).state,'invalid_request');eq(calls.length,0);
 queue.push({ok:true,allSessions:false});await c.logout();queue.push({...login,role:'seller',roleTitle:'СП'});await c.login('Демо СП','1234');calls.length=0;
 eq((await c.load('receiptTasks',period)).state,'forbidden');eq((await c.load('receiptAnalytics',period)).state,'forbidden');eq(calls.length,0);
 const personal=title=>({ok:true,format:'q34-personal-v1',period,profile:{name:'Демо '+title,role:title,manager:false},shops:[shop],work:{hours:100,mainHours:100,mainSalon:shop.name,salonCount:1},salesBonusEstimate:null,sourceStatus:'unconfirmed',incomplete:true,payrollConfirmed:false});
 for(const title of ['СП','ПТТ']){
  if(title==='ПТТ'){queue.push({ok:true,allSessions:false});await c.logout();queue.push({...login,role:'seller',roleTitle:title});await c.login('Демо '+title,'1234');}
  const p=personal(title);calls.length=0;queue.push(p,a,p);eq((await c.load('attachment',period)).state,'partial');eq(calls.map(x=>x.action),['q34_personal_get','q34_receipt_analytics_get','q34_personal_get']);
  const own={...t,employee:'Демо '+title,review:{...t.review,commentRole:title}},ownTasks={...tasks,repeated:null,rows:[own]},ownDetail={...ownTasks,detail:own};delete ownDetail.rows;
  const ownHistory={...h,rows:[{...h.rows[0],comment:{...h.rows[0].comment,role:title}}]};
  calls.length=0;queue.push(p,filtered,ownTasks,filtered,p);const read=await c.load('attachmentReview',period,{receiptOptions:{filter:f,review:'review'}});eq(read.state,'partial');eq(read.data.rows[0].employee,'Демо '+title);eq(read.data.repeated,null);eq(read.data.canComment,false);eq(read.data.canDecide,false);eq(read.data.automaticViolation,false);eq(calls[2].filter,f);
  const reviewExport=E.project('attachmentReview',read.data);eq(reviewExport.table.rows.some(r=>r[3]==='Забыл про акцию'),true);eq(JSON.stringify(reviewExport).includes(ref),false);
  queue.push(p,filtered,ownDetail,ownHistory,ownDetail,filtered,p);const hr=await c.load('attachmentHistory',period,{receiptOptions:{filter:f,ref}});eq(hr.state,'partial');eq(hr.data.rows[0].comment.role,title);eq(JSON.stringify(E.project('attachmentHistory',hr.data)).includes(ref),false);
  queue.push(p,a,{...ownTasks,rows:[{...own,employee:'Чужой сотрудник'}]});eq((await c.load('attachmentReview',period)).state,'invalid_response');
  queue.push(p,a,{...ownTasks,repeated:tasks.repeated});eq((await c.load('attachmentReview',period)).state,'invalid_response');
  calls.length=0;eq((await c.load('attachmentReview',period,{receiptOptions:{ref}})).state,'invalid_request');eq(calls.length,0);
  calls.length=0;eq((await c.load('receiptTasks',period)).state,'forbidden');eq((await c.load('receiptHistory',period,{receiptOptions:{ref}})).state,'forbidden');eq(calls.length,0);
  calls.length=0;queue.push(p);eq((await c.load('attachment',period,{receiptOptions:{filter:{codes:['999']}}})).state,'invalid_request');eq(calls.map(x=>x.action),['q34_personal_get']);
  calls.length=0;queue.push(p);eq((await c.load('attachment',period,{receiptOptions:{filter:mf}})).state,'invalid_request');eq(calls.map(x=>x.action),['q34_personal_get']);
 }
 for(const title of ['СП','ПТТ','НОВИЧОК','ТМ','РТТ','УТТ']){const cat=C.catalog({state:'active',roleTitle:title,role:['ТМ','РТТ','УТТ'].includes(title)?'manager':'seller'});eq(cat.reports.some(r=>r.id==='attachment'),title!=='НОВИЧОК');eq(cat.reports.some(r=>r.id==='attachmentReview'),title!=='НОВИЧОК');eq(cat.reports.some(r=>r.id==='attachmentHistory'),title!=='НОВИЧОК');}

 console.log('PASS '+n+' Q34 client receipt assertions');
})().catch(e=>{console.error(e);process.exitCode=1;});

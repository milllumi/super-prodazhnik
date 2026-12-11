/* v59a: isolated read-only integration adapter. No endpoint, storage or legacy fallback. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.Q34ClientContract=api;
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const route=Object.freeze({
  q34_data_get:'q34-data-v1',q34_rating_get:'q34-rating-v1',q34_seller_rating_get:'q34-seller-rating-v1',q34_seller_rating_photos_get:'q34-seller-rating-photos-v1',q34_personal_get:'q34-personal-v1',q34_point_get:'q34-point-v1',q34_motivation_get:'q34-motivation-v1',
  q34_kpi_get:'q34-kpi-v1',q34_team_get:'q34-team-v1',q34_pulse_get:'q34-pulse-v1',
  q34_vmr_get:'q34-vmr-v1',q34_vmr_manual_get:'q34-vmr-manual-v1',q34_vmr_coach_get:'q34-vmr-coach-v1',q34_vmr_inbox_get:'q34-vmr-inbox-v1',q34_vmr_analytics_get:'q34-vmr-analytics-v1',
  q34_receipt_analytics_get:'q34-receipt-analytics-v1',q34_receipt_tasks_get:'q34-receipt-tasks-v1',q34_receipt_history_get:'q34-receipt-history-v1',q34_receipt_inbox_get:'q34-receipt-inbox-v1',
  q34_avatar_self_get:'q34-avatar-self-v1',q34_avatar_rating_get:'q34-avatar-rating-v1',q34_avatar_admin_get:'q34-avatar-admin-get-v1',q34_avatar_admin_list:'q34-avatar-admin-list-v1',
  q34_news_get:'q34-news-v1',q34_notification_get:'q34-notification-v1',q34_source_registry_get:'q34-source-registry-v1',q34_auth_activity_get:'q34-auth-activity-v1',q34_tariff_catalog_get:'q34-tariff-catalog-v1'
 });
 const sectionRoutes=Object.freeze({q34_scope_get:'scope',q34_daily_get:'daily'});
 const snapshotRoutes=Object.freeze({rut_calculator_get:'rut',rut_calculator_scenario:'rut_scenario',sp_dov_get:'dov',sp_dov_history:'dov_history',q34_grant_get:'grant',q34_manager_roster_get:'manager_roster',q34_discrepancy_get:'discrepancy',q34_management_month_get:'management_month',q34_selected_report_get:'selected_report',q34_reconciliation_get:'local_reconciliation'});
 const sectionOK=v=>v==='dayres'||v==='dayplan';
 const allowed=Object.freeze({
  q34_reconciliation_get:[],q34_selected_report_get:['tab','selection'],q34_management_month_get:[],q34_discrepancy_get:['filter','page'],q34_manager_roster_get:[],q34_grant_get:['target'],rut_calculator_get:[],rut_calculator_scenario:['scope','scenario'],sp_dov_get:['period','code'],sp_dov_history:['period','code'],
  q34_scope_get:['section'],q34_daily_get:['section'],
  q34_data_get:[],q34_rating_get:[],q34_seller_rating_get:[],q34_seller_rating_photos_get:['nomination'],q34_personal_get:[],q34_point_get:[],q34_motivation_get:[],q34_kpi_get:['kind'],q34_team_get:[],q34_pulse_get:[],
  q34_vmr_get:[],q34_vmr_manual_get:[],q34_vmr_coach_get:[],q34_vmr_inbox_get:[],q34_vmr_analytics_get:['filter'],
  q34_receipt_analytics_get:['filter'],q34_receipt_tasks_get:['filter','page','ref','review'],q34_receipt_history_get:['filter','page','ref'],q34_receipt_inbox_get:['filter','page'],
  q34_avatar_self_get:[],q34_avatar_rating_get:['names'],q34_avatar_admin_get:['key'],q34_avatar_admin_list:[],
  q34_news_get:[],q34_notification_get:[],q34_source_registry_get:[],q34_auth_activity_get:['page'],q34_tariff_catalog_get:['page','revision']
 });
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
 const dovParams=p=>obj(p)&&typeof p.period==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(p.period)&&typeof p.code==='string'&&p.code.length>0&&p.code.length<=200&&p.code.trim()===p.code;
 const scenarioParams=p=>obj(p)&&typeof p.scope==='string'&&p.scope.length>0&&p.scope.length<=3000&&obj(p.scenario)&&typeof p.scenario.date==='string'&&Object.keys(p.scenario).every(k=>['date','grade','hours','normHours','salesGross','admin','intensiveApplicable','intensivePct'].includes(k));
 const grantTarget=v=>typeof v==='string'&&v.length>0&&v.length<=200&&!/[\x00-\x1f]/.test(v)&&v===v.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
 const tokenOK=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
 const failure=(state,message)=>({state,message,data:null});
 const errors=Object.freeze({
  auth:['signed_out','Войдите снова'],forbidden:['forbidden','Нет доступа'],scope_changed:['scope_changed','Полномочия изменились'],scope_unavailable:['unavailable','Область доступа не подтверждена'],
  feature_disabled:['unavailable','Раздел ещё недоступен'],territory_route_pending:['unavailable','Раздел ещё недоступен'],session_route_pending:['unavailable','Раздел ещё недоступен'],
  source_unavailable:['unavailable','Источник недоступен'],source_changed:['conflict','Данные изменились. Обновите отчёт'],revision_changed:['conflict','Версия изменилась. Обновите отчёт'],conflict:['conflict','Версия изменилась. Обновите отчёт'],
  busy:['unavailable','Источник занят'],bad_request:['invalid_request','Некорректный запрос'],bad_filter:['invalid_request','Некорректный фильтр'],bad_value:['invalid_request','Некорректное значение'],not_found:['unavailable','Запись не найдена'],
  write_unconfirmed:['unknown_write','Результат сохранения неизвестен'],write_status_unknown:['unknown_write','Результат сохранения неизвестен']
 });
 const discrepancyReasons=['shop_missing','shop_unbound','employee_missing','employee_unbound','employee_conflict','check_missing','date_invalid','line_incomplete'];
 const discrepancyParams=p=>obj(p)&&Object.keys(p).length===2&&discrepancyReasons.concat('all').includes(p.filter)&&Number.isSafeInteger(p.page)&&p.page>=1&&p.page<=1200;
 function discrepancyResponse(response,params){
  const exact=(v,k)=>obj(v)&&Object.keys(v).length===k.length&&k.every(x=>own(v,x));
  const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=60000;
  const str=v=>typeof v==='string'&&v.length>0&&v.length<=200&&!/[\x00-\x1f]/.test(v);
  const date=v=>typeof v==='string'&&/^2026-12-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
  if(!discrepancyParams(params)||!exact(response,['ok','actor','report'])||response.ok!==true||!str(response.actor))return false;
  const x=response.report;
  if(!exact(x,['format','period','at','bindings','truncated','rawCount','receiptCount','first','last','knownIssues','unknownIssues','counts','filter','page','pages','matched','rows','importStatus','history','auditOnly','sourceComplete','servingReady','productionReady'])||x.format!=='discrepancy-audit-v1'||x.period!=='2026-12'||typeof x.at!=='string'||!Number.isFinite(Date.parse(x.at))||new Date(x.at).toISOString().replace('.000','')!==x.at||x.bindings!==true||typeof x.truncated!=='boolean'||x.auditOnly!==true||x.sourceComplete!==false||x.servingReady!==false||x.productionReady!==false||x.importStatus!==null||!Array.isArray(x.history)||x.history.length||x.filter!==params.filter||![x.rawCount,x.receiptCount,x.knownIssues,x.unknownIssues,x.matched].every(count)||x.receiptCount>x.rawCount||x.knownIssues>x.receiptCount||x.knownIssues+x.unknownIssues>x.rawCount||x.matched>x.knownIssues+x.unknownIssues||!((x.first===null&&x.last===null&&x.rawCount===0)||(date(x.first)&&date(x.last)&&x.first<=x.last))||!exact(x.counts,discrepancyReasons))return false;
  if(!discrepancyReasons.every(k=>exact(x.counts[k],['receipts','lines'])&&count(x.counts[k].receipts)&&count(x.counts[k].lines)&&x.counts[k].receipts<=x.knownIssues&&x.counts[k].lines<=x.unknownIssues))return false;
  if(x.matched!==(params.filter==='all'?x.knownIssues+x.unknownIssues:x.counts[params.filter].receipts+x.counts[params.filter].lines))return false;
  if(x.pages!==Math.max(1,Math.ceil(x.matched/50))||x.page!==Math.min(params.page,x.pages)||!Array.isArray(x.rows)||x.rows.length!==Math.min(50,Math.max(0,x.matched-(x.page-1)*50)))return false;
  const seen=new Set();
  for(const row of x.rows){
   if(!exact(row,['check','salon','date','row','lineCount','employeeLabels','reason','receipt'])||!(row.check===null||str(row.check))||!str(row.salon)||!date(row.date)||row.date<x.first||row.date>x.last||!Number.isSafeInteger(row.row)||row.row<2||row.row>60001||seen.has(row.row)||!count(row.lineCount)||!row.lineCount||!Array.isArray(row.employeeLabels)||row.employeeLabels.length>4||!row.employeeLabels.every(str)||!Array.isArray(row.reason)||!row.reason.length||new Set(row.reason).size!==row.reason.length||!row.reason.every(k=>discrepancyReasons.includes(k))||params.filter!=='all'&&!row.reason.includes(params.filter)||typeof row.receipt!=='boolean'||row.receipt!==(row.check!==null))return false;
   seen.add(row.row);
  }
  return true;
 }
 const selectedReportParams=p=>obj(p)&&Object.keys(p).length===2&&['sales','sim'].includes(p.tab)&&(p.selection===null||typeof p.selection==='string'&&p.selection.trim()===p.selection&&p.selection.length>0&&p.selection.length<=200);
 function classify(action,response,params={}){
  const scoped=own(sectionRoutes,action),snapshot=own(snapshotRoutes,action);
  if((!own(route,action)&&!scoped&&!snapshot)||!obj(response))return failure('invalid_response','Ответ не соответствует контракту');
  if(own(response,'error')){
   const pair=typeof response.error==='string'&&own(errors,response.error)?errors[response.error]:['unavailable','Не удалось получить данные'];
   return failure(...pair);
  }
  if(scoped){
   if(!obj(params)||!sectionOK(params.section)||response.ok!==true||response.section!==params.section)return failure('invalid_response','Ответ не соответствует контракту');
   if(action==='q34_scope_get'){
    if(response.scopeOnly!==true||own(response,'format'))return failure('invalid_response','Ответ не соответствует контракту');
   }else if(response.status!=='ok'||response.format!==(params.section==='dayplan'?'q34-plan-v1':'q34-results-v1'))return failure('invalid_response','Ответ не соответствует контракту');
  }else if(snapshot){
   if(own(response,'format'))return failure('invalid_response','Ответ не соответствует контракту');
   if(action==='q34_reconciliation_get'){
    const p=response.report;
    if(Object.keys(response).length!==3||!['ok','actor','report'].every(k=>own(response,k))||response.ok!==true||typeof response.actor!=='string'||!response.actor.trim()||response.actor.length>200||!obj(p)||!['q34-local-reconciliation-v1','q34-local-reconciliation-v2'].includes(p.format)||p.period!=='2026-12'||!['РТТ','УТТ'].includes(p.role)||p.sourceComplete!==false||p.productionReady!==false||p.payrollConfirmed!==false||p.servingReady!==false||p.auditOnly!==true)return failure('invalid_response','Ответ не соответствует контракту');
   }else if(action==='q34_selected_report_get'){
    const p=response.report;
    if(!obj(params)||!selectedReportParams({tab:params.tab,selection:params.selection})||Object.keys(response).length!==3||!['ok','actor','report'].every(k=>own(response,k))||response.ok!==true||typeof response.actor!=='string'||!response.actor.trim()||response.actor.length>200||!obj(p)||p.tab!==params.tab||p.selection!==params.selection||p.period!=='2026-12'||p.sourceComplete!==false||p.productionReady!==false||p.payrollConfirmed!==false)return failure('invalid_response','Ответ не соответствует контракту');
   }else if(action==='q34_management_month_get'){
    const p=response.report;
    if(Object.keys(response).length!==3||!['ok','actor','report'].every(k=>own(response,k))||response.ok!==true||typeof response.actor!=='string'||!response.actor.trim()||response.actor.length>200||!obj(p)||p.format!=='management-month-audit-v1'||p.period!=='2026-12'||p.role!=='ТМ'||p.selection!==null||p.auditOnly!==true||p.sourceComplete!==false||p.servingReady!==false||p.productionReady!==false||p.payrollConfirmed!==false)return failure('invalid_response','Ответ не соответствует контракту');
   }else if(action==='q34_discrepancy_get'){
    if(!obj(params)||!discrepancyResponse(response,{filter:params.filter,page:params.page}))return failure('invalid_response','Ответ не соответствует контракту');
   }else if(action==='q34_manager_roster_get'){
    const exact=(v,k)=>obj(v)&&Object.keys(v).length===k.length&&k.every(x=>own(v,x));
    const validName=v=>typeof v==='string'&&v.length<=200&&!/[\x00-\x1f]/.test(v)&&v===v.trim()&&v.length>0;
    const norm=v=>v.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
    if(!exact(response,['ok','period','scopeOnly','actor','people','rosterCompletenessConfirmed'])||response.ok!==true||response.period!=='2026-12'||response.scopeOnly!==true||response.rosterCompletenessConfirmed!==false||!validName(response.actor)||!Array.isArray(response.people)||response.people.length>20000)return failure('invalid_response','Ответ не соответствует контракту');
    const seen=new Set([norm(response.actor)]);
    for(const p of response.people){if(!exact(p,['name','role'])||!validName(p.name)||!['РТТ','УТТ'].includes(p.role)||seen.has(norm(p.name)))return failure('invalid_response','Ответ не соответствует контракту');seen.add(norm(p.name));}
   }else if(action==='q34_grant_get'){
    const keys=['ok','target','period','revision','availableSalons','grant','history','historyLimit'];
    if(!obj(params)||!grantTarget(params.target)||Object.keys(response).length!==keys.length||keys.some(k=>!own(response,k))||response.ok!==true||response.target!==params.target||response.period!=='2026-12'||!Number.isSafeInteger(response.revision)||response.revision<0||response.revision>40||response.historyLimit!==40||!Array.isArray(response.availableSalons)||!response.availableSalons.length||response.availableSalons.length>2000||!Array.isArray(response.history)||response.history.length>40||!(response.grant===null||obj(response.grant)))return failure('invalid_response','Ответ не соответствует контракту');
   }else if(action==='rut_calculator_get'||action==='rut_calculator_scenario'){
    if(action==='rut_calculator_scenario'&&(!scenarioParams(params)||response.scope!==params.scope||response.date!==params.scenario.date))return failure('invalid_response','Ответ не соответствует контракту');
    if(response.valid!==true||response.scopePolicy!=='q34-personal-v1'||response.snapshotOnly!==true||response.provisional!==true||response.payrollConfirmed!==false)return failure('invalid_response','Ответ не соответствует контракту');
   }else if(!dovParams(params)||response.ok!==true||response.period!==params.period||response.code!==params.code||response.payrollConfirmed!==false)return failure('invalid_response','Ответ не соответствует контракту');
  }else if(response.ok!==true||response.format!==route[action])return failure('invalid_response','Ответ не соответствует контракту');
  if(response.sourceStatus==='unavailable')return failure('unavailable','Источник недоступен');
  const provisional=response.incomplete===true||response.provisional===true||response.payrollConfirmed===false||response.sourceStatus==='partial_observed'||response.effectiveDateVerified===false;
  return {state:provisional?'partial':'ready',message:provisional?'Предварительные или неполные данные':null,data:response};
 }
 function numberCell(value){
  if(value===null||value===undefined)return {state:'missing',value:null};
  return typeof value==='number'&&Number.isFinite(value)?{state:'value',value}:{state:'invalid',value:null};
 }
 function create(transport){
  if(typeof transport!=='function')throw new TypeError('Transport required');
  let token=null,epoch=0;const sequence=new Map();
  function clear(){token=null;epoch++;sequence.clear();}
  function start(value){clear();if(!tokenOK(value))return false;token=value;return true;}
  async function read(action,params={},channel=action){
   if((!own(route,action)&&!own(sectionRoutes,action)&&!own(snapshotRoutes,action))||!obj(params)||(own(sectionRoutes,action)&&!sectionOK(params.section))||(own(snapshotRoutes,action)&&action.startsWith('sp_dov_')&&!dovParams(params))||(action==='q34_selected_report_get'&&!selectedReportParams(params))||(action==='q34_discrepancy_get'&&!discrepancyParams(params))||(action==='q34_grant_get'&&!grantTarget(params.target))||(action==='rut_calculator_scenario'&&!scenarioParams(params))||(action==='q34_seller_rating_photos_get'&&!['all','smart','acc','screen','serv','ins','sim'].includes(params.nomination))||typeof channel!=='string'||!channel||channel.length>100||Object.keys(params).some(k=>!allowed[action].includes(k)))return failure('invalid_request','Некорректный запрос');
   if(!token)return failure('signed_out','Войдите снова');
   let body;
   try{body=JSON.parse(JSON.stringify({...params,action,token}));}
   catch(e){return failure('invalid_request','Некорректный запрос');}
   const e=epoch,n=(sequence.get(channel)||0)+1;sequence.set(channel,n);
   const stale=()=>epoch!==e||sequence.get(channel)!==n;
   let response;
   try{response=await transport(body);}
   catch(err){return stale()?failure('stale','Запрос устарел'):failure('unavailable','Не удалось получить данные');}
   if(stale())return failure('stale','Запрос устарел');
   const result=classify(action,response,body);
   if(result.state==='signed_out')clear();
   // A changed scope invalidates all other in-flight results from this session.
   if(result.state==='scope_changed'){epoch++;sequence.clear();}
   return result;
  }
  return Object.freeze({start,clear,read});
 }
 return Object.freeze({routes:route,sectionRoutes,snapshotRoutes,classify,numberCell,create});
});

/* v59c: isolated navigation policy; no endpoint, DOM, storage or legacy fallback. */
(function(root,factory){
 'use strict';
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./q34-client-contract.js'));
 else root.Q34ClientNavigation=factory(root.Q34ClientContract);
})(typeof globalThis==='object'?globalThis:this,function factory(contract){
 'use strict';
 const sellers=['СП','ПТТ','НОВИЧОК'], managers=['ТМ','РТТ','УТТ'], all=[...sellers,...managers], tm=['ТМ'], local=['РТТ','УТТ'];
 const routes=contract.routes;
 // Each item is a navigation candidate, never a proof of live access or a report implementation.
 const row=(id,label,group,roles,actions=[],reason='report_pending')=>({id,label,group,roles,actions,reason});
 const items=[
 row('main','Результаты','Рабочие разделы',sellers,['q34_personal_get']),
 row('point','Мой салон','Рабочие разделы',sellers,['q34_point_get']),
 row('attach','Аттачмент','Рабочие разделы',all,['q34_receipt_analytics_get','q34_receipt_tasks_get','q34_receipt_history_get']),
 row('vmr','ВМР','Рабочие разделы',all,['q34_vmr_get']),
 row('bonus','Мой бонус','Мои показатели',sellers,['q34_motivation_get']),
 row('rating','Рейтинг','Мои показатели',sellers,['q34_seller_rating_get','q34_seller_rating_photos_get'],'seller_rating_pending'),
 row('results','Месяц','Рабочие разделы',managers),
 row('dayres','Итоги дня','Рабочие разделы',managers),
 row('days','По дням','Рабочие разделы',managers),
 row('cards','Карточки','Рабочие разделы',managers),
 row('analytics','Аналитика','Рабочие разделы',managers),
 row('reports','Отчёты','Рабочие разделы',tm),
 row('recon','Сопоставления','Рабочие разделы',local),
 row('dl','Сотрудники ДЛ','Рабочие разделы',managers),
 row('tasks','Задания','Рабочие разделы',managers,['q34_receipt_tasks_get']),
 row('receiptanalytics','Аналитика чеков','Рабочие разделы',managers,['q34_receipt_analytics_get']),
 row('receiptquality','Журнал расхождений','Рабочие разделы',tm),
 row('managerbonus','Бонус','Мои показатели',local),
 row('tmbonus','Бонус ТМ','Мои показатели',tm),
 row('tmrating','Рейтинг','Мои показатели',tm,['q34_rating_get']),
 row('pulse','Weekly Pulse','Рабочие разделы',tm,['q34_pulse_get']),
 row('pivot','Сводная таблица','Рабочие разделы',tm),
 row('auth','Входы','Управление',tm,['q34_auth_activity_get']),
 row('access','Доступы','Управление',tm,[],'access_pending'),
 row('links','Ссылки','Управление',tm,['q34_source_registry_get']),
 row('tariffs','Группы тарифов','Управление',tm,['q34_tariff_catalog_get']),
 row('news','Новости','Рабочие разделы',all,[],'news_gate_pending'),
 row('notifications','Уведомления','Рабочие разделы',all,[],'notifications_pending'),
 row('avatar','Мой аватар','Профиль',all,['q34_avatar_self_get']),
 row('avatars','Аватары сотрудников','Управление',tm,['q34_avatar_admin_list'])
 ];
 if(items.some(i=>i.actions.some(a=>!Object.prototype.hasOwnProperty.call(routes,a))))throw new Error('Uncontracted action');
 function role(status){
  if(!status||status.state!=='active')return null;
  if(status.role==='seller'&&sellers.includes(status.roleTitle))return status.roleTitle;
  if(status.role==='manager'&&managers.includes(status.roleTitle))return status.roleTitle;
  return null;
 }
 function view(status,desktop=false){
  const r=role(status);
  if(!r)return {state:'signed_out',defaultId:null,menu:[],pinned:[],newsGate:'pending',productionReady:false};
  const rows=items.filter(i=>i.roles.includes(r)).map(i=>{const pending=r==='НОВИЧОК'&&['main','point','attach','bonus','vmr','rating'].includes(i.id);return {id:i.id,label:i.label,group:i.group,state:i.actions.length&&!pending?'read_candidate':'unavailable',reason:pending?'newcomer_scope_pending':i.actions.length?'integration_pending':i.reason};});
  const docked=desktop===true&&sellers.includes(r);
  return {state:'active',defaultId:sellers.includes(r)?'main':'results',menu:rows.filter(i=>!docked||i.id!=='rating'),pinned:docked?rows.filter(i=>i.id==='rating'):[],newsGate:'pending',productionReady:false};
 }
 function resolve(status,id,desktop=false){
  const v=view(status,desktop);
  if(v.state!=='active')return {state:'signed_out',id:null,actions:[]};
  const item=[...v.menu,...v.pinned].find(i=>i.id===id);
  if(!item)return {state:'forbidden',id:null,actions:[]};
  const entry=items.find(i=>i.id===id);
  return {state:item.state,id:item.id,placement:v.pinned.some(i=>i.id===id)?'pinned':'menu',actions:item.state==='read_candidate'?[...entry.actions]:[],reason:item.reason};
 }
 // No route inference from URLs, role flags, guest claims, or previous menu state.
 function fromHash(status,hash,desktop=false){
  const m=typeof hash==='string'&&/^#section=([a-z]+)$/.exec(hash);
  return resolve(status,m?m[1]:null,desktop);
 }
 function canRead(status,id,action,desktop=false){
  const r=resolve(status,id,desktop);
  return r.state==='read_candidate'&&r.actions.includes(action);
 }
 return Object.freeze({view,resolve,fromHash,canRead});
});

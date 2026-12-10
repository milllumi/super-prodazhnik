'use strict';
const assert=require('node:assert/strict');
const nav=require('../q34-client-navigation.js');
function exercise(nav,check){
 const cases=[['seller','СП'],['seller','ПТТ'],['seller','НОВИЧОК'],['manager','ТМ'],['manager','РТТ'],['manager','УТТ']];
 const status=(role,roleTitle)=>({state:'active',role,roleTitle});
 for(const [role,title] of cases)for(const desktop of [false,true]){
  const s=status(role,title),v=nav.view(s,desktop),ids=v.menu.map(x=>x.id),p=v.pinned.map(x=>x.id),base=role==='seller',isTm=title==='ТМ';
  check(v.state==='active');check(v.productionReady===false);check(v.newsGate==='pending');check(new Set([...ids,...p]).size===ids.length+p.length);
  check(v.defaultId===(base?'main':'results'));check(ids.includes(v.defaultId));
  check(ids.includes('tasks')===!base);check(ids.includes('rating')===(base&&!desktop));check(p.includes('rating')===(base&&desktop));
  check(ids.includes('links')===isTm);check(ids.includes('auth')===isTm);check(ids.includes('avatars')===isTm);check(ids.includes('tmrating')===isTm);
  check(nav.resolve(s,'news',desktop).state==='unavailable');check(nav.resolve(s,'notifications',desktop).state==='unavailable');
  check(nav.resolve(s,'rating',desktop).state===(base?(title==='НОВИЧОК'?'unavailable':'read_candidate'):'forbidden'));
  check(nav.canRead(s,'rating','q34_seller_rating_get',desktop)===(base&&title!=='НОВИЧОК'));
  check(nav.canRead(s,'rating','q34_seller_rating_photos_get',desktop)===(base&&title!=='НОВИЧОК'));
  if(title==='НОВИЧОК')check(nav.resolve(s,'rating',desktop).reason==='newcomer_scope_pending');
  check(nav.canRead(s,'tmrating','q34_rating_get',desktop)===isTm);
  check(nav.canRead(s,'tasks','q34_receipt_tasks_get',desktop)===!base);
  check(nav.canRead(s,'avatar','q34_avatar_self_get',desktop));
  check(nav.canRead(s,'bonus','q34_motivation_get',desktop)===(base&&title!=='НОВИЧОК'));
  check(nav.canRead(s,'main','q34_personal_get',desktop)===(base&&title!=='НОВИЧОК'));
  check(nav.canRead(s,'vmr','q34_vmr_get',desktop)===(title!=='НОВИЧОК'));
  check(nav.canRead(s,'point','q34_point_get',desktop)===(base&&title!=='НОВИЧОК'));
  check(nav.canRead(s,'attach','q34_receipt_analytics_get',desktop)===(title!=='НОВИЧОК'));
  check(nav.canRead(s,'attach','q34_receipt_tasks_get',desktop)===(title!=='НОВИЧОК'));
  check(nav.canRead(s,'attach','q34_receipt_history_get',desktop)===(title!=='НОВИЧОК'));
  if(title==='НОВИЧОК')for(const id of ['main','point','attach','bonus','vmr']){check(ids.includes(id));check(nav.resolve(s,id,desktop).reason==='newcomer_scope_pending');check(nav.resolve(s,id,desktop).actions.length===0);}
  for(const id of ['__proto__','constructor','g_dayres','g_vmr','unknown','data','undefined',null,{},'rating?role=ТМ'])check(nav.resolve(s,id,desktop).state==='forbidden');
  for(const hash of ['#section=constructor','#section=g_vmr','#section=main&role=ТМ','#section=%6dain','#section=__proto__','#section=','https://example.com/#section=main',null])check(nav.fromHash(s,hash,desktop).state==='forbidden');
  for(const id of [...ids,...p]){
   const entry=nav.resolve(s,id,desktop);
   check(entry.id===id);check(entry.placement===(p.includes(id)?'pinned':'menu'));
   check(nav.fromHash(s,'#section='+id,desktop).id===id);
   for(const action of ['data','news_list','q34_avatar_set','q34_receipt_comment_save','q34_session_login','q34_grant_issue','constructor'])check(!nav.canRead(s,id,action,desktop));
   for(const action of entry.actions)check(nav.canRead(s,id,action,desktop));
   if(entry.state==='unavailable')check(entry.actions.length===0);
  }
  const m=nav.view(s,desktop);m.menu.length=0;check(nav.view(s,desktop).menu.length===ids.length);
  const a=nav.resolve(s,'avatar',desktop);a.actions.push('q34_avatar_set');check(!nav.canRead(s,'avatar','q34_avatar_set',desktop));
  const injected={...s,canLinks:true,guest:{sections:['reports','vmr','dl']},roleOverride:'ТМ'};
  check(nav.resolve(injected,'g_vmr',desktop).state==='forbidden');check(nav.canRead(injected,'links','q34_source_registry_get',desktop)===isTm);
 }
 for(const s of [null,{},status('seller','ТМ'),status('manager','СП'),status('seller','ПТТ '),status('manager','TM'),status('other','ТМ'),...['signed_out','authenticating','ending','cleanup_failed','expired'].map(state=>({state,role:'manager',roleTitle:'ТМ'}))]){
  const v=nav.view(s,true);check(v.state==='signed_out');check(v.menu.length===0);check(v.pinned.length===0);check(!nav.canRead(s,'links','q34_source_registry_get'));check(nav.resolve(s,'main').state==='signed_out');
 }
 // Account switch: no previously permitted route survives role re-evaluation.
 const tm=status('manager','ТМ'),seller=status('seller','ПТТ');
 check(nav.canRead(tm,'links','q34_source_registry_get'));check(!nav.canRead(seller,'links','q34_source_registry_get'));
 check(nav.resolve(seller,'rating',true).placement==='pinned');check(nav.resolve(seller,'rating',false).placement==='menu');
}
let count=0;exercise(nav,b=>{assert.equal(b,true,'assertion '+(count+1));count++;});
console.log('PASS '+count+' Q34 client navigation assertions');

/* Справочник, ТМ Миллер. Separate configured workbook so monthly rollovers
 * cannot erase the reference. No data writes/read-time sheet creation.
 * Enable only after closed acceptance, set script prop reference:book-id
 * to an owner-approved workbook with sheet ReferenceEvents, header event_json.
 * Set reference:publisher-key to the current TM’s exact normalized Access key.
 */
const REF_SHEET_='ReferenceEvents', REF_MAX_EVENTS_=3000;
const REF_DEFAULT_CATS_=[['all','Все темы','◈'],['services','Услуги','⚙'],['sim','SIM и связь','▣'],['devices','Устройства','▯'],['sales','Продажи','↗']];
function refStr_(x,max,required){
 if(typeof x!=='string')return null;const t=x.trim();return t.length>max||required&&!t?null:t;
}
function refMedia_(v){const media=RefSchema.resolve(v);return media?media.href:null;}
function refValidId_(x){return typeof x==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x)}
function refMoscowDay_(){return new Date(Date.now()+3*3600000).toISOString().slice(0,10)}
function refState_(){return {revision:0,categories:REF_DEFAULT_CATS_.map(x=>x.slice()),items:[],ops:Object.create(null)}}
function refApply_(s,event){
 if(!event||event.rev!==s.revision+1||!refValidId_(event.opId)||s.ops[event.opId])throw Error('reference log invalid');
 if(event.categories)s.categories=event.categories;
 if(event.item){s.items=[event.item,...s.items.filter(x=>x.id!==event.item.id)]}
 s.ops[event.opId]={rev:event.rev,signature:event.signature};
 s.revision=event.rev;
}
function refRead_(sh){
 if(sh.getLastRow()<1||sh.getRange(1,1).getDisplayValue()!=='event_json')throw Error('reference schema');
 const n=sh.getLastRow()-1;if(n>REF_MAX_EVENTS_)throw Error('reference log size');
 const s=refState_();
 if(n)sh.getRange(2,1,n,1).getValues().forEach(r=>refApply_(s,JSON.parse(r[0])));
 return s;
}
function refPublic_(s,tm){
 return {ok:true,revision:s.revision,canManage:tm,categories:s.categories,
  items:s.items.filter(x=>tm||x.status==='published').map(x=>({id:x.id,cat:x.cat,type:x.type,title:x.title,summary:x.summary,body:x.body,keywords:x.keywords,status:x.status,link:x.link,updated:x.updated,duration:x.duration,color:x.color,author:x.type==='article'?(x.author||''):''}))};
}
function refChange_(s,req){
 const id=req.id,cmd=req.command,ev={};
 if(cmd==='category_add'||cmd==='category_rename'||cmd==='category_move'||cmd==='category_delete'){
  const c=s.categories.map(x=>x.slice()),index=c.findIndex(x=>x[0]===id);
  if(cmd==='category_add'||cmd==='category_rename'){
   const name=refStr_(req.name,40,true)?.replace(/\s+/g,' ');if(!name)return {error:'bad_value'};
   const norm=x=>x.toLowerCase().replace(/ё/g,'е');
   if(c.some(x=>x[0]!==id&&norm(x[1])===norm(name)))return {error:'duplicate_name'};
   if(cmd==='category_add'){
    if(c.length>=80||!refValidId_(id)||!id.startsWith('cat-')||index>=0)return {error:'bad_value'};
    c.push([id,name,'▤']);
   }else{if(index<1)return {error:'forbidden'};c[index][1]=name}
  }else{
   if(index<1)return {error:'forbidden'};
   if(cmd==='category_move'){
    const dest=index+req.direction;if(![-1,1].includes(req.direction)||dest<1||dest>=c.length)return {error:'bad_value'};
    [c[index],c[dest]]=[c[dest],c[index]];
   }else{if(s.items.some(x=>x.cat===id))return {error:'category_not_empty'};c.splice(index,1)}
  }
  ev.categories=c;return ev;
 }
 if(cmd==='material_save'){
  if(!refValidId_(id)||!s.categories.some(x=>x[0]===req.cat&&x[0]!=='all')||!['video','article'].includes(req.type)||!['draft','published'].includes(req.status))return {error:'bad_value'};
  const title=refStr_(req.title,100,true),keywords=refStr_(req.keywords,240,false);
  const prior=s.items.find(x=>x.id===id);
  const author=req.type==='article'?refStr_(req.author===undefined?(prior?.author||''):req.author,120,false):'';
  let summary=refStr_(req.type==='article'&&req.summary===undefined?(prior?.summary||''):req.summary,220,req.type==='video');
  let body=refStr_(req.body,12000,req.type==='article'),rich=null;
  if(body&&body.startsWith(RefSchema.prefix)){
    rich=RefSchema.unpack(body);if(!rich)return {error:'bad_value'};
    body=RefSchema.pack(rich);
    if(!body||req.type==='article'&&!RefSchema.text(rich).trim()&&!rich.some(n=>['img','video','figure'].includes(n.tag)))return {error:'bad_value'};
  }
  if(title===null||summary===null||body===null||keywords===null||author===null)return {error:'bad_value'};
  if(!summary&&req.type==='article')summary=(rich?RefSchema.text(rich):body).replace(/\s+/g,' ').slice(0,200).trim()||'Статья с медиа';
  const link=req.type==='video'?refMedia_(req.link):'';
  if(req.type==='video'&&req.status==='published'&&!link)return {error:'bad_media'};
  if(req.type==='video'&&req.link&&!link)return {error:'bad_media'};
  if(!s.items.some(x=>x.id===id)&&s.items.length>=500)return {error:'capacity'};
  return {item:{id,cat:req.cat,type:req.type,title,summary,body,keywords,author,status:req.status,link:link||'',updated:refMoscowDay_(),duration:req.type==='video'?'Видео':Math.max(1,Math.ceil((rich?RefSchema.text(rich).length:body.length)/900))+' мин',color:'violet'}};
 }
 if(cmd==='material_status'){
  const x=s.items.find(x=>x.id===id);if(!x||!['draft','published'].includes(req.status))return {error:'bad_value'};
  if(x.type==='video'&&req.status==='published'&&!x.link)return {error:'bad_media'};
  return {item:{...x,status:req.status,updated:refMoscowDay_()}};
 }
 return {error:'bad_request'};
}
function referenceRequest_(req){
 // Never authorize from supplied role/guest/actor. The site's existing
 // sessionUser_ rereads Access and rejects reset/expired sessions.
 const lock=LockService.getScriptLock();
 if(!lock.tryLock(5000))return {error:'busy'};
 try{
  const actor=sessionUser_(ss_(),req.token);
  if(!actor)return {error:'auth'};
  const prop=PropertiesService.getScriptProperties(),bookId=prop.getProperty('reference:book-id'),publisherKey=prop.getProperty('reference:publisher-key');
  const tm=actor.roleTitle==='ТМ'&&!!publisherKey&&actor.key===publisherKey;
  if(req.action!=='reference_list'&&req.action!=='reference_write')return {error:'bad_request'};
  if(req.action==='reference_write'&&!tm)return {error:'forbidden'};
  if(prop.getProperty('reference:enabled')!=='1'||!bookId||!publisherKey)return {error:'reference_unavailable'};
  const sh=SpreadsheetApp.openById(bookId).getSheetByName(REF_SHEET_);
  if(!sh)return {error:'reference_unavailable'};
  const s=refRead_(sh);
  if(req.action==='reference_list')return refPublic_(s,tm);
  if(!refValidId_(req.opId)||!Number.isSafeInteger(req.revision)||req.revision<0)return {error:'bad_request'};
  // Same request may be resent by existing api() after transport failure.
  // Never apply it twice; reject reuse of an operation ID with different data.
  const sigParts=[req.command,req.id,req.name,req.direction,req.cat,req.type,req.title,req.summary,req.body,req.keywords,req.status,req.link];
  if(req.author!==undefined)sigParts.push(['author',req.author]);
  const signature=JSON.stringify(sigParts);
  const prior=s.ops[req.opId];
  if(prior)return prior.signature===signature?refPublic_(s,true):{error:'operation_conflict'};
  if(s.revision!==req.revision)return {error:'revision_conflict'};
  if(s.revision>=REF_MAX_EVENTS_)return {error:'capacity'};
  const event=refChange_(s,req);if(event.error)return event;
  event.rev=s.revision+1;event.opId=req.opId;event.signature=signature;
  const serialized=JSON.stringify(event);
  if(serialized.length>45000)return {error:'bad_value'};
  // Single JSON cell starts with "{", never a spreadsheet formula. No
  // draft/script execution, rows copied from browser or arbitrary sheet IDs.
  const nextRow=sh.getLastRow()+1, maxRows=sh.getMaxRows();
  if(nextRow>maxRows)sh.insertRowsAfter(maxRows,Math.min(250,REF_MAX_EVENTS_+1-maxRows));
  sh.getRange(nextRow,1).setValue(serialized);
  SpreadsheetApp.flush();refApply_(s,event);
  return refPublic_(s,true);
 }catch(e){return {error:'reference_unavailable'}}
 finally{lock.releaseLock()}
}

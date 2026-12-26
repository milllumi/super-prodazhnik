/* Reference uploads: only the configured TM can initiate or resume a single
 * private Drive upload. OAuth tokens and resumable session URIs stay server-side.
 * Independent feature flag reference:upload-enabled, explicit folder property.
 */
const REF_UPLOAD_PREFIX_='reference:upload:v1:', REF_UPLOAD_CHUNK_=2*1024*1024, REF_UPLOAD_MAX_=512*1024*1024;
const REF_UPLOAD_MIME_=['video/mp4','video/webm','video/quicktime','image/jpeg','image/png','image/gif','image/webp'];
function refUploadMagic_(mime,bytes){
 const b=bytes.map(x=>x&255),eq=(i,...a)=>a.every((x,j)=>b[i+j]===x);
 if(mime==='video/mp4'||mime==='video/quicktime')return b.length>=12&&eq(4,102,116,121,112);
 if(mime==='video/webm')return eq(0,26,69,223,163);
 if(mime==='image/jpeg')return eq(0,255,216,255);
 if(mime==='image/png')return eq(0,137,80,78,71,13,10,26,10);
 if(mime==='image/gif')return eq(0,71,73,70,56)&&(b[4]===55||b[4]===57)&&b[5]===97;
 if(mime==='image/webp')return eq(0,82,73,70,70)&&eq(8,87,69,66,80);
 return false;
}
function refUploadFilename_(name){return typeof name==='string'&&name.length<=150&&!/[\\/\u0000-\u001f]/.test(name)&&!!name.trim()?name.trim():null}
function refUploadActor_(req,p){
 const actor=sessionUser_(ss_(),req.token);
 if(!actor)return {error:'auth'};
 if(actor.roleTitle!=='ТМ'||actor.key!==p.getProperty('reference:publisher-key'))return {error:'forbidden'};
 if(p.getProperty('reference:enabled')!=='1'||p.getProperty('reference:upload-enabled')!=='1')return {error:'reference_upload_unavailable'};
 const folder=p.getProperty('reference:media-folder-id');
 if(!folder||!/^[-\w]{10,150}$/.test(folder))return {error:'reference_upload_unavailable'};
 return {actor,folder};
}
function refUploadPrivateFolder_(id){
 const f=DriveApp.getFolderById(id);
 if(f.isTrashed()||f.getSharingAccess()!==DriveApp.Access.PRIVATE)throw Error('Folder must remain restricted');
 return f;
}
function refUploadLocation_(res){
 const headers=res.getAllHeaders();const k=Object.keys(headers).find(x=>x.toLowerCase()==='location');const u=k?String(headers[k]):'';
 return /^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?[^\s<>"']{1,1800}$/.test(u)&&/(?:[?&])upload_id=/.test(u)?u:null;
}
function refUploadFetch_(uri,options){
 if(!/^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?/.test(uri))throw Error('Unexpected Drive URI');
 return UrlFetchApp.fetch(uri,{...options,muteHttpExceptions:true,followRedirects:false,headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken(),...(options.headers||{})}});
}
function refUploadPublic_(s){return {ok:true,id:s.id,offset:s.next,total:s.size,chunkSize:REF_UPLOAD_CHUNK_,done:!!s.link,link:s.link||''}}
function refUploadApplyResponse_(s,res){
 const code=res.getResponseCode();
 if(code===308){
  const h=res.getAllHeaders(),k=Object.keys(h).find(x=>x.toLowerCase()==='range'),range=k?String(h[k]).match(/^bytes=0-(\d+)$/):null;
  const next=range?Number(range[1])+1:0;
  if(!Number.isSafeInteger(next)||next>s.size||next<s.next)throw Error('Invalid upload range');
  s.next=next; return;
 }
 if(code===200||code===201){
  const json=JSON.parse(res.getContentText());
  if(!/^[-\w]{10,150}$/.test(json.id||'')||!Array.isArray(json.parents)||!json.parents.includes(s.folder)||Number(json.size)!==s.size||json.mimeType!==s.mime)throw Error('Drive result mismatch');
  s.next=s.size;s.link='https://drive.google.com/file/d/'+json.id+'/preview';s.uri='';return;
 }
 if(code===404||code===410){s.expired=true;return}
 throw Error('Drive returned '+code);
}
function refUploadLease_(p,id,actor,folder){
 const lock=LockService.getScriptLock();if(!lock.tryLock(3500))return {error:'busy'};
 try{
  const raw=p.getProperty(REF_UPLOAD_PREFIX_+id);if(!raw)return {error:'upload_missing'};
  const s=JSON.parse(raw);
  if(s.owner!==actor.key||s.folder!==folder)return {error:'forbidden'};
  if(s.expired||Date.now()-s.created>6*3600000)return {error:'upload_expired'};
  if(s.link)return {complete:s};
  if(s.lease&&s.leaseUntil>Date.now())return {error:'busy'};
  s.lease=Utilities.getUuid();s.leaseUntil=Date.now()+120000;p.setProperty(REF_UPLOAD_PREFIX_+id,JSON.stringify(s));return {state:s};
 }finally{lock.releaseLock()}
}
function refUploadCommit_(p,s){
 const lock=LockService.getScriptLock();if(!lock.tryLock(3500))return false;
 try{
  const raw=p.getProperty(REF_UPLOAD_PREFIX_+s.id);if(!raw)return false;
  const previous=JSON.parse(raw);if(previous.lease!==s.lease)return false;
  delete s.lease;delete s.leaseUntil;p.setProperty(REF_UPLOAD_PREFIX_+s.id,JSON.stringify(s));return true;
 }finally{lock.releaseLock()}
}
function referenceUploadRequest_(req){
 const p=PropertiesService.getScriptProperties(),access=refUploadActor_(req,p);if(access.error)return access;
 const {actor,folder}=access;
 try{
  if(req.action==='reference_media_begin'){
   const name=refUploadFilename_(req.name),mime=req.mime,size=req.size;
   if(!name||!REF_UPLOAD_MIME_.includes(mime)||!Number.isSafeInteger(size)||size<12||size>REF_UPLOAD_MAX_)return {error:'bad_file'};
   if(mime.startsWith('image/')&&size>15*1024*1024)return {error:'bad_file'};
   refUploadPrivateFolder_(folder);
   // Limit unfinished sessions. No content is written to app properties.
   const lock=LockService.getScriptLock();if(!lock.tryLock(3500))return {error:'busy'};
   let id,slot;
   try{
    let active=0;const keys=p.getKeys().filter(k=>k.startsWith(REF_UPLOAD_PREFIX_));
    for(const k of keys){let s;try{s=JSON.parse(p.getProperty(k))}catch(_){continue}
     if(s.owner===actor.key){if(Date.now()-s.created>6*3600000)p.deleteProperty(k);else if(!s.link&&!s.expired)active++;}
    }
    if(active>=3)return {error:'upload_limit'};
    id=Utilities.getUuid();slot={id,owner:actor.key,folder,mime,size,name,next:0,created:Date.now(),lease:'starting',leaseUntil:Date.now()+120000};p.setProperty(REF_UPLOAD_PREFIX_+id,JSON.stringify(slot));
   }finally{lock.releaseLock()}
   try{
    const res=refUploadFetch_('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,parents,mimeType,size',{method:'post',contentType:'application/json',headers:{'X-Upload-Content-Type':mime,'X-Upload-Content-Length':String(size)},payload:JSON.stringify({name,mimeType:mime,parents:[folder]})});
    if(res.getResponseCode()!==200&&res.getResponseCode()!==201)throw Error('Drive init');
    slot.uri=refUploadLocation_(res);if(!slot.uri)throw Error('Drive session missing');
    if(!refUploadCommit_(p,slot))return {error:'busy'};
    return refUploadPublic_(slot);
   }catch(e){slot.expired=true;refUploadCommit_(p,slot);return {error:'upload_unavailable'}}
  }
  if(!refValidId_(req.id))return {error:'bad_request'};
  if(!['reference_media_chunk','reference_media_status'].includes(req.action))return {error:'bad_request'};
  refUploadPrivateFolder_(folder);
  const lease=refUploadLease_(p,req.id,actor,folder);if(lease.error)return lease;if(lease.complete)return refUploadPublic_(lease.complete);
  const s=lease.state;
  let error;
  try{
   if(req.action==='reference_media_status'){
    refUploadApplyResponse_(s,refUploadFetch_(s.uri,{method:'put',headers:{'Content-Range':'bytes */'+s.size},payload:''}));
   }else{
    if(!Number.isSafeInteger(req.offset)||req.offset!==s.next)error='upload_offset';
    else if(typeof req.data!=='string'||req.data.length>Math.ceil(REF_UPLOAD_CHUNK_/3)*4+8)error='bad_chunk';
    else{
     const bytes=Utilities.base64Decode(req.data);
     if(bytes.length<1||bytes.length>REF_UPLOAD_CHUNK_||s.next+bytes.length>s.size||(s.next+bytes.length<s.size&&bytes.length%262144!==0))error='bad_chunk';
     else if(s.next===0&&!refUploadMagic_(s.mime,bytes.slice(0,32))){error='bad_file';s.expired=true;}
     else refUploadApplyResponse_(s,refUploadFetch_(s.uri,{method:'put',contentType:s.mime,headers:{'Content-Range':'bytes '+s.next+'-'+(s.next+bytes.length-1)+'/'+s.size},payload:bytes}));
    }
   }
  }catch(e){error='upload_retry'}
  if(!refUploadCommit_(p,s))return {error:'busy'};
  if(s.expired&&!error)return {error:'upload_expired'};
  return error?{error,offset:s.next,id:s.id}:refUploadPublic_(s);
 }catch(e){return {error:'upload_unavailable'}}
}

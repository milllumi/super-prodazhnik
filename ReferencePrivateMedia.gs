/* Private Drive media retrieval through the existing SUPER PROдажник session.
 * The file must be referenced by a viewable material and be in our private folder.
 * No download URLs, credentials or arbitrary Drive access are issued.
 */
const REF_MEDIA_LIMIT_=32*1024*1024, REF_MEDIA_PART_=2*1024*1024;
function refPrivateFileId_(src){
 const m=RefSchema.resolve(src);
 return m?.provider==='Google Drive'?(m.href.match(/^https:\/\/drive\.google\.com\/file\/d\/([-\w]{10,150})\/preview(?:\?|$)/)||[])[1]||null:null;
}
function refPrivateHasFile_(item,id){
 if(item.type==='video'&&refPrivateFileId_(item.link)===id)return true;
 const nodes=RefSchema.unpack(item.body)||[];
 function match(n){return typeof n==='object'&&n!==null&&((['video','img'].includes(n.tag)&&refPrivateFileId_(n.attrs?.src)===id)||(n.children||[]).some(match))}
 return nodes.some(match);
}
function refPrivateMediaAccess_(req,p){
 const actor=sessionUser_(ss_(),req.token);
 if(!actor)return {error:'auth'};
 if(p.getProperty('reference:enabled')!=='1'||p.getProperty('reference:playback-enabled')!=='1')return {error:'media_unavailable'};
 const folder=p.getProperty('reference:media-folder-id'),pub=p.getProperty('reference:publisher-key'),book=p.getProperty('reference:book-id');
 if(!folder||!pub||!book||!/^[-\w]{10,150}$/.test(folder))return {error:'media_unavailable'};
 if(!refValidId_(req.materialId)||typeof req.fileId!=='string'||!/^[-\w]{10,150}$/.test(req.fileId))return {error:'bad_request'};
 const sh=SpreadsheetApp.openById(book).getSheetByName(REF_SHEET_);
 if(!sh)return {error:'media_unavailable'};
 const item=refRead_(sh).items.find(x=>x.id===req.materialId);
 const owner=actor.key===pub&&actor.roleTitle==='ТМ';
 if(!item||(!owner&&item.status!=='published')||!refPrivateHasFile_(item,req.fileId))return {error:'forbidden'};
 return {folder,id:req.fileId};
}
function refPrivateDriveFetch_(id,query,headers){
 return UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(id)+'?'+query,
  {method:'get',headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken(),...(headers||{})},muteHttpExceptions:true,followRedirects:false});
}
function referencePrivateMediaRequest_(req){
 try{
  const p=PropertiesService.getScriptProperties(),access=refPrivateMediaAccess_(req,p);
  if(access.error)return access;
  refUploadPrivateFolder_(access.folder);
  const meta=refPrivateDriveFetch_(access.id,'fields=id,parents,mimeType,size,trashed,shared,version,capabilities(canDownload)');
  if(meta.getResponseCode()!==200)return {error:'media_unavailable'};
  const m=JSON.parse(meta.getContentText()),size=Number(m.size),version=String(m.version||'');
  if(m.id!==access.id||m.trashed!==false||m.shared!==false||!Array.isArray(m.parents)||m.parents.length!==1||m.parents[0]!==access.folder||m.capabilities?.canDownload!==true)return {error:'forbidden'};
  if(!REF_UPLOAD_MIME_.includes(m.mimeType)||!Number.isSafeInteger(size)||size<12||!/^\d+$/.test(version))return {error:'media_unavailable'};
  if(size>REF_MEDIA_LIMIT_)return {error:'media_too_large'};
  if(req.action==='reference_play_meta')return {ok:true,size,mime:m.mimeType,version,chunkSize:REF_MEDIA_PART_};
  if(req.action!=='reference_play_chunk'||!Number.isSafeInteger(req.offset)||req.offset<0||req.offset>=size||req.offset%REF_MEDIA_PART_!==0)return {error:'bad_request'};
  if(req.version!==version)return {error:'media_changed'};
  const end=Math.min(size,req.offset+REF_MEDIA_PART_)-1;
  const bytes=refPrivateDriveFetch_(access.id,'alt=media',{Range:'bytes='+req.offset+'-'+end});
  const h=bytes.getAllHeaders(),key=Object.keys(h).find(k=>k.toLowerCase()==='content-range');
  if(bytes.getResponseCode()!==206||!key||String(h[key])!=='bytes '+req.offset+'-'+end+'/'+size)return {error:'media_unavailable'};
  const data=bytes.getContent();if(data.length!==end-req.offset+1)return {error:'media_unavailable'};
  // Check authorization again after I/O: publishing/role changes during fetch fail closed.
  const again=refPrivateMediaAccess_(req,p);if(again.error||again.id!==access.id||again.folder!==access.folder)return again.error?again:{error:'forbidden'};
  return {ok:true,offset:req.offset,next:end+1,version,data:Utilities.base64Encode(data)};
 }catch(_){return {error:'media_unavailable'}}
}

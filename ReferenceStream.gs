/* Range streaming. Site auth and material visibility rechecked on every request.
   Legacy Drive links must be individually approved in server-only configuration. */
const REF_STREAM_MAX_=512*1024*1024, REF_STREAM_PART_=2*1024*1024;
function refStreamAccess_(req,p){
 const actor=sessionUser_(ss_(),req.token);
 if(!actor)return {error:'auth'};
 if(p.getProperty('reference:enabled')!=='1'||p.getProperty('reference:stream-enabled')!=='1')return {error:'stream_unavailable'};
 const folder=p.getProperty('reference:media-folder-id'),pub=p.getProperty('reference:publisher-key'),book=p.getProperty('reference:book-id');
 if(!folder||!pub||!book||!/^[-\w]{10,150}$/.test(folder))return {error:'stream_unavailable'};
 if(!refValidId_(req.materialId)||typeof req.fileId!=='string'||!/^[-\w]{10,150}$/.test(req.fileId))return {error:'bad_request'};
 const sh=SpreadsheetApp.openById(book).getSheetByName(REF_SHEET_);
 if(!sh)return {error:'stream_unavailable'};
 const item=refRead_(sh).items.find(x=>x.id===req.materialId),owner=actor.key===pub&&actor.roleTitle==='ТМ';
 if(!item||(!owner&&item.status!=='published')||!refPrivateHasFile_(item,req.fileId))return {error:'forbidden'};
 // No general read access outside the private application folder.
 const legacy=(p.getProperty('reference:stream-legacy-ids')||'').split(',').map(s=>s.trim()).filter(x=>/^[-\w]{10,150}$/.test(x)).slice(0,100);
 return {folder,id:req.fileId,legacy:legacy.includes(req.fileId)};
}
function referenceStreamRequest_(req){
 try{
  const p=PropertiesService.getScriptProperties(),access=refStreamAccess_(req,p);
  if(access.error)return access;
  refUploadPrivateFolder_(access.folder);
  const meta=refPrivateDriveFetch_(access.id,'fields=id,parents,mimeType,size,trashed,shared,ownedByMe,version,capabilities(canDownload)');
  if(meta.getResponseCode()!==200)return {error:'stream_unavailable'};
  const m=JSON.parse(meta.getContentText()),size=Number(m.size),version=String(m.version||'');
  if(m.id!==access.id||m.trashed!==false||m.shared!==false||m.ownedByMe!==true||m.capabilities?.canDownload!==true)return {error:'forbidden'};
  const inFolder=Array.isArray(m.parents)&&m.parents.length===1&&m.parents[0]===access.folder;
  if(!inFolder&&!access.legacy)return {error:'forbidden'};
  if(!['video/mp4','video/webm','video/quicktime'].includes(m.mimeType)||!Number.isSafeInteger(size)||size<12||!/^\d+$/.test(version))return {error:'stream_unavailable'};
  if(size>REF_STREAM_MAX_)return {error:'stream_too_large'};
  if(req.action==='reference_stream_meta')return {ok:true,size,mime:m.mimeType,version,partSize:REF_STREAM_PART_};
  if(req.action!=='reference_stream_part'||!Number.isSafeInteger(req.offset)||req.offset<0||req.offset>=size||!Number.isSafeInteger(req.length)||req.length<1||req.length>REF_STREAM_PART_||req.offset+req.length>size)return {error:'bad_request'};
  if(req.version!==version)return {error:'media_changed'};
  const end=req.offset+req.length-1,bytes=refPrivateDriveFetch_(access.id,'alt=media',{Range:'bytes='+req.offset+'-'+end});
  const h=bytes.getAllHeaders(),key=Object.keys(h).find(k=>k.toLowerCase()==='content-range');
  if(bytes.getResponseCode()!==206||!key||String(h[key])!=='bytes '+req.offset+'-'+end+'/'+size)return {error:'stream_unavailable'};
  const data=bytes.getContent();if(data.length!==req.length)return {error:'stream_unavailable'};
  const again=refStreamAccess_(req,p);if(again.error||again.id!==access.id||again.folder!==access.folder||(!inFolder&&!again.legacy))return again.error?again:{error:'forbidden'};
  return {ok:true,offset:req.offset,next:end+1,version,data:Utilities.base64Encode(data)};
 }catch(_){return {error:'stream_unavailable'}}
}

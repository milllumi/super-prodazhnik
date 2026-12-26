(() => {
'use strict';
const mimetypes=['video/mp4','video/webm','video/quicktime','image/jpeg','image/png','image/gif','image/webp'];
const ext={mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp'};
function b64(bytes){let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(text)}
const fail=r=>({auth:'Сессия истекла.',forbidden:'Загрузку разрешено выполнять только ТМ.',reference_upload_unavailable:'Загрузку пока не подключили к Google Диску.',bad_file:'Формат или размер файла не поддерживается.',upload_expired:'Сессия загрузки истекла. Выбери файл заново.',upload_missing:'Загрузку не удалось восстановить.',upload_limit:'Сначала заверши начатые загрузки.'})[r?.error]||'Загрузка не подтверждена.';
async function upload(file,request,progress=()=>{},signal){
 if(!file?.name||file.size<12||file.size>512*1024*1024)throw Error('Максимальный размер — 512 МБ.');
 const mime=mimetypes.includes(file.type)?file.type:ext[file.name.split('.').at(-1).toLowerCase()];
 if(!mime||mime.startsWith('image/')&&file.size>15*1024*1024)throw Error('Неподдерживаемый тип файла.');
 const check=()=>{if(signal?.aborted)throw Error('Загрузка отменена.')};
 check();let s=await request({action:'reference_media_begin',name:file.name,mime,size:file.size},signal);if(!s?.ok)throw Error(fail(s));
 const id=s.id;let retries=0;progress(0);
 while(!s.done){check();if(!Number.isSafeInteger(s.offset)||s.offset<0||s.offset>file.size||!Number.isSafeInteger(s.chunkSize)||s.chunkSize<262144||s.chunkSize%262144!==0)throw Error('Сервер вернул неверное состояние загрузки.');
  if(s.offset===file.size)throw Error('Сервер не подтвердил файл.');
  const bytes=new Uint8Array(await file.slice(s.offset,Math.min(file.size,s.offset+s.chunkSize)).arrayBuffer());check();
  let next;try{next=await request({action:'reference_media_chunk',id,offset:s.offset,data:b64(bytes)},signal)}catch(_){next={error:'upload_retry'}}
  if(next?.ok){if(next.offset<=s.offset&&!next.done)throw Error('Сервер не подтвердил часть файла.');s=next;retries=0;progress(s.offset/file.size);continue}
  if(!['upload_retry','upload_offset','busy'].includes(next?.error))throw Error(fail(next));
  let status; do{
   if(++retries>3)throw Error('Не удалось возобновить загрузку.');
   await new Promise(r=>setTimeout(r,500*retries));check();
   try{status=await request({action:'reference_media_status',id},signal)}catch(_){check();status={error:'upload_retry'}}
   check();if(!status?.ok&&!['busy','upload_retry'].includes(status?.error))throw Error(fail(status));
  }while(!status?.ok);
  if(status.offset<s.offset)throw Error('Сервер вернул устаревшие данные.');
  s=status;progress(s.offset/file.size)
 }
 const resolved=globalThis.ReferenceSchema.resolve(s.link);if(!resolved||resolved.provider!=='Google Drive'||s.offset!==file.size)throw Error('Файл не подтверждён Google Диском.');
 progress(1);return resolved.href;
}
globalThis.ReferenceClientUpload={upload};
})();

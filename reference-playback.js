(()=>{
'use strict';
const max=32*1024*1024,chunk=2*1024*1024;
const errorText={auth:'Сессия истекла. Войди снова.',forbidden:'Доступ к файлу закрыт.',media_too_large:'Файл больше 32 МБ. Используй сжатое видео.',media_changed:'Файл изменился. Открой материал заново.',media_unavailable:'Файл недоступен. Проверь, что он в закрытой папке сайта.'};
async function prepare(url,opts,progress=()=>{}){
 const m=globalThis.ReferenceSchema.resolve(url);
 const id=m?.provider==='Google Drive'&&m.href.match(/^https:\/\/drive\.google\.com\/file\/d\/([-\w]{10,150})\/preview(?:\?|$)/)?.[1];
 if(!id||!opts?.materialId||!opts?.request||!opts?.signal)throw Error('Сначала сохрани материал как черновик.');
 const check=()=>{if(opts.signal.aborted||!opts.valid())throw Error('Просмотр завершён.')};
 const call=async(action,more={})=>{
    check();const r=await opts.request({action,materialId:opts.materialId,fileId:id,...more},opts.signal);check();
    if(!r?.ok){if(r?.error==='auth'||r?.error==='pin_reset_required')opts.onAuth?.();throw Error(errorText[r?.error]||'Не удалось загрузить видео. Повтори попытку.')}return r;
 };
 const mdata=await call('reference_play_meta');
 const {size,mime,version,chunkSize}=mdata;
 if(!Number.isSafeInteger(size)||size<12||size>max||chunkSize!==chunk||!/^\d+$/.test(version)||!['video/mp4','video/webm','video/quicktime','image/jpeg','image/png','image/gif','image/webp'].includes(mime))throw Error('Неверные данные файла.');
 const parts=[];
 for(let offset=0;offset<size;){
   const part=await call('reference_play_chunk',{offset,version});
   const expected=Math.min(offset+chunk,size);
   if(part.offset!==offset||part.next!==expected||part.version!==version||typeof part.data!=='string'||part.data.length!==4*Math.ceil((expected-offset)/3))throw Error('Неполный файл.');
   const raw=atob(part.data);if(raw.length!==expected-offset)throw Error('Неверный размер файла.');
   const bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
   parts.push(bytes);offset=expected;progress(offset/size);
 }
 // Final authorization and file consistency check before yielding browser-local URL.
 const last=await call('reference_play_meta');if(last.version!==version||last.size!==size||last.mime!==mime)throw Error('Файл изменился.');
 check();const objectUrl=URL.createObjectURL(new Blob(parts,{type:mime}));
 let revoked=false;const revoke=()=>{if(!revoked){revoked=true;URL.revokeObjectURL(objectUrl)}};
 opts.signal.addEventListener('abort',revoke,{once:true});if(opts.signal.aborted){revoke();throw Error('Просмотр завершён.')}
 return {url:objectUrl,mime,revoke};
}
globalThis.ReferencePrivateMedia={prepare};
})();

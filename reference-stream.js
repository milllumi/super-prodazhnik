(()=>{
'use strict';
const PROTO='reference-stream-v1',MAX=512*1024*1024,PART=2*1024*1024,sessions=new Map();
const errors={auth:'Сессия истекла. Войди снова.',forbidden:'Доступ к видео закрыт.',stream_unavailable:'Потоковое видео пока недоступно.',stream_too_large:'Видео больше 512 МБ.',media_changed:'Видео изменилось. Открой материал заново.'};
function active(s){return !!s&&!s.signal.aborted&&s.access.valid()}
function toError(r){return Error(errors[r?.error]||'Не удалось открыть потоковое видео.')}
function validMeta(m){return m?.ok===true&&Number.isSafeInteger(m.size)&&m.size>=12&&m.size<=MAX&&m.partSize===PART&&['video/mp4','video/webm','video/quicktime'].includes(m.mime)&&/^\d+$/.test(m.version)}
const workerError=()=>Object.assign(Error('Обнови сайт для потокового просмотра.'),{code:'worker_unavailable'});
async function workerReady(){
 if(!navigator.serviceWorker||!navigator.serviceWorker.controller)throw workerError();
 const worker=navigator.serviceWorker.controller,reg=await navigator.serviceWorker.getRegistration();
 if(!reg||!reg.scope||new URL(reg.scope).origin!==location.origin)throw workerError();
 const ready=await new Promise(resolve=>{
  const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();resolve(false)},2500);
  ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data?.ok===true&&e.data.version===1)};
  try{worker.postMessage({type:PROTO+'-ping'},[ch.port2])}catch(_){clearTimeout(timer);ch.port1.close();resolve(false)}
 });
 if(!ready||navigator.serviceWorker.controller!==worker)throw workerError();
 return reg.scope;
}
async function sendRequest(s,kind,fields={},signal=s.signal){
 if(!active(s)||signal.aborted)return {error:'auth'};
 const action=kind==='meta'?'reference_stream_meta':'reference_stream_part';
 let r;
 for(let attempt=0;attempt<3;attempt++){
  if(!active(s)||signal.aborted)return {error:'auth'};
  try{r=await s.access.request({action,materialId:s.access.materialId,fileId:s.fileId,...fields},signal)}catch(_){r={error:'stream_unavailable'}}
  if(!active(s)||signal.aborted)return {error:'auth'};
  if(!['stream_unavailable','busy','server'].includes(r?.error)||attempt===2)break;
  await new Promise(resolve=>setTimeout(resolve,300*(attempt+1)));
 }
 if(r?.error==='auth'||r?.error==='pin_reset_required'){s.access.onAuth?.();s.revoke()}
 return r;
}
async function handleMessage(e){
 const msg=e.data,port=e.ports?.[0];
 if(msg?.type!==PROTO||!port)return;
 const s=sessions.get(msg.streamId);
 if(e.source!==navigator.serviceWorker.controller||!active(s)||!['meta','part'].includes(msg.kind)){port.postMessage({error:'forbidden'});port.close();return}
 const requestController=new AbortController(),abort=()=>requestController.abort();
 s.signal.addEventListener('abort',abort,{once:true});port.onmessage=m=>{if(m.data?.cancel)abort()};
 try{
  let fields={};if(msg.kind==='part'){
   if(!Number.isSafeInteger(msg.offset)||msg.offset<0||!Number.isSafeInteger(msg.length)||msg.length<1||msg.length>PART||msg.offset+msg.length>s.meta.size||msg.version!==s.meta.version){port.postMessage({error:'bad_request'});return}
   fields={offset:msg.offset,length:msg.length,version:msg.version};
  }
  const r=await sendRequest(s,msg.kind,fields,requestController.signal);
  if(!active(s)||requestController.signal.aborted)return;
  if(msg.kind==='meta'&&r?.ok&&(!validMeta(r)||r.version!==s.meta.version||r.size!==s.meta.size||r.mime!==s.meta.mime)){port.postMessage({error:'media_changed'});return}
  port.postMessage(r||{error:'stream_unavailable'});
 }catch(_){if(!requestController.signal.aborted)port.postMessage({error:'stream_unavailable'})}
 finally{s.signal.removeEventListener('abort',abort);try{port.close()}catch(_){}}
}
if(typeof navigator!=='undefined'&&navigator.serviceWorker)navigator.serviceWorker.addEventListener('message',handleMessage);
async function prepare(url,access,progress=()=>{}){
 const m=globalThis.ReferenceSchema.resolve(url);
 const fileId=m?.provider==='Google Drive'&&m.href.match(/^https:\/\/drive\.google\.com\/file\/d\/([-\w]{10,150})\/preview(?:\?|$)/)?.[1];
 if(!fileId||!access?.materialId||!access?.request||!access?.signal)throw Error('Сначала сохрани материал как черновик.');
 if(access.signal.aborted||!access.valid())throw Error('Просмотр завершён.');
 const scope=await workerReady();
 const ctl=new AbortController(),s={access,fileId,signal:ctl.signal};
 const id=crypto.randomUUID();const revoke=()=>{ctl.abort();sessions.delete(id);access.signal.removeEventListener('abort',revoke)};s.revoke=revoke;
 access.signal.addEventListener('abort',revoke,{once:true});
 try{const meta=await sendRequest(s,'meta');if(!validMeta(meta))throw toError(meta);if(!active(s))throw Error('Просмотр завершён.');s.meta=meta;sessions.set(id,s);progress(1);return {url:new URL('reference-stream/'+id,scope).href,mime:meta.mime,revoke,stream:true}}
 catch(e){revoke();throw e}
}
globalThis.ReferenceStream={prepare};
})();

/* Virtual media URL; the owning application page mediates each private part.
   No auth tokens or file IDs are present in this worker or the URL. */
(()=>{
'use strict';
const PART=2*1024*1024,MAX=512*1024*1024,PROTO='reference-stream-v1';
const privateHeaders={'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff'};
function parseRange(value,size){
 if(!Number.isSafeInteger(size)||size<1)return null;
 if(!value)return {start:0,end:size-1,partial:false};
 const m=value.match(/^bytes=(\d*)-(\d*)$/);if(!m||(!m[1]&&!m[2]))return null;
 let start,end;
 if(!m[1]){const n=Number(m[2]);if(!Number.isSafeInteger(n)||n<1)return null;start=Math.max(0,size-n);end=size-1}
 else{start=Number(m[1]);end=m[2]?Number(m[2]):size-1;if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||end<start)return null;end=Math.min(size-1,end)}
 return {start,end,partial:true};
}
const validMeta=m=>m?.ok===true&&Number.isSafeInteger(m.size)&&m.size>=12&&m.size<=MAX&&m.partSize===PART&&['video/mp4','video/webm','video/quicktime'].includes(m.mime)&&/^\d+$/.test(m.version);
const statusFor=r=>r?.error==='auth'||r?.error==='pin_reset_required'?401:r?.error==='forbidden'?403:r?.error==='media_changed'?409:503;
const fail=(status,extra={})=>new Response(null,{status,headers:{...privateHeaders,...extra}});
function decodePart(r,start,end,version){
 if(!r?.ok||r.offset!==start||r.next!==end+1||r.version!==version||typeof r.data!=='string'||r.data.length!==4*Math.ceil((end-start+1)/3))throw Error('Range reply mismatch');
 const raw=atob(r.data);if(raw.length!==end-start+1)throw Error('Range byte count mismatch');
 const bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);return bytes;
}
function ask(client,streamId,kind,fields={},timeout=45000){
 let cancel;
 const promise=new Promise((resolve,reject)=>{
  const channel=new MessageChannel();let settled=false;
  const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);channel.port1.close();error?reject(error):resolve(result)};
  const timer=setTimeout(()=>{try{channel.port1.postMessage({cancel:true})}catch(_){}finish(Error('Media request timed out'))},timeout);
  cancel=()=>{try{channel.port1.postMessage({cancel:true})}catch(_){}finish(Error('Media request cancelled'))};
  channel.port1.onmessage=e=>finish(null,e.data);
  channel.port1.onmessageerror=()=>finish(Error('Media worker message invalid'));
  try{client.postMessage({type:PROTO,streamId,kind,...fields},[channel.port2])}catch(e){finish(e)}
 });
 return {promise,cancel:()=>cancel?.()};
}
async function respond(request,client,streamId,requestFn=ask){
 if(!client)return fail(403);
 if(!['GET','HEAD'].includes(request.method))return fail(405,{Allow:'GET, HEAD'});
 let meta;try{meta=await requestFn(client,streamId,'meta').promise}catch(_){return fail(503)}
 if(!validMeta(meta))return fail(statusFor(meta));
 const range=parseRange(request.headers.get('Range'),meta.size);
 if(!range)return fail(416,{'Content-Range':'bytes */'+meta.size,'Accept-Ranges':'bytes'});
 const {start,end,partial}=range,headers={...privateHeaders,'Content-Type':meta.mime,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'};
 if(partial)headers['Content-Range']='bytes '+start+'-'+end+'/'+meta.size;
 if(request.method==='HEAD')return new Response(null,{status:partial?206:200,headers});
 // The browser pulls in-order; at most three fragments are in flight, never an entire file.
 let cursor=start,nextOffset=start,cancelled=false,queue=[];
 const cancelAll=()=>{for(const pending of queue)pending.rpc.cancel();queue=[]};
 function fill(){
  while(!cancelled&&queue.length<3&&nextOffset<=end){
   const offset=nextOffset,last=Math.min(end,offset+PART-1),rpc=requestFn(client,streamId,'part',{offset,length:last-offset+1,version:meta.version});
   queue.push({offset,last,rpc,settled:rpc.promise.then(value=>({value}),error=>({error}))});nextOffset=last+1;
  }
 }
 const body=new ReadableStream({
  async pull(controller){
   if(cancelled)return;
   if(cursor>end){controller.close();return}
   try{
    fill();const pending=queue[0],result=await pending.settled;if(cancelled)return;
    if(result.error)throw result.error;
    const bytes=decodePart(result.value,pending.offset,pending.last,meta.version);queue.shift();cursor=pending.last+1;
    controller.enqueue(bytes);if(cursor>end)controller.close();
   }catch(e){cancelAll();if(!cancelled)controller.error(e)}
  },
  cancel(){cancelled=true;cancelAll()}
 },{highWaterMark:0});
 return new Response(body,{status:partial?206:200,headers});
}
function handle(event){
 const scope=new URL(self.registration.scope),u=new URL(event.request.url),prefix=scope.pathname+'reference-stream/';
 if(u.origin!==scope.origin||!u.pathname.startsWith(prefix))return false;
 const id=u.pathname.slice(prefix.length),valid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)&&!u.search;
 event.respondWith((async()=>{
  if(!valid||!event.clientId||event.request.mode==='navigate')return fail(403);
  const client=await self.clients.get(event.clientId);if(!client||client.type!=='window'||!client.url.startsWith(scope.href))return fail(403);
  return respond(event.request,client,id);
 })().catch(()=>fail(503)));
 return true;
}
if(typeof self!=='undefined'&&self.addEventListener)self.addEventListener('message',e=>{if(e.data?.type===PROTO+'-ping'&&e.ports?.[0]){e.ports[0].postMessage({ok:true,version:1});e.ports[0].close()}});
globalThis.ReferenceStreamSw={handle,parseRange,respond,decodePart,validMeta};
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.ReferenceStreamSw;
})();

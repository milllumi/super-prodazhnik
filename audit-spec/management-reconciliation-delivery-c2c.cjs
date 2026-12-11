'use strict';
// Browser-only guarded delivery, no network. Already committed clipboard/download side effects cannot be revoked.
function createDelivery(doc,win){
 if(!doc||!win)throw Error("browser");
 const live=g=>{try{return typeof g==="function"&&g()===true}catch{return false}};
 const panels=["main","operator","alert"],kinds=["text","chart","card","xlsx"];
 return async function deliver(kind,value,guard,meta){
  if(!kinds.includes(kind)||!meta||!panels.includes(meta.panel)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(meta.period)||!live(guard))return false;
  try{
   if(kind==="xlsx"){
    if(!(value?.bytes instanceof Uint8Array)||!value.bytes.length||!win.URL?.createObjectURL||!win.URL?.revokeObjectURL)return false;
    let url=null,a=null,clicked=false;
    try{
     if(!live(guard))return false;
     url=win.URL.createObjectURL(new win.Blob([value.bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
     if(!live(guard))return false;
     a=doc.createElement("a");a.href=url;a.download="SUPER-reconciliation-"+meta.panel+"-"+meta.period+"-audit.xlsx";a.hidden=true;
     doc.body.append(a);if(!live(guard))return false;a.click();clicked=true;return true;
    }finally{
     a?.remove();
     if(url!==null){if(clicked&&typeof win.setTimeout==="function"){try{win.setTimeout(()=>win.URL.revokeObjectURL(url),1000)}catch{win.URL.revokeObjectURL(url)}}else win.URL.revokeObjectURL(url)}
    }
   }
   if(kind==="text"){
    if(typeof value!=="string"||!win.navigator?.clipboard?.writeText||!live(guard))return false;
    await win.navigator.clipboard.writeText(value);return live(guard);
   }
   if(typeof value?.canvas?.toBlob!=="function"||!win.ClipboardItem||!win.navigator?.clipboard?.write||!live(guard))return false;
   // Call write inside the initiating gesture. The deferred blob rejects if authority changes before encoding completes.
   const blob=new Promise((resolve,reject)=>{value.canvas.toBlob(b=>{
    if(!live(guard)||!b||b.type!=="image/png"||!(b.size>0)){reject(Error("PNG unavailable or stale"));return}resolve(b)
   },"image/png")});
   blob.catch(()=>{});
   if(!live(guard))return false;
   const item=new win.ClipboardItem({"image/png":blob});
   if(!live(guard))return false;
   await win.navigator.clipboard.write([item]);return live(guard);
  }catch{return false}
 };
}
module.exports={createDelivery};

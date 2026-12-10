'use strict';
// Exclusive lease over the existing q34 shared loader; no duplicate DOM or animation.
function create(shared,region,top,paint){
 if(!shared||!region||!top||typeof paint!=='function'||typeof shared.querySelector!=='function')throw Error('loader');
 const title=shared.querySelector('.loader-title'),detail=shared.querySelector('.loader-detail'),logo=shared.querySelector('.loader-logo'),track=shared.querySelector('.loader-track');
 if(!title||!detail||!logo||!track||!logo.querySelector('img'))throw Error('existing standard loader required');
 let owner=null;
 function start(){
  // Never take over an entry loader or another report's overlay.
  if(owner||!shared.hidden)throw Error('loader occupied');
  const previous={mode:shared.dataset.mode,title:title.textContent,detail:detail.textContent,regionBusy:region.getAttribute('aria-busy'),regionInert:region.inert,topInert:top.inert};
  const token={};owner=token;shared.dataset.mode='report';title.textContent='Загрузка отчёта';detail.textContent='Подготавливаем данные аналитики';region.setAttribute('aria-busy','true');region.inert=true;top.inert=true;shared.hidden=false;
  return Object.freeze({paint:()=>owner===token?paint():Promise.resolve(),end:()=>{if(owner!==token)return false;owner=null;shared.hidden=true;if(previous.mode===undefined)delete shared.dataset.mode;else shared.dataset.mode=previous.mode;title.textContent=previous.title;detail.textContent=previous.detail;if(previous.regionBusy===null)region.removeAttribute('aria-busy');else region.setAttribute('aria-busy',previous.regionBusy);region.inert=previous.regionInert;top.inert=previous.topInert;return true;}});
 }
 return Object.freeze({start});
}
module.exports={create};

'use strict';
const loader=require('./management-analytics-loader-b6c.cjs');
function run(loader){
 let checks=0;const ck=(ok,msg)=>{checks++;if(!ok)throw Error(checks+' '+msg);};
 const node=()=>({attrs:{},dataset:{},hidden:true,inert:false,textContent:'',getAttribute(k){return this.attrs[k]??null;},setAttribute(k,v){this.attrs[k]=String(v);},removeAttribute(k){delete this.attrs[k];}});
 const shared=node(),region=node(),top=node(),title=node(),detail=node(),logo=node(),track=node();logo.querySelector=()=>({});shared.querySelector=k=>({'.loader-title':title,'.loader-detail':detail,'.loader-logo':logo,'.loader-track':track})[k];
 title.textContent='Загрузка';detail.textContent='Подготавливаем данные';let paints=0;const a=loader.create(shared,region,top,()=>{paints++;return Promise.resolve();});
 shared.hidden=false;shared.dataset.mode='entry';let rejected=false;try{a.start();}catch(_){rejected=true;}ck(rejected&&shared.dataset.mode==='entry'&&!shared.hidden,'entry protected');shared.hidden=true;delete shared.dataset.mode;
 for(let i=0;i<32;i++){const l=a.start();ck(!shared.hidden&&shared.dataset.mode==='report'&&region.inert&&top.inert&&region.getAttribute('aria-busy')==='true','start');l.paint();ck(paints===i+1,'paint');let rejected=false;try{a.start();}catch(_){rejected=true;}ck(rejected,'exclusive');ck(l.end()&&shared.hidden&&!region.inert&&!top.inert&&region.getAttribute('aria-busy')===null&&shared.dataset.mode===undefined,'restore');const n=a.start();ck(!l.end()&&!shared.hidden,'old lease cannot close');ck(n.end(),'new end');}
 region.inert=true;region.setAttribute('aria-busy','false');top.inert=true;const x=a.start();x.end();ck(region.inert&&top.inert&&region.getAttribute('aria-busy')==='false','restore existing state');ck(title.textContent==='Загрузка'&&detail.textContent==='Подготавливаем данные','restore text');
 return {checks};
}
module.exports={run};
if(require.main===module)console.log(run(loader));

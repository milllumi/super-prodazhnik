'use strict';
// Preserve all previous single-series pages; combined chart is the default extra page.
const base=require('./management-reconciliation-export-c2c.cjs'),client=require('./management-reconciliation-client-c2c.cjs'),chart=require('./management-reconciliation-chart-c2c.cjs');
function pageInfo(b,e,s,panel,kind){
 const info=base.pageInfo(b,e,s,panel,kind);if(kind!=='chart'||!info||!info.total)return info;
 return {total:info.total+1,pages:[{page:0,series:'Комбинированный график',unit:'separate-axes',index:null},...info.pages.map(p=>({...p,page:p.page+1}))]};
}
function exportFor(b,e,s,panel,kind,page,engine,geometry,doc,interaction=null){
 if(kind!=='chart')return base.exportFor(b,e,s,panel,kind,page,engine,geometry,doc,interaction);
 const info=pageInfo(b,e,s,panel,kind);
 if(!info||!info.total)return base.exportFor(b,e,s,panel,kind,page,engine,geometry,doc,interaction);
 if(!Number.isSafeInteger(page)||page<0||page>=info.total)return null;
 if(page>0){const out=base.exportFor(b,e,s,panel,kind,page-1,engine,geometry,doc,interaction);return out&&{...out,page,total:info.total};}
 const meta={page:0,total:info.total,series:'Комбинированный график',unit:'separate-axes',index:null};
 const v=client.view(b,e,s);if(!v||!v.actions.chart||!doc||!chart.interactionContext(v,panel,interaction))return null;
 try{const canvas=chart.render(v,panel,doc,interaction);return {state:'ready',format:'chart',...meta,canvas};}
 catch(err){return {state:err?.message==='size'?'size_limit':'engine_error',format:'chart',...meta};}
}
module.exports={pageInfo,exportFor};

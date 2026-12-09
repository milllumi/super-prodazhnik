/* Approved Google Sheets formula, applied to scoped numeric inputs in the browser. */
(function(root,factory){
  const model=factory();
  if(typeof module==='object'&&module.exports)module.exports=model;
  else root.DaySheetCalculator=model;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const keys=['phones','acc','serv','sim','ins'];
  const finite=Number.isFinite;
  function build(source){
    // v101 (old server) can still deliver precomputed plans during rollout.
    if(source?.format!=='inputs-v1')return source;
    const {day,weights,divisor}=source;
    if(!Array.isArray(weights)||weights.length<28||weights.length>31||!Number.isInteger(day)||day<1||day>weights.length||
       !finite(divisor)||divisor<1||!Array.isArray(source.shops))return {error:'source_parameters'};
    const shops=source.shops.map(shop=>{
      const directions={};
      for(const key of keys){
        const input=shop?.directions?.[key];
        if(!Array.isArray(input))continue;
        const [monthly,base,actual,override]=input;
        if(!finite(monthly)||monthly<=0||!finite(base)||base<0||!Array.isArray(actual))continue;
        let cumulative=0, hasActual=false, complete=true;
        directions[key]=weights.map((weight,i)=>{
          if(i<day){
            if(finite(actual[i])){ cumulative+=actual[i]; hasActual=true; }
            else complete=false;
          }
          if(i===day-1&&finite(override)&&override>=0)return {value:override,verified:true};
          const available=i<day&&hasActual&&finite(weight)&&weight>=0&&weight<=1;
          if(!available)return {value:base,verified:false};
          const accumulatedTarget=monthly*weight;
          const target=key==='sim'?Math.ceil(accumulatedTarget):accumulatedTarget;
          return {value:base+Math.max(0,target-cumulative)/divisor,verified:complete};
        });
      }
      return {name:shop.name,label:shop.label,directions};
    });
    return {status:'ok',period:source.period,asOf:source.asOf,divisor,shops};
  }
  return {build};
});

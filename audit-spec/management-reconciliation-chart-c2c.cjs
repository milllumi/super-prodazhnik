'use strict';
// Shared audit-only chart geometry and neutral print rendering, no live route.
 function chartModel(v,panel){
  const n=v.days.length;if(!n||panel==="alert")return null;
  const make=(key,label,axis,style,values)=>({key,label,axis,style,values});
  const get=k=>v.series[k]?v.series[k].map(d=>d.value):v.derived[k];
  const series=panel==="main"?[make("traffic","Трафик, чел.","count","bar",get("traffic")),make("sim1c","SIM 1С, шт.","count","bar",get("sim1c")),make("conversion","Конверсия, %","percent","line",get("conversion")),...(v.series.plan?[make("plan","План SIM, шт.","count","dashed",get("plan")),make("planConv","План конверсии, %","percent","dashed",get("planConv"))]:[])]:[make("active","Актив, шт.","count","stack",get("active")),make("inactive","Не актив, шт.","count","stack",get("inactive")),make("operatorTotal","Всего у оператора, шт.","count","line",get("operatorTotal"))];
  const detail=panel==="main"?[...series,...(v.series.plan?[make("trafficPlan","План трафика, чел.","count","detail",get("trafficPlan")),make("trafficPct","Трафик к плану, %","percent","detail",get("trafficPct"))]:[])]:[...series,make("simOp","Регистрации оператора, шт.","count","detail",get("simOp")),make("sim1c","SIM 1С, шт.","count","detail",get("sim1c"))];
  return {labels:v.days.slice(),series,detail};
 }
 // Last observed day is independent of the selected calendar day and plan-only observations.
 function recentObservation(m,panel){
  if(!m||!["main","operator"].includes(panel))return null;
  const facts=panel==="main"?["sim1c","traffic","conversion"]:["active","inactive","operatorTotal","simOp","sim1c"];
  const plans={sim1c:"plan",traffic:"trafficPlan",conversion:"planConv"};
  const byKey=new Map(m.detail.map(s=>[s.key,s]));
  for(let i=m.labels.length-1;i>=0;i--){
   if(!facts.some(k=>Number.isFinite(byKey.get(k)?.values[i])))continue;
   return {index:i,date:m.labels[i],rows:facts.filter(k=>byKey.has(k)).map(k=>{const s=byKey.get(k),p=panel==="main"?byKey.get(plans[k]):null;return {key:k,label:s.label,fact:s.values[i],...(p?{plan:p.values[i]}:{})}})};
  }
  return null;
 }
 // Historical DailyChart.curve tangent rule (main b93562f, chart-daily.js), with unrounded
 // numeric segments shared by the audit SVG and Canvas. Missing observations split runs.
 function curveRuns(points){
  const runs=[];let p=[];
  for(const q of points){if(q)p.push(q);else if(p.length){runs.push(p);p=[]}}
  if(p.length)runs.push(p);
  const clamp=(v,a,b)=>Math.min(Math.max(a,b),Math.max(Math.min(a,b),v));
  return runs.map(p=>{
   const dx=p.slice(1).map((q,i)=>q.x-p[i].x),slope=dx.map((h,i)=>(p[i+1].y-p[i].y)/h);
   const tangent=p.map((q,i)=>{if(i===0)return slope[0]??0;if(i===p.length-1)return slope.at(-1);const a=slope[i-1],b=slope[i];if(!a||!b||Math.sign(a)!==Math.sign(b))return 0;const w1=2*dx[i]+dx[i-1],w2=dx[i]+2*dx[i-1];return (w1+w2)/(w1/a+w2/b)});
   return {start:p[0],segments:p.slice(1).map((q,i)=>{const a=p[i],h=dx[i]/3;return {from:a,to:q,c1:{x:a.x+h,y:clamp(a.y+h*tangent[i],a.y,q.y)},c2:{x:q.x-h,y:clamp(q.y-h*tangent[i+1],a.y,q.y)}}})};
  });
 }
 function geometry(m){
  if(!m)return null;
  const left=64,right=576,top=20,bottom=204,n=m.labels.length,step=(right-left)/n,center=i=>left+step*(i+.5);
  const known=m.series.flatMap(s=>s.values.filter(x=>x!==null));
  const axis={};
  for(const a of ["count","percent"]){
   const series=m.series.filter(s=>s.axis===a);if(!series.length)continue;
   const vals=series.flatMap(s=>s.values.filter(x=>x!==null));
   const stacked=series.filter(s=>s.style==="stack");if(stacked.length)for(let i=0;i<n;i++)vals.push(stacked.reduce((t,s)=>t+(s.values[i]??0),0));
   let lo=Math.min(0,...vals),hi=Math.max(0,...vals);if(hi===lo)hi=lo+1;
   axis[a]={lo,hi,y:x=>bottom-(x-lo)/(hi-lo)*(bottom-top)};
  }
  const stack=m.series.filter(s=>s.style==="stack"),out=m.series.map(s=>{
   const y=axis[s.axis].y,points=s.values.map((v,i)=>v===null?null:{x:center(i),y:y(v),index:i,value:v}),rects=[],paths=[];let curves=[];
   if(s.style==="bar"||s.style==="stack")for(const q of points.filter(Boolean)){
    const i=q.index,w=step*(s.key==="traffic"?.68:s.key==="sim1c"?.40:.64),offset=s.style==="stack"?stack.slice(0,stack.indexOf(s)).reduce((t,z)=>t+(z.values[i]??0),0):0;
    const start=y(offset),end=y(offset+q.value);rects.push({index:i,value:q.value,x:center(i)-w/2,y:Math.min(start,end),width:w,height:Math.abs(start-end)});
   }else{
    // Operator total is an audit evidence line, not a historically smoothed series.
    if(["conversion","plan"].includes(s.key)){
     curves=curveRuns(points);for(const r of curves)paths.push("M"+r.start.x+" "+r.start.y+r.segments.map(z=>" C"+z.c1.x+" "+z.c1.y+" "+z.c2.x+" "+z.c2.y+" "+z.to.x+" "+z.to.y).join(""));
    }else{let path="";for(const q of points){if(!q){if(path)paths.push(path);path="";continue;}path+=(path?" L":"M")+q.x+" "+q.y;}if(path)paths.push(path);}
   }
   return {...s,points,rects,paths,curves};
  });
  return {left,right,top,bottom,step,axes:Object.fromEntries(Object.entries(axis).map(([k,a])=>[k,{lo:a.lo,hi:a.hi,zero:a.y(0)}])),series:out,hasData:known.length>0};
 }

// Compact labels are a presentation layer only; geometry and raw values remain exact.
function axisNumber(x){
 if(x===0)return "0";
 const a=Math.abs(x);
 if(a>=10000||a<0.01)return Number(x.toExponential(1).split("e")[0]).toString().replace(".",",")+"e"+String(Number(x.toExponential(1).split("e")[1]));
 return Number(x.toPrecision(3)).toString().replace(".",",");
}
function annotations(m,g){
 if(!m||!g)return {ticks:[],dates:[],values:[]};
 const ticks=[];for(let i=0;i<5;i++){const y=g.top+(g.bottom-g.top)*i/4;for(const [axis,a] of Object.entries(g.axes)){const value=a.hi-(a.hi-a.lo)*i/4;ticks.push({axis,value,y,label:axisNumber(value)+(axis==="percent"?"%":"")})}}
 const n=m.labels.length,center=i=>g.left+g.step*(i+.5),dates=[],step=Math.max(1,Math.ceil(54/g.step));
 const indexes=[];for(let i=0;i<n;i+=step)indexes.push(i);
 if(indexes.at(-1)!==n-1){if(indexes.length>1&&center(n-1)-center(indexes.at(-1))<54)indexes.pop();indexes.push(n-1)}
 for(const i of indexes)dates.push({index:i,x:center(i),label:m.labels[i].slice(0,5)});
 const values=[],boxes=[],keys=["sim1c","traffic","conversion","operatorTotal"];
 // Label only observations, never interpolate a numeric label; skip a label rather than overlap.
 const put=(s,p)=>{const label=axisNumber(p.value)+(s.axis==="percent"?"%":""),w=label.length*8.6+6,h=15;
  for(const baseline of [p.y-7,p.y+18,p.y-23,p.y+34]){
   const b={left:p.x-w/2,right:p.x+w/2,top:baseline-h,bottom:baseline+3};
   if(b.left<g.left||b.right>g.right||b.top<g.top||b.bottom>g.bottom||boxes.some(a=>b.left<a.right+3&&b.right>a.left-3&&b.top<a.bottom+3&&b.bottom>a.top-3))continue;
   boxes.push(b);values.push({key:s.key,index:p.index,value:p.value,x:p.x,y:baseline,label,box:b});break;
  }
 };
 for(const k of keys){const s=g.series.find(s=>s.key===k);if(!s)continue;const observed=s.points.filter(Boolean);const stride=Math.max(1,Math.ceil(52/g.step));for(const p of observed)if(p.index%stride===0||p===observed.at(-1))put(s,p)}
 return {ticks,dates,values};
}
const palette=Object.freeze({"traffic":"#65656b","sim1c":"#075dbb","conversion":"#a54b00","plan":"#b91c52","planConv":"#713ab1","active":"#16754a","inactive":"#a54b00","operatorTotal":"#075dbb"});
function interactionContext(v,panel,interaction){
 if(interaction===null||interaction===undefined)return {lines:[],index:null};
 if(panel==="alert"||!interaction||Object.getPrototypeOf(interaction)!==Object.prototype||Object.keys(interaction).length!==2||!Object.hasOwn(interaction,"index")||!Object.hasOwn(interaction,"locked")||!Number.isSafeInteger(interaction.index)||interaction.index<0||interaction.index>=v.days.length||typeof interaction.locked!=="boolean")return null;
 const m=chartModel(v,panel),i=interaction.index;if(!m)return null;
 return {index:i,lines:["Выбранная дата: "+v.days[i]+" · "+(interaction.locked?"День зафиксирован":"Без фиксации"),...m.detail.map(s=>s.label+": "+(s.values[i]===null?"—":String(s.values[i])))]};
}
function renderCombined(v,panel,doc,chartModel,geometry,palette,interaction=null){
 const m=chartModel(v,panel),g=geometry(m);if(!m||!g||!doc?.createElement)throw Error("chart");
 const picked=interactionContext(v,panel,interaction);if(!picked)throw Error("chart");
 const w=1400,canvas=doc.createElement("canvas"),probe=canvas.getContext("2d");if(!probe)throw Error("canvas");
 const lines=["SUPER PROдажник · Сопоставления · аудит",v.notice,"Период: "+v.period+" · Роль: "+v.role,"Выбор: "+v.selectionLabel+" · "+v.selectionKind,panel==="main"?"SIM 1С, трафик и конверсия":"SIM у оператора",panel==="main"?"Левая шкала: количество (чел. и шт.) · Правая шкала: %":"Шкала: шт. · неполные регистрации отмечены в детализации",...(!g.hasData?["Нет наблюдаемых значений"]:[]),...picked.lines];
 const wrap=(t,limit)=>{const a=[];let line="";for(const ch of Array.from(t)){if(line&&probe.measureText(line+ch).width>limit){a.push(line);line=""}line+=ch}a.push(line);return a};
 probe.font="20px sans-serif";const context=lines.flatMap(x=>wrap(x,w-80)),h=40+context.length*30+500+g.series.length*30+80;
 if(h>8192||w*h>16000000)throw Error("size");
 canvas.width=w;canvas.height=h;const c=canvas.getContext("2d");if(!c)throw Error("canvas");
 c.fillStyle="#fff";c.fillRect(0,0,w,h);c.fillStyle="#1d1d1f";c.font="20px sans-serif";let y=36;
 for(const t of context){c.fillText(t,40,y);y+=30}
 const x0=40,y0=y+10,sx=(w-80)/640,sy=1.9,px=x=>x0+x*sx,py=y=>y0+y*sy;
 const line=(x1,y1,x2,y2)=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()};
 const notes=annotations(m,g);
 if(picked.index!==null){c.fillStyle="#ededf1";c.fillRect(px(g.left+g.step*picked.index),py(g.top),g.step*sx,(g.bottom-g.top)*sy)}
 for(let i=0;i<5;i++){const gy=g.top+(g.bottom-g.top)*i/4;c.strokeStyle="#dedee4";c.lineWidth=1;line(px(g.left),py(gy),px(g.right),py(gy));c.fillStyle="#444";c.font="16px sans-serif";
  for(const tick of notes.ticks.filter(t=>t.y===gy)){c.textAlign=tick.axis==="count"?"right":"left";c.fillText(tick.label,px(tick.axis==="count"?g.left-5:g.right+5),py(gy)+5)}
 }
 c.textAlign="left";c.strokeStyle="#777";c.lineWidth=1;line(px(g.left),py(g.axes.count.zero),px(g.right),py(g.axes.count.zero));
 for(const s of g.series){c.fillStyle=c.strokeStyle=palette[s.key];c.lineWidth=3;
  for(const r of s.rects)c.fillRect(px(r.x),py(r.y),r.width*sx,r.height===0?2:r.height*sy);
  if(!["bar","stack"].includes(s.style)){
   c.setLineDash(s.style==="dashed"?[8,6]:[]);let prev=null;
   if(s.curves.length){for(const r of s.curves)for(const z of r.segments){c.beginPath();c.moveTo(px(z.from.x),py(z.from.y));c.bezierCurveTo(px(z.c1.x),py(z.c1.y),px(z.c2.x),py(z.c2.y),px(z.to.x),py(z.to.y));c.stroke()}}
   else for(const q of s.points){if(!q){prev=null;continue}if(prev)line(px(prev.x),py(prev.y),px(q.x),py(q.y));prev=q}
   c.setLineDash([]);for(const q of s.points.filter(Boolean)){c.beginPath();c.arc(px(q.x),py(q.y),4,0,Math.PI*2);c.fill()}
  }
 }
 c.font="16px sans-serif";c.fillStyle="#444";c.textAlign="center";
 for(const d of notes.dates)c.fillText(d.label,px(d.x),py(g.bottom)+26);
 c.font="18px sans-serif";for(const a of notes.values){c.fillStyle="#fff";const width=c.measureText(a.label).width+8;c.fillRect(px(a.x)-width/2,py(a.y)-18,width,23);c.fillStyle=palette[a.key];c.fillText(a.label,px(a.x),py(a.y))}

 c.textAlign="left";y=py(g.bottom)+64;c.font="20px sans-serif";
 for(const s of g.series){c.fillStyle=c.strokeStyle=palette[s.key];if(["bar","stack"].includes(s.style))c.fillRect(40,y-12,32,12);else{c.setLineDash(s.style==="dashed"?[8,6]:[]);line(40,y-7,72,y-7);c.setLineDash([])}c.fillStyle="#1d1d1f";c.fillText(s.label,84,y);y+=30}
 c.fillStyle="#444";c.font="16px sans-serif";c.fillText("Пропуск — нет наблюдения; ноль — наблюдаемое значение. Полнота не подтверждена.",40,y+8);
 return canvas;
}
module.exports={chartModel,geometry,annotations,recentObservation,palette,interactionContext,render:(v,panel,doc,interaction=null)=>renderCombined(v,panel,doc,chartModel,geometry,palette,interaction)};

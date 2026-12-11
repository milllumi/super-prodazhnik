'use strict';
const assert=require('node:assert/strict');
// rAF measures callback cadence, not displayed frames or GPU presentation.
function summarize(raw){
 const {duration,intervals,longTasks,longTasksSupported,visibilityChanged}=raw;
 assert.ok(Number.isFinite(duration)&&duration>0,'invalid sample duration');
 assert.ok(Array.isArray(intervals)&&intervals.every(v=>Number.isFinite(v)&&v>0),'invalid rAF intervals');
 assert.ok(Array.isArray(longTasks)&&longTasks.every(v=>Number.isFinite(v)&&v>=0),'invalid long task durations');
 assert.equal(typeof longTasksSupported,'boolean');assert.equal(typeof visibilityChanged,'boolean');
 assert.ok(longTasksSupported||longTasks.length===0,'unsupported long task API cannot produce observations');
 const sorted=[...intervals].sort((a,b)=>a-b),n=sorted.length;
 const q=p=>n?sorted[Math.ceil(p*n)-1]:null;
 const sum=intervals.reduce((a,b)=>a+b,0);
 const countAbove=t=>intervals.filter(v=>v>t).length;
 return {durationMs:duration,intervalCount:n,medianMs:q(.5),p95Ms:q(.95),p99Ms:q(.99),maxMs:q(1),callbackHz:sum>0?n*1000/sum:null,over120HzBudget:countAbove(1000/120),over60HzBudget:countAbove(1000/60),over50Ms:countAbove(50),longTasksSupported,longTaskCount:longTasksSupported?longTasks.length:null,longTaskTotalMs:longTasksSupported?longTasks.reduce((a,b)=>a+b,0):null,visibilityChanged,usable:!visibilityChanged&&n>=12,status:'MEASURED_NOT_DEVICE_ACCEPTANCE'};
}
async function sample(page,ms=1200){
 assert.ok(Number.isFinite(ms)&&ms>=300&&ms<=10000);
 const raw=await page.evaluate(ms=>new Promise(resolve=>{
  const start=performance.now(),intervals=[],longTasks=[];let prior=null,frame=0,timer=0,finished=false,visibilityChanged=document.visibilityState!=='visible';
  const visibility=()=>{visibilityChanged=true;};document.addEventListener('visibilitychange',visibility);
  let observer=null,longTasksSupported=typeof PerformanceObserver==='function'&&PerformanceObserver.supportedEntryTypes?.includes('longtask')===true;
  if(longTasksSupported){try{observer=new PerformanceObserver(list=>{for(const e of list.getEntries())if(e.startTime>=start)longTasks.push(e.duration);});observer.observe({type:'longtask'});}catch{longTasksSupported=false;observer=null;}}
  function finish(){if(finished)return;finished=true;cancelAnimationFrame(frame);clearTimeout(timer);document.removeEventListener('visibilitychange',visibility);if(observer){for(const e of observer.takeRecords())if(e.startTime>=start)longTasks.push(e.duration);observer.disconnect();}resolve({duration:performance.now()-start,intervals,longTasks,longTasksSupported,visibilityChanged});}
  function next(t){if(prior!==null&&t>prior)intervals.push(t-prior);prior=t;if(performance.now()-start>=ms)finish();else frame=requestAnimationFrame(next);}
  timer=setTimeout(finish,ms+1000);frame=requestAnimationFrame(next);
 }),ms);
 return {raw,summary:summarize(raw)};
}
const cumulative=['TaskDuration','ScriptDuration','LayoutDuration','RecalcStyleDuration','LayoutCount','RecalcStyleCount'];
const gauges=['JSHeapUsedSize','JSHeapTotalSize','Nodes','Documents','JSEventListeners'];
function metricDelta(before,after){
 const map=rows=>Object.fromEntries(rows.map(x=>[x.name,x.value])),a=map(before),b=map(after),delta={},end={};
 for(const k of cumulative)delta[k]=Number.isFinite(a[k])&&Number.isFinite(b[k])&&b[k]>=a[k]?b[k]-a[k]:null;
 for(const k of gauges)end[k]=Number.isFinite(b[k])&&b[k]>=0?b[k]:null;
 return {delta,end,units:'Duration fields in seconds; heap in bytes; other values are counts'};
}
module.exports={summarize,sample,metricDelta};

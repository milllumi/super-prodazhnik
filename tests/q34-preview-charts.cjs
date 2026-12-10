'use strict';
const assert=require('node:assert/strict'),C=require('../q34-preview-charts.js');
function exercise(C,check){
 const period='2026-12',shop={code:'001',name:'Демо',directions:{phones:{actual:[0,2,null,-1,3]},sim:{actual:[0,2,null,-1,3]}}};
 const d={section:'dayres',period,asOf:'05.12.2026',day:5,shops:[shop]},m=C.daily(d,'001','phones'),g=C.geometry(m);
 check(m.series[0].values[0]===0);check(m.series[0].values[2]===null);check(m.defaultIndex===4);check(m.unit==='₽');check(C.daily(d,'001','sim').unit==='шт.');check(C.daily(d,'999','phones')===null);check(C.daily(d,'001','bad')===null);
 check(g.series[0].paths.length===2);check(g.series[0].rects.length===4);check(g.series[0].rects[0].height===0);check(g.series[0].rects.find(r=>r.index===3).y===g.zero);check(g.series[0].points[2]===null);check(g.series[0].paths.every(p=>!p.includes('NaN')));
 const p={...d,section:'dayplan',day:3,shops:[{...shop,directions:{phones:[{verified:true,value:0,estimate:null},{verified:false,value:null,estimate:15},{verified:true,value:5,estimate:null}]}}]},mp=C.daily(p,'001','phones');
 check(mp.labels.length===31);check(mp.defaultIndex===2);check(mp.series[0].values[0]===0);check(mp.series[0].values[1]===null);check(mp.series[1].values[1]===15);check(mp.series[1].values[2]===null);check(mp.series[1].values[30]===null);check(C.geometry(mp).series[0].paths.length===2);
 const k={asOf:'03.12.2026',shops:[{code:'001',name:'Демо',metrics:{phones:{plan:0,fact:null,unit:'rub'},sim:{plan:5,fact:7,unit:'count'}}}]},mk=C.kpi(k,'001','phones');
 check(mk.series[0].values[0]===0);check(mk.series[1].values[0]===null);check(C.geometry(mk).series[1].rects.length===0);check(C.kpi(k,'001','sim').unit==='шт.');check(C.kpi(k,'999','phones')===null);
 const huge=C.geometry({...m,series:[{id:'fact',style:'bar',values:[Number.MAX_VALUE,-Number.MAX_VALUE,null,0,1]}]});
 check(huge.series[0].rects.every(r=>Number.isFinite(r.height)&&Number.isFinite(r.y)));check(C.geometry({...m,series:[{...m.series[0],values:[null,null,null,null,null]}]}).hasData===false);check(C.geometry({...m,series:[{...m.series[0],values:[0,1]}]})===null);
}
let n=0;exercise(C,b=>{assert.equal(b,true);n++;});console.log('PASS '+n+' Q34 preview chart assertions');

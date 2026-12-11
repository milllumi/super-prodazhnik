'use strict';
async function run(make){
 let checks=0,cases=0;const ck=(b,m)=>{checks++;if(!b)throw Error(checks+' '+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),copy=x=>JSON.parse(JSON.stringify(x));
 const today='2026-12-11',scope={owner:'демо тм',shops:[{code:'001',name:'Демо А'},{code:'002',name:'Демо Б'},{code:'003',name:'Демо В'}]};
 const row=(...v)=>Array.from({length:33},(_,i)=>v[i]??'');
 const grid=()=>[row('',1,2,3),row('','демо',999,999,999),row(),row(),row('','Магазин','12/1/2026 12:00:00 AM','02.12.2026',46359),row('демо тм','Демо А',0,12,3),row('','Демо Б',40,50,60),row('чужой','Демо В',100,200,300)];
 // Serial for 2026-12-03 calculated explicitly from Sheets epoch.
 const fix=g=>{g[4][4]=(Date.UTC(2026,11,3)-Date.UTC(1899,11,30))/86400000;return g};
 const api=make();
 {cases++;const r=api.project(fix(grid()),scope,today,4);eq(r.asOf,'2026-12-03','dated source');eq(r.throughDay,3,'actual header length');eq(r.rows,[{code:'001',values:[0,12,3,null]},{code:'002',values:[null,null,null,null]},{code:'003',values:[null,null,null,null]}],'owner explicit and real zero');}
 {cases++;const g=fix(grid());g.push(row('демо тм','Демо А',5,5,5));eq(api.project(g,scope,today,4).rows[0].values,[null,null,null,null],'duplicate rejected')}
 {cases++;const g=fix(grid());g[5][2]='0';g[5][3]=-1;g[5][4]=1.5;eq(api.project(g,scope,today,4).rows[0].values,[null,null,null,null],'no coercion or invalid counts')}
 {cases++;const g=fix(grid());g[5][5]=9;eq(api.project(g,scope,today,4).rows[0].values,[null,null,null,null],'data without date withheld')}
 {cases++;const g=fix(grid());eq(api.project(g,scope,today,2).rows[0].values,[0,12],'scope cutoff')}
 for(const mutate of [g=>g[4][2]='1',g=>g[4][2]='01.10.2026',g=>g[4][3]='01.12.2026',g=>g[4][3]='',g=>g[4][4]='31.12.2026',g=>g.push(row('','Магазин','01.12.2026'))]){cases++;const g=fix(grid());mutate(g);eq(api.project(g,scope,today,4),null,'invalid date/schema')}
 return {checks,cases};
}
function native(){const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),c=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),c);return {project:(...a)=>c.q34ReconciliationTraffic_(...a)}}
if(require.main===module)run(native).then(console.log).catch(e=>{console.error(e);process.exitCode=1;});
module.exports={run};

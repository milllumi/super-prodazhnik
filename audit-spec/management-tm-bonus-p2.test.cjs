'use strict';
const ui=require('./management-tm-bonus-p2.cjs'),engine=require('../q34-preview-export.js');
function run(html){
 let checks=0,cases=0;const ck=(x,m)=>{checks++;if(!x)throw Error(checks+" "+m)},eq=(a,b,m)=>ck(JSON.stringify(a)===JSON.stringify(b),m),clone=x=>JSON.parse(JSON.stringify(x));
 const legacy=Function(html.slice(html.indexOf("const OPS = ["),html.indexOf("const MET = ["))+html.slice(html.indexOf("const f0 = x =>"),html.indexOf("if (false && typeof module",html.indexOf("const f0 = x =>")))+"\nreturn {OPS,calc};")(),keys=["mnp",...legacy.OPS.flatMap(o=>o.kpis.map(k=>o.k+"."+k[0]))];
 function fixture(n,v,mode){
 const shops=Array.from({length:n},(_,i)=>({code:"S"+i,label:"Демо "+i,brand:legacy.OPS[i%4].k})),s={role:"TM",period:"2026-12",asOf:"2026-12-11",canBonus:true,shops};
 const stores=shops.map((z,i)=>({name:z.label,code:z.code,count:mode==="no-checks"?0:1,average:mode==="no-checks"?null:i%2===0?80:79.99,passed:mode!=="no-checks"&&i%2===0})),measured=stores.filter(x=>x.count).length,passed=stores.filter(x=>x.passed).length;
 const officialVmr={state:mode==="no-checks"?"no_checks":"provisional",total:n,measured,passed,stores,lastCheck:measured?"2026-12-10":null,ratio:measured?passed/n:null,period:s.period,payrollConfirmed:false,manualIncluded:false};
 const economy={cities:3,telRub:v,req:v,acc:v,ins:v,credit:v,attach:3.2,sim:v,hello:v,qm:1.1,cs:1},admin={photo:v,rdo:v,rec:v,turn:0},extras={year:1000,reserve:0,minTop:0,bonus:3,corr:-2},fail1=Object.fromEntries(keys.slice(1).map(k=>[k,false]));
 const operator={source:"операторские РДО ММБ",period:mode==="stale"?"2026-11":s.period,asOf:mode==="stale"?"2026-11-30":s.asOf,identityVerified:true,rows:shops.map((z,i)=>({code:z.code,brand:z.brand,values:Object.fromEntries(["mnp",...legacy.OPS.find(o=>o.k===z.brand).kpis.map(k=>z.brand+"."+k[0])].map(k=>[k,mode==="partial"&&i===0?null:v]))}))};
 return {s,p:{period:s.period,sourceComplete:false,economy,admin,extras,fail1,officialVmr,operator}};
 }
 for(const n of [1,5,11,15])for(const v of [0,.5,.75,.7999,.8,.9,.95,1,1.1,1.2])for(const mode of ["full","partial","stale","no-checks"]){
 const {s,p}=fixture(n,v,mode),x=ui.project(s,p);cases++;ck(!!x,"valid");ck(!x.payrollConfirmed&&!x.sourceComplete&&!x.productionReady,"gates");eq(x.coverage.ratio,p.officialVmr.ratio,"official only");
 for(const o of x.operators){const applicable=s.shops.filter(z=>o.key==="mnp"||o.key.startsWith(z.brand+".")),known=mode==="stale"?[]:p.operator.rows.filter(r=>applicable.some(z=>z.code===r.code)).map(r=>r.values[o.key]).filter(Number.isFinite),passed=known.filter(x=>x>=1).length;eq([o.applicable,o.known,o.passed,o.total,o.ratio],[applicable.length,known.length,passed,n,known.length?passed/n:null],"full denominator")}
 if(mode==="full"){const V={n:Object.fromEntries(legacy.OPS.map(o=>[o.k,s.shops.filter(z=>z.brand===o.k).length])),...p.economy,adm:{vmr:p.officialVmr.ratio,...p.admin},op:Object.fromEntries(x.operators.map(z=>[z.key,z.ratio])),fail1:p.fail1,ex:p.extras};eq(x.estimate,legacy.calc(V),"exact historical formula");eq(x.estimate.grand,x.estimate.calcSum+x.estimate.ex,"year separate")}else eq(x.estimate,null,"missing not zero");
 for(const tab of ["all","vmr","operator"])ck(!!ui.model(s,p,tab),"tab");
 }
 const {s,p}=fixture(11,1,"full");for(const edit of [x=>x.officialVmr.manualIncluded=true,x=>x.officialVmr.ratio=1,x=>x.operator.rows[0].code="foreign",x=>x.sourceComplete=true,x=>x.economy.extra=0,x=>x.officialVmr.stores[0].count=0]){const a=clone(p);edit(a);eq(ui.project(s,a),null,"deny")}
 eq(ui.project({...s,role:"RTT"},p),null,"role");
 let active=true;const events={},out=[],root={innerHTML:"",contains(){return true},replaceChildren(){this.innerHTML=""},addEventListener(k,f){events[k]=f},removeEventListener(k){delete events[k]}};
 const m=ui.mount(root,s,p,{text:true,xlsx:true},()=>active,(k,v,g)=>{if(!g())return false;out.push([k,v]);return true},engine);
 ck(root.innerHTML.includes("Бонус ТМ"),"mount");ck(m.change("vmr"),"select");ck(m.action("text"),"text");ck(!out[0][1].includes("Операторские РДО"),"selection");ck(m.action("xlsx")&&out[1][1][0]===80&&out[1][1][1]===75,"xlsx bytes");active=false;ck(!m.checkSession()&&!root.innerHTML&&!m.action("text"),"revoked");m.destroy();eq(Object.keys(events),[],"cleanup");
 return {checks,cases};
}
if(require.main===module)console.log(run(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../index.html'),'utf8')));
module.exports={run};

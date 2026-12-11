const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const range=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i,a);return s.slice(i,j)};
function build(s,DEMO,renewed){
 const tabs=range(s,'const TABS =','let TABSET =');
 const groups=s.match(/^const TAB_GROUPS =.*$/m)?.[0], guest=s.match(/^const gHas =.*$/m)?.[0];
 assert.ok(groups&&guest,'actual menu and access declarations exist');
 return new Function('DEMO','renewedDesign',tabs+'\n'+groups+'\n'+guest+'\n'+range(s,'function tabsFor(','function buildTabs(')+'\nreturn tabsFor')(DEMO,()=>renewed);
}
const seller=['main','point','attach','vmr','bonus','rating'];
const local=['results','dayres','days','vmr','attach','analytics','cards','recon','dl','bonus'];
const tm=['results','dayres','days','vmr','pulse','attach','analytics','cards','pivot','reports','dl','tmbonus','auth','access','tariffs','receiptquality','links'];
const demoTm=tm.filter(x=>x!=='tmbonus'&&x!=='links');
const roles=['СП','ПТТ','НОВИЧОК','РТТ','УТТ','ТМ'];
let checked=0;
for(const roleTitle of roles)for(const renewed of [false,true])for(const demo of [false,true]){
 const role=roles.indexOf(roleTitle)<3?'seller':'manager',canLinks=roleTitle==='ТМ';
 const actual=build(html,demo,renewed)(role,{roleTitle,canLinks}).map(x=>x[0]);
 assert.deepEqual(actual,role==='seller'?seller:canLinks?(demo?demoTm:tm):local);
 assert.equal(new Set(actual).size,actual.length,'no repeated routes');
 checked++;
}
const grantKeys=['reports','dayres','dayplan','analytics','dl','cards','vmr'];
for(const roleTitle of ['РТТ','УТТ'])for(const renewed of [false,true]){
 const tabsFor=build(html,false,renewed);
 for(let mask=0;mask<2**grantKeys.length;mask++){
  const sections=grantKeys.filter((_,i)=>mask&(1<<i));
  const grants=[...(sections.includes('reports')?['reports']:[]),...(sections.includes('dayres')||sections.includes('dayplan')?['g_dayres']:[]),...['analytics','dl','cards','vmr'].filter(k=>sections.includes(k)).map(k=>'g_'+k)];
  const actual=tabsFor('manager',{roleTitle,canLinks:false,guest:{sections}}).map(x=>x[0]);
  assert.deepEqual(actual,[...local,...grants]);
  assert.equal(new Set(actual).size,actual.length,'no duplicate guest route');
  assert.ok(!actual.some(k=>['tmbonus','links','auth','access','pivot','tariffs','receiptquality'].includes(k)),'guest menu never grants TM controls');
  checked++;
 }
}
assert.equal(checked,536);
console.log('PASS 536 independent menu-model scenarios: six role titles, both layouts, demo/real menu, all 128 guest-grant subsets for RTT/UTT; no duplicate or ungranted TM navigation');

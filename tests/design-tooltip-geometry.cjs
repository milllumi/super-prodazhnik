const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../cards-charts.js'),'utf8');
const i=src.indexOf('  function showTip('),j=src.indexOf('  function hideTip(',i);
assert.ok(i>=0&&j>i,'production tooltip implementation exists');
const showTip=new Function('info','esc','n',src.slice(i,j)+'\nreturn showTip')(()=>({fact:'4 шт',plan:'34 шт',closure:null}),String,x=>x);
function measure(w,h,tw,th,x,y,mode='hover'){
 let guide={setAttribute(){},classList:{toggle(){}}},tip={dataset:{},style:{},offsetWidth:tw,offsetHeight:th,hidden:true,parentElement:{clientWidth:w,clientHeight:h,getBoundingClientRect:()=>({left:0,top:0})}};
 const s={d:{labels:['04.12'],actual:[4]},host:{querySelector:()=>tip},svg:{querySelector:()=>guide,getBoundingClientRect:()=>({left:0,top:0,width:w,height:h})},geo:{w,h,x:()=>x,y:()=>y}};
 showTip(s,0,mode==='hover'?{clientX:x,clientY:y}:null,mode==='pin');
 return {left:parseFloat(tip.style.left),top:parseFloat(tip.style.top),hidden:tip.hidden,pinned:tip.dataset.ccPinned};
}
const clamp=(v,max)=>Math.max(4,Math.min(v,max-4));
let hover=0,pinned=0;
for(const w of [288,375,700,1100])for(const h of [220,240,321])for(const th of [55,78,100])for(const tw of [95,150,200])for(const x of [15,w/2,w-15]){
 let prev=-Infinity;
 for(let y=10;y<h;y+=10){
  const z=measure(w,h,tw,th,x,y);
  assert.ok(z.left>=4&&z.left+tw<=w-4+.001);
  assert.ok(z.top>=4&&z.top+th<=h-4+.001);
  assert.ok(z.top>=prev,'same-date downward pointer must not cause a reverse jump');
  assert.equal(z.hidden,false);
  prev=z.top;hover++;
 }
}
for(const w of [288,700])for(const h of [220,321])for(const x of [15,w/2,w-15])for(const y of [10,h/2,h-10])for(const mode of ['pin','keyboard']){
 const tw=150,th=78,z=measure(w,h,tw,th,x,y,mode);
 assert.equal(z.left,clamp(x+12+tw<=w-4?x+12:x-12-tw,w-tw));
 assert.equal(z.top,clamp(y+12+th<=h-4?y+12:y-12-th,h-th));
 assert.equal(z.pinned,String(mode==='pin'));
 assert.equal(z.hidden,false);pinned++;
}
assert.equal(hover,8208);assert.equal(pinned,72);
console.log('PASS 8208 hover positions and 72 pinned/keyboard positions, actual tooltip function with synthetic element geometry');

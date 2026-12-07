const assert = require('node:assert/strict');
const {curve,lastFact} = require('../chart-daily.js');
const labels=['01.12','02.12','03.12','04.12'];
assert.deepEqual(lastFact(labels,[15,0,null,null],[9,10,20,30]),{label:'02.12',plan:10,fact:0});
assert.deepEqual(lastFact(labels,[15,-4,NaN,null],[9,null,20,30]),{label:'02.12',plan:null,fact:-4});
assert.deepEqual(lastFact(labels,[15,0,20],30,(_,i)=>i<2),{label:'02.12',plan:30,fact:0});
assert.equal(lastFact(labels,[null,NaN,undefined],10),null);
const x=i=>i*10,y=v=>v;
const {d,dots}=curve([0,5,0,null,7,null,3,3],x,y);
assert.deepEqual(dots,[[40,7]]);
assert.equal((d.match(/M/g)||[]).length,2);
assert.equal((d.match(/C/g)||[]).length,3);
assert.match(d,/C.* 10,5 C.* 20,0 M60,3 C.* 70,3/);
for (const [left,right] of [[5,0],[-45,20],[0,9],[7,7]]) {
  const values=[left,right,120,-80], out=curve(values,x,y).d;
  const pair=out.split(' C')[1].split(' ').map(s=>s.split(',').map(Number));
  for (const p of pair) assert.ok(p[1]>=Math.min(left,right)&&p[1]<=Math.max(left,right),out);
}
assert.deepEqual(curve([null,undefined,NaN],x,y),{d:'',dots:[]});
console.log('PASS chart dates, same-day pairing, zero vs missing, smooth plans, and gap/overshoot protection');

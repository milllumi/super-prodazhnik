const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const ctx=vm.createContext({console});
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'..','Code.gs'),'utf8'),ctx);
const raw=vm.runInContext('RAW_',ctx);
let held=false, reads=[],writes=0,restored=0;
function book(name,rows,cols){
 return {getLastRow:()=>rows.length,getLastColumn:()=>cols,getDataRange(){return this.getRange(1,1,rows.length,cols);},
   getRange(r,c,h,w){return {getDisplayValues(){reads.push([name,r,c,h,w]);return rows.slice(r-1,r-1+h).map(x=>Array.from({length:w},(_,i)=>String(x[c+i-1]??'')));},
    setValues(lines){assert.ok(held);writes++;for(let i=0;i<lines.length;i++)for(let j=0;j<lines[i].length;j++) (rows[r+i-1]||=[])[c+j-1]=lines[i][j];}};}};
}
const rates=[['Группы','1','2','3'],[],['Базовый','4%','6%','7%'],...Array.from({length:82},()=>[]),['Премиум']];
const mappings=[['Название','Группа','Дополнение','Служебное'],['Тариф A','Базовый','','Тест 1']];
const sales=[[],['Сим-карты','Тариф A'],['Сим-карты','Тариф B'],['Сим-карты','тариф b'],['Телефоны','Не тариф']];
const sheets={[raw.TARIFFS]:book('tariffs',mappings,4),[raw.RATES]:book('rates',rates,200),[raw.SHEET]:book('sales',sales,100)};
Object.assign(ctx,{ss_:()=>({}),sheetByName_:(_,name)=>sheets[name],sessionUser_:(_,token)=>token?'tm'===token?{roleTitle:'ТМ'}:{roleTitle:'РТТ'}:null,
  Utilities:{DigestAlgorithm:{SHA_256:'sha'},computeDigest:(_,s)=>[...crypto.createHash('sha256').update(s).digest()]},
  PropertiesService:{getScriptProperties:()=>({setProperty(){assert.ok(held);}})},cacheDrop_:()=>restored++,
  LockService:{getScriptLock:()=>({waitLock(){assert.ok(!held);held=true;},releaseLock(){assert.ok(held);held=false;}})}});
const get=(token='tm')=>JSON.parse(JSON.stringify(ctx.tariffsGet_({token})));
const set=(revision,changes)=>JSON.parse(JSON.stringify(ctx.tariffsSet_({token:'tm',revision,changes})));
assert.deepEqual(get('rtt'),{error:'forbidden'});assert.deepEqual(get(null),{error:'auth'});assert.equal(reads.length,0);
let s=get();assert.equal(s.rows.length,2);
assert.deepEqual(reads,[['tariffs',1,1,2,4],['rates',1,1,39,4],['sales',2,1,4,2]]);
assert.deepEqual(s.rateGroups.Базовый.rates,['4%','6%','7%']);
rates[2][1]='5%';assert.equal(get().rateGroups.Базовый.rates[0],'5%');
mappings[1][3]='Тест 2';assert.notEqual(s.revision,get().revision);
assert.deepEqual(set(s.revision,[{row:2,name:'Тариф A',group:'Базовый'}]),{error:'conflict'});assert.equal(writes,0);assert.equal(held,false);
s=get();const missing=s.rows[1];
assert.equal(set(s.revision,[{row:missing.row,name:missing.name,group:'Базовый'}]).ok,true);
assert.equal(restored,5);assert.equal(writes,1);assert.equal(held,false);assert.equal(get().rows[1].missing,undefined);
console.log('PASS tariffs: live bounded rates, read gate, original full-grid revision and lock, fresh SIM names, invalidation of bonus models');

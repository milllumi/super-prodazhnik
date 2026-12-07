'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=process.argv[2]||path.resolve(__dirname,'..'), page=fs.readFileSync(path.join(root,'index.html'),'utf8'), code=fs.readFileSync(path.join(root,'Code.gs'),'utf8');
const range=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i,a);return s.slice(i,j)};
const ctx=vm.createContext({});
vm.runInContext(range(page,'const BR =','/* ===== minimal styled .xlsx writer')+range(code,'function tmRawForecastCells_','function tmSheets_(req)'),ctx);
let lab=['','','','','','Gross AS 1–15','','','Выручка 1М','','','МНП','','','МНП заявки','','','Оценка tNPS','','','«Абонементы»','','','Цифровые сервисы Т2','',''];
let head=['ТМ','Регион','Оператор','Код ТТ','Название ТТ',...Array.from({length:7},()=>['План','Факт','% прогноз']).flat()];
const row=(owner,brand,key,score,revenue,mnp,applications,tnps,abon,dig)=>{
 const row=[owner,'Регион',brand,key,'Точка '+key];
 for(const p of [score,revenue,mnp,applications,tnps,abon,dig])row.push('100','90',p);
 return row;
};
const rdoRows=[lab,head,
 row('Миллер','БЛН','00001',1,'110,01%','100%',null,null,null,null),
 row('Миллер','БЛН','00001',1,'110,01%','100%',null,null,null,null),
 row('Миллер','Билайн','00002',.999999,1.01,'1,1%',null,null,null,null),
 row('Другой','БЛН','00003','140%','140%','140%',null,null,null,null),
 row('Миллер','МТС','A',null,null,'0%','100%','100%',null,null),
 row('Миллер','МТС','B',null,null,'200%','99,9%','0%',null,null),
 row('Миллер','МФ','C',null,null,'—','100%',null,'100%',null),
 row('Миллер','Т2','D',null,null,'—',null,null,null,'101,2%'),
 row('Миллер','БЛН','00005','200%',null,null,null,null,null,null),
 row('Миллер','БЛН','00005','99,9%',null,null,null,null,null,null),
 row('Миллер','БЛН','outside','200%','200%','200%',null,null,null,null)];
const make=(code,brand='БЛН',tm='Миллер')=>({code,brand,tm,name:code,r:[]});
const roster=[make('00001'),make('00001'),make('00002'),make('00003'),make('00004'),make('00005'),
 make('a','МТС'),make('B','МТС'),make('C','МФ'),make('D','Т2'),make('outside','БЛН','Петров')];
const t=ctx.tmData({main:{stores:roster,aggs:[],C:{}},rdo:ctx.parseRDO(rdoRows),opByCode:{'00004':{'bln.act':2,sim:1.04}}},'Миллер');
const count=(k,a,b,c,d)=>assert.deepEqual(JSON.parse(JSON.stringify(t.opCounts[k])),{passed:a,total:b,applicable:c,known:d},k);
count('bln.act',1,9,5,2);assert.equal(t.op['bln.act'],1/9,'divide by all unique TM stores, including other brands, with no legacy fallback');
count('bln.rev',2,9,5,2);assert.equal(t.op['bln.rev'],2/9);
count('mts.tnps',1,9,2,2);assert.equal(t.op['mts.tnps'],1/9);
count('mf.abon',1,9,1,1);assert.equal(t.op['mf.abon'],1/9);
count('t2.dig',1,9,1,1);assert.equal(t.op['t2.dig'],1/9);
count('mnp',2,9,9,4);assert.equal(t.op.mnp,2/9,'MNP spans all brands; do not reuse other brands’ MNP columns');
count('bln.hb',0,9,5,0);assert.equal(t.op['bln.hb'],undefined,'no data distinguishable from measured zero');
assert.equal(t.sim,1.04,'economic SIM fallback remains in place');
const measuredZero=ctx.tmOperatorCoverage([make('B','МТС')],'Миллер',ctx.parseRDO(rdoRows));assert.equal(measuredZero.op['mts.tnps'],0);
const ordinary=[lab,head,row('Миллер','БЛН','00001','100%','101%','50%',null,null,null,null)];
const actual=[lab,head,row('Миллер','БЛН','00001',.999999,1.01,.5,null,null,null,null)];
const accurate=ctx.tmRawForecastCells_({getValues:()=>actual},ordinary);
assert.equal(accurate[2][7],.999999,'do not promote rounded 100% in Sheets to an achieved threshold');
assert.equal(accurate[2][3],'00001','display keeps leading zeros in code');
assert.equal(ctx.parseRDO(accurate).byCode['00001']['bln.act'],.999999);
assert.equal(ctx.tmOperatorCoverage([make('00001')],'Миллер',ctx.parseRDO(accurate)).op['bln.act'],0);
assert.equal(ctx.tmOperatorCoverage([],'Миллер',ctx.parseRDO(accurate)).op['bln.act'],undefined);
assert.equal(ctx.parseRDO([['ТМ','Регион','Оператор','Код ТТ','Название ТТ']]),null);
console.log('PASS RDO operator thresholds, cohort, duplicate/conflict, raw rounding, missing/zero, economic fallback');

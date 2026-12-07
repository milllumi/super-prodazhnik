const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8');
const use = n=>src.match(new RegExp('function '+n+'_\\([^\\n]*\\) \\{[\\s\\S]*?\\n\\}'))[0];
let user={manager:true,key:'me',roleTitle:'РТТ'},grant=false,month=12;
const assigned=['Салон А','Салон Зеро','Салон Неясный','салон зЕро'],by={me:assigned,tm:['Салон А','Другой салон']};
const ctx=vm.createContext({ss_:()=>null,sessionUser_:()=>user,readAccess_:()=>[{roleTitle:'ТМ',key:'tm'}],grantHas_:()=>grant,kpiShops_:()=>by,
cardsByEmp_:(_,want)=>[{kind:'emp',found:Object.keys(want)}], cardsAll_:()=>({cards:vm.runInContext('cardsModel_(null)',ctx)}),
salesModel_:()=>({maxDay:month?3:0,month,year:2026,cards:{screen:{'Салон А':{1:5,3:2},'Чужой салон':{3:900},'Другой салон':{2:12},'Салон Неясный':{1:10},'салон неясный':{1:20}}}}),
EXTRA_CARDS_:[{key:'screen',dir:'Аксессуары',title:'Дней без продажи · Защита экрана'},{key:'pzu',dir:'Аксессуары',title:'ПЗУ'}],
pad2_:n=>String(n).padStart(2,'0'),sortedKeys_:Object.keys,norm_:n=>String(n??'').trim().toLowerCase()});
vm.runInContext([use('cardsModel'),use('cardsGet')].join('\n'),ctx);
const get=(o={})=>JSON.parse(JSON.stringify(vm.runInContext('cardsGet_('+JSON.stringify(o)+')',ctx)));
const scoped=get({own:true}).cards;
assert.deepEqual(scoped[0].salons,['Салон А','Салон Зеро','Салон Неясный']);
assert.deepEqual(scoped[0].tot,[7,0,null]);
assert.deepEqual(scoped[0].v,[[5,null,null],[null,null,null],[2,null,null]]);
assert.deepEqual(scoped[1].tot,[0,0,0],'category with no receipts is still visible');
assert.equal(scoped[1].v.flat().every(x=>x===null),true,'no invented dated facts');
assert.equal(get({own:false}).cards[0].salons.includes('Другой салон'),false);
grant=true;
assert.deepEqual(get({own:false}).cards[0].tot,[7,12]);
assert.deepEqual(get({by:'emp',own:true}).cards[0].kind,'emp');
user={manager:false};assert.equal(get().error,'forbidden');
user={manager:true,key:'me'};month=0;assert.deepEqual(get().cards,[]);
console.log('PASS roster extends scope without unauthorized data, zero versus ambiguous/null, no fake daily data, grant and employee paths');

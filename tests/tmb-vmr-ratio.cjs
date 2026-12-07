const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(process.argv[2]||path.join(__dirname,'candidate','index.html'),'utf8');
const start=src.indexOf('function tmbVmrDate'), end=src.indexOf('let tmbVmrMemo',start);
assert.ok(start>0&&end>start,'VMR coverage helpers');
const ctx=vm.createContext({});
vm.runInContext(src.slice(start,end),ctx);
const calc=(...a)=>JSON.parse(JSON.stringify(ctx.tmbVmrStoreRatio(...a)));
const stores=[
 {code:'A',name:'КЗН Мира 30а БЛН ТЦ Мир',brand:'БЛН'},
 {code:'a',name:'КЗН Мира 30а БЛН ТЦ Мир',brand:'БЛН'},
 {code:'B',name:'Зорге 75 БЛН',brand:'БЛН'},
 {code:'C',name:'Арск Свободы 29 Т2',brand:'Т2'},
 {code:'D',name:'Ленина 10',brand:'МТС'}
];
const network=stores.concat({code:'OTHER',name:'Зорге 75 МТС',brand:'МТС'},{code:'E',name:'Кукмор Ленина 30Б МТС',brand:'МТС'});
const row=(tt,s,d='09.11.2026',source='official')=>({tt,s,d,source});
const source={complete:true, rows:[
 row('Мира 30а',60),row('КЗН Мира 30а Билайн',100,'10.11.2026','manual'),
 row('Зорге 75',107), // ambiguous address; excluded. 79.99 must not round up.
 row('КЗН Зорге 75 БЛН',79.99),row('КЗН Зорге 75 МТС',100),
 row('Арск Свободы 29 Т2',80),row('Арск Свободы 29 Т2',80,'10.11.2026','manual'),
 row('Ленина 10',100,'12.11.2026'),row('Ленина 10',100,'31.10.2026'),
 row('Ленина 10',100,'31.11.2026'),row('Ленина 10',100,'31.11.2025'),
 row('Кукмор Ленина 30Б МТС',100)
]};
assert.deepEqual(calc(stores,network,'11.11.2026',source),{total:4,passed:2,measured:3,ratio:.5,state:'ok'});
assert.deepEqual(calc(stores,network,'11.11.2026',{complete:true,rows:[row('Мира 30а',0)]}),{total:4,passed:0,measured:1,ratio:0,state:'ok'});
assert.equal(calc(stores,network,'11.11.2026',{complete:true,rows:[]}).state,'no-checks');
assert.equal(calc(stores,network,'11.11.2026',{complete:true,rows:[]}).ratio,null);
assert.equal(calc(stores,network,'11.11.2026',{complete:false,rows:source.rows}).ratio,null);
assert.equal(calc(stores,network,'31.11.2026',source).state,'no-date');
assert.equal(calc([],network,'11.11.2026',source).state,'no-stores');
console.log('PASS unique stores, aliases across network, ambiguity, same-month as-of, exact 80%, mixed sources, unknown vs zero');

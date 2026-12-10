'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8');
const range=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert.ok(i>=0&&j>i);return src.slice(i,j)};
const ctx=vm.createContext({catFor_:(T,s)=>s,lcase_:s=>s.toLowerCase(),isPhoneRow_:()=>true,GOLD_:'gold'});
vm.runInContext(range('function bonusSeason_','const CARD_DEFS_')+range('function bonusProductKey_','function ratesBook_')+range('function bonusPayment_','// «Доход сотрудника»:'),ctx);
const T={rates:{'смартфоны категории standart и планшеты':{'Стандарт':.01},'кнопочные телефоны':{'Стандарт':.05,'Дота1':.075,'Дота2':.1},'услуги | настройки':{'Стандарт':.2},'аксессуары и носимая электроника 10%':{'Стандарт':.1},'страхование остальное / ксж /':{'Стандарт':.08},'gold':{'Стандарт':100},'addon':{'Стандарт':50}},tariffs:{sim:{grp:'gold',abon:'addon'}}};
let n=0;const eq=(a,b)=>{assert.ok(Math.abs(a-b)<1e-8, a+' != '+b);n++};
const f={L:'мобильный',serv:0,excl:0};
for(const [date,season] of [['30.06.2026',1.1],['01.07.2026',.9],['31.12.2025',.9],['01.01.2027',1.1]]){
 eq(ctx.bonusSeason_(date),season);
 for(const [s,rate] of [['Стандарт',.05],['Дота1',.075],['Дота2',.1]])eq(ctx.rowBonus_({d:date,g:'Телефоны и планшеты',s,k:1000},f,T),1000*rate*season);
 for(const [g,rate] of [['Аксессуары',.1],['Страхование и защита',.08],['Финансовые продукты',.003]])eq(ctx.rowBonus_({d:date,g,s:'Стандарт',k:1000},f,T),1000*rate*(g==='Финансовые продукты'?1:season));
 eq(ctx.rowBonus_({d:date,g:'Услуги',s:'Стандарт',k:1000},{...f,serv:1},T),200*season);
 eq(ctx.rowBonus_({d:date,g:'Сим-карты',s:'Стандарт',n:'sim',k:0},f,T),150);
 eq(ctx.rowBonus_({d:date,g:'Телефоны и планшеты',s:'Стандарт',k:-1000},{...f,L:'смартфон'},T),-10*season);
}
assert.equal(ctx.bonusSeason_('01.13.2026'),null);assert.throws(()=>ctx.rowBonus_({d:'',g:'Аксессуары',s:'Стандарт',k:1000},f,T));const config=ctx.bonusSeasonConfig_('янв-июнь = 1,1\n \n июль - дек = 0,9');
assert.equal(config.status,'source');n++;
for(let month=1;month<=12;month++)eq(ctx.bonusSeason_('01.'+String(month).padStart(2,'0')+'.2026',config),month<=6?1.1:.9);
const changed=ctx.bonusSeasonConfig_('ЯНВ — ИЮНЬ = 1,2\n ИЮЛЬ – ДЕК = 0,8');
assert.equal(changed.status,'source');n++;
for(let month=1;month<=12;month++){
 const d='01.'+String(month).padStart(2,'0')+'.2026',season=month<=6?1.2:.8;
 eq(ctx.bonusSeason_(d,changed),season);
 eq(ctx.rowBonus_({d,g:'Аксессуары',s:'Стандарт',k:1000},f,{...T,season:changed}),100*season);
 eq(ctx.rowBonus_({d,g:'Сим-карты',s:'Стандарт',n:'sim',k:0},f,{...T,season:changed}),150);
}
for(const [raw,status] of [['','missing'],[null,'missing'],['янв-июнь = 1,1','invalid'],['янв-июнь = 0 июль - дек = 0,9','invalid'],['янв-июнь = 1,1 июль - дек = -0,9','invalid'],['янв-июнь = 1,1 июль - дек = 0,9 extra','invalid']]){
 const cfg=ctx.bonusSeasonConfig_(raw);assert.equal(cfg.status,status);n++;
 eq(ctx.bonusSeason_('30.06.2026',cfg),1.1);eq(ctx.bonusSeason_('01.07.2026',cfg),.9);
}
console.log('PASS '+(n+2)+' bonus seasonal and rate assertions');

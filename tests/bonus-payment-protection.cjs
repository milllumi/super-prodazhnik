'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),slice=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const ctx=vm.createContext({catFor_:(T,s)=>s,lcase_:s=>s.toLowerCase(),isPhoneRow_:()=>true,GOLD_:'gold',bonusSeason_:()=>.9,bonusProductRate_:()=> 'Кнопочные телефоны',bonusProductKey_:s=>s});
vm.runInContext(slice('function bonusPayment_','// Read-only diagnostic:')+slice('function bonusProtection_','function dlBonusCompute_'),ctx);
let n=0;const eq=(a,b)=>{assert.ok(a===b||typeof a==='number'&&typeof b==='number'&&Math.abs(a-b)<1e-8,a+' != '+b);n++};
const T={rates:{'кнопочные телефоны':{'Стандарт':.05},'аксессуары и носимая электроника 10%':{'Стандарт':.1}},tariffs:{}},f={L:'мобильный',serv:0,excl:0},r={d:'01.12.2026',g:'Телефоны и планшеты',s:'Стандарт',n:'phone',k:1000};
for(const [p,v] of [['Банковская карта',.75],['Наличные',1.25],['Кредит',1],['QR',1],['СБП',1],['неизвестно',null],['',null]]){eq(ctx.bonusPayment_(p),v);eq(ctx.rowBonus_({...r,p},f,T),45*(v??1));}
eq(ctx.rowBonus_({...r,d:'01.11.2026',p:'Наличные'},f,T),45);
eq(ctx.rowBonus_({...r,g:'Аксессуары',p:'Наличные'},f,T),90);
eq(ctx.rowBonus_({...r,k:-1000,p:'Банковская карта'},f,T),-33.75);
eq(ctx.bonusProtection_(20000,220,120,true),1600);eq(ctx.bonusProtection_(22000,220,120,true),0);eq(ctx.bonusProtection_(10000,100,120,true),2000);eq(ctx.bonusProtection_(12000,100,120,true),0);eq(ctx.bonusProtection_(10000,220,120,false),0);eq(ctx.bonusProtection_(10000,180,null,true),null);eq(ctx.bonusProtection_(null,180,120,true),null);eq(ctx.bonusProtection_(10000,-1,120,true),null);
console.log('PASS '+n+' payment and protection assertions');
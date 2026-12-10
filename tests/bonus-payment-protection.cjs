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
// Q26: verified allocations are integer kopecks, not sales-line revenue.
const alloc=(payment,amountMinor)=>({payment,amountMinor});
const receipt=(...a)=>ctx.bonusReceiptPayment_(a);
for(const [p,kind,factor] of [['Банковская карта','card',.75],[' карта ','card',.75],['Наличные','cash',1.25],['Кредит','credit',1],['QR','qr',1],['СБП','qr',1],['QR-код','qr',1],['Оплата по QR','qr',1]]){
 for(const sign of [1,-1]){
   const q=receipt(alloc(p,100001*sign));eq(q.status,'confirmed');eq(q.kind,kind);eq(q.factor,factor);
 }
}
for(const [p1,k1,v1] of [['карта','card',.75],['наличные','cash',1.25],['кредит','credit',1],['QR','qr',1]]){
 for(const [p2,k2] of [['карта','card'],['наличные','cash'],['кредит','credit'],['QR','qr']]){
  if(k1===k2)continue;
  const q=receipt(alloc(p1,10001),alloc(p2,10000));eq(q.status,'confirmed');eq(q.kind,k1);eq(q.factor,v1);
  const tie=receipt(alloc(p1,10000),alloc(p2,10000));eq(tie.status,'tie');eq(tie.factor,null);
  const combined=receipt(alloc(p1,6000),alloc(p2,10000),alloc(p1,5000));eq(combined.kind,k1);eq(combined.factor,v1);
 }
}
for(const [list,status] of [[[],'missing'],[[alloc('',0)],'missing'],[[alloc('карта',100),alloc('',1)],'unknown_payment'],[[alloc('карта',100),alloc('наличные',-10)],'mixed_sign'],[[alloc('карта',.1)],'invalid_amount'],[[alloc('карта','100')],'invalid_amount'],[[alloc('карта',Infinity)],'invalid_amount'],[[alloc('карта',Number.MAX_SAFE_INTEGER),alloc('карта',1)],'invalid_amount'],[[null],'invalid_amount']]){
 const q=ctx.bonusReceiptPayment_(list);eq(q.status,status);eq(q.factor,null);
}
eq(receipt(alloc('карта',100),alloc('',0)).factor,.75);
eq(receipt(alloc('QR',600),alloc('СБП',500),alloc('карта',1000)).kind,'qr');
for(const [p,factor] of [['карта',.75],['наличные',1.25],['кредит',1],['QR',1]]){
 const q=receipt(alloc(p,100));
 for(const category of ['trade_in','buyback','other']){const result=ctx.bonusPaymentScope_(category,q);eq(result.status,'excluded');eq(result.factor,1);}
 const result=ctx.bonusPaymentScope_('portable',q);eq(result.status,'confirmed');eq(result.factor,factor);
 eq(ctx.bonusPaymentScope_('unknown',q).factor,null);
}
eq(ctx.bonusPaymentScope_('portable',receipt()).factor,null);
eq(ctx.bonusPaymentScope_('portable',null).status,'unconfirmed_payment');
eq(ctx.bonusPaymentScope_('trade_in',null).factor,1);
eq(ctx.bonusPaymentScope_('buyback',null).factor,1);
eq(ctx.bonusPaymentScope_('portable',{status:'confirmed',factor:2}).factor,null);
console.log('PASS '+n+' payment and protection assertions');
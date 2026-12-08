const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'),path=require('node:path');
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../Code.gs'),'utf8'),ctx);
const mkuser=(name,roleTitle)=>({name,key:name.toLowerCase(),roleTitle});
const tm=mkuser('Первый Тестов','ТМ'), rtt=mkuser('Второй Тестов','РТТ'),utt=mkuser('Третий Тестов','УТТ'),seller=mkuser('Кассовый Тестов','ПТТ'), seller2=mkuser('Другой Тестов','СП');
const access=[tm,rtt,utt,seller,seller2];
const bindings=ctx.attTaskShopBindings_(access,[['Салон','Руководитель','ТМ'],['Салон А',rtt.name,tm.name],['Салон Б',utt.name,tm.name],['Салон В',rtt.name,tm.name],['Чужой салон','Не указан','Не указан']],[],[],[]);
assert.deepEqual([...bindings.allowed.get(tm.key)],['салон а','салон б','салон в']);
assert.deepEqual([...bindings.managerByShop.get('салон б')],[utt.key]);
const row=(c,s='Салон А',over={})=>({c,s,d:'02.12.2026',q:1,k:2000,e:seller.name,n:'Телефон кнопочный пример',g:'Кнопочные телефоны',h:13,mi:10,...over});
const all=[row('A'),row('B','Салон Б',{g:'Смартфоны',n:'Смартфон'}),row('C','Чужой салон',{n:'Не должен попасть'}),row('D'),row('D','Салон А',{n:'Кабель',g:'Аксессуары',k:1}),row('E'),row('E','Салон А',{g:'Смартфоны',n:'Смартфон'}),row('G'),row('G','Салон А',{e:seller2.name}),row('F','Салон А',{d:'02.09.2026'})];
const ids=all.map(r=>ctx.attTaskKey_(r.c,r.s,r.d));
const cm={
 [ids[0]]:{ok:true,reason:'terms',decision:'violation',evidence:'Тестовая причина'},
 [ids[1]]:{ok:true}, [ids[2]]:{ok:true,decision:'violation'}, [ids[5]]:{ok:false,reason:'refuse'}
};
const fakeSheet={getSheetByName:()=>({})};
Object.assign(ctx, {ss_:()=>fakeSheet,sessionUser_:(_s,t,auth)=>{if(auth)auth.access=access;return {tm,rtt,utt,seller}[t]}, readAccessRaw_:()=>access,attTaskBindings_:()=>bindings,
 salesRows_:()=>({rows:all,unnamed:[]}),readSalonSheet_:()=>({salons:{'Салон А':{},'Салон Б':{},'Салон В':{},'Чужой салон':{}}}),attComAll_:()=>cm});
const report=t=>JSON.parse(JSON.stringify(ctx.receiptDashReport_({token:t,shops:['Чужой салон'],role:'ТМ'})));
const a=report('tm');assert.equal(a.latest,'2026-12-02');assert.equal(a.first,'2026-10-01');assert.equal(a.salons.length,3);assert.equal(a.salons[2].n,'Салон В');
assert.deepEqual(a.checks.map(x=>[x.c,x.status,x.type,x.employeeName]),[
 ['A','violation','key',seller.name],['B','legacy','smart',seller.name],['E','review','mixed',seller.name],['G','pending','key','']]);
assert.equal(a.counts.reduce((n,x)=>n+x.n,0),5);assert(!JSON.stringify(a).includes('Чужой салон'));
assert.deepEqual(report('rtt').checks.map(x=>x.c),['A','E','G']);assert.deepEqual(report('utt').checks.map(x=>x.c),['B']);
assert.deepEqual(report('seller'),{error:'forbidden'});assert.deepEqual(report('invalid'),{error:'auth'});
assert.equal(ctx.receiptDashDate_('31.11.2026'),'');assert.equal(ctx.receiptDashSeller_(fakeSheet,tm,{c:'G',s:'Салон А',d:'02.12.2026'}),false);
assert.equal(ctx.receiptDashSeller_(fakeSheet,tm,{c:'A',s:'Салон А',d:'02.12.2026'}),true);
assert.equal(a.promoSource,false);assert(a.checks.every(c=>c.promo==='unknown'));
const newReceipt=a.checks.find(c=>c.c==='G');
assert.equal(ctx.attConfirm_({token:'utt',check:newReceipt.id,decision:'violation',evidence:'Проверено'}).error,'forbidden');
assert.equal(ctx.attConfirm_({token:'tm',check:newReceipt.id,decision:'violation',evidence:''}).error,'bad_value');
console.log('PASS: role boundaries; full-receipt denominator; small add-ons; empty salons; dates; attribution; legacy status; promo unknown');

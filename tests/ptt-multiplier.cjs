'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','Code.gs'),'utf8'),a=src.indexOf('const PTT_MULT_RULES_='),b=src.indexOf('function sellerData_',a);
const c=vm.createContext({norm_:s=>String(s||'').trim().toLowerCase()});vm.runInContext(src.slice(a,b),c);
const m=p=>({plan:100,fact:p,pct:p}),full=(p=100)=>({operator:'БЛН',sim:m(p),conversion:m(p),phones:m(p),accserv:m(p),insurance:m(p),creditClosed:false,focus:[m(p),m(p),m(p)]});
let n=0;const eq=(a,b)=>{assert.equal(a,b);n++};
for(const [p,d] of [[120,10],[119.99,5],[110,5],[109.99,0],[100,0],[99.99,-5],[90,-5],[89.99,-10],[75,-10],[74.99,-20]])eq(c.pttMultiplier_({...full(),sim:m(p)},10000).rows[0].delta,d);
for(const [p,d] of [[110,5],[100,0],[85,-5],[84.99,-10]])eq(c.pttMultiplier_({...full(),conversion:m(p)},10000).rows[1].delta,d);
eq(c.pttMultiplier_(full(120),10000).coefficient,1.4);eq(c.pttMultiplier_(full(0),10000).coefficient,.7);eq(c.pttMultiplier_(full(),10000).adjusted,11500);
eq(c.pttMultiplier_({...full(),phones:m(69),creditClosed:true},10000).rows[2].delta,-2.5);eq(c.pttMultiplier_({...full(),phones:m(69),creditClosed:null},10000).coefficient,null);
for(const [failed,d] of [[0,0],[1,-2.5],[2,-5],[3,-10]])eq(c.pttMultiplier_({...full(),focus:[0,1,2].map(i=>m(i<failed?99:100))},10000).rows.at(-1).delta,d);
eq(c.pttMultiplier_({},10000).coefficient,null);eq(c.pttMultiplier_({},10000).low,.7);eq(c.pttMultiplier_({},10000).high,1.4);eq(c.pttMultiplier_({},10000).adjusted,null);
eq(c.pttMetric_(0,0).pct,100);eq(c.pttMetric_(100,0).pct,0);eq(c.pttMetric_(100,null),null);eq(c.pttWorkedSalon_([['A','Test',10],['B','Test',20]],'test'),'B');eq(c.pttWorkedSalon_([['A','Test',10],['B','Test',10]],'test'),null);
eq(c.pttProductMetric_(m(120),m(80)).pct,96);eq(c.pttProductMetric_(m(120),null),null);eq(c.pttProductMetric_(m(0),m(200)).pct,0);
const missing=c.pttMultiplier_({...full(),sim:null},10000);eq(missing.coefficient,null);eq(missing.recommendations.find(r=>r.label==='Телефоны, руб.').gainHigh,500);
const focusRec=c.pttMultiplier_({...full(),focus:[m(50),m(100),m(100)]},10000).recommendations.find(r=>r.label==='Актив 1–15');eq(focusRec.gain,250);eq(focusRec.gap,50);
const bad=c.pttMultiplier_({...full(),focus:[{pct:NaN},m(100),m(100)]},10000);eq(bad.coefficient,null);
const creditMissing=c.pttMultiplier_({...full(),phones:m(69),creditClosed:null},10000);
eq(creditMissing.rows[2].min,-5);eq(creditMissing.rows[2].max,-2.5);
eq(creditMissing.low,1.05);eq(creditMissing.high,1.075);
eq(creditMissing.adjusted,null);
// Semantic column contract: insertion, reordering within a block, duplicate KPI and missing data.
const groups=(top,leaf,brands)=>c.kpiHeaderGroups_(top,leaf,brands);
const pair=(cols,row,g='Тел, руб',p=['План, руб'],f=['Факт, руб'],brand)=>c.kpiReadPair_(cols,row,g,p,f,brand);
eq(pair(groups(['Тел, руб','',''],['План, руб','Факт, руб','Прогноз']),[100,85,110]).pct,85);
eq(pair(groups(['','','Тел, руб','',''],['Салоны','Лишнее','Прогноз','План, руб','Факт, руб']),['A','x',110,100,85]).pct,85);
eq(pair(groups(['Тел, руб','',''],['Факт, руб','Прогноз','План, руб']),[85,110,100]).pct,85);
eq(pair(groups(['Тел, руб',''],['План, руб','Прогноз']),[100,110]),null);
eq(pair(groups(['Тел, руб','',''],['План, руб','Факт, руб','Факт, руб']),[100,85,90]),null);
eq(pair(groups(['Тел, руб','Аксесс'],['План, руб','Факт, руб']),[100,85]),null);
eq(pair(groups(['Тел, руб',''],['План, руб','Факт, руб']),[100,0]).pct,0);
eq(pair(groups(['Тел, руб',''],['План, руб','Факт, руб']),[100,'']),null);
const revenue=groups(['Выручка 1М','','Выручка 1М',''],['План всего','Факт всего','План всего','Факт всего'],['МФ','','БЛН','']);
eq(pair(revenue,[100,50,100,92],'Выручка 1М',['План всего'],['Факт всего'],'БЛН').pct,92);
eq(pair(revenue,[100,50,100,92],'Выручка 1М',['План всего'],['Факт всего']),null);
const swappedRevenue=groups(['Выручка 1М','','Выручка 1М',''],['Факт всего','План всего','План всего','Факт всего'],['БЛН','','МФ','']);
eq(pair(swappedRevenue,[92,100,100,50],'Выручка 1М',['План всего'],['Факт всего'],'БЛН').pct,92);
eq(c.kpiReportDate_([['','8.12.2026','','08.12.2026']]),'08.12.2026');
eq(c.kpiReportDate_([['08.12.2026','09.12.2026']]),null);
eq(c.kpiReportDate_([['31.02.2026']]),null);
eq(c.kpiSalonRow_([[5,'A'],[7,'B']],['Факт','Салоны'],'A')[0],5);
eq(c.kpiSalonRow_([[5,'A'],[7,'A']],['Факт','Салоны'],'A'),null);
eq(c.kpiSalonRow_([[5,'A'],[7,'B']],['Факт',''],'B')[0],7);
eq(c.kpiSalonRow_([['A','A']],['',''],'A'),null);
eq(c.kpiPttHours_(['Факт','Сотрудник','Магазин','Салон','Сотрудник'],[[8,'Test','A','X','Test'],[12,'Test','B','X','Test']],'test'),'B');
eq(c.kpiPttHours_(['Магазин','Сотрудник','Факт','Салон','Сотрудник'],[['A','Test',10,'X','Test'],['B','Test',10,'X','Test']],'test'),null);
// KPI OSS calculator contract, based on the December detail headers, with permuted columns.
vm.runInContext(src.slice(src.indexOf('function pctVal_('),src.indexOf('/* ---------- Weekly Pulse',src.indexOf('function pctVal_('))),c);
const block=(triples)=>[triples.map(x=>x[0]),triples.map(x=>x[1]),triples.map(x=>x[2]||'')];
const ecols=[['','ТМ'],['','Бренд'],['','Код'],['','Наименование ТТ'],['Трафик','План, чел'],['','Факт, чел'],['','Откл, %'],['Тел, руб','План, руб'],['','Факт, руб'],['','Прогн, %'],['Кредиты','План, руб'],['','Выпол-е,%','Выполнение плана по заявкам, %'],['','Выпол-е,%','Доля кредитов'],['Конверсия','План, %'],['','Факт, %'],['Sell_Out','План'],['','Выполнение']];
const egrid=[['metadata'],...block(ecols),['tm','БЛН','0001','A',100,70,.7,100,80,.9,200,.25,.75,.2,.3,10,.5]];
const ec=c.ecoCols_(egrid);eq(ec.h,2);eq(ec.salon,3);eq(ec.cred,12);eq(ec.tel,9);eq(ec.cvFact,14);eq(ec.sell,16);eq(ec.combo,-1);
const reorder=[...ecols.slice(10,13),...ecols.slice(0,4),...ecols.slice(7,10),...ecols.slice(4,7),...ecols.slice(13)];
const er=c.ecoCols_(block(reorder));eq(er.cred,2);eq(er.salon,6);eq(er.tel,9);eq(er.trFact,11);
const duplicate=ecols.map(x=>x.slice());duplicate[11][2]='Доля кредитов';eq(c.ecoCols_(block(duplicate)).cred,-1);
eq(c.ecoCols_([...block(ecols),...block(ecols)]),null);
const opcols=[['','ТМ'],['','Бренд'],['','Наименование ТТ'],['1 декада','Прогноз','1 декада'],['','План'],['2 декада','Прогноз','2 декада'],['Итого','Прогноз,%','Сим'],['НВ++','Доля,%'],['','Прогноз,%','HB++'],['Выручка 1М','Прогноз,%','Выручка 1М'],['Выручка 1М','Прогноз,%','Выручка 1М БЛН']];
const oc=c.opColsTargets_(block(opcols));eq(oc.dec1,3);eq(oc.hb,7);eq(oc.rev,10);eq(oc.sim,6);
const oc2=c.opColsTargets_(block([...opcols.slice(7,9),...opcols.slice(0,7),...opcols.slice(9)]));eq(oc2.hb,0);eq(oc2.salon,4);
const rdocols=[['','Салоны'],['Факт SIM Gross (Активные)','Прогноз GI'],['Gross AS 1-15','План'],['','% прогноз'],['"Выручка 1М"','% прогноз'],['Выручка 1М','% прогноз']];
const rc=c.rdoCols_(block(rdocols));eq(rc.salon,0);eq(rc.code,null);eq(rc.gi,1);eq(rc.act,3);eq(rc.rev,5);
const rc2=c.rdoCols_(block([...rdocols.slice(2,4),...rdocols.slice(0,2),...rdocols.slice(4)]));eq(rc2.salon,2);eq(rc2.act,1);
eq(c.kpiRowUnique_([['A',3],['B',4]],0,0,'A')[1],3);eq(c.kpiRowUnique_([['A',3],['A',4]],0,0,'A'),null);
// 35.3.1: exact salon identity and cross-report TT code reconciliation.
vm.runInContext(src.slice(src.indexOf('function kpiResultIdentity_('),src.indexOf('function salonResults_(')),c);
const identityPlan=[['meta'],['Салон','Бренд','ТМ'],['A','БЛН','tm']];
const identityEco=[['meta'],['Код','Наименование ТТ','ТМ','Бренд'],[],['001','A','tm','БЛН']];
const identityOp=[['ТМ','Бренд','Код ТТ','Наименование ТТ'],[],['tm','БЛН','001','A']];
const identities=(p,e,o,n='A')=>c.kpiResultRows_(p,e,o,n);
eq(identities(identityPlan,identityEco,identityOp,'a').op,identityOp[2]);
eq(identities(identityPlan,[[],...identityEco],identityOp).eco,identityEco[3]);
eq(identities(identityPlan,[...identityEco,identityEco[3]],identityOp).eco,null);
eq(identities(identityPlan,[...identityEco,['001','B','tm','БЛН']],identityOp).eco,null);
const mismatch=identities(identityPlan,identityEco,[identityOp[0],[],['tm','БЛН','002','A']]);
eq(mismatch.eco,null);eq(mismatch.op,null);
eq(identities(identityPlan,identityEco,identityOp,'AA').plan,null);
eq(identities(identityPlan,[...identityEco,identityEco[1]],identityOp).eco,null);
eq(identities(identityPlan,identityEco,identityOp,'A другое').plan,null);
eq(identities(identityPlan,identityEco,[identityOp[0],[],['tm','БЛН','1','A']]).op,null);
eq(c.kpiResultIdentity_([['ТМ','Бренд','Наименование ТТ','Код ТТ','Код']],'eco'),null);
eq(identities([...identityPlan,identityPlan[2]],identityEco,identityOp).plan,null);
// An unlabelled or invalid external TT code must never be treated as verified.
eq(c.kpiResultIdentity_([['Наименование ТТ','ТМ','Бренд']],'eco'),null);
for(const value of ['',null,'#N/A','#REF!','nan','—']){
 eq(identities(identityPlan,[identityEco[1],[],[value,'A','tm','БЛН']],identityOp).eco,null);
}
const zeroCodeGrid=[identityEco[0],identityEco[1],[],[0,'A','tm','БЛН']];
eq(c.kpiResultRow_(zeroCodeGrid,c.kpiResultIdentity_(zeroCodeGrid,'eco'),'A').code,'0');
eq(identities(identityPlan,identityEco,identityOp).plan,identityPlan[2]);
// 35.3.2.1: monetary plan and fact source contracts.
const moneyPlan=[['meta'],['ТМ','Бренд','Салон','Телефоны','Аксесс','Услуги','Страховки','Кредитование'],['T','БЛН','A',100,200,300,400,500]];
const moneyEco=[['','','','','Тел, руб','','Аксесс','','Услуги','','Страховки','','Кредиты',''],['ТМ','Бренд','Наименование ТТ','Код','План, руб','Факт, руб','План, руб','Факт, руб','План, руб','Факт, руб','План, руб','Факт, руб','План, руб','Факт, руб'],[],['T','БЛН','A','001',999,80,999,180,999,280,999,380,999,480]];
const readMoney=(p,e)=>c.kpiResultMoney_(p,e,p.at(-1),e.at(-1));
const moneyResult=readMoney(moneyPlan,moneyEco);
for(const [i,k] of ['phones','acc','serv','ins','credRev'].entries()){eq(moneyResult.values[k].plan,(i+1)*100);eq(moneyResult.values[k].fact,(i+1)*100-20)}
eq(moneyResult.issues.length,0);
const mp=[7,2,4,0,6,5,1,3],me=[12,13,8,9,0,1,2,3,4,5,6,7,10,11],mperm=(g,p)=>g.map(r=>p.map(i=>r[i]??''));
const movedMoney=readMoney(mperm(moneyPlan,mp),mperm(moneyEco,me));
for(const k of Object.keys(moneyResult.values)){eq(movedMoney.values[k].plan,moneyResult.values[k].plan);eq(movedMoney.values[k].fact,moneyResult.values[k].fact)}
const copyMoney=g=>g.map(r=>r.slice());
for(const [v,expected] of [[0,0],['',null],['#N/A',null],['85%',null],['1 234,5',1234.5],[-5,-5],[NaN,null],[Infinity,null]]){const g=copyMoney(moneyEco);g[3][5]=v;eq(readMoney(moneyPlan,g).values.phones.fact,expected)}
const mpDup=copyMoney(moneyPlan);mpDup[1][4]='Телефоны';eq(readMoney(mpDup,moneyEco).values.phones.plan,null);
const meDup=copyMoney(moneyEco);meDup[1][4]='Факт, руб';eq(readMoney(moneyPlan,meDup).values.phones.fact,null);
const meMissing=copyMoney(moneyEco);meMissing[1][5]='Прогноз';eq(readMoney(moneyPlan,meMissing).values.phones.fact,null);
// Exercise the actual salon report, not only the semantic reader; Apps Script dependencies are mocked.
c.num_=v=>v==null||v===''?null:Number(v)||0;
c.readResSheet_=(book,name)=>book[name]||[];
c.kpiBook_=ss=>ss.kpi;
c.readSchedule_=()=>({cal:{dim:31,today:8}});
c.Utilities={formatDate:()=> '08.12.2026'};
c.Session={getScriptTimeZone:()=> 'Europe/Moscow'};
vm.runInContext(src.slice(src.indexOf('const RES_SPEC_'),src.indexOf('function readResSheet_'))+src.slice(src.indexOf('function salonResults_'),src.indexOf('/* ---------- данные калькулятора бонуса',src.indexOf('function salonResults_'))),c);
c.readYaSource_=book=>book['Т2']||[];
const originalOperatorDateReader=c.readOperatorDateHeaders_;
c.readOperatorDateHeaders_=book=>book.operatorHeaders||{};
const originalSimSeasonReader=c.readSimSeasonSource_;
c.readSimSeasonSource_=book=>book['План по трафику и конверсии']||[];
c.readMoneySeasonSource_=book=>book.moneySeason||[];
const reportOp=[['ТМ','Бренд','Код ТТ','Наименование ТТ'],[],['T','БЛН','001','A']];
const moneyReport=(p,e)=>c.salonResults_({'План':p,kpi:{'Экономические KPI':e,'Операторские таргеты':reportOp}},'A');
const moneyRows=x=>Object.fromEntries(x.blocks.flatMap(b=>b.rows.map(r=>[r.label,r])));
const reportOriginal=moneyReport(moneyPlan,moneyEco),reportMoved=moneyReport(mperm(moneyPlan,mp),mperm(moneyEco,me));
eq(reportOriginal.found,true);eq(reportMoved.found,true);
const mr1=moneyRows(reportOriginal),mr2=moneyRows(reportMoved);
for(const [i,l] of ['Телефоны руб','Аксессуары','Услуги','Страховки','Кредитная выручка'].entries()){
 eq(mr1[l].plan,(i+1)*100);eq(mr1[l].fact,(i+1)*100-20);eq(mr1[l].rest,20);
 eq(mr2[l].plan,mr1[l].plan);eq(mr2[l].fact,mr1[l].fact);eq(mr2[l].pct,mr1[l].pct);
}
eq(mr1['АКС+Услуги'].plan,500);eq(mr1['АКС+Услуги'].fact,460);eq(mr2['АКС+Услуги'].fact,460);
const reportMissing=copyMoney(moneyEco);reportMissing[3][5]='';
const reportNull=moneyReport(moneyPlan,reportMissing);
eq(moneyRows(reportNull)['Телефоны руб'].fact,null);eq(moneyRows(reportNull)['Телефоны руб'].pct,null);
eq(reportNull.schemaIssues.some(x=>x.includes('значение факта отсутствует')),true);
// 35.3.2.2: application counts are distinct from credit turnover and forecasts.
const appEco=[['','','','','Кредиты','','','','',''],['ТМ','Бренд','Наименование ТТ','Код','План, руб','Факт, руб','План заявок','Факт заявок','Факт, шт','Прогн,%'],[],['T','БЛН','A','001',10000,5000,10,7,3,.8]];
const readApps=g=>c.kpiResultCreditApps_(g,g.at(-1));
eq(readApps(appEco).plan,10);eq(readApps(appEco).fact,7);eq(readApps(appEco).issues.length,0);
const ap=[2,3,0,1,4,7,8,6,9,5],appMoved=mperm(appEco,ap);
eq(readApps(appMoved).plan,10);eq(readApps(appMoved).fact,7);
for(const [v,x] of [[0,0],['0',0],['1 234',1234],['',null],['#N/A',null],[null,null],[-1,null],[1.5,null],['20%',null],[NaN,null],[Infinity,null]]){const g=copyMoney(appEco);g[3][7]=v;eq(readApps(g).fact,x)}
const appDup=copyMoney(appEco);appDup[1][8]='Факт заявок';eq(readApps(appDup).fact,null);
const appMissing=copyMoney(appEco);appMissing[1][7]='Прогноз';eq(readApps(appMissing).fact,null);eq(readApps(appMissing).plan,10);eq(c.kpiResultCreditApps_(appEco,null).fact,null);
const appReport=g=>moneyRows(moneyReport(moneyPlan,g))['Кредитная заявка'];
eq(appReport(appEco).plan,10);eq(appReport(appEco).fact,7);eq(appReport(appEco).pct,70);eq(appReport(appEco).rest,3);
eq(appReport(appMoved).plan,10);eq(appReport(appMoved).fact,7);eq(appReport(appMissing).fact,null);eq(appReport(appMissing).pct,null);
// 35.3.2.3: Sell out plan and fact must be from the same exact KPI block.
const soEco=[['','','','','Sell_Out','','','Kaspersky','','Факт трейд ин','Sell_Out + TI',''],['ТМ','Бренд','Наименование ТТ','Код','План','Факт','Выполнение','План','Факт','','План','Факт'],[],['T','БЛН','A','001',20,7,.35,999,888,50,100,60]];
const readSO=g=>c.kpiResultSellOut_(g,g.at(-1));
eq(readSO(soEco).plan,20);eq(readSO(soEco).fact,7);eq(readSO(soEco).issues.length,0);
const soMoved=mperm(soEco,[7,8,2,3,0,1,4,6,5,9,10,11]);eq(readSO(soMoved).plan,20);eq(readSO(soMoved).fact,7);
for(const [v,x] of [[0,0],['0',0],['1 234',1234],['',null],['#N/A',null],[null,null],[-1,null],[1.5,null],['20%',null],[NaN,null],[Infinity,null]]){const g=copyMoney(soEco);g[3][5]=v;eq(readSO(g).fact,x)}
const soDup=copyMoney(soEco);soDup[1][6]='Факт';eq(readSO(soDup).fact,null);
const soMissing=copyMoney(soEco);soMissing[1][5]='Прогноз';eq(readSO(soMissing).fact,null);eq(readSO(soMissing).plan,20);
const soCombined=copyMoney(soEco);soCombined[0][4]='Sell_Out + TI';eq(readSO(soCombined).plan,null);eq(readSO(soCombined).fact,null);
const soSplit=copyMoney(soEco);soSplit[0][7]='Sell_Out';eq(readSO(soSplit).plan,null);eq(readSO(soSplit).fact,null);
eq(c.kpiResultSellOut_(soEco,null).fact,null);
const soReport=g=>moneyRows(moneyReport(moneyPlan,g))['Sell out'];
eq(soReport(soEco).plan,20);eq(soReport(soEco).fact,7);eq(soReport(soEco).pct,35);eq(soReport(soEco).rest,13);
eq(soReport(soMoved).plan,20);eq(soReport(soMoved).fact,7);eq(soReport(soMissing).fact,null);eq(soReport(soMissing).pct,null);
eq(soReport(soCombined),undefined);
// 35.3.2.4: Combo units and share must never be conflated.
const cbPlan=[['meta'],['ТМ','Бренд','Салон','План по доле Комбо','Комбо шт'],['T','БЛН','A',.15,20]];
const cbEco=[['','','','','Комбо','','','',''],['ТМ','Бренд','Наименование ТТ','Код','План Доля %','Факт доля %','План шт Комбо','Факт шт Комбо','Прогноз вып плана Комбо шт'],[],['T','БЛН','A','001',.15,.12,20,7,.35]];
const readCB=(p,e)=>c.kpiResultCombo_(p,e,p.at(-1),e.at(-1));
eq(readCB(cbPlan,cbEco).plan,20);eq(readCB(cbPlan,cbEco).fact,7);eq(readCB(cbPlan,cbEco).issues.length,0);
const cbMovedP=mperm(cbPlan,[4,2,0,3,1]),cbMovedE=mperm(cbEco,[2,3,0,1,4,7,8,6,5]);
eq(readCB(cbMovedP,cbMovedE).plan,20);eq(readCB(cbMovedP,cbMovedE).fact,7);
for(const [v,x] of [[0,0],['0',0],['1 234',1234],['',null],['#N/A',null],[null,null],[-1,null],[1.5,null],['20%',null],[NaN,null],[Infinity,null]]){const g=copyMoney(cbEco);g[3][7]=v;eq(readCB(cbPlan,g).fact,x)}
const cbDup=copyMoney(cbEco);cbDup[1][8]='Факт шт Комбо';eq(readCB(cbPlan,cbDup).fact,null);
const cbMissing=copyMoney(cbEco);cbMissing[1][7]='Прогноз';eq(readCB(cbPlan,cbMissing).fact,null);eq(readCB(cbPlan,cbMissing).plan,20);
const cbFallback=copyMoney(cbPlan);cbFallback[2][4]='';eq(readCB(cbFallback,cbEco).plan,20);eq(readCB(cbFallback,cbEco).issues.some(x=>x.includes('используется план KPI')),true);
const cbMismatch=copyMoney(cbPlan);cbMismatch[2][4]=25;eq(readCB(cbMismatch,cbEco).plan,25);eq(readCB(cbMismatch,cbEco).issues.some(x=>x.includes('расходятся')),true);
const cbZero=copyMoney(cbPlan);cbZero[2][4]=0;eq(readCB(cbZero,cbEco).plan,0);
const cbLost=copyMoney(cbEco);cbLost[1][6]='План Доля %';eq(readCB(cbFallback,cbLost).plan,null);
eq(c.kpiResultCombo_(cbPlan,cbEco,cbPlan.at(-1),null).fact,null);
const cbReport=(p,e)=>moneyRows(moneyReport(p,e))['Комбо М, шт'];
eq(cbReport(cbPlan,cbEco).plan,20);eq(cbReport(cbPlan,cbEco).fact,7);eq(cbReport(cbPlan,cbEco).pct,35);eq(cbReport(cbPlan,cbEco).rest,13);
eq(cbReport(cbMovedP,cbMovedE).plan,20);eq(cbReport(cbMovedP,cbMovedE).fact,7);eq(cbReport(cbPlan,cbMissing).fact,null);eq(cbReport(cbPlan,cbMissing).pct,null);
eq(cbReport(cbFallback,cbEco).plan,20);eq(cbReport(cbMismatch,cbEco).plan,25);
// 35.3.2.5: BP and package service counts are independent, with no verified unit plan.
const suEco=[['','','','','Услуги','','','','','',''],['ТМ','Бренд','Наименование ТТ','Код','План, руб','Факт, руб','Шт','БП,шт','Пакеты, шт','Пакеты, руб','Доля,%'],[],['T','БЛН','A','001',10000,5000,50,7,3,2000,.12]];
const readSU=g=>c.kpiResultServiceUnits_(g,g.at(-1));
eq(readSU(suEco).values.bp.fact,7);eq(readSU(suEco).values.packages.fact,3);eq(readSU(suEco).values.bp.plan,null);eq(readSU(suEco).values.packages.plan,null);eq(readSU(suEco).issues.length,0);
const suMoved=mperm(suEco,[2,3,0,1,4,8,10,7,6,9,5]);eq(readSU(suMoved).values.bp.fact,7);eq(readSU(suMoved).values.packages.fact,3);
for(const [v,x] of [[0,0],['0',0],['1 234',1234],['',null],['#N/A',null],[null,null],[-1,null],[1.5,null],['20%',null],[NaN,null],[Infinity,null]]){const g=copyMoney(suEco);g[3][7]=v;eq(readSU(g).values.bp.fact,x);eq(readSU(g).values.packages.fact,3)}
const suDup=copyMoney(suEco);suDup[1][6]='БП,шт';eq(readSU(suDup).values.bp.fact,null);eq(readSU(suDup).values.packages.fact,3);
const suMissing=copyMoney(suEco);suMissing[1][8]='Пакеты, руб';eq(readSU(suMissing).values.packages.fact,null);eq(readSU(suMissing).values.bp.fact,7);
const suSplit=copyMoney(suEco);suSplit[0][8]='Услуги';eq(readSU(suSplit).values.bp.fact,null);eq(readSU(suSplit).values.packages.fact,null);
eq(c.kpiResultServiceUnits_(suEco,null).values.bp.fact,null);
const suReport=g=>moneyRows(moneyReport(moneyPlan,g));
eq(suReport(suEco)['БП, шт'].fact,7);eq(suReport(suEco)['Пакетные услуги, шт'].fact,3);
eq(suReport(suEco)['БП, шт'].plan,null);eq(suReport(suEco)['Пакетные услуги, шт'].plan,null);
eq(suReport(suEco)['БП, шт'].pct,null);eq(suReport(suEco)['Пакетные услуги, шт'].pct,null);
eq(suReport(suEco)['БП и Пакетные услуги'],undefined);
eq(suReport(suMoved)['БП, шт'].fact,7);eq(suReport(suMoved)['Пакетные услуги, шт'].fact,3);
eq(suReport(suMissing)['Пакетные услуги, шт'],undefined);eq(suReport(suMissing)['БП, шт'].fact,7);
// 35.3.2.6: salon-specific insurance share, ruble gap, and no linear projection of a ratio.
const isEco=[['','','','','Страховки','','','Тел, руб',''],['ТМ','Бренд','Наименование ТТ','Код','План доля, %','Факт Доля,%','Вып доли %','План, руб','Факт, руб'],[],['T','БЛН','A','001',.12,.08,2/3,2000,1000]];
const isMoney=(ph=1000,ins=80)=>({phones:{fact:ph},ins:{fact:ins}});
const readIS=(g,m=isMoney())=>c.kpiResultInsuranceShare_(g,g.at(-1),m);
eq(readIS(isEco).plan,12);eq(readIS(isEco).fact,8);eq(readIS(isEco).rest,40);eq(readIS(isEco).issues.length,0);
const isMoved=mperm(isEco,[2,3,0,1,7,8,4,6,5]);eq(readIS(isMoved).plan,12);eq(readIS(isMoved).fact,8);eq(readIS(isMoved).rest,40);
for(const [v,x] of [[0,0],['6,3%',6.3],['0.12',12],['',null],['#N/A',null],[null,null],[-.1,null],[12,null],[NaN,null],[Infinity,null]]){const g=copyMoney(isEco);g[3][4]=v;const a=readIS(g).plan;eq(typeof x==='number'&&typeof a==='number'?Math.abs(a-x)<1e-10:a===x,true)}
eq(readIS(isEco,isMoney(0,0)).fact,null);eq(readIS(isEco,isMoney(null,80)).rest,null);eq(readIS(isEco,isMoney(1000,null)).fact,null);eq(readIS(isEco,isMoney(1000,0)).fact,0);eq(readIS(isEco,isMoney(1000,150)).rest,-30);
const isDup=copyMoney(isEco);isDup[1][6]='План доля, %';eq(readIS(isDup).plan,null);eq(readIS(isDup).fact,8);eq(readIS(isDup).rest,null);
const isMissing=copyMoney(isEco);isMissing[1][4]='Вып доли %';eq(readIS(isMissing).plan,null);
const isReportEco=[['','','','','Страховки','','','','Тел, руб',''],['ТМ','Бренд','Наименование ТТ','Код','План доля, %','Факт Доля,%','План, руб','Факт, руб','План, руб','Факт, руб'],[],['T','БЛН','A','001',.12,.08,240,80,2000,1000]];
const isRow=g=>moneyRows(moneyReport(moneyPlan,g))['Страховки доля'];
eq(isRow(isReportEco).plan,12);eq(isRow(isReportEco).fact,8);eq(isRow(isReportEco).rest,40);eq(isRow(isReportEco).unit,'pct');
eq(Math.abs(isRow(isReportEco).pct-100*8/12)<1e-10,true);eq(isRow(isReportEco).prog,null);
const isReportMoved=mperm(isReportEco,[2,3,0,1,8,9,4,7,5,6]);eq(isRow(isReportMoved).plan,12);eq(isRow(isReportMoved).rest,40);
const isReportZero=copyMoney(isReportEco);isReportZero[3][9]=0;eq(isRow(isReportZero).fact,null);eq(isRow(isReportZero).rest,null);
const isNoTarget=copyMoney(isReportEco);isNoTarget[3][4]='';eq(isRow(isNoTarget).plan,null);eq(isRow(isNoTarget).fact,8);eq(isRow(isNoTarget).rest,null);
// 35.3.2.7: verify attachment against primary TT block; do not infer a target.
const atEco=[['','','','','Аттачмент','Кредиты'],['ТМ','Бренд','Наименование ТТ','Код','','План, руб'],[],['T','БЛН','A','001',1.5,1000]];
const atSource=[['ТТ','Смартфоны','Проник-е допов','','КУ','ФИО','Смартфоны','Допы','Проник-е допов'],['A',2,1.5,'','K','F',10,99,9.9]];
const readAT=(g=atEco,src=atSource)=>c.kpiResultAttachment_(g,g.at(-1),src,'A');
eq(readAT().plan,null);eq(readAT().fact,1.5);eq(readAT().issues.length,1);
const atMoved=mperm(atEco,[4,5,2,3,0,1]);eq(readAT(atMoved).fact,1.5);
const atSourceMoved=mperm(atSource,[4,5,6,7,8,0,2,1,3]);eq(readAT(atMoved,atSourceMoved).fact,1.5);
const atZero=copyMoney(atEco);atZero[3][4]=0;const atSourceZero=copyMoney(atSource);atSourceZero[1][2]=0;
eq(readAT(atZero,atSourceZero).fact,0);eq(readAT(atZero,[]).fact,null);eq(readAT(atZero,atSource).fact,null);
const atMissing=copyMoney(atSource);atMissing[1][0]='B';eq(readAT(atEco,atMissing).fact,null);eq(readAT(atEco,[...atSource,atSource[1]]).fact,null);
for(const v of [0,null,'',-1,1.5]){const g=copyMoney(atSource);g[1][1]=v;eq(readAT(atEco,g).fact,null)}
for(const v of [null,'','#N/A','150%',-1,NaN,Infinity]){const g=copyMoney(atSource);g[1][2]=v;eq(readAT(atEco,g).fact,null)}
const atDup=copyMoney(atEco);atDup[0][5]='Аттачмент';eq(readAT(atDup).fact,null);
const atReport=(g,src)=>moneyRows(c.salonResults_({'План':moneyPlan,kpi:{'Экономические KPI':g,'Операторские таргеты':reportOp,'Аттачмент':src}},'A'))['Аттачмент, шт/смартфон'];
eq(atReport(atEco,atSource).plan,null);eq(atReport(atEco,atSource).fact,1.5);eq(atReport(atEco,atSource).pct,null);eq(atReport(atEco,atSource).prog,null);
eq(atReport(atMoved,atSourceMoved).fact,1.5);eq(atReport(atZero,[]),undefined);eq(atReport(atZero,atSourceZero).fact,0);
// 35.3.3.1: net monthly SIM is independent of the two capped/carried decade facts.
const simPlan=[['ТМ','Бренд','Салон','SIM-карты итого за вычетом некорр ПД','SIM-карты 1 декада','SIM-карты 2 декада'],['T','БЛН','A',100,30,40]];
const simOp=[['','','','','1 декада','','','2 декада','','','Итого','',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План','Факт','Прогноз','План','Факт','Прогноз','План','Факт','Прогноз,%'],[],['T','БЛН','A','001',30,20,.8,40,10,.5,100,35,.6]];
const readSim=(p,o)=>c.kpiResultSim_(p,o,p.at(-1),o.at(-1));
const simResult=readSim(simPlan,simOp);
for(const [id,pl,f] of [['sim1',30,20],['sim2',40,10],['simT',100,35]]){eq(simResult.values[id].plan,pl);eq(simResult.values[id].fact,f)}
eq(simResult.issues.length,0);
const simMovedP=mperm(simPlan,[3,5,0,2,4,1]),simMovedO=mperm(simOp,[10,12,11,0,1,2,3,7,9,8,4,6,5]);
for(const id of Object.keys(simResult.values)){eq(readSim(simMovedP,simMovedO).values[id].plan,simResult.values[id].plan);eq(readSim(simMovedP,simMovedO).values[id].fact,simResult.values[id].fact)}
for(const [v,x] of [[0,0],['0',0],['1 234',1234],['',null],['#N/A',null],[null,null],[-1,null],[1.5,null],['20%',null],[NaN,null],[Infinity,null]]){const g=copyMoney(simOp);g[3][11]=v;eq(readSim(simPlan,g).values.simT.fact,x)}
const simMissing=copyMoney(simOp);simMissing[1][11]='Прогноз';eq(readSim(simPlan,simMissing).values.simT.fact,null);eq(readSim(simPlan,simMissing).values.sim1.fact,20);
const simDup=copyMoney(simOp);simDup[1][12]='Факт';eq(readSim(simPlan,simDup).values.simT.fact,null);
const simMismatch=copyMoney(simPlan);simMismatch[1][3]=101;eq(readSim(simMismatch,simOp).values.simT.plan,101);eq(readSim(simMismatch,simOp).issues.some(x=>x.includes('расходятся')),true);
const simNoPlan=copyMoney(simPlan);simNoPlan[1][3]='';eq(readSim(simNoPlan,simOp).values.simT.plan,null);eq(c.kpiResultSim_(simPlan,simOp,simPlan.at(-1),null).values.simT.fact,null);
const simReport=(p,o)=>moneyRows(c.salonResults_({'План':p,kpi:{'Экономические KPI':moneyEco,'Операторские таргеты':o}},'A'));
eq(simReport(simPlan,simOp)['Сим декада 1'].fact,20);eq(simReport(simPlan,simOp)['Сим декада 2'].fact,10);
eq(simReport(simPlan,simOp)['Сим итого'].plan,100);eq(simReport(simPlan,simOp)['Сим итого'].fact,35);
eq(simReport(simPlan,simOp)['Сим итого'].rest,65);eq(simReport(simPlan,simOp)['Сим итого'].pct,35);
eq(simReport(simMovedP,simMovedO)['Сим итого'].fact,35);eq(simReport(simPlan,simMissing)['Сим итого'].fact,null);
eq(simReport(simPlan,simMissing)['Сим итого'].pct,null);
// 35.3.3.2: distinguish actual MNP from submitted applications and projections.
const mnPlan=[['ТМ','Бренд','Салон','MNP'],['T','БЛН','A',12]],mnOp=[['','','','','MNP','','','',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План','Заявки,шт','Факт','Факт,%','Прогноз,%'],[],['T','БЛН','A','001',12,20,7,.58,.8]];
const readMnp=(p,o)=>c.kpiResultMnp_(p,o,p.at(-1),o.at(-1));
eq(readMnp(mnPlan,mnOp).plan,12);eq(readMnp(mnPlan,mnOp).fact,7);eq(readMnp(mnPlan,mnOp).issues.length,0);
const mnMovedP=mperm(mnPlan,[3,2,0,1]),mnMovedO=mperm(mnOp,[2,3,0,1,4,8,6,5,7]);
eq(readMnp(mnMovedP,mnMovedO).plan,12);eq(readMnp(mnMovedP,mnMovedO).fact,7);
for(const [v,x] of [[0,0],['0',0],['1 234',1234],['',null],['#N/A',null],[null,null],[-1,null],[1.5,null],['20%',null],[NaN,null],[Infinity,null]]){const g=copyMoney(mnOp);g[3][6]=v;eq(readMnp(mnPlan,g).fact,x)}
const mnMissing=copyMoney(mnOp);mnMissing[1][6]='Прогноз';eq(readMnp(mnPlan,mnMissing).fact,null);
const mnDup=copyMoney(mnOp);mnDup[1][5]='Факт';eq(readMnp(mnPlan,mnDup).fact,null);
const mnMismatch=copyMoney(mnPlan);mnMismatch[1][3]=13;eq(readMnp(mnMismatch,mnOp).plan,13);eq(readMnp(mnMismatch,mnOp).issues.some(x=>x.includes('расходятся')),true);
const mnNoPlan=copyMoney(mnPlan);mnNoPlan[1][3]='';eq(readMnp(mnNoPlan,mnOp).plan,null);eq(c.kpiResultMnp_(mnPlan,mnOp,mnPlan.at(-1),null).fact,null);
eq(simReport(mnPlan,mnOp)['МНП'].plan,12);eq(simReport(mnPlan,mnOp)['МНП'].fact,7);
eq(simReport(mnPlan,mnOp)['МНП'].rest,5);eq(Math.abs(simReport(mnPlan,mnOp)['МНП'].pct-700/12)<1e-10,true);
eq(simReport(mnMovedP,mnMovedO)['МНП'].fact,7);eq(simReport(mnPlan,mnMissing)['МНП'].fact,null);
eq(simReport(mnPlan,mnMissing)['МНП'].pct,null);
// 35.3.3.3a: broadband sources must be matched to the actual operator.
const shPlan=[['ТМ','Бренд','Салон','ДИ Т2 + РТК','ШПД Билайн','ШПД','ШПД'],['T','Т2','A',12,99,88,77],['T','БЛН','B',98,20,88,77],['T','МФ','C',98,99,4,7]];
const shOp=[['','','','','ДИ+РТК Т2','','','','ШПД','','','Домашний интернет',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План всего','Факт Итого','РТК','Прогноз,%','План, шт','Подкл','Факт,%','План, шт','Факт'],[],['T','Т2','A','001',12,7,3,.8,99,98,.9,88,87],['T','БЛН','B','002',98,97,96,.8,20,5,.9,88,87],['T','МФ','C','003',98,97,96,.8,99,98,.9,4,3]];
const readSh=(p,o,i=1,j=i+2)=>c.kpiResultShpd_(p,o,p[i],o[j]);
eq(readSh(shPlan,shOp).plan,12);eq(readSh(shPlan,shOp).fact,7);eq(readSh(shPlan,shOp).issues.length,0);
eq(readSh(shPlan,shOp,2).plan,20);eq(readSh(shPlan,shOp,2).fact,5);eq(readSh(shPlan,shOp,2).issues.length,0);
eq(readSh(shPlan,shOp,3).plan,null);eq(readSh(shPlan,shOp,3).fact,null);
const shMovedP=mperm(shPlan,[6,4,2,0,3,1,5]),shMovedO=mperm(shOp,[8,10,9,0,3,2,1,11,12,4,7,5,6]);
for(const i of [1,2]){eq(readSh(shMovedP,shMovedO,i).plan,readSh(shPlan,shOp,i).plan);eq(readSh(shMovedP,shMovedO,i).fact,readSh(shPlan,shOp,i).fact)}
for(const [v,x] of [[0,0],['0',0],['1 234',1234],['',null],['#N/A',null],[null,null],[-1,null],[1.5,null],['20%',null],[NaN,null],[Infinity,null]]){const g=copyMoney(shOp);g[3][5]=v;eq(readSh(shPlan,g).fact,x)}
const shDup=copyMoney(shOp);shDup[1][6]='Факт Итого';eq(readSh(shPlan,shDup).fact,null);
const shMissing=copyMoney(shOp);shMissing[1][5]='Прогноз';eq(readSh(shPlan,shMissing).fact,null);
eq(readSh(shPlan,shOp,1,4).fact,null);eq(readSh(shPlan,shOp,1,4).issues.some(x=>x.includes('бренд')),true);
const shMismatch=copyMoney(shPlan);shMismatch[1][3]=13;eq(readSh(shMismatch,shOp).plan,13);eq(readSh(shMismatch,shOp).issues.some(x=>x.includes('расходятся')),true);
const shNoPlan=copyMoney(shPlan);shNoPlan[1][3]='';eq(readSh(shNoPlan,shOp).plan,null);
eq(c.kpiResultShpd_(shPlan,shOp,shPlan[1],null).fact,null);
const shReport=(p,o,name)=>moneyRows(c.salonResults_({'План':p,kpi:{'Экономические KPI':[],'Операторские таргеты':o}},name))['ШПД'];
eq(shReport(shPlan,shOp,'A').plan,12);eq(shReport(shPlan,shOp,'A').fact,7);eq(shReport(shPlan,shOp,'A').rest,5);
eq(shReport(shPlan,shOp,'B').plan,20);eq(shReport(shPlan,shOp,'B').fact,5);eq(shReport(shPlan,shOp,'B').pct,25);
eq(shReport(shPlan,shOp,'C'),undefined);eq(shReport(shMovedP,shMovedO,'A').fact,7);eq(shReport(shMovedP,shMovedO,'B').fact,5);
eq(shReport(shPlan,shMissing,'A').fact,null);eq(shReport(shPlan,shMissing,'A').pct,null);
// 35.3.3.3b: MTS convergent plan and actual are an exact separate KPI; invalid MF source stays unknown.
const cvPlan=[['ТМ','Бренд','Салон','ЯА','ШПД','ШПД'],['T','МТС','A',12,7,999],['T','МФ','B',12,999,4]];
const cvOp=[['','','','','Конвергент','','','Домашний интернет','','ШПД',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План всего','Факт всего','Прогноз,%','План, шт','Факт','План, шт','Подкл'],[],['T','МТС','A','001',7,3,.8,99,98,88,87],['T','МФ','B','002',98,97,.8,12,0,88,87]];
const readCv=(p,o,i=1,j=i+2)=>c.kpiResultShpd_(p,o,p[i],o[j]);
eq(readCv(cvPlan,cvOp).plan,7);eq(readCv(cvPlan,cvOp).fact,3);eq(readCv(cvPlan,cvOp).label,'Конвергент МТС');eq(readCv(cvPlan,cvOp).issues.length,0);
eq(readCv(cvPlan,cvOp,2).plan,null);eq(readCv(cvPlan,cvOp,2).fact,null);eq(readCv(cvPlan,cvOp,2).issues[0].includes('ЯА'),true);
const cvMovedP=mperm(cvPlan,[5,3,2,0,4,1]),cvMovedO=mperm(cvOp,[9,10,7,8,2,1,0,3,4,6,5]);
eq(readCv(cvMovedP,cvMovedO).plan,7);eq(readCv(cvMovedP,cvMovedO).fact,3);
for(const [v,x] of [[0,0],['',null],['#N/A',null],[null,null],[-1,null],[1.5,null],['20%',null]]){const g=copyMoney(cvOp);g[3][5]=v;eq(readCv(cvPlan,g).fact,x)}
const cvDup=copyMoney(cvOp);cvDup[1][6]='Факт всего';eq(readCv(cvPlan,cvDup).fact,null);
const cvLost=copyMoney(cvOp);cvLost[1][4]='Прогноз';eq(readCv(cvPlan,cvLost).plan,null);eq(readCv(cvPlan,cvLost).fact,3);
eq(readCv(cvPlan,cvOp,1,4).fact,null);eq(readCv(cvPlan,cvOp,1,4).plan,null);
const cvReport=(p,o,name)=>moneyRows(c.salonResults_({'План':p,kpi:{'Экономические KPI':[],'Операторские таргеты':o}},name));
eq(cvReport(cvPlan,cvOp,'A')['Конвергент МТС'].plan,7);eq(cvReport(cvPlan,cvOp,'A')['Конвергент МТС'].fact,3);eq(cvReport(cvPlan,cvOp,'A')['Конвергент МТС'].rest,4);
eq(cvReport(cvPlan,cvOp,'A')['ШПД'],undefined);eq(cvReport(cvPlan,cvOp,'B')['ШПД'],undefined);eq(cvReport(cvMovedP,cvMovedO,'A')['Конвергент МТС'].fact,3);
// 35.3.3.4: Beeline SIM sales in first half are not Gross AS activations.
const fhPlan=[['ТМ','Бренд','Салон','Актив с 1 по 15'],['T','БЛН','A',30],['T','Т2','B',99]];
const fhOp=[['','','','','50% плана сим с 1 по 15','','','','Gross AS 1-15',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План всего','Факт,шт','Факт,%','Прогноз,%','План','Факт'],[],['T','БЛН','A','001',30,14,.46,.8,20,5],['T','Т2','B','002',99,98,.9,.8,97,96]];
const readFh=(p,o,i=1,j=i+2)=>c.kpiResultFirstHalfSim_(p,o,p[i],o[j]);
eq(readFh(fhPlan,fhOp).plan,30);eq(readFh(fhPlan,fhOp).fact,14);eq(readFh(fhPlan,fhOp).issues.length,0);eq(readFh(fhPlan,fhOp,2).plan,null);eq(readFh(fhPlan,fhOp,2).fact,null);
const fhMovedP=mperm(fhPlan,[3,2,0,1]),fhMovedO=mperm(fhOp,[8,9,2,3,0,1,4,7,5,6]);
eq(readFh(fhMovedP,fhMovedO).plan,30);eq(readFh(fhMovedP,fhMovedO).fact,14);
for(const [v,x] of [[0,0],['0',0],['1 234',1234],['',null],['#N/A',null],[null,null],[-1,null],[1.5,null],['20%',null],[NaN,null],[Infinity,null]]){const g=copyMoney(fhOp);g[3][5]=v;eq(readFh(fhPlan,g).fact,x)}
const fhDup=copyMoney(fhOp);fhDup[1][6]='Факт,шт';eq(readFh(fhPlan,fhDup).fact,null);
const fhMissing=copyMoney(fhOp);fhMissing[1][5]='Прогноз';eq(readFh(fhPlan,fhMissing).fact,null);
eq(readFh(fhPlan,fhOp,1,4).fact,null);eq(readFh(fhPlan,fhOp,1,4).issues.some(x=>x.includes('бренд')),true);
const fhMismatch=copyMoney(fhPlan);fhMismatch[1][3]=31;eq(readFh(fhMismatch,fhOp).plan,31);eq(readFh(fhMismatch,fhOp).issues.some(x=>x.includes('расходятся')),true);
const fhNoPlan=copyMoney(fhPlan);fhNoPlan[1][3]='';eq(readFh(fhNoPlan,fhOp).plan,null);eq(c.kpiResultFirstHalfSim_(fhPlan,fhOp,fhPlan[1],null).fact,null);
const fhReport=(p,o,name)=>moneyRows(c.salonResults_({'План':p,kpi:{'Экономические KPI':[],'Операторские таргеты':o}},name));
eq(fhReport(fhPlan,fhOp,'A')['SIM 1–15 Билайн'].plan,30);eq(fhReport(fhPlan,fhOp,'A')['SIM 1–15 Билайн'].fact,14);
eq(fhReport(fhPlan,fhOp,'A')['SIM 1–15 Билайн'].rest,16);eq(Math.abs(fhReport(fhPlan,fhOp,'A')['SIM 1–15 Билайн'].pct-1400/30)<1e-10,true);
eq(fhReport(fhPlan,fhOp,'B')['SIM 1–15 Билайн'],undefined);eq(fhReport(fhMovedP,fhMovedO,'A')['SIM 1–15 Билайн'].fact,14);
eq(fhReport(fhPlan,fhMissing,'A')['SIM 1–15 Билайн'].fact,null);eq(fhReport(fhPlan,fhMissing,'A')['SIM 1–15 Билайн'].pct,null);
// 35.3.3.5: Yandex Adapter units are brand-specific; IFERROR lookup zeros must be verified.
const yaPlan=[['ТМ','Бренд','Салон','ЯА'],['T','Т2','A',2],['T','БЛН','B',3],['T','МФ','C',9],['T','МТС','D',9]];
const yaOp=[['','','','','ЯА','','','ЯА','','','Другое',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План всего','Факт всего','Прогноз,%','План всего','Факт,шт','Факт,%','План всего','Факт,шт'],[],['T','Т2','A','001',2,1,.5,99,88,.8,99,99],['T','БЛН','B','002',99,88,.5,3,0,0,99,99],['T','МФ','C','003',9,9,.5,9,9,.8,99,99],['T','МТС','D','004',9,9,.5,9,9,.8,99,99]];
const yaRaw=[[null,6],['Яндекс Адаптер'],['Код точки','Транзакции'],['A',1],['B',0]];
const readYa=(p=yaPlan,o=yaOp,s=yaRaw,i=1,j=i+2)=>c.kpiResultYa_(p,o,p[i],o[j],s,yaPlan[i][2]);
eq(readYa().plan,2);eq(readYa().fact,1);eq(readYa().issues.length,0);
eq(readYa(yaPlan,yaOp,yaRaw,2).plan,3);eq(readYa(yaPlan,yaOp,yaRaw,2).fact,0);
for(const i of [3,4]){eq(readYa(yaPlan,yaOp,yaRaw,i).plan,null);eq(readYa(yaPlan,yaOp,yaRaw,i).fact,null)}
const yaMovedP=mperm(yaPlan,[3,2,0,1]),yaMovedO=mperm(yaOp,[7,9,8,2,3,0,1,4,6,5,10,11]);
for(const i of [1,2]){eq(readYa(yaMovedP,yaMovedO,yaRaw,i).plan,readYa(yaPlan,yaOp,yaRaw,i).plan);eq(readYa(yaMovedP,yaMovedO,yaRaw,i).fact,readYa(yaPlan,yaOp,yaRaw,i).fact)}
for(const v of ['',null,'#N/A',-1,1.5,'100%',NaN,Infinity]){const g=copyMoney(yaRaw);g[4][1]=v;eq(readYa(yaPlan,yaOp,g,2).fact,null)}
eq(readYa(yaPlan,yaOp,yaRaw.slice(0,3),2).fact,null);
eq(readYa(yaPlan,yaOp,[...yaRaw,['B',0]],2).fact,null);
eq(readYa(yaPlan,yaOp,[...yaRaw.slice(0,4),[],['B',0]],2).fact,null);
const yaWrong=copyMoney(yaRaw);yaWrong[3][1]=2;eq(readYa(yaPlan,yaOp,yaWrong).fact,null);
const yaDup=copyMoney(yaOp);yaDup[0][10]='ЯА';eq(readYa(yaPlan,yaDup,yaRaw,2).fact,null);
const yaLost=copyMoney(yaOp);yaLost[1][5]='Прогноз';eq(readYa(yaPlan,yaLost).fact,null);
eq(readYa(yaPlan,yaOp,yaRaw,1,4).fact,null);
const yaMismatch=copyMoney(yaPlan);yaMismatch[1][3]=4;eq(readYa(yaMismatch).plan,4);eq(readYa(yaMismatch).issues.some(x=>x.includes('расходятся')),true);
const yaNoPlan=copyMoney(yaPlan);yaNoPlan[1][3]='100%';eq(readYa(yaNoPlan).plan,null);eq(readYa(yaNoPlan).fact,1);
const yaReport=(p,o,s,name)=>moneyRows(c.salonResults_({'План':p,kpi:{'Экономические KPI':[],'Операторские таргеты':o,'Т2':s}},name))['ЯА'];
eq(yaReport(yaPlan,yaOp,yaRaw,'A').plan,2);eq(yaReport(yaPlan,yaOp,yaRaw,'A').fact,1);eq(yaReport(yaPlan,yaOp,yaRaw,'A').rest,1);eq(yaReport(yaPlan,yaOp,yaRaw,'A').pct,50);
eq(yaReport(yaMovedP,yaMovedO,yaRaw,'B').fact,0);eq(yaReport(yaPlan,yaOp,[],'B').fact,null);eq(yaReport(yaPlan,yaOp,[],'B').pct,null);eq(yaReport(yaPlan,yaOp,yaRaw,'C'),undefined);
// 35.3.4.1: date follows the data snapshot, not the schedule's current day.
const dateGrid=d=>[[null,d],[],[]],dateCal={year:2026,month:12,dim:31,today:9};
const readCal=(a,b,cal=dateCal,now='09.12.2026',e=true,o=true)=>c.kpiResultCalendar_(dateGrid(a),dateGrid(b),e,o,cal,now);
let dc=readCal('08.12.2026','8.12.2026');
eq(dc.date,'08.12.2026');eq(dc.day,8);eq(dc.dim,31);eq(dc.left,23);eq(dc.issues.length,0);
for(const [a,b] of [['08.12.2026','07.12.2026'],['08.12.2026',''],['',''],['31.02.2026','31.02.2026'],['10.12.2026','10.12.2026']]){
 const r=readCal(a,b);eq(r.date,null);eq(r.day,null);eq(r.left,null);eq(r.issues.length>0,true);
}
eq(readCal('08.12.2026','',dateCal,'09.12.2026',true,false).day,8);
eq(readCal('','08.12.2026',dateCal,'09.12.2026',false,true).day,8);
eq(readCal('08.12.2026','08.12.2026',dateCal,'09.12.2026',false,false).day,null);
const dMismatch=readCal('30.11.2026','30.11.2026');eq(dMismatch.date,'30.11.2026');eq(dMismatch.day,null);eq(dMismatch.dim,null);
eq(readCal('08.12.2026','08.12.2026',{}).left,null);
eq(readCal('08.12.2026','08.12.2026',{...dateCal,today:99}).day,8);
eq(readCal('08.12.2026','08.12.2026',{...dateCal,dim:30}).dim,31);
eq(readCal('08.12.2026','08.12.2026',{...dateCal,dim:30}).issues.length,1);
for(const [year,month,date,dim] of [[2024,2,'29.02.2024',29],[2026,2,'28.02.2026',28],[2026,4,'30.04.2026',30],[2026,12,'31.12.2026',31]]){
 const r=readCal(date,date,{year,month,dim,today:99},'01.01.2027');eq(r.dim,dim);eq(r.day,dim);eq(r.left,0);
}
eq(readCal('01.12.2026','01.12.2026').left,30);
eq(c.kpiResultCalendar_([['08.12.2026','07.12.2026']],dateGrid('08.12.2026'),true,true,dateCal,'09.12.2026').day,null);
eq(c.kpiResultCalendar_([['other','08.12.2026']],dateGrid('08.12.2026'),true,true,dateCal,'09.12.2026').day,8);
c.readSchedule_=()=>({cal:dateCal});c.Utilities={formatDate:()=> '09.12.2026'};
const calendarReport=(eDate,oDate)=>c.salonResults_({'План':moneyPlan,kpi:{'Экономические KPI':[[eDate],...moneyEco],'Операторские таргеты':[[oDate],...reportOp]}},'A');
const dated=calendarReport('08.12.2026','08.12.2026'),datedRow=moneyRows(dated)['Телефоны руб'];
eq(dated.found,true);eq(dated.date,'08.12.2026');eq(dated.daysPassed,8);eq(dated.daysTotal,31);eq(datedRow.perDay,20/23);eq(datedRow.prog,null);
const undated=calendarReport('08.12.2026','07.12.2026'),undatedRow=moneyRows(undated)['Телефоны руб'];
eq(undated.date,null);eq(undated.daysPassed,null);eq(undatedRow.perDay,null);eq(undatedRow.prog,null);eq(undatedRow.pct,80);eq(undatedRow.rest,20);
// 35.3.4.2: zero target is valid, confirmed fact means 100%.
for(const [p,f,pct,rest] of [
 [100,80,80,20],[100,120,120,-20],[100,0,0,100],[100,-20,-20,120],
 [0,10,100,-10],[0,0,100,0],[0,-5,100,5],[0,null,null,null],
 [-100,20,null,null],[-100,-20,null,null],
 [null,10,null,null],[100,null,null,null],[undefined,0,null,null],
 ['100',80,null,null],[100,'80',null,null],[NaN,1,null,null],[1,Infinity,null,null],
 [Infinity,1,null,null],[Number.MAX_VALUE,-Number.MAX_VALUE,-100,null],
 [Number.MIN_VALUE,1,null,-1],[0.5,0.25,50,0.25]
]){
 const r=c.kpiResultProgress_(p,f);eq(r.pct,pct);eq(r.rest,rest);
}
const isProgress=c.kpiResultProgress_(12,8,40);eq(Math.abs(isProgress.pct-100*8/12)<1e-10,true);eq(isProgress.rest,40);
eq(c.kpiResultProgress_(12,15,-30).rest,-30);
eq(c.kpiResultProgress_(12,8,null).rest,null);
eq(c.kpiResultProgress_(12,8,NaN).rest,null);
eq(c.kpiResultProgress_(null,8,40).rest,null);
eq(c.kpiResultProgress_(0,8,-80).pct,100);
const progressPlan=copyMoney(moneyPlan),progressEco=copyMoney(moneyEco);
const phonePlanIndex=progressPlan[1].indexOf('Телефоны');
const phoneFactIndex=progressEco[1].findIndex((v,i)=>v==='Факт, руб'&&progressEco[0].slice(0,i+1).reverse().find(Boolean)==='Тел, руб');
eq(phonePlanIndex>=0,true);eq(phoneFactIndex>=0,true);
progressPlan[2][phonePlanIndex]=0;progressEco[3][phoneFactIndex]=10;
const progressReport=()=>c.salonResults_({'План':progressPlan,kpi:{'Экономические KPI':[['08.12.2026'],...progressEco],'Операторские таргеты':[['08.12.2026'],...reportOp]}},'A');
let prRow=moneyRows(progressReport())['Телефоны руб'];
eq(prRow.plan,0);eq(prRow.fact,10);eq(prRow.pct,100);eq(prRow.rest,-10);eq(prRow.prog,100);
progressEco[3][phoneFactIndex]=0;prRow=moneyRows(progressReport())['Телефоны руб'];eq(prRow.pct,100);eq(prRow.rest,0);eq(prRow.prog,100);
progressEco[3][phoneFactIndex]='';prRow=moneyRows(progressReport())['Телефоны руб'];eq(prRow.pct,null);eq(prRow.rest,null);eq(prRow.prog,null);
progressPlan[2][phonePlanIndex]=100;progressEco[3][phoneFactIndex]=-20;
prRow=moneyRows(progressReport())['Телефоны руб'];
eq(prRow.fact,-20);eq(prRow.pct,-20);eq(prRow.rest,120);
progressPlan[2][phonePlanIndex]=-100;
const invalidPlanReport=progressReport();
prRow=moneyRows(invalidPlanReport)['Телефоны руб'];
eq(prRow.plan,-100);eq(prRow.fact,-20);eq(prRow.pct,null);eq(prRow.rest,null);eq(prRow.perDay,null);eq(prRow.prog,null);
eq(invalidPlanReport.schemaIssues.some(s=>s.includes('отрицательный план')),true);
// 35.3.4.3a: fixed period projections, independent of monthly horizon.
const fc=(id,p,pct,day,dim=31)=>c.kpiResultForecast_(id,p,pct,{day,dim},null,day/dim);
for(const [id,p,pct,day,expected] of [
 ['sim1',100,30,1,300],['sim1',100,30,5,60],['sim1',100,30,8,37.5],
 ['sim1',100,120,10,120],['sim1',100,120,11,120],['sim1',100,120,31,120],
 ['sim2',100,30,1,null],['sim2',100,30,8,null],['sim2',100,30,10,null],
 ['sim2',100,30,11,300],['sim2',100,30,15,60],['sim2',100,30,20,30],['sim2',100,120,31,120],
 ['act',100,40,8,75],['act',100,40,15,40],['act',100,40,16,40],
 ['act',100,0,31,0],['sim2',0,100,8,100],['sim1',0,100,8,100],
 ['sim1',0,null,8,null],['sim1',100,null,8,null],['sim1',null,10,8,null],
 ['sim1',100,30,null,null],['sim1',100,30,0,null],['sim1',100,30,32,null],
 ['sim1',-1,30,8,null],['sim1',100,Infinity,8,null],
 ['insShare',100,30,8,null],['attach',100,30,8,null],
 ['phones',100,30,8,116.25],['phones',100,-20,8,-77.5],
 ['phones',0,100,8,100],['phones',100,100,31,100]
])eq(fc(id,p,pct,day),expected);
for(const dim of [28,29,30,31]){
 eq(fc('sim1',100,30,8,dim),37.5);eq(fc('sim2',100,30,15,dim),60);
 eq(fc('act',100,40,8,dim),75);eq(fc('phones',100,100,dim,dim),100);
}
eq(fc('sim1',100,30,8,27),null);
eq(fc('sim1',100,30,8,32),null);
eq(c.kpiResultForecast_('sim1',100,30,null),null);
const periodReport=(p,o,date)=>c.salonResults_({'План':p,kpi:{'Экономические KPI':[],'Операторские таргеты':[[date],...o]}},'A');
c.Utilities={formatDate:()=> '01.01.2027'};
for(const [date,first,second] of [['08.12.2026',100*20/30/8*10,null],['10.12.2026',100*20/30,null],['15.12.2026',100*20/30,50],['20.12.2026',100*20/30,25],['31.12.2026',100*20/30,25]]){
 const q=moneyRows(periodReport(simPlan,simOp,date));
 eq(Math.abs(q['Сим декада 1'].prog-first)<1e-10,true);
 eq(q['Сим декада 2'].prog,second);
}
for(const [date,expected] of [['08.12.2026',100*14/30/8*15],['15.12.2026',100*14/30],['31.12.2026',100*14/30]]){
 const r=moneyRows(periodReport(fhPlan,fhOp,date))['SIM 1–15 Билайн'];
 eq(Math.abs(r.prog-expected)<1e-10,true);
}
const waivedPeriod=copyMoney(simPlan);waivedPeriod[1][5]=0;
eq(moneyRows(periodReport(waivedPeriod,simOp,'08.12.2026'))['Сим декада 2'].prog,100);
// 35.3.4.3b: monthly SIM uses only a verified curve of its own month.
const seasonCurve=(year,month,weights,serial=false)=>{
 let sum=0;return [['Дата','Сим',''],...weights.map((w,i)=>{
 sum+=w;const d=i+1,dt=serial?(Date.UTC(year,month-1,d)-Date.UTC(1899,11,30))/86400000:String(d).padStart(2,'0')+'.'+String(month).padStart(2,'0')+'.'+year;return [dt,w,sum];
 })];
};
const seasonCal=(date,dim)=>({date,day:Number(date.slice(0,2)),dim});
const decemberWeights=[.027,.028,.029,.029,.027,.026,.027,.028,.029,.031,.032,.031,.029,.03,.032,.032,.031,.034,.031,.031,.031,.03,.033,.035,.038,.042,.039,.038,.04,.046,.034];
const decCurve=seasonCurve(2026,12,decemberWeights,true),decCal=seasonCal('08.12.2026',31);
const factor=(g,cal=decCal)=>c.kpiResultSimSeason_(g,cal);
eq(Math.abs(factor(decCurve)-.221)<1e-10,true);
eq(Math.abs(factor(seasonCurve(2026,12,decemberWeights))-.221)<1e-10,true);
eq(factor(decCurve,seasonCal('31.12.2026',31)),1);
eq(Math.abs(factor(decCurve,seasonCal('01.12.2026',31))-.027)<1e-10,true);
eq(factor([decCurve[0],...decCurve.slice(1).reverse()]),factor(decCurve));
eq(factor([...decCurve,['','','']]),factor(decCurve));
eq(factor(decCurve,seasonCal('08.11.2026',30)),null);
eq(factor(decCurve,seasonCal('08.12.2025',31)),null);
eq(factor(decCurve,{...decCal,day:9}),null);
eq(factor(decCurve,{...decCal,dim:30}),null);
eq(factor(decCurve,{...decCal,date:'31.02.2026'}),null);
eq(factor([]),null);eq(factor(decCurve.slice(0,-1)),null);
eq(factor([...decCurve,decCurve[8]]),null);
for(const [i,col,val] of [[0,0,'День'],[0,1,'Трафик'],[0,2,'Другая доля'],[8,0,'08.12'],[8,0,46364.5],[8,0,46363],[8,1,-.01],[8,1,'2,8%'],[8,1,null],[8,2,.5],[8,2,null],[31,2,.99]]){
 const q=copyMoney(decCurve);q[i][col]=val;eq(factor(q),null);
}
const lowTotal=seasonCurve(2026,12,Array(31).fill(.01));eq(factor(lowTotal),null);
for(const [y,m,dim] of [[2024,2,29],[2026,2,28],[2026,4,30],[2027,1,31]]){
 const q=seasonCurve(y,m,Array(dim).fill(1/dim));
 const day='08.'+String(m).padStart(2,'0')+'.'+y;
 eq(Math.abs(factor(q,seasonCal(day,dim))-8/dim)<1e-10,true);
}
const zeroFirst=seasonCurve(2026,12,[0,...Array(30).fill(1/30)]);
eq(factor(zeroFirst,seasonCal('01.12.2026',31)),null);
eq(Math.abs(factor(zeroFirst)-7/30)<1e-10,true);
const sf=(p,pct,day,share)=>c.kpiResultForecast_('simT',p,pct,{day,dim:31},share);
eq(Math.abs(sf(100,35,8,.221)-35/.221)<1e-10,true);
eq(sf(100,35,8,null),null);eq(sf(100,35,8,0),null);eq(sf(100,35,8,1.1),null);
eq(sf(100,35,31,null),35);eq(sf(0,100,8,null),100);eq(sf(0,null,8,.221),null);
const seasonReport=(curve,date='08.12.2026',p=simPlan)=>c.salonResults_({'План':p,kpi:{'Экономические KPI':[],'Операторские таргеты':[[date],...simOp],'План по трафику и конверсии':curve}},'A');
let seasonRes=seasonReport(decCurve),seasonRow=moneyRows(seasonRes)['Сим итого'];
eq(seasonRow.fact,35);eq(seasonRow.plan,100);eq(seasonRow.pct,35);eq(Math.abs(seasonRow.prog-35/.221)<1e-10,true);
seasonRes=seasonReport([]);seasonRow=moneyRows(seasonRes)['Сим итого'];eq(seasonRow.prog,null);eq(seasonRow.fact,35);eq(seasonRow.rest,65);eq(seasonRes.schemaIssues.some(s=>s.includes('сезонность месяца')),true);
eq(moneyRows(seasonReport([],'31.12.2026'))['Сим итого'].prog,35);
const zeroMonthly=copyMoney(simPlan);zeroMonthly[1][3]=0;eq(moneyRows(seasonReport([],'08.12.2026',zeroMonthly))['Сим итого'].prog,100);
// Exercise bounded reader and shifted/duplicate header handling without Apps Script.
c.TTL_=60;c.cached_=(key,ttl,fn)=>fn();c.sheetByName_=(book,name)=>book.sheet;
const readerCalls=[],wideHeader=['Дата','%','Дата','Сим','', 'Другое'];
const mockSheet={getLastColumn:()=>wideHeader.length,getLastRow:()=>993,getRange:(r,col,n,w)=>{
 readerCalls.push([r,col,n,w]);return {getValues:()=>n===1?[wideHeader]:decCurve.map(x=>x.slice())};
}};
const seasonBook={getId:()=> 'test',getSpreadsheetTimeZone:()=> 'Europe/Moscow',sheet:mockSheet};
eq(originalSimSeasonReader(seasonBook).length,32);eq(readerCalls[1].join(','),'1,3,33,3');
wideHeader.push('Дата','Сим','');eq(originalSimSeasonReader(seasonBook).length,0);
eq(originalSimSeasonReader(null).length,0);
// 35.3.4.3c: independent source dates; no fallback to general cutoff.
const opCal={date:'08.12.2026',day:8,dim:31,left:23};
for(const [v,expected] of [[6,6],['6',6],['06.12.2026',6],[8,8],[9,null],[30,null],[0,null],[-1,null],[6.5,null],['6.12',null],['06.11.2026',null],['06.12.2025',null],[null,null],['',null],['#N/A',null],[true,null],[Infinity,null]])eq(c.kpiOperatorDateDay_(v,opCal),expected);
eq(c.kpiOperatorDateDay_(6,{...opCal,day:7}),null);
eq(c.kpiOperatorDateDay_(6,{...opCal,dim:30}),null);
const opHeaderT2=[[null,6,null,null,6,null,null,null,null,8],['Яндекс Адаптер',null,'Подключения РТК',null,null,'Подключения ДИ',null,'MNP по ТТ',null,null],['Код точки','Транзакции','Код точки',null,'Транзакции','Код точки','Транзакции','Код ТТ','Портации Факт','Заявки Факт']];
const opHeaderBln=[[null,null,null,null,null,6],['заявки','Перенос номера',null,'факт','Перенос номера',null],['Код ТТ (формула)','Код точки продаж','Кол-во портаций','Код ТТ (формула)','Код точки продаж','Кол-во портаций']];
const opHeaderMf=[[null,30],['МНП ФАКТ','SUM']];
const dateHeads={t2:opHeaderT2,bln:opHeaderBln,mf:opHeaderMf};
const mnpDated=[Array(9).fill(null),Array(9).fill(null),[],...copyMoney(mnOp)];
mnpDated[0][8]=8;mnpDated[0][0]='08.12.2026';
const srcCal=(id,brand,g,heads=dateHeads,fact=7)=>c.kpiResultOperatorCalendar_(id,brand,g,g[g.length-1],heads,opCal,fact);
eq(srcCal('mnp','блн',mnpDated).day,6);eq(srcCal('mnp','блн',mnpDated).date,'06.12.2026');eq(srcCal('mnp','блн',mnpDated).left,25);
eq(srcCal('mnp','блн',mnpDated,{}),null);
const badBln=copyMoney(opHeaderBln);badBln[0][5]=9;eq(srcCal('mnp','блн',mnpDated,{bln:badBln}),null);
const dupBln=opHeaderBln.map(r=>[...r,...r]);eq(srcCal('mnp','блн',mnpDated,{bln:dupBln}),null);
const t2Mnp=copyMoney(mnpDated);t2Mnp[t2Mnp.length-1][1]='Т2';
eq(srcCal('mnp','т2',t2Mnp).day,8);
const mismatchMnp=copyMoney(t2Mnp);mismatchMnp[0][8]=7;eq(srcCal('mnp','т2',mismatchMnp),null);
eq(srcCal('mnp','блн',t2Mnp),null);
const mfMnp=copyMoney(mnpDated);mfMnp[mfMnp.length-1][1]='МФ';eq(srcCal('mnp','мф',mfMnp),null);
eq(srcCal('mnp','мф',mfMnp,{mf:[[null,6],opHeaderMf[1]]}).day,6);
const mtsMnp=copyMoney(mnpDated);mtsMnp[mtsMnp.length-1][1]='МТС';eq(srcCal('mnp','мтс',mtsMnp),null);
const datedYa=[['08.12.2026'],[],[],...copyMoney(yaOp)];const yaA=datedYa[6];
eq(c.kpiResultOperatorCalendar_('ya','т2',datedYa,yaA,dateHeads,opCal,1).day,6);
eq(c.kpiResultOperatorCalendar_('ya','т2',datedYa,yaA,dateHeads,opCal,null),null);
const diGrid=[['08.12.2026'],[null,null,null,null,null,null,null,null,6],[],['','','','','ДИ+РТК Т2','','','','РТК подкл'],['ТМ','Бренд','Наименование ТТ','Код ТТ','План всего','Алладин','РТК','Факт Итого','Прогноз,%'],[],['T','Т2','A','001',20,0,6,6,0.5]];
eq(srcCal('shpd','т2',diGrid,dateHeads,6).day,6);
const diPositive=copyMoney(diGrid);diPositive[6][5]=1;diPositive[6][7]=7;
eq(srcCal('shpd','т2',diPositive,dateHeads,7),null);
const diDated=copyMoney(opHeaderT2);diDated[0][6]=6;eq(srcCal('shpd','т2',diPositive,{t2:diDated},7).day,6);
eq(srcCal('shpd','т2',diGrid,dateHeads,7),null);
const diBad=copyMoney(diGrid);diBad[1][8]=7;eq(srcCal('shpd','т2',diBad,dateHeads,6),null);
const diBlank=copyMoney(diGrid);diBlank[6][5]='';eq(srcCal('shpd','т2',diBlank,dateHeads,6).day,6);
const shpdGrid=[['08.12.2026'],[],[],['','','','','ШПД','',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План, шт','Подкл','Прогноз, %'],[],['T','БЛН','B','002',20,5,0.5]];
eq(srcCal('shpd','блн',shpdGrid,dateHeads,5),null);shpdGrid[1][6]=6;eq(srcCal('shpd','блн',shpdGrid,dateHeads,5).day,6);
const convGrid=[['08.12.2026'],[],[],...copyMoney(cvOp)];const convRow=convGrid[6];
eq(c.kpiResultOperatorCalendar_('shpd','мтс',convGrid,convRow,dateHeads,opCal,3),null);
convGrid[1][6]=7;eq(c.kpiResultOperatorCalendar_('shpd','мтс',convGrid,convRow,dateHeads,opCal,3).day,7);
// End-to-end MNP and YA report path: retain fact and pct when date absent.
const dateReport=(p,o,heads,ya=[],name='A')=>c.salonResults_({'План':p,kpi:{'Экономические KPI':[],'Операторские таргеты':o,'Т2':ya,operatorHeaders:heads}},name);
let mnpRes=dateReport(mnPlan,mnpDated,dateHeads),mnpRow=moneyRows(mnpRes)['МНП'];
eq(mnpRes.found,true);eq(mnpRow.fact,7);eq(mnpRow.factDate,'06.12.2026');eq(Math.abs(mnpRow.prog-7/12*100/6*31)<1e-10,true);eq(mnpRow.perDay,1);
mnpRes=dateReport(mnPlan,mnpDated,{});mnpRow=moneyRows(mnpRes)['МНП'];
eq(mnpRow.fact,7);eq(mnpRow.factDate,null);eq(mnpRow.prog,null);eq(mnpRow.perDay,null);eq(mnpRow.rest,5);eq(mnpRes.schemaIssues.some(s=>s.includes('Дата факта не подтверждена: МНП')),true);
const zeroMnp=copyMoney(mnPlan);zeroMnp[1][3]=0;eq(moneyRows(dateReport(zeroMnp,mnpDated,{}))['МНП'].prog,100);
const yaDateRow=moneyRows(dateReport(yaPlan,datedYa,dateHeads,yaRaw))['ЯА'];
eq(yaDateRow.factDate,'06.12.2026');eq(Math.abs(yaDateRow.prog-50/6*31)<1e-10,true);
eq(moneyRows(dateReport(yaPlan,datedYa,{},yaRaw))['ЯА'].prog,null);
const primaryReadCalls=[];c.sheetByName_=(book,name)=>({getLastRow:()=>1000,getLastColumn:()=>25,getRange:(r,col,n,w)=>{primaryReadCalls.push([name,r,col,n,w]);return {getValues:()=>name==='Т2'?opHeaderT2:name==='Билайн'?opHeaderBln:opHeaderMf};}});
const primaryBook={getId:()=> 'date-test',getSpreadsheetTimeZone:()=> 'Europe/Moscow'};
eq(originalOperatorDateReader(primaryBook).t2.length,3);eq(primaryReadCalls.map(x=>x.slice(1).join(',')).join('|'),'1,1,3,25|1,1,3,25|19,1,2,25');
// 35.3.4.3g: use source monetary seasonality and independent economic dates.
const cashWeights=[.025,.019,.02,.02,.028,.023,.022,.02,.021,.021,.024,.031,.031,.026,.026,.027,.022,.031,.036,.032,.026,.024,.033,.034,.037,.054,.056,.04,.05,.07,.069];
const cashCurve=(year,month,weights,serial=false)=>{
 let sum=0;return [['Дата','','','Дата','%'],...weights.map((w,i)=>{
 sum+=w;const d=i+1,dt=serial?(Date.UTC(year,month-1,d)-Date.UTC(1899,11,30))/86400000:String(d).padStart(2,'0')+'.'+String(month).padStart(2,'0')+'.'+year;return [d,sum,'',dt,w];
 })];
};
const cashDec=cashCurve(2026,12,cashWeights,true),cashCal={date:'08.12.2026',day:8,dim:31,left:23};
const cashFactor=(g,cal=cashCal)=>c.kpiResultMoneySeason_(g,cal);
eq(Math.abs(cashFactor(cashDec)-.177)<1e-10,true);
eq(Math.abs(cashFactor(cashCurve(2026,12,cashWeights))-.177)<1e-10,true);
eq(cashFactor(cashDec,{...cashCal,date:'31.12.2026',day:31}),1);
eq(cashFactor(cashDec.slice(0,-1)),null);eq(cashFactor([...cashDec,cashDec[3]]),null);
eq(cashFactor(cashDec,{...cashCal,date:'08.11.2026',dim:30}),null);
for(const [i,col,val] of [[0,0,'День'],[0,4,'Сим'],[8,0,9],[8,1,.5],[8,3,'08.12'],[8,4,-.01],[8,4,null]]){
 const q=copyMoney(cashDec);q[i][col]=val;eq(cashFactor(q),null);
}
eq(cashFactor(cashCurve(2026,12,Array(31).fill(.03))),null);
for(const [y,m,dim] of [[2024,2,29],[2026,2,28],[2026,4,30],[2027,1,31]]){
 const q=cashCurve(y,m,Array(dim).fill(1/dim)),date='08.'+String(m).padStart(2,'0')+'.'+y;
 eq(Math.abs(cashFactor(q,{date,day:8,dim})-8/dim)<1e-10,true);
}
for(const id of ['phones','acc','serv','accserv','credRev']){
 eq(Math.abs(c.kpiResultForecast_(id,100,30,cashCal,null,.177)-30/.177)<1e-10,true);
 eq(c.kpiResultForecast_(id,100,30,cashCal,null,null),null);
 eq(c.kpiResultForecast_(id,0,100,cashCal,null,null),100);
 eq(c.kpiResultForecast_(id,100,30,{day:31,dim:31},null,null),30);
}
eq(c.kpiResultForecast_('combo',100,30,cashCal,null,.177),116.25);
eq(c.kpiResultForecast_('sellout',100,30,cashCal,null,.177),116.25);
eq(c.kpiResultForecast_('insShare',100,30,cashCal,null,.177),null);
const datesMixed=[[],['08.12.2026','На дату:','26.12.2000','На дату:','08.12.2026'],['08.12.2026']];
eq(c.kpiResultGeneralDate_(datesMixed),'08.12.2026');
eq(c.kpiResultGeneralDate_([['08.12.2026','07.12.2026']]),null);
eq(c.kpiResultGeneralDate_([['На дату:','08.12.2026']]),null);
eq(c.kpiResultCalendar_(datesMixed,[['08.12.2026']],true,true,dateCal,'09.12.2026').day,8);
const cashReport=c.salonResults_({'План':moneyPlan,kpi:{'Экономические KPI':[['08.12.2026'],...moneyEco],'Операторские таргеты':[['08.12.2026'],...reportOp],moneySeason:cashDec}},'A');
eq(Math.abs(moneyRows(cashReport)['Телефоны руб'].prog-80/.177)<1e-10,true);
const appDateGrid=[['08.12.2026'],[null,null,null,null,null,null,null,'На дату:','26.12.2000','На дату:','08.12.2026'],[],['','','','','Кредиты','','','','','Sell_Out',''],['ТМ','Бренд','Наименование ТТ','Код','План заявок','Факт заявок','Прогн,%','Выпол-е,%','Прогн,%','Выполнение','Остаток'],[],['T','БЛН','A','001',20,8,.4,.4,.5,.5,12]];
// Duplicate forecast leaves after the application fact are ambiguous.
eq(c.kpiResultEconomicCalendar_('credApp',appDateGrid,cashCal),null);
const fixedAppGrid=copyMoney(appDateGrid);fixedAppGrid[4][6]='Факт,%';
eq(c.kpiResultEconomicCalendar_('credApp',fixedAppGrid,cashCal),null);
fixedAppGrid[1][8]='06.12.2026';
eq(c.kpiResultEconomicCalendar_('credApp',fixedAppGrid,cashCal).day,6);
eq(c.kpiResultEconomicCalendar_('sellout',fixedAppGrid,cashCal).day,8);
fixedAppGrid[1][10]='09.12.2026';
eq(c.kpiResultEconomicCalendar_('sellout',fixedAppGrid,cashCal),null);
// 35.3.4.4: daily requirement uses the real deadline, not the monthly denominator.
const need=(id,p,r,day,dim=31)=>c.kpiResultDailyNeed_(id,p,r,{day,dim});
for(const [id,p,r,day,expected] of [
 ['sim1',50,21,8,11],['sim1',50,1,8,1],['sim1',50,21,9,21],
 ['sim1',50,21,10,null],['sim1',50,0,10,0],['sim1',50,-5,11,0],
 ['sim2',50,21,1,3],['sim2',50,21,8,3],['sim2',50,21,10,3],
 ['sim2',50,21,11,3],['sim2',50,21,15,5],['sim2',50,21,19,21],
 ['sim2',50,21,20,null],['sim2',50,0,21,0],
 ['act',50,21,8,3],['act',50,21,14,21],['act',50,21,15,null],
 ['simT',100,1,8,1],['sellout',10,1,8,1],['combo',10,2,8,1],
 ['mnp',10,5,6,1],['shpd',10,3,6,1],['ya',10,1,6,1],
 ['credApp',10,1,8,1],['phones',100,20,8,20/23],
 ['phones',100,120,8,120/23],['phones',100,-20,8,0],
 ['phones',100,20,31,null],['phones',100,0,31,0],
 ['phones',0,20,8,0],['phones',0,-20,8,0],['sim2',0,1,31,0],
 ['insShare',12,40,8,null],['attach',2,1,8,null],
 ['bp',10,1,8,null],['packages',10,1,8,null],
 ['phones',null,20,8,null],['phones',100,null,8,null],['phones',-1,20,8,null],
 ['phones',100,Infinity,8,null],['phones',100,20,0,null],['phones',100,20,32,null]
])eq(need(id,p,r,day),expected);
for(const dim of [28,29,30,31]){
 eq(need('sim1',100,21,8,dim),11);
 eq(need('sim2',100,21,8,dim),3);
 eq(need('act',100,21,8,dim),3);
 eq(need('phones',100,20,dim-1,dim),20);
 eq(need('phones',100,20,dim,dim),null);
}
eq(c.kpiResultDailyNeed_('sim1',100,10,null),null);
eq(need('sim1',100,10,8,27),null);
eq(need('sim1',100,10,8,32),null);
c.Utilities={formatDate:()=> '01.01.2027'};
for(const [date,first,second,monthly] of [
 ['08.12.2026',5,3,3],['10.12.2026',null,3,4],['15.12.2026',null,6,5],
 ['20.12.2026',null,null,6],['31.12.2026',null,null,null]
]){
 const r=moneyRows(periodReport(simPlan,simOp,date));
 eq(r['Сим декада 1'].perDay,first);eq(r['Сим декада 2'].perDay,second);eq(r['Сим итого'].perDay,monthly);
 eq(r['Сим декада 1'].rest,10);eq(r['Сим декада 2'].rest,30);
}
eq(moneyRows(periodReport(fhPlan,fhOp,'08.12.2026'))['SIM 1–15 Билайн'].perDay,3);
eq(moneyRows(periodReport(fhPlan,fhOp,'15.12.2026'))['SIM 1–15 Билайн'].perDay,null);
eq(moneyRows(periodReport(waivedPeriod,simOp,'08.12.2026'))['Сим декада 2'].perDay,0);
const donePlan=copyMoney(simPlan);donePlan[1][4]=10;
let doneRow=moneyRows(periodReport(donePlan,simOp,'08.12.2026'))['Сим декада 1'];
eq(doneRow.rest,-10);eq(doneRow.perDay,0);
eq(moneyRows(dateReport(mnPlan,mnpDated,dateHeads))['МНП'].perDay,1);
eq(moneyRows(dateReport(mnPlan,mnpDated,{}))['МНП'].perDay,null);
eq(moneyRows(dateReport(zeroMnp,mnpDated,{}))['МНП'].perDay,0);
// RUT-1a: source-confirmed fixed rates, grade boundaries and sales limits.
vm.runInContext(src.slice(src.indexOf('function rutGradeKey_('),src.indexOf('function kpiGrades_(')),c);
const rpay=(x={})=>c.rutBasePay_({grade:'3',category:'Стандарт',hours:80,normHours:160,salesGross:10000,...x});
for(const [g,f] of [['3',25000],['2',28000],['1',31000],['Ф',34000],['Ф+',37000],['Флагман +',37000],['Грейд 1',31000],['2 грейд',28000]]){
 const q=rpay({grade:g});eq(q.fixed,f);eq(q.salary,f/2);
}
for(const [category,cap] of [['Стандарт',9000],['Дота1',12000],['Дота 1',12000],['Дота2',15000],['Дота 2',15000]]){
 const q=rpay({category,salesGross:20000});eq(q.cap,cap);eq(q.sales,cap);eq(q.subtotalBeforeModifiers,12500+cap);
}
for(const [turnover,reserve,g] of [[1199999,false,'3'],[1200000,false,'2'],[1799999,false,'2'],[1800000,false,'1'],[3399999,false,'1'],[3400000,false,'Ф'],[3999999,true,'Ф'],[4000000,false,'Ф'],[4000000,true,'Ф+'],[4000000,null,null],[3999999,null,'Ф']]){
 const q=c.rutQuarterGrade_(0,turnover,reserve);eq(q.points,turnover);eq(q.grade,g);
}
eq(c.rutQuarterGrade_(200,200000,true).grade,'2');
eq(c.rutQuarterGrade_(200,200000,true).points,1200000);
eq(c.rutQuarterGrade_(null,200000,true),null);
eq(c.rutQuarterGrade_(-1,200000,true),null);
eq(c.rutQuarterGrade_(1.5,200000,true),null);
eq(c.rutQuarterGrade_(100,null,true),null);
eq(c.rutQuarterGrade_(100,Infinity,true),null);
eq(rpay({hours:0}).salary,0);
eq(rpay({hours:160}).salary,25000);
eq(rpay({hours:80,normHours:168}).salary,25000*80/168);
eq(rpay({hours:80,normHours:176}).salary,25000*80/176);
eq(rpay({hours:null}).salary,null);
eq(rpay({hours:-1}).salary,null);
eq(rpay({hours:'80'}).salary,null);
eq(rpay({normHours:null}).salary,null);
eq(rpay({normHours:0}).salary,null);
eq(rpay({normHours:-1}).salary,null);
eq(rpay({grade:'4'}).salary,null);
eq(rpay({grade:'1 неизвестно'}).salary,null);
eq(rpay({grade:null}).salary,null);
eq(rpay({category:null}).sales,null);
eq(rpay({category:'Дота 3'}).sales,null);
eq(rpay({salesGross:0}).sales,0);
eq(rpay({salesGross:5000}).sales,5000);
eq(rpay({salesGross:9000}).sales,9000);
eq(rpay({salesGross:-40}).sales,null);
eq(rpay({salesGross:null}).sales,null);
eq(rpay({salesGross:'5000'}).sales,null);
eq(rpay({salesGross:Infinity}).sales,null);
eq(rpay({normHours:null}).subtotalBeforeModifiers,null);
eq(rpay({category:null}).subtotalBeforeModifiers,null);
eq(rpay({category:null}).salary,12500);
eq(rpay({normHours:null}).sales,9000);
eq(rpay().issues.length,0);
eq(c.rutBasePay_({}).subtotalBeforeModifiers,null);
// RUT-2: separate credit applications, credit share, attachment and combo units.
vm.runInContext(src.slice(src.indexOf('function rutEcoBoundary_('),src.indexOf('function kpiGrades_(')),c);
const rmetric=(plan,fact)=>({plan,fact});
const reInput={grade:'3',phonesNet:rmetric(1000,1000),creditApps:rmetric(10,10),accessories:rmetric(200,200),services:rmetric(300,300),insuranceShare:rmetric(.1,.1),creditShare:rmetric(.2,.2),attachment:3,combo:rmetric(10,10)};
const re=(x={})=>c.rutEconomy_({...reInput,...x});
const erow=(r,id)=>r.rows.find(x=>x.id===id);
const approx=(a,b)=>eq(Math.abs(a-b)<1e-8,true);
for(const [g,b] of [['3',18000],['2',21500],['1',24500],['Ф',27500],['Ф+',31500]]){
 const q=re({grade:g});eq(q.budget,b);eq(q.earnedBeforeModifiers,b);eq(q.complete,true);eq(q.rows.length,5);eq(q.issues.length,0);
}
for(const [pct,v] of [[-5,0],[0,0],[74.99,0],[75,.75],[84.9,.75],[84.99,.75],[85,.85],[99,.99],[119.99,1.1999],[120,1.2],[150,1.2],[null,null],[NaN,null],[Infinity,null],['100',null]])eq(c.rutEcoEfficiency_(pct),v);
for(const [pct,v] of [[0,.8],[99.99,.8],[100,1],[109.99,1],[110,1.1],[200,1.1],[null,null],[NaN,null],['100',null]])eq(c.rutEcoCreditFactor_(pct),v);
for(const [v,k] of [[0,.8],[2.29,.8],[2.299,.8],[2.3,1],[3.59,1],[3.599,1],[3.6,1.1],[5,1.1],[-1,null],[null,null],['3',null],[Infinity,null]])eq(c.rutEcoAttachFactor_(v),k);
eq(c.rutEcoCreditFactor_(.22/.2*100),1.1);
eq(c.rutEcoEfficiency_(.085/.1*100),.85);
eq(c.rutEcoEfficiency_(.075/.1*100),.75);
eq(c.rutEcoEfficiency_(.12/.1*100),1.2);
eq(c.rutEcoAttachFactor_(3.6-Number.EPSILON*2),1.1);
const rq=re({creditShare:rmetric(.2,.1),attachment:2.29});
eq(erow(rq,'phones').earned,2400);eq(erow(rq,'creditApps').earned,2000);
eq(erow(rq,'accserv').earned,5600);eq(erow(rq,'insuranceShare').earned,2800);
eq(erow(rq,'combo').earned,2000);eq(rq.earnedBeforeModifiers,14800);
const high=re({creditShare:rmetric(.2,.24),attachment:3.6,phonesNet:rmetric(1000,1500),creditApps:rmetric(10,15),accessories:rmetric(200,300),services:rmetric(300,450),insuranceShare:rmetric(.1,.15),combo:rmetric(10,15)});
approx(erow(high,'phones').earned,3960);approx(erow(high,'creditApps').earned,3300);
approx(erow(high,'accserv').earned,9240);approx(erow(high,'insuranceShare').earned,4620);
eq(erow(high,'combo').earned,2000);approx(high.earnedBeforeModifiers,23120);
for(const [p,f,v] of [[10,9,0],[0,0,2000],[0,2,2000],[0,null,null],[10,1.5,null],[10,-1,null],[null,0,null]])eq(erow(re({combo:rmetric(p,f)}),'combo').earned,v);
eq(erow(re({creditApps:rmetric(10,8)}),'creditApps').earned,1875);
eq(erow(re({creditApps:rmetric(10,7)}),'creditApps').earned,0);
eq(erow(re({creditApps:rmetric(0,0)}),'creditApps').earned,2500);
eq(erow(re({phonesNet:rmetric(1000,-100)}),'phones').earned,0);
eq(erow(re({phonesNet:rmetric(0,-100)}),'phones').earned,3000);
eq(erow(re({insuranceShare:rmetric(.1,.08)}),'insuranceShare').earned,2625);
approx(erow(re({insuranceShare:rmetric(.1,.09)}),'insuranceShare').earned,3150);
eq(erow(re({insuranceShare:rmetric(10,8)}),'insuranceShare').earned,null);
eq(erow(re({insuranceShare:rmetric(.1,null)}),'insuranceShare').earned,null);
eq(erow(re({accessories:rmetric(200,100),services:rmetric(300,400)}),'accserv').pct,100);
eq(erow(re({accessories:rmetric(0,0),services:rmetric(300,300)}),'accserv').pct,100);
eq(erow(re({accessories:rmetric(0,10),services:rmetric(0,0)}),'accserv').pct,100);
eq(erow(re({accessories:rmetric(200,null)}),'accserv').earned,null);
eq(erow(re({services:null}),'accserv').earned,null);
const missingCred=re({creditShare:null});eq(missingCred.creditFactor,null);
eq(erow(missingCred,'phones').earned,null);eq(erow(missingCred,'creditApps').earned,null);
eq(erow(missingCred,'accserv').earned,7000);eq(missingCred.complete,false);eq(missingCred.earnedBeforeModifiers,null);eq(missingCred.confirmedSubtotal,12500);
const missingAtt=re({attachment:null});eq(erow(missingAtt,'accserv').earned,null);
eq(erow(missingAtt,'insuranceShare').earned,null);eq(missingAtt.confirmedSubtotal,7500);eq(missingAtt.earnedBeforeModifiers,null);
eq(erow(re({creditShare:null,phonesNet:rmetric(100,50)}),'phones').earned,0);
eq(erow(re({attachment:null,insuranceShare:rmetric(.1,.05)}),'insuranceShare').earned,0);
const missingGrade=re({grade:null});eq(missingGrade.budget,null);eq(missingGrade.earnedBeforeModifiers,null);eq(missingGrade.confirmedSubtotal,2000);
eq(c.rutEconomy_({}).complete,false);
eq(c.rutEconomy_({}).earnedBeforeModifiers,null);
eq(erow(re({creditShare:rmetric(0,0)}),'phones').factor,1);
eq(erow(re({creditShare:rmetric(0,null)}),'phones').factor,null);
eq(erow(re({phonesNet:rmetric(-1,1)}),'phones').earned,null);
eq(erow(re({phonesNet:rmetric(100,Infinity)}),'phones').earned,null);
eq(erow(re({phonesNet:rmetric('100',100)}),'phones').earned,null);
eq(erow(re({accessories:rmetric(Number.MAX_VALUE,100),services:rmetric(Number.MAX_VALUE,100)}),'accserv').earned,null);
eq(re({salesGross:999999,blackList:.5,intensive:.8}).earnedBeforeModifiers,18000);
// RUT-3: every administrative outcome is selected manually.
{
vm.runInContext(src.slice(src.indexOf('function rutAdmin_('),src.indexOf('function kpiGrades_(')),c);
const admShop=(code,brand,name='Test '+code)=>({code,brand,name});
const admInput={grade:'3',salons:[admShop('001','Т2')]};
const adm=(x={})=>c.rutAdmin_({...admInput,...x});
const manualAll=r=>Object.fromEntries(r.rows.map(x=>[x.id,x.budget]));
let ar=adm();
eq(ar.budget,14000);eq(ar.rows.length,8);eq(ar.complete,false);eq(ar.earnedBeforeModifiers,null);
eq(ar.confirmedSubtotal,0);eq(ar.rows.every(x=>x.earned===null&&x.source==='manual'),true);
eq(ar.source,'manual');eq(ar.budgetProvisional,true);
for(const brand of ['Т2','МТС','МФ','БЛН']){
 const x={salons:[admShop('001',brand)]},r=adm(x);
 const total=brand==='Т2'?14000:12000;
 eq(r.budget,total);eq(r.rows.length,brand==='Т2'?8:7);eq(r.rows.filter(x=>x.id.startsWith('common:')).length,4);
 const paid=adm({...x,manual:manualAll(r)});eq(paid.complete,true);eq(paid.earnedBeforeModifiers,total);
 eq(paid.issues.length,0);
 const photo=r.rows.find(x=>x.id.endsWith(':photo'));
 eq(photo.allowed.join(','),brand==='БЛН'?'0,2000':'-1000,2000');
 const loss=adm({...x,manual:{...manualAll(r),[photo.id]:-1000}});
 eq(loss.earnedBeforeModifiers,brand==='БЛН'?null:total-3000);
 const zero=adm({...x,manual:{...manualAll(r),[photo.id]:0}});
 eq(zero.earnedBeforeModifiers,brand==='БЛН'?10000:null);
 const focus=r.rows.find(row=>row.id.endsWith(':focus'));
 eq(Boolean(focus),brand==='Т2');
 if(focus){
  eq(focus.allowed.join(','),'0,2000');
  const manual=manualAll(r);
  delete manual[focus.id];
  eq(adm({...x,manual,focus:2000}).earnedBeforeModifiers,null);
  eq(adm({...x,manual:{...manual,[focus.id]:0}}).earnedBeforeModifiers,12000);
 }
}
const pair={salons:[admShop('001','Т2'),admShop('002','МТС')]};
const pairManual=manualAll(adm(pair));
eq(pairManual['common:001:dov'],1000);
eq(adm({...pair,manual:{...pairManual,'common:001:dov':0}}).earnedBeforeModifiers,18000);
eq(adm({...pair,manual:{'common:dov':2000}}).confirmedSubtotal,0);
const three={salons:[admShop('001','Т2'),admShop('002','Т2'),admShop('003','МТС')]};
ar=adm(three);eq(ar.budget,26000);eq(ar.rows.length,23);
eq(new Set(ar.rows.map(x=>x.id)).size,23);eq(ar.rows.filter(x=>x.id.startsWith('common:')).length,12);
const am=manualAll(ar);
eq(am['common:001:dov'],2000/3);
eq(adm({...three,manual:{...am,'common:001:dov':0}}).earnedBeforeModifiers,(78000-2000)/3);
eq(adm({...three,manual:am}).earnedBeforeModifiers,26000);
eq(adm({...three,grade:'Ф+',manual:am}).earnedBeforeModifiers,null);
ar=adm({...three,grade:'Ф+'});eq(ar.budget,29000);eq(ar.rows.length,26);
eq(adm({...three,grade:'Ф+',manual:manualAll(ar)}).earnedBeforeModifiers,29000);
eq(adm({...three,manual:{...am,'common:training':3000}}).earnedBeforeModifiers,26000);
eq(adm({...three,salons:three.salons.slice().reverse(),manual:am}).earnedBeforeModifiers,26000);
const missing={...am};delete missing['common:001:recommend'];
ar=adm({...three,manual:missing});eq(ar.complete,false);eq(ar.confirmedSubtotal,25000);eq(ar.earnedBeforeModifiers,null);
for(const invalid of [1500,50,100,'3000',true,NaN,Infinity,-1000]){
 ar=adm({...three,manual:{...am,'common:001:recommend':invalid}});eq(ar.complete,false);eq(ar.earnedBeforeModifiers,null);
}
ar=adm({...three,manual:{...am,'common:001:recommend':0}});eq(ar.complete,true);eq(ar.earnedBeforeModifiers,25000);
eq(adm({...three,manual:Object.fromEntries(Object.keys(am).map(k=>[k,k.endsWith(':photo')?-1000:0]))}).earnedBeforeModifiers,-3000);
for(const salons of [[],null,[admShop('001','Unknown')],[admShop('001','Т2'),admShop('001','МТС')],[admShop('','Т2')],[admShop(1,'Т2')],[admShop('001','Т2','')],[...three.salons,admShop('004','БЛН')]]){
 ar=adm({salons,manual:am});eq(ar.complete,false);eq(ar.budget,null);eq(ar.earnedBeforeModifiers,null);
}
eq(adm({...three,grade:null,manual:am}).earnedBeforeModifiers,null);
eq(adm({...three,grade:null,manual:am}).budget,null);
eq(adm({manual:null,creditApps:100,photo:100,autoFill:manualAll(adm())}).earnedBeforeModifiers,null);
eq(adm({manual:{'common:001:recommend':3000},kpi:{photo:100}}).confirmedSubtotal,3000);
eq(adm({...three,salons:[admShop('001','МТС'),...three.salons.slice(1)],manual:am}).earnedBeforeModifiers,null);
eq(adm({...three,manual:{...am,blackList:.5,intensive:.8}}).earnedBeforeModifiers,26000);
}
// RUT-4: exact brand KPI counts, strict HB share, unknown range and table tiers.
{
vm.runInContext(src.slice(src.indexOf('function rutOperatorTier_('),src.indexOf('function kpiGrades_(')),c);
const opShop=(code,brand)=>({code,name:'Test '+code,brand,metrics:{}});
const rop=salons=>c.rutOperator_({salons});
const filled=(salons,closed=Infinity)=>{
 const r=rop(salons);let n=0;
 return salons.map(s=>({...s,metrics:Object.fromEntries(r.rows.filter(k=>k.code===s.code).map(k=>{
   const met=n++<closed;return [k.key,k.kind==='share'?{verified:true,share:met?.26:.25}:k.kind==='composite'?{verified:true,pct:met?100:99}:{verified:true,plan:100,fact:met?100:99}];
 }))}));
};
for(const [brand,count] of [['Т2',5],['МТС',5],['МФ',3],['БЛН',3]]){
 const shops=[opShop('001',brand)],r=rop(shops);
 eq(r.total,count);eq(r.rows.length,count);eq(r.budget,15000);eq(r.done,0);eq(r.unknown,count);
 eq(r.complete,false);eq(r.earnedBeforeModifiers,null);eq(r.earnedLow,0);eq(r.earnedHigh,15000);
 const full=rop(filled(shops));eq(full.done,count);eq(full.unknown,0);eq(full.complete,true);eq(full.pct,100);eq(full.tier,1);eq(full.earnedBeforeModifiers,15000);
 const none=rop(filled(shops,0));eq(none.done,0);eq(none.complete,true);eq(none.earnedBeforeModifiers,0);
}
const three=[opShop('001','Т2'),opShop('002','Т2'),opShop('003','Билайн')];
for(const [closed,coef] of [[0,0],[5,0],[6,.2],[7,.2],[8,.5],[9,.5],[10,.5],[11,.8],[12,1],[13,1]]){
 const r=rop(filled(three,closed));eq(r.total,13);eq(r.done,closed);eq(r.budget,21000);eq(r.tier,coef);eq(r.earnedBeforeModifiers,21000*coef);
}
eq(rop(filled(three,11)).earnedBeforeModifiers,16800);
eq(rop(three).budgetProvisional,false);
const excluded=rop([...three,opShop('004','МФ')]);
eq(excluded.rows.length,0);eq(excluded.total,null);eq(excluded.earnedBeforeModifiers,null);
const two=[opShop('1','МТС'),opShop('2','Т2')];
for(const [done,tier] of [[0,0],[3,0],[4,.2],[5,.2],[6,.5],[7,.5],[8,.8],[9,1],[10,1]]){
 const r=rop(filled(two,done));eq(r.total,10);eq(r.tier,tier);eq(r.earnedBeforeModifiers,18000*tier);
}
for(const [d,t,k] of [[4,10,.2],[6,10,.5],[8,10,.8],[9,10,1],[0,1,0],[1,1,1],[1,0,null],[-1,3,null],[4,3,null],[1.5,3,null],[1,3.5,null],[null,3,null],['3',3,null],[16,16,null]])eq(c.rutOperatorTier_(d,t),k);
const hb=filled([opShop('01','БЛН')])[0];
for(const [share,closed] of [[.25,false],[.25000001,true],[0,false],[1,true],[-.1,null],[1.1,null],[null,null],['0.3',null],[NaN,null]]){
 const r=rop([{...hb,metrics:{...hb.metrics,hb:{verified:true,share}}}]);eq(r.rows.find(x=>x.key==='hb').closed,closed);
}
const m=filled([opShop('1','МТС')])[0];
for(const [p,f,verified,closed] of [[0,0,true,true],[0,1,true,true],[0,null,true,null],[0,0,false,null],[1,0,true,false],[2,2,true,true],[2,3,true,true],[2,1.5,true,null],[2,-1,true,null],[-1,0,true,null],[2,null,true,null],['2',2,true,null]]){
 const r=rop([{...m,metrics:{...m.metrics,convergent:{plan:p,fact:f,verified}}}]);eq(r.rows.find(x=>x.key==='convergent').closed,closed);
}
const t2=filled([opShop('1','Т2')])[0];
for(const [value,expected] of [[{verified:true,pct:100},true],[{verified:true,pct:99.99},false],[{verified:true,pct:99.99999999999999},false],[{verified:true,pct:120},true],[{verified:false,pct:120},null],[{verified:true,plan:1,fact:2},null],[{verified:true,pct:null},null],[{verified:true,pct:-1},null]]){
 const r=rop([{...t2,metrics:{...t2.metrics,digitalSub:value}}]);eq(r.rows.find(x=>x.key==='digitalSub').closed,expected);
}
const partial=filled(three,11);delete partial[0].metrics.digitalSub;delete partial[0].metrics.goldFtp;
let rr=rop(partial);eq(rr.total,13);eq(rr.done,9);eq(rr.unknown,2);eq(rr.complete,false);eq(rr.tier,null);eq(rr.earnedBeforeModifiers,null);eq(rr.earnedLow,10500);eq(rr.earnedHigh,16800);
eq(rop(filled(three).slice().reverse()).earnedBeforeModifiers,21000);
for(const invalid of [[],null,[opShop('1','bad')],[opShop('1','Т2'),opShop('1','БЛН')],[opShop('','Т2')],[opShop(1,'МТС')],[...three,opShop('4','МФ')]]){
 rr=rop(invalid);eq(rr.complete,false);eq(rr.budget,null);eq(rr.earnedBeforeModifiers,null);eq(rr.earnedLow,null);eq(rr.earnedHigh,null);
}
eq(c.rutOperator_({salons:filled(three),blackList:.5,intensive:.8,manual:{}}).earnedBeforeModifiers,21000);
}
// RUT-5: confirmed inputs only, weighted penalties and one common multiplier.
{
vm.runInContext(src.slice(src.indexOf('function rutBlacklist_('),src.indexOf('function kpiGrades_(')),c);
const shop=(code,brand,extra={})=>({code,brand,simPct:100,decade1Failed:false,decade2Failed:false,vmrPct:90,q2mPassed:true,simConversionPct:100,tnpsPct:100,mfYotaRevenuePct:95,active15Pct:100,...extra});
const base={salons:[shop('001','Т2')],extraExceeded:false,simTotalPct:100,quality4mPct:60,vmr90twoMonths:false};
const run=(x={})=>c.rutBlacklist_({...base,...x});
const near=(a,b)=>eq(Math.abs(a-b)<1e-10,true);
eq(run().coefficient,1);eq(run().complete,true);eq(run().raw,1);eq(run().coefficientProvisional,true);
for(const [p,k] of [[0,.85],[89.99,.85],[90,.9],[99.99,.9],[100,1],[110,1],[null,null],[-1,null],['100',null]])eq(run({salons:[shop('1','Т2',{simPct:p})]}).coefficient,k);
for(const brand of ['Т2','МТС','МФ','БЛН']){
 const threshold=brand==='МФ'?90:80;
 eq(run({salons:[shop('1',brand,{vmrPct:threshold})]}).coefficient,1);
 eq(run({salons:[shop('1',brand,{vmrPct:threshold-.01})]}).coefficient,.9);
 eq(run({salons:[shop('1',brand,{q2mPassed:false})]}).coefficient,brand==='Т2'?.95:1);
}
for(const [brand,field,p] of [['Т2','simConversionPct',100],['МТС','tnpsPct',100],['МФ','mfYotaRevenuePct',95],['БЛН','active15Pct',100]]){
 eq(run({salons:[shop('1',brand,{[field]:p})]}).coefficient,1);
 eq(run({salons:[shop('1',brand,{[field]:p-.01})]}).coefficient,.9);
 eq(run({salons:[shop('1',brand,{[field]:null})]}).coefficient,null);
}
eq(run({extraExceeded:true}).coefficient,.975);
for(const [a,b,k] of [[false,false,1],[true,false,.975],[false,true,.975],[true,true,.95],[true,null,null],[null,false,null]]){
 const q=run({salons:[shop('1','Т2',{decade1Failed:a,decade2Failed:b})]});
 eq(q.coefficient,k);eq(q.rows.find(r=>r.id==='1:dec1').delta,a===null?null:a?-.025:0);eq(q.rows.find(r=>r.id==='1:dec2').delta,b===null?null:b?-.025:0);
}
for(const count of [2,3]){
 const salons=Array.from({length:count},(_,i)=>shop(String(i+1),'Т2',i===0?{decade1Failed:true,decade2Failed:true}:{}));
 const q=run({salons});near(q.coefficient,1-.05/count);eq(q.rows.filter(r=>/:dec[12]$/.test(r.id)).length,2*count);
}
const half=run({salons:[shop('1','Т2',{decade1Failed:true,decade2Failed:null})]});
eq(half.complete,false);eq(half.low,.95);eq(half.high,.975);
eq(run({salons:[shop('1','Т2',{decade1Failed:undefined,decade2Failed:undefined,decadeFailed:true})]}).coefficient,null);
eq(run({simTotalPct:109.99}).coefficient,1);eq(run({simTotalPct:110}).coefficient,1.05);
eq(run({quality4mPct:60}).coefficient,1);eq(run({quality4mPct:60.01}).coefficient,1.05);
eq(run({quality4mPct:101}).coefficient,null);
eq(run({vmr90twoMonths:true}).coefficient,1.05);
const max=run({simTotalPct:110,quality4mPct:61,vmr90twoMonths:true});eq(max.raw,1.15);eq(max.coefficient,1.15);eq(max.issues.length,0);
const min=run({salons:[shop('1','Т2',{simPct:0,decade1Failed:true,decade2Failed:true,vmrPct:0,q2mPassed:false,simConversionPct:0})],extraExceeded:true});
eq(min.raw,.525);eq(min.coefficient,.575);eq(min.issues.length,1);
const mix=run({salons:[shop('1','Т2',{simPct:89,vmrPct:79,q2mPassed:false}),shop('2','МТС',{simPct:95,tnpsPct:99}),shop('3','МФ',{vmrPct:89})]});
near(mix.coefficient,1-(.15+.1+.1+.05+.1+.1)/3);
const unknown=run({salons:[shop('1','Т2',{simPct:null,q2mPassed:null})],extraExceeded:null});eq(unknown.complete,false);eq(unknown.coefficient,null);eq(unknown.low,.775);eq(unknown.high,1);
for(const salons of [[],null,[shop('1','T3')],[shop('1','Т2'),shop('1','МТС')],[shop('','Т2')],[shop('1','Т2'),shop('2','Т2'),shop('3','Т2'),shop('4','Т2')]]){
 const q=run({salons});eq(q.complete,false);eq(q.coefficient,null);eq(q.low,null);eq(q.high,null);
}
for(const [a,p,k] of [[false,null,1],[false,0,1],[true,0,.8],[true,79.99,.8],[true,80,1],[true,100,1],[true,101,null],[true,-1,null],[true,null,null],[true,'80',null],[null,100,null],['false',100,null]])eq(c.rutIntensive_(a,p),k);
const pay={salary:25000,sales:9000,economic:18000,administrative:12000,operator:15000,blacklist:run({salons:[shop('1','Т2',{simPct:95})]}),intensiveApplicable:true,intensivePct:75};
const out=c.rutApplyModifiers_(pay);
eq(out.bonusBeforeModifiers,45000);eq(out.salary,25000);eq(out.sales,9000);eq(out.chs,.9);eq(out.intensive,.8);near(out.bonusAfterModifiers,32400);near(out.scenarioTotal,66400);eq(out.provisional,true);
eq(c.rutApplyModifiers_({...pay,blacklist:unknown}).scenarioTotal,null);
eq(c.rutApplyModifiers_({...pay,intensiveApplicable:null}).scenarioTotal,null);
eq(c.rutApplyModifiers_({...pay,salary:null}).scenarioTotal,null);
eq(c.rutApplyModifiers_({...pay,administrative:null}).scenarioTotal,null);
eq(c.rutApplyModifiers_({...pay,sales:null}).scenarioTotal,null);
const floor=c.rutApplyModifiers_({...pay,sales:9000,economic:0,operator:0,administrative:-1000});eq(floor.rawBonusBeforeFloor,-1000);eq(floor.bonusBeforeModifiers,0);eq(floor.bonusAfterModifiers,0);eq(floor.scenarioTotal,34000);
near(c.rutApplyModifiers_({...pay,administrative:-1000}).scenarioTotal,34000+32000*.9*.8);
near(c.rutApplyModifiers_({...pay,intensiveApplicable:false}).scenarioTotal,34000+45000*.9);
near(c.rutApplyModifiers_({...pay,blacklist:max,intensiveApplicable:false}).scenarioTotal,85750);
eq(c.rutApplyModifiers_({...pay,blacklist:{complete:true,coefficient:1.15001}}).scenarioTotal,null);
eq(c.rutApplyModifiers_({...pay,blacklist:{complete:true,coefficient:.57499}}).scenarioTotal,null);
eq(c.rutApplyModifiers_({...pay,sales:-1}).scenarioTotal,null);
}
// RUT-6a: sum rubles and numerators before calculating portfolio percentages.
{
vm.runInContext(src.slice(src.indexOf('function rutEconomicAggregate_('),src.indexOf('function kpiGrades_(')),c);
const shop=(code,changes={})=>({code,brand:'Т2',date:'08.12.2026',phonesNet:{plan:1000,fact:800},accessories:{plan:100,fact:90},services:{plan:200,fact:150},insurance:{plan:100,fact:80},turnover:{plan:1400,fact:1200},creditSharePlan:.2,creditRevenue:240,creditApps:{plan:10,fact:5},combo:{plan:4,fact:2},attachment:{smartphones:10,ratio:2},...changes});
const agg=shops=>c.rutEconomicAggregate_(shops);
const near=(a,b)=>eq(Math.abs(a-b)<1e-10,true);
const a=shop('001'),b=shop('002',{phonesNet:{plan:3000,fact:3000},insurance:{plan:150,fact:300},turnover:{plan:4000,fact:4000},creditSharePlan:.3,creditRevenue:400,attachment:{smartphones:30,ratio:4},creditApps:{plan:0,fact:0},combo:{plan:0,fact:0}});
let r=agg([a,b]);
eq(r.phonesNet.plan,4000);eq(r.phonesNet.fact,3800);eq(r.accessories.plan,200);eq(r.services.fact,300);
eq(r.creditApps.plan,10);eq(r.creditApps.fact,5);eq(r.combo.plan,4);eq(r.combo.fact,2);
near(r.insuranceShare.plan,250/4000);near(r.insuranceShare.fact,380/3800);near(r.creditShare.plan,1480/5400);near(r.creditShare.fact,640/5200);eq(r.attachment,3.5);
eq(r.issues.length,0);eq(r.provisional,true);
eq(agg([b,a]).attachment,3.5);
const third=shop('003',{attachment:{smartphones:5,ratio:0}});near(agg([a,b,third]).attachment,140/45);
eq(agg([a,{...b,attachment:null}]).attachment,null);
eq(agg([a,{...b,attachment:{smartphones:0,ratio:0}}]).attachment,null);
eq(agg([a,{...b,attachment:{smartphones:30,ratio:null}}]).attachment,null);
eq(agg([a,{...b,phonesNet:{plan:3000,fact:null}}]).phonesNet,null);
eq(agg([a,{...b,phonesNet:{plan:3000,fact:null}}]).insuranceShare,null);
eq(agg([a,{...b,creditSharePlan:null}]).creditShare,null);
eq(agg([a,{...b,creditRevenue:null}]).creditShare,null);
eq(agg([a,{...b,turnover:{plan:null,fact:4000}}]).creditShare,null);
eq(agg([a,{...b,creditApps:{plan:0,fact:null}}]).creditApps,null);
eq(agg([a,{...b,combo:{plan:0,fact:0}}]).combo.fact,2);
eq(agg([shop('1',{phonesNet:{plan:0,fact:0}})]).insuranceShare,null);
eq(agg([shop('1',{turnover:{plan:0,fact:0}})]).creditShare,null);
eq(agg([shop('1',{creditSharePlan:0,creditRevenue:0})]).creditShare.plan,0);
eq(agg([shop('1',{creditSharePlan:0,creditRevenue:0})]).creditShare.fact,0);
for(const invalid of [[],null,[a,a],[a,{...b,date:'07.12.2026'}],[a,{...b,code:''}],[a,{...b,brand:'X'}],[a,b,third,shop('004')],[{...a,date:'31.02.2026'}]]){
 const q=agg(invalid);eq(q.phonesNet,null);eq(q.attachment,null);eq(q.issues.length>0,true);
}
const p=[['meta'],['ТМ','Бренд','Салон','Телефоны','Аксесс','Услуги','Страховки','Кредитование','Комбо шт'],['T','БЛН','A',1000,100,200,100,280,4]];
const top=['','','','','Тел, руб','','Аксесс','','Услуги','','Страховки','','Кредиты','','','','','Итого','','Сумма выкуп','Аттачмент','Комбо',''];
const leaf=['ТМ','Бренд','Наименование ТТ','Код','План, руб','Факт, руб','План, руб','Факт, руб','План, руб','Факт, руб','План, руб','Факт, руб','План, руб','Факт, руб','Доля кредитов,план','План заявок','Факт заявок','План, руб','Факт, руб','','','План шт Комбо','Факт шт Комбо'];
const row=['T','БЛН','A','001',1000,1000,100,80,200,120,100,100,280,260,.2,10,5,1400,1300,100,3,4,2];
const eco=[['08.12.2026'],[],[],top,leaf,[],row];
const att=[['ТТ','Смартфоны','Проник-е допов'],['A',10,3]];
const cal={date:'08.12.2026',day:8,dim:31,left:23};
const source=(e=eco,a=att,pp=p,cl=cal)=>c.rutEconomicSourceRow_(pp,e,a,'A',cl);
let q=source();eq(q.code,'001');eq(q.brand,'блн');eq(q.phonesNet.fact,900);eq(q.buyback,100);eq(q.turnover.plan,1400);eq(q.turnover.fact,1300);eq(q.creditSharePlan,.2);eq(q.creditRevenue,260);
eq(q.creditApps.plan,10);eq(q.creditApps.fact,null);eq(q.creditAppsReported.fact,5);eq(q.attachment.smartphones,10);eq(q.attachment.ratio,3);
r=agg([q]);near(r.insuranceShare.fact,100/900);near(r.creditShare.fact,260/1300);eq(r.creditApps,null);
const missing=copyMoney(eco);missing[6][19]='';eq(source(missing).phonesNet.fact,null);
const mismatch=copyMoney(eco);mismatch[6][18]=999;eq(source(mismatch).turnover.fact,null);
const brand=copyMoney(eco);brand[6][1]='МТС';eq(source(brand),null);
const dates=copyMoney(eco);dates[0][0]='07.12.2026';eq(source(dates),null);
eq(source(eco,att,p,{...cal,day:null}),null);
eq(source([...eco,row]),null);
eq(source(eco,[...att,att[1]]).attachment.smartphones,null);
const dup=copyMoney(eco);dup[3].push('Сумма выкуп');dup[4].push('');dup[6].push(20);eq(source(dup).phonesNet.fact,null);
}
// RUT-6b: current observations are not final penalties; reconcile primary facts.
{
vm.runInContext(src.slice(src.indexOf('function rutOperatorPrimary_('),src.indexOf('function kpiGrades_(')),c);
const cal={date:'08.12.2026',day:8,dim:31,left:23};
const pri=[['','',8],['MNP по ТТ'],['Код ТТ','Портации Факт','Заявки Факт'],['001',5,9]];
const read=(g=pri,k='001',cl=cal)=>c.rutOperatorPrimary_(g,'t2Mnp',k,cl);
eq(read().fact,5);eq(read().date,'08.12.2026');
eq(read(pri,'1'),null);eq(read([...pri,pri[3]]),null);
const future=copyMoney(pri);future[0][2]=9;eq(read(future),null);
const old=copyMoney(pri);old[0][2]='08.11.2026';eq(read(old),null);
const invalid=copyMoney(pri);invalid[3][1]=null;eq(read(invalid),null);
invalid[3][1]=0;eq(read(invalid).fact,0);
invalid[3][1]=-1;eq(read(invalid),null);
invalid[3][1]='5';eq(read(invalid),null);
const rev=[['Выручка 1М'],['',6],['','SUM из '],['A',125.7]];
eq(c.rutOperatorPrimary_(rev,'blnRevenue','A',cal).fact,125.7);
eq(c.rutOperatorPrimary_(rev,'blnRevenue','A',cal).date,'06.12.2026');
eq(c.rutOperatorPrimary_([...rev,rev[3]],'blnRevenue','A',cal),null);
eq(c.rutOperatorPrimary_(rev,'blnRevenue','AB',cal),null);
const p=[['meta'],['ТМ','Бренд','Салон','SIM-карты 1 декада','SIM-карты 2 декада','SIM-карты итого за вычетом некорр ПД','MNP','ДИ Т2 + РТК','Актив с 1 по 15'],['T','Т2','A',20,30,100,10,5,20]];
const top=['','','','','1 декада','','2 декада','','Итого','','MNP','','','ДИ+РТК Т2','','50% плана сим с 1 по 15','','Выручка 1М','','НВ++'];
const leaf=['ТМ','Бренд','Наименование ТТ','Код ТТ','План','Факт','План','Факт','План','Факт','План','Факт','Прогноз,%','План всего','Факт Итого','План всего','Факт,шт','План всего','Факт всего','Доля, %'];
const row=['T','Т2','A','001',20,10,30,5,100,35,10,5,1,5,2,20,7,100,125.7,.3];
const op=[['08.12.2026',null,null,null,null,null,null,null,null,null,null,null,8],[],[],top,leaf,[],row];
const get=(g=op,pp=p,cl=cal,primary={t2Mnp:pri,blnRevenue:rev})=>c.rutOperatorSourceRow_(pp,g,primary,'A',cl);
let r=get();eq(r.code,'001');eq(r.brand,'т2');eq(r.snapshotOnly,true);eq(r.metrics.mnp.verified,true);eq(r.metrics.mnp.fact,5);eq(r.metrics.mnp.date,'08.12.2026');eq(r.metrics.shpd.verified,false);eq(r.simPct,35);eq(r.blacklistSnapshot.simPct,null);eq(r.blacklistSnapshot.decade1Failed,null);eq(r.blacklistSnapshot.decade2Failed,null);
eq(get(op,p,cal,{}).metrics.mnp.verified,false);
let a=copyMoney(op);a[6][11]=0;eq(get(a).metrics.mnp.verified,false);
a=copyMoney(op);a[0][12]=7;eq(get(a).metrics.mnp.verified,false);
a=copyMoney(op);a[6][1]='МТС';eq(get(a),null);
eq(get([...op,row]),null);
const dated=(day,dec1=10,dec2=5)=>{
 const date=String(day).padStart(2,'0')+'.12.2026',g=copyMoney(op);
 g[0][0]=date;g[6][5]=dec1;g[6][7]=dec2;
 return get(g,p,{date,day,dim:31,left:31-day});
};
for(const [day,f1,f2,a,b] of [[9,10,5,null,null],[10,10,5,true,null],[10,20,5,false,null],[19,20,5,false,null],[20,20,30,false,false],[20,20,5,false,true],[20,10,5,true,true],[20,20,null,false,null],[20,null,30,null,false],[31,20,30,false,false]]){
 const s=dated(day,f1,f2).blacklistSnapshot;eq(s.decade1Failed,a);eq(s.decade2Failed,b);
}
const zeroPlan=copyMoney(p),zeroOp=copyMoney(op);zeroPlan[2][3]=0;zeroOp[0][0]='10.12.2026';zeroOp[6][4]=0;zeroOp[6][5]=0;
eq(get(zeroOp,zeroPlan,{date:'10.12.2026',day:10,dim:31,left:21}).blacklistSnapshot.decade1Failed,false);
zeroOp[6][5]=null;eq(get(zeroOp,zeroPlan,{date:'10.12.2026',day:10,dim:31,left:21}).blacklistSnapshot.decade1Failed,null);
eq(dated(30).blacklistSnapshot.simPct,null);
eq(dated(31).blacklistSnapshot.simPct,35);
const bp=copyMoney(p),bo=copyMoney(op);bp[2][1]='БЛН';bo[6][1]='БЛН';
r=get(bo,bp);eq(r.metrics.revenue.verified,true);eq(r.metrics.revenue.date,'06.12.2026');eq(r.metrics.hb.verified,false);eq(r.metrics.active.verified,false);eq(r.blacklistSnapshot.active15Pct,null);
// Real report has separate MF and BLN revenue blocks with identical titles.
const two=copyMoney(bo);
two[0][17]='МФ';two[0][20]='БЛН';
two[6][18]=999;
two[3].push('Выручка 1М','');two[4].push('План всего','Факт всего');two[6].push(100,125.7);
eq(get(two,bp).metrics.revenue.verified,true);
eq(get(two,bp).metrics.revenue.fact,125.7);
const noMark=copyMoney(two);noMark[0][20]='';eq(get(noMark,bp).metrics.revenue.verified,false);
const dupBln=copyMoney(two);dupBln[3].push('Выручка 1М','');dupBln[4].push('План всего','Факт всего');dupBln[6].push(100,125.7);eq(get(dupBln,bp).metrics.revenue.verified,false);
bo[6][18]=0;eq(get(bo,bp).metrics.revenue.verified,false);
eq(get(op,p,{...cal,day:7}),null);
}
// RUT-6c: portfolio composition preserves scope and missing data.
{
vm.runInContext(src.slice(src.indexOf('function rutPortfolioSource_('),src.indexOf('function kpiGrades_(')),c);
const cal={date:'08.12.2026',day:8,dim:31,left:23};
const p=[['meta'],['ТМ','Бренд','Салон','Телефоны','Аксесс','Услуги','Страховки','Кредитование','Комбо шт','SIM-карты 1 декада','SIM-карты 2 декада','SIM-карты итого за вычетом некорр ПД','MNP','ДИ Т2 + РТК','Актив с 1 по 15'],['T','Т2','A',1000,100,200,100,280,4,20,30,100,10,5,20]];
const et=['','','','','Тел, руб','','Аксесс','','Услуги','','Страховки','','Кредиты','','','','','Итого','','Сумма выкуп','Аттачмент','Комбо',''];
const el=['ТМ','Бренд','Наименование ТТ','Код','План, руб','Факт, руб','План, руб','Факт, руб','План, руб','Факт, руб','План, руб','Факт, руб','План, руб','Факт, руб','Доля кредитов,план','План заявок','Факт заявок','План, руб','Факт, руб','','','План шт Комбо','Факт шт Комбо'];
const er=['T','Т2','A','001',1000,1000,100,80,200,120,100,100,280,260,.2,10,5,1400,1300,100,3,4,2];
const ot=['','','','','1 декада','','2 декада','','Итого','','MNP','','','ДИ+РТК Т2','','50% плана сим с 1 по 15','','Выручка 1М','','НВ++'];
const ol=['ТМ','Бренд','Наименование ТТ','Код ТТ','План','Факт','План','Факт','План','Факт','План','Факт','Прогноз,%','План всего','Факт Итого','План всего','Факт,шт','План всего','Факт всего','Доля, %'];
const or=['T','Т2','A','001',20,10,30,5,100,35,10,5,1,5,2,20,7,100,125.7,.3];
const x={salons:['A'],calendar:cal,plan:p,eco:[['08.12.2026'],[],[],et,el,[],er],op:[['08.12.2026',null,null,null,null,null,null,null,null,null,null,null,8],[],[],ot,ol,[],or],attachment:[['ТТ','Смартфоны','Проник-е допов'],['A',10,3]],primary:{t2Mnp:[['','',8],['MNP по ТТ'],['Код ТТ','Портации Факт','Заявки Факт'],['001',5,9]]}};
const run=(extra={})=>c.rutPortfolioSource_({...x,...extra});
let q=run();eq(q.valid,true);eq(q.snapshotOnly,true);eq(q.salons.length,1);eq(q.economic.phonesNet.fact,900);eq(q.economic.creditApps,null);eq(q.operator.total,5);eq(q.operator.unknown,4);eq(q.blacklist.complete,false);eq(q.blacklist.coefficient,null);eq(q.scenarioTotal,undefined);
for(const names of [[],['A','A'],['A',' a '],['A','B'],['A','B','C','D'],[null]]){
 q=run({salons:names});eq(q.valid,false);eq(q.economic,null);eq(q.operator,null);eq(q.blacklist,null);eq(q.salons.length,0);
}
for(const key of ['plan','eco','op'])for(const value of [undefined,null,[],[null]]){const z=run({[key]:value});eq(z.valid,false);eq(z.salons.length,0);eq(z.economic,null);}
const wrong=copyMoney(x.op);wrong[6][3]='002';eq(run({op:wrong}).valid,false);
const stale=copyMoney(x.eco);stale[0][0]='07.12.2026';eq(run({eco:stale}).valid,false);
q=run({primary:{}});eq(q.valid,true);eq(q.operator.unknown,5);
q=run({attachment:[]});eq(q.valid,true);eq(q.economic.attachment,null);
}
// RUT-6d: authorization uses full current assignments, never client salons.
{
vm.runInContext(src.slice(src.indexOf('function rutAssignedSalons_('),src.indexOf('function kpiGrades_(')),c);
const u={manager:true,roleTitle:'РТТ',key:'test manager'};
const h=['Код ТТ','Салон','Салон','Бренд','Руководитель'];
const r=['001','A','A','Т2','Test Manager'],b=['','B','B','МТС','Test Manager'];
const grid=[h,r,b,['003','C','C','БЛН','Another Manager']];
const read=(g=grid,user=u)=>c.rutAssignedSalons_(user,g);
let z=read();eq(z.valid,true);eq(z.salons.length,2);eq(z.salons[0].code,'001');eq(z.salons[1].code,null);eq(z.salons[1].brand,'мтс');
eq(read(grid,{...u,roleTitle:'УТТ'}).valid,true);
for(const user of [null,{...u,roleTitle:'ТМ'},{...u,manager:false},{...u,key:'test'},{...u,key:'other'}])eq(read(grid,user).valid,false);
for(const g of [[],[h],[[...h,'Руководитель'],r],[h,r,r],[h,r,['002','A','A','Т2','Another Manager']],[h,r,['001','D','D','Т2','Another Manager']],[h,r,['002','B','X','Т2','Test Manager']],[h,r,['002','B','B','bad','Test Manager']],[h,r,['002','','','Т2','Test Manager']],[h,r,b,['003','C','C','БЛН','Test Manager'],['004','D','D','МФ','Test Manager']]]){z=read(g);eq(z.valid,false);eq(z.salons.length,0);}
eq(c.rutAssignedPortfolio_(null,grid,{salons:['C']}).valid,false);
eq(c.rutAssignedPortfolio_(u,grid,{salons:['C']}).valid,false);
// Inject an isolated source stub to test scope plumbing, then restore it.
const saved=c.rutPortfolioSource_;
try{
 c.rutPortfolioSource_=x=>({valid:true,salons:x.salons.map(name=>({name,code:name==='A'?'001':'002',brand:name==='A'?'т2':'мтс'})),snapshotOnly:true});
 z=c.rutAssignedPortfolio_(u,grid,{salons:['C']});eq(z.valid,true);eq(z.salons.length,2);eq(z.salons[0].name,'A');eq(z.salons[1].name,'B');
 const wrong=copyMoney(grid);wrong[1][0]='999';eq(c.rutAssignedPortfolio_(u,wrong,{}).valid,false);
 wrong[1][0]='001';wrong[1][3]='БЛН';eq(c.rutAssignedPortfolio_(u,wrong,{}).valid,false);
}finally{c.rutPortfolioSource_=saved;}
}
// RUT-6e: primary slices use exact semantic headers and unique blocks.
{
vm.runInContext(src.slice(src.indexOf('function rutPrimaryBlock_('),src.indexOf('function kpiGrades_(')),c);
const h=[['','','','','8'],['junk','','MNP по ТТ','',''],['','','Код ТТ','Портации Факт','Заявки Факт']];
eq(c.rutPrimaryBlock_(h,'t2Mnp').start,3);eq(c.rutPrimaryBlock_(h,'t2Mnp').width,3);
const dup=h.map(r=>[...r,...r]);eq(c.rutPrimaryBlock_(dup,'t2Mnp'),null);
const bl=[['Выручка 1М','','','Выручка 1М'],['','','','','6'],['Код_Дилера','Название_Дилера','','','SUM из ']];
eq(c.rutPrimaryBlock_(bl,'blnRevenue').start,4);eq(c.rutPrimaryBlock_(bl,'blnRevenue').width,2);
eq(c.rutPrimaryBlock_(bl,'other'),null);
eq(c.rutPrimaryBlock_([[],[],[]],'blnRevenue'),null);
eq(c.rutSnapshotRequest_({}).error,'auth');
eq(c.rutSnapshotRequest_({token:123}).error,'auth');
const names=['ss_','sessionUser_','kpiSpreadsheetIdRaw_','SpreadsheetApp','rutFreshGrid_','rutAssignedSalons_','Utilities','Session','kpiResultCalendar_','readScheduleRaw_','rutReadPrimary_','rutAssignedPortfolio_'];
const prev=Object.fromEntries(names.map(k=>[k,c[k]]));
try{
 const u={key:'manager',manager:true,roleTitle:'РТТ'},scope={valid:true,salons:[{name:'A',code:'001',brand:'т2'}],issues:[]};
 c.ss_=()=>({getSpreadsheetTimeZone:()=> 'Europe/Moscow'});
 let sessions=0,mode='ok',calls=[];
 c.sessionUser_=(ss,token,ctx)=>{sessions++;ctx.access=mode==='duplicate'?[u,u]:[u];return mode==='revoke'&&sessions===2?null:mode==='tm'?{...u,roleTitle:'ТМ'}:u};
 c.kpiSpreadsheetIdRaw_=()=>mode==='changed'&&sessions===2?'changed':'book';
 c.SpreadsheetApp={openById:id=>({id,getName:()=> 'KPI ОСС Декабрь 26 (рабочая)',getSheetByName:()=>null})};
 c.rutFreshGrid_=(book,name)=>{calls.push(name);return [[name]]};
 c.rutAssignedSalons_=()=>mode==='scope'&&sessions===2?{...scope,salons:[{name:'B',brand:'т2',code:'002'}]}:scope;
 c.Utilities={formatDate:()=> '09.12.2026'};c.Session={getScriptTimeZone:()=> 'Europe/Moscow'};
 c.kpiResultCalendar_=()=>mode==='date'?{date:null,issues:['date']}:{date:'08.12.2026',day:8,dim:31,issues:[]};
 c.readScheduleRaw_=()=>({cal:{year:2026,month:12}});
 c.rutReadPrimary_=(book,name,kind)=>{calls.push(kind);return [[kind]]};
 c.rutAssignedPortfolio_=(user,g,input)=>({valid:true,owner:user.key,keys:Object.keys(input),primary:Object.keys(input.primary)});
 const run=m=>{mode=m;sessions=0;calls=[];return c.rutSnapshotRequest_({token:'test',salons:['foreign'],user:'foreign',spreadsheetId:'foreign'});};
 let q=run('ok');eq(q.valid,true);eq(q.owner,'manager');eq(q.keys.includes('salons'),false);eq(q.primary.join(','),'t2Mnp');eq(calls.includes('blnRevenue'),false);
 eq(run('duplicate').error,'forbidden');eq(calls.length,0);eq(run('tm').error,'forbidden');eq(calls.length,0);
 eq(run('revoke').error,'auth');eq(run('changed').error,'source_changed');eq(run('scope').error,'scope_changed');eq(run('date').valid,false);
}finally{for(const k of names){if(prev[k]===undefined)delete c[k];else c[k]=prev[k];}}
}
// Q16: distinct categories, exact scope and reconciled monthly hours.
{
 vm.runInContext(src.slice(src.indexOf('function rutWorkedCategory_('),src.indexOf('function rutAssignedPortfolio_(')),c);
 const hdr=['Магазин','Сотрудник','Факт','Магазин УТ','Итого'];
 const assignments=[['Салон','Руководитель','Категория'],['A','m','Дота2'],['B','m','Стандарт']];
 const salons=[{name:'A'},{name:'B'}];
 const test=(rows,book='KPI ОСС Декабрь 26 (рабочая)',grid=assignments)=>c.rutWorkedCategory_([hdr,...rows],grid,salons,'m',book,'09.12.2026');
 const row=(name,h,total=45)=>[name,'m',h,name,total];
 const sample=[row('A',20),row('B',7),row('A',18)];
 eq(test(sample).category,'Дота2');eq(test(sample).hours,38);eq(test(sample.slice().reverse()).salon,'A');
 eq(test([row('A',7),row('B',38)]).category,'Стандарт');
 eq(test(sample,'KPI ОСС Ноябрь 26'),null);eq(test(sample,'KPI ОСС Декабрь 25'),null);
 eq(test(sample,undefined,[assignments[0],['A','m','#N/A']]),null);
 for(const rows of [[],[row('A',0,0)],[row('A',20,40),row('B',20,40)],[row('A',38)],[row('C',45)],[row('A',45),row('B',null)],[row('A',46),row('B',-1)]])eq(test(rows),null);
}
// RUT-7a: one provisional calculator; manual admin and aggregate sales only.
{
vm.runInContext(src.slice(src.indexOf('function rutCalculatorScenario_('),src.indexOf('function kpiGrades_(')),c);
const date='08.12.2026',salons=[{code:'001',name:'A',brand:'т2',date}];
const pair=(p,f=p)=>({plan:p,fact:f});
const economic={phonesNet:pair(100000),creditApps:pair(10),accessories:pair(10000),services:pair(10000),insuranceShare:pair(.1),creditShare:pair(.2),attachment:2.5,combo:pair(4)};
const operator={complete:true,earnedBeforeModifiers:15000,issues:[]};
const blacklist={complete:true,coefficient:1,issues:[]};
const snap={valid:true,snapshotOnly:true,date,salons,economic,operator,blacklist,workedCategory:{salon:'A',category:'Стандарт',hours:38},issues:[]};
const input={date,grade:'3',category:'Стандарт',hours:160,normHours:160,salesGross:10000,intensiveApplicable:false,admin:{}};
const schema=c.rutAdmin_({grade:'3',salons,manual:{}});
const admin=Object.fromEntries(schema.rows.map(r=>[r.id,r.id.endsWith(':focus')?0:r.budget]));
const run=(s=snap,m={...input,admin})=>c.rutCalculatorScenario_(s,m);
eq(run({...snap,workedCategory:null}).scenarioTotal,null);
eq(run(snap,{...input,admin,category:'Дота 2',salesGross:15500}).base.sales,9000);
let q=run();eq(q.valid,true);eq(q.provisional,true);eq(q.payrollConfirmed,false);eq(q.scenarioComplete,true);eq(q.base.salary,25000);eq(q.base.sales,9000);eq(q.base.salesGross,undefined);eq(q.economic.earnedBeforeModifiers,18000);eq(q.administrative.earnedBeforeModifiers,12000);eq(q.scenarioTotal,79000);eq(q.blocks.length,5);
q=run(snap,{...input,admin,intensiveApplicable:true,intensivePct:79});eq(q.scenarioTotal,70000);eq(q.totals.salary,25000);
q=run({...snap,blacklist:{...blacklist,coefficient:.9}});eq(q.scenarioTotal,74500);
q=run(snap,input);eq(q.administrative.complete,false);eq(q.scenarioTotal,null);eq(q.blocks.find(r=>r.id==='administrative').amount,null);
q=run(snap,{...input,admin:Object.fromEntries(schema.rows.map(r=>[r.id,r.id.endsWith(':photo')?-1000:0])),salesGross:0});eq(q.base.sales,0);eq(q.administrative.earnedBeforeModifiers,-1000);eq(q.scenarioTotal,57000);
for(const s of [null,{...snap,valid:false},{...snap,salons:[]},{...snap,salons:[...salons,...salons]},{...snap,salons:[{...salons[0],date:'07.12.2026'}]}]){q=run(s);eq(q.valid,false);eq(q.scenarioTotal,null);}
q=run(snap,{...input,admin,date:'07.12.2026'});eq(q.valid,false);
for(const partial of [{economic:{...economic,creditApps:null}},{operator:{complete:false,earnedBeforeModifiers:15000}},{blacklist:{complete:false,coefficient:1}}]){q=run({...snap,...partial});eq(q.valid,true);eq(q.scenarioComplete,false);eq(q.scenarioTotal,null);}
q=run(snap,{...input,admin,normHours:0});eq(q.scenarioTotal,null);
q=run(snap,{...input,admin,operator:{complete:true,earnedBeforeModifiers:999999},economic:{},blacklist:{coefficient:100},salons:[]});eq(q.scenarioTotal,79000);
const saved=c.rutSnapshotRequest_;
try{
 let args;
 c.rutSnapshotRequest_=r=>{args=r;return snap;};
 q=c.rutCalculatorRequest_({token:'test',salons:['foreign'],snapshot:{},scenario:{...input,admin}});eq(q.scenarioTotal,79000);eq(Object.keys(args).join(','),'token');
 c.rutSnapshotRequest_=()=>({error:'auth'});eq(c.rutCalculatorRequest_({}).error,'auth');
 c.rutSnapshotRequest_=()=>({valid:false,issues:['missing']});eq(c.rutCalculatorRequest_({}).scenarioTotal,null);
}finally{c.rutSnapshotRequest_=saved;}
}
// RUT-7b: opt-in server route and scope revision guard.
{
vm.runInContext(src.slice(src.indexOf('function rutCalculatorScope_('),src.indexOf('function kpiGrades_(')),c);
const date='08.12.2026',snap={valid:true,snapshotOnly:true,date,salons:[{code:'001',name:'A',brand:'т2',date}],economic:{},operator:{complete:false,issues:[]},blacklist:{complete:false,issues:[]},issues:[]};
const saved=c.rutSnapshotRequest_,prop=c.PropertiesService;
try{
 c.rutSnapshotRequest_=()=>snap;
 let enabled='0';c.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='RUT_CALCULATOR_ENABLED'?enabled:null})};
 eq(c.rutCalculatorRoute_({action:'rut_calculator_get'}).error,'feature_disabled');
 enabled='1';const r=c.rutCalculatorRoute_({action:'rut_calculator_get',token:'test'});
 eq(r.valid,true);eq(r.scenarioTotal,null);eq(r.payrollConfirmed,false);eq(typeof r.scope,'string');eq(r.adminSchema.some(x=>x.id==='common:001:training'),true);
 eq(r.adminSchema.every(x=>x.earned===undefined),true);
 eq(c.rutCalculatorRoute_({action:'rut_calculator_scenario',token:'test',scenario:{date}}).error,'bad_request');
 eq(c.rutCalculatorRoute_({action:'rut_calculator_scenario',token:'test',scope:'wrong',scenario:{date}}).error,'scope_changed');
 const q=c.rutCalculatorRoute_({action:'rut_calculator_scenario',token:'test',scope:r.scope,scenario:{date,grade:'3'}});
 eq(q.valid,true);eq(q.scope,r.scope);eq(q.scenarioTotal,null);
 c.rutSnapshotRequest_=()=>({...snap,salons:[{code:'002',name:'B',brand:'т2',date}]});
 eq(c.rutCalculatorRoute_({action:'rut_calculator_scenario',scope:r.scope,scenario:{date}}).error,'scope_changed');
 c.rutSnapshotRequest_=()=>({error:'auth'});eq(c.rutCalculatorRoute_({action:'rut_calculator_get'}).error,'auth');
}finally{c.rutSnapshotRequest_=saved;if(prop===undefined)delete c.PropertiesService;else c.PropertiesService=prop;}
}
// Q17/Q37. Fixed December rates and read-only comparison with configured rates.
{
 const ctx=vm.createContext({lcase_:s=>s.toLowerCase()});
 vm.runInContext(src.slice(src.indexOf('function bonusExtraRate_('),src.indexOf('function bonusAudit_(ss)')),ctx);
 for(const [role,within,over] of [['РТТ',-20,-70],['УТТ',-20,-70],['СП',-40,-80],['ПТТ',-40,-80]]){
   eq(ctx.bonusExtraRate_(role,false),within);eq(ctx.bonusExtraRate_(role,true),over);
   for(const missing of [null,undefined,0,1,'false'])eq(ctx.bonusExtraRate_(role,missing),null);
 }
 for(const role of ['ТМ','',null])eq(ctx.bonusExtraRate_(role,false),null);
 const rates={'экстра-sim':{'Стандарт':-40,'Дота1':-50,'Дота2':-60},'экстра-sim (при превышении лимита)':{'Стандарт':-80,'Дота1':-100,'Дота2':-120}};
 const original=JSON.stringify(rates),rows=ctx.bonusExtraRateAudit_(rates);
 eq(rows.length,6);eq(rows.filter(r=>r.matches===false).length,4);eq(rows.filter(r=>r.matches===true).length,2);
 eq(rows[1].actual,-50);eq(rows[1].expected,-40);eq(rows[5].expected,-80);
 eq(ctx.bonusExtraRateAudit_({}).every(r=>r.actual===null&&r.matches===null),true);
 eq(JSON.stringify(rates),original);
}
// Q18/Q19/Q38: sales base and protection eligibility before PTT adjustments.
{
 vm.runInContext(src.slice(src.indexOf('function bonusProtection_('),src.indexOf('function dlBonusCompute_(')),c);
 vm.runInContext(src.slice(src.indexOf('function pttProtectedSales_('),src.indexOf('function pttLive_(')),c);
 const headers=['Магазин','Сотрудник','Факт','Магазин УТ','Итого'];
 const book={salons:[{key:'a',rates:{A:155,B:140,C:125}}],grade:{p:'B'}};
 const check=(earned,hours,other=0,source=book)=>c.pttProtectedSales_(earned,headers,[['A','p',hours,'A',hours+other],['B','p',other,'B',hours+other]],'p','A',source);
 for(const hours of [1,100,179,180,181,220]){
  const minimum=Math.min(hours,180)*140;
  for(const delta of [-1,0,1]){
   const result=check(minimum+delta,hours);
   eq(result.topUpIfEligible,Math.max(0,-delta));
   eq(result.base,delta<0?null:minimum+delta);
  }
 }
 eq(check(20000,160,60).topUpIfEligible,5200);
 eq(check(20000,160,60).base,null);
 eq(check(26000,160,60).base,26000);
 eq(check(null,180).base,null);
 eq(check(20000,180,0,{...book,grade:{}}).topUpIfEligible,null);
 eq(check(20000,180,0,{...book,salons:[...book.salons,...book.salons]}).base,null);
 eq(check(20000,-1).base,null);
 const bad=c.pttProtectedSales_(20000,headers,[['A','p',160,'A',220]],'p','A',book);
 eq(bad.base,null);eq(bad.topUpIfEligible,null);
 eq(c.pttMultiplier_(full(),check(26000,160,60).base).adjusted,26000*c.pttMultiplier_(full(),26000).coefficient);
 eq(c.pttMultiplier_(full(),check(20000,160,60).base).adjusted,null);
}
// Exercise the live adapter with independent primary sheets replaced by fixtures.
{
 const ctx=vm.createContext({...c});
 vm.runInContext(src.slice(src.indexOf('function pttLive_('),src.indexOf('function sellerData_(')),ctx);
 const headers=['Магазин','Сотрудник','Факт','Магазин УТ','Итого'];
 const grid=[[],headers,['A','p',220,'A',220]];
 ctx.sheetByName_=(_ss,name)=>{const rows=name==='Рабочее время сотрудников'?grid:Array.from({length:6},()=>[]);
   return {getLastColumn:()=>5,getLastRow:()=>rows.length,getRange:(row,col,n)=>({getDisplayValues:()=>rows.slice(row-1,row-1+n),getValues:()=>rows.slice(row-1,row-1+n)})};};
 ctx.salaryBook_=()=>({salons:[{key:'a',rates:{B:140}}],grade:{p:'B'}});
 ctx.kpiPttHours_=()=> 'A';ctx.kpiReportDate_=()=>null;ctx.kpiSalonRow_=()=>null;ctx.kpiHeaderGroups_=()=>[];
 ctx.pttMultiplier_=(_input,base)=>({base,complete:true,coefficient:1.1,adjusted:base===null?null:base*1.1});
 const live=(role,earned)=>ctx.pttLive_({}, {roleTitle:role,key:'p'},earned,{month:12,year:2026});
 const q=live('ПТТ',20000);
 eq(q.adjusted,null);eq(q.protection.baseIfEligible,25200);eq(Math.round(q.protection.adjustedIfEligible),27720);
 eq(live('ПТТ',26000).base,26000);eq(live('СП',20000),null);
}
// Q42: seasonality belongs to the individual economic product payment only.
{
 const ctx=vm.createContext({...c,lcase_:v=>v.toLowerCase(),catFor_:()=> 'Стандарт'});
 const fn=name=>{const a=src.indexOf('function '+name+'(');return src.slice(a,src.indexOf('\n}',a)+2);};
 vm.runInContext(src.slice(src.indexOf('function bonusSeason_('),src.indexOf('const CARD_DEFS_')),ctx);
 vm.runInContext(src.split('\n').find(line=>line.startsWith('const GOLD_ = '))+fn('rowBonus_')+fn('bonusProtection_'),ctx);
 const gold=vm.runInContext('GOLD_',ctx);
 const rates={};
 for(const [label,rate] of [['Услуги | Настройки',0.1],['Страхование остальное / КСЖ /',0.1],['Тариф',100],[gold,60],['Абонемент',40],['Экстра-Sim',-40]])rates[label.toLowerCase()]={'Стандарт':rate};
 const table={rates,tariffs:{sim:{grp:'Тариф'},gold:{grp:gold,abon:'Абонемент'},extra:{grp:'Экстра-Sim'}}};
 for(const [d,season] of [['30.06.2026',1.1],['01.07.2026',0.9],['09.12.2026',0.9]]){
   const pay=(g,n,excl=0)=>ctx.rowBonus_({d,g,n,k:1000,s:'A'},{excl,serv:Number(g==='Услуги')},table);
   const services=pay('Услуги','Настройка'),sim=pay('Сим-карты','sim');
   eq(services,100*season);eq(pay('Страхование и защита','Защита'),100*season);
   eq(sim,100);eq(pay('Сим-карты','gold'),100);eq(pay('Сим-карты','extra'),-40);
   eq(pay('Сим-карты','sim',1),0);eq(pay('Финансовые продукты','Кредит'),3);
   eq(ctx.bonusProtection_(services+sim,2,140,true),280-(services+sim));
 }
}
// Q24: resolve seller grades only from the scoped monthly employee report.
{
 const ctx=vm.createContext({...c});
 vm.runInContext(src.slice(src.indexOf('function sellerGradeMap_('),src.indexOf('function salaryBook_(')),ctx);
 const h=['Сотрудник','Должность','Грейд'],row=v=>['Иванов','Продавец',v];
 const read=(...rows)=>ctx.sellerGradeMap_(h,rows)['иванов'];
 for(const [cell,g] of [['А','A'],['B','B'],['С','C'],[' a ','A'],['','C'],['Не определён','C'],['#N/A',null],['Рук',null],['D',null]])eq(read(row(cell)),g);
 eq(read(),undefined);eq(read(row('A'),row('А')),'A');eq(read(row('A'),row('B'),row('A')),null);
 eq(read(['Иванов','РТТ','A']),null);eq(read(row('A'),['Иванов','УТТ','Рук']),null);
 eq(ctx.sellerGradeMap_([...h,'Грейд'],[row('A')])['иванов'],undefined);
 let bookName='KPI ОСС Декабрь 26 (рабочая)',id='current',missing=false;
 ctx.kpiSpreadsheetIdRaw_=()=>id;ctx.cached_=(_key,_ttl,fn)=>fn();ctx.TTL_=60;
 ctx.SpreadsheetApp={openById:()=>({getName:()=>bookName})};
 ctx.sheetByName_=()=>missing?null:{getLastRow:()=>3,getLastColumn:()=>3,getRange:(r)=>({getDisplayValues:()=>r===2?[h]:[row('B')]})};
 eq(ctx.decemberSellerGrades_({})['иванов'],'B');
 bookName='KPI ОСС Декабрь 25';eq(ctx.decemberSellerGrades_({})['иванов'],undefined);
 bookName='KPI ОСС Декабрь 2026';missing=true;eq(ctx.decemberSellerGrades_({})['иванов'],undefined);
 id=null;eq(ctx.decemberSellerGrades_({})['иванов'],undefined);
}
// Q29/Q30: independent boundary table; no rounding of fact or percentage.
const q47Scales={sim:[[75,-10,-20],[90,-5,-10],[100,0,-5],[110,5,0],[120,10,5]],conversion:[[85,-5,-10],[100,0,-5],[110,5,0]],phones:[[70,-2.5,-5],[85,0,-2.5],[100,5,0],[120,10,5]],accserv:[[70,-5,-10],[85,0,-5],[100,5,0],[120,10,5]],insurance:[[70,-5,-10],[85,0,-5],[100,5,0]]};
for(const [key,thresholds] of Object.entries(q47Scales)){
 for(const [threshold,at,below] of thresholds){
  for(const off of [-1,0,1]){
   for(const creditClosed of [true,false,null]){
    let expected=off<0?below:at;
    if(key==='phones'&&threshold===70&&off<0)expected=creditClosed===true?-2.5:creditClosed===false?-5:null;
    const metric=c.pttMetric_(1000000,threshold*10000+off);
    const row=input=>c.pttMultiplier_(input,10000).rows.find(r=>r.key===key);
    eq(row({...full(),[key]:metric,creditClosed}).delta,expected);
    eq(row({...full(),[key]:m(threshold+off/10000),creditClosed}).delta,expected);
   }
  }
 }
}
for(const pct of [0,1,69.9999]){
 for(const creditClosed of [true,false,null,undefined,'true',1]){
  const expected=creditClosed===true?-2.5:creditClosed===false?-5:null;
  const out=c.pttMultiplier_({...full(),phones:m(pct),creditClosed},10000),row=out.rows[2];
  eq(row.delta,expected);eq(out.complete,expected!==null);
  if(expected===null){eq(row.min,-5);eq(row.max,-2.5);eq(out.adjusted,null);}
 }
}
for(const fact of [0,1,1000000]){
 const metric=c.pttMetric_(0,fact);eq(metric.pct,100);eq(metric.fact,fact);eq(metric.plan,0);
 for(const [key,expected] of [['sim',0],['conversion',0],['phones',5],['accserv',5],['insurance',5]]){
  const out=c.pttMultiplier_({...full(),[key]:metric,creditClosed:null},10000),row=out.rows.find(r=>r.key===key);
  eq(row.delta,expected);eq(row.next,null);eq(row.gap,null);eq(out.complete,true);
 }
 eq(c.pttProductMetric_(metric,m(80)).pct,80);
}
for(const [plan,fact] of [[0,null],[0,undefined],[0,-1],[0,NaN],[0,Infinity],[-1,0],[null,0],[NaN,1],[Infinity,1],[Number.MIN_VALUE,Number.MAX_VALUE]])eq(c.pttMetric_(plan,fact),null);
eq(c.pttProductMetric_(m(Number.MAX_VALUE),m(200)),null);
const q47ZeroPair=pair(groups(['Тел, руб',''],['План, руб','Факт, руб']),[0,0]);
eq(q47ZeroPair.pct,100);
eq(pair(groups(['Тел, руб',''],['План, руб','Факт, руб']),[0,'']),null);
for(const [p,expected] of [[99.9999,-2.5],[100,0],[100.0001,0]]){
 for(const operator of ['Т2','МФ','БЛН','МТС'])eq(c.pttMultiplier_({...full(),operator,focus:[m(p),m(100),m(100)]},10000).rows.at(-1).delta,expected);
}
// Q31: reconciled hours use canonical column D, not raw shop label or rounded totals.
{
 const h=['Магазин','Сотрудник','Факт','Магазин УТ','Итого'];
 const rates={salons:[{key:'a',rates:{A:155,B:140,C:125}},{key:'b',rates:{A:100,B:90,C:80}}],grade:{p:'B'}};
 const rows=(a,b,c0=0)=>[['RAW A','p',a,'A',a+b+c0],['RAW B','p',b,'B',a+b+c0],['RAW A2','p',c0,' a ',a+b+c0],['OTHER','q',999,'B',999]];
 for(const [a,b,c0] of [[120,60,40],[60,100,60],[1,2,0],[100,80,0],[90,90,1],[0,20,0],[179,0,0],[180,0,0],[181,0,0]]){
   const sum=a+b+c0,win=a+c0>b?'a':'b',winHours=Math.max(a+c0,b),rate=win==='a'?140:90;
   for(const ordered of [rows(a,b,c0),rows(a,b,c0).reverse()]){
     const result=c.pttHoursSummary_(h,ordered,'p');
     eq(result.salonKey,win);eq(result.hours,sum);eq(result.salonHours,winHours);eq(result.salonCount,b>0&&a+c0>0?2:1);
     eq(String(c.kpiPttHours_(h,ordered,'p')).trim().toLowerCase(),win);
     for(const delta of [-1,0,1]){
       const earned=Math.min(sum,180)*rate+delta;
       const p=c.pttProtectedSales_(earned,h,ordered,'p',win,rates);
       eq(p.hours,sum);eq(p.rate,rate);eq(p.topUpIfEligible,Math.max(0,-delta));eq(p.base,delta<0?null:earned);
     }
     eq(c.pttProtectedSales_(0,h,ordered,'p',win==='a'?'b':'a',rates).topUpIfEligible,null);
   }
 }
 const bad=[
  [],rows(90,90),rows(0,0),[['A','p',1,'A',2]],[['A','p',1,'',1]],[['A','p',1,'#N/A',1]],[['A','p',1,'A',null]],[['A','p',-1,'A',-1]],[['A','p','1','A',1]],[['A','p',NaN,'A',1]],[['A','p',Infinity,'A',1]],[['','p',1,'A',1]],[['A','p',3,'A',4],['a','p',1,'B',4]],[['A','p',3,'A',5],['B','p',1,'B',4]],[['A','p',1,'A',1],['B','p',null,'B',1]]
 ];
 for(const r of bad){eq(c.pttHoursSummary_(h,r,'p'),null);eq(c.kpiPttHours_(h,r,'p'),null);eq(c.pttProtectedSales_(100,h,r,'p','a',rates).topUpIfEligible,null);}
 eq(c.pttHoursSummary_(['Магазин','Сотрудник','Факт','Неизвестно','Итого'],rows(100,50),'p'),null);
 eq(c.pttHoursSummary_(h,rows(100,50),'absent'),null);
 eq(c.pttProtectedSales_(100,h,rows(100,50),'p','a',{...rates,grade:{p:'Рук'}}).topUpIfEligible,null);
 eq(c.pttProtectedSales_(100,h,rows(100,50),'p','a',{...rates,salons:[rates.salons[1]]}).topUpIfEligible,null);
 eq(c.pttProtectedSales_(100,h,rows(100,50),'p','a',{...rates,salons:[...rates.salons,rates.salons[0]]}).topUpIfEligible,null);
}
// Q32/Q33: independent SP bonus, no PTT multiplier, no partner KPI.
{
 const h=['Магазин','Сотрудник','Факт','Магазин УТ','Итого'];
 const work=c.pttHoursSummary_(h,[['Raw A','p',120,'A',180],['Raw B','p',60,'B',180]],'p');
 const metric=(passed,plan=100)=>({plan,fact:passed?plan:plan-1,verified:true,closed:true});
 const base={work,salonKey:'a',period:'2026-12',dov:{salonKey:'a',period:'2026-12',pct:90},sim1:metric(true),sim2:metric(true),services:metric(true),mnp:metric(true)};
 for(const dov of [true,false,null])for(const d1 of [true,false,null])for(const d2 of [true,false,null])for(const serv of [true,false,null])for(const mnp of [true,false,null]){
   const m=v=>v===null?null:metric(v);
   const out=c.spBonus_({...base,dov:dov===null?null:{...base.dov,pct:dov?90:89.9999},sim1:m(d1),sim2:m(d2),services:m(serv),mnp:m(mnp),partner:999999,multiplier:1.4,season:1.1,category:'Дота2'});
   const sim=d1===false||d2===false?0:d1===true&&d2===true?1000:null;
   const expected=[dov===null?null:dov?1000:0,sim,serv===null?null:serv?2000:0,mnp===null?null:mnp?2000:0];
   const complete=expected.every(x=>x!==null),subtotal=expected.reduce((a,b)=>a+(b??0),0),upper=subtotal+expected.reduce((s,v,i)=>s+(v===null?[1000,1000,2000,2000][i]:0),0);
   eq(out.budget,6000);eq(out.rows.length,4);eq(out.complete,complete);eq(out.confirmedSubtotal,subtotal);eq(out.upper,upper);eq(out.earned,complete?subtotal:null);
   for(let i=0;i<4;i++)eq(out.rows[i].earned,expected[i]);
 }
 for(const v of [0,89.9999,90,90.0001,100,-1,101,null,'90',NaN,Infinity]){
   const r=c.spBonus_({...base,dov:{...base.dov,pct:v}}).rows[0];
   eq(r.earned,Number.isFinite(v)&&v>=0&&v<=100?(v>=90?1000:0):null);
 }
 for(const invalid of [{salonKey:'b'},{period:'2026-11'},{work:null},{work:{...work,hours:0}},{work:{...work,salon:'B'}}]){
   const out=c.spBonus_({...base,...invalid});eq(out.complete,false);eq(out.earned,null);eq(out.confirmedSubtotal,0);eq(out.upper,6000);
 }
 for(const invalid of [{salonKey:'b'},{period:'2026-11'}])eq(c.spBonus_({...base,dov:{...base.dov,...invalid}}).rows[0].earned,null);
 for(const key of ['sim1','sim2','services','mnp']){
   for(const invalid of [{verified:false},{closed:false},{fact:null},{plan:null},{fact:-1},{plan:-1},{fact:'100'},{fact:NaN},{fact:Infinity}]){
     const out=c.spBonus_({...base,[key]:{...base[key],...invalid}});eq(out.earned,null);eq(out.complete,false);
   }
   const out=c.spBonus_({...base,[key]:metric(true,0)});eq(out.earned,6000);
 }
 for(const key of ['sim1','sim2','mnp'])eq(c.spBonus_({...base,[key]:{...base[key],fact:100.5}}).earned,null);
 eq(c.spBonus_({...base,services:{...base.services,fact:99.9999}}).earned,4000);
 eq(c.spBonus_({...base,services:{...base.services,fact:100.0001}}).earned,6000);
}
// Q32/Q33 source adapter: observed data is not automatically earned bonus.
{
 const h=['Магазин','Сотрудник','Факт','Магазин УТ','Итого'];
 const work=c.pttHoursSummary_(h,[['Raw A','p',120,'A',180],['Raw B','p',60,'B',180]],'p');
 const plan=[['ТМ','Бренд','Салон','SIM-карты 1 декада','SIM-карты 2 декада','SIM-карты итого за вычетом некорр ПД','MNP','Услуги'],['T','Т2','A',20,30,100,10,2000]];
 const fixtures=(day)=>{
   const date=String(day).padStart(2,'0')+'.12.2026';
   const eco=[[date],['','','','','Услуги',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План, руб','Факт, руб'],[],['T','Т2','A','001',2000,2500]];
   const op=[[date,null,null,null,null,null,null,null,null,null,null,null,day],[],[],['','','','','1 декада','','2 декада','','Итого','','MNP','',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План','Факт','План','Факт','План','Факт','План','Факт','Прогноз,%'],[],['T','Т2','A','001',20,25,30,35,100,70,10,12,1]];
   const pri=[['','',day],['MNP по ТТ'],['Код ТТ','Портации Факт','Заявки Факт'],['001',12,20]];
   return {eco,op,calendar:{date,day,dim:31,issues:[]},primary:{t2Mnp:pri,headers:{t2:pri}}};
 };
 for(const day of [1,9,10,19,20,30,31]){
   const f=fixtures(day),data=c.spSource_(work,plan,f.eco,f.op,f.calendar,f.primary),out=c.spBonus_(data);
   eq(data.salonKey,'a');eq(data.observed.sim1.plan,20);eq(data.observed.sim1.fact,25);eq(data.observed.sim2.fact,35);
   eq(data.observed.services.plan,2000);eq(data.observed.services.fact,2500);
   eq(data.observed.sim1.closed,day>=10);eq(data.observed.sim2.closed,day>=20);eq(data.observed.services.closed,day===31);
   eq(data.observed.sim1.verified,false);eq(data.observed.sim2.verified,false);eq(data.observed.services.verified,false);
   eq(data.observed.mnp.verified,true);eq(data.observed.mnp.fact,12);eq(data.observed.mnp.closed,day===31);
   eq(out.earned,null);eq(out.confirmedSubtotal,day===31?2000:0);eq(out.upper,6000);
 }
 const f=fixtures(31);
 const read=(x=f,w=work,p=plan)=>c.spSource_(w,p,x.eco,x.op,x.calendar,x.primary);
 for(const calendar of [{...f.calendar,date:'31.11.2026'},{...f.calendar,date:'30.12.2026'},{...f.calendar,day:30},{...f.calendar,dim:30},{...f.calendar,issues:['bad']},null]){
   const out=read({...f,calendar});eq(Object.keys(out.observed).length,0);eq(c.spBonus_(out).earned,null);
 }
 for(const change of [g=>g[4][3]='002',g=>g[4][1]='МТС',g=>g.push(g[4]),g=>g[0][0]='30.12.2026']){
   const eco=copyMoney(f.eco);change(eco);const out=read({...f,eco});eq(Object.keys(out.observed).length,0);eq(c.spBonus_(out).earned,null);
 }
 for(const change of [g=>g[3][1]=0,g=>g[0][2]=30,g=>g[3][0]='002',g=>g.push(g[3]),g=>g[2][1]='Заявки Факт']){
   const pri=copyMoney(f.primary.t2Mnp);change(pri);const out=read({...f,primary:{t2Mnp:pri,headers:{t2:pri}}});eq(out.observed.mnp.verified,false);eq(c.spBonus_(out).confirmedSubtotal,0);
 }
 eq(Object.keys(read(f,null).observed).length,0);
 eq(Object.keys(read(f,{...work,salon:'B',salonKey:'b'}).observed).length,0);
 const ctx=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function spLive_('),src.indexOf('function sellerData_(')),ctx);
 const user={roleTitle:'СП',key:'p',manager:false},cal={year:2026,month:12},access=[user];
 let idReads=0,opens=0,mode='';
 const book={getName:()=>mode==='wrongMonth'?'KPI ОСС ноябрь 26':'KPI ОСС декабрь 26'};
 ctx.kpiSpreadsheetIdRaw_=()=>++idReads>1&&mode==='changed'?'other':'id';
 ctx.SpreadsheetApp={openById:()=>{opens++;return book}};
 const hours=[h,['Raw A','p',120,'A',180],['Raw B','p',60,'B',180]];
 ctx.sheetByName_=(source,name)=>{eq(source,book);eq(name,'Рабочее время сотрудников');return {getLastRow:()=>hours.length,getRange:(row,col,n,width)=>{eq(row,1);eq(col,1);eq(n,hours.length);eq(width,5);return {getValues:()=>hours}}};};
 ctx.rutFreshGrid_=(_book,name)=>name==='План'?plan:name==='Экономические KPI'?f.eco:f.op;
 ctx.Utilities={formatDate:()=>f.calendar.date};ctx.kpiResultCalendar_=()=>f.calendar;
 ctx.rutReadPrimary_=()=>f.primary.t2Mnp;ctx.readOperatorDateHeaders_=()=>f.primary.headers;ctx.spReadBlnMnp_=()=>[];
 ctx.readAccessRaw_=()=>mode==='revoked'?[]:access;
 const ss={getSpreadsheetTimeZone:()=> 'Europe/Moscow'};
 for(const roleTitle of ['ПТТ','ТМ','РТТ','УТТ',''])eq(ctx.spLive_(ss,{...user,roleTitle},cal,access),null);
 eq(ctx.spLive_(ss,user,cal,[user,user]),null);eq(ctx.spLive_(ss,{...user,manager:true},cal,access),null);eq(opens,0);
 eq(ctx.spLive_(ss,user,{year:2026,month:11},access).earned,null);eq(opens,0);
 const run=m=>{mode=m;idReads=0;return ctx.spLive_(ss,user,cal,access)};
 const ok=run('');eq(ok.salon,'A');eq(ok.confirmedSubtotal,2000);eq(ok.earned,null);eq(ok.payrollConfirmed,false);
 eq(run('wrongMonth').observed.mnp,undefined);eq(run('changed').observed.mnp,undefined);eq(run('revoked'),null);
 eq(src.includes('out.spBonus=spLive_(ss,user,readScheduleRaw_(ss).cal,access)'),true);
}
// Q33 DOV storage: versioned, atomic, scoped and role-gated.
{
 const scope={period:'2026-12',bookId:'id',code:'001',salon:'A',salonKey:'a'},at='2026-12-10T00:00:00.000Z';
 let state=c.spDovState_(null,scope);
 eq(state.revision,0);eq(state.pct,null);
 for(const pct of [0,89.9999,90,100,null,92]){
   const prev=state,next=c.spDovChange_(state,scope,pct,state.revision,'tm',at);
   eq(next.ok,true);state=next.state;eq(state.revision,prev.revision+1);eq(state.pct,pct);eq(state.history.at(-1).before,prev.pct);eq(state.history.at(-1).after,pct);
   eq(c.spDovState_(JSON.stringify(state),scope).pct,pct);
 }
 for(const v of [-1,101,NaN,Infinity,'90',undefined,{},true])eq(c.spDovChange_(state,scope,v,state.revision,'tm',at).error,'bad_value');
 for(const rev of [-1,0,1,7,NaN,'6',null])eq(c.spDovChange_(state,scope,50,rev,'tm',at).error,'revision_conflict');
 eq(c.spDovChange_(state,scope,92,state.revision,'tm',at).unchanged,true);
 eq(c.spDovChange_(state,scope,90,state.revision,'',at).error,'bad_context');
 eq(c.spDovChange_(state,scope,90,state.revision,'tm','bad').error,'bad_context');
 for(const raw of ['bad','{}','null',JSON.stringify({...state,pct:101}),JSON.stringify({...state,revision:99}),JSON.stringify({...state,history:[]}),JSON.stringify({...state,history:state.history.map((v,i)=>i===1?{...v,before:99}:v)})])eq(c.spDovState_(raw,scope),null);
 for(const key of ['bookId','period','code','salonKey'])eq(c.spDovState_(JSON.stringify(state),{...scope,[key]:'other'}),null);
 const ctx=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function spDovRoute_('),src.indexOf('function sellerData_(')),ctx);
 const store=new Map();let writes=0,unlocks=0,locks=0,mode='',authCalls=0,scopeCalls=0,role='ТМ',manager=true;
 ctx.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='SP_DOV_ENABLED'?(mode==='disabled'?'0':'1'):store.get(k)??null,setProperty:(k,v)=>{writes++;store.set(k,v)}})};
 ctx.ss_=()=>({});ctx.sessionUser_=(_ss,_token,context)=>{authCalls++;if(mode==='noauth'||mode==='revoked'&&authCalls>1)return null;const u={key:'tm',roleTitle:role,manager};context.access=mode==='duplicate'?[u,u]:[u];return u;};
 ctx.spDovScope_=(_ss,code)=>{scopeCalls++;if(code!=='001')return null;return mode==='changed'&&scopeCalls>1?{...scope,bookId:'new'}:scope;};
 ctx.spDovTerritory_=()=>mode!=='foreign'&&!(mode==='transfer'&&authCalls>1);
 ctx.LockService={getScriptLock:()=>({tryLock:()=>{locks++;return mode!=='busy'},releaseLock:()=>unlocks++})};
 const get={action:'sp_dov_get',token:'t',period:'2026-12',code:'001'},save={...get,action:'sp_dov_save',pct:90,revision:0};
 const run=(req=get,m='')=>{mode=m;authCalls=scopeCalls=0;return ctx.spDovRoute_(req)};
 for(const [req,m,error] of [[get,'disabled','feature_disabled'],[get,'noauth','auth'],[get,'duplicate','forbidden'],[{...get,period:'2026-11'},'','bad_request'],[{...get,code:'002'},'','scope_unavailable'],[save,'busy','busy'],[save,'revoked','forbidden'],[save,'changed','scope_changed'],[{...save,pct:'90'},'','bad_value'],[{...save,revision:-1},'','bad_value']])eq(run(req,m).error,error);
 for(const r of ['СП','ПТТ','РТТ','УТТ','']){role=r;eq(run(save).error,'forbidden');}
 role='ТМ';manager=false;eq(run(save).error,'forbidden');manager=true;eq(writes,0);
 eq(run(save,'foreign').error,'forbidden');eq(run(save,'transfer').error,'scope_changed');eq(writes,0);
 eq(run().pct,null);eq(run().revision,0);eq(run(save).pct,90);eq(writes,1);
 eq(run(save).error,'revision_conflict');eq(writes,1);eq(run({...save,revision:1}).revision,1);eq(writes,1);
 eq(run({...save,revision:1,pct:null}).pct,null);eq(writes,2);eq(run().revision,2);eq(run().payrollConfirmed,false);
 eq(JSON.parse([...store.values()][0]).history.length,2);eq(unlocks,locks-1);
 eq(src.includes("req.action === 'sp_dov_get' || req.action === 'sp_dov_save'"),true);
}
// Q33 actual canonical scope resolver, not the mocked route dependency.
{
 const ctx=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function spDovScope_('),src.indexOf('function spDovRoute_(')),ctx);
 const plan=[['ТМ','Бренд','Салон'],['T','Т2','A']];
 const eco=[[],['ТМ','Бренд','Наименование ТТ','Код ТТ'],[],['T','Т2','A','001']];
 const op=copyMoney(eco);
 let p=plan,e=eco,o=op,name='KPI ОСС Декабрь 26 (рабочая)',cal={year:2026,month:12},id='id';
 ctx.kpiSpreadsheetIdRaw_=()=>id;ctx.SpreadsheetApp={openById:()=>({getName:()=>name})};ctx.readScheduleRaw_=()=>({cal});
 ctx.rutFreshGrid_=(_book,s)=>s==='План'?p:s==='Экономические KPI'?e:o;
 const read=(code='001')=>ctx.spDovScope_({},code);
 const valid=read();eq(valid.code,'001');eq(valid.period,'2026-12');eq(valid.salon,'A');eq(valid.salonKey,'a');eq(valid.bookId,'id');
 for(const code of [1,'1',' 001','001 ','#N/A','',null,'undefined','—','x'.repeat(81)])eq(read(code),null);
 name='KPI ОСС Ноябрь 26';eq(read(),null);name='KPI ОСС Декабрь 26';
 cal={year:2026,month:11};eq(read(),null);cal={year:2026,month:12};
 id=null;eq(read(),null);id='id';
 for(const change of [g=>g[3][3]='002',g=>g[3][1]='МТС',g=>g.push(g[3]),g=>g[3][2]='B']){o=copyMoney(op);change(o);eq(read(),null);}o=op;
 e=copyMoney(eco);e.push(e[3]);eq(read(),null);e=eco;
 p=copyMoney(plan);p[1][1]='МТС';eq(read(),null);
 const scope={period:'2026-12',bookId:'id',code:'001',salon:'A',salonKey:'a'},at='2026-12-10T00:00:00Z';
 let state=c.spDovState_(null,scope);
 for(let i=0;i<40;i++){const next=c.spDovChange_(state,scope,i,state.revision,'tm',at);eq(next.ok,true);state=next.state;}
 eq(c.spDovChange_(state,scope,41,state.revision,'tm',at).error,'history_limit');
 eq(c.spDovChange_(c.spDovState_(null,scope),scope,90,0,'я'.repeat(4000),at).error,'history_limit');
}
// Q33 v52: read through current DOV state, without exposing audit metadata to SP.
{
 const scope={period:'2026-12',bookId:'id',code:'001',salon:'A',salonKey:'a'},at='2026-12-10T00:00:00Z';
 const data={period:scope.period,code:scope.code,salonKey:'a',work:{salon:'A',salonKey:'a',hours:100}};
 const ctx=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function spDovKey_('),src.indexOf('function sellerData_(')),ctx);
 const store=new Map();let enabled=true,writes=0,reads=0,mode='';
 ctx.PropertiesService={getScriptProperties:()=>({getProperty:k=>{if(k==='SP_DOV_ENABLED')return enabled?'1':'0';reads++;return store.get(k)??null;},setProperty:(k,v)=>{writes++;store.set(k,v)}})};
 const key=ctx.spDovKey_(scope);eq(key,'sp:dov:v1:id:2026-12:001');
 eq(ctx.spDovKey_({...scope,code:'1'})===key,false);
 const read=(d=data,id='id')=>ctx.spDovForBonus_(d,id);
 eq(read().status,'missing');eq(read().value,null);
 let state=ctx.spDovState_(null,scope);
 for(const pct of [0,89.9999,90,100,null,92]){
   state=ctx.spDovChange_(state,scope,pct,state.revision,'tm',at).state;store.set(key,JSON.stringify(state));
   const out=read();eq(out.status,pct===null?'missing':'recorded');eq(out.value?.pct??null,pct);
   eq(out.value?.actor,undefined);eq(out.value?.history,undefined);
   const bonus=c.spBonus_({...data,dov:out.value});eq(bonus.rows[0].earned,pct===null?null:pct>=90?1000:0);
 }
 for(const change of [{code:'002'},{period:'2026-11'},{salonKey:'b'},{work:null},{work:{...data.work,salonKey:'b'}}]){
   const out=read({...data,...change});eq(out.value,null);eq(c.spBonus_({...data,dov:out.value}).rows[0].earned,null);
 }
 eq(read(data,'other').value,null);
 enabled=false;const before=reads;eq(read().status,'disabled');eq(reads,before);enabled=true;
 store.set(key,'bad');eq(read().status,'state_invalid');store.set(key,JSON.stringify(state));
 ctx.ss_=()=>({});let role='ТМ',manager=true,authCalls=0,scopeCalls=0;
 ctx.sessionUser_=(_ss,_token,context)=>{authCalls++;if(mode==='revoked'&&authCalls>1)return null;const u={key:'tm',roleTitle:role,manager};context.access=[u];return u;};
 ctx.spDovScope_=()=>{scopeCalls++;return mode==='changed'&&scopeCalls>1?{...scope,bookId:'other'}:scope;};
 ctx.spDovTerritory_=()=>mode!=='foreign'&&!(mode==='transfer'&&authCalls>1);
 ctx.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>{}})};
 const req={action:'sp_dov_history',token:'t',period:'2026-12',code:'001'};
 const run=(m='')=>{mode=m;authCalls=scopeCalls=0;return ctx.spDovRoute_(req);};
 const audit=run();eq(audit.ok,true);eq(audit.history.length,6);eq(audit.history[0].before,null);eq(audit.history[0].after,0);eq(audit.history.at(-1).after,92);eq(audit.history[0].actor,'tm');eq(audit.history[0].at,at);eq(audit.historyLimit,40);eq(audit.revision,6);eq(writes,0);
 for(const r of ['СП','ПТТ','РТТ','УТТ','']){role=r;eq(run().error,'forbidden');}
 role='ТМ';manager=false;eq(run().error,'forbidden');manager=true;
 eq(run('revoked').error,'forbidden');eq(run('changed').error,'scope_changed');
 eq(run('foreign').error,'forbidden');eq(run('transfer').error,'scope_changed');
 enabled=false;eq(run().error,'feature_disabled');enabled=true;
 eq(writes,0);
 eq(src.includes("req.action === 'sp_dov_history'"),true);
 const dataCode=src.slice(src.indexOf('function data_(req)'),src.indexOf('function installTrigger()'));
 eq(dataCode.indexOf('delete out.spBonus;')>dataCode.indexOf('cached_(accessRevision'),true);
 eq(dataCode.includes("if(user.roleTitle==='СП'&&!user.manager)out.spBonus=spLive_(ss,user,readScheduleRaw_(ss).cal,access)"),true);
 eq(src.slice(src.indexOf('function sellerData_('),src.indexOf('function primarySalon_(')).includes('spBonus: spLive_'),false);
}
// v54: Beeline primary portations must be unique, dated, and reconciled with the summary.
{
 const date='09.12.2026',calendar={date,day:9,dim:31,issues:[]};
 const g=[[null,null,6],['факт','Перенос номера',''],['Код ТТ (формула)','Код точки продаж','Кол-во портаций'],['A','dealer-1',4]];
 const h=c.spBlnMnpBlock_(g);eq(h.start,1);eq(h.width,3);
 const shifted=g.map(r=>['','',...r]);eq(c.spBlnMnpBlock_(shifted).start,3);
 const dup=g.map(r=>[...r,...r]);eq(c.spBlnMnpBlock_(dup),null);
 for(const [d,valid] of [[1,true],[6,true],[9,true],[10,false],[30,false],['06.12.2026',true],['06.11.2026',false],[null,false]]){
   const x=copyMoney(g);x[0][2]=d;const r=c.spBlnMnp_(x,'A',calendar);
   eq(!!r,valid);if(valid)eq(r.fact,4);
 }
 for(const v of [0,4,10,-1,1.5,null,'4',NaN,Infinity]){
   const x=copyMoney(g);x[3][2]=v;const r=c.spBlnMnp_(x,'A',calendar);
   eq(r?.fact??null,Number.isSafeInteger(v)&&v>=0?v:null);
 }
 eq(c.spBlnMnp_(g,'B',calendar),null);eq(c.spBlnMnp_([...g,g[3]],'A',calendar),null);
 for(const [i,j,v] of [[1,0,'заявки'],[2,2,'Заявки'],[3,1,''],[3,1,'#N/A']]){
   const x=copyMoney(g);x[i][j]=v;eq(c.spBlnMnp_(x,'A',calendar),null);
 }
 const work={salon:'A',salonKey:'a',hours:100};
 const p=[['ТМ','Бренд','Салон','SIM-карты 1 декада','SIM-карты 2 декада','SIM-карты итого за вычетом некорр ПД','MNP','Услуги'],['T','БЛН','A',20,30,100,10,2000]];
 for(const d of [9,20,31]){
   const date=String(d).padStart(2,'0')+'.12.2026',cal={date,day:d,dim:31,issues:[]};
   const e=[[date],['','','','','Услуги',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План, руб','Факт, руб'],[],['T','БЛН','A','001',2000,2500]];
   const o=[[date],[],[],['','','','','1 декада','','2 декада','','Итого','','MNP','',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План','Факт','План','Факт','План','Факт','План','Факт','Прогноз,%'],[],['T','БЛН','A','001',20,25,30,35,100,70,10,12,1]];
   for(const [fact,day,expected] of [[12,d,true],[12,d-1,true],[11,d,false],[null,d,false],[12,d+1,false]]){
     const x=copyMoney(g);x[0][2]=day;x[3][2]=fact;
     const r=c.spSource_(work,p,e,o,cal,{blnMnp:x}),b=c.spBonus_(r);
     eq(r.observed.mnp.verified,expected);
     eq(r.observed.mnp.closed,expected&&d===31&&day===31 || !expected&&fact===11&&d===31&&day===31);
     eq(b.confirmedSubtotal,expected&&d===31&&day===31?2000:0);
     eq(b.earned,null);eq(r.observed.services.verified,false);eq(r.observed.sim1.verified,false);
   }
 }
}
vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),c);
// Q34: no cross-territory access, no implicit inheritance of the TM dashboard.
{
 const h=['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер'];
 const tm={key:'иванов иван',roleTitle:'ТМ',manager:true},tm2={key:'петров петр',roleTitle:'ТМ',manager:true},sp={key:'сп сотрудник',roleTitle:'СП',manager:false};
 const access=[tm,tm2,sp],g=[h,['001','A','A','Т2','Иванов'],['002','B','B','МТС','Иванов Иван'],['003','C','C','БЛН','Петров'],['','D','D','МФ','Иванов'],['005','E','E','Т2','Другой']];
 const index=c.q34Territory_(g,access);
 eq(index.valid,true);eq(index.shops.length,4);eq(index.issues.length,1);eq(index.shops.find(x=>x.key==='d').code,null);
 const work={salon:'A',salonKey:'a',hours:100};
 const scope=(u=sp,w=work,i=index,a=access)=>c.q34UserScope_(i,a,u,w);
 eq(scope().owner,tm.key);eq(scope().shops.map(x=>x.key).join(','),'a,b,d');
 eq(scope(tm,null).shops.length,3);eq(scope(tm2,null).shops.map(x=>x.key).join(','),'c');
 eq(scope(sp,{salon:'C',salonKey:'c',hours:100}).owner,tm2.key);
 for(const w of [null,{...work,hours:0},{...work,salon:'B'},{...work,salonKey:'c'},{salon:'E',salonKey:'e',hours:1}])eq(scope(sp,w),null);
 for(const roleTitle of ['ПТТ','РТТ','УТТ',''])eq(scope({...sp,roleTitle}),null);
 eq(scope(sp,work,index,[...access,sp]),null);
 eq(scope(sp,work,index,access.filter(x=>x!==sp)),null);
 const amb=c.q34Territory_(g,[...access,{...tm,key:'иванов сергей'}]);
 eq(amb.shops.some(s=>s.key==='a'),false);eq(amb.shops.some(s=>s.key==='b'),true);
 const dup=c.q34Territory_([...g,['099','A','A','Т2','Петров']],access);
 eq(dup.shops.some(s=>s.key==='a'),false);
 const codeDup=c.q34Territory_([...g,['001','Z','Z','Т2','Петров']],access);
 eq(codeDup.shops.find(s=>s.key==='a').code,null);
 eq(c.q34Territory_([h.slice(0,4)],access).valid,false);
 eq(c.q34Territory_([['Код ТТ','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер']],access).valid,false);
 const now=1000,grant={target:sp.key,owner:tm.key,revoked:false,until:2000,sections:['dayres','dayplan'],shopKeys:['a','b']};
 const guest=(x=grant,section='dayres',w=work,u=sp,a=access,i=index,t=now)=>c.q34GuestScope_(i,a,u,w,x,t,section);
 for(const section of ['dayres','dayplan']){const v=guest(grant,section);eq(v.owner,tm.key);eq(v.shops.map(s=>s.key).join(','),'a,b');eq(v.section,section);eq(v.until,2000);}
 for(const section of ['dl','bonus','teambonus','analytics','reports','vmr','cards','links','access','auth_log',''])eq(guest(grant,section),null);
 for(const change of [{target:'other'},{owner:tm2.key},{revoked:true},{revoked:undefined},{until:1000},{until:999},{until:NaN},{until:'2000'},{sections:[]},{sections:['dayres','dl']},{sections:['dayplan']},{shopKeys:[]},{shopKeys:['a','a']},{shopKeys:['a','c']},{shopKeys:['unknown']},{shopKeys:null}])eq(guest({...grant,...change}),null);
 eq(guest(grant,'dayres',{salon:'C',salonKey:'c',hours:100}),null);
 eq(guest(grant,'dayres',work,{...sp,roleTitle:'ПТТ'}),null);
 eq(guest(grant,'dayres',work,sp,access.filter(u=>u!==sp)),null);
 eq(guest(grant,'dayres',work,sp,access,index,2000),null);
}
// Q34 v56: fresh server identity and grant scope only, never legacy TM data.
{
 const h=['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер'];
 const tm={key:'иванов иван',roleTitle:'ТМ',manager:true},tm2={key:'петров петр',roleTitle:'ТМ',manager:true},sp={key:'сп сотрудник',roleTitle:'СП',manager:false};
 const access=[tm,tm2,sp],g=[h,['001','A','A','Т2','Иванов'],['002','B','B','МТС','Иванов'],['003','C','C','БЛН','Петров']];
 const hours=[['Магазин','Сотрудник','Факт','Магазин УТ','Итого'],['Raw A',sp.key,120,'A',180],['Raw B',sp.key,60,'B',180]];
 const ctx=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),ctx);
 const now=Date.now(),grant={bookId:'id',period:'2026-12',target:sp.key,owner:tm.key,revoked:false,until:now+600000,sections:['dayres','dayplan'],shopKeys:['a','b'],revision:1};
 grant.history=[{...grant,actor:grant.owner,action:'issue',at:now}];
 let user=sp,rows=g,people=access,mode='',reads=0,opens=0,auths=0,writes=0,enabled=true,raw=JSON.stringify(grant);
 const props={getProperty:k=>k==='Q34_GUEST_ENABLED'?(enabled?'1':'0'):k===ctx.q34GrantKey_('id',sp.key)?raw:null,setProperty:()=>{writes++;}};
 ctx.PropertiesService={getScriptProperties:()=>props};
 ctx.ss_=()=>({});
 ctx.sessionUser_=(_ss,_token,info)=>{auths++;info.access=people;return mode==='logout'&&auths>1?null:user;};
 ctx.kpiSpreadsheetIdRaw_=()=>++reads>1&&mode==='bookchange'?'other':'id';
 ctx.SpreadsheetApp={openById:()=>{opens++;return {getName:()=>mode==='wrongbook'?'KPI ОСС Ноябрь 26':'KPI ОСС Декабрь 26 (рабочая)'};}};
 ctx.readScheduleRaw_=()=>({cal:{year:2026,month:mode==='wrongmonth'?11:12}});
 ctx.rutFreshGrid_=(_book,name,display)=>{eq(name,'Сопоставления');eq(display,true);return mode==='transfer'&&auths>1?[h,['001','A','A','Т2','Петров'],...g.slice(2)]:rows;};
 ctx.sheetByName_=(_book,name)=>{eq(name,'Рабочее время сотрудников');return {getLastRow:()=>hours.length,getRange:(r,col,n,w)=>{eq(r,1);eq(col,1);eq(n,hours.length);eq(w,5);return {getValues:()=>hours};}};};
 const request={action:'q34_scope_get',token:'t',section:'dayres'};
 const run=(r=request,m='')=>{mode=m;reads=auths=0;return ctx.q34ScopeRoute_(r);};
 enabled=false;eq(run().error,'feature_disabled');eq(opens,0);enabled=true;
 eq(run({...request,section:'bonus'}).error,'forbidden');eq(opens,0);
 eq(run({...request,token:''}).error,'auth');eq(opens,0);
 for(const section of ['dayres','dayplan']){
   const x=run({...request,section,owner:tm2.key,shopKeys:['c'],role:'ТМ',bookId:'other'});
   eq(x.ok,true);eq(x.scopeOnly,true);eq(x.section,section);eq(x.salons.map(s=>s.name).join(','),'A,B');
   eq(x.owner,undefined);eq(x.history,undefined);eq(x.bookId,undefined);eq(x.tmData,undefined);
 }
 eq(run(request,'logout').error,'auth');
 eq(run(request,'transfer').error,'scope_changed');
 eq(run(request,'bookchange').error,'scope_unavailable');
 eq(run(request,'wrongbook').error,'source_unavailable');
 eq(run(request,'wrongmonth').error,'source_unavailable');
 for(const change of [{target:'other'},{bookId:'other'},{period:'2026-11'},{revision:0},{owner:tm2.key},{revoked:true},{until:now-1},{shopKeys:['c']},{sections:['dayres','bonus']}]){raw=JSON.stringify({...grant,...change});eq(run().error,'forbidden');}
 for(const invalid of [null,'bad','{}']){raw=invalid;eq(run().error,'forbidden');}raw=JSON.stringify(grant);
 people=[...access,sp];eq(run().error,'forbidden');people=access;
 user={...sp,roleTitle:'ПТТ'};eq(run().error,'forbidden');
 user=tm;const x=run();eq(x.ok,true);eq(x.until,null);eq(x.salons.map(s=>s.name).join(','),'A,B');
 user=tm2;eq(run().salons.map(s=>s.name).join(','),'C');
 eq(writes,0);eq(src.includes("req.action === 'q34_scope_get'"),true);
}
// Q34 v57: scoped grant administration, atomic history and capacity for revocation.
{
 const tm={key:'tm one',roleTitle:'ТМ',manager:true},sp={key:'sp one',roleTitle:'СП',manager:false};
 const now=Date.now(),ctx0={user:tm,bookId:'id',period:'2026-12'},target={target:sp.key,work:{salonKey:'a'},scope:{owner:tm.key,shops:[{key:'a',name:'A',code:'001',brand:'т2'},{key:'b',name:'B',code:'002',brand:'мтс'}]}};
 const issue={action:'q34_grant_issue',revision:0,until:now+86400000,sections:['dayres','dayplan'],shopKeys:['b','a']};
 const empty=c.q34AdminState_(null,'id',sp.key);eq(empty.revision,0);
 const result=c.q34AdminChange_(empty,ctx0,target,issue,now),state=result.state;
 eq(result.ok,true);eq(state.revision,1);eq(state.shopKeys.join(','),'a,b');eq(state.history[0].actor,tm.key);eq(state.history[0].action,'issue');eq(c.q34AdminState_(JSON.stringify(state),'id',sp.key).revision,1);
 for(const change of [{revision:1},{revision:'0'}])eq(c.q34AdminChange_(empty,ctx0,target,{...issue,...change},now).error,'revision_conflict');
 for(const change of [{until:now},{until:now+61*86400000},{until:'10000'},{sections:[]},{sections:['dayres','dl']},{sections:['dayres','dayres']},{shopKeys:[]},{shopKeys:['c']},{shopKeys:['a','a']}])eq(c.q34AdminChange_(empty,ctx0,target,{...issue,...change},now).error,'bad_scope');
 const revoked=c.q34AdminChange_(state,ctx0,target,{action:'q34_grant_revoke',revision:1},now+1).state;
 eq(revoked.revoked,true);eq(revoked.revision,2);eq(revoked.history[1].action,'revoke');
 eq(c.q34AdminChange_(revoked,ctx0,target,{action:'q34_grant_revoke',revision:2},now+2).unchanged,true);
 eq(c.q34AdminChange_(empty,ctx0,target,{action:'q34_grant_revoke',revision:0},now).error,'forbidden');
 for(const raw of ['bad','{}',JSON.stringify({...state,history:[]}),JSON.stringify({...state,revoked:true}),JSON.stringify({...state,history:[{...state.history[0],actor:'other'}]})])eq(c.q34AdminState_(raw,'id',sp.key),null);
 const other={...ctx0,user:{...tm,key:'tm two'}},newTarget={...target,scope:{...target.scope,owner:'tm two'}};
 eq(c.q34AdminResponse_(state,other,newTarget,now).grant,null);eq(c.q34AdminResponse_(state,other,newTarget,now).history.length,0);
 const replacement=c.q34AdminChange_(state,other,newTarget,{...issue,revision:1},now+1).state;
 eq(replacement.owner,'tm two');eq(replacement.history.length,2);eq(c.q34AdminResponse_(replacement,other,newTarget,now).history.length,1);
 let full=empty,stopped=false;
 for(let i=0;i<41;i++){const x=c.q34AdminChange_(full,ctx0,target,{...issue,revision:full.revision},now+i);if(!x.ok){eq(x.error,'history_limit');stopped=true;break;}full=x.state;}
 eq(stopped,true);eq(c.q34AdminChange_(full,ctx0,target,{action:'q34_grant_revoke',revision:full.revision},now+50).ok,true);
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 let raw=null,writes=0,mode='',calls=0,release=0,actor=tm;
 v.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_GUEST_ENABLED'?(mode==='disabled'?'0':'1'):raw,setProperty:(_k,value)=>{writes++;raw=value;}})};
 v.ss_=()=>({});v.q34FreshContext_=()=>{calls++;return {...ctx0,user:mode==='revoked'&&calls>1?sp:actor}};
 v.q34AdminTarget_=(_ss,_ctx,k)=>k===sp.key?(mode==='moved'&&calls>1?null:target):null;
 v.LockService={getScriptLock:()=>({tryLock:()=>mode!=='busy',releaseLock:()=>release++})};
 const get={action:'q34_grant_get',token:'t',target:sp.key},save={...get,...issue},run=(r=get,m='')=>{calls=0;mode=m;return v.q34AdminRoute_(r);};
 eq(run(get,'disabled').error,'feature_disabled');eq(run({...get,target:'other'}).error,'forbidden');eq(run(save,'busy').error,'busy');eq(run(save,'moved').error,'scope_changed');eq(run(save,'revoked').error,'scope_changed');
 actor=sp;eq(run(save).error,'forbidden');actor=tm;eq(writes,0);
 eq(run().revision,0);eq(run(save).grant.active,true);eq(writes,1);eq(run(save).error,'revision_conflict');eq(writes,1);
 eq(run({...get,action:'q34_grant_revoke',revision:1}).grant.revoked,true);eq(writes,2);
 eq(run().history.length,2);eq(run({...get,action:'q34_grant_revoke',revision:2}).revision,2);eq(writes,2);
 eq(v.q34GrantRead_({getProperty:()=>raw},'id',sp.key).revoked,true);
 eq(v.q34GrantRead_({getProperty:()=>JSON.stringify({...state,history:[]})},'id',sp.key),null);
 eq(src.includes("'q34_grant_get','q34_grant_issue','q34_grant_revoke'"),true);
}
// Q34 v58b: DOV uses canonical territory even when guest mode is disabled.
{
 const v=vm.createContext({...c});
 vm.runInContext(src.slice(src.indexOf('function spDovTerritory_('),src.indexOf('function sellerData_(')),v);
 const h=['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер'];
 const tm={key:'иванов иван',roleTitle:'ТМ',manager:true},other={key:'петров петр',roleTitle:'ТМ',manager:true};
 const access=[tm,other],base=[h,['001','A','A','Т2','Иванов'],['002','B','B','МТС','Петров'],['','C','C','БЛН','Иванов']];
 let rows=base,id='id',reads=0,mode='';
 v.SpreadsheetApp={openById:k=>{eq(k,'id');return {};}};v.kpiSpreadsheetIdRaw_=()=>++reads>1&&mode==='changed'?'other':id;
 v.rutFreshGrid_=(_book,name,display)=>{eq(name,'Сопоставления');eq(display,true);return rows;};
 const scope={period:'2026-12',bookId:'id',code:'001',salon:'A',salonKey:'a',brand:'т2'};
 const run=(u=tm,a=access,s=scope)=>{reads=0;return v.spDovTerritory_({},u,a,s);};
 eq(run(),true);eq(run(other),false);eq(run({...tm,manager:false}),false);eq(run({...tm,roleTitle:'СП'}),false);
 eq(run(tm,[...access,tm]),false);eq(run(tm,[other]),false);
 for(const change of [{code:'1'},{code:'002'},{code:''},{salonKey:'b'},{salonKey:'c',code:'003',brand:'блн'},{brand:'мтс'},{brand:null},{bookId:'other'},{period:'2026-11'}])eq(run(tm,access,{...scope,...change}),false);
 rows=[h,['001','A','A','Т2','Петров'],...base.slice(2)];eq(run(),false);
 rows=[...base,['001','D','D','Т2','Иванов']];eq(run(),false);
 rows=[...base,['005','A','A','Т2','Иванов']];eq(run(),false);
 rows=base;mode='changed';eq(run(),false);mode='';id='other';eq(run(),false);id='id';
 vm.runInContext(src.slice(src.indexOf('function q34LegacyReportBlocked_('),src.indexOf('function doPost(')),v);
 let flag='0',propReads=0;v.PropertiesService={getScriptProperties:()=>({getProperty:k=>{eq(k,'Q34_GUEST_ENABLED');propReads++;return flag;}})};
 for(const action of ['tm_sheets','tm_report','daily_sheet_plan','cards_get','dl_bonus','pulse_data','bonus_audit_get','grants_get','grants_set','data','data_warning','vmr_mine','vmr_manual_get','vmr_manual_save','vmr_coach_get','vmr_coach_assign','attach','attach_tasks','receipt_dashboard','receipt_quality','att_comment','att_confirm','avatar_self','avatar_admin','avatar_admin_get','avatar_list','avatar_set','avatar_delete','links_get','links_set','auth_log','tariffs_get','tariffs_set','recon_get','maint','news_list','news_add','news_read','news_file','news_moderate','notif_list','import_checks']){
  flag='0';eq(v.q34LegacyReportBlocked_(action),false);flag='1';eq(v.q34LegacyReportBlocked_(action),true);
 }
 const before=propReads;for(const action of ['q34_daily_get','q34_scope_get','q34_grant_get','sp_dov_get','login','q34_data_get','q34_rating_get'])eq(v.q34LegacyReportBlocked_(action),false);eq(propReads,before);
 eq(src.includes("if (q34LegacyReportBlocked_(req.action)) out = {error:'territory_route_pending'};"),true);
}
// Q34 v58c: economic and operator KPI projections are TM-only, exact and minimal.
{
 const tm={key:'иванов иван',roleTitle:'ТМ',manager:true},other={key:'петров петр',roleTitle:'ТМ',manager:true},sp={key:'сп сотрудник',roleTitle:'СП',manager:false};
 const access=[tm,other,sp],h=['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер'];
 const mapping=[h,['001','A','A','БЛН','Иванов'],['002','B','B','БЛН','Петров'],['','C','C','БЛН','Иванов']];
 const index=c.q34Territory_(mapping,access),context={user:tm,access,index,bookId:'id',period:'2026-12'};
 const make=(kind)=>{
   const p=copyMoney(kind==='eco'?moneyPlan:simPlan),g=[['09.12.2026'],...copyMoney(kind==='eco'?moneyEco:simOp)];
   p.at(-1)[0]='Иванов';g.at(-1)[0]='Иванов';
   p.push(p.at(-1).map((v,i)=>i===0?'Петров':i===2?'B':typeof v==='number'?999999:v));
   g.push(g.at(-1).map((v,i)=>i===0?'Петров':i===2?'B':i===3?'002':typeof v==='number'?999999:v));
   g.push(['Итого','','Всего','',999999,999999]);
   return {p,g};
 };
 for(const kind of ['eco','op']){
   const {p,g}=make(kind),run=(ctx=context,pp=p,gg=g,today='10.12.2026')=>c.q34KpiProject_(ctx,kind,pp,gg,today);
   const out=run();eq(out.ok,true);eq(out.format,'q34-kpi-v1');eq(out.shops.length,1);eq(out.shops[0].name,'A');eq(out.shops[0].code,'001');eq(out.asOf,'09.12.2026');eq(out.payrollConfirmed,false);eq(out.unavailable.length,1);eq(out.unavailable[0].name,'C');
   eq(JSON.stringify(out).includes('999999'),false);eq(out.grid,undefined);eq(out.owner,undefined);eq(out.shops[0].row,undefined);
   const m=out.shops[0].metrics,id=kind==='eco'?'phones':'sim1';
   eq(m[id].plan,kind==='eco'?100:30);eq(m[id].fact,kind==='eco'?80:20);eq(m[id].unit,kind==='eco'?'rub':'count');eq(m[id].sourceStatus,'observed');
   eq(Object.keys(m).length,kind==='eco'?11:5);
   for(const v of Object.values(m)){eq(Object.keys(v).join(','),'plan,fact,unit,sourceStatus');}
   const foreign=run({...context,user:other});eq(foreign.shops.length,1);eq(foreign.shops[0].name,'B');eq(foreign.unavailable.length,0);
   eq(run({...context,user:sp}),null);eq(run({...context,period:'2026-11'}),null);eq(run({...context,access:[...access,tm]}),null);
   eq(run(context,p,g,'08.12.2026'),null);eq(run(context,p,g,'bad'),null);
   for(const [col,value] of [[0,'Петров'],[1,'МТС'],[2,'A чужой'],[3,'1'],[3,'002']]){
     const bad=copyMoney(g);bad[4][col]=value;eq(run(context,p,bad).shops.length,0);
   }
   for(const [col,value] of [[0,'Петров'],[1,'МТС'],[2,'A чужой']]){
     const bad=copyMoney(p);bad[bad.length-2][col]=value;eq(run(context,bad,g).shops.length,0);
   }
   const dup=copyMoney(g);dup.push(dup[4].slice());eq(run(context,p,dup).shops.length,0);
   const z=copyMoney(g);z[4][5]=0;eq(run(context,p,z).shops[0].metrics[id].fact,0);
   z[4][5]='';eq(run(context,p,z).shops[0].metrics[id].fact,null);
 }
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 let flag='1',mode='',calls=0,reads=0,user=tm;
 v.PropertiesService={getScriptProperties:()=>({getProperty:()=>flag})};
 v.ss_=()=>({getSpreadsheetTimeZone:()=> 'Europe/Moscow'});
 v.q34FreshContext_=()=>{calls++;return mode==='logout'&&calls>1?{error:'auth'}:{...context,user,bookId:mode==='changed'&&calls>1?'other':'id'};};
 v.SpreadsheetApp={openById:()=>({})};v.Utilities={formatDate:()=> '10.12.2026'};
 v.rutFreshGrid_=(_book,name)=>{reads++;const kind=name==='Операторские таргеты'?'op':mode==='op'?'op':'eco';const {p,g}=make(kind);return name==='План'?p:g;};
 const req={action:'q34_kpi_get',token:'t',kind:'eco'};
 const run=(r=req,m='')=>{calls=reads=0;mode=m;return v.q34KpiRoute_(r);};
 flag='0';eq(run().error,'feature_disabled');eq(reads,0);flag='1';
 eq(run({...req,kind:'raw'}).error,'bad_request');eq(reads,0);
 user=sp;eq(run().error,'forbidden');eq(reads,0);user=tm;
 const out=run({...req,shopKeys:['b'],owner:other.key,raw:true});eq(out.shops[0].name,'A');eq(calls,2);eq(reads,2);
 eq(run(req,'logout').error,'auth');eq(run(req,'changed').error,'scope_changed');
 eq(run({...req,kind:'op'},'op').shops[0].metrics.sim1.fact,20);
 eq(src.includes("req.action === 'q34_kpi_get'"),true);
}
// Q34 v58d: no employee or whole-person accrual crosses a territory boundary.
{
 const tm={key:'миллер иван',name:'Миллер Иван',roleTitle:'ТМ',manager:true},other={key:'петров петр',name:'Петров Петр',roleTitle:'ТМ',manager:true};
 const person=(name,roleTitle='ПТТ')=>({key:name.toLowerCase(),name,roleTitle,manager:false});
 const a=person('Сотрудник А'),b=person('Сотрудник Б','СП'),cross=person('Сотрудник В'),tie=person('Сотрудник Г'),foreign=person('Сотрудник Д'),dup=person('Сотрудник Е'),invalid=person('Сотрудник Ж'),manager={...person('Руководитель','РТТ'),manager:true};
 const access=[tm,other,a,b,cross,tie,foreign,dup,dup,invalid,manager];
 const mapping=[['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер'],['001','A','A','Т2','Миллер'],['002','B','B','БЛН','Миллер'],['003','C','C','МТС','Петров']];
 const index=c.q34Territory_(mapping,access),context={user:tm,access,index,bookId:'id',period:'2026-12'};
 const hours=[['Магазин','Сотрудник','Факт','Магазин УТ','Итого'],['raw A',a.name,120,'A',180],['raw B',a.name,60,'B',180],['raw B',b.name,100,'B',100],['raw A',cross.name,120,'A',130],['raw C',cross.name,10,'C',130],['raw A',tie.name,20,'A',40],['raw B',tie.name,20,'B',40],['raw C',foreign.name,100,'C',100],['raw A',dup.name,100,'A',100],['raw A',invalid.name,10,'A',20],['raw A',manager.name,100,'A',100]];
 const roster=c.q34TeamRoster_(context,hours);eq(roster.length,2);eq(roster[0].name,a.name);eq(roster[0].hours,180);eq(roster[0].mainHours,120);eq(roster[0].salon,'A');eq(roster[0].salonCount,2);eq(roster[0].code,'001');eq(roster[1].name,b.name);eq(roster[1].role,'СП');
 eq(c.q34TeamRoster_({...context,user:other},hours).map(x=>x.name).join(','),foreign.name);
 eq(c.q34TeamRoster_({...context,user:b},hours),null);eq(c.q34TeamRoster_({...context,period:'2026-11'},hours),null);
 eq(c.q34TeamRoster_(context,[['wrong'],...hours.slice(1)]),null);
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 v.RAW_={SHEET:'Группа товаров',EXCL:'Сим исключения',TM:'Миллер'};v.dstr_=x=>typeof x==='string'?x.slice(0,10):'';v.lcase_=x=>String(x).toLowerCase();
 let calls=0;v.saleFlags_=()=>({});v.rowBonus_=r=>{calls++;return r.k*.1;};
 const h=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
 const row=(u,s='A',k=1000,d='09.12.2026',owner='Миллер')=>['Аксессуары','Тест','',owner,s,u.name,'1',d,'Наличные',1,k];
 const sales=[h,row(a),row(a,'B',500),row(b,'B',0),row(foreign,'C',999999,'09.12.2026','Петров'),row(cross,'A',999999),row(a,'C',999999,'09.11.2026','Петров')];
 const rates={fil:{[a.key]:1,[b.key]:1},grade:{a:'Стандарт',b:'Дота1'}};
 const read=(g=sales,r=rates,ctx=context,rr=roster)=>v.q34TeamSales_(ctx,rr,g,'10.12.2026','Europe/Moscow',r,{});
 const out=read();eq(out.length,2);eq(out[0].salesBonusEstimate,150);eq(out[1].salesBonusEstimate,0);eq(out[0].sourceStatus,'provisional');eq(out[0].payrollConfirmed,false);eq(calls,3);
 eq(JSON.stringify(out).includes('999999'),false);eq(out[0].key,undefined);eq(out[0].salary,undefined);eq(out[0].protection,undefined);eq(out[0].groups,undefined);
 for(const extra of [row(a,'C',100,'09.12.2026','Петров'),row(a,'A',100,'09.12.2026','Петров'),row(a,'A foreign'),row(a,'A',100,'11.12.2026'),row(a,'A',100,'bad'),row(a,'A','100'),row(a,'A',Infinity)]){
   const x=read([...sales,extra]);eq(x[0].salesBonusEstimate,null);eq(x[0].sourceStatus,'unconfirmed');eq(x[1].salesBonusEstimate,0);
 }
 eq(read([h,row(b,'B')])[0].salesBonusEstimate,null);
 eq(read(sales,null)[0].salesBonusEstimate,null);
 eq(read(sales,{...rates,fil:{[a.key]:0}})[0].salesBonusEstimate,null);
 eq(read(sales,{...rates,grade:{a:'Стандарт'}})[0].salesBonusEstimate,null);
 eq(read([['wrong'],...sales.slice(1)]),null);
 let mode='',auth=0,reads=0,hr=0,enabled=true,user=tm;
 v.PropertiesService={getScriptProperties:()=>({getProperty:()=>enabled?'1':'0'})};
 v.ss_=()=>({getSpreadsheetTimeZone:()=> 'Europe/Moscow'});v.Utilities={formatDate:()=> '10.12.2026'};
 v.q34FreshContext_=()=>{auth++;return mode==='logout'&&auth>1?{error:'auth'}:{...context,user,bookId:mode==='changed'&&auth>1?'other':'id'};};
 v.SpreadsheetApp={openById:()=>({})};
 v.q34TeamHoursRead_=()=>{hr++;return mode==='transfer'&&hr>1?hours.filter(r=>r[1]!==a.name):hours;};
 v.ratesBook_=()=>rates;
 v.sheetByName_=(_ss,name)=>{const g=name==='Группа товаров'?sales:[['header','value']];return {getLastRow:()=>g.length,getRange:()=>({getValues:()=>{reads++;return g;}})};};
 const req={action:'q34_team_get',token:'t'};
 const run=(r=req,m='')=>{mode=m;auth=reads=hr=0;return v.q34TeamRoute_(r);};
 enabled=false;eq(run().error,'feature_disabled');eq(reads,0);enabled=true;
 user=b;eq(run().error,'forbidden');eq(reads,0);user=tm;
 const data=run({...req,target:foreign.key,shopKeys:['c'],owner:other.key});eq(data.ok,true);eq(data.rows.length,2);eq(data.rows[0].salesBonusEstimate,150);eq(data.payrollConfirmed,false);eq(auth,2);eq(hr,2);
 eq(run(req,'logout').error,'auth');eq(run(req,'changed').error,'scope_changed');eq(run(req,'transfer').error,'scope_changed');
 eq(src.includes("req.action === 'q34_team_get'"),true);
}
// Q34 v58e-b: minimal profile and local provisional turnover, no shared cache or legacy projections.
{
 const tm={key:'миллер иван',name:'Миллер Иван',roleTitle:'ТМ',manager:true},other={key:'петров петр',name:'Петров Петр',roleTitle:'ТМ',manager:true};
 const person=(name,roleTitle='ПТТ')=>({key:name.toLowerCase(),name,roleTitle,manager:false});
 const a=person('Сотрудник А'),b=person('Сотрудник Б','СП'),foreign=person('Чужой'),cross=person('Смешанный'),missing=person('Нет кода'),unknown=person('Нет продаж'),dup=person('Дубль');
 const access=[tm,other,a,b,foreign,cross,missing,unknown,dup,dup];
 const mapping=[['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер'],['001','A','A','Т2','Миллер'],['002','B','B','БЛН','Миллер'],['003','C','C','МТС','Петров'],['','D','D','Т2','Миллер']];
 const index=c.q34Territory_(mapping,access),context={user:tm,access,index,bookId:'id',period:'2026-12'};
 const hours=[['Магазин','Сотрудник','Факт','Магазин УТ','Итого'],['raw A',a.name,100,'A',150],['raw B',a.name,50,'B',150],['raw B',b.name,100,'B',100],['raw C',foreign.name,100,'C',100],['raw A',cross.name,100,'A',110],['raw C',cross.name,10,'C',110],['raw D',missing.name,100,'D',100],['raw A',unknown.name,100,'A',100],['raw A',dup.name,100,'A',100]];
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 v.RAW_={SHEET:'Группа товаров',TM:'Миллер'};v.dstr_=x=>typeof x==='string'?x.slice(0,10):'';
 vm.runInContext(src.slice(src.indexOf('function isPhoneRow_('),src.indexOf('function hourOf_(')),v);
 v.words_=s=>String(s||'').split(' ').filter(Boolean);v.lcase_=s=>String(s||'').toLowerCase().replace(/ё/g,'е');
 const h=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
 const row=(u,s='A',k=1000,d='09.12.2026',owner='Миллер',g='Аксессуары',n='Тест')=>[g,n,'',owner,s,u.name,'SECRET_CHECK',d,'Наличные',1,k];
 const sales=[h,row(a),row(a,'B',200,'09.12.2026','Миллер','Телефоны и планшеты'),row(a,'A',300,'09.12.2026','Миллер','Услуги'),row(a,'A',400,'09.12.2026','Миллер','Страхование и защита'),row(a,'A',999999,'09.12.2026','Миллер','Сим-карты'),row(a,'A',999999,'09.12.2026','Миллер','Услуги','Услуга ЦУП'),row(b,'B',0),row(foreign,'C',999999,'09.12.2026','Петров'),row(cross,'A',999999),row(missing,'D',999999),row(dup,'A',999999),row(a,'C',999999,'09.11.2026','Петров')];
 const profile=v.q34DataProject_(context);eq(profile.ok,true);eq(profile.format,'q34-data-v1');eq(profile.profile.name,tm.name);eq(profile.shops.map(x=>x.code).join(','),'001,002');eq(profile.incomplete,true);eq(profile.payrollConfirmed,false);
 eq(v.q34DataProject_({...context,user:other}).shops[0].name,'C');
 const spCtx={...context,user:b,work:{salon:'B',salonKey:'b',hours:100}};
 eq(v.q34DataProject_(spCtx).shops.length,0);eq(v.q34DataProject_(spCtx).profile.name,b.name);
 eq(v.q34DataProject_({...context,user:a}),null);eq(v.q34DataProject_({...context,access:[...access,tm]}),null);eq(v.q34DataProject_({...context,period:'2026-11'}),null);
 for(const field of ['leaders','rating','tmData','summary','kpi','near','access','owner','token'])eq(profile[field],undefined);
 const run=(g=sales,ctx=context,hh=hours,today='10.12.2026')=>v.q34RatingProject_(ctx,hh,g,today,'Europe/Moscow');
 const out=run();eq(out.format,'q34-rating-v1');eq(out.rows.length,2);eq(out.rows[0].name,a.name);eq(out.rows[0].turnover,1900);eq(out.rows[0].place,1);eq(out.rows[1].turnover,0);eq(out.rows[1].place,2);eq(out.provisional,true);eq(out.payrollConfirmed,false);
 for(const marker of ['999999','SECRET_CHECK',foreign.name,cross.name,missing.name,unknown.name,dup.name])eq(JSON.stringify(out).includes(marker),false);
 eq(Object.keys(out.rows[0]).join(','),'place,name,turnover');
 eq(run(sales,{...context,user:other}).sourceStatus,'unavailable');eq(run(sales,{...context,user:other}).rows.length,0);eq(run(sales,spCtx),null);eq(run(sales,{...context,access:[...access,tm]}),null);
 for(const extra of [row(a,'C',100,'09.12.2026','Петров'),row(a,'A',100,'09.12.2026','Петров'),row(a,'A foreign'),row(a,'A',100,'11.12.2026'),row(a,'A',100,'bad'),row(a,'A','100'),row(a,'A',Infinity),row(a,'A',100,'09.12.2026','Миллер','Аксессуары','')]){
  const x=run([...sales,extra]);eq(x.rows.length,1);eq(x.rows[0].name,b.name);eq(x.rows[0].turnover,0);
 }
 eq(run([h]).rows.length,0);eq(run([h]).sourceStatus,'unavailable');eq(run([['wrong']]),null);eq(run(sales,context,[['wrong']]),null);eq(run(sales,context,hours,'10.11.2026'),null);
 eq(run([...sales,row(a,'A',100,'09.12.2026','Миллер','','Телефон')]).rows[0].turnover,2000);
 eq(run([...sales,row(a,'A',100,'09.12.2026','Миллер','нет','Смартфон тест')]).rows[0].turnover,2000);
 eq(run([...sales,row(a,'A',100,'09.12.2026','Миллер','нет','Чехол тест')]).rows[0].turnover,1900);
 eq(run([...sales,row(a,'A',-100)]).rows[0].turnover,1800);
 const tied=run([...sales,row(b,'B',1900)]);eq(tied.rows[0].place,1);eq(tied.rows[1].place,1);
 // v58e-b2: seven nominations, verified against the unchanged UI contract.
 const ui=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 const specs=vm.runInNewContext(ui.slice(ui.indexOf('const LEAD_T = {'),ui.indexOf('const RATING_BASIS = {'))+';({LEAD_T,RT_TABS})');
 const ids=specs.RT_TABS.map(x=>x[0]);
 eq(ids.join(','),'all,smart,acc,screen,serv,ins,sim');
 const g=[h,row(a,'A',1200,'09.12.2026','Миллер','Телефоны и планшеты'),row(a,'A',400,'09.12.2026','Миллер','Аксессуары','Защитная пленка'),row(a,'A',200,'09.12.2026','Миллер','Услуги'),row(a,'A',300,'09.12.2026','Миллер','Страхование и защита'),row(a,'A',999999,'09.12.2026','Миллер','Сим-карты','SIM обычная'),row(a,'A',999999,'09.12.2026','Миллер','Сим-карты','SIM исключенная'),row(a,'A',100,'09.12.2026','Миллер','Услуги','Услуга ЦУП'),row(b,'B',500,'09.12.2026','Миллер','Аксессуары','Защитное стекло'),row(foreign,'C',999999,'09.12.2026','Петров','Телефоны и планшеты'),row(cross,'A',999999)];
 g[2][9]=3;g[5][9]=4;g[6][9]=10;g[8][9]=2;
 const ex=v.q34RatingExclusions_([['Номенклатура','Исключение'],['SIM исключенная',1],['SIM обычная','0']]);
 const read7=(gg=g,ee=ex,ctx=context)=>v.q34RatingProject_(ctx,hours,gg,'10.12.2026','Europe/Moscow',ee);
 const seven=read7().nominations,find=(k,o=seven)=>o.find(n=>n.id===k);
 eq(seven.length,7);eq(seven.map(n=>n.id).join(','),ids.join(','));
 for(const item of seven){
   eq(item.tab,specs.RT_TABS.find(x=>x[0]===item.id)[1]);eq(item.icon,specs.LEAD_T[item.id][0]);eq(item.title,specs.LEAD_T[item.id][1]);
   eq(item.unit,['screen','sim'].includes(item.id)?'count':'rub');eq(item.leaderConfirmed,false);eq(item.sourceStatus,'partial_observed');
   for(const rr of item.rows){eq(Object.keys(rr).join(','),'place,name,score');eq([a.name,b.name].includes(rr.name),true);}
 }
 for(const [k,amount] of [['all',2100],['smart',1200],['acc',500],['screen',3],['serv',200],['ins',300],['sim',4]])eq(find(k).rows[0].score,amount);
 eq(find('acc').leaderCandidate,b.name);eq(find('screen').leaderCandidate,a.name);
 eq(find('all').rows[0].name,a.name);eq(find('sim').rows.length,1);
 for(const marker of ['999999','SECRET_CHECK',foreign.name,cross.name])eq(JSON.stringify(seven).includes(marker),false);
 const noex=read7(g,null).nominations;eq(find('sim',noex).sourceStatus,'unavailable');eq(find('sim',noex).rows.length,0);eq(find('sim',noex).leaderCandidate,null);eq(find('all',noex).rows[0].score,2100);
 for(const e of [null,[],[['a','a']], [['a','b'],['X',2]], [['a','b'],['X',0],['x',1]], [['a','b'],['#REF!',0]],[['a','b'],['',1]]])eq(v.q34RatingExclusions_(e),null);
 eq(v.q34RatingExclusions_([['a','b'],['x',0],['X','0']]).x,0);
 eq(v.q34RatingExclusions_([['a','b'],['__proto__',1]])['__proto__'],1);
 eq(v.q34RatingExclusions_([['a','b'],['x','']]).x,'');
 const equal=read7([...g,row(b,'B',700,'09.12.2026','Миллер','Телефоны и планшеты'),row(b,'B',500,'09.12.2026','Миллер','Телефоны и планшеты')]).nominations;
 eq(find('smart',equal).tieUnresolved,true);eq(find('smart',equal).leaderCandidate,null);eq(find('smart',equal).rows[1].place,1);
 const bad7=read7([...g,row(a,'C',100,'09.12.2026','Петров')]).nominations;
 for(const n of bad7)eq(n.rows.some(r=>r.name===a.name),false);
 const unavailable=read7(g,ex,{...context,user:other}).nominations;eq(unavailable.length,7);
 for(const n of unavailable){eq(n.sourceStatus,'unavailable');eq(n.rows.length,0);eq(n.leaderCandidate,null);}
 eq(read7([h]).nominations.every(n=>n.sourceStatus==='unavailable'),true);

 let flag='1',auth=0,hr=0,reads=0,mode='',user=tm;
 v.PropertiesService={getScriptProperties:()=>({getProperty:()=>flag})};
 v.ss_=()=>({getSpreadsheetTimeZone:()=> 'Europe/Moscow'});v.Utilities={formatDate:()=> '10.12.2026'};
 v.q34FreshContext_=()=>{auth++;if(mode==='logout'&&auth>1)return {error:'auth'};if(mode==='disabled'&&auth>1)flag='0';return {...context,user,work:user===b?spCtx.work:null,bookId:mode==='changed'&&auth>1?'other':'id'};};
 v.SpreadsheetApp={openById:()=>({})};
 v.q34TeamHoursRead_=()=>{hr++;return mode==='transfer'&&hr>1?hours.filter(r=>r[1]!==a.name):hours;};
 v.sheetByName_=()=>({getLastRow:()=>sales.length,getRange:()=>({getValues:()=>{reads++;return sales;}})});
 const req={action:'q34_data_get',token:'t'},rr={...req,action:'q34_rating_get'};
 const request=(r=req,m='')=>{mode=m;auth=hr=reads=0;return v.q34DataRoute_(r);};
 flag='0';eq(request().error,'feature_disabled');eq(auth,0);flag='1';
 eq(request({...req,token:''}).error,'auth');eq(request({...req,action:'raw'}).error,'auth');
 eq(request({...req,owner:other.key,shopKeys:['c'],raw:true}).shops.map(x=>x.code).join(','),'001,002');eq(auth,2);eq(reads,0);
 user=b;eq(request().shops.length,0);eq(request(rr).error,'forbidden');eq(reads,0);user=tm;
 eq(request({...rr,target:foreign.key,shopKeys:['c'],raw:true}).rows[0].name,a.name);eq(hr,2);eq(auth,2);eq(reads,1);
 eq(request(rr,'logout').error,'auth');eq(request(rr,'changed').error,'scope_changed');eq(request(rr,'transfer').error,'scope_changed');eq(request(rr,'disabled').error,'feature_disabled');flag='1';
 let exReads=0;
 v.q34RatingExclusionsRead_=()=>{exReads++;return mode==='exChanged'&&exReads>1?{'sim обычная':1}:ex;};
 exReads=0;const api7=request(rr);eq(api7.nominations.length,7);eq(exReads,2);eq(api7.nominations.find(x=>x.id==='sim').sourceStatus,'partial_observed');
 exReads=0;eq(request(rr,'exChanged').error,'scope_changed');eq(exReads,2);

 eq(src.includes("req.action === 'q34_data_get' || req.action === 'q34_rating_get'"),true);
}
// Q34 v58e-c1: personal scopes never include other employees or unworked shops.
{
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 const person=(name,roleTitle,manager=false)=>({name,key:name.toLowerCase(),roleTitle,manager});
 const tm=person('Миллер Иван','ТМ',true),other=person('Петров Петр','ТМ',true);
 const a=person('Продавец А','ПТТ'),b=person('Продавец Б','СП'),cross=person('Продавец В','ПТТ'),missing=person('Продавец Г','СП');
 const rut=person('Руководитель А','РТТ',true),ut=person('Руководитель Б','УТТ',true),newbie=person('Новичок А','НОВИЧОК');
 const access=[tm,other,a,b,cross,missing,rut,ut,newbie];
 const mapping=[['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер','Руководитель'],['001','A','A','Т2','Миллер',rut.name],['002','B','B','БЛН','Миллер',rut.name],['003','C','C','МТС','Петров',ut.name],['','D','D','Т2','Миллер','']];
 const index=v.q34Territory_(mapping,access);
 const hours=[['Магазин','Сотрудник','Факт','Магазин УТ','Итого'],['raw A',a.name,100,'A',100],['raw B',b.name,80,'B',80],['raw A',cross.name,90,'A',100],['raw C',cross.name,10,'C',100],['raw D',missing.name,100,'D',100]];
 const scope=(u=a,aa=access,hh=hours,mm=mapping,ii=v.q34Territory_(mm,aa))=>v.q34PersonalScope_(u,aa,ii,mm,hh);
 const own=scope();eq(own.owner.key,tm.key);eq(own.shops.length,1);eq(own.shops[0].code,'001');eq(own.work.hours,100);
 eq(scope(b).shops[0].code,'002');eq(scope(rut).shops.map(x=>x.code).join(','),'001,002');eq(scope(ut).shops[0].code,'003');
 for(const u of [tm,other,cross,missing,newbie,{...a,manager:true},{...rut,roleTitle:'СП'}])eq(scope(u),null);
 eq(scope(a,[...access,a]),null);eq(scope(a,access,[hours[0],['raw A',a.name,40,'A',80],['raw B',a.name,40,'B',80]]),null);
 eq(scope(a,access,[hours[0],['raw A',a.name,40,'A',50]]),null);
 eq(scope(a,access,[hours[0],['raw A',a.name,80,'A',100],['raw B',a.name,20,'B',100]]).shops.length,2);
 const mm=mapping.map(r=>r.slice());mm[2][4]='Петров';eq(scope(rut,access,hours,mm),null);
 const mc=mapping.map(r=>r.slice());mc[2][0]='';eq(scope(rut,access,hours,mc),null);
 const ctx=(u=a)=>({user:u,access,scope:scope(u),bookId:'id',period:'2026-12',ownHours:u.manager?null:hours.slice(1).filter(r=>r[1]===u.name)});
 const profile=v.q34PersonalProject_(ctx(),0);eq(profile.profile.name,a.name);eq(profile.salesBonusEstimate,0);eq(profile.sourceStatus,'provisional');eq(profile.work.mainSalon,'A');eq(profile.payrollConfirmed,false);eq(profile.incomplete,true);
 eq(v.q34PersonalProject_(ctx(),null).salesBonusEstimate,null);eq(v.q34PersonalProject_(ctx(rut),123).salesBonusEstimate,null);
 for(const field of ['owner','token','access','rows','leaders','ratings','salary','protection','bonus'])eq(profile[field],undefined);
 eq(JSON.stringify(profile).includes(b.name),false);eq(JSON.stringify(profile).includes(tm.name),false);
 v.RAW_={SHEET:'Группа товаров',TM:'Миллер'};v.dstr_=x=>typeof x==='string'?x.slice(0,10):'';
 v.saleFlags_=()=>({});v.rowBonus_=r=>r.k*.1;
 const h=['Группа','Номенклатура','Характеристика','ТМ','Торговая точка','Продавец','Номер чека','Дата время чека','Тип оплаты','Количество','Сумма'];
 const row=(u,s='A',k=1000,d='09.12.2026',owner='Миллер')=>['Аксессуары','Тест','',owner,s,u.name,'SECRET_CHECK',d,'Наличные',1,k];
 const sales=[h,row(a),row(b,'B',999999),row(cross,'C',999999,'09.12.2026','Петров')];
 const rates={fil:{[a.key]:1,[b.key]:1},grade:{a:'Стандарт',b:'Стандарт'}};
 const calc=(g=sales,rr=rates,ex={},cx=ctx())=>v.q34PersonalSales_(cx,g,'10.12.2026','Europe/Moscow',rr,ex);
 eq(calc(),100);eq(calc([h,row(a,'A',0)]),0);eq(calc([h,row(b,'B')]),null);eq(calc(sales,null),null);eq(calc(sales,rates,null),null);
 eq(calc(sales,rates,{},ctx(rut)),null);
 for(const x of [row(a,'B'),row(a,'C',100,'09.12.2026','Петров'),row(a,'A',100,'09.12.2026','Петров'),row(a,'A',100,'11.12.2026'),row(a,'A',100,'bad'),row(a,'A','100')])eq(calc([...sales,x]),null);
 eq(calc([...sales,row(a,'C',100,'09.11.2026','Петров')]),100);
 let flag='1',mode='',auth=0,reads=0,exreads=0,user=a;
 v.PropertiesService={getScriptProperties:()=>({getProperty:()=>flag})};
 v.ss_=()=>({getSpreadsheetTimeZone:()=> 'Europe/Moscow'});v.Utilities={formatDate:()=> '10.12.2026'};
 v.q34PersonalContext_=()=>{auth++;if(mode==='logout'&&auth>1)return {error:'auth'};if(mode==='disable'&&auth>1)flag='0';const result=ctx(user);if(mode==='change'&&auth>1)result.bookId='other';if(mode==='hours'&&auth>1)result.ownHours=[];return result;};
 v.q34RatingExclusionsRead_=()=>{exreads++;return mode==='missing'?null:mode==='exChange'&&exreads>1?{x:1}:{};};
 v.ratesBook_=()=>{throw Error('legacy cache must not be used');};
 v.rutFreshGrid_=()=>[];v.scheduleBlock_=(_ss,fresh)=>{eq(fresh,true);return [];};v.bonusCatalogRead_=()=>({});
 v.q34SalesRates_=()=>rates;v.q34StrictSaleBonus_=(r,f,T)=>v.rowBonus_(r,f,T);
 v.sheetByName_=()=>({getLastRow:()=>sales.length,getRange:()=>({getValues:()=>{reads++;return mode==='salesChanged'&&reads>1?[h,row(a,'A',1001),...sales.slice(2)]:mode==='foreignChanged'&&reads>1?[...sales,row(b,'B',123456)]:sales;}})});
 const req={action:'q34_personal_get',token:'t'};
 const call=(r=req,m='')=>{mode=m;auth=reads=exreads=0;return v.q34PersonalRoute_(r);};
 flag='0';eq(call().error,'feature_disabled');eq(auth,0);flag='1';eq(call({...req,token:''}).error,'auth');
 const result=call({...req,target:b.key,owner:other.key,shopKeys:['c'],raw:true,bonus:999999});eq(result.salesBonusEstimate,100);eq(result.shops[0].code,'001');eq(JSON.stringify(result).includes('999999'),false);eq(auth,3);eq(reads,2);
 user=rut;eq(call().salesBonusEstimate,null);eq(reads,0);eq(exreads,0);user=a;
 eq(call(req,'missing').salesBonusEstimate,null);eq(reads,0);
 eq(call(req,'salesChanged').error,'source_changed');eq(call(req,'foreignChanged').salesBonusEstimate,100);
 eq(call(req,'logout').error,'auth');eq(call(req,'change').error,'scope_changed');eq(call(req,'hours').error,'scope_changed');eq(call(req,'exChange').error,'source_changed');eq(call(req,'disable').error,'feature_disabled');flag='1';

 // Q34 v58e-c2: protection, independent SP bonus and incomplete PTT multiplier.
 vm.runInContext(src.slice(src.indexOf('function sellerGradeMap_('),src.indexOf('function salaryBook_(')),v);
 vm.runInContext(src.slice(src.indexOf('function bonusProtection_('),src.indexOf('function dlBonusCompute_(')),v);
 const rr=(name,A=155,B=140,C=125)=>{const r=Array(13).fill('');r[6]=name;r[10]=A;r[11]=B;r[12]=C;return r;};
 const rateGrid=[Array(13).fill('header'),rr('A'),rr('B',999,999,999)];
 const gradeGrid=[['meta'],['Сотрудник','Должность','Грейд'],[a.name,'Продавец','B'],[b.name,'Продавец','A']];
 const protect=(value=10000,rg=rateGrid,gg=gradeGrid,cx=ctx())=>v.q34PersonalProtection_(cx,value,rg,gg);
 const prot=protect();eq(prot.grade,'B');eq(prot.rate,140);eq(prot.hours,100);eq(prot.protectedHours,100);eq(prot.minimum,14000);eq(prot.topUpIfEligible,4000);eq(prot.baseIfEligible,14000);eq(prot.base,null);
 eq(protect(14000).base,14000);eq(protect(14000).topUpIfEligible,0);eq(protect(15000).base,15000);eq(protect(15000).baseIfEligible,15000);
 eq(protect(null).topUpIfEligible,null);eq(protect(null).baseIfEligible,null);eq(protect(0).topUpIfEligible,14000);
 const cap=ctx();cap.scope.work={...cap.scope.work,hours:220};eq(protect(20000,rateGrid,gradeGrid,cap).protectedHours,180);eq(protect(20000,rateGrid,gradeGrid,cap).topUpIfEligible,5200);
 eq(protect(100,rateGrid,gradeGrid,ctx(b)).topUpIfEligible,null);
 eq(protect(100,rateGrid,gradeGrid,ctx(rut)).topUpIfEligible,null);
 eq(protect(100,[...rateGrid,rr('A')]).rate,null);
 eq(protect(100,[rateGrid[0],rr('A чужой')]).rate,null);
 eq(protect(100,[rateGrid[0],rr('A',155,'#REF!',125)]).rate,null);
 eq(protect(100,[rateGrid[0],rr('A',155,'',125)]).rate,null);
 eq(protect(100,[rateGrid[0],rr('A',155,'140xyz',125)]).rate,null);
 eq(protect(100,[rateGrid[0],rr('A',155,'0',125)]).rate,0);
 eq(protect(100,rateGrid,[...gradeGrid,[a.name,'Продавец','A']]).grade,null);
 eq(protect(100,rateGrid,gradeGrid.filter(r=>r[0]!==a.name)).grade,null);
 eq(protect(100,rateGrid,[gradeGrid[0],gradeGrid[1],[a.name,'Продавец','']]).grade,'C');
 // Use real DOV state validation with a synthetic owner/period-specific history.
 const dovCtx=ctx(b),dovScope={bookId:'id',period:'2026-12',code:'002',salonKey:'b'};
 const state=pct=>({...dovScope,revision:1,pct,history:[{revision:1,before:null,after:pct,actor:tm.key,at:'2026-12-10T00:00:00Z'}]});
 const dov=(value=state(90),enabled=true,cx=dovCtx)=>v.q34PersonalDov_(cx,{getProperty:k=>k==='SP_DOV_ENABLED'?enabled?'1':'0':JSON.stringify(value)});
 eq(dov().status,'recorded');eq(dov().value.pct,90);eq(dov(state(0)).value.pct,0);eq(dov(state(null)).status,'missing');eq(dov(state(90),false).status,'disabled');
 eq(dov({...state(90),code:'003'}).status,'state_invalid');eq(dov({...state(90),history:[{...state(90).history[0],actor:other.key}]}).status,'owner_unconfirmed');
 eq(dov(state(90),true,ctx()).status,'scope_unavailable');
 // Integration: already-audited scoped KPI adapter, real multiplier/bonus formulas.
 let kpiGood=true;
 v.q34KpiProject_=(team,kind)=>{eq(team.index.shops.length,1);eq(team.user.key,tm.key);return kpiGood?{asOf:'10.12.2026',shops:[{metrics:{phones:{plan:100,fact:100},acc:{plan:100,fact:100},serv:{plan:100,fact:100},insuranceShare:{plan:10,fact:10}}}]}:null;};
 v.kpiResultCalendar_=()=>({date:'10.12.2026'});
 v.spSource_=(w)=>({period:'2026-12',work:w,salonKey:w.salonKey,code:'002',sim1:{plan:10,fact:10,verified:false,closed:true},sim2:{plan:10,fact:10,verified:false,closed:false},services:{plan:100,fact:100,verified:false,closed:false},mnp:{plan:10,fact:10,verified:false,closed:false}});
 const input={today:'10.12.2026',rates:rateGrid,grades:gradeGrid,dov:dov()};
 const mot=v.q34PersonalMotivation_(ctx(),10000,input);eq(mot.role,'ПТТ');eq(mot.protection.topUpIfEligible,4000);eq(mot.protection.eligibilityConfirmed,false);eq(mot.multiplier.base,null);eq(mot.multiplier.coefficient,null);eq(mot.multiplier.adjusted,null);eq(mot.multiplier.conditionalAdjusted,null);eq(mot.multiplier.sourceStatus,'partial_observed');eq(mot.payrollConfirmed,false);
 eq(v.q34PersonalMotivation_(ctx(),15000,input).multiplier.base,15000);
 const sp=v.q34PersonalMotivation_(dovCtx,999999,input);eq(sp.role,'СП');eq(sp.additional.confirmedSubtotal,1000);eq(sp.additional.upper,6000);eq(sp.additional.earned,null);eq(sp.additional.budget,6000);eq(sp.additional.dovPct,90);eq(sp.protection,undefined);eq(sp.multiplier,undefined);eq(JSON.stringify(sp).includes('999999'),false);
 eq(v.q34PersonalMotivation_(dovCtx,0,{...input,dov:dov(state(89.99))}).additional.confirmedSubtotal,0);
 eq(v.q34PersonalMotivation_(dovCtx,0,{...input,dov:{status:'owner_unconfirmed',value:null}}).additional.rows[0].earned,null);
 kpiGood=false;eq(v.q34PersonalMotivation_(ctx(),10000,input).multiplier.sourceStatus,'unconfirmed');eq(v.q34PersonalMotivation_(dovCtx,0,input).additional.confirmedSubtotal,1000);kpiGood=true;
 eq(v.q34PersonalMotivation_(ctx(rut),0,input),null);
 // Route must ignore client supplied coefficients and amounts; third authorization after reads.
 let detailReads=0;v.q34PersonalMotivationRead_=(_ss,cx,estimate)=>{detailReads++;return {role:cx.user.roleTitle,estimate,payrollConfirmed:false};};
 const mr={action:'q34_motivation_get',token:'t'};
 const mrOut=call({...mr,target:b.key,coefficient:1.4,bonus:999999});eq(mrOut.format,'q34-motivation-v1');eq(mrOut.motivation.estimate,100);eq(auth,3);eq(detailReads,1);
 user=rut;eq(call(mr).error,'forbidden');eq(reads,0);user=a;
 const prior=v.q34PersonalContext_;v.q34PersonalContext_=(ss,token)=>{const o=prior(ss,token);if(auth===3&&mode==='lateChange')o.bookId='other';return o;};
 eq(call(mr,'lateChange').error,'scope_changed');
 eq(src.includes("req.action === 'q34_motivation_get'"),true);

 // Q34 v58e-c3: exact operator source observations and primary reconciliation.
 v.kpiResultCalendar_=c.kpiResultCalendar_;
 const makeOperator=(brand='блн')=>{
   const cx=ctx(),shop={...cx.scope.shops[0],brand};cx.scope={...cx.scope,shops:[shop]};
   const e=[['10.12.2026'],['','','','','Кредиты',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','Доля План %','Дол Факт, %'],[],['Миллер',brand,'A','001',.20,.25]];
   const o=[['10.12.2026'],['','','','','Конв без Экстра план','Конв без Экстра','Выручка 1М','','50% плана сим с 1 по 15','','Цифровые сервисы','','Подписки ( Wink, Eset, Абон Mixx)','','Абон МФ + Yota','','tNPS','','Абонементы',''],['ТМ','Бренд','Наименование ТТ','Код ТТ','План,%','Факт,%','План всего','Факт всего','План всего','Факт,шт','План всего','Факт обор РТК','План всего','Факт всего','План, шт','Факт','План всего','Факт всего','План всего','Факт всего'],[],['Миллер',brand,'A','001',.30,.27,100,125,20,7,100,120,100,80,10,9,10,11,100,90]];
   const projection={asOf:'10.12.2026',shops:[{name:'A',code:'001',brand,metrics:{mnp:{plan:10,fact:12},shpd:{plan:10,fact:5}}}]};
   return {cx,x:{eco:e,op:o,today:'10.12.2026',primary:{}},ep:projection,op:projection};
 };
 const observe=z=>v.q34PttOperatorInputs_(z.cx,z.x,z.ep,z.op);
 let z=makeOperator(),o=observe(z);
 eq(o.operator,'БЛН');eq(o.asOf,'10.12.2026');eq(o.conversion.plan,30);eq(o.conversion.fact,27);eq(o.conversion.pct,90);eq(o.creditClosed,true);
 eq(o.observations.creditShare.fact,25);eq(o.observations.focus[0].fact,7);eq(o.observations.focus[1].fact,125);eq(o.observations.focus[2].fact,12);eq(o.focus.every(x=>x===null),true);
 z.x.eco.at(-1)[5]=.19;eq(observe(z).creditClosed,false);
 z.x.eco.at(-1)[5]=.20;eq(observe(z).creditClosed,true);
 z.x.eco.at(-1)[5]=0;eq(observe(z).creditClosed,false);
 z.x.eco.at(-1)[5]='';eq(observe(z).creditClosed,null);
 z.x.eco.at(-1)[5]=1.01;eq(observe(z).creditClosed,null);
 z.x.op.at(-1)[5]=0;eq(observe(z).conversion.pct,0);
 z.x.op.at(-1)[5]=null;eq(observe(z).conversion,null);
 z.x.op.at(-1)[5]=1.1;eq(observe(z).conversion,null);
 z=makeOperator();z.x.op.at(-1)[3]='1';eq(observe(z).asOf,null);
 z=makeOperator();z.x.op.push(z.x.op.at(-1).slice());eq(observe(z).asOf,null);
 z=makeOperator();z.x.op[0][0]='09.12.2026';eq(observe(z).asOf,null);
 z=makeOperator();z.x.today='09.12.2026';eq(observe(z).asOf,null);
 z=makeOperator();z.op={...z.op,shops:[{...z.op.shops[0],brand:'т2'}]};eq(observe(z).asOf,null);
 z=makeOperator();z.ep={...z.ep,shops:[{...z.ep.shops[0],code:'003'}]};eq(observe(z).asOf,null);
 z=makeOperator();z.x.op[1].push('Конв без Экстра');z.x.op[2].push('Факт,%');z.x.op.at(-1).push(.99);eq(observe(z).conversion,null);
 z=makeOperator('т2');o=observe(z);eq(o.operator,'Т2');eq(o.observations.focus[0].pct,50);eq(o.observations.focus[1].pct,96);eq(o.observations.focus[2],null);eq(o.focus.every(x=>x===null),true);
 z=makeOperator('мф');o=observe(z);eq(o.operator,'МФ');eq(o.observations.focus[0].pct,90);eq(o.observations.focus[1],null);eq(o.observations.focus[2].pct,120);
 z=makeOperator('мтс');o=observe(z);eq(o.operator,'МТС');eq(o.observations.focus[0].pct,11/10*100);eq(o.observations.focus[1],null);eq(o.observations.focus[2].pct,108);
 // A primary match must corroborate both the value and the as-of date.
 z=makeOperator();const rev=[['Выручка 1М'],['',10],['','SUM из '],['A',125]];
 const ports=[[null,null,10],['факт','Перенос номера',''],['Код ТТ (формула)','Код точки продаж','Кол-во портаций'],['A','dealer-1',12]];
 z.x.primary={blnRevenue:rev,blnMnp:ports,headers:{bln:ports.slice(0,3)}};
 o=observe(z);eq(o.focus[1].fact,125);eq(o.focus[2].fact,12);eq(o.focus[0],null);
 rev[3][1]=124;ports[3][2]=11;o=observe(z);eq(o.focus[1],null);eq(o.focus[2],null);eq(o.observations.focus[1].fact,125);
 rev[3][1]=125;ports[3][2]=12;rev[1][1]=9;ports[0][2]=9;o=observe(z);eq(o.focus[1],null);eq(o.focus[2],null);
 z=makeOperator();z.x.primary={blnRevenue:[...rev,['A',125]]};eq(observe(z).focus[1],null);
 eq(src.includes("req.action === 'q34_personal_get'"),true);
}
// Q34 v58e-c4: strict calculator policy and own portfolio snapshots.
{
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 vm.runInContext(src.slice(src.indexOf('function rutCalculatorScope_('),src.indexOf('function kpiGrades_(')),v);
 const person=(name,roleTitle,manager=true)=>({name,key:name.toLowerCase(),roleTitle,manager});
 const tm=person('Миллер Иван','ТМ'),other=person('Петров Петр','ТМ'),rut=person('Руководитель А','РТТ'),ut=person('Руководитель Б','УТТ'),seller=person('Продавец А','ПТТ',false);
 const access=[tm,other,rut,ut,seller];
 const mapping=[['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер','Руководитель','Категория'],['001','A','A','Т2','Миллер',rut.name,'Стандарт'],['002','B','B','БЛН','Миллер',rut.name,'Дота2'],['003','C','C','МТС','Петров',ut.name,'Стандарт']];
 const index=v.q34Territory_(mapping,access);
 const ctx=(user=rut)=>({user,access,scope:v.q34PersonalScope_(user,access,index,mapping,null),bookId:'id',period:'2026-12',ownHours:null});
 const date='10.12.2026',salons=[{code:'001',name:'A',brand:'т2',date},{code:'002',name:'B',brand:'блн',date}];
 const pair=(p,f=p)=>({plan:p,fact:f}),economic={phonesNet:pair(100000),creditApps:pair(10),accessories:pair(10000),services:pair(10000),insuranceShare:pair(.1),creditShare:pair(.2),attachment:2.5,combo:pair(4)};
 const snap={valid:true,snapshotOnly:true,date,salons,economic,operator:{complete:true,earnedBeforeModifiers:15000,issues:[]},blacklist:{complete:true,coefficient:1,issues:[]},workedCategory:{salon:'A',category:'Стандарт',hours:100},issues:[]};
 const match=(s=salons,d=date,cx=ctx())=>v.q34RutPortfolioMatch_(cx,s,d);
 eq(match(),true);eq(match(salons.slice().reverse()),true);eq(match([salons[0]]),false);eq(match([salons[0],salons[0]]),false);
 for(const patch of [{code:'1'},{code:'003'},{name:'A чужой'},{brand:'мтс'},{date:'09.12.2026'}])eq(match([{...salons[0],...patch},salons[1]]),false);
 eq(match(salons,'10.11.2026'),false);eq(match(salons,date,ctx(ut)),false);eq(match(salons,date,{...ctx(),period:'2026-11'}),false);
 const ownHours=[['Магазин','Сотрудник','Факт','Магазин УТ','Итого'],['A',rut.name,100,'A',100],['C',ut.name,999999,'C',999999]];
 let calls=[],mode='';
 v.SpreadsheetApp={openById:id=>({getName:()=> 'KPI ОСС Декабрь 26'})};
 v.Utilities={formatDate:()=>date};v.readScheduleRaw_=()=>({cal:{year:2026,month:12}});
 v.rutFreshGrid_=(_book,name)=>{calls.push(name);if(name==='Сопоставления'){if(mode==='mapChanged'){const m=mapping.map(r=>r.slice());m[2][4]='Петров';return m;}return mapping;}return [[name]];};
 v.kpiResultCalendar_=()=>({date:mode==='date'?'10.11.2026':date,issues:[],day:10,dim:31});
 v.q34KpiProject_=(team,kind)=>{eq(team.user.key,tm.key);eq(team.index.shops.map(s=>s.code).join(','),'001,002');return {asOf:date,shops:mode==='foreignKpi'?[salons[0],{code:'003',name:'C',brand:'мтс'}]:salons};};
 v.rutReadPrimary_=(_book,name,kind)=>{calls.push(name+':'+kind);return [];};
 v.q34TeamHoursRead_=()=>ownHours;
 v.rutAssignedPortfolio_=(u,grid,input)=>{eq(u.key,rut.key);eq(grid,mapping);eq(input.hoursGrid.length,2);eq(input.hoursGrid[1][1],rut.name);eq(JSON.stringify(input.hoursGrid).includes('999999'),false);return snap;};
 const read=()=>v.q34RutSnapshot_({getSpreadsheetTimeZone:()=> 'Europe/Moscow'},ctx());
 eq(read().valid,true);eq(calls.includes('Билайн:blnRevenue'),true);eq(calls.includes('Т2:t2Mnp'),true);
 mode='mapChanged';eq(read().error,'scope_changed');mode='date';eq(read().error,'source_unavailable');mode='foreignKpi';eq(read().error,'scope_unavailable');mode='';
 let q34='1',rutFlag='1',auth=0,reads=0,user=rut;
 v.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_GUEST_ENABLED'?q34:k==='RUT_CALCULATOR_ENABLED'?rutFlag:null})};
 v.ss_=()=>({});
 v.q34PersonalContext_=()=>{auth++;if(mode==='logout'&&auth===3)return {error:'auth'};if(mode==='disable'&&auth===3)q34='0';if(mode==='transfer'&&auth===2)return ctx(ut);if(user===seller)return {...ctx(),user:seller};return ctx(user);};
 v.q34RutSnapshot_=()=>{reads++;return mode==='changed'&&reads===2?{...snap,economic:{...economic,attachment:2.6}}:snap;};
 const get={action:'rut_calculator_get',token:'t'},run=(r=get,m='')=>{mode=m;auth=reads=0;return v.rutCalculatorRoute_(r);};
 let result=run({...get,target:ut.key,salons:['C'],snapshot:{}});eq(result.valid,true);eq(result.scopePolicy,'q34-personal-v1');eq(result.payrollConfirmed,false);eq(result.scenarioTotal,null);eq(auth,3);eq(reads,2);eq(result.salons.map(x=>x.code).join(','),'001,002');eq(result.adminSchema.every(x=>x.earned===undefined),true);
 const scope=result.scope,manual={date,grade:'3',hours:160,normHours:160,salesGross:10000,intensiveApplicable:false};
 const admin=Object.fromEntries(v.rutAdmin_({grade:'3',salons,manual:{}}).rows.map(r=>[r.id,r.budget]));
 const scenario={action:'rut_calculator_scenario',token:'t',scope,scenario:{...manual,admin}};
 const expected=v.rutCalculatorScenario_(snap,{...manual,admin}).scenarioTotal;
 result=run({...scenario,scenario:{...manual,admin,economic:{},operator:{earnedBeforeModifiers:999999},salons:['C'],blacklist:{coefficient:100}}});eq(result.valid,true);eq(result.scenarioTotal,expected);eq(result.adminSchema,undefined);
 eq(run({...scenario,scope:'wrong'}).error,'scope_changed');eq(run({...scenario,scope:undefined}).error,'bad_request');
 eq(run(get,'changed').error,'source_changed');eq(run(get,'transfer').error,'scope_changed');eq(run(get,'logout').error,'auth');eq(run(get,'disable').error,'feature_disabled');q34='1';
 rutFlag='0';eq(run().error,'feature_disabled');eq(auth,0);rutFlag='1';
 user=seller;eq(run().error,'forbidden');eq(reads,0);user=rut;
 q34='0';v.rutSnapshotRequest_=()=>snap;eq(run().scopePolicy,undefined);q34='1';
 eq(src.includes("blnRevenue:rutReadPrimary_(book,'Билайн','blnRevenue')"),true);
}
// Q34 v58e-c5: actual legacy row formula, strict fresh input gate, signed returns.
{
 const v=vm.createContext({...c,lcase_:x=>String(x??'').toLowerCase().replace(/ё/g,'е'),words_:s=>String(s??'').trim().split(/\s+/),catFor_:(T,s)=>T.grade[String(s).toLowerCase()]});
 const fn=name=>{const a=src.indexOf('function '+name+'('),line=src.slice(a,src.indexOf('\n',a));return line.endsWith('}')?line:src.slice(a,src.indexOf('\n}',a)+2);};
 vm.runInContext(src.slice(src.indexOf('function bonusSeason_('),src.indexOf('const CARD_DEFS_')),v);
 vm.runInContext(src.split('\n').find(line=>line.startsWith('const GOLD_ = '))+['rowBonus_','bonusProductKey_','bonusProductRate_','bonusPayment_','bonusDecember_','isPhoneRow_','saleFlags_'].map(fn).join('\n'),v);
 vm.runInContext(src.slice(src.indexOf('function q34SalesRateValue_('),src.indexOf('function q34PersonalSalesRead_(')),v);
 v.RAW_={TM:'Миллер'};
 const gold=vm.runInContext('GOLD_',v),header=['','Стандарт','Дота1','Дота2','Коэфф сезонности'];
 const seasonal=['Экономический блок','','','','янв-июнь=1,1 июль-дек=0,9','','A','','Стандарт'];
 const row=(n,a,b=a,d=a)=>[n,a,b,d];
 const grid=[header,seasonal,row('Услуги | Настройки','10%'),row('Аксессуары и носимая электроника 10%','10%'),row('Носимая электроника Premium 4%','4%'),row('Страхование остальное / КСЖ /','10%'),row('Смартфоны категории Standart и планшеты','10%'),row('Тариф','100'),row(gold,60),row('Абонемент',40),row('Экстра-Sim',-40)];
 const tariffs=[['Тариф','Группа','Абонемент'],['sim','Тариф',''],['gold',gold,'Абонемент'],['extra','Экстра-Sim','']];
 const schedule=[{name:'Продавец А',use:1},{name:'Продавец Б',use:0}],products={phones:{},accessories:{}};
 const read=(g=grid,t=tariffs,sch=schedule,p=products)=>v.q34SalesRates_(g,t,sch,p,'продавец а');
 const T=read();eq(T.season.status,'source');eq(T.season.months[11],.9);eq(T.grade.a,'Стандарт');eq(T.fil['продавец а'],1);
 eq(T.fil['продавец б'],undefined);eq(read(grid,tariffs,[...schedule,{name:'Продавец А',use:0}]).fil['продавец а'],undefined);
 for(const [x,y] of [['0',0],['0%',0],['12,5%',.125],['1 000',1000],['-40',-40],['',null],['#REF!',null],['10 руб',null],['NaN',null],[null,null]])eq(v.q34SalesRateValue_(x),y);
 const sale=(g,n='Тест',k=1000,q=1,p='Наличные')=>({g,n,k,q,p,s:'A',tm:'Миллер',d:'10.12.2026'});
 const pay=(r,t=T,ex={})=>v.q34StrictSaleBonus_(r,v.saleFlags_(r,ex),t);
 eq(pay(sale('Услуги','Настройка')),90);eq(pay(sale('Услуги','Настройка',-1000,-1)),-90);
 eq(pay(sale('Услуги','Услуга ЦУП')),0);eq(pay(sale('Аксессуары')),90);eq(pay(sale('Страхование и защита')),90);
 eq(pay(sale('Телефоны и планшеты','Смартфон тест')),112.5);
 eq(pay(sale('Телефоны и планшеты','Смартфон тест',1000,1,'Банковская карта')),67.5);
 eq(pay(sale('Телефоны и планшеты','Смартфон тест',1000,1,'unknown')),null);
 eq(pay(sale('Сим-карты','sim')),100);eq(pay(sale('Сим-карты','gold')),100);
 eq(pay(sale('Сим-карты','extra')),null);eq(pay(sale('Сим-карты','unknown')),null);
 eq(pay(sale('Сим-карты','sim',1000,1),T,{sim:1}),0);eq(pay(sale('Сим-карты','sim',1000,1),T,{sim:''}),null);
 for(const q of [-1,0,2,.5])eq(pay(sale('Сим-карты','sim',1000,q)),null);
 eq(pay(sale('Сим-карты','sim',-1000)),null);
 eq(pay(sale('Страхование и защита','Ренессанс Комбо')),null);eq(pay(sale('Финансовые продукты','Выкуп')),null);eq(pay(sale('Телефоны и планшеты','Trade-in')),null);eq(pay(sale('Неизвестная группа')),null);
 eq(pay(sale('Аксессуары'),read(grid.map(r=>r[0]==='Аксессуары и носимая электроника 10%'?row(r[0],'0%'):r))),0);
 eq(pay(sale('Аксессуары'),read(grid.filter(r=>r[0]!=='Аксессуары и носимая электроника 10%'))),null);
 eq(pay(sale('Аксессуары'),read([...grid,row('Аксессуары и носимая электроника 10%','20%')])),null);
 eq(pay(sale('Сим-карты','sim'),read(grid,[...tariffs,['sim','Другой','']])),null);
 eq(pay(sale('Аксессуары'),read([header,[...seasonal.slice(0,4),'',...seasonal.slice(5)],...grid.slice(2)])),null);
 eq(pay(sale('Сим-карты','sim'),read([header,[...seasonal.slice(0,4),'',...seasonal.slice(5)],...grid.slice(2)])),100);
 const conflicting=read(grid,tariffs,schedule,{phones:{'тест':null},accessories:{}});
 const k=v.bonusProductKey_('Смартфон тест',true);conflicting.products.phones[k]=null;
 eq(pay(sale('Телефоны и планшеты','Смартфон тест'),conflicting),null);
 eq(read([['','Стандарт','Стандарт','Дота2'],...grid.slice(1)]),null);
}
// Q34 v58f1: Weekly Pulse must not disclose raw tables or foreign inventory.
{
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 const person=(name,roleTitle='ТМ',manager=true)=>({name,key:name.toLowerCase(),roleTitle,manager});
 const tm=person('Миллер Иван'),other=person('Петров Петр'),sp=person('Продавец А','СП',false);
 const access=[tm,other,sp];
 const mapping=[['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер'],['001','A','A','Т2','Миллер'],['002','B','B','БЛН','Миллер'],['003','C','C','МТС','Петров'],['','D','D','Т2','Миллер']];
 const index=v.q34Territory_(mapping,access),ctx={user:tm,access,index,bookId:'id',period:'2026-12'};
 const today='10.12.2026',head=['Секрет','Салоны/Неделя','Регион','ТМ','01.09.26 - 15.09.26','16.09.26 - 30.09.26','01.10.26 - 15.10.26','16.10.26 - 31.10.26','01.11.26 - 15.11.26','01.12.26 - 15.12.26','16.12.26 - 31.12.26'];
 const grid=[head,['secretA','A','регион','Миллер',1,1,'0','1','',1,1],['secretB','B','регион','Миллер Иван',1,1,1,0,'#REF!',0,1],['secretC','C','чужой регион','Петров',1,1,1,1,1,1,1],['secretD','D','регион','Миллер',1,1,1,1,1,1,1]];
 const get=(g=grid,cx=ctx,t=today)=>v.q34PulseInventory_(cx,g,t);
 const out=get();eq(out.sourceStatus,'partial_observed');eq(out.shops.map(x=>x.code).join(','),'001,002');eq(out.periods.length,4);eq(out.periods[0].start,'01.10.2026');eq(out.periods[3].end,'15.12.2026');eq(out.shops[0].values.join(','),'0,1,,1');eq(out.shops[1].values.join(','),'1,0,,0');
 for(const secret of ['secretA','secretB','secretC','secretD','чужой регион','Петров'])eq(JSON.stringify(out).includes(secret),false);
 eq(get(grid,{...ctx,user:other}).shops[0].code,'003');eq(get(grid,{...ctx,user:sp}),null);eq(get(grid,{...ctx,access:[...access,tm]}),null);
 eq(get(grid,ctx,'09.11.2026'),null);
 eq(get([]).sourceStatus,'unavailable');eq(get([['A','B']]).sourceStatus,'unavailable');eq(get([head,head,...grid.slice(1)]).sourceStatus,'unavailable');
 eq(get([[...head,'01.10.26 - 15.10.26'],...grid.slice(1)]).sourceStatus,'unavailable');
 eq(get([[...head,'10.10.26 - 20.10.26'],...grid.slice(1)]).sourceStatus,'unavailable');
 for(const p of ['31.02.26 - 05.03.26','15.12.26 - 01.12.26','1.12.26 - 15.12.26','01.13.26 - 15.13.26','not a period'])eq(v.q34PulsePeriod_(p),null);
 eq(v.q34PulsePeriod_('01.12.2026 – 15.12.2026').end,'15.12.2026');
 let g=grid.map(r=>r.slice());g[1][3]='Петров';eq(get(g).shops[0].sourceStatus,'unconfirmed');eq(get(g).shops[0].values.every(x=>x===null),true);
 g=grid.map(r=>r.slice());g.push(grid[1].slice());eq(get(g).shops[0].values.every(x=>x===null),true);
 g=grid.map(r=>r.slice());g[1][1]='A чужой';eq(get(g).shops[0].values.every(x=>x===null),true);
 g=grid.map(r=>r.slice());g[1][6]='да';g[1][7]=false;g[1][8]=2;g[1][9]=' ';eq(get(g).shops[0].values.every(x=>x===null),true);
 v.q34KpiProject_=(cx,kind,plan,eco,t)=>{eq(cx.user.key,tm.key);eq(kind,'eco');eq(t,today);return {shops:[{code:'001',metrics:{phones:{plan:100,fact:0}}}]};};
 const project=v.q34PulseProject_(ctx,[],[],grid,today);eq(project.format,'q34-pulse-v1');eq(project.incomplete,true);eq(project.payrollConfirmed,false);eq(project.economics.shops[0].metrics.phones.fact,0);eq(project.manualSections.includes('sim_stock'),true);eq(project.inv,undefined);eq(project.eco,undefined);
 let flag='1',auth=0,reads=0,mode='';
 v.PropertiesService={getScriptProperties:()=>({getProperty:()=>flag})};v.ss_=()=>({});
 v.q34FreshContext_=()=>{auth++;if(mode==='logout'&&auth===3)return {error:'auth'};if(mode==='disable'&&auth===3)flag='0';return {...ctx,user:mode==='seller'?sp:mode==='transfer'&&auth===2?other:tm,bookId:mode==='book'&&auth===2?'changed':'id'};};
 v.q34PulseRead_=()=>{reads++;return {id:mode==='sourceId'&&reads>1?'other':'inventory',out:mode==='data'&&reads>1?{...project,incomplete:false}:project};};
 const req={action:'q34_pulse_get',token:'t'},run=(m='',r=req)=>{mode=m;auth=reads=0;return v.q34PulseRoute_(r);};
 let result=run('',{...req,target:other.key,shopKeys:['c'],raw:true,spreadsheetId:'foreign'});eq(result.format,'q34-pulse-v1');eq(auth,3);eq(reads,2);eq(result.id,undefined);
 eq(run('seller').error,'forbidden');eq(reads,0);eq(run('book').error,'scope_changed');eq(run('transfer').error,'scope_changed');eq(run('data').error,'source_changed');eq(run('sourceId').error,'source_changed');eq(run('logout').error,'auth');eq(run('disable').error,'feature_disabled');flag='1';
 flag='0';eq(run().error,'feature_disabled');eq(auth,0);flag='1';eq(run('',{...req,token:''}).error,'auth');
 eq(src.includes("req.action === 'q34_pulse_get'"),true);
}
// Q34 v58f2: semantic Weekly Pulse economy, forecast comparisons and no partial totals.
{
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 const person=(name)=>({name,key:name.toLowerCase(),roleTitle:'ТМ',manager:true});
 const tm=person('Миллер Иван'),other=person('Петров Петр'),access=[tm,other];
 const mapping=[['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер'],['001','A','A','Т2','Миллер'],['002','B','B','БЛН','Миллер'],['003','C','C','МТС','Петров']];
 const index=v.q34Territory_(mapping,access),ctx={user:tm,access,index,bookId:'id',period:'2026-12'},today='10.12.2026';
 const group=['','','','','Трафик','','Конв','','Ср. цена','L4L','','M2M','','Секрет'];
 const head=['ТМ','Бренд','Наименование ТТ','Код ТТ','План, чел','Факт, чел','План, %','Факт, %','Телефона, руб','Продажи прошлого года, ₽','Прогноз месяца, ₽','Прогноз прошлого месяца, ₽','Прогноз месяца, ₽','Секрет'];
 const row=(n,code,brand,owner,traffic,conversion,price,base,forecast,prior,cur)=>[owner,brand,n,code,100,traffic,.2,conversion,price,base,forecast,prior,cur,'DO_NOT_EXPORT'];
 const grid=[[today],group,head,[],row('A','001','Т2','Миллер',80,.18,22000,100,120,200,180),row('B','002','БЛН','Миллер',0,0,0,300,330,100,120),row('C','003','МТС','Петров',999999,.99,999999,999999,999999,999999,999999)];
 const shop=(name,code,brand,plan,fact)=>({name,code,brand,metrics:{credRev:{plan,fact}}});
 const kpi={asOf:today,shops:[shop('A','001','т2',100,80),shop('B','002','блн',0,0),shop('C','003','мтс',999999,999999)]};
 const get=(g=grid,k=kpi,cx=ctx,t=today)=>v.q34PulseEconomics_(cx,g,k,t);
 let q=get();eq(q.sourceStatus,'partial_observed');eq(q.asOf,today);eq(q.shops.map(s=>s.code).join(','),'001,002');
 const x=q.shops[0],y=q.shops[1];eq(x.traffic.plan,100);eq(x.traffic.fact,80);eq(x.traffic.unit,'count');eq(x.conversion.plan,20);eq(x.conversion.fact,18);eq(x.averagePhonePrice,22000);
 eq(y.traffic.fact,0);eq(y.conversion.fact,0);eq(y.averagePhonePrice,0);eq(y.credit.completionPct,100);eq(x.credit.completionPct,80);
 eq(x.l4l.baseline,100);eq(x.l4l.currentForecast,120);eq(x.l4l.changePct,(120/100-1)*100);eq(x.l4l.forecast,true);eq(x.m2m.changePct,(180/200-1)*100);
 eq(q.comparisonTotals.l4l.baseline,400);eq(q.comparisonTotals.l4l.currentForecast,450);eq(q.comparisonTotals.l4l.changePct,12.5);eq(q.comparisonTotals.m2m.changePct,0);
 for(const secret of ['DO_NOT_EXPORT','Петров'])eq(JSON.stringify(q).includes(secret),false);
 const containsValue=(o,value)=>o===value||!!(o&&typeof o==='object'&&Object.values(o).some(v=>containsValue(v,value)));eq(containsValue(q,999999),false);
 const clone=()=>grid.map(r=>r.slice());
 let g=clone();g[4][5]='80';g[4][7]=1.01;g[4][8]=-1;eq(get(g).shops[0].traffic.fact,null);eq(get(g).shops[0].conversion.fact,null);eq(get(g).shops[0].averagePhonePrice,null);
 g=clone();g[4][5]=1.5;eq(get(g).shops[0].traffic.fact,null);
 g=clone();g[4][9]=0;eq(get(g).shops[0].l4l.changePct,null);eq(get(g).comparisonTotals.l4l,null);
 g=clone();g[4][10]='';eq(get(g).shops[0].l4l,null);eq(get(g).comparisonTotals.l4l,null);
 g=clone();g[2][9]='Неизвестный столбец';eq(get(g).shops[0].l4l,null);
 g=clone();g[1].push('Трафик');g[2].push('Факт, чел');g[4].push(99);eq(get(g).shops[0].traffic.fact,null);
 g=clone();g[1][10]='M2M';eq(get(g).shops[0].l4l,null);
 g=clone();g[4][0]='Петров';eq(get(g).shops.map(s=>s.code).join(','),'002');eq(get(g).comparisonTotals.l4l,null);
 g=clone();g[4][3]='1';eq(get(g).shops.map(s=>s.code).join(','),'002');
 g=clone();g.push(g[4].slice());eq(get(g).shops.map(s=>s.code).join(','),'002');
 const perm=[0,1,2,3,11,12,9,10,8,6,7,4,5,13],moved=grid.map((r,i)=>i===0?r:perm.map(j=>r[j]??''));
 eq(JSON.stringify(get(moved)),JSON.stringify(q));
 eq(get(grid,{...kpi,shops:kpi.shops.slice(0,1)}).comparisonTotals.l4l,null);
 eq(get(grid,{...kpi,shops:[...kpi.shops,kpi.shops[0]]}).shops.map(s=>s.code).join(','),'002');
 eq(get(grid,{...kpi,asOf:'09.12.2026'}).sourceStatus,'unavailable');eq(get(grid,kpi,ctx,'09.12.2026').sourceStatus,'unavailable');
 eq(get([],kpi).sourceStatus,'unavailable');eq(get(grid,null).sourceStatus,'unavailable');
 eq(get(grid,{...kpi,shops:[shop('A','001','т2',null,0)]}).shops[0].credit.completionPct,null);
}
// Q34 v58g1: strict official review scope and minimal projection.
{
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 v.VMR_COACH_OFFICIAL_KEYS_=['1','2','3','5','5.1','6','6.2','6.3','7','11','12'];
 v.vmrCoachCheckDate_=value=>{const s=String(value),m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s);if(!m)return '';const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:'';};
 const person=(name,roleTitle='ТМ',manager=true)=>({name,key:name.toLowerCase(),roleTitle,manager});
 const tm=person('Миллер Иван'),other=person('Петров Петр'),a=person('Продавец А','СП',false),b=person('Продавец Б','ПТТ',false),r=person('Руководитель А','РТТ');
 const access=[tm,other,a,b,r],shops=[{key:'a',name:'A',code:'001',brand:'т2'},{key:'b',name:'B',code:'002',brand:'блн'}];
 const ctx={user:tm,owner:tm,access,shops,bookId:'id',period:'2026-12'},today='2026-12-10';
 const h=['ТТ','Фио сотрудника','Дата проверки','Оценка','ТМ','Сценарий','1. Приветствие','5.1 Вопрос','12. Критерий','Видео','Комментарий'];
 const row=(shop,fio,date,score,owner='Миллер',scene='Продажа')=>[shop,fio,date,score,owner,scene,'1','0','bad','https://secret.invalid','SECRET_COMMENT'];
 const grid=[h,row('A',a.name,today,'90,5%'),row('B',b.name,'2026-12-09',0),row('C',a.name,today,100,'Петров'),row('A',b.name,today,100,'Петров'),row('A',a.name,'2026-12-11',100),row('A',a.name,'2026-11-30',100),row('A',a.name,today,'#REF!')];
 const get=(g=grid,cx=ctx,t=today)=>v.q34VmrOfficial_(cx,g,t);
 const out=get();eq(out.rows.length,2);eq(out.rows[0].score,90.5);eq(out.rows[1].score,0);eq(out.rows[0].code,'001');eq(out.rows[0].answers['1'],1);eq(out.rows[0].answers['5.1'],0);eq(out.rows[0].answers['12'],undefined);
 for(const secret of ['SECRET_COMMENT','secret.invalid','Петров'])eq(JSON.stringify(out).includes(secret),false);
 eq(get(grid,{...ctx,user:a,shops:[shops[0]]}).rows.length,1);eq(get(grid,{...ctx,user:r,shops:[shops[0]]}).rows.length,1);
 eq(get(grid,{...ctx,user:b,shops:[shops[0]]}).rows.length,0);eq(get(grid,{...ctx,access:[...access,a]}).rows.length,1);
 eq(get(grid,{...ctx,access:[...access,person('Миллер Петр')]}).rows.length,0);
 eq(get([['ТТ','Оценка']]).sourceStatus,'unavailable');eq(get([h,h,...grid.slice(1)]).sourceStatus,'unavailable');
 eq(get([[...h,'ТТ'],...grid.slice(1)]).sourceStatus,'unavailable');
 eq(get([[...h,'1. Повтор'],...grid.slice(1)]).rows[0].answers['1'],undefined);
 for(const score of ['','-1','101','Infinity','90abc'])eq(get([h,row('A',a.name,today,score)]).rows.length,0);
 eq(get([h,row('A чужой',a.name,today,90)]).rows.length,0);eq(get([h,row('A',a.name,'2026-12-00',90)]).rows.length,0);
 eq(get([h,row('A',a.name,today,90,'Миллер','https://secret.invalid')]).rows[0].scenario,null);
 let flag='1',auth=0,reads=0,mode='';
 v.PropertiesService={getScriptProperties:()=>({getProperty:()=>flag})};v.ss_=()=>({});
 v.q34VmrScope_=()=>{auth++;if(mode==='logout'&&auth===3)return {error:'auth'};if(mode==='disable'&&auth===3)flag='0';return {...ctx,bookId:mode==='change'&&auth===2?'other':'id'};};
 v.q34VmrRead_=()=>{reads++;return {id:mode==='source'&&reads>1?'other':'source',source:'external',out};};
 const req={action:'q34_vmr_get',token:'t'},run=(m='',r=req)=>{mode=m;auth=reads=0;return v.q34VmrRoute_(r);};
 let result=run('',{...req,target:b.key,raw:true,shopKeys:['c']});eq(result.format,'q34-vmr-v1');eq(result.rows.length,2);eq(result.manualAvailable,false);eq(result.coachingAvailable,false);eq(result.id,undefined);eq(auth,3);eq(reads,2);
 eq(run('change').error,'scope_changed');eq(run('source').error,'source_changed');eq(run('logout').error,'auth');eq(run('disable').error,'feature_disabled');flag='1';flag='0';eq(run().error,'feature_disabled');eq(auth,0);flag='1';
 eq(run('',{...req,token:''}).error,'auth');eq(src.includes("req.action === 'q34_vmr_get'"),true);
}
// Q34 v58g2: manual score, strict author and recipient, source isolation.
{
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 v.MANUAL_VMR_HEAD=['ID','Ключ','ФИО','Роль','ТТ','Дата','Оценка','Критерии','Комментарий','Отправлен','Картинка'];
 v.MANUAL_VMR_SCORED=['1','2','3','5','5.1','6','6.2','7','11'];
 const person=(name,roleTitle='ТМ',manager=true)=>({name,key:name.toLowerCase(),roleTitle,manager});
 const tm=person('Миллер Иван'),other=person('Петров Петр'),rut=person('Руководитель А','РТТ'),ut=person('Руководитель Б','УТТ'),a=person('Продавец А','СП',false),b=person('Продавец Б','ПТТ',false);
 const access=[tm,other,rut,ut,a,b],mapping=[['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер','Руководитель'],['001','A','A','Т2','Миллер',rut.name],['002','B','B','БЛН','Миллер',ut.name],['003','C','C','МТС','Петров','']];
 const index=v.q34Territory_(mapping,access),hours=[['Магазин','Сотрудник','Факт','Магазин УТ','Итого'],['A',a.name,100,'A',100],['B',b.name,80,'B',80]];
 const ctx=(user=tm)=>({user,owner:tm,access,shops:user===tm?index.shops.filter(s=>s.owner===tm.key):v.q34PersonalScope_(user,access,index,mapping,hours).shops,bookId:'id',period:'2026-12'});
 const today='2026-12-10',h=v.MANUAL_VMR_HEAD;
 for(const [d,expect] of [['2026-12-10',today],['10.12.2026',today],['10.12.2026 09:00',today],['1.12.2026','2026-12-01'],['2026-02-29',''],['29.02.2024','2024-02-29'],['2026-12-32',''],['10.12.2026junk','']])eq(v.q34VmrDate_(d),expect);
 const score=answers=>v.q34VmrManualScore_(answers)?.score??null;
 for(const [answers,n] of [[{'1':1,'12':1},107],[{'1':0,'12':1},7],[{'1':0},0],[{'1':1,'2':0,'3':null},50],[{'1':1,'2':0,'3':0},33.33],[{'1':null,'12':1},null],[{'12':1},null],[{'1':'1'},null],[{'1':2},null],[[],null],[null,null]])eq(score(answers),n);
 const row=(id,author,shop,target,answers={'1':1,'12':1},over={})=>[id,author.key,author.name,author.roleTitle,shop,'10.12.2026',score(answers),JSON.stringify({fio:target?.name||'',targetKey:target?.key||'',answers,...over}),'SECRET_COMMENT','10.12.2026 10:00','SECRET_IMAGE'];
 const grid=[h,row('a1',tm,'A',a),row('a2',rut,'A',null,{'1':0}),row('b1',ut,'B',b),row('bad1',other,'A',a),row('bad2',rut,'B',b),row('bad3',tm,'A',b),row('bad4',tm,'A',null),row('bad5',tm,'A',a,{'1':1},{targetKey:b.key}),row('bad6',tm,'A',a,{'1':1},{fio:b.name})];
 const get=(g=grid,cx=ctx(),m=mapping,hh=hours)=>v.q34VmrManualProject_(cx,g,m,hh,today);
 let q=get();eq(q.rows.length,3);eq(q.rows[0].score,107);eq(q.rows[1].score,0);eq(q.rows[1].recipient,null);eq(q.bonusEligible,false);eq(q.rows.every(r=>r.bonusEligible===false),true);
 eq(q.rows[0].mine,true);eq(q.rows[0].received,false);eq(q.rows[0].recipient,a.name);eq(q.rows[0].author,tm.name);
 for(const secret of ['SECRET_COMMENT','SECRET_IMAGE','bad1','Петров'])eq(JSON.stringify(q).includes(secret),false);
 eq(get(grid,ctx(rut)).rows.length,2);eq(get(grid,ctx(ut)).rows.length,1);eq(get(grid,ctx(a)).rows.length,1);eq(get(grid,ctx(a)).rows[0].received,true);eq(get(grid,ctx(b)).rows.length,1);
 let g=grid.map(r=>r.slice());g[1][6]=100;eq(get(g).rows.length,2);
 g=grid.map(r=>r.slice());g[1][7]='invalid json';eq(get(g).rows.length,2);
 g=grid.map(r=>r.slice());g.push(g[1].slice());eq(get(g).rows.length,2);
 g=grid.map(r=>r.slice());g[1][5]='11.12.2026';eq(get(g).rows.length,2);
 g=grid.map(r=>r.slice());g[1][2]='Другой автор';eq(get(g).rows.length,2);
 g=grid.map(r=>r.slice());g[1][3]='УТТ';eq(get(g).rows.length,2);
 g=grid.map(r=>r.slice());g[1][7]=JSON.stringify({fio:a.name,answers:{'1':1,'12':1}});eq(get(g).rows.length,3);
 eq(get(grid,ctx(),mapping,[hours[0],hours[2]]).rows.length,2);
 eq(get([['wrong'],...grid.slice(1)]).sourceStatus,'unavailable');
 const moved=mapping.map(r=>r.slice());moved[1][4]='Петров';eq(get(grid,ctx(),moved).rows.length,1);
 let flag='1',auth=0,reads=0,mode='';
 v.PropertiesService={getScriptProperties:()=>({getProperty:()=>flag})};v.ss_=()=>({});
 v.q34VmrScope_=()=>{auth++;if(mode==='logout'&&auth===3)return {error:'auth'};if(mode==='disable'&&auth===3)flag='0';return {...ctx(),bookId:mode==='change'&&auth===2?'other':'id'};};
 v.q34VmrManualRead_=()=>{reads++;return mode==='source'&&reads>1?{...q,rows:[]}:q;};
 const req={action:'q34_vmr_manual_get',token:'t'},run=(m='',r=req)=>{mode=m;auth=reads=0;return v.q34VmrManualRoute_(r);};
 let result=run('',{...req,target:b.key,raw:true,shopKeys:['c']});eq(result.format,'q34-vmr-manual-v1');eq(result.rows.length,3);eq(result.canSend,false);eq(result.bonusEligible,false);eq(auth,3);eq(reads,2);
 eq(run('change').error,'scope_changed');eq(run('source').error,'source_changed');eq(run('logout').error,'auth');eq(run('disable').error,'feature_disabled');flag='1';flag='0';eq(run().error,'feature_disabled');eq(auth,0);flag='1';
 eq(run('',{...req,token:''}).error,'auth');eq(src.includes("req.action === 'q34_vmr_manual_get'"),true);
}
// Q34 v58g3: guarded write, idempotency, optimistic revision, no notification dispatch.
{
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 v.MANUAL_VMR_HEAD=['ID','Ключ','ФИО','Роль','ТТ','Дата','Оценка','Критерии','Комментарий','Отправлен','Картинка'];
 v.MANUAL_VMR_SCORED=['1','2','3','5','5.1','6','6.2','7','11'];
 v.safeCell_=x=>/^[=+\-@]/.test(String(x))?"'"+x:String(x);
 v.manualVmrRequestIds_=x=>JSON.parse(x).requestIds||[];
 const crypto=require('node:crypto');
 v.Utilities={DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_a,p)=>Array.from(crypto.createHash('sha256').update(p).digest()),formatDate:()=> '10.12.2026 10:00',getUuid:()=> 'new-id'};
 const person=(name,roleTitle='ТМ',manager=true)=>({name,key:name.toLowerCase(),roleTitle,manager});
 const tm=person('Миллер Иван'),other=person('Петров Петр'),rut=person('Руководитель А','РТТ'),a=person('Продавец А','СП',false),b=person('Продавец Б','ПТТ',false);
 const access=[tm,other,rut,a,b],mapping=[['Код ТТ','Салон','Салон','Бренд','РДО / ТМ / ВрИО ТМ / Партнер','Руководитель'],['001','A','A','Т2','Миллер',rut.name],['002','B','B','БЛН','Петров','']];
 const index=v.q34Territory_(mapping,access),hours=[['Магазин','Сотрудник','Факт','Магазин УТ','Итого'],['A',a.name,100,'A',100],['B',b.name,80,'B',80]];
 const ctx=(user=tm)=>({user,owner:tm,access,shops:user===tm?index.shops.filter(s=>s.owner===tm.key):v.q34PersonalScope_(user,access,index,mapping,hours).shops,bookId:'id',period:'2026-12'});
 const today='2026-12-10',h=v.MANUAL_VMR_HEAD;
 const req={action:'q34_vmr_manual_save',token:'t',requestId:'a'.repeat(32),revision:0,code:'001',targetKey:a.key,date:'10.12.2026',answers:{'1':1,'12':1},comment:'Тестовая запись'};
 const target=(p={},cx=ctx(),m=mapping,hh=hours)=>v.q34VmrWriteTarget_(cx,m,hh,{...req,...p},today);
 let t=target();eq(t.score,107);eq(t.author.key,tm.key);eq(t.recipient.key,a.key);eq(t.shop.code,'001');eq(target({author:other.key,score:999,tt:'B'}).author.key,tm.key);eq(target({author:other.key,score:999,tt:'B'}).score,107);
 for(const p of [{code:'1'},{code:'002'},{targetKey:b.key},{targetKey:tm.key},{targetKey:''}])eq(target(p).error,'bad_target');
 eq(target({targetKey:''},ctx(rut)).recipient,null);eq(target({},ctx(a)).error,'forbidden');
 eq(target({date:'11.12.2026'}).error,'bad_date');eq(target({date:'31.11.2026'}).error,'bad_date');
 eq(target({requestId:'bad'}).error,'bad_request');eq(target({revision:-1}).error,'bad_request');
 eq(target({comment:'x'}).error,'bad_comment');eq(target({answers:{'1':null}}).error,'bad_value');eq(target({img:'https://example.invalid'}).error,'bad_image');
 eq(target({},ctx(),mapping,[hours[0],hours[2]]).error,'bad_target');
 const plan=(grid,t0=t,id='id1')=>v.q34VmrWritePlan_(grid,t0,'10.12.2026 10:00',id);
 const first=plan([h]);eq(first.row,2);eq(first.revision,1);eq(first.duplicate,false);eq(first.values[6],'107');
 const meta=JSON.parse(first.values[7]);eq(meta.q34.code,'001');eq(meta.q34.owner,tm.key);eq(meta.q34.notificationStatus,'pending_review');eq(meta.q34.receipts.length,1);eq(meta.q34.receipts[0].hash.length,64);
 const saved=[h,first.values];eq(plan(saved).duplicate,true);eq(plan(saved).revision,1);
 eq(plan(saved,target({comment:'Другая запись'})).error,'request_conflict');
 eq(plan(saved,target({requestId:'b'.repeat(32)})).error,'revision_conflict');
 const edit=target({requestId:'b'.repeat(32),revision:1,answers:{'1':0},comment:'Изменение'});
 const second=plan(saved,edit);eq(second.row,2);eq(second.values[0],'id1');eq(second.revision,2);eq(second.values[6],'0');
 const edited=[h,second.values];eq(plan(edited,t).duplicate,true);eq(plan(edited,t).revision,1);eq(plan(edited,edit).revision,2);eq(JSON.parse(second.values[7]).q34.receipts.length,2);
 eq(plan([h,first.values,first.values]).error,'state_invalid');eq(plan([['bad']]).error,'schema_unavailable');
 const legacy=first.values.slice();const lm=JSON.parse(legacy[7]);delete lm.q34;legacy[7]=JSON.stringify(lm);eq(plan([h,legacy]).error,'legacy_review_required');
 eq(plan([h,legacy],target({requestId:'c'.repeat(32),revision:1})).error,'legacy_review_required');
 const bad=first.values.slice();const bm=JSON.parse(bad[7]);bm.q34.receipts[0].hash='bad';bad[7]=JSON.stringify(bm);eq(plan([h,bad]).error,'state_invalid');
 const injected=plan([h],target({comment:'=1+1'}));eq(injected.values[8],"'=1+1");
 const history=v.q34VmrManualProject_(ctx(),saved,mapping,hours,today);eq(history.rows[0].revision,1);eq(history.rows[0].bonusEligible,false);
 eq(v.q34VmrManualProject_(ctx(a),saved,mapping,hours,today).rows[0].revision,undefined);
 let flag='1',writeFlag='1',auth=0,reads=0,writes=0,flush=0,locks=0,releases=0,mode='',storage=[h];
 v.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_GUEST_ENABLED'?flag:k==='Q34_VMR_WRITE_ENABLED'?writeFlag:null})};
 v.CONFIG={SHEET_MANUAL_VMR:'manual'};
 v.q34VmrScope_=()=>{auth++;if(mode==='logout'&&auth===3)return {error:'auth'};if(mode==='disable'&&auth===3)writeFlag='0';return {...ctx(),bookId:mode==='scope'&&auth===2?'changed':'id'};};
 v.q34VmrWriteRead_=()=>{reads++;return mode==='target'&&reads===2?{error:'bad_target'}:t;};
 v.LockService={getScriptLock:()=>({tryLock:()=>{locks++;return mode!=='busy'},releaseLock:()=>releases++})};
 let sheetReads=0;const sh={getLastRow:()=>storage.length,getLastColumn:()=>11,getRange:(row,col,n)=>({getDisplayValues:()=>{sheetReads++;return mode==='sheet'&&sheetReads===2?[h,first.values]:storage;},setNumberFormat:()=>({setValues:rows=>{writes++;storage=storage.slice();storage[row-1]=rows[0];}})})};
 v.ss_=()=>({getSheetByName:()=>sh});v.SpreadsheetApp={flush:()=>{flush++;if(mode==='flush')throw Error('uncertain');}};v.cacheDrop_=()=>{};
 v.manualVmrNotifyChanged_=()=>{throw Error('must not dispatch');};
 const run=(m='',r=req)=>{mode=m;auth=reads=writes=flush=locks=releases=sheetReads=0;return v.q34VmrManualSave_(r);};
 let result=run();eq(result.ok,true);eq(result.revision,1);eq(result.notificationStatus,'pending_review');eq(result.bonusEligible,false);eq(writes,1);eq(flush,1);eq(auth,3);eq(reads,3);eq(releases,1);
 result=run();eq(result.duplicate,true);eq(writes,0);eq(releases,1);
 storage=[h];eq(run('busy').error,'busy');eq(writes,0);eq(releases,0);
 eq(run('scope').error,'scope_changed');eq(writes,0);eq(releases,1);eq(run('target').error,'scope_changed');eq(writes,0);
 eq(run('logout').error,'auth');eq(writes,0);eq(run('sheet').error,'source_changed');eq(writes,0);
 eq(run('disable').error,'feature_disabled');eq(writes,0);writeFlag='1';
 writeFlag='0';eq(run().error,'feature_disabled');eq(auth,0);writeFlag='1';
 eq(run('flush').error,'write_status_unknown');eq(writes,1);eq(run().duplicate,true);eq(writes,0);
 eq(src.includes("req.action === 'q34_vmr_manual_save'"),true);
}
// Q34 v58g4: coaching assignments, exact review identity, follow-up ambiguity and guarded writes.
{
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 v.MANUAL_VMR_SCORED=['1','2','3','5','5.1','6','6.2','7','11'];
 v.VMR_COACH_OFFICIAL_KEYS_=['1','2','3','5','5.1','6','6.2','6.3','7','11','12'];
 const crypto=require('node:crypto');
 v.Utilities={DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_a,p)=>Array.from(crypto.createHash('sha256').update(p).digest()),getUuid:()=> 'new-id'};
 const tm={key:'tm',name:'TM',roleTitle:'ТМ',manager:true},seller={key:'a',name:'A',roleTitle:'СП',manager:false};
 const shop={key:'salon',name:'Salon',code:'001',owner:'tm',brand:'т2'};
 const ctx={user:tm,owner:tm,shops:[shop],period:'2026-12',bookId:'id'},today='2026-12-10';
 const row={reviewRef:'a'.repeat(64),targetKey:'a',source:'official',date:'2026-12-08',code:'001',shop:'Salon',name:'A',score:75,answers:{'1':0,'2':1,'6.3':0,'12':0}};
 const other={...row,reviewRef:'b'.repeat(64),targetKey:'b',name:'B',code:'002',shop:'Other'};
 const project=(rows=[row,other],entries=[],cx=ctx,t=today)=>v.q34VmrCoachProject_(cx,rows,entries,t);
 eq(project().candidates.length,1);eq(project().candidates[0].criteria.join(','),'1');eq(project().candidates[0].targetKey,undefined);eq(project().bonusEligible,false);
 eq(project([{...row,score:80}]).candidates.length,0);eq(project([{...row,score:0}]).candidates.length,1);eq(project([{...row,score:null}]).candidates.length,0);
 eq(project([row,row]).candidates.length,0);
 eq(project([{...row,source:'manual',score:70,answers:{'1':0,'4':0,'12':0}}]).candidates[0].criteria.join(','),'1');
 const request={action:'q34_vmr_coach_assign',token:'t',reviewRef:row.reviewRef,criterion:'1',text:'Отработать приветствие'};
 const plan=(r=request,rows=[row,other],entries=[],cx=ctx)=>v.q34VmrCoachPlan_(cx,rows,entries,r,today,'new-id');
 const p=plan();eq(p.duplicate,false);eq(p.entry.target,'a');eq(p.entry.by,'tm');eq(p.entry.code,'001');eq(p.entry.notificationStatus,'pending_review');
 eq(plan({...request,target:'b',score:1,code:'002'}).entry.target,'a');
 eq(plan({...request,reviewRef:other.reviewRef}).error,'bad_review');eq(plan({...request,criterion:'2'}).error,'bad_criterion');eq(plan({...request,criterion:'6.3'}).error,'bad_criterion');
 eq(plan({...request,text:'bad'}).error,'bad_text');eq(plan(request,[row,row]).error,'bad_review');eq(plan(request,[row],[],{...ctx,user:seller}).error,'forbidden');
 eq(plan(request,[row],[p.entry]).duplicate,true);eq(plan({...request,text:'Другой текст'},[row],[p.entry]).error,'already_assigned');eq(plan(request,[row],[p.entry,p.entry]).error,'state_invalid');
 const later=(over={})=>({...row,reviewRef:'c'.repeat(64),date:'2026-12-11',score:85,answers:{'1':1},...over});
 const compare=(rows)=>v.q34VmrCoachCompare_(p.entry,rows);
 eq(compare([row,later({date:today})]).status,'awaiting_review');eq(compare([later({code:'002'})]).status,'awaiting_review');eq(compare([later({targetKey:'b'})]).status,'awaiting_review');
 eq(compare([later()]).status,'criterion_passed');eq(compare([later({answers:{'1':0}})]).status,'criterion_failed');eq(compare([later({answers:{}})]).status,'criterion_unknown');
 eq(compare([later(),later({reviewRef:'d'.repeat(64)})]).status,'ambiguous');eq(compare([later(),later({source:'manual',reviewRef:'d'.repeat(64)})]).status,'criterion_passed');
 let q=project([row,later()],[p.entry],ctx,'2026-12-12');eq(q.items.length,1);eq(q.items[0].status,'criterion_passed');eq(q.items[0].target,undefined);
 eq(project([row],[p.entry],{...ctx,user:seller}).candidates.length,0);eq(project([row],[p.entry],{...ctx,user:seller}).items.length,1);
 eq(project([row],[p.entry],{...ctx,user:{...seller,key:'b'}}).items.length,0);eq(project([row],[{...p.entry,owner:'foreign'}]).items.length,0);
 eq(project([row],[{...p.entry,q34Version:undefined}]).items.length,0);eq(project([row],[p.entry,p.entry]).items.length,0);
 let flag='1',writeFlag='1',auth=0,reads=0,writes=0,flush=0,releases=0,mode='',storage=[['Действие · JSON']];
 v.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_GUEST_ENABLED'?flag:k==='Q34_VMR_COACH_WRITE_ENABLED'?writeFlag:null})};
 v.VMR_COACH_SHEET_='coach';v.q34VmrScope_=()=>{auth++;if(mode==='logout'&&auth===3)return {error:'auth'};if(mode==='disabled'&&auth===3)writeFlag='0';return {...ctx,bookId:mode==='scope'&&auth===2?'changed':'id',user:mode==='seller'?seller:tm};};
 v.q34VmrCoachRead_=()=>{reads++;return {rows:mode==='source'&&reads===2?[]:[row],entries:storage.slice(1).map(r=>JSON.parse(r[0])),grid:storage,today,officialId:'source',officialSource:'external'};};
 v.LockService={getScriptLock:()=>({tryLock:()=>mode!=='busy',releaseLock:()=>releases++})};
 const sh={getLastRow:()=>storage.length,getRange:()=>({getDisplayValues:()=>mode==='sheet'?[...storage,['changed']]:storage,setNumberFormat:()=>({setValues:rows=>{writes++;storage=[...storage,...rows];}})})};
 v.ss_=()=>({getSheetByName:()=>sh});v.SpreadsheetApp={flush:()=>{flush++;if(mode==='flush')throw Error('uncertain');}};
 const run=(m='',r=request)=>{mode=m;auth=reads=writes=flush=releases=0;return v.q34VmrCoachRoute_(r);};
 let result=run();eq(result.ok,true);eq(result.duplicate,false);eq(writes,1);eq(flush,1);eq(auth,3);eq(reads,2);eq(releases,1);
 result=run();eq(result.duplicate,true);eq(writes,0);eq(releases,1);
 eq(run('',{...request,action:'q34_vmr_coach_get'}).items.length,1);eq(writes,0);eq(releases,0);
 storage=[['Действие · JSON']];
 for(const [m,e] of [['busy','busy'],['scope','scope_changed'],['source','source_changed'],['logout','auth'],['sheet','source_changed'],['seller','forbidden']]){eq(run(m).error,e);eq(writes,0);}
 eq(run('disabled').error,'feature_disabled');eq(writes,0);writeFlag='1';
 writeFlag='0';eq(run().error,'feature_disabled');eq(auth,0);writeFlag='1';
 eq(run('flush').error,'write_status_unknown');eq(writes,1);eq(run().duplicate,true);eq(writes,0);
 eq(src.includes("req.action === 'q34_vmr_coach_get' || req.action === 'q34_vmr_coach_assign'"),true);
}
// Q34 v58g5: scoped inbox, durable source receipts, no push dispatch.
{
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 v.MANUAL_VMR_SCORED=['1','2','3','5','5.1','6','6.2','7','11'];
 v.VMR_COACH_OFFICIAL_KEYS_=['1','2','3','5','5.1','6','6.2','6.3','7','11','12'];
 const crypto=require('node:crypto');
 v.Utilities={DigestAlgorithm:{SHA_256:'sha256'},computeDigest:(_a,p)=>Array.from(crypto.createHash('sha256').update(p).digest())};
 const tm={key:'tm',name:'TM',roleTitle:'ТМ',manager:true},rut={key:'rut',name:'RUT',roleTitle:'РТТ',manager:true},seller={key:'a',name:'A',roleTitle:'СП',manager:false};
 const shop={key:'salon',name:'Salon',code:'001',owner:'tm',brand:'т2'},today='2026-12-10',ctx={user:tm,owner:tm,shops:[shop],period:'2026-12',bookId:'id'};
 const meta={q34:{notificationStatus:'pending_review',revision:1,owner:'tm',code:'001',receipts:[{id:'a'.repeat(32),hash:'b'.repeat(64),revision:1}]}};
 const notice=(id='id1',author='tm',target='a',at='09.12.2026 10:00',m=meta)=>v.q34VmrNoticeMeta_(m,id,author,target,at,today);
 const n1=notice();eq(n1.ref.length,64);eq(n1.day,'2026-12-09');eq(n1.at,'2026-12-09T10:00:00');eq(n1.revision,1);
 for(const at of ['10.12.2026 25:00','11.12.2026 10:00','09.12.2026 10:60','bad','31.11.2026 10:00'])eq(notice('id1','tm','a',at),null);
 eq(notice('id1','tm','a','09.12.2026 10:00',{}),null);
 eq(notice('id1','tm','a','09.12.2026 10:00',{q34:{...meta.q34,receipts:[]}}),null);
 eq(notice('id1','tm','a','09.12.2026 10:00',{q34:{...meta.q34,notificationStatus:'other'}}),null);
 const r1={shop:'Salon',code:'001',score:75,notice:n1,received:false};
 const r2={...r1,score:80,notice:notice('id2','rut','a')};
 const r3={...r1,score:60,notice:notice('id3','rut','rut')};
 const foreign={...r1,code:'002',shop:'Other',notice:notice('foreign','other','a')};
 const legacy={...r1,notice:null};
 const base={reviewRef:'c'.repeat(64),targetKey:'a',source:'official',date:'2026-12-08',code:'001',shop:'Salon',name:'A',score:75,answers:{'1':0}};
 const entry={q34Version:1,id:'coach1',owner:'tm',code:'001',tt:'Salon',target:'a',by:'tm',source:'official',ref:base.reviewRef,baseDate:base.date,score:75,criterion:'1',text:'PRIVATE_COACH_TEXT',since:'2026-12-09'};
 const coach={rows:[base],entries:[entry],noticeEntries:[entry]};
 const get=(user=tm,rows=[r1,r2,r3,foreign,legacy],cc=coach,day=today)=>v.q34VmrInboxProject_({...ctx,user},{sourceStatus:'partial_observed',rows},cc,day);
 let out=get();eq(out.format,'q34-vmr-inbox-v1');eq(out.pushDelivered,false);eq(out.bonusEligible,false);eq(out.items.length,1);eq(out.items[0].kind,'manual_digest');eq(out.items[0].text.includes('3'),true);
 out=get(rut);eq(out.items.filter(x=>x.kind==='manual_alert').length,1);eq(out.items.find(x=>x.kind==='manual_digest').text.includes('1'),true);
 const personal=[{...r1,received:true},{...r2,received:true},r3,foreign,legacy];
 out=get(seller,personal);eq(out.items.length,3);eq(out.items.filter(x=>x.kind==='manual_received').length,2);eq(out.items.filter(x=>x.kind==='coach_assigned').length,1);
 for(const secret of ['PRIVATE_COACH_TEXT','targetKey','noticeEntries','PRIVATE_COMMENT','coach1','foreign'])eq(JSON.stringify(out).includes(secret),false);
 eq(out.items.every(x=>x.delivery==='in_app_only'&&x.tab==='vmr'),true);
 const oldId=out.items.find(x=>x.kind==='manual_received'&&x.at===n1.at&&x.id===v.q34VmrCoachHash_(['vmr_inbox_v1','a','manual_received',n1.ref])).id;
 const rev2={q34:{...meta.q34,revision:2,receipts:[...meta.q34.receipts,{id:'d'.repeat(32),hash:'e'.repeat(64),revision:2}]}};
 const newer={...r1,received:true,notice:notice('id1','tm','a','10.12.2026 11:00',rev2)};
 out=get(seller,[newer],null);eq(out.items.length,1);eq(out.items[0].id,oldId);eq(out.items[0].revision,2);eq(out.items[0].day,today);
 eq(get(seller,[newer,newer],null).items.length,0);eq(get(seller,[{...newer,received:false}],null).items.length,0);
 eq(get(seller,[],{...coach,noticeEntries:[]}).items.length,0);
 eq(get(seller,[],{...coach,noticeEntries:[{...entry,by:'a'}]}).items.length,0);
 eq(get(seller,[],{...coach,noticeEntries:[entry,entry]}).items.length,0);
 eq(get(seller,[],{...coach,rows:[]}).items.length,0);
 eq(get(tm,[{...r1,notice:notice('id4','tm','a','10.12.2026 10:00')}],null).items.length,0);
 eq(get(rut,[{...r1,score:80}],null).items.length,0);
 let flag='1',inbox='1',auth=0,reads=0,mode='';
 v.PropertiesService={getScriptProperties:()=>({getProperty:k=>k==='Q34_GUEST_ENABLED'?flag:k==='Q34_VMR_INBOX_ENABLED'?inbox:null})};
 v.ss_=()=>({});v.q34VmrScope_=()=>{auth++;if(mode==='logout'&&auth===3)return {error:'auth'};if(mode==='disable'&&auth===3)inbox='0';return {...ctx,bookId:mode==='scope'&&auth===2?'changed':'id'};};
 v.q34VmrInboxRead_=()=>{reads++;return mode==='source'&&reads===2?{...get(),items:[]}:get();};
 const req={action:'q34_vmr_inbox_get',token:'t'},run=(m='',r=req)=>{mode=m;auth=reads=0;return v.q34VmrInboxRoute_(r);};
 let result=run('',{...req,target:'foreign',raw:true});eq(result.ok,true);eq(result.items.length,1);eq(auth,3);eq(reads,2);
 eq(run('scope').error,'scope_changed');eq(run('source').error,'source_changed');eq(run('logout').error,'auth');eq(run('disable').error,'feature_disabled');inbox='1';
 inbox='0';eq(run().error,'feature_disabled');eq(auth,0);inbox='1';
 flag='0';eq(run().error,'feature_disabled');eq(auth,0);flag='1';
 eq(run('',{...req,token:''}).error,'auth');
 eq(src.includes("req.action === 'q34_vmr_inbox_get'"),true);
 eq(src.includes("if(strictVmr&&String(r[3])==='vmr')continue;"),true);
 for(const name of ['runManualVmrDigest_','vmrWatch_']){const i=src.indexOf('function '+name+'(');eq(src.slice(i,i+220).includes("getProperty('Q34_GUEST_ENABLED')==='1')return;"),true);}
}
// Q34 v58g6: official coverage is not filtered or mixed with manual reviews.
{
 const v=vm.createContext({...c});vm.runInContext(src.slice(src.indexOf('function q34Territory_('),src.indexOf('function kpiShops_(')),v);
 v.VMR_COACH_OFFICIAL_KEYS_=['1','2','3','5','5.1','6','6.2','6.3','7','11','12'];
 const tm={key:'миллер иван',name:'Миллер Иван',roleTitle:'ТМ',manager:true},other={key:'петров иван',name:'Петров Иван',roleTitle:'ТМ',manager:true},seller={key:'продавец а',name:'Продавец А',roleTitle:'СП',manager:false};
 const shops=['A','B','C','D'].map((name,i)=>({name,key:name.toLowerCase(),code:'00'+(i+1),owner:tm.key,brand:'т2'}));
 const ctx={user:tm,owner:tm,access:[tm,other,seller],shops,period:'2026-12',bookId:'id'},today='2026-12-10';
 const h=['ТТ','Фио сотрудника','Дата проверки','Оценка','ТМ','Сценарий','1. Приветствие'];
 const row=(shop,date,score,owner='Миллер',fio=seller.name)=>[shop,fio,date,score,owner,'Продажа','1'];
 const g=[h,row('A','01.12.2026',70),row('A','02.12.2026',90),row('B','03.12.2026',79.99),row('C','04.12.2026',0),row('E','05.12.2026',100,'Петров'),row('A','30.11.2026',0),row('A','11.12.2026',0)];
 const coverage=(grid=g,cx=ctx,t=today)=>v.q34VmrCoverage_(cx,grid,t);
 let q=coverage();eq(q.state,'provisional');eq(q.total,4);eq(q.measured,3);eq(q.passed,1);eq(q.ratio,.25);eq(q.lastCheck,'2026-12-04');eq(q.stores[0].average,80);eq(q.stores[1].passed,false);eq(q.stores[2].average,0);eq(q.stores[3].average,null);eq(q.stores[3].passed,false);eq(q.manualIncluded,false);eq(q.payrollConfirmed,false);
 eq(coverage([h]).state,'no_checks');eq(coverage([h]).ratio,null);
 eq(coverage([h,row('A','01.12.2026',0)]).ratio,0);
 eq(coverage([h,row('A','01.12.2026',79.999)]).ratio,0);
 eq(coverage([h,row('A','01.12.2026',80)]).ratio,.25);
 eq(coverage([h,row('A','01.12.2026',80,'Миллер','Не в текущем штате')]).ratio,.25);
 for(const bad of [row('A','01.12.2026',''),row('A','01.12.2026',101),row('A','bad',90),row('A','01.12.2026',90,'Петров'),row('A чужой','01.12.2026',90),g[1]]){const out=coverage([...g,bad]);eq(out.state,'identity_unconfirmed');eq(out.ratio,null);}
 eq(coverage([['bad'],...g.slice(1)]).state,'unavailable');eq(coverage(g,{...ctx,shops:[...shops,{...shops[0]}]}).state,'unavailable');
 eq(coverage(g,{...ctx,shops:[...shops,{...shops[0],code:null}]}).state,'unavailable');
 eq(coverage(g,{...ctx,user:seller}),null);
 const official={sourceStatus:'partial_observed',rows:[{source:'official',date:'2026-12-01',code:'001',shop:'A',name:seller.name,score:70,answers:{'1':0,'2':1}},{source:'official',date:'2026-12-02',code:'001',shop:'A',name:seller.name,score:90,answers:{'1':1}},{source:'official',date:'2026-12-03',code:'002',shop:'B',name:'Продавец Б',score:0,answers:{'1':0}},{source:'official',date:'2026-12-03',code:'005',shop:'E',name:'Чужой',score:100,answers:{'1':1}}]};
 const manual={sourceStatus:'partial_observed',rows:[{source:'manual',date:'2026-12-02',code:'001',shop:'A',recipient:seller.name,score:107,answers:{'1':1,'12':1}},{source:'manual',date:'2026-12-04',code:'002',shop:'B',recipient:null,score:50,answers:{'1':null}}]};
 const analytics=(filter={},cx=ctx)=>v.q34VmrAnalytics_(cx,official,manual,filter,today);
 q=analytics();eq(q.total.count,5);eq(q.total.average,317/5);eq(q.official.count,3);eq(q.manual.count,2);eq(q.shops.length,4);eq(q.shops[3].average,null);eq(q.criteria['1'].count,4);eq(q.criteria['1'].rate,50);eq(q.criteria['2'].rate,100);eq(q.criteria['3'].rate,null);eq(q.days.length,4);
 eq(analytics({source:'manual'}).total.count,2);eq(analytics({source:'official',quality:'pass'}).total.count,1);eq(analytics({codes:['001'],from:'2026-12-02',to:'2026-12-02'}).total.count,2);eq(analytics({person:seller.name}).total.count,3);eq(analytics({}, {...ctx,user:seller,shops:[shops[0]]}).total.count,3);
 for(const bad of [{source:'bad'},{quality:'bad'},{codes:['005']},{codes:['001','001']},{codes:['1']},{from:'2026-12-11'},{from:'2026-12-05',to:'2026-12-04'},{person:'Чужой'},{tm:'other'},{codes:'001'},[]])eq(analytics(bad).error,'bad_filter');
 let flag='1',auth=0,reads=0,mode='';
 v.PropertiesService={getScriptProperties:()=>({getProperty:()=>flag})};v.ss_=()=>({});
 v.q34VmrScope_=()=>{auth++;if(mode==='logout'&&auth===3)return {error:'auth'};if(mode==='disable'&&auth===3)flag='0';return {...ctx,bookId:mode==='scope'&&auth===2?'changed':'id'};};
 v.q34VmrAnalyticsRead_=(_ss,cx,f)=>({id:mode==='source'&&++reads===2?'changed':'source',out:{...analytics(f,cx),coverage:coverage()}});
 const req={action:'q34_vmr_analytics_get',token:'t',filter:{source:'manual'}},run=(m='',r=req)=>{mode=m;auth=reads=0;return v.q34VmrAnalyticsRoute_(r);};
 let result=run();eq(result.ok,true);eq(result.total.count,2);eq(result.coverage.ratio,.25);eq(result.coverage.manualIncluded,false);eq(auth,3);
 eq(run('scope').error,'scope_changed');eq(run('source').error,'source_changed');eq(run('logout').error,'auth');eq(run('disable').error,'feature_disabled');flag='1';flag='0';eq(run().error,'feature_disabled');eq(auth,0);flag='1';
 eq(src.includes("req.action === 'q34_vmr_analytics_get'"),true);
}
console.log('PASS '+n+' PTT and shared KPI assertions');

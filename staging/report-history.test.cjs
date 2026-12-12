'use strict';
// Paired synthetic inputs. Only the data adapters are replaced, not report arithmetic.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const previous=execFileSync('git',['show','4c7336fc24006f0bf296174153de97c534d26523:Code.gs'],
  {cwd:root,encoding:'utf8',maxBuffer:8*1024*1024});
const current=fs.readFileSync(path.join(root,'Code.gs'),'utf8');
let checks=0;
function eq(a,b){assert.deepStrictEqual(a,b);checks++}
function close(a,b){assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-8,JSON.stringify([a,b]));checks++}
const copy=x=>JSON.parse(JSON.stringify(x));
const date=d=>String(d).padStart(2,'0')+'.12.2026';
const spec=[
  ['Телефоны руб','Телефоны','Тел, руб',8,30],
  ['Аксессуары','Аксесс','Аксесс',9,36],
  ['Услуги','Услуги','Услуги',12,43],
  ['Страховки','Страховки','Страховки',13,60],
  ['Кредитная выручка','Кредитование','Кредиты',14,69]
];
function fixture({day=8,opDay=day,today=9,month=12,plan=100,fact=80,season=true}={}){
  const grid=(h,w)=>Array.from({length:h},()=>Array(w).fill(''));
  const p=grid(3,68),e=grid(57,80),o=grid(57,215);
  p[1].splice(0,5,'ТМ','Бренд','','','Салон');
  p[2].splice(0,5,'Т','БЛН','','','Демо');
  for(const [g,d] of [[e,day],[o,opDay]]){
    g[1][7]=date(d);
    g[54].splice(0,3,'ТМ','Бренд','Код ТТ');
    g[54][7]='Наименование ТТ';
    g[56].splice(0,3,'Т','БЛН','001');
    g[56][7]='Демо';
  }
  spec.forEach(([,label,group,pi,fi],i)=>{
    p[1][pi]=label;p[2][pi]=plan+i*100;
    e[53][fi-1]=group;e[54][fi-1]='План, руб';e[54][fi]='Факт, руб';
    e[56][fi-1]=999;e[56][fi]=fact+i*100;
  });
  const curve=[['Дата','','','Дата','%']];
  for(let d=1;d<=31;d++)curve.push([d,d/31,'',date(d),1/31]);
  return {'План':p,kpi:{'Экономические KPI':e,'Операторские таргеты':o},
    cal:{year:2026,month,dim:31,today},today:date(today),curve:season?curve:[]};
}
function engine(src){
  const c=vm.createContext({});
  vm.runInContext(src,c);
  Object.assign(c,{
    kpiBook_:ss=>ss.kpi,readResSheet_:(book,name)=>book[name]||[],
    readSchedule_:ss=>({people:{},cal:ss.cal}),Session:{getScriptTimeZone:()=> 'Europe/Moscow'},
    readYaSource_:()=>[],readOperatorDateHeaders_:()=>({}),readSimSeasonSource_:()=>[]
  });
  return c;
}
const old=engine(previous),now=engine(current);
function report(c,f,salon='Демо'){
  c.Utilities={formatDate:()=>f.today};
  c.readMoneySeasonSource_=()=>copy(f.curve);
  const x=c.salonResults_(copy(f),salon);
  assert.ifError(x.error);
  return x;
}
function row(x,label=spec[0][0]){return x.blocks.flatMap(b=>b.rows).find(r=>r.label===label)}
for(const fact of [-20,0,80,120]){
  const f=fixture({fact}),a=report(old,f),b=report(now,f);
  eq(a.found,true);eq(b.found,true);
  eq(a.daysPassed,9);eq(b.daysPassed,8);
  spec.forEach(([label],i)=>{
    const x=row(a,label),y=row(b,label);
    for(const k of ['plan','fact','pct','rest'])eq(y[k],x[k]);
    eq(y.plan,100+i*100);eq(y.fact,fact+i*100);
    close(x.perDay,(100-fact)/23);
    close(y.perDay,Math.max(0,100-fact)/23);
    close(x.prog,x.pct*31/9);
    close(y.prog,y.pct*31/8);
  });
}
for(const change of [{opDay:7},{day:10},{month:11}]){
  const b=report(now,fixture(change)),r=row(b);
  eq(b.daysPassed,null);eq(r.perDay,null);eq(r.prog,null);eq(r.rest,20);eq(r.pct,80);
}
eq(row(report(now,fixture({season:false}))).prog,null);
const end=row(report(now,fixture({day:31,today:31,season:false})));
eq(end.prog,80);eq(end.perDay,null);
const zero=fixture({plan:0,fact:0});
eq(row(report(old,zero)).pct,null);eq(row(report(now,zero)).pct,100);
const duplicate=fixture();
duplicate['План'].push([...duplicate['План'][2]]);
eq(report(now,duplicate).found,false);
eq(report(now,fixture(),'Чужой').found,false);
const mismatch=fixture();mismatch.kpi['Операторские таргеты'][56][2]='002';
eq(report(now,mismatch).noFact,true);
console.log('PASS '+checks+' paired salon and calendar assertions');

const salonChecks=checks;
function seller(c,{month='Ноябрь 2026',key='демо',done=2,days=[100,0,null,-20],include=true}={}){
  const access=[{key:'второй',manager:false},{key:'руководитель',manager:true}];
  if(include)access.push({key:'демо',manager:false});
  const data=['Демо','Второй','Руководитель','Посторонний'].map((name,i)=>({
    name,tt:'Демо',place:i+1,rating:90+i,
    metrics:[{key:'phones',fact:i?200*i:123.6},{key:'sim',fact:i?1:999}]
  }));
  const schedule={people:{демо:{done,planned:6,left:6-done}},cal:{month:month==='Декабрь 2026'?12:11,year:2026}};
  const calls=[];
  Object.assign(c,{
    readPlan_:()=>data,avatarRatingKeys_:()=>({}),screenQty_:()=>null,
    readIncome_:()=>({month,byName:{демо:{days:days.map((v,i)=>({d:i+1,v}))}}}),
    readSchedule_:()=>schedule,primarySalon_:()=>'',lastCheck_:()=>null,next3_:()=>[],
    salaryBook_:(_,dec)=>({grade:{демо:dec?'B':'A'}}),
    pttLive_:(_,session,amount)=>{calls.push([session.key,amount]);return amount}
  });
  const result=copy(c.sellerData_({},{key},access));
  delete result.updated;
  return {result,calls};
}
for(const month of ['Ноябрь 2026','Декабрь 2026']){
  for(const [days,done,total,shifts] of [
    [[100,0,null,-20],2,80,2],[[100,0,null,-20],0,80,1],
    [[0,-10],0,-10,2],[[0],0,0,1],[[null],0,0,0]
  ]){
    const inputs={month,days,done};
    const a=seller(old,inputs).result,{result:b,calls}=seller(now,inputs);
    const dec=month==='Декабрь 2026';
    const base=dec&&days.some(v=>v!==null)?total:null;
    eq(calls,[['демо',base]]);eq(b.pttMultiplier,base);
    eq(a.grade,'A');eq(b.grade,dec?'B':'A');
    eq(b.bonus.total,total);eq(b.bonus.shifts,shifts);eq(b.bonus.avgDaily,shifts?total/shifts:0);
    eq(b.rating.map(r=>[r.name,r.score,r.me]),[['Второй',200,false],['Демо',124,true]]);
    eq(b.total,2);eq(b.place,2);
    eq(JSON.stringify(b).includes('Посторонний'),false);
    eq(JSON.stringify(b).includes('Руководитель'),false);
    delete b.pttMultiplier;delete a.grade;delete b.grade;
    eq(b,a);
  }
  for(const key of ['руководитель','посторонний','демо']){
    for(const c of [old,now]){
      const denied=seller(c,{month,key,include:false});
      eq(denied.result,{error:'no_data'});eq(denied.calls,[]);
    }
  }
}
console.log('PASS '+(checks-salonChecks)+' paired seller projection assertions');

// Full salon report with a nonuniform curve. Never infer seasonality from elapsed days.
const priorChecks=checks;
function weighted(day){
  const f=fixture({day,today:Math.min(day+1,31)});
  // First eight days contribute 1/2, remaining 23 days contribute 1/2.
  for(let d=1;d<=31;d++){
    f.curve[d][4]=d<=8?1/16:1/46;
    f.curve[d][1]=d<=8?d/16:0.5+(d-8)/46;
  }
  return f;
}
for(const day of [1,8,9,15,30,31]){
  const b=report(now,weighted(day));
  const factor=day<=8?day/16:0.5+(day-8)/46;
  eq(b.daysPassed,day);
  for(const [label] of spec){
    const r=row(b,label);
    close(r.prog,label==='Страховки'?r.pct*31/day:r.pct/factor);
    if(day===31)eq(r.perDay,null);else close(r.perDay,20/(31-day));
  }
  const combined=row(b,'АКС+Услуги');
  close(combined.prog,combined.pct/factor);
}
for(const change of [
  f=>f.curve.pop(),f=>f.curve[7][3]=date(6),f=>f.curve[3][1]=0.5,
  f=>f.curve[4][4]=-1,f=>f.curve[9][3]='09.11.2026',f=>f.curve[0][4]='',
  f=>f.curve[1][4]=null,f=>f.curve[3][4]='0.0625'
]){
  const f=weighted(8);change(f);
  const x=report(now,f),r=row(x);
  eq(r.prog,null);eq(r.pct,80);eq(r.rest,20);close(r.perDay,20/23);
  eq(x.schemaIssues.some(s=>s.includes('сезонность')),true);
}
console.log('PASS '+(checks-priorChecks)+' nonuniform seasonality and invalid source assertions');

// Same salon and date, revised curve. Do not retain the prior forecast on failure.
const curveStart=checks;
for(const day of [1,8,15,30]){
  const broken=weighted(day);broken.curve[1][4]=null;
  const uniform=fixture({day,today:day+1});
  const weight=day<=8?day/16:0.5+(day-8)/46;
  for(const [f,factor] of [[uniform,day/31],[weighted(day),weight],[broken,null],[uniform,day/31]]){
    const summary=report(now,f);
    eq(summary.daysPassed,day);
    for(const [label] of spec){
      const metric=row(summary,label);
      if(label==='Страховки')close(metric.prog,metric.pct*31/day);
      else if(factor===null)eq(metric.prog,null);
      else close(metric.prog,metric.pct/factor);
    }
  }
}
console.log('PASS '+(checks-curveStart)+' salon forecast refresh assertions');

// A missing cell is not a recorded zero. Supply raw cells directly to avoid
// the numeric offsets used by fixture() to distinguish the five directions.
const matrixStart=checks;
for(const opDay of [7,8,9]){
  const aligned=opDay===8;
  for(const [plan,fact,pct,rest,forecast,daily] of [
    [0,0,100,0,100,0],[0,-5,100,5,100,0],[0,10,100,-10,100,0],
    [100,0,0,100,0,100/23],[100,80,80,20,310,20/23],
    [100,'',null,null,null,null],[0,'',null,null,null,null],
    ['',0,null,null,null,null],['','',null,null,null,null]
  ]){
    const f=fixture({opDay});
    for(const [,,,pi,fi] of spec){
      f['План'][2][pi]=plan;
      f.kpi['Экономические KPI'][56][fi]=fact;
    }
    const result=report(now,f);
    eq(result.daysPassed,aligned?8:null);
    eq(copy(result.sourceDates),{eco:date(8),op:date(opDay)});
    for(const [label] of spec){
      const metric=row(result,label);
      // salonResults_ omits a direction only when both inputs are absent.
      if(plan===''&&fact===''){eq(metric,undefined);continue}
      eq(metric.plan,plan===''?null:plan);eq(metric.fact,fact===''?null:fact);
      eq(metric.pct,pct);eq(metric.rest,rest);
      if(aligned&&forecast!==null)close(metric.prog,forecast);else eq(metric.prog,null);
      if(aligned&&daily!==null)close(metric.perDay,daily);else eq(metric.perDay,null);
    }
  }
}
console.log('PASS '+(checks-matrixStart)+' zero plan, absent fact and separate source date assertions');

// ACC + services: independently require both components for each sum.
const combinedStart=checks;
for(const [day,opDay] of [[30,30],[31,31],[30,31],[31,30]]){
  for(const [a,b,x,y,plan,fact] of [
    [100,200,50,-80,300,-30],[100,200,150,150,300,300],
    [100,200,0,350,300,350],[100,200,0,0,300,0],
    [0,0,0,0,0,0],[0,0,10,-20,0,-10],
    [100,200,50,'',300,null],[100,200,'',0,300,null],
    ['',200,50,5,null,55],[100,'',-5,0,null,-5],
    ['',200,'',50,null,null],[100,'','',50,null,null]
  ]){
    const f=fixture({day,opDay,today:31,season:day!==31});
    const p=f['План'][2],e=f.kpi['Экономические KPI'][56];
    p[9]=a;p[12]=b;e[36]=x;e[43]=y;
    const result=report(now,f),metric=row(result,'АКС+Услуги');
    eq(result.daysPassed,day===opDay?day:null);
    eq(copy(result.sourceDates),{eco:date(day),op:date(opDay)});
    if(plan===null&&fact===null){eq(metric,undefined);continue}
    eq(metric.plan,plan);eq(metric.fact,fact);
    const known=plan!==null&&fact!==null;
    const pct=known?(plan===0?100:fact/plan*100):null;
    eq(metric.pct,pct);eq(metric.rest,known?plan-fact:null);
    if(!known||day!==opDay){eq(metric.prog,null);eq(metric.perDay,null);continue}
    close(metric.prog,plan===0?100:pct*31/day);
    eq(metric.perDay,plan===0||fact>=plan?0:day===31?null:plan-fact);
  }
}
console.log('PASS '+(checks-combinedStart)+' month-end combined accessories and services assertions');

// Period boundaries use the operator source cutoff, not the machine clock.
const operatorStart=checks;
for(const [id,start,end] of [['sim1',1,10],['sim2',11,20],['act',1,15]]){
  for(const day of [1,9,10,11,14,15,16,19,20,21,30,31]){
    const calendar={day,dim:31,date:date(day)};
    const elapsed=Math.max(0,Math.min(day,end)-start+1);
    const remaining=Math.max(0,end-Math.max(day,start-1));
    for(const fact of [-1,0,9,20,22]){
      const pct=fact*5,rest=20-fact;
      const forecast=now.kpiResultForecast_(id,20,pct,calendar);
      if(!elapsed)eq(forecast,null);else close(forecast,pct*(end-start+1)/elapsed);
      eq(now.kpiResultDailyNeed_(id,20,rest,calendar),rest<=0?0:remaining?Math.ceil(rest/remaining):null);
    }
    eq(now.kpiResultDailyNeed_(id,0,0,calendar),0);
    eq(now.kpiResultForecast_(id,0,100,calendar),100);
    eq(now.kpiResultForecast_(id,20,null,calendar),null);
    eq(now.kpiResultDailyNeed_(id,20,null,calendar),null);
  }
  eq(now.kpiResultForecast_(id,20,50,null),null);
  eq(now.kpiResultDailyNeed_(id,20,10,null),null);
}
const cutoff={day:20,dim:31,date:date(20),left:11};
for(const [value,day] of [[1,1],['09',9],[date(20),20],[date(21),null],
  ['15.11.2026',null],['15.12.2025',null],['31.11.2026',null],['',null],[0,null],[1.5,null]]){
  eq(now.kpiOperatorDateDay_(value,cutoff),day);
}
for(const [brand,name] of [['блн','БЛН'],['т2','Т2'],['мф','МФ'],['мтс','МТС']]){
  const op=fixture().kpi['Операторские таргеты'],shop=op[56];
  shop[1]=name;op[53][20]='MNP';op[54][20]='Прогноз,%';op[0][20]=date(15);
  const resolve=(heads,fact=0)=>now.kpiResultOperatorCalendar_('mnp',brand,op,shop,heads,cutoff,fact);
  for(const value of [date(15),date(21),'15.11.2026','']){
    const heads={
      bln:[['','',value],['Факт','Перенос номера',''],['','','Кол-во портаций']],
      mf:[['',value],['МНП факт','SUM']],
      t2:[[value,''],['MNP по ТТ',''],['Заявки Факт','Портации Факт']]
    };
    const result=resolve(heads);
    if(brand==='мтс'||value!==date(15))eq(result,null);
    else{
      eq(result.date,date(15));eq(result.day,15);eq(result.left,16);
      close(now.kpiResultForecast_('mnp',20,50,result),50*31/15);
      eq(now.kpiResultDailyNeed_('mnp',20,17,result),2);
    }
    eq(resolve(heads,null),null);
    if(brand==='т2'){
      op[0][20]=date(14);eq(resolve(heads),null);op[0][20]=date(15);
    }
  }
  eq(resolve({}),null);
}
console.log('PASS '+(checks-operatorStart)+' operator cutoffs and target period assertions');

// A linked broadband date must agree with the components that contributed.
const linksStart=checks;
for(const d of [1,10,15,20]){
  const op=fixture().kpi['Операторские таргеты'],shop=op[56];
  shop[1]='Т2';
  op[53][20]='ДИ+РТК Т2';op[54][20]='Алладин';op[54][21]='РТК';
  op[53][22]='РТК подкл';op[54][22]='Прогноз,%';op[1][22]=date(d);
  const t2=[[date(d),date(d),date(d)],['Подключения РТК','Подключения ДИ','Яндекс Адаптер'],
    ['Транзакции','Транзакции','Транзакции']];
  const resolve=(fact,id='shpd')=>now.kpiResultOperatorCalendar_(id,'т2',op,shop,{t2},cutoff,fact);
  shop[20]=2;shop[21]=3;
  eq(resolve(5)?.day,d);eq(resolve(4),null);eq(resolve(null),null);
  eq(resolve(0,'ya')?.day,d);
  t2[0][1]=date(d===1?2:d-1);
  eq(resolve(5),null);eq(resolve(0,'ya')?.day,d);
  shop[20]=0;eq(resolve(3)?.day,d);
  shop[20]='';eq(resolve(3)?.day,d);
  op[1][22]='';eq(resolve(3),null);
  op[1][22]=date(d);
  for(const invalid of ['',date(21),'01.11.2026']){
    t2[0][0]=invalid;eq(resolve(3),null);
    t2[0][2]=invalid;eq(resolve(0,'ya'),null);
  }
  t2[0][0]=date(d);
  for(const bad of [-1,0.5,'3']){
    shop[21]=bad;eq(resolve(Number(bad)),null);
  }
}
console.log('PASS '+(checks-linksStart)+' linked broadband and adapter date assertions');

// Full salon report: the general cutoff and the two economic dates are independent.
const economicStart=checks;
function economicFixture(appDate,sellDate,day=20,opDay=day){
  const f=fixture({day,opDay,today:31}),e=f.kpi['Экономические KPI'];
  e[54].splice(70,3,'План заявок','Факт заявок','Прогн,%');
  e[53][73]='Sell_Out';e[54].splice(73,3,'План','Факт','Остаток');
  e[56].splice(70,6,20,5,555,30,6,444);
  e[0][71]='На дату';e[0][72]=appDate;
  e[2][74]='На дату';e[2][75]=sellDate;
  return f;
}
function checkEconomics(f,apps,sell){
  const b=report(now,f);
  for(const [label,d,plan,fact,pct] of [['Кредитная заявка',apps,20,5,25],['Sell out',sell,30,6,20]]){
    const metric=row(b,label);
    eq(metric.plan,plan);eq(metric.fact,fact);eq(metric.pct,pct);eq(metric.rest,plan-fact);
    eq(metric.factDate,d===null?null:date(d));
    if(d===null){eq(metric.prog,null);eq(metric.perDay,null)}
    else{close(metric.prog,pct*31/d);eq(metric.perDay,d===31?null:Math.ceil((plan-fact)/(31-d)))}
  }
  return b;
}
for(const [a,s] of [[1,20],[10,15],[15,10],[20,20],[19,1]]){
  const b=checkEconomics(economicFixture(date(a),date(s)),a,s);
  eq(b.daysPassed,20);close(row(b).prog,80*31/20);
}
for(const invalid of ['',15,'15','31.11.2026','01.01.2027','10.12.2025',date(21)]){
  checkEconomics(economicFixture(invalid,date(15)),null,15);
  checkEconomics(economicFixture(date(10),invalid),10,null);
}
for(const [col,apps,sell] of [[71,null,15],[74,10,null]]){
  const f=economicFixture(date(10),date(15)),e=f.kpi['Экономические KPI'];
  e[1][col]='На дату';e[1][col+1]=date(10);
  checkEconomics(f,apps,sell);
}
checkEconomics(economicFixture(date(31),date(30),31),31,30);
checkEconomics(economicFixture(date(30),date(31),31),30,31);
eq(checkEconomics(economicFixture(date(10),date(15),20,19),null,null).daysPassed,null);
console.log('PASS '+(checks-economicStart)+' credit application and Sell Out date assertions');

// Relocate whole blocks together with their date and unit headers. Nearby
// combined or unrelated products must never supply a missing Sell_Out block.
const layoutStart=checks;
for(const alternative of ['Sell_Out + TI','Trade-In','Kaspersky']){
  for(const swapped of [false,true]){
    const f=economicFixture(date(10),date(15)),e=f.kpi['Экономические KPI'];
    e[53][76]=alternative;
    e[54].splice(76,3,'План','Факт','Остаток');
    e[56].splice(76,3,888,777,111);e[0][77]='На дату';e[0][78]=date(19);
    if(swapped)for(const r of e)r.splice(68,11,...r.slice(76,79),...r.slice(73,76),...r.slice(68,73));
    const valid=checkEconomics(f,10,15);
    eq(row(valid,'Кредитная выручка').fact,480);
    const sellColumn=swapped?71:73;
    e[53][sellColumn]='Другой продукт';
    const missing=report(now,f);
    eq(row(missing,'Sell out'),undefined);
    eq(row(missing,'Кредитная заявка').factDate,date(10));
    eq(row(missing,'Кредитная заявка').fact,5);
    eq(missing.schemaIssues.some(s=>s.includes('Sell out')),true);
  }
}
for(const duplicate of ['Sell_Out','Кредиты']){
  const f=economicFixture(date(10),date(15)),e=f.kpi['Экономические KPI'];
  e[53][76]='Соседний блок';e[53][77]=duplicate;
  e[54].splice(77,3,...(duplicate==='Sell_Out'?['План','Факт','Остаток']:['План заявок','Факт заявок','Прогн,%']));
  e[56].splice(77,3,900,800,100);e[0][78]='На дату';e[0][79]=date(17);
  const b=report(now,f),sell=duplicate==='Sell_Out';
  eq(row(b,sell?'Sell out':'Кредитная заявка'),undefined);
  eq(row(b,sell?'Кредитная заявка':'Sell out').factDate,date(sell?10:15));
  eq(row(b,'Телефоны руб').fact,80);
}
console.log('PASS '+(checks-layoutStart)+' relocated, ambiguous and unrelated economic blocks');

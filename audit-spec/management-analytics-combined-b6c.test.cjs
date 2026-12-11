'use strict';
const client=require('./management-analytics-combined-b6c.cjs'),{analytics}=require('./management-analytics-b6a.cjs'),{staffContribution:staff}=require('./management-staff-contribution-b6b.cjs'),{tariffKpi:sim}=require('./management-sim-kpi-b6b.cjs'),{fixture}=require('./management-trend-b4a.test.cjs');
function run(client,analytics,staff,sim,fixture){
 let checks=0,cases=0;const ck=(ok,msg)=>{checks++;if(!ok)throw Error(checks+' '+msg);},clone=x=>JSON.parse(JSON.stringify(x));
 const rights={chart:true,card:true,text:true,xlsx:true},sections=['daily','weekly','risk','staff','staffSalons','tariffs','tariffSalons','simKpi','barakat'];
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]]){const f=fixture(role,n),shops=f.scope.shops,base={period:f.scope.period,role,shops};
 for(const selection of [null,...shops.map(sh=>sh.code)])for(const metric of ['turn','sim','phones'])for(const canPlan of [true,false])for(const canRisk of [true,false])for(const mode of ['both','staff','sim','none','unavailable']){
 const canStaff=['both','staff','unavailable'].includes(mode),canSim=['both','sim','unavailable'].includes(mode),available=mode!=='unavailable',source={...base,canPace:true,canPlan,canRisk,canStaff,canSim},q={selection,metric,week:null,riskState:'all'},qq={selection},cutoffs={pace:f.snapshot.asOf,staff:available&&canStaff?'08.12.2026':null,sim:available&&canSim?'09.12.2026':null},roster=shops.map(sh=>({name:'=StaffSecret',shop:sh.code})),s={...source,cutoffs,staff:cutoffs.staff?roster.filter(r=>selection===null||r.shop===selection):[]};
 const packet=(day,asOf)=>({period:base.period,day,asOf,sourceComplete:false}),d={pace:analytics(f.snapshot,source,q),staff:cutoffs.staff?staff({...packet(8,cutoffs.staff),roster,rows:shops.map((sh,i)=>({name:'=StaffSecret',shop:sh.code,ownerTag:'owner',day:8,metric:'phones',value:i-1}))},{...base,ownerTag:'owner',canStaff:true},qq):null,sim:cutoffs.sim?sim({...packet(9,cutoffs.sim),rows:shops.flatMap((sh,i)=>[{shop:sh.code,ownerTag:'owner',day:9,product:'T',quantity:i-1},{shop:sh.code,ownerTag:'owner',day:1,product:'X 1 2 3 4 5 6 7 "БАРАКАТ"',quantity:2}]),tariffs:[{product:'T',group:'=TariffSecret'}],exclusions:[]},{...base,ownerTag:'owner',canSim:true},qq):null};cases++;
 const v=client.compose(d,s,q);ck(!!v,'compose');ck(v.sections.pace.asOf==='10.12.2026','pace date');ck(v.sections.staff.asOf===cutoffs.staff&&v.sections.sim.asOf===cutoffs.sim,'independent dates');ck(v.sections.staff.state===(canStaff?available?'observed':'unavailable':'denied'),'staff state');ck(v.sections.sim.state===(canSim?available?'observed':'unavailable':'denied'),'sim state');
 for(const section of sections){const allowed=section==='risk'?canRisk:section.startsWith('staff')?!!cutoffs.staff:['tariffs','tariffSalons','simKpi','barakat'].includes(section)?!!cutoffs.sim:true;const m=client.model(d,s,q,section,'xlsx',rights),t=client.exportText(d,s,q,section,rights);ck(!!m===allowed,'model allowed');ck(!!t===allowed,'text allowed');ck(client.model(d,s,q,section,'xlsx',{...rights,xlsx:false})===null,'xlsx denied');ck(client.exportText(d,s,q,section,{...rights,text:false})===null,'text denied');ck(!!client.model(d,s,q,section,'chart',rights)===(allowed&&['daily','barakat'].includes(section)),'chart rights');if(!allowed)continue;
 ck(m.table.rows.every(r=>r.length===m.table.headers.length&&r.every(x=>x===null||typeof x==='string'||Number.isFinite(x))),'typed rows');ck(!t.includes('StaffSecret')||section==='staff','staff isolation');ck(!t.includes('TariffSecret')||['tariffs','tariffSalons'].includes(section),'SIM isolation');ck(!t.includes('rawRows')&&!t.includes('ownerTag'),'no raw');ck(t.includes('Источник раздела: '+(section.startsWith('staff')?cutoffs.staff:['tariffs','tariffSalons','simKpi','barakat'].includes(section)?cutoffs.sim:cutoffs.pace)),'export date');if(section==='staff')ck(t.includes("'=StaffSecret"),'formula escape');if(section==='tariffs')ck(t.includes("'=TariffSecret"),'tariff formula escape');if(!canPlan)ck(!m.table.headers.some(h=>/План месяца|ориентир/i.test(h)),'no plan columns');
 }
 const bad=clone(d);bad.extra=[];ck(client.compose(bad,s,q)===null,'raw envelope');ck(client.compose(d,{...s,cutoffs:{...cutoffs,pace:'11.12.2026'}},q)===null,'stale pace');if(d.staff){ck(client.compose(d,{...s,cutoffs:{...cutoffs,staff:'10.12.2026'}},q)===null,'stale staff');ck(client.compose(d,{...s,staff:[]},q)===null,'staff roster');}if(d.sim)ck(client.compose(d,{...s,cutoffs:{...cutoffs,sim:'10.12.2026'}},q)===null,'stale sim');ck(client.compose(d,s,{...q,selection:'foreign'})===null,'foreign');
 }
 }
 return {checks,cases};
}
console.log(run(client,analytics,staff,sim,fixture));

// Independent semantic projection assertions: original suite retained above.
function verifyProjection(client,analytics,staff,sim,fixture){
 let checks=0,cases=0,cells=0,sections=0;
 const ck=(ok,msg)=>{checks++;if(!ok)throw Error('semantic '+checks+' '+msg);};
 const eq=(actual,expected,msg)=>ck(actual===expected,msg);
 const same=(actual,expected,msg)=>{ck(Array.isArray(actual)&&actual.length===expected.length,msg+' rows');for(let i=0;i<expected.length;i++){ck(actual[i].length===expected[i].length,msg+' columns');for(let j=0;j<expected[i].length;j++){eq(actual[i][j],expected[i][j],msg+' '+i+':'+j);cells++;}}};
 const rights={chart:true,card:true,text:true,xlsx:true},ids=['phones','acc','serv','sim','ins'],metrics=['turn',...ids],filters=['all','none','below','ok'],weeks=[null,0,1,2,3,4],sum=a=>a.length?a.reduce((x,y)=>x+y,0):null;
 const issueLabels={source_incomplete:'Источник неполный',missing_observations:'Нет части наблюдений',source_disagreement:'Расхождение источников',unpaired_source:'Нет пары источников',plan_unconfirmed:'План не подтверждён',zero_plan:'Нулевой план',weight_missing:'Нет веса',weight_zero:'Нулевой вес'};
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,n),shops=f.scope.shops,base={period:f.scope.period,role,shops};
 for(const selection of [null,...shops.map(sh=>sh.code)])for(const metric of metrics)for(const canPlan of [true,false]){
 const source={...base,canPace:true,canPlan,canRisk:true,canStaff:true,canSim:true},q={selection,metric,week:weeks[cases%6],riskState:filters[cases%4]},qq={selection},cutoffs={pace:f.snapshot.asOf,staff:'08.12.2026',sim:'09.12.2026'},chosen=shops.filter(sh=>selection===null||sh.code===selection),roster=shops.map(sh=>({name:'Демо',shop:sh.code})),s={...source,cutoffs,staff:roster.filter(r=>selection===null||r.shop===selection)};
 const packet=(day,asOf)=>({period:base.period,day,asOf,sourceComplete:false}),d={pace:analytics(f.snapshot,source,q),staff:staff({...packet(8,cutoffs.staff),roster,rows:shops.flatMap((sh,i)=>[{name:'Демо',shop:sh.code,ownerTag:'owner',day:8,metric:'phones',value:i-1},{name:null,shop:sh.code,ownerTag:'owner',day:2,metric:'sim',value:0}])},{...base,ownerTag:'owner',canStaff:true},qq),sim:sim({...packet(9,cutoffs.sim),rows:shops.flatMap((sh,i)=>[{shop:sh.code,ownerTag:'owner',day:9,product:'T',quantity:i-1},{shop:sh.code,ownerTag:'owner',day:2,product:'T2',quantity:7},{shop:sh.code,ownerTag:'owner',day:3,product:'X',quantity:0},{shop:sh.code,ownerTag:'owner',day:1,product:'X 1 2 3 4 5 6 7 "БАРАКАТ"',quantity:2}]),tariffs:[{product:'T',group:'High Bundle ++'},{product:'T2',group:'Premium'},{product:'T2',group:'High Bundle +'}],exclusions:[{product:'T2',flag:1}]},{...base,ownerTag:'owner',canSim:true},qq)};
 ck(!!client.compose(d,s,q),'valid packet');cases++;
 const p=d.pace.pace,sm=d.sim,st=d.staff,rv=d.pace.risk;
 const model=id=>{const m=client.model(d,s,q,id,'xlsx',rights);ck(!!m,'model '+id);sections++;return m;};
 const daily=model('daily'),weekly=model('weekly'),risk=model('risk'),emp=model('staff'),sal=model('staffSalons'),tar=model('tariffs'),tarSal=model('tariffSalons'),kpi=model('simKpi'),bar=model('barakat');
 const exactDate=(m,date)=>ck(m.context.includes('Период: '+base.period+' · Источник раздела: '+date),'exact source date');
 for(const m of [daily,weekly,risk])exactDate(m,cutoffs.pace);for(const m of [emp,sal])exactDate(m,cutoffs.staff);for(const m of [tar,tarSal,kpi,bar])exactDate(m,cutoffs.sim);
 // Source snapshot independently recomputed, not from the presentation output.
 const selected=f.snapshot.shops.filter(sh=>selection===null||sh.shop.code===selection),metricKeys=metric==='turn'?ids.filter(k=>k!=='sim'):[metric],sourceDirs=selected.flatMap(sh=>metricKeys.map(k=>sh.directions[k])),day=f.snapshot.day,monthly=canPlan&&sourceDirs.every(r=>r.monthly!==null)?sum(sourceDirs.map(r=>r.monthly)):null;
 const refFor=n=>monthly===null?null:monthly*(n/31);
 const expectedDays=Array.from({length:31},(_,i)=>{const vals=i<day?sourceDirs.map(r=>r.days[i].value).filter(Number.isFinite):[];return [String(i+1).padStart(2,'0')+'.12.2026',sum(vals),i<day?vals.length:null,i<day?sourceDirs.length:null,...(canPlan?[refFor(i+1)]:[]),i>=day?'Будущая дата':vals.length?'Факт не подтверждён':'Нет наблюдений'];});
 same(daily.table.rows,expectedDays,'daily actual snapshot');same(daily.chart.rows,expectedDays.map(r=>r.slice(0,2)),'daily graph');
 const intervals=[[1,7],[8,14],[15,21],[22,28],[29,31]],expectedWeeks=intervals.map(([start,end])=>{const active=start<=day,until=Math.min(day,end),part=active?expectedDays.slice(start-1,until):[],cum=active?expectedDays.slice(0,until):[],obs=x=>sum(x.map(r=>r[1]).filter(Number.isFinite)),known=x=>x.reduce((t,r)=>t+r[2],0);return [start+'–'+end,obs(part),obs(cum),active?known(part):null,active?part.length*sourceDirs.length:null,active?known(cum):null,active?cum.length*sourceDirs.length:null,...(canPlan?[monthly===null?null:monthly*((end-start+1)/31),refFor(end),active?refFor(until):null]:[]),active?'Факт не подтверждён':'Будущая неделя'];});
 same(weekly.table.rows,expectedWeeks,'weekly actual snapshot');ck(weekly.context.includes('Выбранная неделя: '+((q.week??intervals.findIndex(([l,r])=>l<=day&&day<=r))+1)),'week selection');
 same(risk.table.rows,rv.rows.map(r=>[r.shop.name,r.label,r.unit==='rub'?'₽':'шт.',r.observedSubtotal,r.known,r.expected,...(canPlan?[r.monthly]:[]),r.issues.map(i=>issueLabels[i]).join('; '),'Не подтверждено']),'risk source rows');
 same(emp.table.rows,st.rows.map(r=>[r.name,shops.find(sh=>sh.code===r.shop).name,...ids.map(k=>r.observed[k])]),'staff source');
 same(sal.table.rows,st.salons.flatMap(r=>[[r.shop.name,'Всего',...ids.map(k=>r.observed[k])],[r.shop.name,'Без сопоставления сотрудника',...ids.map(k=>r.unattributed[k])]]),'staff salon source');
 const label=g=>g.state==='mapped'?g.label:g.state==='conflict'?'Неоднозначное сопоставление':'Без сопоставления',groupById=new Map(sm.groups.map(g=>[g.id,g]));
 same(tar.table.rows,sm.groups.map(g=>[label(g),g.observed,g.dailySubtotal,...g.daily]),'tariffs source');
 same(tarSal.table.rows,sm.rows.flatMap(r=>r.cells.map(c=>[r.shop.name,label(groupById.get(c.id)),c.observed])),'tariff salon ID join');
 const keys=['highBundlePlusPlus','premium'];
 same(kpi.table.rows,[['Итого',...keys.map(k=>sm.kpi.overall[k].observed),sm.observedSubtotal],...sm.kpi.bySalon.map(r=>[r.shop.name,...keys.map(k=>r.kpi[k].observed),r.observedSubtotal])],'KPI source');
 same(bar.table.rows,sm.barakat.rows.map(r=>[r.shop.name,r.observed,...r.daily]),'Barakat source');
 same(bar.chart.rows,sm.barakat.daily.map((v,i)=>[String(i+1).padStart(2,'0')+'.12.2026',v]),'Barakat chart');
 // Direct synthetic source quantities: conflict excluded from salon but retained in daily.
 const excluded=chosen.length*7,selectedT=sum(chosen.map(sh=>shops.findIndex(x=>x.code===sh.code)-1));
 eq(sm.groups.find(g=>g.state==='conflict').observed,null,'excluded conflict no salon value');
 eq(sm.groups.find(g=>g.state==='conflict').dailySubtotal,excluded,'excluded conflict daily quantity');
 eq(sm.kpi.overall.highBundlePlusPlus.observed,selectedT,'direct HB++');
 eq(sm.kpi.overall.premium.observed,null,'conflict not premium');
 eq(sm.barakat.observed,chosen.length*2,'direct Barakat');
 eq(sm.observedSubtotal,selectedT+chosen.length*2,'direct eligible denominator');
 eq(sm.dailySubtotal,selectedT+chosen.length*2+excluded,'direct broader daily denominator');
 ck(!canPlan?!daily.table.headers.some(h=>/ориентир/i.test(h))&&!weekly.context.some(x=>/ориентир на дату:/.test(x)):true,'no unauthorized plan values');
 }
 }
 return {checks,cases,cells,sections};
}
console.log(verifyProjection(client,analytics,staff,sim,fixture));

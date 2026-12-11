'use strict';
// Historical source behavior only: synthetic I/O, no new rule or serving grant.
function run(code){
 let checks=0,cases=0;const eq=(a,b,msg)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('legacy '+checks+' '+msg+' '+JSON.stringify([a,b]));};
 const metrics=[['phones','Телефоны','Телефоны и планшеты','Смартфон Демо'],['acc','Аксессуары','Аксессуары','Кабель демо'],['serv','Услуги','Услуги','Услуга демо'],['sim','Сим','Сим-карты','SIM demo'],['ins','Страховки','Страхование и защита','Защита демо']];
 const sum=a=>a.reduce((x,y)=>x+y,0),round=x=>String(Math.round(x)),pc=x=>round(x*100)+'%';
 const build=Function('input',code+'\n'+`
 cached_=(_key,_ttl,fn)=>fn();
 const raw=input.raw.map(r=>({...r,tm:RAW_.TM}));
 const model=salesAgg_({rows:raw,excl:input.excl});
 salesRows_=()=>({rows:raw,excl:input.excl});salesModel_=()=>model;ratesBook_=()=>({tariffs:input.tariffs});
 readSchedule_=()=>({cal:{today:input.today,dim:31,month:12,year:2026}});
 readGoals_=()=>({cum:input.cumulative,plan:input.reconPlan,conv:input.conv});
 readGoalsTable_=()=>({...input.plans,[norm_(RAW_.TM)]:input.tmPlan});
 readDayWeights_=()=>input.weights;
 readAccess_=()=>({});kpiShops_=()=>({demo:input.names});
 readSalonSheet_=()=>({salons:input.salonSheet,daysInMonth:31});readTrafficByName_=()=>input.traffic;
 readOperator_=()=>input.operator;nearSalons_=()=>({groups:input.near});
 const ss={};
 return {model,details:detailsGrid_(ss),sim:simGrid_(ss),recon:reconBuild_(ss,{key:'demo',name:'Demo Owner',roleTitle:input.role})};
 `);
 for(const [role,n] of [['ТМ',11],['РТТ',1],['УТТ',2]])for(const chosen of [false,true])for(const mode of ['normal','missingWeight','zeroWeight','zeroPlan','noObservation'])for(const day of [1,10,31]){
 const names=Array.from({length:n},(_,i)=>'Salon '+String(i).padStart(2,'0')),selected=chosen?[names[0]]:names,raw=[],plans={},tmPlan={},weights={},cumulative=Array(31).fill(null),conv={},traffic={},reconPlan={},salonSheet={},operator={simOp:{},active:{},inactive:{},stale:false,any:true};
 const today=day===31?99:day+1,cum=mode==='missingWeight'||mode==='zeroWeight'?0:.4;
 if(mode!=='missingWeight')cumulative[Math.min(31,today)-1]=cum*100;
 for(const d of [1,day])weights[d]=mode==='zeroWeight'?0:.1;
 if(mode==='missingWeight')delete weights[day];
 for(const [i,name] of names.entries()){
 const key=name.toLowerCase();plans[key]={};conv[key]=10+i;traffic[key]=[i===0?0:20+i,null,30];reconPlan[key]=[2,0,null];salonSheet[name]={sim:{days:[{d:'01.12.2026',v:i===0?0:i},{d:'03.12.2026',v:2}]}};
 operator.simOp[key]=[2,null,4];operator.active[key]=[1,null,0];operator.inactive[key]=[1,0,null];
 for(const [k,,group,product] of metrics){const p=mode==='zeroPlan'?0:(i+1)*101;plans[key][k]=p;tmPlan[k]=(tmPlan[k]??0)+p;
 if(!selected.includes(name)||mode==='noObservation'&&i===0)continue;
 const val=i===0?0:i===1?-2.5:i+10.25;
 raw.push({s:name,e:'Demo '+i,g:group,n:product,d:'01.12.2026',q:val,k:val,c:'r'+i+k});
 if(day>1)raw.push({s:name,e:'Demo '+i,g:group,n:product,d:String(day).padStart(2,'0')+'.12.2026',q:3.25,k:3.25,c:'z'+i+k});
 }
 }
 // A row outside the five directions establishes the snapshot date even when metrics are absent.
 raw.push({s:selected[0],e:'Demo',g:'Другое',n:'Demo other',d:String(day).padStart(2,'0')+'.12.2026',q:1,k:1,c:'other'});
 const input={raw,excl:{},tariffs:{'sim demo':{grp:'Premium'}},today,cumulative,weights,plans,tmPlan,role,names:selected,conv,traffic,reconPlan,salonSheet,operator,near:[]};
 const out=build(input);cases++;
 eq(out.model.maxDay,day,'cutoff');eq(out.model.month,12,'month');
 for(const [k,label,group] of metrics){
 const obs=raw.filter(r=>r.g===group),visible=selected.filter(name=>obs.some(r=>r.s===name)).sort(),head=out.details.findIndex(r=>r[2]==='Дата'&&out.details[out.details.indexOf(r)-3]?.[2]===label);
 if(!obs.length){eq(head,-1,'omitted empty direction');continue;}
 eq(head>=3,true,'direction');const h=out.details[head],gap=out.details[head-3],forecast=out.details[head-2],total=out.details[head+day+1],ix=3+visible.length;
 eq(h.slice(3,ix),visible,'only observed salons');eq(h[ix],'Итого','total heading');eq(h[ix+2],'Закрытие','closure heading');
 let grand=0;for(let i=0;i<visible.length;i++){const name=visible[i],values=obs.filter(r=>r.s===name).map(r=>k==='sim'?r.q:r.k),actual=sum(values),p=plans[name.toLowerCase()][k];grand+=actual;eq(total[3+i],round(actual),'rounded salon total');eq(gap[3+i],p?round((k==='sim'?Math.ceil(p*cum-1e-9):Math.round(p*cum))-actual):'','legacy gap');eq(forecast[3+i],p&&cum?pc(actual/(p*cum)):'','legacy forecast');}
 eq(total[ix],round(grand),'total raw before rounding');eq(gap[ix],tmPlan[k]?round((k==='sim'?Math.ceil(tmPlan[k]*cum-1e-9):Math.round(tmPlan[k]*cum))-grand):'','TM plan vs observed scope');
 for(let d=1;d<=day;d++){const r=out.details[head+d],vals=obs.filter(x=>+x.d.slice(0,2)===d),pd=tmPlan[k]&&weights[d]?tmPlan[k]*weights[d]:null,actual=sum(vals.map(x=>k==='sim'?x.q:x.k));eq(r[1],pd===null?'':round(pd),'TM day weight');eq(r[ix],vals.length?round(actual):'','unknown total not zero');eq(r[ix+2],pd?pc(actual/pd):'','closure legacy');for(let i=0;i<visible.length;i++){const rs=vals.filter(x=>x.s===visible[i]);eq(r[3+i],rs.length?round(sum(rs.map(x=>k==='sim'?x.q:x.k))):'','daily raw rounded');}}
 }
 // The historical comparison returns only assigned salons in this no-near case.
 eq(out.recon.options.length,selected.length+1,'recon options');eq(out.recon.days.length,day,'recon calendar');eq(out.recon.options[0].series.traffic[0],sum(selected.map(x=>traffic[x.toLowerCase()][0])),'traffic total includes zero');eq(out.recon.options[0].series.traffic[1]??null,null,'all missing stays null');
 }
 const names=['A'],base={raw:[{s:'A',e:'Demo',g:'Сим-карты',n:'SIM good',d:'01.12.2026',q:2,k:0,c:'a'},{s:'A',e:'Demo',g:'Сим-карты',n:'SIM bad',d:'02.12.2026',q:3,k:0,c:'b'},{s:'B',e:'Demo',g:'Сим-карты',n:'X 1 2 3 4 5 6 7 "БАРАКАТ"',d:'02.12.2026',q:4,k:0,c:'c'}],excl:{'sim bad':1,'x 1 2 3 4 5 6 7 "баракат"':1},tariffs:{'sim good':{grp:'Premium'},'sim bad':{grp:'Premium'}},today:3,cumulative:[null,null,20],weights:{1:.1,2:.1},plans:{a:{sim:10},b:{sim:20}},tmPlan:{sim:30},role:'РТТ',names,conv:{a:10,b:20},traffic:{a:[10,null],b:[30,0]},reconPlan:{a:[1,0],b:[2,0]},salonSheet:{A:{sim:{days:[{d:'01.12.2026',v:2}]}},B:{sim:{days:[{d:'02.12.2026',v:4}]}}},operator:{simOp:{a:[2,null],b:[null,4]},active:{a:[1,null]},inactive:{a:[1,null]},stale:false,any:true},near:[{salon:'A',near:[{name:'B'},{name:'B'},{name:'A'}]}]};
 const edge=build(base),sim=edge.sim,first=sim.findIndex(r=>r[0]==='Торговая точка'),daily=sim.findIndex(r=>r[0]==='Группа тарифов'),bar=sim.findIndex(r=>r[1]==='«БАРАКАТ»');
 eq(sim[first+1][0],'A','eligible salon');eq(sim[first+1].at(-1),'2','eligible only');eq(sim[daily+1].at(-1),'4','unmapped excluded daily');eq(sim[daily+2].at(-1),'5','mapped eligible and excluded daily');eq(sim[bar+2].at(-1),'4','barakat all exclusions');
 eq(edge.recon.options.map(x=>x.key),['all','A','B'],'near option deduplicated');eq(edge.recon.options[2].near,true,'near tagged');eq(edge.recon.options[0].series.traffic,[10,null],'near excluded total');eq(edge.recon.options[2].series.traffic,[30,0],'near separate zero');eq(edge.recon.options[0].series.planConv,10,'weighted conversion');eq(edge.recon.options[0].series.sim1c,[2,null],'scope SIM no near');
 return {checks,cases,edgeCases:11};
}
module.exports={run};
if(require.main===module)console.log(run(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../Code.gs'),'utf8')));

// Source boundary regressions: preserve historic classifier; diagnostic comparisons only.
function sourceBoundaryCases(code){
 let checks=0;const eq=(a,b,msg)=>{checks++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('boundary '+checks+' '+msg+' '+JSON.stringify([a,b]));};
 const make=Function('data',code+`
 sheetByName_=(_s,n)=>data[n]?{getDataRange:()=>({getDisplayValues:()=>data[n]})}:null;
 return {agg:rows=>salesAgg_({rows:rows.map(r=>({...r,tm:r.tm==='foreign'?'foreign':RAW_.TM})),excl:{}}),phone:isPhoneRow_,traffic:readTrafficByName_({}),operator:readOperator_({},12,2026)};
 `);
 for(const month of ['10','11','12'])for(const kind of ['Регистрации','Актив','Не актив'])for(const duplicate of [false,true]){
 const data={'Трафик':[['',''],['','Owner',9,0],['','Магазин'],['','A',12,0],['','B Т2',3,4],...(duplicate?[['','A',7,'']]:[])],'Детали оператор':[[kind],['ТТ KPI','01.'+month+'.2026','02.'+month+'.2026'],['A',3,0],['B',2,'']]};
 const l=make(data),k=kind==='Регистрации'?'simOp':kind==='Актив'?'active':'inactive';
 eq(l.operator.any,month==='12','period');eq(l.operator.stale,month!=='12','stale');eq(l.operator[k].a??[],month==='12'?[3,0]:[],'explicit zero vs absent');eq(l.operator[k].b??[],month==='12'?[2]:[],'no invented zero');
 eq(l.traffic.a,duplicate?[7,null]:[12,0],'last duplicate historic behavior');eq(l.traffic['b т2'],[3,4],'exact label');eq(l.traffic.b,undefined,'no alias');eq(l.traffic.owner,[9,0],'owner override source');
 }
 const l=make({}),tests=[['нет','Смартфон Демо',true],['нет','Мобильный телефон Демо',true],['нет','Планшет Демо',true],['нет','  смартфон Демо  ',true],['нет','Смартфон',false],['нет','Чехол смартфон Демо',false],['нет','Наушники Демо',false],['','Кабель',true],['Телефоны и планшеты','Демо',true],['Аксессуары','Смартфон Демо',false]];
 for(const [g,n,expected] of tests)eq(l.phone({g,n}),expected,'phone classification');
 for(const day of [1,10,31])for(const amount of [-10.5,0,20.25])for(const foreign of [false,true]){
 const d=String(day).padStart(2,'0')+'.12.2026',base={s:'A',d,e:'',q:1,c:'',tm:foreign?'foreign':'owner'},rows=[{...base,g:'нет',n:'Смартфон Демо',k:amount},{...base,g:'Телефоны и планшеты',n:'Демо',k:100},{...base,g:'нет',n:'Чехол смартфон Демо',k:200}];
 const full=l.agg(rows),strict=l.agg(rows.filter(r=>r.g!=='нет'));eq(full.cards.phones?.A?.[day]??null,foreign?null:100+amount,'retain classified no-group phones');eq(strict.cards.phones?.A?.[day]??null,foreign?null:100,'diagnostic only exclusion');eq(full.noGroup.lines,2,'no-group observations retained');
 }
 return {checks,syntheticCases:36,classificationCases:tests.length};
}
if(require.main===module)console.log(sourceBoundaryCases(require('node:fs').readFileSync(require('node:path').resolve(__dirname,'../Code.gs'),'utf8')));

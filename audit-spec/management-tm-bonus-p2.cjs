'use strict';
// Historical TM candidate, exact legacy calculation snapshot from index.html, not payroll authorization.
const OPS = [
  { k: 't2', name: 'Теле2', brand: 'Т2', w: 1.2, kpis: [['dig', 'Цифровые сервисы 100%', .25], ['sub', 'Подписки 100%', .2], ['ftp', 'ФТП 90% и ЗН / Абонементы 100%', .25], ['shpd', 'ШПД Т2 100%', .3]] },
  { k: 'mts', name: 'МТС', brand: 'МТС', w: 1, kpis: [['abon', 'Абонементы 100%', .2], ['disc', 'Скидка на связь + Карты 100%', .25], ['vt', 'Voicetech «Комбо 2» 100%', .25], ['tnps', 'tNPS 77%', .3]] },
  { k: 'mf', name: 'Мегафон', brand: 'МФ', w: .8, kpis: [['abon', 'Абонементы МФ + Yota 95%', .35], ['rev', 'Выручка 1М 100%', .35], ['ftp', 'ФТП «Семейный +» 95%', .3]] },
  { k: 'bln', name: 'Билайн', brand: 'БЛН', w: .8, kpis: [['act', 'Активные 15 дней 100%', .5], ['rev', 'Выручка 1М 100%', .3], ['hb', 'HB++ 25%', .2]] }
];
const f0 = x => (x == null || isNaN(x) ? 0 : x);
const kvp1 = e => { e = f0(e); return e >= 1.1 ? 1.1 : e >= .9 ? e : e >= .8 ? .7 : e >= .75 ? .4 : 0; };
const credK = d => { d = f0(d); return d >= 1.2 ? 1.2 : d >= .9 ? d : d >= .75 ? .75 : .5; };
const attK = a => { a = f0(a); return a >= 3.2 ? 1.2 : a >= 2.5 ? 1 : .8; };
const simK = s => { s = f0(s); return s >= 1 ? 1 : s >= .95 ? .9 : s >= .9 ? .8 : .5; };
const stepK = p => { p = f0(p); return p >= .9 ? 1 : p >= .75 ? .66 : p >= .5 ? .3 : 0; };
const ADM = [
  ['vmr', 'ВМР пройден', '% салонов в цели', p => p >= .8 ? 1 : p >= .7 ? .5 : p >= .55 ? .25 : 0],
  ['photo', 'Фотоотчёт', '% салонов в цели', p => p >= .9 ? 1 : p >= .8 ? .5 : p >= .7 ? .25 : 0],
  ['rdo', 'Цель от РДО', 'выполнение', p => p >= .9 ? 1 : p >= .8 ? .5 : 0],
  ['rec', 'Выполнение плана по рекомендациям', 'выполнение', p => p >= 1 ? 1 : p >= .8 ? .5 : 0],
  ['turn', 'Текучесть от среднесписочной численности', 'чем ниже, тем лучше', p => p == null ? 0 : p >= .10 ? 0 : p >= .07 ? .5 : 1]
];
const ADM_BUDGET = 4000;

function calc(V) {
  const n = V.n, total = n.t2 + n.mts + n.mf + n.bln, over = Math.max(0, total - 5);
  const R = { total };
  // salary
  R.sal = { base: 40000, geo: V.cities >= 3 ? 3000 : 0, extra: over * 1500 }; R.sal.sum = R.sal.base + R.sal.geo + R.sal.extra;
  // economic
  const budget = 30000 + over * 1000;
  const dc = credK(V.credit), da = attK(V.attach);
  const tele = V.telRub;
  const rows = [
    { k: 'tel', name: 'Телефоны, руб', share: .35, e: tele, dK: dc, dName: 'Доля кредитов' },
    { k: 'req', name: 'Выполнение плана по заявкам на кредит', share: .1, e: V.req, dK: dc, dName: 'Доля кредитов' },
    { k: 'acc', name: 'Аксессуары / носимая электроника + услуги, руб', share: .35, e: V.acc, dK: da, dName: 'Проникновение допов' },
    { k: 'ins', name: 'Страховки (доля)', share: .2, e: V.ins, dK: da, dName: 'Проникновение допов' }
  ];
  let es = 0;
  for (const r of rows) { r.budget = budget * r.share; r.eK = kvp1(r.e); r.pay = r.budget * r.dK * r.eK; es += r.pay; }
  R.econ = { budget, rows, sk: simK(V.sim), hello: V.hello >= 1 ? 2000 : 0 };
  R.econ.sub = es; R.econ.sum = es * R.econ.sk + R.econ.hello; R.econ.max = budget + 2000;
  // admin
  R.adm = { rows: [] }; let as = 0;
  for (const [k, name, hint, fn] of ADM) { const v = V.adm[k]; const m = fn(v == null ? (k === 'turn' ? null : 0) : v); const pay = ADM_BUDGET * m; R.adm.rows.push({ k, name, hint, v, m, pay }); as += pay; }
  R.adm.sum = as; R.adm.max = ADM_BUDGET * ADM.length;
  // operator
  const mnpRate = total >= 15 ? 500 : total >= 10 ? 600 : total >= 5 ? 700 : 800;
  const mnpBudget = total * mnpRate; const mnpP = V.op.mnp;
  const mnp = { budget: mnpBudget, p: mnpP, m: stepK(mnpP) }; mnp.pay = mnp.budget * mnp.m;
  const wsum = OPS.reduce((a, o) => a + n[o.k] * o.w, 0);
  const pool = Math.max(0, budget - mnpBudget);
  let os = mnp.pay; const ops = [];
  for (const o of OPS) {
    if (!n[o.k]) continue;
    const opool = wsum ? n[o.k] * o.w * pool / wsum : 0; const ks = []; let sub = 0;
    for (const [kk, name, sh] of o.kpis) {
      const key = o.k + '.' + kk; const p = V.fail1 && V.fail1[key] ? 0 : V.op[key]; const m = stepK(p);
      const b = opool * sh; const pay = b * m; ks.push({ key, name, share: sh, budget: b, p: V.op[key], fail: !!(V.fail1 && V.fail1[key]), m, pay }); sub += pay;
    }
    ops.push({ k: o.k, name: o.name, n: n[o.k], pool: opool, kpis: ks, sum: sub }); os += sub;
  }
  R.op = { budget, mnp, mnpRate, ops, pool, raw: os, qm: V.qm, cs: V.cs, sum: os * V.qm * V.cs, max: budget * 1.1 };
  const ex = V.ex; R.year = ex.year || 0; R.ex = (ex.reserve || 0) + (ex.minTop || 0) + (ex.bonus || 0) + (ex.corr || 0); /* годовой бонус в «Итого к выплате» не входит (как на листе «Стиль») */
  R.calcSum = R.sal.sum + R.econ.sum + R.adm.sum + R.op.sum;
  R.grand = R.calcSum + R.ex;
  return R;
}

const own=(o,k)=>Object.hasOwn(o,k),exact=(o,k)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const dense=(a,n)=>Array.isArray(a)&&a.length<=n&&Array.from({length:a.length},(_,i)=>own(a,i)).every(Boolean);
const str=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f]/.test(x),num=x=>typeof x==="number"&&Number.isFinite(x)&&Math.abs(x)<=Number.MAX_SAFE_INTEGER;
const count=x=>Number.isSafeInteger(x)&&x>=0,nonneg=x=>num(x)&&x>=0;
const date=x=>typeof x==="string"&&/^2026-12-(0[1-9]|[12][0-9]|3[01])$/.test(x);
const keys=["mnp",...OPS.flatMap(o=>o.kpis.map(k=>o.k+"."+k[0]))], econKeys=["cities","telRub","req","acc","ins","credit","attach","sim","hello","qm","cs"], admKeys=["photo","rdo","rec","turn"],exKeys=["year","reserve","minTop","bonus","corr"];
function scopeOK(s){try{return exact(s,["role","period","asOf","canBonus","shops"])&&s.role==="TM"&&s.period==="2026-12"&&date(s.asOf)&&s.canBonus===true&&dense(s.shops,2000)&&s.shops.length>0&&new Set(s.shops.map(x=>x.code)).size===s.shops.length&&s.shops.every(x=>exact(x,["code","label","brand"])&&str(x.code)&&str(x.label)&&OPS.some(o=>o.k===x.brand))}catch{return false}}
function project(s,p){
 try{
 if(!scopeOK(s))return null;
 if(!exact(p,["period","sourceComplete","economy","admin","extras","fail1","officialVmr","operator"])||p.period!==s.period||p.sourceComplete!==false||!exact(p.economy,econKeys)||!Object.values(p.economy).every(x=>x===null||nonneg(x))||p.economy.cities!==null&&!count(p.economy.cities)||!exact(p.admin,admKeys)||!Object.values(p.admin).every(x=>x===null||nonneg(x))||!exact(p.extras,exKeys)||!Object.values(p.extras).every(x=>x===null||num(x))||!exact(p.fail1,keys.filter(k=>k!=="mnp"))||!Object.values(p.fail1).every(x=>x===null||typeof x==="boolean"))return null;
 const n=Object.fromEntries(OPS.map(o=>[o.k,s.shops.filter(x=>x.brand===o.k).length]));
 const v=p.officialVmr;let coverage=null;
 if(v!==null){
 if(!exact(v,["state","total","measured","passed","stores","lastCheck","ratio","period","payrollConfirmed","manualIncluded"])||!["identity_unconfirmed","provisional","no_checks"].includes(v.state)||v.period!==s.period||v.payrollConfirmed!==false||v.manualIncluded!==false||v.total!==s.shops.length||!dense(v.stores,2000)||v.stores.length!==v.total||new Set(v.stores.map(x=>x.code)).size!==v.total||!v.stores.every(r=>exact(r,["name","code","count","average","passed"])&&s.shops.some(z=>z.code===r.code&&z.label===r.name)&&count(r.count)&&(r.count?nonneg(r.average)&&r.average<=100:r.average===null)&&typeof r.passed==="boolean"&&(r.count?Math.abs(r.average-80)<1e-10||r.passed===(r.average>=80):r.passed===false)))return null;
 const measured=v.stores.filter(x=>x.count>0).length,passed=v.stores.filter(x=>x.passed).length;
 if(v.measured!==measured||v.passed!==passed||v.ratio!==(v.state==="provisional"&&measured?passed/v.total:null)||v.state==="provisional"&&!measured||v.state==="no_checks"&&measured||!(v.lastCheck===null?!measured:date(v.lastCheck)&&v.lastCheck<=s.asOf&&measured>0))return null;
 coverage={state:v.state,total:v.total,measured,passed,ratio:v.ratio,lastCheck:v.lastCheck};
 }
 const a=p.operator;
 if(!exact(a,["source","period","asOf","identityVerified","rows"])||a.source!=="операторские РДО ММБ"||!(a.period===null||typeof a.period==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(a.period))||!(a.asOf===null||typeof a.asOf==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(a.asOf))||typeof a.identityVerified!=="boolean"||!dense(a.rows,2000)||a.rows.length>s.shops.length||new Set(a.rows.map(x=>x.code)).size!==a.rows.length)return null;
 const byCode=new Map();for(const r of a.rows){
 if(!exact(r,["code","brand","values"])||!s.shops.some(z=>z.code===r.code&&z.brand===r.brand)||!exact(r.values,["mnp",...OPS.find(o=>o.k===r.brand).kpis.map(k=>r.brand+"."+k[0])])||!Object.values(r.values).every(x=>x===null||nonneg(x)))return null;byCode.set(r.code,r.values);
 }
 const dated=a.period===s.period&&date(a.asOf)&&a.asOf<=s.asOf&&a.identityVerified;
 const operators=keys.map(key=>{const eligible=s.shops.filter(z=>key==="mnp"||key.startsWith(z.brand+".")),known=dated?eligible.map(z=>byCode.get(z.code)?.[key]).filter(Number.isFinite):[],passed=known.filter(x=>x>=1).length;return {key,applicable:eligible.length,known:known.length,passed,total:s.shops.length,ratio:known.length?passed/s.shops.length:null,complete:eligible.length>0&&known.length===eligible.length}});
 const need=operators.filter(x=>x.applicable>0),op=Object.fromEntries(need.map(x=>[x.key,x.ratio]));
 const V={n,...p.economy,adm:{vmr:coverage?.ratio??null,...p.admin},op,fail1:p.fail1,ex:p.extras};
 const absent=[...econKeys.filter(k=>V[k]===null),...Object.keys(V.adm).filter(k=>V.adm[k]===null).map(k=>"adm."+k),...need.filter(x=>!x.complete).map(x=>"op."+x.key),...need.filter(x=>x.key!=="mnp"&&p.fail1[x.key]===null).map(x=>"fail."+x.key),...exKeys.filter(k=>V.ex[k]===null).map(k=>"ex."+k)];
 const result=absent.length?null:calc(V);if(result&&!Number.isFinite(result.grand))return null;
 return {format:"tm-bonus-audit-v1",period:s.period,total:s.shops.length,coverage,operators,operatorAsOf:dated?a.asOf:null,missing:absent,estimate:result,sourceComplete:false,payrollConfirmed:false,servingReady:false,productionReady:false};
 }catch{return null}
}
const esc=x=>String(x??"—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]),fmt=x=>x===null?"—":typeof x==="number"?String(x):x;
const table=(heads,rows)=>'<div class="dm-scroll" tabindex="0" role="region" aria-label="Данные бонуса"><table class="dm-table"><thead><tr>'+heads.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>i===0?'<th scope="row">'+esc(fmt(v))+'</th>':'<td>'+esc(fmt(v))+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
function model(s,p,tab="all"){
 if(!["all","vmr","operator"].includes(tab))return null;const x=project(s,p);if(!x)return null;
 const tables=[];const add=(title,headers,rows)=>tables.push({title,headers,rows});
 if(tab!=="operator"){const c=x.coverage;add("ВМР · только официальные проверки",["Показатель","Значение"],[["Всего салонов",x.total],["С официальной оценкой",c?.measured??null],["ВМР ≥80%",c?.passed??null],["Доля прошедших, %",c?.ratio==null?null:c.ratio*100],["Последняя проверка",c?.lastCheck??null]])}
 if(tab!=="vmr")add("Операторские РДО ММБ · прогноз ≥100%",["Показатель","Прошли","Измерены","Применимо","Все салоны","Доля, %"],x.operators.filter(r=>r.applicable>0).map(r=>[r.key,r.passed,r.known,r.applicable,r.total,r.ratio===null?null:r.ratio*100]));
 if(tab==="all"){
 const r=x.estimate;add("Условная оценка по исторической формуле",["Блок","Рубли"],[["Оклад",r?.sal.sum??null],["Экономический",r?.econ.sum??null],["Административный",r?.adm.sum??null],["Операторский",r?.op.sum??null],["Доплаты",r?.ex??null],["Годовой бонус (отдельно)",r?.year??null],["Итого (не начисление)",r?.grand??null]]);
 if(r){add("Экономика",["Показатель","Бюджет","Коэффициент","Доп. коэффициент","Бонус"],r.econ.rows.map(z=>[z.name,z.budget,z.eK,z.dK,z.pay]));add("Административный блок",["Показатель","Значение","Коэффициент","Бонус"],r.adm.rows.map(z=>[z.name,z.v,z.m,z.pay]));add("Операторский блок",["Показатель","Бюджет","Доля","Коэффициент","Бонус"],[["MNP",r.op.mnp.budget,r.op.mnp.p,r.op.mnp.m,r.op.mnp.pay],...r.op.ops.flatMap(o=>o.kpis.map(z=>[o.name+" · "+z.name,z.budget,z.p,z.m,z.pay]))]);}
 }
 return {period:x.period,tab,tables,missing:x.missing,notice:"Аудит. Только условная оценка по исторической формуле; источники и начисление не подтверждены. Ручные замеры ВМР исключены."};
}
function mount(root,s,p,rights,guard,deliver,engine){
 let dead=false,tab="all",m=null,busy=false;
 const live=()=>{try{return !dead&&guard()===true}catch{return false}},cancel=()=>{dead=true;m=null;root.replaceChildren();return false};
 const allowed=k=>exact(rights,["text","xlsx"])&&rights[k]===true;
 function paint(next){if(!live())return cancel();if(busy)return false;const x=model(s,p,next);if(!x)return false;m=x;tab=next;root.innerHTML='<section class="card dm-card"><h2>Бонус ТМ</h2><p role="status">'+esc(x.notice)+'</p><p>Период '+x.period+' · Не хватает входов: '+esc(x.missing.join(", ")||"нет")+'</p><div class="dy-controls dm-toolbar"><label>Блок<select data-tm-tab aria-label="Блок">'+[["all","Все"],["vmr","ВМР"],["operator","Операторские"]].map(([k,l])=>'<option value="'+k+'"'+(k===tab?' selected':'')+'>'+l+'</option>').join("")+'</select></label></div>'+x.tables.map(t=>'<h3>'+esc(t.title)+'</h3>'+table(t.headers,t.rows)).join("")+'<div class="dm-tools rb-daily-rail">'+["text","xlsx"].filter(allowed).map(k=>'<button type="button" class="dy-btn" data-tm-export="'+k+'">'+(k==="text"?"Текст":"Excel")+'</button>').join("")+'</div></section>';return true}
 function action(k){if(!live())return cancel();if(busy||!m||!["text","xlsx"].includes(k)||!allowed(k))return false;busy=true;try{const x=model(s,p,tab);if(!x||JSON.stringify(x)!==JSON.stringify(m))return cancel();const rows=x.tables.flatMap(t=>[[t.title],t.headers,...t.rows]),context=[x.notice,x.period,"Не хватает входов: "+x.missing.join(", ")];const safe=v=>typeof v==="string"?(/^[\s]*[=+\-@]/.test(v)?"'":"")+v.replace(/[\t\r\n]/g," "):v??"—";const value=k==="text"?[context,...rows].map(r=>r.map(safe).join("\t")).join("\n"):engine.workbook({title:"Бонус ТМ · аудит",context,chart:null,table:{title:"Выбранный блок",headers:["Показатели"],rows}});return live()&&deliver(k,value,live)===true}catch{return false}finally{busy=false}}
 const change=e=>{if(root.contains(e.target)&&e.target.matches("[data-tm-tab]")&&paint(e.target.value))root.querySelector?.("[data-tm-tab]")?.focus({preventScroll:true})},click=e=>{const b=e.target.closest?.("[data-tm-export]");if(b&&root.contains(b)&&!b.disabled)action(b.getAttribute("data-tm-export"))};
 root.addEventListener("change",change);root.addEventListener("click",click);paint(tab);return {change:paint,action,cancel,checkSession:()=>live()||cancel(),destroy(){cancel();root.removeEventListener("change",change);root.removeEventListener("click",click)}};
}
module.exports={project,model,mount,scopeOK};

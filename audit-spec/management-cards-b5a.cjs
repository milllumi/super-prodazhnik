'use strict';
// b5a: isolated cards source contract; no production route or source reader.
// Each row has independently resolved exact salon and employee identity.
// Receipt flags preserve the existing saleFlags_/salesAgg_ convention;
// counts are observations, never payroll or complete fact.
const defs=[
 ['screen','Дней без продажи · Защита экрана','Аксессуары','quantity'],
 ['pzu','ПЗУ','Аксессуары','line'],['watch','Часы','Аксессуары','line'],
 ['head','Наушники','Аксессуары','line'],['bp','БП','Услуги','line'],
 ['clean','Чистка','Услуги','line'],['pack','Пакет','Услуги','line']];
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),plain=o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype;
const exact=(o,k)=>plain(o)&&Object.keys(o).length===k.length&&k.every(x=>own(o,x));
const str=x=>typeof x==='string'&&x.length>0&&x.length<=200&&x.trim()===x;
const norm=x=>x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const finite=Number.isFinite,day=x=>Number.isSafeInteger(x)&&x>=1&&x<=31;
const stamp=i=>String(i).padStart(2,'0')+'.12.2026';
const sum=a=>a.length?a.reduce((s,x)=>s+x,0):null;
const unique=a=>new Set(a).size===a.length;
const rank=(rows,key,digits)=>{const shown=new Intl.NumberFormat('en-US',{useGrouping:false,maximumFractionDigits:digits});return rows.map((r,i)=>({r,i,v:finite(r[key])?(digits===null?r[key]:Number(shown.format(r[key]))):null})).sort((a,b)=>a.v===null?(b.v===null?a.i-b.i:1):b.v===null?-1:b.v-a.v||a.i-b.i).map(x=>x.r);};
function flags(product){
 const [L='',M='']=product.split(' ').filter(Boolean).map(x=>x.toLowerCase().replace(/ё/g,'е'));
 return {screen:M==='пленка'||M==='стекло',pzu:M==='аккумулятор',watch:L==='смарт-часы'||M==='часы',head:M==='наушники'||L==='наушники',bp:L==='безлимитная',clean:L==='чистка'||M==='чистка',pack:L==='пакет'};
}
function project(packet,scope,request){
 if(!exact(scope,['period','role','ownerTag','shops','staff','canCards','canStaff'])||scope.period!=='2026-12'||!['ТМ','РТТ','УТТ'].includes(scope.role)||!str(scope.ownerTag)||scope.canCards!==true||typeof scope.canStaff!=='boolean'||
 !Array.isArray(scope.shops)||!scope.shops.length||scope.shops.length>2000||!scope.shops.every(s=>exact(s,['name','code','brand'])&&Object.values(s).every(str)&&!s.code.startsWith('#'))||!unique(scope.shops.map(s=>s.code))||!unique(scope.shops.map(s=>norm(s.name)))||
 !Array.isArray(scope.staff)||scope.staff.length>10000||!scope.staff.every(e=>exact(e,['id','name','shops'])&&str(e.id)&&str(e.name)&&Array.isArray(e.shops)&&e.shops.length&&unique(e.shops)&&e.shops.every(c=>scope.shops.some(s=>s.code===c)))||!unique(scope.staff.map(e=>e.id))||
 !exact(request,['by','selection'])||!['salons','emp'].includes(request.by)||request.by==='emp'&&!scope.canStaff||!(request.selection===null||scope.shops.some(s=>s.code===request.selection)))return null;
 if(!exact(packet,['period','asOf','day','rows','schedule','sourceComplete'])||packet.period!==scope.period||!day(packet.day)||packet.asOf!==stamp(packet.day)||packet.sourceComplete!==false||!Array.isArray(packet.rows)||packet.rows.length>200000||!(packet.schedule===null||Array.isArray(packet.schedule)&&packet.schedule.length<=310000))return null;
 const shopMap=new Map(scope.shops.map(s=>[s.code,s])),staffMap=new Map(scope.staff.map(e=>[e.id,e]));
 const chosen=scope.shops.filter(s=>request.selection===null||s.code===request.selection),codes=new Set(chosen.map(s=>s.code));
 const staffDays=new Map(),sales=new Map(),employeeSales=new Map(),unattributed=new Map(),schedule=new Map(),seenSchedule=new Set();
 const add=(m,key,value)=>{const next=(m.get(key)??0)+value;if(!finite(next))throw Error('overflow');m.set(key,next);};
 const key=(...x)=>JSON.stringify(x);
 for(const r of packet.rows){
  if(!exact(r,['shop','employee','day','product','quantity','ownerTag'])||!shopMap.has(r.shop)||r.ownerTag!==scope.ownerTag||!day(r.day)||r.day>packet.day||!str(r.product)||!finite(r.quantity)||
  !(r.employee===null||staffMap.has(r.employee)&&staffMap.get(r.employee).shops.includes(r.shop)))return null;
  if(!codes.has(r.shop))continue;
  if(r.employee!==null){if(!staffDays.has(r.employee))staffDays.set(r.employee,new Set());staffDays.get(r.employee).add(r.day);}
  const f=flags(r.product);
  for(const [id,,,mechanic] of defs)if(f[id]){
   const amount=mechanic==='quantity'?r.quantity:1;
   add(sales,key(id,r.shop,r.day),amount);
   if(r.employee!==null)add(employeeSales,key(id,r.employee),amount);else add(unattributed,id,amount);
  }
 }
 if(packet.schedule!==null)for(const r of packet.schedule){
  if(!exact(r,['employee','shop','day','shift'])||!staffMap.has(r.employee)||!staffMap.get(r.employee).shops.includes(r.shop)||!shopMap.has(r.shop)||!day(r.day)||typeof r.shift!=='string'||!/^(I{1,3}|IV|V|VI{0,3}|IX|X)$/.test(r.shift))return null;
  const k=key(r.employee,r.shop,r.day);if(seenSchedule.has(k))return null;seenSchedule.add(k);
  if(codes.has(r.shop)&&r.day<packet.day)add(schedule,r.employee,1);
 }
 const cards=[];
 for(const [id,title,dir,mechanic] of defs){
  const base={id,title:request.by==='emp'?title.replace(/^Дней без продажи · /,''):title,dir,unit:'count',mechanic,fact:null,complete:false};
  const rows=chosen.map(s=>{
   const values=Array.from({length:packet.day},(_,i)=>sales.get(key(id,s.code,i+1))??null),known=values.filter(finite);
   const observedSubtotal=sum(known);
   // A missing receipt is not a confirmed zero. Legacy zero is retained solely
   // as an explicitly named audit comparison value, not as the visible fact.
   return {shop:{...s},values,observedSubtotal,legacyMonthTotal:observedSubtotal??0,knownDays:known.length,expectedDays:packet.day,noSaleDays:null,fact:null};
  });
  const selectedSubtotal=sum(rows.map(r=>r.observedSubtotal).filter(finite));if(selectedSubtotal!==null&&!finite(selectedSubtotal))return null;
  if(request.by==='salons'){
   const perDay=Array.from({length:packet.day},(_,i)=>sum(rows.map(r=>r.values[i]).filter(finite)));
   if(perDay.some(x=>x!==null&&!finite(x)))return null;
   cards.push({...base,rows:rank(rows,'observedSubtotal',2),selectedSubtotal,legacyMonthTotal:selectedSubtotal??0,
   daily:perDay,knownCells:rows.reduce((n,r)=>n+r.knownDays,0),expectedCells:rows.length*packet.day,plan:Array(packet.day).fill(null),sums:[]});
  }else{
   const employees=scope.staff.filter(e=>staffDays.has(e.id)).map(e=>{
    const receiptDays=staffDays.get(e.id).size,scheduleShifts=schedule.get(e.id)??null,denominator=scheduleShifts??receiptDays,
    observedSubtotal=employeeSales.get(key(id,e.id))??null,legacyCount=observedSubtotal??0,perShift=observedSubtotal===null||!denominator?null:observedSubtotal/denominator;
    return {employee:{id:e.id,name:e.name},receiptDays,scheduleShifts,days:denominator,daySource:scheduleShifts!==null?'scoped_schedule_before_cutoff':'scoped_receipt_days',observedSubtotal,legacyCount,perShift,confirmedPerShift:null};
   });
   // Historical employee ranking used unrounded sales per shift, not displayed rounding.
   // Preserve the server's secondary order (count, days, name) before stable ratio sort.
   employees.sort((a,b)=>b.legacyCount-a.legacyCount||b.days-a.days||(a.employee.name<b.employee.name?-1:a.employee.name>b.employee.name?1:0));
   const attributedSubtotal=sum(employees.map(e=>e.observedSubtotal).filter(finite));if(attributedSubtotal!==null&&!finite(attributedSubtotal)||employees.some(e=>e.perShift!==null&&!finite(e.perShift)))return null;
   cards.push({...base,rows:rank(employees,'perShift',null),selectedSubtotal,attributedSubtotal,unattributedSubtotal:unattributed.get(id)??null,confirmedPerShift:null});
  }
 }
 return {format:'management-cards-audit-v1',period:scope.period,asOf:packet.asOf,role:scope.role,by:request.by,selection:request.selection,auditOnly:true,sourceComplete:false,servingReady:false,productionReady:false,payrollConfirmed:false,
 filters:scope.shops.map(s=>({...s})),cards,notice:'Наблюдения из чеков · полнота и отработка смен не подтверждены'};
}
function cards(packet,scope,request){try{return project(packet,scope,request);}catch(_){return null;}}
module.exports={cards};

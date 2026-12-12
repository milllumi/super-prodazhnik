'use strict';
// Node-only, fixed synthetic packets. Never accepts files, URLs or browser input.
const fs=require('node:fs'),vm=require('node:vm');
const Builder=require('../audit-spec/management-source-b1d.cjs');
const {projection}=require('../audit-spec/management-snapshot-b1c.cjs');
const {isDeepStrictEqual:same}=require('node:util');
const actor='Демо ТМ',period='2026-12';
const territory=()=>[{name:'Демо ТМ А',code:'201',brand:'блн'},{name:'Демо ТМ Б',code:'202',brand:'т2'},{name:'Демо ТМ В',code:'203',brand:'мтс'}];
const elevenShops=()=>Array.from({length:11},(_,i)=>({
  name:'Демо Сеть '+String(i+1).padStart(2,'0'),code:String(501+i),brand:['блн','т2','мтс'][i%3]
}));
const core=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
vm.runInContext(fs.readFileSync(require.resolve('../Code.gs'),'utf8'),core);
// Bind the isolated in-memory copy to the synthetic actor only.
vm.runInContext('RAW_.TM = '+JSON.stringify(actor),core);
const parts=[
  ['телефоны',1,8,0,'Телефоны и планшеты','Смартфон Демо'],
  ['аксессуары',4,9,36,'Аксессуары','Аксессуар Демо'],
  ['услуги',7,12,72,'Услуги','Услуга Демо'],
  ['сим',13,5,108,'Сим-карты','SIM Демо'],
  ['страховки',10,13,144,'Страхование и защита','Защита Демо']
];
const date=d=>String(d).padStart(2,'0')+'.12.2026';
// Both catalogues are private server presets. No territory, date or rows from a request.
function profile(territory,full){
  const scope=()=>({role:'ТМ',actor,owner:actor,period,shops:territory(),ownerShops:territory()});
  function source(){
    const shops=territory(),headers=Builder.headers();
    const grid=(h,w)=>Array.from({length:h},()=>Array(w).fill(''));
    const goals=grid(61,19),pivot=grid(179,14);
    const sales=[headers.sales],plan=[headers.plan,...grid(shops.length,14)],conversion=[['Дата','%']];
    goals[0][0]=date(full?10:4);goals[29][0]='Дата';goals[29][1]='Сим';
    for(let d=1;d<=31;d++){
      conversion.push([date(d),1/31]);
      goals[29+d][0]=date(d);goals[29+d][2]=d/31;
    }
    for(const [j,[label,gi,pi,start,group,product]] of parts.entries()){
      goals[2][gi]=label;goals[2][gi+1]='План на день';
      pivot[start][2]=label;pivot[start+3][2]='Дата';pivot[start+4][2]=date(1);
      for(const [i,shop] of shops.entries()){
        goals[i+4][0]=shop.name;
        goals[i+4][gi]=i===2?800:i===1?100*(j+1):0;
        plan[i+1][1]=actor;plan[i+1][2]=shop.brand;plan[i+1][4]=shop.name;
        plan[i+1][pi]=i===1?100*(j+1):0;
        pivot[start+3][i+3]=shop.name;
        if(full&&i>=3){
          const amount=(i+1)*(j+1);
          plan[i+1][pi]=i===10?'':amount*10;
          goals[i+4][gi]=amount*10;
          // Two separate dated observations. An excluded SIM does not count.
          for(const [d,value] of [[2,amount],[10,-1]]){
            sales.push([group,product,'',actor,shop.name,'Демо','fixture-'+sales.length,date(d),'',
              label==='сим'?value:Math.sign(value),label==='сим'?0:value]);
            pivot[start+3+d][2]=date(d);
            pivot[start+3+d][i+3]=value;
          }
          if(label==='сим')sales.push([group,'SIM Исключение','',actor,shop.name,'Демо','skip-'+i,date(2),'',99,0]);
        }
        // A sale and a matching return give observed zero, not a missing day.
        for(const value of i===0?[1,-1]:i===1?[-(j+1)]:[]){
          sales.push([group,product,'',actor,shop.name,'Демо','fixture-'+sales.length,date(1),'',
            label==='сим'?value:Math.sign(value),label==='сим'?0:value]);
        }
      }
    }
    return {mapping:shops,packet:{period,revisions:{main:'fixture-main',mapping:'fixture-mapping'},
      sales,plan,goals,pivot,conversion,sim:[['Исключение',''],['SIM Исключение',1]]}};
  }
  // A:N has space for eleven shops OR ten shops plus a trailing aggregate.
  // Aggregate cells never stand in for the missing shop. Reject unbound observations.
  function rowsBound(p){
    const names=new Set(territory().map(s=>s.name));
    if(![p.sales,p.goals,p.pivot].every(g=>Array.isArray(g)&&g.every(Array.isArray)))return false;
    if(p.sales.slice(1).some(r=>!names.has(r[4])||r[3]!==actor))return false;
    if(p.goals.slice(4,4+names.size).some(r=>!names.has(r[0])))return false;
    const present=v=>v!==null&&v!==undefined&&v!=='';
    // This synthetic layout reserves the remaining rows before the calendar.
    // An extra goal (even zero) would otherwise be silently dropped by the builder.
    if(p.goals.slice(4+names.size,29).some(row=>row.some(present)))return false;
    for(const [,,,start] of parts){
      // The 31-day reader skips the separator between adjacent blocks.
      // Refuse unbound dates or amounts (including zero) in C:N there.
      const separator=start+35;
      if(separator<p.pivot.length&&p.pivot[separator].slice(2).some(present))return false;
      const header=p.pivot[start+3];
      if(!header)return false;
      const labels=header.slice(3).filter(present);
      const total=full&&['Итого','Всего','Закрытие'].includes(header[13])?13:-1;
      const validColumn=i=>names.has(header[i])||i===total;
      if(labels.length!==names.size||new Set(labels).size!==names.size||
         labels.some((_,i)=>!validColumn(i+3)))return false;
      let ended=false;
      for(const row of p.pivot.slice(start+4,start+35)){
        if(typeof row[2]==='string'&&row[2].trim().toLowerCase()==='итого'){
          if(!full||ended)return false;
          ended=true;
        }else if(ended&&present(row[2]))return false;
        for(let i=3;i<row.length;i++){
          if(present(row[i])&&(!validColumn(i)||!present(row[2])||!Number.isFinite(row[i])))return false;
        }
      }
    }
    return true;
  }
  function project(a,b,before,after,finalScope){
    // No name-only match, short territory, or normalization of changing raw rows.
    if(![before,after,finalScope].every(s=>same(s,scope()))||!same(a,b)||!same(a?.mapping,territory()))return null;
    const p=a.packet;
    if(!Array.isArray(p?.plan)||p.plan.length!==territory().length+1||!rowsBound(p))return null;
    const expected=new Map(territory().map(s=>[s.name,s.brand]));
    for(const row of p.plan.slice(1)){
      if(!Array.isArray(row)||row[1]!==actor||!expected.has(row[4])||expected.get(row[4])!==row[2])return null;
      expected.delete(row[4]);
    }
    if(expected.size)return null;
    const build=full?Builder.build:Builder.buildThreeShopFixture;
    const first=build(p,before,core);
    const second=build(b.packet,after,core);
    if(!first||!second)return null;
    return projection(first,second,before,after,finalScope);
  }
  return Object.freeze({actor,period,territory,scope,source,project});
}
module.exports=Object.freeze({...profile(territory,false),eleven:profile(elevenShops,true)});

'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'),a=src.indexOf('const BONUS_AUDIT_REASONS='),b=src.indexOf('let TBD = null;',a);
const c=vm.createContext({ROLE:'manager',DATA:{roleTitle:'ТМ',canLinks:true},$:()=>({hidden:false}),esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')});
vm.runInContext(src.slice(a,b),c);
const r={items:[{product:'<script>test</script>',group:'SIM',reason:'missing_tariff',category:'Стандарт',rates:[],lines:1,sales:1000,appliedBonus:0},{product:'Example',reason:'standard_unlisted',lines:2,sales:null,appliedBonus:180}]};
let html=c.bonusAuditTable(r);assert.match(html,/2 из 2/);assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('<script>'));assert.match(html,/0 ₽/);assert.match(html,/—/);assert.match(c.bonusAuditTable(r,'missing_tariff'),/1 из 2/);assert.match(c.bonusAuditTable(r,'','EXAMPLE'),/1 из 2/);assert.match(c.bonusAuditTable(r,'','absent'),/Нет позиций/);
assert.equal(c.bonusAuditAllowed(),true);c.DATA.roleTitle='РТТ';assert.equal(c.bonusAuditAllowed(),false);c.DATA.roleTitle='ТМ';c.DATA.canLinks=false;assert.equal(c.bonusAuditAllowed(),false);assert.ok(src.includes("mountBonusAudit(el,()=>WRAP.dataset.tab==='dl'"));console.log('PASS 12 bonus audit interface assertions');


 // Stage 34: distinguish provisional December figures in both TM and team views.
const d=vm.createContext({esc:s=>String(s),fmt:s=>String(s),tipA:s=>String(s)});
vm.runInContext(src.slice(src.indexOf('function dlBonusPane(r, team){'),src.indexOf('function demoDlBonus(){')),d);
const worker={name:'Test',role:'ПТТ',tt:'Салон 1',planH:200,workH:160,groups:{},wk:[],total:10000,totalProt:15000,salary:16000,rate:120,city:100,grade:'C',fc:12500,fcProt:21600,zp:41600,prot:true,protNow:5000,protectionProvisional:true};
for(const team of [false,true]){
 const h=d.dlBonusPane({rows:[worker],groups:[],weeks:[],month:'Декабрь 2026'},team);
 assert.match(h,/Требуется сверка/);assert.match(h,/180 часами/);assert.match(h,/право на защиту при увольнении/);assert.match(h,/итоговый мультипликатор ПТТ не подтверждены/);assert.match(h,/×1,00/);assert.match(h,/Предварительный прогноз ЗП/);assert.match(h,/защита не подтверждена/);assert.match(h,/предварительный прогноз ЗП/);
}
const old=d.dlBonusPane({rows:[{...worker,protectionProvisional:false}],groups:[],weeks:[],month:'Ноябрь 2026'},true);
assert.doesNotMatch(old,/Требуется сверка|защита не подтверждена|180 часами/);assert.match(old,/защита бонуса/);
console.log('PASS 18 provisional payroll interface assertions');

'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'),a=src.indexOf('const BONUS_AUDIT_REASONS='),b=src.indexOf('let TBD = null;',a);
const c=vm.createContext({ROLE:'manager',DATA:{roleTitle:'ТМ',canLinks:true},$:()=>({hidden:false}),esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')});
vm.runInContext(src.slice(a,b),c);
const r={items:[{product:'<script>test</script>',group:'SIM',reason:'missing_tariff',category:'Стандарт',rates:[],lines:1,sales:1000,appliedBonus:0},{product:'Example',reason:'standard_unlisted',lines:2,sales:null,appliedBonus:180}]};
let html=c.bonusAuditTable(r);assert.match(html,/2 из 2/);assert.match(html,/&lt;script&gt;/);assert.ok(!html.includes('<script>'));assert.match(html,/0 ₽/);assert.match(html,/—/);assert.match(c.bonusAuditTable(r,'missing_tariff'),/1 из 2/);assert.match(c.bonusAuditTable(r,'','EXAMPLE'),/1 из 2/);assert.match(c.bonusAuditTable(r,'','absent'),/Нет позиций/);
assert.equal(c.bonusAuditAllowed(),true);c.DATA.roleTitle='РТТ';assert.equal(c.bonusAuditAllowed(),false);c.DATA.roleTitle='ТМ';c.DATA.canLinks=false;assert.equal(c.bonusAuditAllowed(),false);assert.ok(src.includes("mountBonusAudit(el,()=>WRAP.dataset.tab==='dl'"));console.log('PASS 12 bonus audit interface assertions');

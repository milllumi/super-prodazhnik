'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path');
const M=require('../audit-parity-v59h.json'),C=require('../q34-client-coordinator.js');
let count=0;const eq=(a,b)=>{assert.deepEqual(a,b);count++;},ok=a=>{assert.ok(a);count++;},sorted=a=>[...a].sort();
const roles=['СП','ПТТ','НОВИЧОК','РТТ','УТТ','ТМ'],sellers=roles.slice(0,3);
eq(M.productionReady,false);
eq(new Set(M.sections.map(x=>x.id)).size,M.sections.length);
const reports=M.sections.flatMap(x=>x.reports);eq(new Set(reports).size,reports.length);eq(sorted(reports),sorted(Object.keys(M.reportRoles)));
for(const x of M.sections){ok(['partial','missing','server_candidate'].includes(x.status));ok(x.gap.length>10);ok(x.roles.every(r=>roles.includes(r)));eq(x.status==='partial',x.reports.length>0);}
for(const [id,rs] of Object.entries(M.reportRoles)){const s=M.sections.find(x=>x.reports.includes(id));ok(rs.every(r=>s.roles.includes(r)));}
for(const roleTitle of roles)for(const desktop of [false,true]){
 const actual=C.catalog({state:'active',role:sellers.includes(roleTitle)?'seller':'manager',roleTitle},desktop);
 const sections=M.sections.filter(x=>x.roles.includes(roleTitle));
 eq(actual.productionReady,false);eq(sorted([...actual.menu,...actual.pinned].map(x=>x.id)),sorted(sections.map(x=>x.id)));
 eq(actual.pinned.map(x=>x.id),desktop&&sellers.includes(roleTitle)?['rating']:[]);
 eq(sorted(actual.reports.map(x=>x.id)),sorted(reports.filter(id=>M.reportRoles[id].includes(roleTitle))));
 for(const report of actual.reports){eq(report.section,M.sections.find(x=>x.reports.includes(report.id)).id);eq(report.state,'integration_candidate');}
}
for(const status of [{state:'signed_out'},{state:'active',role:'manager',roleTitle:'СП'},{state:'active',role:'seller',roleTitle:'ТМ'}]){const a=C.catalog(status,true);eq(a.reports,[]);eq(a.menu,[]);eq(a.pinned,[]);}
console.log('PASS '+count+' Q34 parity inventory assertions');

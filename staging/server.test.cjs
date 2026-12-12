'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{create,roles}=require('./server.cjs');
(async()=>{let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};const root=await fs.mkdtemp(path.join(os.tmpdir(),'sp-staging-')),password='local-test-gate-0123456789-abcdefghijk',authorization='Basic '+Buffer.from('staging:'+password).toString('base64');let now=1000,app;try{
 assert.throws(()=>create({password:'short'}));checks++;await fs.mkdir(path.join(root,'staging'));await fs.writeFile(path.join(root,'staging','console.html'),'synthetic');await fs.writeFile(path.join(root,'index.html'),'must not serve');await fs.symlink(path.join(root,'index.html'),path.join(root,'q34-preview.html'));app=create({root,password,now:()=>now});const origin=await app.listen();const get=(p,h={})=>fetch(origin+p,{headers:{authorization,...h}});const post=(p,h={})=>fetch(origin+'/api/staging',{method:'POST',headers:{authorization,origin,'content-type':'application/json',...h},body:JSON.stringify(p)});eq(app.server.address().address,'127.0.0.1');eq((await fetch(origin+'/')).status,401);eq((await get('/',{authorization:'Basic bad'})).status,401);const page=await get('/');eq(page.status,200);eq(await page.text(),'synthetic');eq(page.headers.get('cache-control'),'no-store');eq(page.headers.get('content-security-policy').includes("worker-src 'none'"),true);eq((await get('/index.html')).status,404);eq((await get('/q34-preview.html')).status,403);eq((await get('/sw.js')).status,404);eq((await get('/Code.gs')).status,404);eq((await get('/api/health')).status,200);eq((await post({action:'login',login:'demo-tm',pin:'0000'},{origin:'https://other.invalid'})).status,403);eq((await post({action:'login',login:'demo-tm',pin:'0000'},{'content-type':'text/plain'})).status,403);eq((await post({action:'login',login:'real-person',pin:'0000'})).status,401);eq((await post({action:'login',login:'demo-tm',pin:'1111'})).status,401);eq((await post({action:'login',login:'demo-tm',pin:'0000',role:'admin'})).status,400);
 for(const [login,role] of Object.entries(roles)){const r=await post({action:'login',login,pin:'0000'}),v=await r.json();eq(r.status,200);eq(v.role,role);eq(v.synthetic,true);eq(/^[a-f0-9]{64}$/.test(v.token),true);const s=await post({action:'session',token:v.token});eq(s.status,200);eq((await s.json()).role,role);eq((await post({action:'session',token:v.token,role:'ТМ'})).status,400);eq((await post({action:'logout',token:v.token})).status,200);eq((await post({action:'session',token:v.token})).status,401)}
 for(const [login,role] of Object.entries(roles)){
  const s=await (await post({action:'login',login,pin:'0000'})).json(),q=selection=>post({action:'reconciliation',token:s.token,selection});
  const response=await q('all'),allowed=['РТТ','УТТ'].includes(role);eq(response.status,allowed?200:403);
  if(allowed){const v=(await response.json()).report;eq(v.filters.map(x=>x.code),role==='РТТ'?['all','001']:['all','002','003']);eq(v.payrollConfirmed,false);eq(v.series.sim1c[1].value,null);eq((await q(role==='РТТ'?'002':'001')).status,403);eq((await q(role==='РТТ'?'001':'003')).status,200);}
  eq((await post({action:'reconciliation',token:s.token,selection:'all',role:'РТТ'})).status,400);
  await post({action:'logout',token:s.token});eq((await q('all')).status,401);
 }
 for(const [login,role] of Object.entries(roles)){
  const s=await (await post({action:'login',login,pin:'0000'})).json();
  eq((await post({action:'access_read',token:s.token})).status,role==='ТМ'?200:403);
  eq((await post({action:'access_prepare',token:s.token,input:{action:'revoke',target:'fixture-sp'}})).status,role==='ТМ'?200:403);
  await post({action:'logout',token:s.token});eq((await post({action:'access_read',token:s.token})).status,401);
 }
 for(const [login,role] of Object.entries(roles)){
  const s=await (await post({action:'login',login,pin:'0000'})).json(),q=(selection,metric='phones')=>post({action:'month',token:s.token,selection,metric});
  const response=await q(null);eq(response.status,role==='ТМ'?200:403);
  if(role==='ТМ'){const v=(await response.json()).report;eq(v.rows.map(z=>z.code),['201','202','203']);eq(v.rows.map(z=>z.metric.observedSubtotal),[0,-1,null]);eq(v.territoryTotal.fact,null);eq((await q('001')).status,403);eq((await q('201','sim')).status,200);eq((await q(null,'other')).status,403)}
  if(role==='ТМ'){
   for(const [j,id] of ['phones','acc','serv','sim','ins'].entries()){
    for(const [i,code] of ['201','202','203'].entries()){
     const selected=await q(code,id);
     eq(selected.status,200);
     const result=(await selected.json()).report;
     eq(result.rows.map(row=>row.code),[code]);
     eq(result.selectedTotal.monthly,[0,100*(j+1),null][i]);
     eq(result.selectedTotal.observedSubtotal,[0,-(j+1),null][i]);
     eq(result.territoryTotal.planStates.conflict,1);
     eq(result.selectedTotal.forecast,null);
     eq(/fixture-main|fixture-mapping|fixture-1|SIM Исключение|planPrimary|planGoals/.test(JSON.stringify(result)),false);
    }
   }
   for(const key of ['mapping','sales','scope','role','packet','plan','actor']){
    eq((await post({action:'month',token:s.token,selection:null,metric:'phones',[key]:{}})).status,400);
   }
  }
  await post({action:'logout',token:s.token});eq((await q(null)).status,401);
 }
 for(const [login,role] of Object.entries(roles)){
  const s=await (await post({action:'login',login,pin:'0000'})).json(),q=(tab,selection=null)=>post({action:'selected',token:s.token,tab,selection});
  for(const tab of ['sales','sim']){const r=await q(tab);eq(r.status,role==='ТМ'?200:403);if(role==='ТМ'){const v=(await r.json()).report;eq(v.actions,{text:false,xlsx:false});eq(v.payrollConfirmed,false);eq(v.filters.map(x=>x.code),['301','302']);eq((await q(tab,'001')).status,403);eq((await q(tab,'302')).status,200)}}
  const summary=await q('summary');eq(summary.status,role==='ТМ'?200:403);
  if(role==='ТМ'){const v=(await summary.json()).report;eq(v.tables[0].rows.length,15);eq(v.filters.map(x=>x.code),['401','402']);eq(v.actions,{text:false,xlsx:false});eq((await q('summary','301')).status,403);eq((await q('summary','402')).status,200);}
  eq((await post({action:'selected',token:s.token,tab:'sales',selection:null,role:'ТМ'})).status,400);
  await post({action:'logout',token:s.token});eq((await q('sales')).status,401);eq((await q('summary')).status,401);
 }
 // The exit receipt can only dispose of its own draft and session.
 const signIn=async()=>await (await post({action:'login',login:'demo-tm',pin:'0000'})).json();
 const one=await signIn(),other=await signIn();
 eq(one.retirement!==other.retirement,true);
 const inputForExit={action:'issue',target:'fixture-sp',until:now+86400000,sections:['dayres'],shopKeys:['fixture-a']};
 const prepareExit=async token=>(await (await post({action:'access_prepare',token,input:inputForExit})).json()).data;
 const abandoned=await prepareExit(one.token);
 eq(abandoned.status,'confirmation_required');
 for(const retirement of [null,one.token,'',{},one.retirement+'0']){
   eq((await post({action:'logout',retirement})).status,400);
 }
 eq((await post({action:'logout',retirement:one.retirement,token:other.token})).status,400);
 eq((await post({action:'session',token:one.token})).status,200);
 for(const token of [one.retirement,other.retirement]){
   eq((await post({action:'access_prepare',token,input:inputForExit})).status,401);
   eq((await post({action:'access_commit',token,confirmation:abandoned.confirmation,confirm:true})).status,401);
 }
 for(const retirement of [one.retirement,one.retirement,'0'.repeat(48)]){
   const response=await post({action:'logout',retirement});
   eq(response.status,200);eq(await response.json(),{ok:true,synthetic:true});
   eq((await post({action:'session',token:other.token})).status,200);
 }
 eq((await post({action:'session',token:one.token})).status,401);
 eq((await post({action:'access_commit',token:one.token,confirmation:abandoned.confirmation,confirm:true})).status,401);
 eq((await (await post({action:'access_read',token:other.token})).json()).data.revision,0);
 eq((await post({action:'logout',token:other.token})).status,200);
 const tm=await (await post({action:'login',login:'demo-tm',pin:'0000'})).json(),tm2=await (await post({action:'login',login:'demo-tm',pin:'0000'})).json();
 const call=async(action,extra={},token=tm.token)=>{const r=await post({action,token,...extra});eq(r.status,200);return (await r.json()).data;};
 eq((await call('access_read')).revision,0);
 eq((await call('access_read',{},tm2.token)).revision,0);
 const snapshotDraft=await call('access_prepare',{input:inputForExit},tm2.token);
 eq(snapshotDraft.summary.revision,0);
 const draft=await call('access_prepare',{input:{action:'issue',target:'fixture-sp',until:now+86400000,sections:['dayres'],shopKeys:['fixture-a']}});
 eq(draft.status,'confirmation_required');eq((await call('access_read')).revision,0);
 eq((await call('access_commit',{confirmation:draft.confirmation,confirm:true},tm2.token)).status,'confirmation_required');
 eq((await call('access_commit',{confirmation:draft.confirmation,confirm:false})).status,'confirmation_required');
 eq((await call('access_commit',{confirmation:draft.confirmation,confirm:true})).status,'verified');eq((await call('access_read')).revision,1);
 eq((await call('access_commit',{confirmation:draft.confirmation,confirm:true})).status,'confirmation_required');
 const replay=()=>call('access_commit',{confirmation:snapshotDraft.confirmation,confirm:true},tm2.token);
 eq(await replay(),{status:'conflict'});
 eq(await replay(),{status:'confirmation_required'});
 for(const input of [inputForExit,{action:'revoke',target:'fixture-sp'}]){
   eq(await call('access_prepare',{input},tm2.token),{status:'conflict'});
   eq((await post({action:'access_prepare',token:tm2.token,input,revision:1})).status,400);
 }
 eq((await call('access_read',{},tm2.token)).revision,1);
 eq(await replay(),{status:'confirmation_required'});
 const otherRevoke=await call('access_prepare',{input:{action:'revoke',target:'fixture-sp'}},tm2.token);
 eq(otherRevoke.summary.revision,1);
 eq((await call('access_cancel',{},tm2.token)).status,'cancelled');
 eq((await call('access_commit',{confirmation:otherRevoke.confirmation,confirm:true},tm2.token)).status,'confirmation_required');
 const cancelled=await call('access_prepare',{input:{action:'revoke',target:'fixture-sp'}});eq((await call('access_cancel')).status,'cancelled');eq((await call('access_commit',{confirmation:cancelled.confirmation,confirm:true})).status,'confirmation_required');eq((await call('access_read')).revision,1);
 const revoke=await call('access_prepare',{input:{action:'revoke',target:'fixture-sp'}});
 eq((await call('access_commit',{confirmation:revoke.confirmation,confirm:true})).status,'verified');eq((await call('access_read')).grant.revoked,true);
 await post({action:'logout',token:tm.token});await post({action:'logout',token:tm2.token});
 const a=await (await post({action:'login',login:'demo-sp',pin:'0000'})).json();now+=1800001;eq((await post({action:'session',token:a.token})).status,401);eq((await post({action:'write',token:'fake'})).status,400);console.log('PASS '+checks+' native HTTP staging checks, 6 synthetic roles');
 }finally{if(app)await app.close();await fs.rm(root,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});

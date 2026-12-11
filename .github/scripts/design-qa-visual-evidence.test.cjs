'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {createEvidence,validate,sizes,presets}=require('./design-qa-visual-evidence.cjs');
(async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'visual-evidence-'));
 let passed=0;
 const git=(...args)=>cp.execFileSync('git',args,{cwd:root,stdio:'ignore'});
 const source=path.join(root,'tracked');await fs.writeFile(source,'source');git('init','-q');git('add','tracked');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture');
 try{
  const output=path.join(root,'out');await fs.mkdir(output);
  const e=createEvidence(root,output,'manager','dark',{version:()=> 'fixture'});
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL5sAAAAASUVORK5CYII=','base64');
  const page={screenshot:async({path:p})=>{await fs.writeFile(p,png);return png;}};
  for(const [w,h] of sizes)for(const pre of presets){const s=e.start(['manager','dark',w,h,pre].join('-'));s.routes=['main','point','bonus','vmr','analytics'];for(const route of ['login',...s.routes,'analytics-risk'])await e.capture(page,s,route);s.completed=[...s.routes];s.passed=true;}
  const check=(name,fn)=>{fn();passed++;console.log('PASS',name);};
  assert.deepEqual(await e.finish(),[]);passed++;console.log('PASS complete 20-session capture');
  const manifest=JSON.parse(await fs.readFile(path.join(output,'visual-manifest.json'),'utf8'));
  const mutate=(name,fn)=>check(name,()=>{const m=structuredClone(manifest);fn(m);assert.ok(validate(m).length);});
  check('140 captures',()=>assert.equal(manifest.sessions.flatMap(s=>s.captures).length,140));
  mutate('wrong source',m=>m.source='bad');mutate('missing environment',m=>delete m.environment);mutate('missing session',m=>m.sessions.pop());mutate('duplicate session',m=>m.sessions.push(m.sessions[0]));mutate('failed session',m=>m.sessions[0].passed=false);mutate('missing route assertion',m=>m.sessions[0].completed.pop());mutate('duplicate route',m=>m.sessions[0].routes.push('main'));mutate('missing risk capture',m=>m.sessions[0].captures.pop());mutate('unexpected screenshot',m=>m.sessions[0].captures.push(m.sessions[0].captures[0]));mutate('incorrect name',m=>m.sessions[0].captures[0].file='../escape.png');mutate('incorrect hash',m=>m.sessions[0].captures[0].sha256='bad');
  const first=path.join(output,manifest.sessions[0].captures[0].file);
  await fs.writeFile(first,'corrupt');assert.ok((await e.finish()).some(x=>x.startsWith('capture hash mismatch')));passed++;console.log('PASS corrupted capture rejected');await fs.writeFile(first,png);
  const extra=path.join(output,'extra.png');await fs.writeFile(extra,png);assert.ok((await e.finish()).includes('unexpected or missing PNG files'));passed++;console.log('PASS extra PNG rejected');await fs.unlink(extra);
  await fs.unlink(first);assert.ok((await e.finish()).some(x=>x.startsWith('cannot read')));passed++;console.log('PASS missing PNG rejected');await fs.writeFile(first,png);
  await fs.writeFile(source,'changed');assert.ok((await e.finish()).includes('tracked source changed during capture'));passed++;console.log('PASS changed source rejected');
  assert.throws(()=>createEvidence(root,output,'manager','dark',{version:()=> 'fixture'}),/dirty/);passed++;console.log('PASS dirty source rejected');
  console.log('TOTAL',passed);
 }finally{await fs.rm(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});

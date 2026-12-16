'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const sizes=[[320,900],[390,900],[568,320],[900,900],[1440,900]],presets=['classic','pixel','style','comic'];
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function required(session,role){return ['login',...session.routes,...(role!=='seller'&&session.routes.includes('analytics')?['analytics-risk']:[])].sort();}
function validate(manifest){
 const errors=[],check=(ok,msg)=>{if(!ok)errors.push(msg);};
 const {role,scheme,sessions,source,environment}=manifest;
 check(manifest.schema===1&&/^[a-f0-9]{40}$/.test(source),'invalid source/schema');
 check(['seller','manager','tm'].includes(role)&&['light','dark'].includes(scheme),'invalid role/scheme');
 check(environment&&['browser','playwright','platform','arch','node'].every(k=>typeof environment[k]==='string'&&environment[k]),'missing environment');
 const expected=sizes.flatMap(([w,h])=>presets.map(pre=>[role,scheme,w,h,pre].join('-'))).sort();
 check(JSON.stringify(sessions.map(s=>s.name).sort())===JSON.stringify(expected),'missing or duplicate sessions');
 for(const s of sessions){
  check(s.passed&&s.routes.length>=5&&new Set(s.routes).size===s.routes.length&&s.routes.every(r=>/^[a-z0-9-]+$/.test(r)),s.name+': failed session or invalid route inventory');
  check(JSON.stringify([...s.completed].sort())===JSON.stringify([...s.routes].sort()),s.name+': incomplete route assertions');
  check(JSON.stringify(s.captures.map(c=>c.route).sort())===JSON.stringify(required(s,role)),s.name+': missing or extra screenshots');
  for(const c of s.captures)check(c.file===s.name+'-'+c.route+'.png'&&/^[a-f0-9]{64}$/.test(c.sha256)&&Number.isSafeInteger(c.bytes)&&c.bytes>0,s.name+': invalid capture metadata');
 }
 return errors;
}
function createEvidence(root,output,role,scheme,browser){
 const git=(...args)=>cp.execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim();
 if(git('status','--porcelain','--untracked-files=no'))throw Error('tracked source is dirty');
 const manifest={schema:1,source:git('rev-parse','HEAD'),role,scheme,environment:{browser:browser.version(),playwright:require('playwright/package.json').version,platform:process.platform,arch:process.arch,node:process.version},sessions:[]};
 return {
  start(name){const session={name,routes:[],completed:[],captures:[],passed:false};manifest.sessions.push(session);return session;},
  async capture(page,session,route){const file=session.name+'-'+route+'.png';if(!/^[a-z0-9-]+\.png$/.test(file))throw Error('invalid capture name');const png=await page.screenshot({path:path.join(output,file)});session.captures.push({route,file,bytes:png.length,sha256:hash(png)});},
  async finish(){
   const errors=validate(manifest),files=(await fs.readdir(output)).filter(f=>f.endsWith('.png')).sort(),expected=manifest.sessions.flatMap(s=>s.captures.map(c=>c.file)).sort();
   if(git('rev-parse','HEAD')!==manifest.source||git('status','--porcelain','--untracked-files=no'))errors.push('tracked source changed during capture');
   if(JSON.stringify(files)!==JSON.stringify(expected))errors.push('unexpected or missing PNG files');
   for(const c of manifest.sessions.flatMap(s=>s.captures)){try{const bytes=await fs.readFile(path.join(output,c.file));if(bytes.length!==c.bytes||hash(bytes)!==c.sha256)errors.push('capture hash mismatch: '+c.file);}catch(e){errors.push('cannot read '+c.file);}}
   await fs.writeFile(path.join(output,'visual-manifest.json'),JSON.stringify({...manifest,errors},null,2));
   return errors;
  }
 };
}
module.exports={createEvidence,validate,sizes,presets};

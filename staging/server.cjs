'use strict';
// Closed loopback-only staging harness. Never reads production config, sheets, or API.
const http=require('node:http'), fs=require('node:fs/promises'), path=require('node:path'), crypto=require('node:crypto');
const Reconciliation=require('./reconciliation.cjs'),Access=require('./access.cjs'),Month=require('./month.cjs'),Selected=require('./selected.cjs'),Summary=require('./summary.cjs');
const roles=Object.freeze({'demo-sp':'СП','demo-ptt':'ПТТ','demo-rtt':'РТТ','demo-utt':'УТТ','demo-tm':'ТМ','demo-new':'НОВИЧОК'});
const files=new Set(['staging/console.html','staging/console.js','staging/console.css','q34-preview.html','q34-preview.css','day-sheet-calculator.js','q34-client-contract.js','q34-client-reports.js','q34-client-personal.js','q34-client-operational.js','q34-client-rating.js','q34-client-write.js','q34-client-session.js','q34-client-navigation.js','q34-client-report-reader.js','q34-client-rut.js','q34-client-receipts.js','q34-client-news.js','q34-client-notification.js','q34-client-coordinator.js','q34-preview-rut-fixture.js','q34-preview-charts.js','q34-preview-export.js','q34-preview-report-export.js','q34-preview.js','icons/apple-touch-icon.png']);
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png'};
const policy="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; worker-src 'none'; frame-ancestors 'none'";
function create({root=path.join(__dirname,'..'),password,now=Date.now,accessDirectory,monthFixture='three'}={}){
 if(!['three','eleven'].includes(monthFixture))throw Error('invalid synthetic territory');
 const readMonth=monthFixture==='eleven'?Month.readEleven:Month.read;
 if(typeof password!=='string'||password.length<32||password.length>256||/[\r\n]/.test(password)||typeof now!=='function')throw Error('Explicit private staging gate password (32+ characters) required');
 const expected=crypto.createHash('sha256').update('staging:'+password).digest(), sessions=new Map();
 const access=Access.create({now,directory:accessDirectory,nonce:()=>crypto.randomBytes(16).toString('hex')});
 const auth=req=>{const h=req.headers.authorization;if(typeof h!=='string'||!h.startsWith('Basic '))return false;return crypto.timingSafeEqual(expected,crypto.createHash('sha256').update(Buffer.from(h.slice(6),'base64')).digest())};
 const json=(res,status,value)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))};
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',policy);
  try{
   const address=server.address(),host='127.0.0.1:'+address.port,origin='http://'+host;
   if(req.socket.remoteAddress!=='127.0.0.1'||req.headers.host!==host)return json(res,403,{error:'loopback_only'});
   if(!auth(req)){res.setHeader('WWW-Authenticate','Basic realm="SUPER PRO staging", charset="UTF-8"');return json(res,401,{error:'gate_required'})}
   if(req.url==='/api/staging'&&req.method==='POST'){
    if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return json(res,403,{error:'same_origin_json_required'});
    let body='';for await(const chunk of req){body+=chunk.toString();if(Buffer.byteLength(body)>8192)return json(res,413,{error:'body_limit'})}
    let p;try{p=JSON.parse(body)}catch{return json(res,400,{error:'invalid_json'})}
    if(!p||Object.getPrototypeOf(p)!==Object.prototype)return json(res,400,{error:'invalid_request'});
    const keys=(...k)=>Object.keys(p).length===k.length&&k.every(x=>Object.hasOwn(p,x));
    const stamp=now();for(const [token,s] of sessions)if(s.expires<=stamp){access.dispose(token);sessions.delete(token);}
    if(p.action==='login'&&keys('action','login','pin')){
     if(typeof p.login!=='string'||!Object.hasOwn(roles,p.login)||p.pin!=='0000')return json(res,401,{error:'bad_test_credentials'});
     if(sessions.size>=64)return json(res,429,{error:'session_limit'});
     const token=crypto.randomBytes(32).toString('hex'),role=roles[p.login],expires=stamp+1800000;const retirement=crypto.randomBytes(24).toString('hex');
     sessions.set(token,{role,expires,retirement});
     return json(res,200,{ok:true,synthetic:true,role,expires,token,retirement});
    }
    // Idempotent logout-only receipt. It cannot authenticate a read or a write.
    if(p.action==='logout'&&keys('action','retirement')){
     if(typeof p.retirement!=='string'||!/^[a-f0-9]{48}$/.test(p.retirement))return json(res,400,{error:'invalid_request'});
     for(const [key,session] of sessions)if(session.retirement===p.retirement){
      access.dispose(key);sessions.delete(key);break;
     }
     return json(res,200,{ok:true,synthetic:true});
    }
    if(['session','logout'].includes(p.action)&&keys('action','token')){
     const s=typeof p.token==='string'?sessions.get(p.token):null;if(!s)return json(res,401,{error:'invalid_session'});
     if(p.action==='logout'){access.dispose(p.token);sessions.delete(p.token);return json(res,200,{ok:true,synthetic:true})}
     return json(res,200,{ok:true,synthetic:true,role:s.role,expires:s.expires});
    }
    if(p.action==='reconciliation'&&keys('action','token','selection')){
     const s=typeof p.token==='string'?sessions.get(p.token):null;
     const live=()=>!!s&&sessions.get(p.token)===s&&s.expires>now();
     if(!live())return json(res,401,{error:'invalid_session'});
     if(!Reconciliation.permitted(s.role))return json(res,403,{error:'forbidden'});
     try{const report=await Reconciliation.read(s.role,p.selection,live);
      if(!live())return json(res,401,{error:'invalid_session'});
      return json(res,200,{ok:true,synthetic:true,report});
     }catch{return json(res,live()?403:401,{error:live()?'forbidden':'invalid_session'})}
    }
    if((p.action==='access_read'&&keys('action','token'))||(p.action==='access_prepare'&&keys('action','token','input'))||(p.action==='access_commit'&&keys('action','token','confirmation','confirm'))||(p.action==='access_cancel'&&keys('action','token'))){
     const s=typeof p.token==='string'?sessions.get(p.token):null,live=()=>!!s&&sessions.get(p.token)===s&&s.expires>now();
     if(!live())return json(res,401,{error:'invalid_session'});
     if(!Access.permitted(s.role))return json(res,403,{error:'forbidden'});
     try{
      const data=p.action==='access_read'?await access.read(s.role,live):p.action==='access_prepare'?await access.prepare(p.token,s.role,p.input,live,s.accessRevision):p.action==='access_cancel'?access.cancel(p.token):await access.commit(p.token,s.role,p.confirmation,p.confirm,live);
      if(!live())return json(res,401,{error:'invalid_session'});
      if(p.action==='access_read'||(p.action==='access_commit'&&data.status==='verified')){
       s.accessRevision=data.revision;
      }
      return json(res,200,{ok:true,synthetic:true,data});
     }catch{return json(res,live()?403:401,{error:live()?'forbidden':'invalid_session'})}
    }
    if(p.action==='month'&&keys('action','token','selection','metric')){
     const s=typeof p.token==='string'?sessions.get(p.token):null,live=()=>!!s&&sessions.get(p.token)===s&&s.expires>now();
     if(!live())return json(res,401,{error:'invalid_session'});
     if(!Month.permitted(s.role))return json(res,403,{error:'forbidden'});
     try{const report=await readMonth(s.role,p.selection,p.metric,live);if(!live())return json(res,401,{error:'invalid_session'});return json(res,200,{ok:true,synthetic:true,report})}
     catch{return json(res,live()?403:401,{error:live()?'forbidden':'invalid_session'})}
    }
    if(p.action==='selected'&&keys('action','token','tab','selection')){
     const s=typeof p.token==='string'?sessions.get(p.token):null,live=()=>!!s&&sessions.get(p.token)===s&&s.expires>now();
     if(!live())return json(res,401,{error:'invalid_session'});
     if(!Selected.permitted(s.role))return json(res,403,{error:'forbidden'});
     try{const report=p.tab==='summary'?await Summary.read(s.role,p.selection,live):await Selected.read(s.role,p.tab,p.selection,live);if(!live())return json(res,401,{error:'invalid_session'});return json(res,200,{ok:true,synthetic:true,report})}
     catch{return json(res,live()?403:401,{error:live()?'forbidden':'invalid_session'})}
    }
    return json(res,400,{error:'unsupported_test_action'});
   }
   if(req.method!=='GET')return json(res,405,{error:'method'});
   if(req.url==='/api/health')return json(res,200,{ok:true,environment:'isolated-local',source:'synthetic-only',productionReady:false});
   const u=new URL(req.url,origin);if(u.origin!==origin)return json(res,403,{error:'origin'});
   const name=u.pathname==='/'?'staging/console.html':u.pathname.slice(1);
   if(!files.has(name))return json(res,404,{error:'not_allowlisted'});
   const base=await fs.realpath(root),target=await fs.realpath(path.join(base,name));if(target!==path.join(base,name)||!target.startsWith(base+path.sep))return json(res,403,{error:'path'});
   const data=await fs.readFile(target);res.writeHead(200,{'content-type':types[path.extname(name)]||'application/octet-stream'});res.end(data);
  }catch{if(!res.headersSent)json(res,404,{error:'unavailable'});else res.end()}
 });
 server.requestTimeout=10000;server.headersTimeout=5000;
 return Object.freeze({server,listen:(port=0)=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{server.removeListener('error',reject);resolve('http://127.0.0.1:'+server.address().port)})}),close:()=>new Promise(resolve=>{for(const t of sessions.keys())access.dispose(t);sessions.clear();server.close(()=>{access.close();resolve()})})});
}
if(require.main===module){const app=create({password:process.env.STAGING_GATE_PASSWORD,accessDirectory:process.env.STAGING_ACCESS_DIRECTORY,monthFixture:process.env.STAGING_MONTH_FIXTURE});app.listen(8765).then(url=>console.log('Closed local staging: '+url)).catch(()=>{console.error('Staging failed to start');process.exitCode=1})}
module.exports={create,roles};

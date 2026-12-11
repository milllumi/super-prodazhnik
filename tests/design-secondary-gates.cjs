const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),avatars=fs.readFileSync(path.join(__dirname,'../profile-avatars.js'),'utf8');
const range=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i,a);return s.slice(i,j)};
const one=(s,r)=>{const m=s.match(r);assert.ok(m,String(r));return m[0]};
const visibility=one(html,/^const receiptDashVisible = .*$/m);
const makeReceipt=new Function('ROLE','DATA',visibility+'\nreturn receiptDashVisible()');
const makeAvatar=new Function('DATA','store','document','DEMO',range(avatars,' function credentials(){',' function reset(){')+'\nreturn credentials()');
const makeSession=new Function('state','store','WRAP','$', 'with(state){'+range(html,'function tmControlSession(tab){','function tmControlReset(){')+'\nreturn tmControlSession}');
const roles=['СП','ПТТ','НОВИЧОК','РТТ','УТТ','ТМ'];let count=0;
for(const roleTitle of roles)for(const ROLE of ['seller','manager'])for(const canLinks of [false,true])for(const hidden of [false,true])for(const demo of [false,true]){
 const DATA={name:'Демо',role:ROLE,roleTitle,canLinks},data=new Map([['token','synthetic'],['login','fixture'],['demoName','fixture']]),store={get:k=>data.get(k)},WRAP={dataset:{tab:'links'}},state={ROLE,DATA,DEMO:demo,TM_CONTROL_EPOCH:0},host={hidden};
 assert.equal(makeReceipt(ROLE,DATA),ROLE==='manager'&&['ТМ','РТТ','УТТ'].includes(roleTitle));
 const a=makeAvatar(DATA,store,{querySelector:()=>host},demo);
 assert.equal(!!a,!hidden);
 if(a){assert.equal(a.tm,ROLE==='manager'&&roleTitle==='ТМ');assert.equal(a.demo,demo);}
 const session=makeSession(state,store,WRAP,()=>host)('links');
 const allowed=ROLE==='manager'&&roleTitle==='ТМ'&&canLinks&&!hidden;
 assert.equal(!!session,allowed);
 if(session){
  assert.equal(session.valid(),true);
  WRAP.dataset.tab='auth';assert.equal(session.valid(),false);assert.equal(session.current(),true);
  WRAP.dataset.tab='links';data.set('token','changed');assert.equal(session.valid(),false);data.set('token','synthetic');
  state.TM_CONTROL_EPOCH++;assert.equal(session.valid(),false);
 }
 count++;
}
assert.equal(count,96);
for(const marker of ['id="btnNews"','id="btnBell"','id="btnTasks"','id="avatarOpen"','id="m-links"','id="m-tmbonus"','id="m-bonus"','data-dlv="rate"','data-attach-subpage="analytics"'])assert.ok(html.includes(marker),marker);
assert.ok(avatars.includes('data-av-target'),'avatar administration target exists');
console.log('PASS 96 secondary-surface gate combinations, session invalidation and actual entry markers');

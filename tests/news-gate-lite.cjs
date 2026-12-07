const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const code=fs.readFileSync(path.resolve(process.argv[2]||path.join(__dirname,'..'),'Code.gs'),'utf8');
const range=(a,b)=>{const x=code.indexOf(a),y=code.indexOf(b,x);assert.ok(x>=0&&y>x);return code.slice(x,y)};
const now=Date.now(), dt=new Date(now), f=n=>String(n).padStart(2,'0');
const recent=[f(dt.getDate()),f(dt.getMonth()+1),dt.getFullYear()].join('.')+' 06:00';
const rows=Array.from({length:160},(_,i)=>['n'+i,i>110?recent:'01.01.2010','Автора','ТМ','Заголовок '+i,'а'.repeat(250),i%7===0?'на модерации':'опубликовано','',i%5===0?'[{"id":"f"}]':'']);
const reads=Object.fromEntries(rows.map((r,i)=>[r[0],Array.from({length:12},(_,j)=>({k:j===0&&i%3===0?'сотрудник':j===1&&i%4===0?'руководитель':'x'+j,n:'Сотрудник '+j,r:'СП',t:'01.01.2000'}))]));
let actor={key:'руководитель',roleTitle:'ТМ'};
const c=vm.createContext({NEWS_MUST_DAYS_:14,ST_PUB:'опубликовано',ss_:()=>{},sessionUser_:()=>actor,newsBase_:()=>rows,newsReads_:()=>reads,short_:x=>x,norm_:x=>String(x).toLowerCase().trim()});
vm.runInContext(range('function newsDate_(', '/* Скорость новостей:')+range('function newsGateView_(', 'function newsRead_('),c);
const get=q=>JSON.parse(JSON.stringify(c.newsList_(q)));
for(const roleTitle of ['ТМ','СП']){
 actor={key:roleTitle==='ТМ'?'руководитель':'сотрудник',roleTitle};
 const full=get({}), slim=get({gateOnly:true});
 assert.deepEqual(slim.items,full.items.filter(x=>x.must&&!x.read).map(x=>{delete x.readers;return x}));
 assert.deepEqual(slim.published,full.items.filter(x=>x.status==='опубликовано').map(x=>x.id));
 assert.equal(slim.pending,full.canModerate&&full.items.some(x=>x.status==='на модерации'));
 assert.ok(JSON.stringify(slim).length<JSON.stringify(full).length/2);
}
actor=null;assert.deepEqual(get({gateOnly:true}),{error:'auth'});
console.log('PASS compact startup news matches every mandatory item, ordering, attachments, badge, authenticated audience and visible cutoff; full archive is not sent to startup');

const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');let n=0;
const rows=['event_json'];let enabled=true,configured=true,publisher=true,failedLock=false;
const users=['ТМ','РТТ','УТТ','ПТТ','СП','НОВИЧОК'].map(role=>({roleTitle:role,key:role,manager:['ТМ','РТТ','УТТ'].includes(role)}));
users.push({roleTitle:'ТМ',key:'other-tm',manager:true});
let maxRows=3,grows=0;const sheet={getLastRow:()=>rows.length,getMaxRows:()=>maxRows,insertRowsAfter:(r,n)=>{assert.equal(r,maxRows);assert(n>0);maxRows+=n;grows++},getRange:(r,c,n=1)=>({getDisplayValue:()=>rows[r-1],getValues:()=>rows.slice(r-1,r-1+n).map(x=>[x]),setValue:x=>{assert.equal(r,rows.length+1);rows.push(x)}})};
const c={console,ContentService:{MimeType:{JSON:'json'},createTextOutput:t=>({setMimeType:()=>({text:t})})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='reference:enabled'?(enabled?'1':'0'):k==='reference:book-id'&&configured?'approved-test-book':k==='reference:publisher-key'&&publisher?'ТМ':null})},LockService:{getScriptLock:()=>({tryLock:()=>!failedLock,releaseLock:()=>{}})},SpreadsheetApp:{openById:id=>{assert.equal(id,'approved-test-book');return {getSheetByName:n=>n==='ReferenceEvents'?sheet:null}},flush:()=>{}},CacheService:{getScriptCache:()=>({get:k=>k.startsWith('t:')&&users.some(u=>u.key===k.slice(2))?JSON.stringify({key:k.slice(2)}):null})}};
vm.createContext(c);const base=fs.readFileSync(__dirname+'/../Code.gs','utf8'),mod=fs.readFileSync(__dirname+'/../Reference.gs','utf8');const schema=fs.readFileSync(__dirname+'/../ReferenceSchema.gs','utf8');vm.runInContext(base+'\n'+schema+'\n'+mod,c);
c.ss_=()=>({});c.readAccessRaw_=()=>users;c.pinResetState_=()=>null;
function call(token,action='reference_list',fields={}){return JSON.parse(c.doPost({postData:{contents:JSON.stringify({token,action,...fields})}}).text)}
function eq(a,b){assert.deepEqual(a,b);n++}
const write=(revision,command,fields,opId='op'+(n+1),token='ТМ')=>call(token,'reference_write',{revision,command,opId,...fields});
eq(call('invalid').error,'auth');eq(call('ТМ').items,[]);eq(call('ТМ').canManage,true);eq(rows.length,1);
for(const role of ['РТТ','УТТ','ПТТ','СП','НОВИЧОК']){eq(call(role).canManage,false);eq(write(0,'category_add',{id:'cat-a',name:'test',role:'ТМ'},'x',role).error,'forbidden')}
eq(call('other-tm').canManage,false);eq(write(0,'category_add',{id:'cat-a',name:'other'},'other','other-tm').error,'forbidden');publisher=false;eq(call('ТМ').error,'reference_unavailable');eq(write(0,'category_add',{id:'cat-a',name:'unconfigured'}).error,'forbidden');publisher=true;
eq(rows.length,1);enabled=false;eq(call('ТМ').error,'reference_unavailable');enabled=true;configured=false;eq(call('ТМ').error,'reference_unavailable');configured=true;
let r=write(0,'category_add',{id:'cat-a',name:'Финансы'},'create1');eq(r.ok,true);eq(r.revision,1);eq(r.categories.at(-1),['cat-a','Финансы','▤']);eq(write(0,'category_add',{id:'cat-a',name:'Финансы'},'create1').revision,1);eq(rows.length,2);
eq(write(0,'category_add',{id:'cat-a',name:'Иное'},'create1').error,'operation_conflict');eq(write(0,'category_rename',{id:'cat-a',name:'Финансовые сервисы'}).error,'revision_conflict');
const m={id:'article1',cat:'cat-a',type:'article',title:'=SUM(A1)',summary:'Демо',body:'<script>alert(1)</script>',keywords:'рассрочка, кредит',status:'draft',link:''};
r=write(1,'material_save',m,'draft1');eq(r.revision,2);eq(r.items[0].status,'draft');eq(call('ПТТ').items,[]);eq(call('other-tm').items,[]);eq(rows[2][0],'{');eq(write(2,'category_delete',{id:'cat-a'}).error,'category_not_empty');
r=write(2,'material_status',{id:'article1',status:'published'},'pub1');eq(r.revision,3);eq(call('ПТТ').items[0].title,'=SUM(A1)');eq(call('РТТ').items[0].id,'article1');
r=write(3,'category_rename',{id:'cat-a',name:'Финансовые сервисы'});eq(r.revision,4);eq(call('СП').items[0].cat,'cat-a');eq(call('СП').categories.at(-1)[1],'Финансовые сервисы');
r=write(4,'material_status',{id:'article1',status:'draft'});eq(r.revision,5);eq(call('УТТ').items,[]);
const v={...m,id:'video1',type:'video',status:'published'};
for(const link of ['', 'javascript:alert(1)','http://drive.google.com/file/d/abcdefghijk/view','https://drive.google.com.evil/file/d/abcdefghijk/view','https://drive.google.com/file/d/abcdefghijk/view?redirect=evil'])eq(write(5,'material_save',{...v,link}).error,'bad_media');
r=write(5,'material_save',{...v,link:'https://drive.google.com/file/d/abcdefghijk/view?usp=sharing'});eq(r.revision,6);eq(call('НОВИЧОК').items[0].link,'https://drive.google.com/file/d/abcdefghijk/preview');
failedLock=true;eq(call('ТМ').error,'busy');failedLock=false;
c.pinResetState_=()=>({pending:true});eq(call('ТМ').error,'auth');c.pinResetState_=()=>null;
users.splice(users.findIndex(x=>x.key==='ПТТ'),1);eq(call('ПТТ').error,'auth');
eq(write(6,'category_rename',{id:'all',name:'Other'}).error,'forbidden');
eq(write(6,'category_add',{id:'cat-b',name:'Финансовые сервисы'}).error,'duplicate_name');
eq(rows.length,7);eq(grows,1);eq(maxRows,253);
console.log(n+' exact-router backend assertions passed');

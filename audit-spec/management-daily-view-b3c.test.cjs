'use strict';
const ui=require('./management-daily-view-b3c.cjs'),{daily}=require('./management-daily-b3a.cjs'),calc=require('../day-sheet-calculator.js'),engine=require('../q34-preview-export.js');
const IDS=['phones','acc','serv','sim','ins'],date=d=>String(d).padStart(2,'0')+'.12.2026',asOf=date(10),rights={png:true,text:true,xlsx:true};
function fixture(role,n){
 const shops=Array.from({length:n},(_,i)=>({name:i===0?'=<script>&"':'Салон '+i,code:'S'+i,brand:'т2'})),weights=Array.from({length:31},(_,i)=>i===30?null:(i+1)/31);
 const scope={period:'2026-12',role,shops,canPlan:true},expected={...scope,canResults:true};
 const snapshot={format:'management-snapshot-audit-v1',period:scope.period,asOf,day:10,role,auditOnly:true,servingReady:false,productionReady:false,payrollConfirmed:false,sourceComplete:false,calendar:{goalsCumulative:weights,conversionDaily:Array(31).fill(1/31)},shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(IDS.map(k=>{const v=[0,-5,20][i]??null,days=Array.from({length:10},(_,j)=>({day:j+1,value:j===0?v:null,observation:j===0&&v!==null?'observed_raw':'unknown',comparison:j===0&&v!==null?'matched':'both_absent'}));return [k,{unit:k==='sim'?'count':'rub',monthly:i===0?0:100,planState:'matched',days,observedDays:v===null?0:1,observedSubtotal:v,fact:null,pct:null,forecast:null,complete:false}]}))}))};
 const inputs={period:scope.period,asOf,day:10,divisor:4,weights,shops:shops.map((shop,i)=>({shop,directions:Object.fromEntries(IDS.map(k=>[k,{monthly:i===0?0:100,base:4,pivot:[0,1,2,3,4,5,6,7,8,9],override:i===1?0:null}]))}))};
 return {scope,expected,snapshot,inputs};
}
function fakeCanvas(){
 const commands=[],canvas={width:0,height:0},ctx={measureText:s=>({width:String(s).length*8}),fillRect:(...a)=>commands.push(['rect',...a]),fillText:(...a)=>commands.push(['text',...a])};
 canvas.getContext=()=>ctx;
 return {doc:{createElement:t=>{if(t!=='canvas')throw Error('element');return canvas;}},canvas,commands};
}
function unzip(bytes){
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),files={};let p=0;
 const decode=a=>{let s='';for(let i=0;i<a.length;){const c=a[i++];if(c<128)s+=String.fromCharCode(c);else if(c<224)s+=String.fromCharCode((c&31)<<6|a[i++]&63);else if(c<240)s+=String.fromCharCode((c&15)<<12|(a[i++]&63)<<6|a[i++]&63);else s+=String.fromCodePoint((c&7)<<18|(a[i++]&63)<<12|(a[i++]&63)<<6|a[i++]&63);}return s;};
 while(p+30<bytes.length&&d.getUint32(p,true)===0x04034b50){const len=d.getUint16(p+26,true),extra=d.getUint16(p+28,true),size=d.getUint32(p+18,true),name=decode(bytes.subarray(p+30,p+30+len)),start=p+30+len+extra;files[name]=decode(bytes.subarray(start,start+size));p=start+size;}
 return files;
}
function run(){
 let n=0,views=0,images=0,books=0,texts=0;const ck=(x,label)=>{if(!x)throw Error('assertion '+(n+1)+': '+label);n++;};
 for(const [role,count] of [['ТМ',11],['РТТ',1],['УТТ',2]]){
 const f=fixture(role,count);
 for(const [mode,d] of [['dayres',1],['dayres',10],['dayplan',1],['dayplan',10],['dayplan',11],['dayplan',31]]){
 const r={mode,date:date(d),asOf},dto=daily(f.snapshot,mode==='dayplan'?f.inputs:null,f.scope,{mode,day:d,selection:null},calc);
 for(const selection of [null,'S0',...(count>1?['S1']:[])])for(const full of [true,false]){
 const key='sim',a=ui.render(dto,f.expected,r,selection,key,full,rights);views++;
 ck(a&&a.actions.join(',')==='png,text,xlsx','actions');ck(a.content.includes('dm-card')&&a.content.includes('dm-scroll')&&a.content.includes('dm-table'),'approved table classes');
 ck(a.content.indexOf('dm-tools')>a.content.indexOf('</table>'),'separate action rail');
 ck(a.content.includes('white-space:nowrap'),'nonwrapping number');ck(a.content.includes('полнота не подтверждена'),'audit warning');
 ck(a.content.includes('&lt;script&gt;&amp;&quot;'),'escaped shop option');ck(!a.content.includes('<script>'),'no markup injection');
 ck(a.content.split('<tbody>')[1].split('</tbody>')[0].includes('&lt;script&gt;&amp;&quot;')===(selection!=='S1'),'selected body');
 ck(a.content.includes('Итого · доступная территория')===(selection!==null),'scope footer');
 ck(a.content.includes('Наблюдения (не факт)')===(mode==='dayres'),'raw label');
 ck(!a.content.includes('data-tone=')&&!a.content.includes('data-grade='),'no unsupported grade');
 ck(a.content.includes('aria-pressed="'+full+'"'),'full state');ck(a.content.includes('SIM · шт.'),'unit');
 ck((a.content.match(/class="dm-group"/g)||[]).length===(full?5:1),'direction columns');
 const denied=ui.render(dto,f.expected,r,selection,key,full,null);
 ck(denied.actions.length===0&&!denied.content.includes('data-daily-export='),'default deny');
 const chosen=ui.render(dto,f.expected,r,selection,key,full,{png:false,text:true,xlsx:false});
 ck(chosen.actions.join(',')==='text'&&!chosen.content.includes('data-daily-export="xlsx"'),'individual rights');
 for(const k of ['png','text','xlsx'])ck(ui.exportFor(dto,f.expected,r,selection,key,full,k,{...rights,[k]:false},engine,null)===null,'denied export');
 const fake=fakeCanvas(),img=ui.exportFor(dto,f.expected,r,selection,key,full,'png',rights,engine,fake.doc);images++;
 ck(img===fake.canvas&&img.width>0&&img.height>0&&img.width*img.height<=16000000,'image geometry');
 ck(fake.commands.every(c=>c.slice(c[0]==='text'?2:1).every(Number.isFinite)),'finite drawing');
 ck(fake.commands.some(c=>c[0]==='text'&&c[1].includes('Аудит данных')),'image audit notice');
 ck(fake.commands.every(c=>c[0]!=='text'||c[2]>=0&&c[2]<img.width&&c[3]>=0&&c[3]<img.height),'text anchor bounds');
 const bytes=ui.exportFor(dto,f.expected,r,selection,key,full,'xlsx',rights,engine,null);books++;
 ck(bytes instanceof Uint8Array,'workbook bytes');const files=unzip(bytes),xml=files['xl/worksheets/sheet1.xml'];
 ck(Object.keys(files).length===5&&!!xml,'zip parts');ck(!xml.includes('<f>')&&!xml.includes('<f '),'no formula injection');
 ck(xml.includes('полнота не подтверждена'),'workbook audit');ck(xml.includes('SIM')&&xml.includes('шт.'),'workbook units');
 const t=ui.exportFor(dto,f.expected,r,selection,key,full,'text',rights,null,null);texts++;
 ck(t.includes('полнота не подтверждена')&&t.includes('Дата: '+r.date),'text context');
 ck(t.includes("'=<script>")=== (selection!=='S1'),'safe text formula');
 ck(t.includes('Итого · доступная территория')===(selection!==null),'text scope');
 }
 ck(ui.render(dto,f.expected,r,'FOREIGN','sim',true,rights)===null,'foreign filter');
 ck(ui.render(dto,{...f.expected,[mode==='dayplan'?'canPlan':'canResults']:false},r,null,'sim',true,rights)===null,'section deny');
 }
 }
 const f=fixture('ТМ',11),r={mode:'dayres',date:date(1),asOf},dto=daily(f.snapshot,null,f.scope,{mode:'dayres',day:1,selection:null},calc);
 const xml=unzip(ui.exportFor(dto,f.expected,r,null,'phones',false,'xlsx',rights,engine,null))['xl/worksheets/sheet1.xml'];
 ck(xml.includes('<c r="D9"><v>0</v></c>')&&xml.includes('<c r="D10"><v>-5</v></c>'),'typed zero and negative');
 ck(!xml.includes('<c r="D12"'),'null is empty');
 const html=ui.render(dto,f.expected,r,null,'phones',true,rights).content;ck(html.includes('colspan="3"'),'result triple column');
 ck(ui.render({...dto,sourceComplete:true},f.expected,r,null,'phones',true,rights)===null,'forged readiness');
 return {assertions:n,views,images,books,texts};
}
module.exports={run};
if(require.main===module)console.log(run());

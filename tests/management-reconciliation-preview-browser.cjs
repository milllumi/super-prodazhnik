'use strict';
// Local-only native browser regression, synthetic fixtures, no production routes.
const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises'),{chromium}=require('playwright');
const {reconcile}=require('../audit-spec/management-reconciliation-refs-c2a.cjs');
const adapter=require('../audit-spec/management-reconciliation-combined-export-c2c.cjs');
const root=path.resolve(__dirname,'..'),names=['management-reconciliation-client-c2c','management-reconciliation-export-c2c','management-reconciliation-chart-c2c','management-reconciliation-combined-export-c2c','management-reconciliation-view-c2c','management-reconciliation-host-c2c','management-reconciliation-delivery-c2c'];
 function fixture(role,canPlan,cutoff,mode,seed,actions={chart:true,card:true,text:true,xlsx:true}){
  const own=Array.from({length:role==="TM"?11:role==="RTT"?1:2},(_,i)=>({code:i===0?"A":i===1?"B":"S"+i,label:"Демо салон "+(i+1)})),near=role==="TM"?[]:[{code:"C",label:"Демо смежный салон",parent:"A"}];
  const e={role,period:"2026-12",cutoff,canPlan,own,near,actions};
  const s={role,period:e.period,asOf:cutoff===31?"2026-12-31":"2026-12-11",cutoff,canPlan,own:own.map(x=>x.code),near:near.map(({code,parent})=>({code,parent}))};
  const auth={role,period:s.period,asOf:s.asOf,own:s.own,canPlan,nearGrants:s.near.map(x=>({...x,relation:"same-address-other-brand",allowed:true}))};
  const codes=[...s.own,...s.near.map(x=>x.code)];
  const source=(k,scalar=false)=>{const status=mode==="stale"&&["traffic","simOp","inactive","active","planConv"].includes(k)?k==="traffic"||scalar?"undated":"stale":"dated";return {status,period:status==="dated"?s.period:status==="stale"?"2026-10":null,asOf:status==="dated"?s.asOf:null,throughDay:status==="dated"?cutoff:0,revision:"private-test-revision",rows:codes.map((code,j)=>({code,identity:"exact",values:Array.from({length:scalar?1:cutoff},(_,i)=>status!=="dated"?null:mode==="partial"&&(i+j+seed)%4===0?null:scalar?seed%2===0?0:10: k==="traffic"?10+j: k==="sim1c"?(i+seed)%3===0?0:2+j:k==="plan"?4+j:k==="active"?3:k==="inactive"?0:5)}))}};
  const fields=["sim1c","traffic","simOp","inactive","active",...(canPlan?["plan"]:[])],packet={period:s.period,cutoff,sourceComplete:false,series:Object.fromEntries(fields.map(k=>[k,source(k)])),...(canPlan?{conversion:source("planConv",true)}:{})};
  const agg=k=>mode==="stale"||mode==="partial"?{state:"unverified",period:null,asOf:null,revision:null,coveredCodes:null,values:null}:{state:mode==="named"?"verified":"absent",period:s.period,asOf:s.asOf,revision:"private-test-revision",coveredCodes:s.own,values:mode==="named"?Array.from({length:k==="planConv"?1:cutoff},(_,i)=>k==="planConv"?5:k==="traffic"?21:i===0?null:11):null};
  if(cutoff===31)for(const row of packet.series.sim1c.rows)row.values=row.values.map((x,i)=>i===0?-100000000000:i===30?100000000000:x);
  const a=role==="TM"?Object.fromEntries(["traffic",...(canPlan?["plan","planConv"]:[])].map(k=>[k,agg(k)])):null;
  const bundle={format:"reconciliation-audit-bundle-v1",projections:["all",...codes].map(k=>reconcile(s,packet,auth,a,k))};
  return {e,bundle};
 }
async function run(){
 const sources=await Promise.all(names.map(n=>fs.readFile(path.join(root,"audit-spec",n+".cjs"),"utf8")));
 const bundle='(()=>{const modules={},cache={};'+sources.map((s,i)=>'modules['+JSON.stringify('./'+names[i]+'.cjs')+']=(require,module,exports)=>{'+s+'\n};').join('\n')+'function require(n){if(cache[n])return cache[n].exports;if(!modules[n])throw Error(n);const m=cache[n]={exports:{}};modules[n](require,m,m.exports);return m.exports;}window.reconHost=require("./management-reconciliation-host-c2c.cjs");window.reconDelivery=require("./management-reconciliation-delivery-c2c.cjs");window.reconExport=require("./management-reconciliation-combined-export-c2c.cjs");})();';
 const sourceHTML=await fs.readFile(path.join(root,"q34-preview.html"),"utf8"),markup=sourceHTML.slice(sourceHTML.indexOf("<header"),sourceHTML.indexOf("<noscript>"));
 const html='<!doctype html><html lang="ru" data-pre="classic" data-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; img-src \'self\' data:; connect-src \'none\'; base-uri \'none\'"><link rel="stylesheet" href="/preview.css"><link rel="stylesheet" href="/recon.css"><script defer src="/charts.js"></script><script defer src="/engine.js"></script><script defer src="/bundle.js"></script></head><body>'+markup+'</body></html>';
 const assets={"/":["text/html; charset=utf-8",html],"/preview.css":["text/css",await fs.readFile(path.join(root,"q34-preview.css"))],"/recon.css":["text/css",await fs.readFile(path.join(root,"audit-spec/management-reconciliation-preview-c2c.css"))],"/charts.js":["application/javascript",await fs.readFile(path.join(root,"q34-preview-charts.js"))],"/engine.js":["application/javascript",await fs.readFile(path.join(root,"q34-preview-export.js"))],"/bundle.js":["application/javascript",bundle],"/icons/apple-touch-icon.png":["image/png",await fs.readFile(path.join(root,"icons/apple-touch-icon.png"))]};
 const server=http.createServer((req,res)=>{const a=assets[req.url];if(!a){res.statusCode=404;res.end();return}res.setHeader("content-type",a[0]);res.end(a[1])});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
 const counts={contexts:0,views:0,downloads:0,png:0,textCopies:0,pngCopies:0,races:0,denials:0,loader:0,fullPages:0,presentation:0,chartGeometry:0,chartLabels:0,recent:0,scrollInteraction:0,textBounds:0,monthBounds:0};let browser;
 try{
 browser=await chromium.launch({args:["--no-sandbox"]});
 for(const role of ["TM","RTT","UTT"]){
  const packets={};
  for(const [mode,plan,cutoff,source,actions] of [["full",true,10,"named",{chart:true,card:true,text:true,xlsx:true}],["partial",false,10,"partial",{chart:true,card:true,text:true,xlsx:true}],["stale",true,10,"stale",{chart:true,card:true,text:true,xlsx:true}],["denied",false,10,"named",{chart:false,card:false,text:false,xlsx:false}],["empty",true,0,"named",{chart:true,card:true,text:true,xlsx:true}]]){
   const f=fixture(role,plan,cutoff,source,1,actions);packets[mode]={revision:"synthetic-"+mode,scope:f.e,bundle:f.bundle};
  }
  const month=fixture(role,true,31,"named",1);packets.month={revision:"synthetic-month-boundary",scope:month.e,bundle:month.bundle};
  for(const [width,height] of [[320,900],[390,900],[568,320],[900,900],[1440,900]])for(const theme of ["classic","pixel","style","comic"])for(const dark of [false,true]){
   const ctx=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});
   try{
    const p=await ctx.newPage(),errors=[],external=[];p.on("pageerror",e=>errors.push(e.message));await ctx.route("**/*",r=>{if(r.request().url().startsWith(origin+"/")||r.request().url().startsWith("blob:"+origin+"/"))return r.continue();external.push(r.request().url());return r.abort()});
    await p.goto(origin+"/");await p.evaluate(({packets,theme,dark})=>{
     document.documentElement.dataset.pre=theme;document.documentElement.dataset.theme=dark?"dark":"light";
     const root=document.querySelector("#root"),overlay=document.querySelector("#loader"),top=document.querySelector(".top");overlay.querySelector(".loader-logo").append(document.querySelector("#logo").content.cloneNode(true));
     let active=true,leaseId=0;window.mode="full";window.packets=packets;window.pending=[];window.delay=false;const copy=x=>JSON.parse(JSON.stringify(x)),packet=()=>copy(window.packets[window.mode]);
     const providers={capture:()=>()=>active,readScope:()=>packet().scope,current:packet,readReport:()=>{const {revision,bundle}=packet();if(window.delay)return new Promise(r=>window.pending.push(()=>r({revision,bundle})));return {revision,bundle}}};
     const loader={start(){const id=++leaseId;overlay.hidden=false;overlay.dataset.mode="report";root.inert=true;top.inert=true;overlay.querySelector(".loader-title").textContent="Загружаем сопоставления";return {paint:()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))),end(){if(id===leaseId){overlay.hidden=true;root.inert=false;top.inert=false}}}}};
     window.host=window.reconHost.mount(root,providers,window.Q34PreviewExport,window.Q34PreviewCharts.geometry,window.reconDelivery.createDelivery(document,window),loader);
     window.load=(mode,s="all")=>{window.mode=mode;return window.host.load(s)};window.logout=()=>{active=false;return window.host.check()};
    },{packets,theme,dark});
    const shot=path.join(root,"audit-reconciliation-preview-screenshots",role+"-"+width+"x"+height+"-"+theme+"-"+(dark?"dark":"light"));await fs.mkdir(shot,{recursive:true});
    const load=(mode,s="all")=>p.evaluate(({mode,s})=>window.load(mode,s).then(x=>x.state),{mode,s});
    const panel=id=>p.locator('[data-recon-panel="'+id+'"]'),select=p.locator("[data-recon-salon]");
    await p.evaluate(()=>{window.delay=true;window.first=window.load("full")});await p.waitForFunction(()=>window.pending.length===1);
    assert.equal(await p.locator("#loader").isVisible(),true);await p.waitForFunction(()=>document.querySelector("#loader img")?.naturalWidth>0);assert.equal(await p.evaluate(()=>document.querySelector("#root").inert),true);
    await p.screenshot({path:path.join(shot,"loader.png"),animations:"disabled"});counts.loader++;
    await p.evaluate(()=>{window.delay=false;window.pending.shift()()});assert.equal(await p.evaluate(()=>window.first.then(x=>x.state)),"ready");
    for(const mode of ["full","partial","stale","denied","empty"]){
     assert.equal(await load(mode),"ready");
     assert.equal(await p.locator("[data-recon-panel]").count(),3);
     const geo=await p.evaluate(()=>{
      const page=document.querySelector("[data-reconciliation-audit]"),pr=page.getBoundingClientRect(),inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1;
      return {page:document.documentElement.scrollWidth<=innerWidth+1&&pr.left>=0&&pr.right<=innerWidth+1,
       cards:[...page.querySelectorAll("article")].every(c=>{const r=c.getBoundingClientRect(),body=c.firstElementChild,rail=c.lastElementChild;return inside(r,pr)&&inside(body.getBoundingClientRect(),r)&&(getComputedStyle(rail).display==="none"||inside(rail.getBoundingClientRect(),r)&&rail.getBoundingClientRect().top>=body.getBoundingClientRect().bottom-1)}),
       controls:[...page.querySelectorAll("button,select")].filter(x=>x.getClientRects().length).every(x=>{const r=x.getBoundingClientRect();return r.height>=44&&inside(r,pr)&&getComputedStyle(x).textAlign==="center"}),
       tables:[...page.querySelectorAll(".rc-table")].every(x=>getComputedStyle(x).overflowX==="auto"&&inside(x.getBoundingClientRect(),pr)),
       numbers:[...page.querySelectorAll("td.num")].every(x=>getComputedStyle(x).whiteSpace==="nowrap"),
       headerWords:[...page.querySelectorAll(".rc-table th[scope=col]")].every(x=>getComputedStyle(x).whiteSpace==="nowrap"&&getComputedStyle(x).overflowWrap==="normal"&&x.scrollWidth<=x.clientWidth+1),
       exactValues:[...page.querySelectorAll(".rc-table td.num,.rc-kp b[title]")].every(x=>{const title=x.getAttribute("title")||"",raw=Number(title.slice("Исходное значение: ".length));return title.startsWith("Исходное значение: ")&&Number.isFinite(raw)&&(raw===0?x.textContent==="0":!["0","—"].includes(x.textContent))}),
       alertLocalized:["Недостаточно данных","Есть наблюдаемые случаи","Нет наблюдаемых случаев"].includes(page.querySelector("[data-recon-table-kind=alert-summary] tbody th")?.textContent)};
     });assert.ok(Object.values(geo).every(Boolean),JSON.stringify({role,width,theme,dark,mode,geo}));
     counts.presentation++;
     const expected=packets[mode].scope;assert.equal(await select.locator("option").count(),1+expected.own.length+expected.near.length);
     if(!expected.canPlan)assert.doesNotMatch(await p.locator("[data-reconciliation-audit]").innerText(),/План SIM|План конверсии|План трафика/);
     if(mode==="stale")assert.match(await panel("operator").innerText(),/Выгрузка оператора за прошлый период/);
     if(mode==="denied"){assert.equal(await p.locator("[data-recon-export]").count(),0);counts.denials++}
     else assert.equal(await p.locator("[data-recon-export]").count(),mode==="empty"?9:11);
     if(mode==="empty")assert.equal(await p.locator('[role="slider"]').count(),0);
     else{
      const labelFit=await panel("main").locator("svg").evaluate(svg=>{const plot=svg.parentElement,dates=[...svg.querySelectorAll("[data-recon-date]")],ticks=[...svg.querySelectorAll("[data-recon-tick]")],scale=svg.getBoundingClientRect().width/640;return getComputedStyle(plot).overflowX==="auto"&&scale*12>=10&&dates[0]?.dataset.reconDate==="0"&&dates.at(-1)?.dataset.reconDate==="9"&&ticks.length===10&&ticks.every(x=>x.getAttribute("data-recon-tick")==="percent"?x.textContent.endsWith("%"):!x.textContent.endsWith("%"))});assert.equal(labelFit,true);counts.chartLabels++;
      for(const id of ["main","operator"]){const bounds=await panel(id).locator("svg").evaluate(svg=>{const vb=svg.viewBox.baseVal,items=[...svg.querySelectorAll("text[data-recon-date],text[data-recon-tick],text[data-recon-value]")].map(x=>{const b=x.getBBox();return {text:x.firstChild?.textContent,x:b.x,y:b.y,w:b.width,h:b.height}});return {outside:items.filter(b=>b.x<-.5||b.y<-.5||b.x+b.w>vb.width+.5||b.y+b.h>vb.height+.5),overlap:items.flatMap((a,i)=>items.slice(i+1).filter(b=>a.x<b.x+b.w-.5&&a.x+a.w>b.x+.5&&a.y<b.y+b.h-.5&&a.y+a.h>b.y+.5).map(b=>[a,b]))}});assert.deepEqual(bounds.outside,[],JSON.stringify({role,width,theme,dark,mode,id,bounds}));assert.deepEqual(bounds.overlap,[],JSON.stringify({role,width,theme,dark,mode,id,bounds}));counts.textBounds++}
      const chartShape=await panel("main").locator("svg").evaluate(svg=>{const tr=[...svg.querySelectorAll('rect[data-series="traffic"]')],sm=[...svg.querySelectorAll('rect[data-series="sim1c"]')];return tr.every(a=>{const b=sm.find(x=>x.dataset.index===a.dataset.index);return !b||Math.abs(+a.getAttribute("x")+(+a.getAttribute("width"))/2-(+b.getAttribute("x")+(+b.getAttribute("width"))/2))<1e-6&&+a.getAttribute("width")>+b.getAttribute("width")})});assert.equal(chartShape,true);counts.chartGeometry++;
      const plot=panel("main").locator('[role="slider"]');await plot.press("Home");assert.equal(await plot.getAttribute("data-selected"),"1");await plot.press("Enter");assert.equal(await plot.getAttribute("data-locked"),"true");await plot.press("Escape");assert.equal(await plot.getAttribute("data-selected"),"10");
      await plot.scrollIntoViewIfNeeded();await plot.evaluate(x=>{x.scrollLeft=0});const bb=await plot.locator("svg").boundingBox();assert.ok(bb&&bb.width>0);const x=i=>bb.x+bb.width*(64+512/10*(i+.5))/640,y=bb.y+bb.height/2;await p.mouse.move(x(0),y);assert.equal(await plot.getAttribute("data-selected"),"1");await p.mouse.click(x(2),y);assert.equal(await plot.getAttribute("data-selected"),"3");assert.equal(await plot.getAttribute("data-locked"),"true");
      const recent=panel("main").locator("[data-recon-recent=main]");assert.equal(await recent.count(),1);assert.equal(await recent.locator("[data-recon-recent-plan]").count(),expected.canPlan?3:0);counts.recent++;
      await plot.press("End");assert.equal(await plot.getAttribute("data-selected"),"10");
      const visible=await plot.evaluate(x=>{const b=x.getBoundingClientRect(),s=x.querySelector("svg").getBoundingClientRect(),last=s.left+s.width*(64+512*.95)/640;return last>=b.left-1&&last<=b.right+1});assert.equal(visible,true);
      await plot.press("Home");assert.equal(await plot.getAttribute("data-selected"),"1");await plot.press("Escape");
      await plot.evaluate(x=>{x.scrollLeft=0;const r=x.querySelector("svg").getBoundingClientRect(),clientX=r.left+r.width*.14,clientY=r.top+20;for(const [type,dx] of [["pointerdown",0],["pointermove",35],["pointerup",35]])x.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:"touch",pointerId:7,clientX:clientX+dx,clientY}));x.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX,clientY}))});
      assert.equal(await plot.getAttribute("data-selected"),"10");assert.equal(await plot.getAttribute("data-locked"),"false");counts.scrollInteraction++;
     }
     const toggle=panel("main").locator("[data-recon-table]");await toggle.click();assert.equal(await toggle.getAttribute("aria-expanded"),"false");await toggle.click();assert.equal(await toggle.getAttribute("aria-expanded"),"true");
     await select.selectOption("A");assert.equal(await select.inputValue(),"A");assert.equal(await select.evaluate(x=>document.activeElement===x),true);
     if(expected.near.length){await select.selectOption("C");assert.match(await p.locator(".rc-near-tip").innerText(),/не входит в итог территории/);await select.selectOption("A")}
     await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.join(shot,mode+".png"),animations:"disabled"});counts.views++;
     if(mode==="partial"&&width<=568){await p.screenshot({path:path.join(shot,"full-"+mode+".png"),animations:"disabled",fullPage:true});counts.fullPages++}
     if(mode==="partial"&&(width===320||width===1440)){
      for(const id of ["main","operator","alert"]){
       const event=p.waitForEvent("download",{timeout:15000});await panel(id).locator('[data-recon-export="'+id+':xlsx"]').click();const dl=await event;assert.equal(dl.suggestedFilename(),"SUPER-reconciliation-"+id+"-2026-12-audit.xlsx");const bytes=await fs.readFile(await dl.path());assert.equal(bytes.readUInt32LE(0),0x04034b50);counts.downloads++;
       for(const kind of id==="alert"?["card"]:["card","chart"]){
        const result=await p.evaluate(async({id,kind})=>{const q=window.packets[window.mode],o=window.reconExport.exportFor(q.bundle,q.scope,"A",id,kind,0,window.Q34PreviewExport,window.Q34PreviewCharts.geometry,document);if(o?.state!=="ready")return null;const b=await new Promise(r=>o.canvas.toBlob(r,"image/png"));return b?{size:b.size,signature:Array.from(new Uint8Array(await b.slice(0,8).arrayBuffer())),width:o.canvas.width,height:o.canvas.height}:null},{id,kind});assert.ok(result&&result.size>100&&result.width*result.height<=16000000);assert.deepEqual(result.signature,[137,80,78,71,13,10,26,10]);counts.png++;
       }
      }
     }
     if(mode==="partial"&&width===1440){
      await ctx.grantPermissions(["clipboard-read","clipboard-write"],{origin});
      await panel("main").locator('[role="slider"]').press("Home");await panel("main").locator('[role="slider"]').press("Enter");
      for(const id of ["main","operator","alert"]){
       await panel(id).locator('[data-recon-export="'+id+':text"]').click();await p.getByText("Текст скопирован",{exact:true}).waitFor();const t=await p.evaluate(()=>navigator.clipboard.readText());const q=packets.partial,interaction=await p.evaluate(id=>window.host.snapshot().view[id].chart,id);assert.equal(t,adapter.exportFor(q.bundle,q.scope,"A",id,"text",null,null,null,null,interaction));if(id!=="alert")assert.match(t,/Выбранная дата:/);counts.textCopies++;
       for(const kind of id==="alert"?["card"]:["card","chart"]){await panel(id).locator('[data-recon-export="'+id+':'+kind+'"]').click();await p.getByText("Изображение скопировано",{exact:true}).waitFor();const sig=await p.evaluate(async()=>{for(const it of await navigator.clipboard.read())if(it.types.includes("image/png"))return Array.from(new Uint8Array(await (await it.getType("image/png")).slice(0,8).arrayBuffer()));return null});assert.deepEqual(sig,[137,80,78,71,13,10,26,10]);counts.pngCopies++}
      }
     }
    }
    assert.equal(await load("month","A"),"ready");
    for(const id of ["main","operator"]){const dates=panel(id).locator("svg [data-recon-date]");assert.equal(await dates.first().getAttribute("data-recon-date"),"0");assert.equal(await dates.last().getAttribute("data-recon-date"),"30")}
      for(const id of ["main","operator"]){const bounds=await panel(id).locator("svg").evaluate(svg=>{const vb=svg.viewBox.baseVal,items=[...svg.querySelectorAll("text[data-recon-date],text[data-recon-tick],text[data-recon-value]")].map(x=>{const b=x.getBBox();return {text:x.firstChild?.textContent,x:b.x,y:b.y,w:b.width,h:b.height}});return {outside:items.filter(b=>b.x<-.5||b.y<-.5||b.x+b.w>vb.width+.5||b.y+b.h>vb.height+.5),overlap:items.flatMap((a,i)=>items.slice(i+1).filter(b=>a.x<b.x+b.w-.5&&a.x+a.w>b.x+.5&&a.y<b.y+b.h-.5&&a.y+a.h>b.y+.5).map(b=>[a,b]))}});assert.deepEqual(bounds.outside,[],JSON.stringify({role,width,theme,dark,mode:"month",id,bounds}));assert.deepEqual(bounds.overlap,[],JSON.stringify({role,width,theme,dark,mode:"month",id,bounds}));counts.monthBounds++}
    await panel("main").locator("svg").screenshot({path:path.join(shot,"month-chart.png"),animations:"disabled"});
    await p.evaluate(()=>{window.delay=true;window.old=window.load("full","A")});await p.waitForFunction(()=>window.pending.length===1);await p.evaluate(()=>window.delay=false);assert.equal(await load("partial","A"),"ready");await p.evaluate(()=>window.pending.shift()());assert.equal(await p.evaluate(()=>window.old.then(x=>x.state)),"stale");assert.equal(await select.inputValue(),"A");assert.equal(await p.locator("#loader").isVisible(),false);counts.races++;
    await p.evaluate(()=>{window.packets.partial.scope.actions.text=false;window.host.check()});assert.equal(await p.locator("[data-reconciliation-audit]").count(),0);await p.evaluate(()=>window.logout());assert.deepEqual(errors,[]);assert.deepEqual(external,[]);counts.contexts++;
   }finally{await ctx.close()}
  }
 }
 return counts;
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
}
module.exports={run,fixture};
if(require.main===module)run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});

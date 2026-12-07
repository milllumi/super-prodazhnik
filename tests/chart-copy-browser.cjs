const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
   const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
   const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
   let body=await fs.readFile(f);
   if(u.pathname==='/'&&!body.includes('chart-copy.js')){
     const source=body.toString(),end=source.lastIndexOf('</body>');
     body=source.slice(0,end)+'<link rel="stylesheet" href="chart-copy.css"><script src="chart-copy.js"></script>'+source.slice(end);
   }
   res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(body);
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
 for(const [width,mode] of [[1440,'clipboard'],[390,'unsupported'],[320,'denied']]){
  const c=await b.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
  await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  if(mode==='clipboard')await c.grantPermissions(['clipboard-read','clipboard-write']);
  await c.addInitScript(mode=>{
    localStorage.setItem('ny','0');
    if(mode==='unsupported')Object.defineProperty(window,'ClipboardItem',{value:undefined,configurable:true});
    if(mode==='denied')Object.defineProperty(navigator,'clipboard',{value:{write(){return Promise.reject(new DOMException('Denied','NotAllowedError'));}},configurable:true});
  },mode);
  const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
  await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await p.locator('#btnIntranet').click();await p.locator('[data-demo="tm"]').click();
  await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
  if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
  if(width<900){await p.locator('#mnav [data-mt="__more"]').click();await p.locator('#msheet [data-mt="analytics"]').click();}
  else await p.locator('#tabseg [data-tab="analytics"]').click();
  const pace=p.locator('#anPace [data-copy-chart-graphic]');
  await pace.waitFor();
  const copyFor=target=>target.locator('xpath=preceding-sibling::*[1]').locator('.chart-copy-btn');
  const checkBlob=async(target)=>{
    const button=copyFor(target);
    await button.waitFor();
    if(mode==='clipboard'){
      await button.click();await p.waitForFunction(()=>!document.querySelector('.chart-copy-btn[aria-busy=true]'));await p.getByText('Диаграмма скопирована',{exact:true}).waitFor();
      const info=await p.evaluate(async()=>{
        const [item]=await navigator.clipboard.read(),blob=await item.getType('image/png'),bmp=await createImageBitmap(blob);
        const cvs=document.createElement('canvas');cvs.width=bmp.width;cvs.height=bmp.height;
        const g=cvs.getContext('2d');g.drawImage(bmp,0,0);
        const pixels=g.getImageData(0,0,bmp.width,bmp.height).data;
        const colors=new Set();
        for(let i=0;i<pixels.length;i+=40){colors.add(pixels.slice(i,i+4).join(','));if(colors.size>5)break;}
        return {size:blob.size,w:bmp.width,h:bmp.height,colors:colors.size};
      });
      assert.ok(info.size>400 && info.w>50 && info.h>20 && info.colors>3,JSON.stringify(info));
      return info;
    }
    const next=p.waitForEvent('download');await button.click();
    const d=await next, bytes=await fs.readFile(await d.path());
    assert.match(d.suggestedFilename(),/\.png$/i);
    assert.deepEqual([...bytes.subarray(0,8)],[137,80,78,71,13,10,26,10]);
    return {size:bytes.length,w:bytes.readUInt32BE(16),h:bytes.readUInt32BE(20)};
  };
  const image=await checkBlob(pace);
  const height=await pace.evaluate(e=>Math.max(Math.ceil(e.getBoundingClientRect().height),e.scrollHeight));
  assert.equal(image.h,2*(height+12),'only graph wrapper, not report card or table');
  assert.ok(image.size>500);
  // Rerender via existing filters; verify old actions are discarded and the new surface has exactly one.
  const select=p.locator('#anPace select[data-anp]');
  if(await select.count())await select.selectOption(await select.locator('option').last().getAttribute('value'));
  else await p.locator('#anPace [data-anp]').last().click();
  await copyFor(pace).waitFor();
  assert.equal(await p.locator('#anPace .chart-copy-btn').count(),1);
  if(mode==='clipboard'){
    const staff=p.locator('[data-an-tab="staff"]'), simTab=p.locator('[data-an-tab="sim"]');
    if(await staff.count()){
      await staff.click();
      const bars=p.locator('#anContrib [data-copy-chart-graphic]');
      await bars.waitFor();await checkBlob(bars);
      await simTab.click();
      const sim=p.locator('#anSim .an-sbs');
      const simDetails=sim.locator('xpath=ancestor::details[1]');
      assert.equal(await simDetails.evaluate(e=>e.open),false);
      await simDetails.locator('summary').click();
      await sim.waitFor();await checkBlob(sim);
      await p.evaluate(()=>{
        const fixture=document.createElement('div');fixture.className='cv';
        const chart=document.createElement('canvas');
        chart.id='fixtureChart';chart.width=180;chart.height=80;chart.setAttribute('role','img');
        chart.setAttribute('aria-label','Проверочный график');
        fixture.append(chart);document.querySelector('#anSim').append(fixture);
        const g=chart.getContext('2d');['#9c263d','#2578ae','#268d78','#ffdd55','#6a40c2'].forEach((col,i)=>{g.fillStyle=col;g.fillRect(6+i*33,4+i*8,22,70-i*8);});
      });
      const canvas=p.locator('#fixtureChart');
      const chart=await checkBlob(canvas.locator('xpath=..'));
      assert.ok(chart.w<420&&chart.h<220,'the PNG is the canvas, not the surrounding report');
      assert.equal(await canvas.locator('xpath=..').locator('[data-chart-copy-control]').count(),0,'no button added inside the Chart.js sizing node');
    }
  }
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(error,[]);
  console.log('PASS',width,mode,'analytics chart PNG only, filter lifecycle, and existing navigation');
  await c.close();
 }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});

const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
  const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'};
  const server=http.createServer(async(req,res)=>{try{
    const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
    if(!f.startsWith(root+'/'))throw Error();
    res.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));
  }catch{res.statusCode=404;res.end();}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
  try {
    const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});
    const libs=[];
    const fixtures={
      chart:'(()=>{const active=new WeakMap();class Chart{static defaults={font:{}}; static getChart(canvas){window.canvasProbes=(window.canvasProbes||0)+1;return active.get(canvas)} constructor(canvas,config){this.canvas=canvas;this.config=config;this.data=config.data;this.options=config.options;active.set(canvas,this)} update(){window.chartUpdates=(window.chartUpdates||0)+1} resize(){} destroy(){active.delete(this.canvas)}}window.Chart=Chart;})();',
      canvas:'window.html2canvas=async()=>Object.assign(document.createElement("canvas"),{width:3,height:3});',
      pdf:'window.jspdf={jsPDF:class{addPage(){} addImage(){} save(name){window.exportedPDF=name}}};'
    };
    await context.route('**/*',r=>{
      const u=r.request().url();
      if(u.startsWith(origin+'/'))return r.continue();
      const key=u.includes('/Chart.js/')?'chart':u.includes('/html2canvas/')?'canvas':u.includes('/jspdf/')?'pdf':null;
      if(!key)return r.abort();
      libs.push(key);return r.fulfill({contentType:'application/javascript',body:fixtures[key]});
    });
    await context.addInitScript(()=>{
      window.paletteReads=0;
      const native=window.getComputedStyle;
      window.getComputedStyle=function(){
        if(new Error().stack.includes('/chart-theme.js'))window.paletteReads++;
        return native.apply(this,arguments);
      };
      localStorage.setItem('ny','0');
    });
    const page=await context.newPage(),error=[];page.on('pageerror',e=>error.push(e.message));
    await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await page.locator('#btnIntranet').click();await page.locator('[data-demo="manager"]').click();
    await page.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
    await page.locator('#siteBoot .sl-screen').waitFor({state:'hidden'});
    if(await page.locator('#newsGate').isVisible()){const unread=page.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await page.locator('#ngGo').click();}
    // The old unconditional prewarm fired six seconds after first data.
    await page.waitForTimeout(6300);
    assert.deepEqual(libs,[],'no export/CDN chart libraries requested on initial load');
    await page.evaluate(()=>setTab('bonus'));
    await page.locator('#calc').waitFor();
    assert.deepEqual(libs,['chart'],'calculator fetches Chart only on entry');
    await page.locator('#calc #dl').click();
    await page.waitForFunction(()=>typeof window.exportedPDF==='string');
    assert.match(await page.evaluate(()=>window.exportedPDF),/^bonus-statistika-.*\.pdf$/);
    assert.deepEqual(libs.slice(1).sort(),['canvas','pdf'],'requested PDF waits for both export dependencies');
    const prep=await page.evaluate(async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const probe=document.createElement('section');probe.id='scopedChartTest';document.querySelector('#app').appendChild(probe);
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const baseline=[paletteReads,window.canvasProbes||0];
      for(let i=0;i<5;i++){
        probe.replaceChildren(document.createElement('p'));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      }
      const unrelated=[paletteReads,window.canvasProbes||0];
      probe.innerHTML='<svg role="img"><text x="1" y="12">Цифры</text><rect x="1" y="1" width="2" height="2" rx="2"/></svg>';
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const inserted=[paletteReads,window.canvasProbes||0,probe.querySelector('svg').dataset.appChart,probe.querySelector('text').style.fontFamily];
      const first=window.getAppChartTheme();first.series[0]='wrong';first.font='wrong';
      const second=window.getAppChartTheme();
      store.set(themeKey(),JSON.stringify({pre:'comic',layout:true,scheme:'dark'}));themeLoad();
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const themed=[paletteReads,window.canvasProbes||0,window.getAppChartTheme().radius];
      return {baseline,unrelated,inserted,second,themed};
    });
    assert.deepEqual(prep.unrelated,prep.baseline,'ordinary DOM updates do not re-read styles or canvas chart registry');
    assert.deepEqual(prep.inserted.slice(0,2),prep.baseline,'new SVG uses memo without restyling old canvases');
    assert.equal(prep.inserted[2],'1');assert.ok(prep.inserted[3]);
    assert.notEqual(prep.second.series[0],'wrong');assert.notEqual(prep.second.font,'wrong');
    assert.ok(prep.themed[0]>prep.baseline[0]);assert.ok(prep.themed[1]>prep.baseline[1]);assert.equal(prep.themed[2],0);
    assert.deepEqual(error,[]);
    console.log('PASS genuine theme recalculation + scoped SVG, no unrelated computed styles / Chart lookup, first-use chart/PDF');
  }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1);});

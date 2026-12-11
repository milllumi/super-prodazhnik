const assert=require('node:assert/strict'),http=require('node:http'),path=require('node:path'),fs=require('node:fs/promises');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
(async()=>{
 const server=http.createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'), f=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));if(!f.startsWith(root+'/'))throw Error();
 res.setHeader('content-type',{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webmanifest':'application/manifest+json'}[path.extname(f)]||'application/octet-stream');res.end(await fs.readFile(f));}catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
 try{
  for(const [w,h] of [[320,790],[390,840],[1440,940]]){
   const c=await b.newContext({viewport:{width:w,height:h},colorScheme:'dark',reducedMotion:'reduce',serviceWorkers:'block'});
   await c.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await c.addInitScript(()=>localStorage.setItem('ny','0'));
   const p=await c.newPage(),error=[];p.setDefaultTimeout(7500);p.on('pageerror',e=>error.push(e.message));
   await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
   await p.locator('#btnIntranet').click();await p.locator('[data-demo="seller"]').click();
   await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
   await p.locator('.sl-screen').waitFor({state:'hidden'});
   if(await p.locator('#newsGate').isVisible()){const unread=p.locator('#newsGate [data-read]:enabled');while(await unread.count())await unread.first().click();await p.locator('#ngGo').click();}
   for(const preset of ['classic','pixel','style','comic']){
    for(const scheme of ['light','dark','system']){
     await p.evaluate(([pre,scheme])=>{store.set(themeKey(),JSON.stringify({pre,scheme,layout:true}));themeLoad();if(innerWidth<1024)setTab('rating');},[preset,scheme]);
     const card=p.locator('#ratingCard');await card.locator('.rr-winner').waitFor();
     const metrics=await card.evaluate(card=>{
       const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
       const ctx=canvas.getContext('2d',{willReadFrequently:true});
       const rgba=s=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=s;ctx.fillRect(0,0,1,1);const [r,g,b,a]=ctx.getImageData(0,0,1,1).data;return [r,g,b,a/255];};
       const luminance=rgb=>rgb.slice(0,3).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
          .reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
       const ratio=(a,b)=>{const a1=luminance(a),b1=luminance(b);return (Math.max(a1,b1)+.05)/(Math.min(a1,b1)+.05);};
       const over=(a,b)=>a.slice(0,3).map((v,i)=>v*a[3]+b[i]*(1-a[3])).concat(1);
       const styles=el=>getComputedStyle(el);
       const bg=el=>rgba(styles(el).backgroundColor);
       const token=key=>rgba(styles(card).getPropertyValue(key).trim());
       const check=(el,...bgs)=>Math.min(...bgs.map(back=>ratio(over(rgba(styles(el).color),back),back)));
       const hero=card.querySelector('.rr-winner'),lead=card.querySelector('.rr-leaders'), rows=[...lead.querySelectorAll('li')];
       const winnerColors=[token('--rr-winner'),token('--rr-lead'),token('--card')];
       const fgPairs=[
        [hero.querySelector('h3'),...winnerColors],
        [hero.querySelector('.rr-eyebrow'),...winnerColors],
        [hero.querySelector('.rr-first'),bg(hero.querySelector('.rr-first'))],
        [hero.querySelector('.rr-award'),bg(hero.querySelector('.rr-award'))],
        [hero.querySelector('.rating-avatar>span'),bg(hero.querySelector('.rating-avatar'))],
        [lead.querySelector('h3'),bg(lead)],
        [lead.querySelector('.rr-board-head>span'),bg(lead.querySelector('.rr-board-head>span'))],
        ...rows.flatMap(row=>[[row.querySelector('.rating-display'),bg(row)],[row.querySelector('.pl'),bg(row.querySelector('.pl'))]])
       ];
       const own=card.querySelector('#ratingOwnRow');
       return {ratio:Math.min(...fgPairs.map(([e,...colors])=>check(e,...colors))),raw:fgPairs.map(([e,...colors])=>[e.className||e.tagName,e.textContent,check(e,...colors)]),
        colors:[bg(lead), ...rows.map(bg)], rest:bg(card.querySelector('.rr-rest li')),
        portrait:hero.querySelector('.rating-avatar').getBoundingClientRect().width, dark:styles(document.documentElement).colorScheme,
        ownOutline:own&&styles(own).outlineStyle,
        ranks:rows.map(e=>Number(e.dataset.rank)), overflow:document.documentElement.scrollWidth>innerWidth+1};
     });
     assert.ok(metrics.ratio>=4.5-0.01,JSON.stringify({preset,scheme,w,...metrics}));
     assert.equal(metrics.overflow,false);
     assert.deepEqual(metrics.ranks,[1,2,3,4,5]);
     assert.notDeepEqual(metrics.colors[1],metrics.colors[2]);
     assert.notDeepEqual(metrics.colors[5],metrics.rest);
     assert.ok(metrics.portrait>=88);
     assert.equal(metrics.ownOutline,'solid');
     if(preset==='comic')assert.equal(metrics.dark,scheme==='light'?'light':'dark','Comic honors the explicit scheme or this dark system context; retain paper award contrast checks');
     const picture=process.env.SCREENSHOT_DIR;
     if(picture&&scheme!=='system'&&w!==320)await card.locator('.rr-overview').evaluate(el=>el.scrollIntoView({block:'center'}));
     if(picture&&scheme!=='system'&&w!==320)await card.locator('.rr-content').screenshot({path:path.join(picture,'rating-'+preset+'-'+scheme+'-'+w+'.png')});
     console.log('PASS',w,preset,scheme,'minimum contrast '+metrics.ratio.toFixed(2)+':1');
    }
    if(w<1024){
     await p.evaluate(pre=>{store.set(themeKey(),JSON.stringify({pre,scheme:'dark',layout:false}));themeLoad();renderSeller(DATA);setTab('rating');},preset);
     const legacy=p.locator('#ratingCard .rtop');
     await legacy.waitFor();assert.equal(await legacy.locator('li[data-rank]').count(),5);
     const nameColors=await legacy.locator('li:first-child .rating-display').evaluate(e=>{
      const r=e.closest('li'), card=e.closest('#ratingCard');
      return [getComputedStyle(e).color,getComputedStyle(r).color,getComputedStyle(r).backgroundColor,getComputedStyle(r.nextElementSibling).backgroundColor,
        getComputedStyle(card).getPropertyValue('--rr-ink').trim()];
     });
     assert.equal(nameColors[0],nameColors[1]);assert.notEqual(nameColors[2],nameColors[3]);
     console.log('PASS',w,preset,'legacy mobile');
    }
   }
   assert.deepEqual(error,[]);
   await c.close();
  }
 }finally{await b.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exit(1)});

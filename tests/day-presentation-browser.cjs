const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
(async()=>{
  const server = http.createServer(async (req,res)=>{
    const pathname = new URL(req.url,'http://127.0.0.1').pathname;
    const target = pathname === '/' ? '/index.html' : pathname;
    try {
      const file = path.join(root,target);
      res.setHeader('content-type',mime[path.extname(file)] || 'application/octet-stream');
      res.end(await fs.readFile(file));
    } catch {res.statusCode=404;res.end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}), args:['--no-sandbox']});
    const cases=[[320,'manager','dark'],[320,'tm','light'],[390,'tm','dark'],[390,'manager','light'],[1440,'tm','light'],[1440,'tm','dark'],[1440,'tm','light',true]];
    for(const [width,role,colorScheme,legacyLayout] of cases.filter(c=>(!process.env.DAY_LEGACY_ONLY||c[3])&&(!process.env.DAY_PLAN_DESIGN||c[1]==='tm'&&(c[0]<600||c[3])))){
      const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:true});
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      if(process.env.DAY_BASELINE_CSS)await ctx.route('**/dropdown-theme.css?*',route=>
        route.fulfill({contentType:'text/css',path:process.env.DAY_BASELINE_CSS}));
      await ctx.addInitScript(()=>localStorage.setItem('ny','0'));
      const p=await ctx.newPage(); p.setDefaultTimeout(7500); const errors=[];
      p.on('pageerror',err=>errors.push(err.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();
      await p.locator('[data-demo="'+role+'"]').click();
      await p.locator('#app').waitFor({state:'visible'});
      await p.waitForFunction(()=>typeof DATA!=='undefined'&&DATA&&GATE_DONE);
      await p.waitForTimeout(100);
      if(await p.locator('#newsGate').isVisible()){
        const unread=p.locator('#newsGate [data-read]:enabled');
        while(await unread.count())await unread.first().click();
        await p.locator('#ngGo').click();
        await p.locator('#newsGate').waitFor({state:'hidden'});
      }
      await p.locator('#btnTheme').click();
      await p.locator('#themeLayout').check();
      const theme=legacyLayout?'style':width===320?'pixel':width===390&&colorScheme==='dark'?'comic':width===1440&&colorScheme==='dark'?'style':'classic';
      await p.locator('#themePanel [data-pre="'+theme+'"]').click();
      await p.locator('#thSchemeSelect').selectOption(colorScheme);
      if(legacyLayout)await p.locator('#themeLayout').uncheck();
      await p.locator('#thX').click();
      if(!legacyLayout)assert.equal(await p.locator('html').getAttribute('data-theme'),colorScheme);
      else assert.equal(await p.evaluate(()=>renewedDesign()),false);
      if(width<600)await p.locator('#mnav [data-mt="dayres"]').click();
      else await p.locator('#tabseg [data-tab="dayres"]').click();
      const pane=p.locator('#m-dayres');
      await pane.getByRole('heading',{name:'Итоги дня',exact:true}).waitFor();
      if(!legacyLayout)assert.equal(await p.locator('#mgrHead').isVisible(),false);
      assert.equal(await pane.locator('[data-dtop=plan]').count(),role==='tm'?1:0,'role-gated plan unchanged');
      for(const field of ['#dyDate','#dySalon']){
        const align=await pane.locator(field).evaluate(e=>{
          const c=getComputedStyle(e);
          return [c.textAlign,c.textAlignLast,c.appearance==='base-select'?c.alignItems:'native'];
        });
        assert.deepEqual(align.slice(0,2),['center','center'],field);
        if(align[2]!=='native')assert.equal(align[2],'center',field);
        if(width<=360){
          const narrow=await pane.locator(field).evaluate(e=>{
            const c=getComputedStyle(e);
            return [c.whiteSpace,c.fontSize,Math.round(e.getBoundingClientRect().height),Math.round(e.getBoundingClientRect().width)];
          });
          assert.deepEqual(narrow.slice(0,2),['nowrap','16px'],field);
          assert.ok(narrow[2]>=44&&narrow[3]>200,field);
        }
        if(!process.env.DAY_BASELINE_CSS){
          const skin=await pane.locator(field).evaluate(e=>{
            const c=getComputedStyle(e), p=getComputedStyle(e.parentElement);
            return {
              native:e instanceof HTMLSelectElement, height:e.getBoundingClientRect().height,
              font:c.fontSize, radius:c.borderTopLeftRadius,
              fill:c.backgroundColor,panel:getComputedStyle(e.closest('.dy-controls')).backgroundColor,
              width:e.getBoundingClientRect().width,available:parseFloat(p.width),
              assignedColor:c.getPropertyValue('--dy-filter-fill').trim(),
              borderWidth:c.borderTopWidth,cursor:c.cursor
            };
          });
          assert.equal(skin.native,true,field);
          assert.equal(skin.font,'16px',field);
          assert.ok(skin.height>=44&&skin.width<=skin.available+1,JSON.stringify({field,skin}));
          assert.ok(skin.assignedColor&&skin.fill!==skin.panel,JSON.stringify({field,skin}));
          assert.equal(skin.cursor,'pointer',field);
          if(theme==='comic'||theme==='pixel')assert.equal(skin.radius,theme==='comic'?'5px':'14px',field);
          if(theme==='comic')assert.equal(skin.borderWidth,'2px',field);
        }
      }
      if(process.env.DAY_FILTER_SHOTS){
        await pane.locator('.dm-toolbar').screenshot({path:path.join(process.env.DAY_FILTER_SHOTS,
          `filters-${process.env.DAY_BASELINE_CSS?'before':'after'}-${legacyLayout?'legacy':'new'}-${width}-${colorScheme}.png`),animations:'disabled'});
      }
      const matrix=pane.locator('[data-day-matrix]');
      assert.equal(await matrix.locator('thead th[colspan="3"]').count(),5);
      assert.equal(await matrix.locator('tbody tr').count(),2);
      assert.equal(await matrix.locator('tfoot th').textContent(),'Итого');
      const date=await pane.locator('#dyDate').inputValue();
      const last=await pane.locator('#dyDate option').last().getAttribute('value');
      assert.notEqual(date,last);
      await pane.locator('#dyDate').selectOption(last);
      assert.equal(await pane.locator('#dyDate').inputValue(),last);
      await pane.locator('[data-day-copy]:enabled').waitFor();
      const dayValues=await matrix.locator('tbody tr').first().locator('td[data-xl-number]').evaluateAll(t=>t.map(x=>+x.dataset.xlNumber));
      const expected=await p.evaluate(()=>{
        const x=DATA.salons[0].dirs.find(x=>x.key==='phones');
        const base=x.plan/30*1.2; return [base+Math.max(0,x.plan/30-x.days[0].v)/4,x.days[0].v];
      });
      assert.deepEqual(dayValues.slice(0,2),expected.map(Math.round));
      assert.equal(await matrix.locator('thead th').filter({hasText:/^%$/}).count(),5);
      assert.equal(await matrix.locator(':scope > .xt').count(),0,'matrix owns copy/export, even when the general layout is off');
      assert.equal(await pane.getByRole('button',{name:'Копировать карточку',exact:true}).count(),1);
      assert.equal(await pane.getByRole('button',{name:'Экспорт',exact:true}).count(),1);
      if(width>=641)assert.equal(await pane.locator('[data-dtop="sum"]').evaluate(e=>getComputedStyle(e).whiteSpace),'nowrap');
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),true);
      if(width<600){
        const sc=matrix.locator('.dm-scroll');
        assert.equal(await matrix.locator('[data-dm-hint]').isVisible(),true);
        assert.equal(await matrix.locator('thead').evaluate(e=>getComputedStyle(e).position),'sticky');
        const col=matrix.locator('tbody tr th').first();
        const pos=(await col.boundingBox()).x;
        await sc.evaluate(e=>e.scrollLeft=200);
        assert.ok(await sc.evaluate(e=>e.scrollLeft>0));
        assert.ok(Math.abs((await col.boundingBox()).x-pos)<2);
        await sc.evaluate(e=>e.scrollLeft=0);
      }
      if(process.env.DAY_SCREENSHOTS){
        await p.evaluate(()=>scrollTo(0,0)); await p.screenshot({path:path.join(process.env.DAY_SCREENSHOTS,`day-${width}-${role}-${colorScheme}.png`)});
      }
      // Exercise the real screenshot path, including the columns beyond the mobile viewport.
      await p.evaluate(()=>{
        Object.defineProperty(navigator,'clipboard',{configurable:true,value:{write:async entries=>{
          const blob=await entries[0].getType('image/png'), bitmap=await createImageBitmap(blob);
          window.testDayClipboard={width:bitmap.width,bytes:blob.size};
        }}});
      });
      await pane.getByRole('button',{name:'Копировать карточку',exact:true}).click();
      await p.waitForFunction(()=>window.testDayClipboard?.bytes>10000);
      if(process.env.DAY_SCREENSHOTS&&width===390&&role==='tm'){
        const capture=await matrix.evaluate(async e=>await new Promise(async resolve=>{
          const fr=new FileReader();fr.onload=()=>resolve(fr.result.split(',')[1]);fr.readAsDataURL(await cardToBlob(e));
        }));
        await fs.writeFile(path.join(process.env.DAY_SCREENSHOTS,'full-daily-card.png'),Buffer.from(capture,'base64'));
      }
      const photo=await matrix.evaluate(async e=>{
        const sc=e.querySelector('.dm-scroll');
        sc.style.setProperty('max-height','76px','important'); sc.style.height='76px';
        sc.scrollTop=30;
        const overflow=sc.scrollHeight>sc.clientHeight, sticky=Math.abs(e.querySelector('thead').getBoundingClientRect().top-sc.getBoundingClientRect().top)<2;
        const blob=await cardToBlob(e), img=await createImageBitmap(blob);
        const info={client:sc.clientHeight,style:getComputedStyle(sc).maxHeight,ovY:getComputedStyle(sc).overflowY,width:img.width,fullWidth:sc.scrollWidth,height:img.height,fullHeight:sc.scrollHeight,bytes:blob.size,overflow,sticky};
        sc.style.removeProperty('max-height');sc.style.removeProperty('height');
        return info;
      });
      assert.ok(photo.bytes>10000&&photo.width>=photo.fullWidth*2&&photo.height>=photo.fullHeight*2&&photo.overflow&&photo.sticky,JSON.stringify(photo));
      const tableWidths=()=>matrix.locator('thead tr').last().locator('th').evaluateAll(nodes=>nodes.map(el=>Math.round(el.getBoundingClientRect().width)));
      const allWidths=await tableWidths();
      assert.equal(await matrix.locator('thead .dm-group small').count(),0,'direction names do not repeat units');
      assert.equal(await matrix.locator('tbody tr .dm-pct:not([data-tone])').count(),0);
      assert.equal(await matrix.locator('tbody tr .dm-pct').first().evaluate(e=>getComputedStyle(e).whiteSpace),'nowrap');
      const numericTypography=await matrix.locator('tbody tr').first().locator('td').evaluateAll(nodes=>nodes.map(n=>{
        const c=getComputedStyle(n);return [c.fontFamily,c.fontSize,c.fontWeight,c.fontVariantNumeric].join('|');
      }));
      assert.equal(new Set(numericTypography).size,1,'numeric typography does not change between metric columns');
      assert.match(numericTypography[0],/tabular-nums/);
      const shopOpt=(await pane.locator('#dySalon option').nth(1).getAttribute('value'));
      await pane.getByRole('combobox',{name:'Салон',exact:true}).selectOption(shopOpt);
      assert.equal(await matrix.locator('tbody tr').count(),1);
      assert.deepEqual(await tableWidths(),allWidths,'filtering salons must not resize metric columns');
      // A classic scrollbar must not consume extra column width when vertical overflow changes.
      const gutter=await matrix.evaluate(el=>{
        const sc=el.querySelector('.dm-scroll'), table=sc.querySelector('table');
        const measure=()=>({port:sc.clientWidth,cols:[...table.querySelectorAll('col')].map(c=>c.getBoundingClientRect().width)});
        const style=sc.getAttribute('style'), top=sc.scrollTop,left=sc.scrollLeft;
        try{
          const reserved=getComputedStyle(sc).scrollbarGutter, before=measure();
          sc.style.overflowY='scroll';
          return {reserved,before,forced:measure()};
        }finally{if(style===null)sc.removeAttribute('style');else sc.setAttribute('style',style);sc.scrollTop=top;sc.scrollLeft=left;}
      });
      assert.equal(gutter.reserved,'stable','reserve the classic scrollbar gutter in every theme');
      assert.deepEqual(gutter.forced,gutter.before,'forcing the vertical scrollbar must not shift metric columns');
      await pane.getByRole('button',{name:'За месяц'}).click();
      assert.equal(await pane.locator('.dy-desktop tbody tr').count(),1,'month does not broaden selected scope');
      if(role==='tm'){
        await pane.getByRole('button',{name:'План на день',exact:true}).click();
        assert.equal(await matrix.locator('thead th[colspan="1"]').count(),5);
        assert.equal(await matrix.locator('thead tr').count(),1,'plan-only table does not repeat the tab label');
        assert.equal(await pane.locator('[aria-label="Вкладки итогов дня"] button').count(),2);
        assert.equal(await matrix.locator('tbody tr').first().locator('td').count(),5);
        await pane.locator('#dyDate').selectOption(last);
        await pane.locator('[data-day-copy]:enabled').waitFor();
        assert.equal(Number(await matrix.locator('tbody td').first().getAttribute('data-xl-number')),Math.round(expected[0]));
        if(process.env.DAY_SCREENSHOTS&&width===390){
          await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.join(process.env.DAY_SCREENSHOTS,'day-plan-390.png')});
        }
      } else {
        await pane.getByRole('button',{name:'За день',exact:true}).click();
        assert.equal(await pane.locator('#dyDate').inputValue(),last,'switching tabs preserves date');
      }
      await pane.getByRole('button',{name:'Экспорт'}).click();
      const exp=pane.getByRole('group',{name:'Экспорт'});
      const download=p.waitForEvent('download');
      await exp.getByRole('button',{name:'Скачать Excel'}).click();
      const f=await download;
      assert.match(f.suggestedFilename(),/\.xls[x]?$/);
      assert.match(await fs.readFile(await f.path(),'utf8'),/Телефоны/);

      if(legacyLayout){
        await pane.getByRole('button',{name:'За день',exact:true}).click();
        await pane.getByRole('combobox',{name:'Салон',exact:true}).selectOption(shopOpt);
        await p.evaluate(d=>{
          DATA.lastCheck='02.'+d.slice(3)+' 10:52';
          const shop=DATA.salons[0], metric=shop.dirs.find(dir=>dir.key==='acc');
          const cell=metric?.days.find(row=>row.d===d);
          if(!cell)throw Error('Missing fixture accessory fact');
          cell.v=null;
        },last);
        await pane.locator('#dyDate').selectOption(last);
        const shown=matrix.locator('tbody tr').first().locator('td.dm-fact').nth(1);
        assert.equal(await shown.textContent(),'0','a sparse category in the screenshot layout reads as zero');
        assert.equal(await matrix.locator(':scope > .xt').count(),0);
      }

      if(process.env.DAY_SCREENSHOTS&&role==='tm'&&colorScheme===(width===390?'dark':'light')){
        await p.addStyleTag({content:'body.isdemo::after,#xtoast,#mnav{display:none!important}'});
        for(const [button,mode] of [['За день','day'],['План на день','plan']]){
          await pane.getByRole('button',{name:button,exact:true}).click();
          await pane.getByRole('combobox',{name:'Салон',exact:true}).selectOption('');
          const focusDate=await pane.locator('#dyDate').inputValue();
          await p.evaluate(({mode,focusDate})=>{
            const D=DayPresentation, day=Number(focusDate.slice(0,2));
            const sal=Array.from({length:11},(_,i)=>({name:'Салон '+String(i+1).padStart(2,'0'),dirs:D.keys.map((key,j)=>({
              key,days:[{d:focusDate,v:j===1&&i<2?(i===0?0:null):j===3?Math.max(0,6-i):Math.round((0.6+(i%6)*.12)*(14500-j*2800)+i*810)}]
            }))}));
            const sheetPlan={period:focusDate.slice(3),shops:sal.map((s,i)=>({
              name:s.name,directions:Object.fromEntries(D.keys.map((key,j)=>[
                key,Array.from({length:day},()=>({value:j===3?5+i%2:15000-j*2800+i*810+.35,verified:!(mode==='plan'&&key==='ins'&&i<5)}))
              ]))
            }))};
            const report=document.querySelector('#m-dayres [data-dy-report]');
            report.innerHTML=D.renderMatrix(D.matrix(sal,{mode,date:focusDate,sheetPlan,pastLoaded:true})).content;
            const port=report.querySelector('.dm-scroll'),hint=report.querySelector('[data-dm-hint]');
            hint.hidden=port.scrollWidth<=port.clientWidth+1;
          },{mode,focusDate});
          assert.equal(await matrix.locator('tbody tr').count(),11);
          if(mode==='day'){
            assert.equal(await matrix.locator('tbody tr').first().locator('td.dm-fact').nth(1).textContent(),'0');
            assert.equal(await matrix.locator('tbody tr').nth(1).locator('td.dm-fact').nth(1).textContent(),'0');
          }
          await pane.screenshot({path:path.join(process.env.DAY_SCREENSHOTS,`matrix-${mode}-${width}${legacyLayout?'-style':''}.png`)});
          if(mode==='plan'){
            assert.equal(await matrix.locator('thead tr').count(),1);
            assert.deepEqual(await matrix.locator('thead th').allTextContents(),['Салон','Телефоны','Аксессуары','Услуги','SIM','Страховки']);
            assert.equal(await matrix.locator('.dm-status').textContent(),'Предварительно: Страховки · 5 из 11');
            const exportPlan=await matrix.evaluate(async el=>{
              const port=el.querySelector('.dm-scroll');
              const metrics=()=>[...el.querySelectorAll('thead th')].slice(1).map(x=>Math.round(x.getBoundingClientRect().width));
              const widths=metrics();
              port.scrollLeft=port.scrollWidth;
              port.scrollTop=port.scrollHeight;
              const after=metrics(), expected=[port.scrollWidth,port.scrollHeight], scroll=[port.scrollLeft,port.scrollTop];
              const blob=await cardToBlob(el), img=await createImageBitmap(blob);
              const png=await new Promise((ok,fail)=>{
                const fr=new FileReader();fr.onload=()=>ok(fr.result.split(',')[1]);fr.onerror=fail;fr.readAsDataURL(blob);
              });
              return {png,width:img.width,height:img.height,scroll,widths,after,expected};
            });
            assert.deepEqual(exportPlan.widths,exportPlan.after);
            assert.ok(Math.max(...exportPlan.widths)-Math.min(...exportPlan.widths)<=1);
            assert.ok(exportPlan.width>=exportPlan.expected[0]*2&&exportPlan.height>=exportPlan.expected[1]*2);
            if(width<600)assert.ok(exportPlan.scroll[0]>0,'tested export with columns offscreen after scrolling');
            await fs.writeFile(path.join(process.env.DAY_SCREENSHOTS,`plan-share-${width}${legacyLayout?'-style':''}.png`),Buffer.from(exportPlan.png,'base64'));
          }

        }
      }
      if(width===320||width===1440){
        for(const mode of ['day','plan']){
          const fit=await pane.evaluate(async (host,mode)=>{
            const D=DayPresentation, date='01.12.2026';
            const shops=[0,1,2].map((i)=>({name:'Салон '+i,dirs:D.keys.map((key,j)=>({
              key,days:[{d:date,v:[[98765432.6,-123456789.6,0,8765432.4,9876543.5],[34567890.9,12345.6,0,33.2,-4.4],[15.2,45.1,100,0,8.7]][i][j]}]
            }))}));
            const sheetPlan={period:'12.2026',shops:shops.map((s,i)=>({
              name:s.name,directions:Object.fromEntries(D.keys.map((k,j)=>[k,j===4&&i===2?[]:[{
                value:[123456789.4,1.3,-87654321.6,99.4,34567890.6][j],verified:true
              }]]))
            }))};
            const report=host.querySelector('[data-dy-report]');
            report.innerHTML=D.renderMatrix(D.matrix(shops,{mode,date,sheetPlan,pastLoaded:true})).content;
            const card=report.querySelector('[data-day-matrix]'), sc=card.querySelector('.dm-scroll');
            const cells=[...card.querySelectorAll('td[data-xl-number]')];
            const violations=cells.flatMap(td=>{
              const bound=td.getBoundingClientRect(), style=getComputedStyle(td);
              const tree=document.createTreeWalker(td,NodeFilter.SHOW_TEXT);
              const bad=[];
              for(let n=tree.nextNode();n;n=tree.nextNode()){
                const r=document.createRange();r.selectNodeContents(n);
                if(r.getClientRects().length!==1||r.getBoundingClientRect().left<bound.left-.5||r.getBoundingClientRect().right>bound.right+.5)bad.push(n.textContent);
              }
              return style.whiteSpace==='nowrap'?bad:[...bad,'wrapping enabled'];
            });
            const w=sc.scrollWidth; sc.scrollLeft=w;
            const blob=await cardToBlob(card), img=await createImageBitmap(blob);
            const grid=tableGrid(card.querySelector('table'));
            return {violations,png:img.width,table:w,viewport:sc.clientWidth,xl:grid[1].slice(0,4)};
          },mode);
          assert.deepEqual(fit.violations,[],`long numeric cells stay inside one line (${mode}, ${width}px)`);
          assert.ok(fit.png>=fit.table*2,'PNG includes configured track widths after scrolling');
          assert.equal(fit.xl[1],123456789,'rounded plan remains numeric in Excel');
          if(mode==='day')assert.equal(fit.xl[2],98765433,'rounded fact remains numeric in Excel');
          if(width===320)assert.ok(fit.table>fit.viewport,'horizontal scroll keeps numeric tracks readable on mobile');
        }
      }
      assert.deepEqual(errors,[]);
      console.log('PASS '+role+' at '+width+'px '+colorScheme+' — grouped tables, date, sticky salon, plan permission, complete PNG and Excel');
      await ctx.close();
    }
  } finally { if(browser) await browser.close(); await new Promise(resolve=>server.close(resolve)); }
})().catch(err=>{console.error(err);process.exitCode=1;});

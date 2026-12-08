const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname,'..');
const MIME = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css'};
const own='Тестовый салон А', outside='Тестовый салон Б', person='Тестов Андрей';
(async()=>{
  const server=http.createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://127.0.0.1');
      const f=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(!f.startsWith(root+path.sep))throw Error('test server path');
      res.setHeader('content-type',MIME[path.extname(f)]||'application/octet-stream');
      res.end(await fs.readFile(f));
    }catch(_){res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({...(process.env.CHROMIUM ? {executablePath:process.env.CHROMIUM} : {}),args:['--no-sandbox']});
  try {
    for(const [role,width] of [['РТТ',320],['УТТ',1440]]) {
      const c=await browser.newContext({viewport:{width,height:900},hasTouch:width<600,reducedMotion:'reduce',serviceWorkers:'block'});
      let data, writes=[];
      const incoming={id:'incoming',tt:own,date:'07.12.2026',scen:'Обслуживание',key:'someone',fio:person,score:85,inSalon:true,mine:false,comment:'Входящий тестовый замер'};
      await c.route('**/*',async r=>{
        const url=r.request().url();
        if(url.startsWith(origin+'/'))return r.continue();
        if(!/^https:\/\/script\.google\.com\/macros\//.test(url)) return r.abort();
        const p=r.request().postDataJSON(); let payload={items:[]};
        if(p.action==='data')payload=data;
        if(p.action==='vmr_manual_get')payload={key:'test manager',tm:false,role,canSend:true,shops:[own],sendTargets:{salons:[own,outside],employees:[person,'Тестова Анна']},items:[incoming,...writes]};
        if(p.action==='vmr_manual_save'){
          writes.push({...p,id:'sent',score:100,mine:true,inSalon:false,key:'test manager',role});
          payload={ok:true,recipientMatched:true};
        }
        return r.fulfill({json:payload,headers:{'Access-Control-Allow-Origin':'*'}});
      });
      const p=await c.newPage(), errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await p.locator('#btnIntranet').click();
      await p.locator('[data-demo="manager"]').click();
      await p.waitForFunction(()=>DATA?.roleTitle==='РТТ');
      data=await p.evaluate(()=>DATA); data.roleTitle=role;
      await p.evaluate(()=>{localStorage.removeItem('demoMode');localStorage.setItem('token','fixture-token');localStorage.setItem('login','test manager');localStorage.setItem('theme:test manager',JSON.stringify({pre:'classic',scheme:'light',layout:true}));});
      await p.reload({waitUntil:'domcontentloaded'});
      await p.waitForFunction(r=>DATA?.roleTitle===r,role);
      const tasks=async()=>{
        await (width<600 ? p.locator('#mnav [data-mt="__tasks"]') : p.locator('#btnTasks')).click();
        await p.locator('#tasksModal [data-tk="vmr"]').click();
        await p.locator('[data-vmr-scope="assigned"]').click();
      };
      for (const [style,ios] of [['classic',null],['pixel','px'],['style','bk'],['comic','cm']]) {
        for(const scheme of ['light','dark']) {
          await p.evaluate(([style,ios,scheme])=>{ Object.assign(THEME,THEME_PRE.find(x=>x.id===style),{pre:style,layout:true,ios,scheme}); themeApply(false); },[style,ios,scheme]);
          await tasks();
          assert.equal(await p.locator('#tkDoVmr').count(),1);
          await p.getByText('Входящий тестовый замер').waitFor();
          await p.locator('#tkDoVmr').click();
          const salon=p.locator('#mvmTt'), fio=p.locator('#mvmFio');
          assert.equal(await salon.inputValue(),own);
          assert.equal(await fio.inputValue(),'');
          assert.equal(await p.locator('#mvmSave').isDisabled(),true);
          for(const el of [salon,fio]){
            const box=await el.boundingBox();
            assert.ok(box.width>120 && await el.evaluate(e=>e.offsetHeight)>=44 && box.x>=0 && box.x+box.width<=width+1,JSON.stringify(box));
          }
          await p.locator('#mvmX').click();
        }
      }
      await tasks();
      await p.locator('#tkDoVmr').click();
      await p.locator('#mvmTt').selectOption(outside);
      await p.locator('#mvmFio').selectOption(person);
      await p.locator('[data-mv="1"][data-v="1"]').click();
      await p.locator('#mvmCm').fill('Отправленный тестовый замер');
      await p.locator('#mvmSave').click();
      await p.locator('#mvmX').waitFor({state:'detached'});
      assert.equal(writes.length,1);
      assert.equal(writes[0].tt,outside);
      assert.equal(writes[0].fio,person);
      await tasks();
      await p.getByText('Входящий тестовый замер').waitFor();
      assert.equal(await p.getByText('Отправленный тестовый замер').count(),0);
      await p.locator('[data-vmr-scope="mine"]').click();
      await p.getByText('Отправленный тестовый замер').waitFor();
      assert.equal(await p.getByText('Входящий тестовый замер').count(),0);
      await p.locator('#tkDoVmr').click();
      await p.locator('#mvmTt').selectOption(outside);
      await p.locator('#mvmFio').selectOption(person);
      await p.locator('#mvmPreviousTarget').waitFor({state:'visible'});
      await p.keyboard.press('Escape');
      await p.locator('#mvmX').waitFor({state:'detached'});
      assert.deepEqual(errors,[]);
      console.log('PASS '+role+' '+width+'px: all 4 themes light/dark, external target saved, separate assigned and sent histories');
      await c.close();
    }
  }finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(err=>{console.error(err);process.exitCode=1;});

importScripts('reference-stream-sw.js?v=sha256-b292592abf428dd028707017d9a4542be6cf59e6bc69ebf2a26d3fe375a8e0da');
try { importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js'); } catch (e) {}   // push (OneSignal); без интернета оболочка работает как раньше
// Кэшируется только «оболочка» приложения. Данные таблиц (Apps Script) не кэшируются здесь —
// они хранятся в браузере самим приложением и обновляются раз в 30 минут.
const RELEASE = 'tm-reference6-stream';
const HOME = new URL('index.html', self.registration.scope);
const HOME_DIR = new URL('./', self.registration.scope);
const CACHE_PREFIX = 'super-prodazhnik-shell:' + HOME_DIR.pathname + ':';
const V = CACHE_PREFIX + RELEASE;
const SHELL = ['reference-stream-sw.js?v=sha256-b292592abf428dd028707017d9a4542be6cf59e6bc69ebf2a26d3fe375a8e0da', 'reference-stream.js?v=sha256-654fe99d83fd54933fc954affdfbb8474f863272c83149c86d9322ea98c889fe', 'reference-playback.js?v=sha256-3ced50888c7c0bd93c39f1821612827d9669e90d5575c422755e1bb5ab719637', 'reference-schema.js?v=sha256-3b5cc1f497bff1732a5483a9936a23706dc7abedd236fbe3ef22f373800495eb', 'reference-rich.js?v=sha256-593bd3475a05b883dd536ecd5cd80b45b60a4b53c5dccd5dba1f262a21ef7cd0', 'reference-upload.js?v=sha256-1093c82d832ff41f2199102d23724daaf67de44df7b9ee4ad9b4ae590339ff3d', 'reference-rich.css?v=sha256-df758fe7f99bdb73d913cda138e04ba65f83f39b5fb2f34ee8df27743a5eeae2', 'reference.js?v=sha256-31b49b982dbfd5a4935c56c12fe44d8415d247c60284f218504d64eab150674a', 'reference.css?v=sha256-249edc3482260582b46eb13b24a85cf6bd47d52f97aed8b11234a193fb0dc2a0', 'sea-battle.css?v=6','sea-battle.js?v=4', 'receipt-reasons.js?v=2', 'receipt-dashboard.css?v=receipt-review7', 'receipt-dashboard.js?v=device-split6', 'analytics-month-risk.css?v=1', 'analytics-month-risk.js?v=1', 'dropdown-theme.css?v=select-skin3', 'chart-pointer.js?v=chart-pointer1', 'chart-pointer.css?v=chart-pointer1', 'sales-details.css?v=1', 'recon-design.css?v=recon-design1', 'dl-protection.css?v=1', 'dl-protection.js?v=1', 'tm-tools.js?v=sl-standard1', 'tm-control-links.js?v=loader-motion2', 'receipt-quality.js?v=journal-warm1', 'salon-near.css?v=near-kukmor1', 'analytics-kpi-forecast.js?v=analytics-kpi1', 'report-buttons.css?v=action-rails1', 'card-layout.css?v=sha256-ac21b739c99e3240e4974497fc861ba33db95e4f9aa3693113390a70c5023c17', 'report-buttons.js?v=sha256-a9579e4fca722c73aaf6f8350d8c29e6ac4b947f6df344f753ab80172180a9b2', 'site-loader.css?v=sl-standard1', 'site-loader.js?v=sl-standard1', 'report-motion.css?v=report-motion3', 'report-motion.js?v=report-motion3', 'cards-compact.css?v=cards-comment2', 'cards-charts.css?v=chart-pointer1', 'cards-charts.js?v=sha256-2e59f6311ba3544b027136c44aa337a3a4d9fd80aca6b1ff30ebf7e0b56859c9', 'chart-copy.js?v=sha256-029f55668556633c3522bc7b4e4326884f3466fc5de52a2214a9fed0adb1d0da', 'site-spacing.css', 'attach-receipt-card.css?v=receipt-card2', 'attach-receipt-card.js?v=receipt-card1', 'tm-control-links.css?v=tm-control1', 'tm-control-access.css?v=access-controls1', 'tm-control-auth.css?v=mobile-controls1', 'tm-control-links.js?v=tm-control1', 'tm-control-access.js?v=tm-control1', 'tm-control-auth.js?v=sha256-837c832a38f7b501c68017a71d5ad6d5db1878c009cf5beec40a0e18ddf6b64f', 'tm-period.css?v=chart-pointer1', 'tm-period.js?v=chart-pointer1', 'chart-copy.css?v=chart-actions1', 'tm-analytics.css?v=analytics-kpi1', 'tm-bonus-overview.css?v=tm-v3-1', 'report-density.css?v=reports-compact2', 'seller-desktop.css?v=sidebar26', 'button-theme.css?v=compact-actions1', 'button-theme.css?v=menu-photo1', 'button-theme.css', 'seller-rating.css?v=mobile-parity1', 'profile-avatars.js?v=avatar-welcome2', 'profile-avatars.js', 'profile-avatars.css?v=menu-photo1', 'profile-avatars.css', 'seller-bonus.js?v=chart-pointer1', 'seller-bonus.css', 'seller-salon.js', 'seller-salon.css', 'theme-forecast.js', 'theme-forecast.css', 'theme-screen-transition.js', 'theme-screen-transition.css', './', 'theme-attach.js?v=receipt-card1', 'theme-attach.js', 'theme-attach.css', 'index.html', 'tm-tools.css?v=mobile-controls1', 'chart-daily.js?v=daily-plan1', 'chart-theme.css?v=daily-plan1', 'chart-theme.css', 'chart-theme.js?v=sha256-34fdbce7ad2f65c1875439680615b0391e6777e301ab6576e2d7ae5117707fd2', 'pivot-core.js', 'tm-tools.js', 'saved-slices.js', 'receipt-quality.js', 'receipt-quality.css', 'vmr-offline.js?v=role-targets1', 'vmr-offline.js', 'vmr-workflow.js?v=sl-report-all1', 'vmr-workflow.css', 'vmr-presentation.css', 'day-presentation.css?v=matrix-nowrap1', 'day-presentation.js?v=matrix-nowrap1', 'day-sheet-calculator.js?v=1', 'tasks-presentation.css', 'renewed-theme.css', 'theme-dl.js', 'theme-dl.css?v=action-rails1', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'icons/icon-maskable-512.png'];
// Opt in only explicitly content-addressed shell files. Ordinary ?v= labels can be reused.
const SEALED = new Set(SHELL.filter(asset => /\?v=sha256-[a-f0-9]{64}$/.test(asset))
  .map(asset => new URL(asset,self.registration.scope).href));
self.addEventListener('install', e => { e.waitUntil((async()=>{
  const shell=await caches.open(V);
  // A Pages rollout (including the HTTP cache) can briefly serve mixed releases.
  // Don't activate or remove the offline copy until the complete new shell is ready.
  await shell.addAll([...new Set(SHELL)].map(file=>new Request(new URL(file,HOME_DIR),{cache:'reload'})));
  const page=await shell.match(HOME.href);
  if(!page||(await page.text()).indexOf('<meta name="app-release" content="'+RELEASE+'">')<0)throw Error('Shell release not ready');
  for(const url of SEALED){
    const asset=await shell.match(url);
    if(!asset)throw Error('Shell asset missing');
    const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await asset.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
    if(actual!==new URL(url).searchParams.get('v').slice(7))throw Error('Shell asset not ready');
  }
  await self.skipWaiting();
})()); });
async function ownsLegacyCache(key){
  // Historic TM keys sometimes had a release label before the project name.
  // Require our exact start page as well: Cache Storage is shared by the origin.
  if(key.startsWith('super-prodazhnik-shell:')||!/(^|-)super-prodazhnik-/.test(key))return false;
  const cache=await caches.open(key);
  return !!(await cache.match(HOME.href)||await cache.match(HOME_DIR.href));
}
self.addEventListener('activate', e => {
  e.waitUntil((async()=>{
    const keys=(await caches.keys()).filter(k=>k!==V);
    const expired=(await Promise.all(keys.map(async k=>(k.startsWith(CACHE_PREFIX)||await ownsLegacyCache(k))?k:null))).filter(Boolean);
    await Promise.all(expired.map(k=>caches.delete(k)));
    await self.clients.claim();
    if(expired.length){
      const windows=await self.clients.matchAll({type:'window'});
      windows.filter(client=>client.url.startsWith(HOME_DIR.href)).forEach(client=>{
        client.postMessage('shell-updated'); // Compat with a tab still running the previous app.
        client.postMessage({type:'shell-activated',release:RELEASE});
      });
    }
  })());
});
// One canonical cache slot for the homepage and historic ?v= shortcuts.
// Keep the fast cached ordinary entry; explicit version links give the network
// a short head start so they don't just reopen an old shell.
let SHELL_NEW = Promise.resolve(false);
self.addEventListener('fetch', e => {
  if(globalThis.ReferenceStreamSw?.handle(e))return;
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin)return;
  const isShell=r.mode==='navigate'||/index\.html$|\/$/.test(u.pathname);
  const isHome=isShell&&(u.pathname===HOME.pathname||u.pathname===HOME_DIR.pathname);
  const slot=isHome?HOME.href:r;
  const preferNetwork=isHome&&r.mode==='navigate'&&u.searchParams.has('v');
  e.respondWith(caches.open(V).then(async c=>{
    const hit=await c.match(slot);
    if(hit&&!isShell&&SEALED.has(u.href))return hit;
    let changed=false;
    const net=fetch(r,{cache:'no-cache'}).then(async res=>{
      // Do not write a later (or rolled-back) HTML into the current release cache.
      if(isHome&&res?.ok&&typeof res.text==='function'&&!(await res.clone().text()).includes('<meta name="app-release" content="'+RELEASE+'">'))return null;
      if(res?.ok){
        const sig=x=>x&&(x.headers.get('etag')||x.headers.get('last-modified')||x.headers.get('content-length')||'');
        changed=!!hit&&sig(hit)!==sig(res);
        try{await c.put(slot,res.clone());}catch(_){}
      }
      return res;
    }).catch(()=>null);
    const signal=isShell?net.then(()=>changed):null;
    if(signal)SHELL_NEW=signal;
    if(hit){
      e.waitUntil(net);
      if(!preferNetwork)return hit;
      let timer;
      const fresh=await Promise.race([net,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),850);})]);
      clearTimeout(timer);
      if(fresh?.ok&&SHELL_NEW===signal)SHELL_NEW=Promise.resolve(false);
      return fresh?.ok?fresh:hit;
    }
    return (await net)||(isShell?await c.match(HOME.href):null)||Response.error();
  }));
});
self.addEventListener('message', e => { if (e.data === 'hello' && e.source) e.waitUntil(SHELL_NEW.then(ch => { if (ch) e.source.postMessage('shell-updated'); })); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./'))); });

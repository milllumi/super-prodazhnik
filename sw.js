try { importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js'); } catch (e) {}   // push (OneSignal); без интернета оболочка работает как раньше
// Кэшируется только «оболочка» приложения. Данные таблиц (Apps Script) не кэшируются здесь —
// они хранятся в браузере самим приложением и обновляются раз в 30 минут.
const V = 'staging-integration-20261212-3-menu-focus2';
const SHELL = ['design-transfer-123.css?v=stage-20261212-1', 'rut-calculator.js?v=rut7b1', 'rut-calculator.css?v=rut7b1', 'receipt-reasons.js?v=2', 'receipt-dashboard.css?v=receipt-review7', 'receipt-dashboard.js?v=device-split6', 'analytics-month-risk.css?v=stage-20261212-1', 'analytics-month-risk.js?v=1', 'dropdown-theme.css?v=stage-20261212-1', 'chart-pointer.js?v=stage-20261212-1', 'chart-pointer.css?v=stage-20261212-1', 'sales-details.css?v=1', 'recon-design.css?v=recon-design1', 'dl-protection.css?v=1', 'dl-protection.js?v=1', 'tm-tools.js?v=sl-standard1', 'tm-control-links.js?v=loader-motion2', 'receipt-quality.js?v=journal-warm1', 'salon-near.css?v=near-kukmor1', 'analytics-kpi-forecast.js?v=audit1', 'report-buttons.css?v=stage-20261212-1', 'card-layout.css?v=stage-20261212-1', 'report-buttons.js?v=stage-20261212-3-menu-focus2', 'site-loader.css?v=stage-20261212-1', 'site-loader.js?v=stage-20261212-2', 'report-motion.css?v=report-motion3', 'report-motion.js?v=stage-20261212-1', 'cards-compact.css?v=stage-20261212-1', 'cards-charts.css?v=stage-20261212-1', 'cards-charts.js?v=stage-20261212-1', 'chart-copy.js?v=stage-20261212-1', 'site-spacing.css', 'attach-receipt-card.css?v=receipt-card2', 'attach-receipt-card.js?v=receipt-card1', 'tm-control-links.css?v=tm-control1', 'tm-control-access.css?v=access-controls1', 'tm-control-auth.css?v=mobile-controls1', 'tm-control-links.js?v=tm-control1', 'tm-control-access.js?v=tm-control1', 'tm-control-auth.js?v=chart-pointer1', 'tm-period.css?v=stage-20261212-1', 'tm-period.js?v=stage-20261212-1', 'chart-copy.css?v=chart-actions1', 'chart-copy.js?v=stage-20261212-1', 'tm-analytics.css?v=stage-20261212-1', 'tm-bonus-overview.css?v=stage-20261212-1', 'report-density.css?v=stage-20261212-1', 'seller-desktop.css?v=stage-20261212-1', 'button-theme.css?v=compact-actions1', 'button-theme.css?v=menu-photo1', 'button-theme.css', 'seller-rating.css?v=stage-20261212-1', 'profile-avatars.js?v=stage-20261212-1', 'profile-avatars.js?v=stage-20261212-1', 'profile-avatars.css?v=menu-photo1', 'profile-avatars.css', 'seller-bonus.js?v=chart-pointer1', 'seller-bonus.css', 'seller-salon.js', 'seller-salon.css', 'theme-forecast.js', 'theme-forecast.css?v=audit5', 'theme-screen-transition.js', 'theme-screen-transition.css', './', 'theme-attach.js?v=receipt-card1', 'theme-attach.js', 'theme-attach.css?v=stage-20261212-1', 'index.html', 'tm-tools.css?v=mobile-controls1', 'chart-daily.js?v=daily-plan1', 'chart-theme.css?v=daily-plan1', 'chart-theme.css', 'chart-theme.js?v=sha256-34fdbce7ad2f65c1875439680615b0391e6777e301ab6576e2d7ae5117707fd2', 'pivot-core.js', 'tm-tools.js', 'saved-slices.js', 'receipt-quality.js', 'receipt-quality.css', 'vmr-offline.js?v=role-targets1', 'vmr-offline.js', 'vmr-workflow.js?v=sl-report-all1', 'vmr-workflow.css', 'vmr-presentation.css?v=stage-20261212-1', 'day-presentation.css?v=matrix-nowrap1', 'day-presentation.js?v=stage-20261212-1', 'day-sheet-calculator.js?v=audit2', 'tasks-presentation.css?v=stage-20261212-1', 'renewed-theme.css', 'theme-dl.js', 'theme-dl.css?v=action-rails1', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'icons/icon-maskable-512.png'];
// Opt in only explicitly content-addressed shell files. Ordinary ?v= labels can be reused.
const SEALED = new Set(SHELL.filter(asset => /\?v=sha256-[a-f0-9]{64}$/.test(asset))
  .map(asset => new URL(asset,self.registration.scope).href));
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
const HOME = new URL('index.html', self.registration.scope);
const HOME_DIR = new URL('./', self.registration.scope);
self.addEventListener('activate', e => {
  e.waitUntil((async()=>{
    const expired=(await caches.keys()).filter(k=>k!==V&&k.startsWith('super-prodazhnik-'));
    await Promise.all(expired.map(k=>caches.delete(k)));
    await self.clients.claim();
    if(expired.length){
      const windows=await self.clients.matchAll({type:'window'});
      windows.filter(client=>client.url.startsWith(HOME_DIR.href)).forEach(client=>client.postMessage('shell-updated'));
    }
  })());
});
// One canonical cache slot for the homepage and historic ?v= shortcuts.
// Keep the fast cached ordinary entry; explicit version links give the network
// a short head start so they don't just reopen an old shell.
let SHELL_NEW = Promise.resolve(false);
self.addEventListener('fetch', e => {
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

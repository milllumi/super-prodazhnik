try { importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js'); } catch (e) {}   // push (OneSignal); без интернета оболочка работает как раньше
// Кэшируется только «оболочка» приложения. Данные таблиц (Apps Script) не кэшируются здесь —
// они хранятся в браузере самим приложением и обновляются раз в 30 минут.
const V = 'design123-13-loader-idle1-compact-actions1-super-prodazhnik-receipt-quality-2026-12-06-1-vmr-ui-day2-tasks1-renewed1-theme-screen-wipe1-layout-addon1-seller-salon1-seller-bonus1-profile-avatars1-seller-rating1-tm-filter1-review-filters1-controls-theme1-tm-operator2-avatar-rating2-menu-photo2-seller-nav1-seller-rail1-seller-guide1-daily-plan1-unified-nav1-sidebar26-report-compact1-tm-v3-1-analytics1-chart-png1-chart-actions1-tm-period1-tm-control1-receipt-card1-site-spacing1-cards-chart1-cards-compact1-analytics-staff2-report-motion2-forecast-salon1-loader-motion2-cards-comment2-analytics-v5-report-buttons1-analytics-kpi1-near-aligned1-near-kukmor1-cards-zero1-cards-metric2-controls-followup2-project-qa1-boot-greeting1-load-life1-sl-motion-v6-access-controls1-auth-spacing1-sl-report-all1-dl-protection1-cards-trend1-recon-design1-report-action-rails1-sales-details1-avatar-welcome2-select-theme1-leader-theme1-chart-pointer1-login-clean1-forecast-in-analytics1-report-reuse1-report-fixes2-vmr-speed3-journal-pages1-startup-lite4-tariff-catalog1-journal-sheet1-journal-local1-journal-warm1-direct-login1-entry-load1-mobile-parity1-mobile-controls1-mobile-state1-details-recovery1-login-motion1-entry-neon19-receipt-dashboard1-sl-standard1-attach-dash2-promo-reasons4-drill-points5-device-split6-receipt-review7-vmr-role-targets1-day-matrix1-sheet-plan1-card-rails1-matrix-compact2-fact1-select-center2-clarity1-day-wait-nowrap1-chart-frame1-theme-idle1-mobile-dots1-chart-pointer-title2-tm-axis2-avatar-batch1-overflow2-cards-lifecycle1-report-loader1-hero-grade1-comic-news1-analytics-headline1-comic-notif-focus1-notif-footer1-dropdown-wrap1-theme-header1-modal-scroll1-receipt-form1-receipt-values1-risk-values1-day-gutter1-kpi-rail1-chart-tip-scroll1-route-cue1-loader-detach1-nav-focus1-route-context1-menu-lifecycle1-chart-context1-cards-refresh1-avatar-batch2-export-context1-boot-owner1-task-modal1-menu-focus2';
const SHELL = ['design-transfer-123.css?v=design123-24', 'receipt-reasons.js?v=2', 'receipt-dashboard.css?v=receipt-review7', 'receipt-dashboard.js?v=device-split6', 'analytics-month-risk.css?v=design123-1', 'analytics-month-risk.js?v=1', 'dropdown-theme.css?v=design123-1', 'chart-pointer.js?v=chart-context1', 'chart-pointer.css?v=chart-pointer-scroll1', 'sales-details.css?v=1', 'recon-design.css?v=recon-design1', 'dl-protection.css?v=1', 'dl-protection.js?v=1', 'tm-tools.js?v=sl-standard1', 'tm-control-links.js?v=loader-motion2', 'receipt-quality.js?v=journal-warm1', 'salon-near.css?v=near-kukmor1', 'analytics-kpi-forecast.js?v=analytics-kpi1', 'report-buttons.css?v=design123-1', 'card-layout.css?v=design123-4', 'report-buttons.js?v=menu-focus2', 'site-loader.css?v=design123-2', 'site-loader.js?v=boot-owner1', 'report-motion.css?v=report-motion3', 'report-motion.js?v=report-motion5', 'cards-compact.css?v=design123-1', 'cards-charts.css?v=design123-1', 'cards-charts.js?v=cards-refresh1', 'chart-copy.js?v=export-context1', 'site-spacing.css', 'attach-receipt-card.css?v=receipt-card2', 'attach-receipt-card.js?v=receipt-card1', 'tm-control-links.css?v=tm-control1', 'tm-control-access.css?v=access-controls1', 'tm-control-auth.css?v=mobile-controls1', 'tm-control-links.js?v=tm-control1', 'tm-control-access.js?v=tm-control1', 'tm-control-auth.js?v=chart-pointer1', 'tm-period.css?v=design123-axis2', 'tm-period.js?v=design123-axis2', 'chart-copy.css?v=chart-actions1', 'chart-copy.js?v=export-context1', 'tm-analytics.css?v=design123-2', 'tm-bonus-overview.css?v=design123-1', 'report-density.css?v=design123-1', 'seller-desktop.css?v=design123-1', 'button-theme.css?v=compact-actions1', 'button-theme.css?v=menu-photo1', 'button-theme.css', 'seller-rating.css?v=design123-1', 'profile-avatars.js?v=avatar-batch2', 'profile-avatars.js', 'profile-avatars.css?v=menu-photo1', 'profile-avatars.css', 'seller-bonus.js?v=chart-pointer1', 'seller-bonus.css', 'seller-salon.js', 'seller-salon.css', 'theme-forecast.js', 'theme-forecast.css?v=design123-1', 'theme-screen-transition.js', 'theme-screen-transition.css', './', 'theme-attach.js?v=receipt-card1', 'theme-attach.js', 'theme-attach.css?v=design123-1', 'index.html', 'tm-tools.css?v=mobile-controls1', 'chart-daily.js?v=daily-plan1', 'chart-theme.css?v=daily-plan1', 'chart-theme.css', 'chart-theme.js?v=sha256-34fdbce7ad2f65c1875439680615b0391e6777e301ab6576e2d7ae5117707fd2', 'pivot-core.js', 'tm-tools.js', 'saved-slices.js', 'receipt-quality.js', 'receipt-quality.css', 'vmr-offline.js?v=role-targets1', 'vmr-offline.js', 'vmr-workflow.js?v=sl-report-all1', 'vmr-workflow.css', 'vmr-presentation.css?v=design123-1', 'day-presentation.css?v=matrix-nowrap1', 'day-presentation.js?v=design123-2', 'day-sheet-calculator.js?v=1', 'tasks-presentation.css?v=design123-1', 'renewed-theme.css', 'theme-dl.js', 'theme-dl.css?v=action-rails1', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'icons/icon-maskable-512.png'];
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

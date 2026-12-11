'use strict';
const cp=require('node:child_process');
const EXCLUDED=new Set(['tests/release-notice-preflight.cjs','tests/design-transfer-visual.cjs']);
const SHARDS=16;
// Approximate seconds from run 48634189401, commit 70c6d418; PASS/FAIL status is not reused as acceptance.
const seed=`all-report-loading-browser 17
analytics-kpi-backend 1
analytics-kpi-forecast-browser 6
analytics-kpi-forecast 1
approved-fixes 1 F
attach-receipt-card-browser 13
avatar-backend 1 F
avatar-first-login 7 F
button-theme-browser 6 F
card-layout-browser 4 F
cards-charts-browser 13 F
cards-compact-browser 6 F
cards-ranked-browser 7 F
cards-zero-backend 1
chart-copy-browser 10
chart-daily-browser 10 F
chart-daily 1
chart-pointer-browser 14 F
daily-report-loading-browser 15
daily-sheet-plan 1
day-matrix 1
day-presentation-browser 3 F
day-presentation 1
day-sheet-client 1
desktop-header-browser 30
details-offline-browser 10 F
dl-protection-browser 29 F
dropdown-theme-browser 31
entry-load-browser 3
home-browser 9 F
kukmor-near-browser 21
kukmor-near 1
leader-theme-browser 8 F
load-lifecycle-browser 8
local-browser 1 F
local-employee-vmr 2 F
login-form-browser 7
login-motion-browser 9
manual-vmr-alert-browser 9 F
manual-vmr-digest 1
mobile-controls-browser 13
mobile-report-state-browser 23
native-select-theme-browser 23
news-gate-lite 1
operator-bonus-browser 3
operator-bonus 1
phone-only-receipts 1
profile-avatars-browser 33 F
rating-avatars-browser 10 F
receipt-dashboard-browser 73
receipt-dashboard 1
receipt-device-split 1
receipt-drill-controls 2
receipt-quality-browser 5
receipt-quality-local-browser 2
receipt-quality-snapshot-browser 2
receipt-quality-warm-browser 1
receipt-quality 1
receipt-role-scope 1
recent-features 1
recon-design-browser 35 F
release-notice 1
release-probe 1 F
release-push-browser-unit 1
renewed-theme-browser 3 F
report-action-geometry-browser 11 F
report-button-policy 1
report-buttons-browser 13
report-card-contract 1
report-density-browser 13
report-excel-raw-browser 3
report-loader-browser 30
report-motion-browser 36
report-reuse-browser 5
reports-compact-browser 8 F
sales-details-browser 18
salon-near-browser 27
saved-slices-browser 10 F
saved-slices 1
scoped-report-cache-backend 1
scoped-report-cache-browser 12
seller-bonus-browser 9
seller-navigation-browser 25
seller-rating-browser 34 F
seller-salon-browser 6
shell-dialog-browser 8
site-loader-browser 11
site-regression 1 F
site-spacing-browser 10 F
start-render-browser 10
startup-attach-cache 1 F
startup-lightweight-browser 2
sw-sealed-assets 1
tariff-catalog-browser 3
tariffs-fresh 1
tasks-presentation-browser 12 F
theme-attach-browser 10 F
theme-forecast-browser 18
theme-screen-transition-browser 16
tm-analytics-browser 12
tm-analytics-v5-browser 13
tm-control-access-browser 10 F
tm-control-access-layout-browser 54
tm-control-auth-browser 16
tm-control-links-browser 6
tm-period-browser 10 F
tm-tools-states 1 F
tmb-vmr-browser 5
tmb-vmr-ratio 1
vmr-compact-delivery 1
vmr-history-filters 1
vmr-history 1
vmr-offline-browser 32 F
vmr-offline 1
vmr-pivot-filters 1
vmr-presentation-browser 12
vmr-role-targets-browser 48 F
vmr-save 1
vmr-source-speed-browser 5
vmr-threshold 1 F
vmr-tm-default-browser 12
vmr-unified 1 F
vmr-ux 9 F
vmr-workflow-browser 9 F
vmr-workflow 1`;
const historical=new Map(seed.split('\n').map(line=>{const [name,seconds,fail]=line.split(' ');return [`tests/${name}.cjs`,{seconds:Number(seconds),fail:!!fail}];}));
function estimate(file){
  const h=historical.get(file),browser=/(browser|vmr-ux|receipt-device-split|receipt-drill-controls)/.test(file);
  if(!h)return browser?180:5;
  return h.fail?Math.max(h.seconds,browser?30:5):h.seconds;
}
function inventory(files){
  const list=files.filter(f=>!EXCLUDED.has(f)).sort();
  if(!list.length||new Set(list).size!==list.length||list.some(f=>!/^tests\/[A-Za-z0-9_./-]+\.cjs$/.test(f)))throw Error('Invalid or empty tracked suite inventory');
  return list;
}
function plan(files){
  const list=inventory(files),loads=Array(SHARDS).fill(0),rows=[];
  for(const file of [...list].sort((a,b)=>estimate(b)-estimate(a)||(a<b?-1:a>b?1:0))){
    const shard=loads.indexOf(Math.min(...loads)),weight=estimate(file);
    loads[shard]+=weight;rows.push({shard,weight,file});
  }
  return {rows,loads};
}
function tracked(){return cp.execFileSync('git',['ls-files','-z','--','tests/*.cjs'],{encoding:'utf8'}).split('\0').filter(Boolean);}
if(require.main===module){
  const {rows}=plan(tracked());
  process.stdout.write(rows.map(r=>`${r.shard}\t${r.weight}\t${r.file}\n`).join(''));
}
module.exports={plan,inventory,estimate,tracked,SHARDS,historical};

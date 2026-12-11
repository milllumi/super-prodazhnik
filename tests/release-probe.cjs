const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({ContentService:{
  MimeType:{JSON:'json'},createTextOutput(text){ return {text,setMimeType(mime){this.mime=mime;return this;}}; }
}});
const root=path.resolve(__dirname,'..');
vm.runInContext(fs.readFileSync(path.join(root,'Code.gs'),'utf8'), context);
assert.equal(context.doGet().text,'ok','legacy health check');
assert.equal(context.doGet({parameter:{release:'0'}}).text,'ok');
const res=context.doGet({parameter:{release:'1'}});
assert.equal(res.mime,'json');
assert.deepEqual(JSON.parse(res.text),{release:'receipt-quality-2026-12-06-1-avatars1-tmbonus1-rating2-analytics1-notice1',build:'journal-warm-2026-12-07-v1'});
const meta=JSON.parse(fs.readFileSync(path.join(root,'release-notice.json'),'utf8'));
const descriptor=vm.runInContext('ACTIVE_RELEASE_NOTICE_',context);
assert.equal(JSON.parse(res.text).release,meta.backend,'Pages and backend marker must agree');
assert.equal(descriptor.id,meta.announcement);
assert.equal(descriptor.releaseDate,meta.releaseDate);
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(html.includes('https://script.google.com/macros/s/'),'existing server remains configured');
assert.match(fs.readFileSync(path.join(root,'sw.js'),'utf8'),/receipt-quality-2026-12-06-1/);
console.log('PASS read-only release probe and cache version');

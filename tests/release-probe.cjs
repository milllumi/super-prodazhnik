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
assert.deepEqual(JSON.parse(res.text),{release:'receipt-quality-2026-12-06-1-avatars1-tmbonus1-rating2'});
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(html.includes('https://script.google.com/macros/s/'),'existing server remains configured');
assert.match(fs.readFileSync(path.join(root,'sw.js'),'utf8'),/receipt-quality-2026-12-06-1/);
console.log('PASS read-only release probe and cache version');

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
assert.deepEqual(JSON.parse(res.text),require('./fixtures/release-contract.json').expected);
const meta=JSON.parse(fs.readFileSync(path.join(root,'release-notice.json'),'utf8'));
const descriptor=vm.runInContext('ACTIVE_RELEASE_NOTICE_',context);
assert.equal(JSON.parse(res.text).release,meta.backend,'Pages and backend marker must agree');
assert.equal(descriptor.id,meta.announcement);
assert.equal(descriptor.releaseDate,meta.releaseDate);
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
assert.ok(html.includes('https://script.google.com/macros/s/'),'existing server remains configured');
const fixture=require('./fixtures/release-contract.json'),sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const version=sw.match(/^const V = '([^']+)';$/m);assert.ok(version,'explicit cache version');
if(version[1].startsWith('staging-integration-')){
  assert.equal(version[1],fixture.stagingCache,'exact approved isolated candidate cache identity');
  const shell=sw.match(/^const SHELL = \[(.*)\];$/m);assert.ok(shell,'explicit shell inventory');
  const refs=[...shell[1].matchAll(/'([^']+)'/g)].map(m=>m[1]);
  const button=html.match(/<script src="(report-buttons\.js\?v=[^"]+)"><\/script>/);assert.ok(button);
  assert.equal(refs.filter(x=>x.startsWith('report-buttons.js?')).length,1);
  assert.ok(refs.includes(button[1]),'exact HTML/SW resource version parity');
}else assert.ok(version[1].includes(fixture.historicalCacheMarker),'historical cache family');
assert.equal(context.doGet({parameter:{release:'true'}}).text,'ok','only exact release=1 opts in');
console.log('PASS read-only release probe and cache version');

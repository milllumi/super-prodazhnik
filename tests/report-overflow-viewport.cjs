const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','report-buttons.js'),'utf8');
function run(spec){
 const vp={offsetLeft:spec.x||0,offsetTop:spec.y||0,width:spec.w,height:spec.h,addEventListener(){}};
 const listeners={},doc={documentElement:{clientWidth:320},addEventListener(k,f){(listeners[k]??=[]).push(f)}};
 const rect={...spec.r},attrs={};let handler,focus=-1;
 const trigger={id:'more',isConnected:true,matches:()=>false,closest:()=>null,getClientRects:()=>[rect],classList:{add(){}},getBoundingClientRect:()=>rect,hasAttribute:k=>k in attrs,setAttribute:(k,v)=>attrs[k]=v,getAttribute:k=>attrs[k],addEventListener:(k,f)=>handler=f};
 const panel={id:'panel',isConnected:true,closest:()=>null,hidden:true,style:{},classList:{add(){}},hasAttribute:()=>false,setAttribute(){},contains:t=>items.includes(t),scrollHeight:220,scrollTop:0,clientTop:1,
 get offsetWidth(){return Math.min(245,304,parseFloat(this.style.maxWidth)||Infinity)},get offsetHeight(){return Math.min(220,parseFloat(this.style.maxHeight)||Infinity)},get clientHeight(){return this.offsetHeight-2},getBoundingClientRect(){const t=parseFloat(this.style.top)||0;return {top:t,bottom:t+this.offsetHeight}},querySelectorAll:()=>items};
 const items=Array.from({length:5},(_,i)=>({isConnected:true,matches:()=>false,closest:()=>null,getClientRects:()=>panel.hidden?[]:[{}],focus(){focus=i},getBoundingClientRect(){const top=panel.getBoundingClientRect().top+1+i*44-panel.scrollTop;return {top,bottom:top+44}}}));
 class Observer{observe(){}disconnect(){}}
 const av=new Function('document','window','innerHeight','globalThis','Node','getComputedStyle','MutationObserver',source+'\nreturn globalThis.ReportButtons;')(doc,{visualViewport:vp,addEventListener(){}},900,{},Object,()=>({visibility:'visible'}),Observer);
 av.register(trigger,panel);handler({detail:0});
 if(spec.keyboard&&!panel.hidden)listeners.keydown[0]({key:'End',target:items[0],preventDefault(){},stopPropagation(){}});
 const x=parseFloat(panel.style.left),y=parseFloat(panel.style.top),bounds=panel.hidden||x>=vp.offsetLeft&&y>=vp.offsetTop&&x+panel.offsetWidth<=vp.offsetLeft+vp.width&&y+panel.offsetHeight<=vp.offsetTop+vp.height;
 const last=items[4].getBoundingClientRect(),pr=panel.getBoundingClientRect();
 assert.equal(panel.hidden,!!spec.off,spec.name+' open state');
 assert.ok(bounds,spec.name+' viewport bounds');
 assert.equal(attrs['aria-expanded'],String(!panel.hidden));
 if(spec.keyboard){assert.equal(focus,4);assert.ok(last.bottom<=pr.bottom&&last.top>=pr.top,'focused choice is visible');}
 console.log('PASS',spec.name);
}
[
 {name:'ordinary viewport',w:320,h:500,r:{left:250,right:294,top:420,bottom:464}},
 {name:'zoomed visual viewport',w:160,h:240,x:100,y:200,r:{left:210,right:254,top:290,bottom:334}},
 {name:'short visual viewport',w:320,h:90,r:{left:250,right:294,top:23,bottom:67}},
 {name:'anchor outside visible area',w:320,h:200,y:300,r:{left:250,right:294,top:100,bottom:144},off:true},
 {name:'keyboard End in scrollable menu',w:320,h:200,r:{left:250,right:294,top:5,bottom:49},keyboard:true}
].forEach(run);

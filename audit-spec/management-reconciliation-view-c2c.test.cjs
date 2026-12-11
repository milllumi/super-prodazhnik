'use strict';
const view=require('./management-reconciliation-view-c2c.cjs'),client=require('./management-reconciliation-client-c2c.cjs'),adapter=require('./management-reconciliation-export-c2c.cjs'),{reconcile}=require('./management-reconciliation-refs-c2a.cjs');
 function fixture(role,canPlan,cutoff,mode,seed,actions={chart:true,card:true,text:true,xlsx:true},override=null){
  const own=[{code:"A",label:"Тест А"},{code:"B",label:"Тест Б"}],near=role==="TM"?[]:[{code:"C",label:"Тест В",parent:"A"}];
  const e={role,period:"2026-12",cutoff,canPlan,own,near,actions};
  const s={role,period:e.period,asOf:"2026-12-11",cutoff,canPlan,own:own.map(x=>x.code),near:near.map(({code,parent})=>({code,parent}))};
  const auth={role,period:s.period,asOf:s.asOf,own:s.own,canPlan,nearGrants:s.near.map(x=>({...x,relation:"same-address-other-brand",allowed:true}))};
  const codes=[...s.own,...s.near.map(x=>x.code)];
  const source=(k,scalar=false)=>{const status=mode==="stale"&&["traffic","simOp","inactive","active","planConv"].includes(k)?k==="traffic"||scalar?"undated":"stale":"dated";return {status,period:status==="dated"?s.period:status==="stale"?"2026-10":null,asOf:status==="dated"?s.asOf:null,throughDay:status==="dated"?cutoff:0,revision:"private-test-revision",rows:codes.map((code,j)=>({code,identity:"exact",values:Array.from({length:scalar?1:cutoff},(_,i)=>status!=="dated"?null:mode==="partial"&&(i+j+seed)%4===0?null:scalar?seed%2===0?0:10: k==="traffic"?10+j: k==="sim1c"?(i+seed)%3===0?0:2+j:k==="plan"?4+j:k==="active"?3:k==="inactive"?0:5)}))}};
  const fields=["sim1c","traffic","simOp","inactive","active",...(canPlan?["plan"]:[])],packet={period:s.period,cutoff,sourceComplete:false,series:Object.fromEntries(fields.map(k=>[k,source(k)])),...(canPlan?{conversion:source("planConv",true)}:{})};
  const agg=k=>mode==="stale"||mode==="partial"?{state:"unverified",period:null,asOf:null,revision:null,coveredCodes:null,values:null}:{state:mode==="named"?"verified":"absent",period:s.period,asOf:s.asOf,revision:"private-test-revision",coveredCodes:s.own,values:mode==="named"?Array.from({length:k==="planConv"?1:cutoff},(_,i)=>k==="planConv"?5:k==="traffic"?21:i===0?null:11):null};
  if(override)for(const [k,src] of Object.entries(packet.series))src.rows.forEach((row,j)=>{row.values=row.values.map((x,i)=>override(k,j,i,x))});
  const a=role==="TM"?Object.fromEntries(["traffic",...(canPlan?["plan","planConv"]:[])].map(k=>[k,agg(k)])):null;
  const bundle={format:"reconciliation-audit-bundle-v1",projections:["all",...codes].map(k=>reconcile(s,packet,auth,a,k))};
  return {e,bundle};
 }
function run(view,client,adapter,fixture){
 let checks=0,cases=0,panels=0,actions=0;
 const ck=(ok,msg)=>{checks++;if(!ok)throw Error(checks+" "+msg)},eq=(a,b,msg)=>ck(JSON.stringify(a)===JSON.stringify(b),msg);
 function dom(){const d={createElement:t=>node(t),createElementNS:(_,t)=>node(t)};
  function node(tag){return {tag,ownerDocument:d,children:[],attrs:{},events:{},dataset:{},textContent:"",className:"",value:"",disabled:false,hidden:false,append(...x){for(const z of x){z.parentNode=this;this.children.push(z)}},replaceChildren(...x){for(const z of this.children)z.parentNode=null;this.children=[];this.append(...x)},setAttribute(k,v){this.attrs[k]=String(v)},getAttribute(k){return this.attrs[k]??null},addEventListener(k,f){this.events[k]=f},getBoundingClientRect(){return {width:640,left:0}}}}
  const all=x=>x.children.flatMap(z=>[z,...all(z)]);return {root:node("main"),all};
 }
 const activeRights={chart:true,card:true,text:true,xlsx:true},none={chart:false,card:false,text:false,xlsx:false};
 for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const cutoff of [0,1,7,10])for(const mode of ["named","partial","stale"])for(const rights of [activeRights,none]){
  const {bundle:b,e}=fixture(role,canPlan,cutoff,mode,1,rights);
  e.own[0].label="Тест <script> & А";
  for(const s of b.projections.map(p=>p.selection)){
   const {root,all}=dom(),calls=[];let current=true;
   const ctl=view.mount(root,b,e,s,{select:x=>calls.push(["select",x]),exportAction:(...x)=>calls.push(x),checkCurrent:()=>current});
   ck(!!ctl,"mount");cases++;
   const find=(attr,value)=>all(root).find(x=>x.attrs[attr]===value),list=(attr)=>all(root).filter(x=>Object.hasOwn(x.attrs,attr));
   const v=client.view(b,e,s);
   eq(list("data-recon-panel").map(x=>x.attrs["data-recon-panel"]),["alert","main","operator"],"panels");panels+=3;
   eq(all(root).filter(x=>x.tag==="option").map(x=>x.value),v.filters.map(x=>x.code),"options");eq(all(root).filter(x=>x.tag==="optgroup").length,role==="TM"?1:2,"groups");
   ck(all(root).some(x=>x.textContent.includes("полнота не подтверждена")),"audit notice");
   ck(all(root).some(x=>x.textContent==="Тест <script> & А"),"literal label");ck(!all(root).some(x=>x.tag==="script"),"no HTML injection");
   const panelNode=id=>find("data-recon-panel",id);
   for(const [id,kinds] of [["alert",["alert-summary","alert-hits"]],["main",["daily","coverage"]],["operator",["daily","coverage"]]]){
    const model=client.exportModel(b,{...e,actions:{chart:false,card:false,text:true,xlsx:false}},s,id,"text");
    const wraps=all(panelNode(id)).filter(x=>Object.hasOwn(x.attrs,"data-recon-table-kind"));
    eq(wraps.map(x=>x.attrs["data-recon-table-kind"]),kinds,"table roles");
    const models=id==="alert"?[model.summary,model.table]:[model.chart,model.table];
    wraps.forEach((w,i)=>{
     const rows=all(w).filter(x=>x.tag==="tr"),m=models[i];
     eq(rows.length,m.rows.length+1,"all table rows preserved");
     eq(rows[0].children.map(x=>x.textContent),m.headers,"all table headers preserved");
     m.rows.forEach((r,j)=>{
      eq(rows[j+1].children.length,r.length,"all columns preserved");
      r.forEach((value,k)=>{
       const cell=rows[j+1].children[k];
       if(typeof value==="number"){
        eq(cell.attrs.title,"Исходное значение: "+String(value),"raw numeric tooltip");
        if(value===0)eq(cell.textContent,"0","real zero");
        else ck(cell.textContent!=="0"&&cell.textContent!=="—","nonzero remains nonzero");
       }else if(value===null)eq(cell.textContent,"—","missing remains missing");
      });
     });
    });
   }
   const alertCell=all(panelNode("alert")).find(x=>x.attrs["data-recon-table-kind"]==="alert-summary").children[0].children[1].children[0].children[0];
   eq(alertCell.textContent,({unknown:"Недостаточно данных","observed-hits":"Есть наблюдаемые случаи","no-observed-hits":"Нет наблюдаемых случаев"})[v.alert.state],"translated alert state");
   if(s==="C")ck(all(root).some(x=>x.textContent.includes("не входит в итог территории")),"near context");
   if(mode==="stale"&&cutoff)ck(all(root).some(x=>x.textContent.includes("Выгрузка оператора за прошлый период")),"stale");
   if(mode==="stale")ck(all(root).some(x=>x.textContent==="Недостаточно данных для оценки"),"no false all clear");
   if(!canPlan)ck(!all(root).some(x=>/План SIM|План конверсии|План трафика/.test(x.textContent)),"plan redaction");
   const select=find("data-recon-salon","");select.value="A";select.events.change();eq(calls.pop(),["select","A"],"select");
   select.value="foreign";select.events.change();eq(select.value,s,"foreign selection reset");
   for(const panel of ["main","operator"]){
    const m=view.chartModel(v,panel),g=view.geometry(m);
    if(cutoff){
     ck(!!g,"geometry");eq(Object.keys(g.axes),panel==="main"?["count","percent"]:["count"],"unit axes");
     for(const z of g.series){eq(z.points.map(x=>x?.value??null),z.values,"exact points");ck(z.points.filter(Boolean).every(x=>Number.isFinite(x.x)&&Number.isFinite(x.y)&&x.y>=g.top-1e-8&&x.y<=g.bottom+1e-8),"point bounds");ck(z.paths.every(x=>!/NaN|Infinity/.test(x)),"finite path");eq(z.rects.length,["stack","bar"].includes(z.style)?z.values.filter(x=>x!==null).length:0,"bars preserve gaps");}
     const plot=all(root).find(x=>x.attrs.role==="slider"&&x.attrs["aria-label"].includes(panel==="main"?"конверсия":"оператора"));
     ck(!!plot,"slider");eq(plot.dataset.selected,String(cutoff),"default day");
     const svg=plot.children.find(x=>x.tag==="svg");eq(svg.attrs.viewBox,"0 0 640 240","axis footer reserve");ck(all(svg).filter(x=>Object.hasOwn(x.attrs,"data-recon-date")).every(x=>x.attrs.y==="232"),"date baseline reserved");
     const recent=find("data-recon-recent",panel),factKeys=panel==="main"?["sim1c","traffic","conversion"]:["active","inactive","operatorTotal","simOp","sim1c"];
     const expectedIndex=m.labels.findLastIndex((_,i)=>m.detail.some(z=>factKeys.includes(z.key)&&Number.isFinite(z.values[i])));
     ck(!!recent,"recent separate");
     const date=all(recent).find(x=>Object.hasOwn(x.attrs,"data-recon-recent-date"));
     eq(date?.textContent??null,expectedIndex<0?null:m.labels[expectedIndex]+" · полнота не подтверждена","recent actual date");
     if(expectedIndex<0)ck(all(recent).some(x=>x.textContent==="Нет наблюдаемых фактов"),"no invented fact day");
     else for(const row of all(recent).filter(x=>Object.hasOwn(x.attrs,"data-recon-recent-metric"))){
      const key=row.attrs["data-recon-recent-metric"],fact=m.detail.find(z=>z.key===key).values[expectedIndex],cell=all(row).find(x=>Object.hasOwn(x.attrs,"data-recon-recent-fact"));
      eq(cell.attrs.title??null,fact===null?null:"Исходное значение: "+String(fact),"recent exact fact");if(fact===null||fact===0)eq(cell.textContent,fact===null?"—":"0","recent gap or zero");
      const planCell=all(row).find(x=>Object.hasOwn(x.attrs,"data-recon-recent-plan")),plan=panel==="main"?m.detail.find(z=>z.key===({sim1c:"plan",traffic:"trafficPlan",conversion:"planConv"})[key]):null;
      eq(!!planCell,!!plan,"recent plan permission");if(planCell)eq(planCell.attrs.title??null,plan.values[expectedIndex]===null?null:"Исходное значение: "+String(plan.values[expectedIndex]),"same day plan");
     }
     const x=g.left+g.step*.5;
     plot.events.pointerdown({pointerType:"touch",pointerId:1,clientX:x,clientY:20});plot.events.pointermove({pointerType:"touch",pointerId:1,clientX:x+35,clientY:20});plot.events.pointerup();plot.events.click({clientX:x});eq(plot.dataset.selected,String(cutoff),"swipe never selects");eq(plot.dataset.locked,"false","swipe never locks");
     plot.events.pointerdown({pointerType:"touch",pointerId:2,clientX:x,clientY:20});plot.events.pointercancel();plot.events.click({clientX:x});eq(plot.dataset.locked,"false","cancel never locks");
     plot.events.pointerdown({pointerType:"touch",pointerId:3,clientX:x,clientY:20});plot.events.pointerup();plot.events.click({clientX:x});eq(plot.dataset.selected,"1","tap selects");eq(plot.dataset.locked,"true","tap locks");plot.events.keydown({key:"Escape",preventDefault(){}});
     plot.events.keydown({key:"Home",preventDefault(){}});eq(plot.dataset.selected,"1","keyboard home");
     plot.events.keydown({key:"Enter",preventDefault(){}});eq(plot.dataset.locked,"true","lock");plot.events.pointerleave();eq(plot.dataset.selected,"1","locked retained");
     plot.events.keydown({key:"Escape",preventDefault(){}});eq(plot.dataset.selected,String(cutoff),"escape reset");eq(plot.dataset.locked,"false","unlock");
    }else eq(g,null,"empty dates");
    const toggle=find("data-recon-table",panel);eq(toggle.attrs["aria-expanded"],"true","table open");toggle.events.click();eq(toggle.attrs["aria-expanded"],"false","toggle hide");toggle.events.click();eq(toggle.attrs["aria-expanded"],"true","toggle show");
   }
   for(const panel of ["alert","main","operator"])for(const kind of Object.keys(rights)){
    const btn=find("data-recon-export",panel+":"+kind),info=["card","chart"].includes(kind)?adapter.pageInfo(b,e,s,panel,kind):null,enabled=rights[kind]&&(kind!=="chart"||panel!=="alert"&&cutoff>0);
    eq(!!btn,enabled,"action right");if(!enabled)continue;
    if(info&&info.total>1){const next=find("data-recon-page",panel+":"+kind+":next");next.events.click();eq(ctl.state()[panel].pages[kind],1,"page selection")}
    btn.events.click();eq(calls.pop(),[panel,kind,info?Math.min(1,info.total-1):null],"export target");actions++;
   }
   ctl.setBusy(true);ck(all(root).filter(x=>x.tag==="button"||x.tag==="select").every(x=>x.disabled),"busy disables");
   const count=calls.length;select.value="B";select.events.change();eq(calls.length,count,"busy ignores");
   ctl.setBusy(false);current=false;select.value="B";select.events.change();eq(calls.length,count,"stale ignores");
   ctl.destroy();eq(root.children.length,0,"destroy");select.events.change();eq(calls.length,count,"destroy ignores");
  }
 }
 const edge=fixture("RTT",true,4,"named",1,activeRights,(k,j,i,x)=>k==="sim1c"&&j===0?[14.000000000000002,1.23456789,-1e-10,0][i]:x),edgeDom=dom();
 const edgeRaw=client.exportModel(edge.bundle,edge.e,"A","main","text"),edgeBefore=JSON.stringify(edgeRaw);
 ck(!!view.mount(edgeDom.root,edge.bundle,edge.e,"A",{select(){},exportAction(){},checkCurrent:()=>true}),"numeric edge mount");
 const edgeCells=edgeDom.all(edgeDom.root).filter(x=>x.tag==="td"&&x.attrs.title);
 for(const [raw,shown] of [[14.000000000000002,"14"],[1.23456789,"1,23"],[-1e-10,"-1,00e-10"],[0,"0"]])ck(edgeCells.some(x=>x.attrs.title==="Исходное значение: "+String(raw)&&x.textContent===shown),"numeric edge "+raw);
 eq(JSON.stringify(client.exportModel(edge.bundle,edge.e,"A","main","text")),edgeBefore,"exact export untouched");
 const recentEdge=fixture("RTT",true,4,"named",1,activeRights,(k,j,i,x)=>k==="plan"?x:i>=2?null:i===1?0:x),rd=dom();
 ck(!!view.mount(rd.root,recentEdge.bundle,recentEdge.e,"A",{select(){},exportAction(){},checkCurrent:()=>true}),"trailing plan-only mount");
 for(const panel of ["main","operator"]){const recent=rd.all(rd.root).find(x=>x.attrs["data-recon-recent"]===panel),date=rd.all(recent).find(x=>Object.hasOwn(x.attrs,"data-recon-recent-date"));eq(date.attrs["data-recon-recent-date"],"02.12.2026","zero fact before plan-only dates");ck(rd.all(recent).some(x=>Object.hasOwn(x.attrs,"data-recon-recent-fact")&&x.textContent==="0"),"zero recent retained")}
 const f=fixture("TM",true,10,"named",1),d=dom();f.bundle.projections.pop();eq(view.mount(d.root,f.bundle,f.e,"all",{select(){},exportAction(){},checkCurrent:()=>true}),null,"invalid DTO");eq(d.root.children.length,0,"invalid clear");
 return {checks,cases,panels,actions};
}
console.log(run(view,client,adapter,fixture));

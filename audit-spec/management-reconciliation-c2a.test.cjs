// Standalone synthetic assertions; run with Node or isolated JS harness.
const {projectReconciliation}=require('./management-reconciliation-c2a.cjs');
function testProject(project) {
  let n=0;
  const eq=(a,b)=>{n++;if(JSON.stringify(a)!==JSON.stringify(b))throw Error("assert "+n+": "+JSON.stringify([a,b]));};
  const rejects=(fn)=>{n++;let bad=false;try{fn()}catch(e){bad=true}if(!bad)throw Error("expected rejection "+n);};
  const clone=x=>JSON.parse(JSON.stringify(x));
  const make=(role,canPlan,cutoff,near)=>{
    const scope={role,period:"2026-12",asOf:"2026-12-11",cutoff,own:["A","B"],near:near?[{code:"C",parent:"A"}]:[],canPlan};
    const codes=[...scope.own,...scope.near.map(x=>x.code)];
    const source=(scalar=false)=>({period:scope.period,asOf:scope.asOf,throughDay:cutoff,revision:"private-test",status:"dated",rows:codes.map((code,j)=>({code,identity:"exact",values:Array.from({length:scalar?1:cutoff},(_,i)=>i%3===0?0:i%3===1?null:j+1)}))});
    const fields=["sim1c","traffic","simOp","inactive","active",...(canPlan?["plan"]:[])];
    return {scope,packet:{period:scope.period,cutoff,sourceComplete:false,series:Object.fromEntries(fields.map(k=>[k,source()])),...(canPlan?{conversion:source(true)}:{})}};
  };
  for(const role of ["TM","RTT","UTT"])for(const canPlan of [true,false])for(const cutoff of [0,1,2,5,10,11])for(const near of role==="TM"?[false]:[false,true]){
    const {scope,packet}=make(role,canPlan,cutoff,near), before=JSON.stringify([scope,packet]);
    for(const selection of ["all",...scope.own,...scope.near.map(x=>x.code)]){
      const o=project(scope,packet,selection);
      eq(o.auditOnly,true);eq(o.sourceComplete,false);eq(o.servingReady,false);eq(o.productionReady,false);eq(o.payrollConfirmed,false);
      eq(o.ownCodes,scope.own);eq(o.nearOptions,scope.near);eq(o.selectionKind,selection==="all"?"own-total":selection==="C"?"near-shop":"own-shop");
      eq(Object.hasOwn(o.ownTotals,"plan"),canPlan);eq(Object.hasOwn(o.selectedTotals,"planConv"),canPlan);
      eq(JSON.stringify(o).includes("private-test"),false);
      for(const f of Object.keys(packet.series))for(let i=0;i<cutoff;i++){
        const expected=i%3===0?0:i%3===1?null:3;
        const chosen=selection==="all"?expected:i%3===0?0:i%3===1?null:["A","B","C"].indexOf(selection)+1;
        eq(o.ownTotals[f].days[i],{observedSubtotal:expected,observed:expected===null?0:2,unknown:expected===null?2:0,confirmed:null});
        const k=selection==="all"?2:1;
        eq(o.selectedTotals[f].days[i],{observedSubtotal:chosen,observed:chosen===null?0:k,unknown:chosen===null?k:0,confirmed:null});
      }
    }
    eq(JSON.stringify([scope,packet]),before);
  }
  const base=make("RTT",true,10,true);
  for(const metric of Object.keys(base.packet.series)){
    for(const status of ["stale","undated","missing","ambiguous"]){
      const p=clone(base.packet),s=p.series[metric];s.status=status;s.throughDay=0;s.period=status==="stale"?"2026-10":null;s.rows.forEach(r=>r.values.fill(null));
      const o=project(base.scope,p);
      eq(o.ownTotals[metric].sourceStatus,status);
      for(const d of o.ownTotals[metric].days)eq(d,{observedSubtotal:null,observed:0,unknown:2,confirmed:null});
      s.rows[0].values[0]=0;rejects(()=>project(base.scope,p));
    }
    for(const identity of ["missing","ambiguous"]){
      const p=clone(base.packet);p.series[metric].rows[0].identity=identity;
      rejects(()=>project(base.scope,p));p.series[metric].rows[0].values.fill(null);
      eq(project(base.scope,p).ownTotals[metric].days[0],{observedSubtotal:0,observed:1,unknown:1,confirmed:null});
    }
  }
  const mutate=(where,fn)=>{const s=clone(base.scope),p=clone(base.packet);fn(where==="scope"?s:p);rejects(()=>project(s,p));};
  mutate("scope",s=>s.near.push({code:"A",parent:"B"}));mutate("scope",s=>s.near[0].parent="X");
  mutate("scope",s=>s.role="TM");mutate("scope",s=>s.own.push("A"));mutate("scope",s=>s.canPlan=false);
  mutate("scope",s=>s.asOf="2026-12-32");mutate("scope",s=>s.cutoff=12);
  mutate("packet",p=>p.sourceComplete=true);mutate("packet",p=>p.period="2026-10");
  mutate("packet",p=>p.series.traffic.rows[0].code="X");mutate("packet",p=>p.series.traffic.rows[0].code="B");
  mutate("packet",p=>p.series.traffic.period="2026-10");mutate("packet",p=>p.series.traffic.throughDay=1);
  mutate("packet",p=>p.series.traffic.asOf="2026-12-12");mutate("packet",p=>p.series.traffic.rows[0].values[0]=-1);
  mutate("packet",p=>p.series.traffic.rows[0].values[0]="0");mutate("packet",p=>p.conversion.rows[0].values[0]=101);
  rejects(()=>project(base.scope,base.packet,"foreign"));
  const z=clone(base.packet);z.series.sim1c.rows[0].values[0]=-2;
  eq(project(base.scope,z).ownTotals.sim1c.days[0].observedSubtotal,-2);
  eq(project(base.scope,base.packet,"C").ownTotals,project(base.scope,base.packet,"all").ownTotals);

  // Conversion parity diagnostic: weighted by observed positive traffic, never by shop count.
  const weighted=clone(base.packet);
  weighted.conversion.rows[0].values[0]=10;
  weighted.conversion.rows[1].values[0]=20;
  weighted.conversion.rows[2].values[0]=90;
  weighted.series.traffic.rows[0].values=Array(10).fill(10);
  weighted.series.traffic.rows[1].values=Array(10).fill(30);
  weighted.series.traffic.rows[2].values=Array(10).fill(500);
  eq(project(base.scope,weighted).ownTotals.planConv,{sourceStatus:"dated",observedWeightedReference:17.5,eligible:2,unknown:0,confirmed:null});
  eq(project(base.scope,weighted,"C").selectedTotals.planConv.observedWeightedReference,90);
  eq(project(base.scope,weighted,"C").ownTotals.planConv.observedWeightedReference,17.5);
  weighted.series.traffic.rows[0].values.fill(null);
  eq(project(base.scope,weighted).ownTotals.planConv,{sourceStatus:"dated",observedWeightedReference:20,eligible:1,unknown:1,confirmed:null});
  weighted.series.traffic.rows[1].values.fill(0);
  eq(project(base.scope,weighted).ownTotals.planConv,{sourceStatus:"dated",observedWeightedReference:null,eligible:0,unknown:2,confirmed:null});
  weighted.conversion.status="stale";weighted.conversion.period="2026-10";weighted.conversion.throughDay=0;
  weighted.conversion.rows.forEach(r=>r.values.fill(null));
  eq(project(base.scope,weighted).ownTotals.planConv,{sourceStatus:"stale",observedWeightedReference:null,eligible:0,unknown:2,confirmed:null});
  weighted.conversion.rows[0].values[0]=0;
  rejects(()=>project(base.scope,weighted));
  mutate("packet",p=>{delete p.series.traffic.rows;p.series.traffic["rows|status"]=[];delete p.series.traffic.status;});
  return n;
}
console.log('PASS '+testProject(projectReconciliation)+' assertions');

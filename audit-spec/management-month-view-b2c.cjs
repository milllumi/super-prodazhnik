'use strict';
// v59h2b2c: isolated presentation/transport-free export bridge.
// Not loaded by site. No authorization is granted by this module.
const client=require('./management-month-client-b2b.cjs');
const labels={phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',sim:'SIM',ins:'Страховки'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const validRights=r=>r&&Object.keys(r).length===3&&['text','xlsx','png'].every(k=>typeof r[k]==='boolean');
// rights must be supplied by the existing authenticated action policy;
// default is deny. This candidate never resolves privileges itself.
function render(data,scope,selection=null,id='phones',full=false,rights=null){
 const v=client.view(data,scope,selection,id);
 if(!v||typeof full!=='boolean')return null;
 const keys=full?Object.keys(labels):[id];
 const option=(value,label,selected)=>'<option value="'+esc(value??'')+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
 const actions=validRights(rights)?['png','text','xlsx'].filter(k=>rights[k]):[];
 const row=(name,k,z)=>{const c=client.cells(z,k);return '<tr><th scope="row">'+esc(name)+'</th><td>'+esc(labels[k])+'</td><td>'+esc(c.plan)+(c.partialPlan===null?'':'<small>Частичный: '+esc(c.partialPlan)+'</small>')+'</td><td>'+esc(c.observed)+'</td><td>'+esc(c.coverage)+'</td><td>—</td><td>—</td><td>—</td><td>'+esc(c.observationState)+'</td></tr>';};
 const body=v.rows.flatMap(r=>keys.map(k=>row(r.name,k,r.directions[k]))).join('');
 const foot=keys.map(k=>row('Итого · выбранные салоны',k,v.selectedTotals[k])).join('')+(selection===null?'':keys.map(k=>row('Итого · доступная территория',k,v.scopeTotals[k])).join(''));
 return {content:'<section class="card dm-card" data-month-audit><header class="dy-heading dm-heading"><h2>За месяц</h2><p class="dy-note">'+esc(v.asOf)+'</p></header><p class="dy-note dm-status" role="status">'+esc(v.notice)+'</p><div class="dy-controls dm-toolbar"><label>Салон<select aria-label="Салон" data-month-salon>'+v.filters.map(s=>option(s.code,s.label,s.code===selection)).join('')+'</select></label><label>Направление<select aria-label="Направление" data-month-metric>'+v.directions.map(s=>option(s.key,s.label,s.key===id)).join('')+'</select></label><button type="button" class="dy-btn" data-month-full aria-pressed="'+full+'">Полный отчёт</button></div><div class="dm-scroll" tabindex="0" role="region" aria-label="Месячный отчёт"><table class="dm-table"><thead><tr>'+['Салон','Направление','План','Наблюдаемые продажи (не факт)','Наблюдений','Факт','%','Прогноз','Статус'].map(s=>'<th scope="col">'+esc(s)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody><tfoot>'+foot+'</tfoot></table></div><div class="dm-tools rb-daily-rail" role="group" aria-label="Действия с отчётом">'+actions.map(k=>'<button type="button" class="dy-btn" data-month-export="'+k+'">'+({png:'Карточка',text:'Текст',xlsx:'Excel'}[k])+'</button>').join('')+'</div></section>',actions};
}
function exportFor(data,scope,selection,id,full,kind,rights,engine,doc){
 if(!validRights(rights)||!['png','text','xlsx'].includes(kind)||rights[kind]!==true)return null;
 const m=client.exportModel(data,scope,selection,id,full);
 if(!m)return null;
 if(kind==='text')return client.exportText(data,scope,selection,id,full);
 if(!engine)return null;
 if(kind==='xlsx')return engine.workbook(m);
 // Existing tableImage supports five columns only. Preserve every field
 // as separate explicitly named row; no truncation or hidden numeric cell.
 // Full 60-row wide report would exceed 300 rows after pivoting, so
 // use compact five-column table with a labeled status/coverage column.
 if(kind==='png'){
  const img={...m,table:{title:m.table.title,headers:['Объект / направление','План / частичный план','Наблюдаемые продажи (не факт)','Наблюдения / статус','Факт / % / прогноз'],rows:m.table.rows.map(r=>[
   r[0]+' · '+r[1],(r[3]===null?'—':r[3]+' '+r[2])+(r[4]===null?'':' · частичный: '+r[4]+' '+r[2]),
   r[5]===null?'—':r[5]+' '+r[2],r[6]+' из '+r[7]+' · нет: '+r[8]+' · '+r[12],'— / — / —'
  ])}};
  return engine.image(img,'card',doc,()=>null);
 }
 return null;
}
module.exports={render,exportFor};

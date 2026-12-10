'use strict';
// v59h2b3c-b: isolated markup and export bridge; no runtime, grants or DOM binding.
const client=require('./management-daily-client-b3c.cjs');
const labels={phones:'Телефоны',acc:'Аксессуары',serv:'Услуги',sim:'SIM',ins:'Страховки'};
const status={unconfirmed_plan:'План не подтверждён',zero_monthly:'Нулевой месячный план',missing_weight:'Нет календарного коэффициента',legacy_override:'Ручной план · предварительно',future_base:'Базовый план будущего дня',legacy_complete_inputs:'Расчёт по сводной · предварительно',legacy_partial_inputs:'Неполные входы сводной',matched:'Совпадает со сводной',different:'Расхождение со сводной',raw_only:'Только первичный источник',pivot_only:'Только сводная · факт неизвестен',both_absent:'Нет наблюдений'};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const rightsOK=r=>r!==null&&typeof r==='object'&&Object.getPrototypeOf(r)===Object.prototype&&Object.keys(r).length===3&&['png','text','xlsx'].every(k=>own(r,k)&&typeof r[k]==='boolean');
const number=v=>v===null?'—':new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(Math.sign(v)*Math.round(Math.abs(v))||0);
function render(data,scope,request,selection=null,id='phones',full=true,rights=null){
 const v=client.view(data,scope,request,selection,id,full);if(!v)return null;
 const plan=v.mode==='dayplan',heading=plan?'План день':'За день',keys=full?Object.keys(labels):[id],actions=rightsOK(rights)?['png','text','xlsx'].filter(k=>rights[k]):[];
 const opt=(value,name,selected)=>'<option value="'+esc(value??'')+'"'+(selected?' selected':'')+'>'+esc(name)+'</option>';
 const fields=plan?['Предварительный план']:['План','Наблюдения (не факт)','%'];
 const value=(c,aggregate)=>aggregate?c.subtotal:plan?c.estimate:c.observed;
 const info=(c,aggregate)=>aggregate?'Доступно '+c.known+' из '+c.expected+' · предварительный подытог':status[plan?c.status:c.comparison];
 const cell=(c,aggregate,i,rowId)=>{const a=value(c,aggregate),label=info(c,aggregate),z='<td class="dm-start'+(a===null?' dm-unknown':'')+'" headers="'+rowId+' da-g'+i+(plan?'':' da-c'+i+'-1')+'"><span style="white-space:nowrap">'+esc(number(a))+'</span><small class="dy-note" style="display:block">'+esc(label)+'</small></td>';
 return plan?z:'<td class="dm-start dm-unknown" headers="'+rowId+' da-g'+i+' da-c'+i+'-0">—</td>'+z+'<td class="dm-unknown" headers="'+rowId+' da-g'+i+' da-c'+i+'-2">—</td>';};
 const row=(name,dirs,aggregate,i)=>{const rowId='da-r'+i;return '<tr><th id="'+rowId+'" scope="row">'+esc(name)+'</th>'+keys.map((k,j)=>cell(dirs[k],aggregate,j,rowId)).join('')+'</tr>';};
 const body=v.rows.map((r,i)=>row(r.shop.name,r.directions,false,i)).join('');
 const footer=row('Итого · выбранные салоны',v.selectedTotals,true,v.rows.length)+(selection===null?'':row('Итого · доступная территория',v.scopeTotals,true,v.rows.length+1));
 const header='<tr><th scope="col" rowspan="'+(plan?1:2)+'">Салон</th>'+keys.map((k,i)=>'<th id="da-g'+i+'" scope="'+(plan?'col':'colgroup')+'" class="dm-group" colspan="'+fields.length+'">'+labels[k]+' · '+(k==='sim'?'шт.':'₽')+'</th>').join('')+'</tr>'+(!plan?'<tr>'+keys.map((k,i)=>fields.map((f,j)=>'<th scope="col" id="da-c'+i+'-'+j+'">'+esc(f)+'</th>').join('')).join('')+'</tr>':'');
 const controls='<div class="dy-controls dm-toolbar"><label>Салон<select aria-label="Салон" data-daily-salon>'+v.filters.map(s=>opt(s.code,s.label,s.code===selection)).join('')+'</select></label><label>Направление<select aria-label="Направление" data-daily-metric>'+v.directions.map(s=>opt(s.key,s.label,s.key===id)).join('')+'</select></label><button class="dy-btn" type="button" data-daily-full aria-pressed="'+full+'">Полный отчёт</button></div>';
 const tools='<div class="dm-tools rb-daily-rail" role="group" aria-label="Действия с отчётом">'+actions.map(k=>'<button type="button" class="dy-btn" data-daily-export="'+k+'">'+({png:'Карточка',text:'Текст',xlsx:'Excel'}[k])+'</button>').join('')+'</div>';
 // The caller handles date selection and session lifecycle. No fake live controls.
 return {content:'<section class="card dm-card" data-daily-audit data-variant="'+(plan?'plan':'day')+'"><header class="dm-capture-title"><h2>'+heading+'</h2><p class="dy-note">'+esc(v.date)+' · источник '+esc(v.asOf)+'</p></header><p class="dy-note dm-status" role="status">'+esc(v.notice)+'</p>'+controls+'<div class="dm-scroll" tabindex="0" role="region" aria-label="'+heading+'"><table class="dm-table"><thead>'+header+'</thead><tbody>'+body+'</tbody><tfoot>'+footer+'</tfoot></table></div>'+tools+'</section>',actions};
}
function exportFor(data,scope,request,selection,id,full,kind,rights,engine,doc){
 if(!rightsOK(rights)||!['png','text','xlsx'].includes(kind)||!rights[kind])return null;
 const m=client.exportModel(data,scope,request,selection,id,full,kind,rights);if(!m)return null;
 if(kind==='text')return client.exportText(data,scope,request,selection,id,full,rights);
 if(!engine)return null;
 if(kind==='xlsx')return typeof engine.workbook==='function'?engine.workbook(m):null;
 if(typeof engine.image!=='function'||!doc)return null;
 // Legacy tableImage has exactly five widths. Preserve all 11 fields.
 const image={...m,table:{title:m.table.title,headers:['Объект / направление','Ед. / '+m.table.headers[3],'Наблюдения / статус','План / Факт / %','Нет данных'],rows:m.table.rows.map(r=>[
  r[0]+' · '+r[1],r[2]+' · '+(r[3]===null?'—':r[3]),r[4]+' из '+r[5]+' · '+r[10],'— / — / —',String(r[6])
 ])}};
 return engine.image(image,'card',doc,()=>null);
}
module.exports={render,exportFor};

/* Synthetic-only preview. No fetch, storage, real credentials or production writes. */
(function(){
'use strict';
const root=document.querySelector('#root'),exit=document.querySelector('#exit'),loader=document.querySelector('#loader'),preset=document.querySelector('#preset'),scheme=document.querySelector('#scheme');
const period='2026-12',now=()=>Date.parse('2026-12-10T12:00:00Z'),at=new Date(now()).toISOString(),token='12345678-1234-1234-1234-123456789abc',key='a'.repeat(32),revision='b'.repeat(64),shop={code:'001',name:'Демо салон',brand:'блн'};
const roles=['СП','ПТТ','НОВИЧОК','РТТ','УТТ','ТМ'],sellers=roles.slice(0,3),names=Array.from({length:7},(_,i)=>'Демо сотрудник '+(i+1));
let role=null,read=false,avatar=false,screen='login',current=null,seq=0,controller=null;
const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=String(value);return n;};
const button=(label,fn,cls)=>{const b=el('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
const card=(title)=>{const c=el('section','card stack');if(title)c.append(el('h2','',title));return c;};
const logo=()=>document.querySelector('#logo').content.cloneNode(true);
loader.querySelector('.loader-logo').append(logo());
const format=(v,unit='')=>v===null||v===undefined?'Нет данных':typeof v==='number'?v.toLocaleString('ru-RU',{maximumFractionDigits:2})+(unit?' '+unit:''):String(v);
const profile=()=>({name:'Демо '+role,role,manager:!sellers.includes(role)});
const ratingSpecs=[['all','Общий','👑','Звезда команды','rub'],['smart','Телефоны','📱','Король смартфонов','rub'],['acc','Аксессуары','🎧','Волшебник комплекта','rub'],['screen','Защита экрана','🖥️','Повелитель экранов','count'],['serv','Услуги','🛠️','Золотые руки','rub'],['ins','Страховки','🛡️','Рыцарь защиты','rub'],['sim','Сим','📡','Человек-антенна','count']];
const rankRows=names.map((name,i)=>({name,place:i+1,score:700-i*100}));
async function transport(b){
 await Promise.resolve();
 if(b.action==='q34_session_login'){if(!roles.includes(role)||b.login!=='Демо '+role||b.pin!=='0000')return {error:'bad_credentials'};return {ok:true,token,role:sellers.includes(role)?'seller':'manager',roleTitle:role,expires:'2026-12-10T18:00:00.000Z'};}
 if(b.token!==token||!role)return {error:'auth'};
 if(b.action==='q34_session_logout'||b.action==='q34_session_revoke_all')return {ok:true,allSessions:b.action==='q34_session_revoke_all'};
 if(b.action==='q34_news_get')return {ok:true,format:'q34-news-v1',profile:profile(),asOf:at,items:[{id:'demo-news',revision,date:'09.12.2026 10:00',author:'SUPER PROдажник',role:'Обновление',title:'Новая оболочка приложения',text:'Это вымышленные данные. Рабочие источники отключены.',read,must:true,attachmentCount:0}],mandatory:read?[]:['demo-news'],unread:read?0:1,moderationPending:role==='ТМ'?0:null,readTrackingAvailable:true,canMarkRead:false,attachmentsAvailable:false,canModerate:false,canPublish:false,deliveryConfirmed:false};
 if(b.action==='q34_avatar_self_get')return {ok:true,format:'q34-avatar-self-v1',key,avatar:'',hasAvatar:false,missing:true,unavailable:false};
 if(b.action==='q34_notification_get')return {ok:true,format:'q34-notification-v1',profile:profile(),asOf:at,items:[{id:'rel-demo',at,kind:'release',title:'Тестовый релиз',text:'Новый интерфейс в изолированном режиме.',tab:'news',delivery:'in_app_only'}],truncated:false,sourceStatus:'partial_observed',readTrackingAvailable:false,unread:null,deliveryConfirmed:false};
 if(b.action==='q34_personal_get'&&role!=='НОВИЧОК'&&role!=='ТМ')return {ok:true,format:'q34-personal-v1',period,profile:profile(),shops:[shop],work:sellers.includes(role)?{hours:100,mainHours:100,mainSalon:shop.name,salonCount:1}:null,salesBonusEstimate:sellers.includes(role)?0:null,sourceStatus:sellers.includes(role)?'provisional':'unconfirmed',incomplete:true,payrollConfirmed:false};
 if(role==='ТМ'){
  if(b.action==='q34_data_get')return {ok:true,format:'q34-data-v1',period,profile:profile(),shops:[shop],incomplete:true,payrollConfirmed:false};
  if(b.action==='q34_team_get')return {ok:true,format:'q34-team-v1',period,payrollConfirmed:false,rows:names.map(name=>({name,role:'СП',salon:shop.name,code:shop.code,hours:100,mainHours:100,salonCount:1,salesBonusEstimate:0,sourceStatus:'provisional',payrollConfirmed:false}))};
  if(b.action==='q34_rating_get')return {ok:true,format:'q34-rating-v1',period,kind:'turnover',provisional:true,payrollConfirmed:false,sourceStatus:'partial_observed',asOf:'10.12.2026',rows:rankRows.map(r=>({name:r.name,place:r.place,turnover:r.score})),nominations:ratingSpecs.map(([id,tab,icon,title,unit])=>({id,tab,icon,title,unit,sourceStatus:'partial_observed',rows:rankRows,leaderCandidate:names[0],leaderConfirmed:false,tieUnresolved:false}))};
  if(b.action==='q34_avatar_rating_get')return {ok:true,format:'q34-avatar-rating-v1',period,provisional:true,avatars:b.names.map(name=>({name,key:String(names.indexOf(name)+1).repeat(32),avatar:'',hasAvatar:false,missing:true,unavailable:false}))};
  if(b.action==='q34_scope_get')return {ok:true,scopeOnly:true,until:null,period,section:b.section,salons:[shop]};
  if(b.action==='q34_daily_get'&&b.section==='dayres')return {ok:true,status:'ok',format:'q34-results-v1',period,section:'dayres',asOf:'02.12.2026',day:2,shops:[{...shop,directions:Object.fromEntries(['phones','acc','serv','sim','ins'].map(k=>[k,{actual:[0,1]}]))}],missing:0};
 }
 return {error:'feature_disabled'};
}
function purge(){seq++;root.replaceChildren();loader.hidden=true;current=null;screen='login';exit.hidden=true;return true;}
controller=Q34ClientCoordinator.create(transport,{now,purge,clearView:()=>true});
function focus(n){n.tabIndex=-1;n.focus({preventScroll:true});}
function loginView(){screen='login';exit.hidden=true;const c=card();c.classList.add('login-card');c.append(logo(),el('h1','','SUPER PROдажник'),el('p','muted','Изолированный предпросмотр. Только вымышленные профили — ввод реальных данных не предусмотрен.'));const grid=el('div','roles');roles.forEach(r=>grid.append(button(r,()=>sign(r),'primary')));c.append(grid);const w=el('div','login');w.append(c);root.replaceChildren(w);}
async function sign(r){role=r;read=false;avatar=false;const result=await controller.login('Демо '+r,'0000');if(result.state!=='active'){loginView();return;}exit.hidden=false;await gate();}
function busy(on){loader.hidden=!on;}
async function gate(){const id=++seq;busy(true);const r=await controller.load('news',period);if(id!==seq)return;busy(false);exit.hidden=false;const c=card('Новости');if(r.state!=='ready'){c.append(el('p','muted','Новости недоступны. Вход не подтверждён.'),button('Повторить чтение',gate));root.replaceChildren(c);return;}
 const data=r.data,phase=data.onboarding.phase;
 if(phase==='news_required'){screen='news';for(const n of data.news.items.filter(n=>!n.read)){const a=el('article','stack');a.append(el('h3','',n.title),el('p','',n.text),el('p','muted',n.date));c.append(a);}c.append(button('Прочитано (только демо)',()=>{read=true;gate();},'primary'));root.replaceChildren(c);focus(c);return;}
 if(phase==='avatar_required'&&!avatar){screen='avatar';const a=card('Добавьте аватар');a.append(logo(),el('p','muted','Загрузка фотографий отключена. Демо может продолжить без фотографии.'),button('Продолжить в демо',()=>{avatar=true;gate();},'primary'));root.replaceChildren(a);focus(a);return;}
 if(phase!=='workspace_candidate'&&!(phase==='avatar_required'&&avatar)){c.append(el('p','muted','Вход пока недоступен.'),button('Повторить',gate));root.replaceChildren(c);return;}
 screen='workspace';await open(sellers.includes(role)?'main':'results');
}
const desktop=()=>matchMedia('(min-width:901px)').matches;
const sectionReports={main:'personal',results:'managerPersonal',dayres:'dayResults',dl:'team',tmrating:'tmRating',news:'news',notifications:'notifications',avatar:'avatarSelf'};
function shell(section){const layout=el('div','layout'),rail=el('aside','rail stack'),nav=el('nav','nav');nav.setAttribute('aria-label','Разделы');const model=controller.menu(desktop());let group='';for(const item of model.menu){if(group!==item.group){group=item.group;nav.append(el('p','group',group));}const b=button(item.label,()=>open(item.id));b.dataset.section=item.id;if(item.id===section)b.setAttribute('aria-current','page');nav.append(b);}rail.append(nav);if(model.pinned.length){const p=card('Рейтинг');p.id='pinned-rating';p.append(el('p','muted','Защищённый рейтинг для базового доступа пока не подключён.'));rail.append(p);}const content=el('div','stack report-body');content.id='content';layout.append(rail,content);root.replaceChildren(layout);return content;}
function metrics(c,values){const m=el('div','metrics');for(const [name,v,unit] of values){const n=el('div','metric');n.append(el('p','muted',name),el('p','num',format(v,unit)));m.append(n);}c.append(m);}
function table(c,headers,rows){const wrap=el('div','table');wrap.tabIndex=0;wrap.setAttribute('aria-label','Таблица отчёта');const t=el('table'),h=el('thead'),tr=el('tr');headers.forEach(x=>tr.append(el('th','',x)));h.append(tr);t.append(h);const body=el('tbody');rows.forEach(row=>{const tr=el('tr');row.forEach((v,i)=>tr.append(el('td',i?'num':'',v)));body.append(tr);});t.append(body);wrap.append(t);c.append(wrap);}
function render(c,id,d){if(id==='personal'||id==='managerPersonal'){c.append(el('p','muted',d.profile.name+' · '+d.profile.role));metrics(c,[['Часы',d.work?.hours,'ч'],['Часы в основном салоне',d.work?.mainHours,'ч'],['Предварительный бонус',d.salesBonusEstimate,'₽']]);table(c,['Салон','Код','Оператор'],d.shops.map(s=>[s.name,s.code,s.brand]));}
 else if(id==='team'){table(c,['Сотрудник','Роль','Салон','Часы','Основной салон, ч','Салонов','Предв. бонус'],d.rows.map(r=>[r.name,r.role,r.salon,format(r.hours),format(r.mainHours),format(r.salonCount),format(r.salesBonusEstimate,'₽')]));}
 else if(id==='dayResults'){c.append(el('p','muted',d.asOf));table(c,['Салон','Телефоны','Аксессуары','Услуги','SIM','Страховки'],d.shops.map(s=>[s.name,...['phones','acc','serv','sim','ins'].map(k=>format(s.directions[k]?.actual?.at(-1)))]));}
 else if(id==='tmRating'){const n=d.nominations.find(x=>x.id===d.selected);c.append(el('p','muted',n.basis));for(const r of n.rows){const line=el('div','rating-row '+r.emphasis),a=el('div','avatar',r.name.split(' ').map(s=>s[0]).slice(0,2).join(''));if(r.avatar){const im=el('img');im.alt='';im.src='data:image/jpeg;base64,'+r.avatar;a.replaceChildren(im);}line.append(el('span','num',r.place),a,el('span','name',r.name),el('span','num',format(r.score,n.unit==='rub'?'₽':'шт.')));c.append(line);}const tools=el('div','report-controls');for(const x of d.nominations){const b=button(x.tab,()=>open('tmrating',{nomination:x.id}));b.setAttribute('aria-pressed',String(x.id===d.selected));tools.append(b);}c.append(tools);}
 else if(id==='news'){for(const n of d.news.items){c.append(el('h3','',n.title),el('p','',n.text),el('p','muted',n.date+' · '+(n.read?'Прочитано':'Не прочитано')));}}
 else if(id==='notifications'){for(const n of d.items)c.append(el('h3','',n.title),el('p','',n.text));c.append(el('p','muted','Количество непрочитанных не подтверждено.'));}
 else if(id==='avatarSelf'){c.append(logo(),el('p','muted','Аватар отсутствует. Изменение фотографии не подключено.'));}
}
async function open(section,params={}){if(screen!=='workspace')return;const id=++seq;current={section,params};const content=shell(section),model=controller.menu(desktop()),item=[...model.menu,...model.pinned].find(x=>x.id===section),c=card(item?.label??'Раздел');content.append(c);const report=sectionReports[section];if(!report||!model.reports.some(r=>r.id===report)){c.append(el('p','muted','Раздел ожидает интеграции. Данные не подставляются.'));return;}
 busy(true);const r=await controller.load(report,period,params);if(id!==seq)return;busy(false);if(!['ready','partial'].includes(r.state)||!r.data){c.append(el('p','muted','Данные недоступны в тестовой оболочке.'),button('Обновить',()=>open(section,params)));return;}c.append(el('p','muted',r.state==='partial'?'Предварительные или неполные данные · декабрь 2026':'Демонстрационные данные · декабрь 2026'));render(c,report,r.data);focus(c);}
preset.addEventListener('change',()=>{document.documentElement.dataset.pre=preset.value;});scheme.addEventListener('click',()=>{const d=document.documentElement.dataset;d.theme=d.theme==='dark'?'light':'dark';scheme.textContent=d.theme==='dark'?'Светлая':'Тёмная';});exit.addEventListener('click',async()=>{seq++;await controller.logout();role=null;read=false;avatar=false;loginView();});
matchMedia('(min-width:901px)').addEventListener('change',()=>{if(screen==='workspace'&&current)open(current.section,current.params);});
loginView();
})();

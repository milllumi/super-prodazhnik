/* Enhances the original, authorized DL reports. Neither renderer nor its data is duplicated. */
(()=>{
  'use strict';
  function init(){
    const pane=document.getElementById('m-dl');
    if(!pane)return;
    const root=document.documentElement;
    const isOn=()=>root.dataset.design==='renewed';
    const make=(tag,cls,text)=>{
      const el=document.createElement(tag);
      if(cls)el.className=cls;
      if(text)el.textContent=text;
      return el;
    };
    const removers=[], bonusOpen=new Set();
    const detailsKey=el=>el.dataset.rdlOpenKey;
    let bodyNode=null, freshBody=null, signature=[], ownSticky=null, ownHead=null, bodyCleanup=null, onScroll=null, lastActive='';
    const observe=new MutationObserver(refresh);
    const watch=()=>observe.observe(pane,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-pressed','hidden']});
    const add=(parent,el,before=null)=>{
      parent.insertBefore(el,before); removers.push(()=>el.remove()); return el;
    };
    const attr=(el,k,v)=>{
      const old=el.getAttribute(k);
      if(v===null)el.removeAttribute(k); else el.setAttribute(k,v);
      removers.push(()=>{if(old===null)el.removeAttribute(k);else el.setAttribute(k,old);});
    };
    function clear(){
      bonusOpen.clear();
      for(const remove of removers.splice(0).reverse())remove();
      ownHead=ownSticky=bodyNode=freshBody=null; signature=[]; onScroll=null; lastActive='';
      pane.style.removeProperty('--rdl-top');pane.style.removeProperty('--rdl-scroll');
    }
    const header=()=>{
      const bar=make('header','rdl-head'), title=make('h1','','Сотрудники ДЛ');
      bar.append(make('p','rdl-eyebrow','Рабочий стол / Отчёты'),title);
      return bar;
    };
    function mountShell(body){
      const sticky=pane.querySelector('.rp-top'), group=sticky?.querySelector('[role=group]');
      if(!group)return;
      ownSticky=sticky;
      ownHead=add(pane,header(),sticky);
      attr(group,'role','tablist');attr(group,'aria-label','Отчёты по сотрудникам ДЛ');
      attr(body,'role','tabpanel');
      for(const tab of sticky.querySelectorAll('[data-dlv]')){
        const old=Array.from(tab.childNodes);
        const label=tab.dataset.dlv==='rate'?'Показатели':'Бонус';
        const glyph=document.createElementNS('http://www.w3.org/2000/svg','svg');
        glyph.setAttribute('viewBox','0 0 24 24');glyph.setAttribute('aria-hidden','true');
        const line=document.createElementNS(glyph.namespaceURI,'path');
        line.setAttribute('d',tab.dataset.dlv==='rate'?'M4 20h16M7 17v-6m5 6V7m5 10V4':'M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 1 1 17 0M9 17V7h4a2.5 2.5 0 0 1 0 5H8m0 2.5h8');
        glyph.append(line);tab.replaceChildren(glyph,document.createTextNode(label));
        removers.push(()=>tab.replaceChildren(...old));
        attr(tab,'id','rdl-tab-'+tab.dataset.dlv);
        attr(tab,'role','tab');attr(tab,'aria-controls',body.id);
        attr(tab,'aria-selected','false');attr(tab,'tabindex','-1');
      }
      attr(body,'aria-labelledby','rdl-tab-rate');
    }
    function syncTabs(){
      const tabs=ownSticky?.querySelectorAll('[data-dlv]')||[];
      for(const tab of tabs){
        const selected=tab.getAttribute('aria-pressed')==='true';
        tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
        if(selected)bodyNode.setAttribute('aria-labelledby',tab.id);
      }
    }
    pane.addEventListener('toggle',e=>{
      const key=detailsKey(e.target);
      if(!isOn()||!key||!e.target.isConnected)return;
      if(e.target.open)bonusOpen.add(key);else bonusOpen.delete(key);
    },true);
    pane.addEventListener('keydown',e=>{
      if(!isOn()||!e.target.matches('[data-dlv]'))return;
      const tabs=Array.from(pane.querySelectorAll('[data-dlv]'));
      const i=tabs.indexOf(e.target);
      const j=e.key==='Home'?0:e.key==='End'?tabs.length-1:e.key==='ArrowRight'?(i+1)%tabs.length:e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:-1;
      if(j<0||j===i)return;
      e.preventDefault();tabs[j].click();tabs[j].focus({preventScroll:true});
    });
    function mountBody(body){
      const afterShell=removers.length;
      bodyCleanup=()=>{
        for(const remove of removers.splice(afterShell).reverse())remove();
        onScroll=null;lastActive='';
      };
      const nameRegion=(container,heading,key,role='region')=>{
        if(!heading)return;
        if(!heading.id) attr(heading,'id','rdl-heading-'+key);
        attr(container,'role',role);attr(container,'aria-labelledby',heading.id);
      };
      const mode=ownSticky.querySelector('[aria-pressed="true"]')?.dataset.dlv;
      if(mode==='rate'){
        const card=body.querySelector('.rp-dl'), table=card?.querySelector('.tbl');
        if(!table)return;
        const heading=card.querySelector('h2');
        nameRegion(table,heading,'rate');attr(table,'tabindex','0');
        const groups=Array.from(table.querySelectorAll('thead tr:first-child .g'));
        if(!groups.length)return;
        const nav=add(card,make('div','rdl-column-nav'),table), label=make('label','','К столбцам');
        const select=make('select');select.id='rdl-column';label.htmlFor=select.id;
        select.add(new Option('К началу',''));
        groups.forEach((group,i)=>select.add(new Option(group.textContent.trim(),String(i))));
        nav.append(label,select,make('span','','Имя сотрудника остаётся на месте при прокрутке.'));
        select.onchange=()=>{
          const first=table.querySelector('thead .l'), dest=select.value===''?null:groups[Number(select.value)];
          table.scrollLeft=dest&&first?Math.max(0,dest.getBoundingClientRect().left-table.getBoundingClientRect().left+table.scrollLeft-first.offsetWidth):0;
        };
        return;
      }
      if(mode!=='bonus')return;
      const nodes=Array.from(body.children).filter(el=>el.matches('.card')&&el.querySelector('h2'));
      if(!nodes.length)return;
      attr(pane,'data-rdl-bonus','');
      const specs=[['summary','Сводка',x=>x.querySelector('.dl-hero')&&!x.matches('.dl-prot')],['protection','Защита по салонам',x=>x.matches('.dl-prot')],['employees','Сотрудники',x=>x.querySelector('.bnc-list')],['weeks','Динамика по неделям',x=>x.querySelector('.wkb')],['groups','Динамика по группам',x=>x.querySelector('.hm-t')]];
      const nav=add(pane,make('nav','rdl-nav'),body);nav.setAttribute('aria-label','Разделы бонуса');
      nav.append(make('b','','В этом отчёте'));const links=make('div');nav.append(links);
      const quick=add(ownSticky,make('div','rdl-quick')), label=make('label','','К блоку');
      const select=make('select');select.id='rdl-bonus-jump';label.htmlFor=select.id;quick.append(label,select);
      const sections=[];
      function announce(id){
        if(lastActive===id)return;
        lastActive=id; select.value=id;
        for(const btn of links.children){
          if(btn.dataset.jump===id)btn.setAttribute('aria-current','location');else btn.removeAttribute('aria-current');
        }
      }
      function go(id,focus){
        const item=sections.find(s=>s.id===id);if(!item)return;
        item.el.scrollIntoView({block:'start'});announce(id);
        if(focus)item.h.focus({preventScroll:true});
      }
      onScroll=()=>{
        if(pane.hidden||!sections.length)return;
        const edge=ownSticky.getBoundingClientRect().bottom+22;
        let found=sections[0];
        for(const s of sections)if(s.el.getBoundingClientRect().top<=edge)found=s;
        if(scrollY>200&&scrollY+innerHeight>=document.documentElement.scrollHeight-4)found=sections.at(-1);
        announce(found.id);
      };
      nodes.forEach(el=>{
        const info=specs.find(([, ,matches])=>matches(el));
        if(!info)return;
        const [key,title]=info,id='rdl-bonus-'+key,h=el.querySelector('h2');
        attr(el,'id',id);attr(h,'tabindex','-1');nameRegion(el,h,key);
        sections.push({id,el,h});
        const btn=make('a','');btn.href='#'+id;btn.dataset.jump=id;
        btn.append(make('i','',String(sections.length).padStart(2,'0')),document.createTextNode(title));
        btn.onclick=e=>{e.preventDefault();go(id,true);};links.append(btn);
        select.add(new Option(title,id));
        if(key==='summary'){
          const note=el.querySelector(':scope > p.note-s');
          if(note){
            const fold=add(el,make('details','rdl-method'),note);
            fold.append(make('summary','','Как считается бонус'),note);
            fold.dataset.rdlOpenKey='method'; fold.open=bonusOpen.has('method');
            // Do not touch the renderer contents; restore the original node on theme exit.
            removers.push(()=>{if(note.parentNode===fold)el.insertBefore(note,fold);});
          }
        }
        if(key==='protection'){
          let changed=false;
          for(const cell of el.querySelectorAll('tbody th[title]')){
            const names=cell.getAttribute('title');
            if(!names)continue;
            changed=true;attr(cell,'title',null);
            const fold=add(cell,make('details','rdl-protected'));
            fold.dataset.rdlOpenKey='protection:'+cell.textContent.trim();
            fold.open=bonusOpen.has(fold.dataset.rdlOpenKey);
            fold.append(make('summary','','Кто на защите'),make('span','',names));
          }
          const note=el.querySelector('p.note-s');
          if(note&&changed){
            const prev=note.textContent;
            note.textContent=prev.replace('Наведите на салон, чтобы увидеть, у кого защита.','Откройте «Кто на защите», чтобы увидеть сотрудников.');
            removers.push(()=>{note.textContent=prev;});
          }
        }
        if(key==='employees'){
          const seen=new Map();
          for(const fold of el.querySelectorAll('details.bnc')){
            const who=fold.querySelector('.bnc-n')?.textContent.trim()||'';
            const salon=fold.closest('.bns')?.querySelector('.bns-h b')?.textContent.trim()||'';
            const raw=JSON.stringify([salon,who]), n=seen.get(raw)||0;
            seen.set(raw,n+1);
            const k='s:'+raw+':'+n;
            attr(fold,'data-rdl-open-key',k);
            fold.open=bonusOpen.has(k)||fold.open;
          }
        }
        el.querySelectorAll('.tbl').forEach(t=>{nameRegion(t,h,key);attr(t,'tabindex','0');});
      });
      select.onchange=()=>go(select.value,false);
      announce(sections[0]?.id);onScroll();
    }
    function refresh(){
      observe.disconnect();
      try{
        const body=pane.querySelector('#dlBody');
        if(!isOn()||!body){if(bodyNode){clear();bodyCleanup=null;}return;}
        if(bodyNode!==body){
          clear();bodyCleanup=null;bodyNode=body;
          mountShell(body);
        }
        syncTabs();
        const nodes=Array.from(body.children);
        if(freshBody!==body||nodes.length!==signature.length||nodes.some((el,i)=>el!==signature[i])){
          bodyCleanup?.();freshBody=body;
          mountBody(body);
          signature=Array.from(body.children);
        }
        measure();
      }finally{watch();}
    }
    function measure(){
      if(!isOn()||!bodyNode||pane.hidden)return;
      const header=document.querySelector('#app > .top');
      const headH=header?header.offsetHeight:0, stickH=ownSticky?.offsetHeight||0;
      pane.style.setProperty('--rdl-top',headH+'px');
      pane.style.setProperty('--rdl-scroll',(headH+stickH+12)+'px');
    }
    new MutationObserver(refresh).observe(root,{attributes:true,attributeFilter:['data-design']});
    addEventListener('scroll',()=>onScroll?.(),{passive:true});
    addEventListener('resize',()=>{measure();onScroll?.();},{passive:true});
    refresh();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

(function(root){
  'use strict';
  const choices=Object.freeze({
    promoUnaware:'Не знал про акцию', promoForgot:'Забыл про акцию', refuse:'Клиент отказался'
  });
  const archived=Object.freeze({stock:'Не было в наличии',terms:'Условия акции',notOffered:'Допы не предложили',other:'Другое'});
  const groups=Object.freeze({...choices,legacy:'Прежние причины',unknown:'Не сохранена в записи'});
  const normalize=code=>Object.hasOwn(choices,code)?code:code?'legacy':'unknown';
  const label=code=>Object.hasOwn(choices,code)?choices[code]:Object.hasOwn(archived,code)?archived[code]:groups[normalize(code)];
  const controls=new WeakMap();
  function attach(select){
    if(!select)return null;
    const existing=controls.get(select);if(existing){existing.sync();return existing;}
    const make=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls});
    const picker=make('details','receipt-reason-picker');
    const trigger=make('summary','receipt-reason-trigger');
    const text=make('span','receipt-reason-value');
    const menu=make('div','receipt-reason-menu');menu.setAttribute('role','group');menu.setAttribute('aria-label','Варианты причины');
    trigger.append(text);picker.append(trigger,menu);
    select.insertAdjacentElement('afterend',picker);select.hidden=true;
    const getRows=()=>[...menu.querySelectorAll('button:not(:disabled)')];
    const labelText=select.labels?.[0]?.textContent.trim()||'Причина';
    const close=(focus=false)=>{picker.open=false;if(focus)trigger.focus({preventScroll:true});};
    function sync(){
      const rows=[...select.options];
      const selected=select.selectedOptions[0];
      text.textContent=selected?.textContent||'Выберите причину';
      trigger.setAttribute('aria-label',labelText+': '+text.textContent);
      const key=JSON.stringify(rows.map(o=>[o.value,o.text,o.disabled]));
      if(menu.dataset.signature!==key){
        menu.dataset.signature=key;
        menu.replaceChildren(...rows.filter(o=>!o.disabled).map(o=>{
          const button=make('button','receipt-reason-option');button.type='button';
          button.dataset.reasonCode=o.value;
          const name=make('span','receipt-reason-option-label');name.textContent=o.text;button.append(name);
          button.addEventListener('click',()=>{
            if(select.disabled)return;
            select.value=o.value;close(true);
            select.dispatchEvent(new Event('change',{bubbles:true}));sync();
          });
          return button;
        }));
      }
      getRows().forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.reasonCode===select.value)));
    }
    function arrowFocus(key){
      const rows=getRows(), active=rows.indexOf(document.activeElement);
      const picked=rows.findIndex(x=>x.dataset.reasonCode===select.value);
      let i=key==='Home'?0:key==='End'?rows.length-1:key==='ArrowUp'?
       (active<0?picked<0?rows.length-1:picked:(active-1+rows.length)%rows.length):
       (active<0?Math.max(0,picked):(active+1)%rows.length);
      rows[i]?.focus();
    }
    picker.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&picker.open){e.preventDefault();e.stopPropagation();close(true);return;}
      if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();picker.open=true;arrowFocus(e.key);}
    });
    picker.addEventListener('focusout',e=>{if(e.relatedTarget&&!picker.contains(e.relatedTarget))close();});
    picker.addEventListener('toggle',()=>{if(picker.open&&document.activeElement===trigger){const list=getRows();(list.find(b=>b.dataset.reasonCode===select.value)||list[0])?.focus();}});
    select.addEventListener('change',sync);
    const control={sync,close,focus:()=>trigger.focus({preventScroll:true})};
    controls.set(select,control);sync();return control;
  }
  root.ReceiptReasons=Object.freeze({choices,groups,normalize,label,attach});
})(globalThis);

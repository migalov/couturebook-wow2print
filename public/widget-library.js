// The page keeps a reference. Preview and export resolve it through the project.
export function widgetLabel(text) {
  return text.replace(/[\u00a0\u202f]|&(?:nbsp|#0*160|#x0*a0);/gi,' ');
}

export function widgetReference(doc,widget) {
  const node=doc.createElement('div');
  node.className='widget-container';
  node.textContent=widgetLabel(widget.hash && widget.cmsLabel || widget.title);
  if(widget.hash) node.dataset.hash=widget.hash;
  else node.dataset.localWidget=widget.id;
  return node;
}

export function availableWidgets(widgets,current){
  const blocked=new Set();
  function exclude(id){
    if(blocked.has(id)) return;
    blocked.add(id);
    for(const use of widgets.find(w=>w.id===id)?.usedOn || []){
      if(use.kind==='widgets') exclude(use.id);
    }
  }
  if(current) exclude(current);
  return widgets.filter(w=>!blocked.has(w.id));
}

export function widgetLibrary(insert){
  const dialog=document.createElement('dialog');
  dialog.className='admin-create-dialog widget-library';
  dialog.setAttribute('aria-labelledby','widget-library-title');
  dialog.innerHTML=`<form>
    <h2 id="widget-library-title">Вставить виджет</h2>
    <label class="admin-label">Место вставки<select name="position"></select></label>
    <input type="search" aria-label="Поиск виджета" placeholder="Название виджета или ID" autofocus>
    <div class="widget-choices"></div>
    <p class="admin-structure__hint">При&nbsp;изменении виджета его содержимое обновится на&nbsp;всех локальных страницах.</p>
    <div class="admin-block-actions">
      <button type="button" class="admin-button admin-button--light">Отмена</button>
      <button type="submit" class="admin-button" disabled>Вставить</button>
    </div>
  </form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'), position=form.elements.position;
  const search=form.querySelector('input'), list=form.querySelector('.widget-choices');
  const submit=form.querySelector('[type=submit]');
  const normalize=value=>value.toLowerCase().replace(/\s+/g,' ').trim();
  let items=[], selected;
  function render(){
    const replacing=position.value.startsWith('related:');
    submit.textContent=replacing?'Заменить подборку':'Вставить';
    list.replaceChildren();
    const query=normalize(search.value);
    for(const item of items){
      if(replacing && item.type!=='cms-products') continue;
      if(position.value.startsWith('faq:') && item.type!=='faq') continue;
      const title=item.type==='faq'?'FAQ':item.type==='cms-products'?'Рекомендованная продукция':item.type==='cms-catalog'?'Каталог товаров':'Виджет';
      const detail=title+(item.cmsId?' · CMS '+item.cmsId:'')+(item.hash?' · Вставка CMS':' · Локальная вставка');
      if(!normalize(item.title+' '+detail+' '+item.id).includes(query)) continue;
      const button=document.createElement('button');
      button.type='button';
      button.className='admin-block';
      const small=document.createElement('small');
      small.textContent=detail;
      button.append(small,item.title);
      button.setAttribute('aria-pressed','false');
      button.onclick=()=>{
        selected=item;
        submit.disabled=false;
        for(const row of list.children){
          row.classList.toggle('is-active',button===row);
          row.setAttribute('aria-pressed',String(button===row));
        }
      };
      list.append(button);
    }
    selected=null;
    submit.disabled=true;
    if(!list.children.length) list.textContent='Подходящих виджетов нет';
    list.scrollTop=0;
  }
  search.oninput=render;
  position.onchange=render;
  form.querySelector('[type=button]').onclick=()=>dialog.close();
  form.onsubmit=event=>{
    event.preventDefault();
    if(!selected) return;
    const [where,index]=position.value.split(':');
    dialog.close();
    insert(selected,where,Number(index));
  };
  return (widgets,current,labels,index,relatedIndex=-1,faqPositions=[],faqIndex)=>{
    items=availableWidgets(widgets,current).reverse();
    search.value='';
    position.replaceChildren(new Option('В начало области','start'));
    for(const slot of faqPositions)position.add(new Option(slot.label+' · блок '+(slot.index+1),'faq:'+slot.index));
    labels.forEach((label,i)=>{
      const name=String(i+1).padStart(2,'0')+' · '+label;
      position.add(new Option('Перед блоком '+name,'before:'+i));
      position.add(new Option('После блока '+name,'after:'+i));
    });
    if(relatedIndex>=0) position.add(new Option('Заменить подборку «Ваш список желаний»','related:'+relatedIndex));
    position.add(new Option('В конец области','end'));
    position.value=faqIndex!==undefined?'faq:'+faqIndex:index>=0?'after:'+index:'end';
    render();
    dialog.showModal();
  };
}

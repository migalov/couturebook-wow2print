export function recommendationEditor({api,esc,create,apply}) {
  const dialog=document.createElement('dialog');
  dialog.className='admin-create-dialog recommendations';
  dialog.setAttribute('aria-labelledby','rec-title');
  dialog.innerHTML=`<form>
    <h2 id="rec-title">Рекомендованная продукция</h2>
    <label class="admin-label">Название в&nbsp;библиотеке<input name="title" maxlength="150" required></label>
    <label class="admin-label">Заголовок на&nbsp;сайте · необязательно
      <input name="heading" maxlength="500" placeholder="Для &lt;em&gt;комплекта&lt;/em&gt; и&amp;nbsp;подарка">
      <small>Допустимы &lt;em&gt;курсив&lt;/em&gt; и&nbsp;&amp;nbsp; для&nbsp;неразрывного пробела.</small>
    </label>
    <div data-tabs hidden>
      <div class="admin-block-actions">
        <select aria-label="Вкладка" name="tab"></select>
        <button type="button" class="admin-button admin-button--light" aria-label="Предыдущая вкладка" title="Предыдущая вкладка" data-left>←</button>
        <button type="button" class="admin-button admin-button--light" aria-label="Следующая вкладка" title="Следующая вкладка" data-right>→</button>
        <button type="button" class="admin-button" data-add>+ Вкладка</button>
        <button type="button" class="admin-button admin-button--light" data-remove>Удалить вкладку</button>
      </div>
      <div class="rec-columns rec-tab-fields">
        <label class="admin-label">Позиция<select name="tabPosition"></select></label>
        <label class="admin-label">Название вкладки<input name="tabName" maxlength="100"></label>
        <label class="admin-label">Ссылка «Посмотреть все» · необязательно<input name="tabUrl" placeholder="/fotoknigi"></label>
      </div>
    </div>
    <div class="rec-columns">
      <section><h3>Каталог продукции</h3>
        <label class="admin-label"><select aria-label="Раздел каталога" name="category">
          <option value="">Все товары</option>
          <option value="fotoknigi">Фотокниги</option>
          <option value="photocards">Фотокарточки</option>
        </select></label>
        <input type="search" aria-label="Поиск товаров" placeholder="Название или адрес товара">
        <div class="rec-list" data-catalog></div>
      </section>
      <section><h3 aria-live="polite"></h3><div class="rec-list" data-selection></div></section>
    </div>
    <p role="alert"></p>
    <div class="admin-block-actions">
      <button type="button" class="admin-button admin-button--light" data-cancel>Отмена</button>
      <button type="submit" class="admin-button"></button>
    </div>
  </form>`;
  document.body.append(dialog);
  const form=dialog.querySelector('form'), search=form.querySelector('input[type=search]');
  const choices=form.querySelector('[data-catalog]'), selected=form.querySelector('[data-selection]');
  const submit=form.querySelector('[type=submit]'), error=form.querySelector('[role=alert]');
  let items=[], paths=[], id, initialSelection, tabs, current;
  const controls=form.querySelector('[data-tabs]'), fields=form.elements;
  const newTab=()=>({name:'',url:'',paths:[]});
  function selectTab(index){
    current=index;
    fields.tab.replaceChildren(...tabs.map((tab,i)=>new Option((i+1)+'. '+(tab.name||'Новая вкладка')+' · '+tab.paths.length,i)));
    fields.tab.selectedIndex=index;
    fields.tabPosition.replaceChildren(...tabs.map((_,i)=>new Option(String(i+1),i)));
    fields.tabPosition.selectedIndex=index;
    fields.tabPosition.disabled=tabs.length===1;
    fields.tabName.value=tabs[index].name;
    fields.tabUrl.value=tabs[index].url;
    paths=tabs[index].paths;
    controls.querySelector('[data-remove]').disabled=tabs.length===1;
    controls.querySelector('[data-left]').disabled=index===0;
    controls.querySelector('[data-right]').disabled=index===tabs.length-1;
    render();
  }
  fields.tab.onchange=()=>selectTab(fields.tab.selectedIndex);
  fields.tabName.oninput=()=>{tabs[current].name=fields.tabName.value;render();};
  fields.tabUrl.oninput=()=>{tabs[current].url=fields.tabUrl.value.trim();};
  controls.querySelector('[data-add]').onclick=()=>{tabs.push(newTab());selectTab(tabs.length-1);fields.tabName.focus();};
  controls.querySelector('[data-remove]').onclick=()=>{
    if(tabs.length<2 || (paths.length && !confirm('Удалить вкладку с выбранными товарами?'))) return;
    tabs.splice(current,1);
    selectTab(Math.min(current,tabs.length-1));
  };
  controls.querySelector('[data-left]').onclick=()=>selectTab(current-1);
  controls.querySelector('[data-right]').onclick=()=>selectTab(current+1);
  fields.tabPosition.onchange=()=>{
    const index=fields.tabPosition.selectedIndex;
    const [tab]=tabs.splice(current,1);
    tabs.splice(index,0,tab);
    selectTab(index);
  };
  const normalize=s=>s.toLowerCase().replace(/\s+/g,' ').replace(/ё/g,'е');
  const label=item=>`<img loading="lazy" alt="" src="${esc(item.image)}"><span>${esc(item.name)}<small>${esc(item.path)}</small></span>`;
  function render(){
    const query=normalize(search.value.trim()), category=form.elements.category.value;
    choices.innerHTML=items.filter(item=>!item.imported && (!category || item.category===category) && normalize(item.name+' '+item.path).includes(query))
      .map(item=>`<button type="button" data-path="${esc(item.path)}" aria-pressed="${paths.includes(item.path)}">${label(item)}<b>${paths.includes(item.path)?'✓':'+'}</b></button>`).join('') || '<p>По&nbsp;вашему запросу ничего не&nbsp;найдено</p>';
    selected.previousElementSibling.textContent='Выбрано · '+paths.length;
    selected.innerHTML=paths.map((path,i)=>{
      const item=items.find(item=>item.path===path);
      return `<div data-index="${i}">${label(item)}
        <button type="button" aria-label="Выше" data-move="-1" ${i===0?'disabled':''}>↑</button>
        <button type="button" aria-label="Ниже" data-move="1" ${i===paths.length-1?'disabled':''}>↓</button>
        <button type="button" aria-label="Убрать" data-move="0">×</button></div>`;
    }).join('') || '<p>Добавьте товары из&nbsp;каталога. Порядок можно изменить стрелками.</p>';
    if(tabs) fields.tab.options[current].text=(current+1)+'. '+(tabs[current].name||'Новая вкладка')+' · '+paths.length;
    submit.disabled=tabs?false:!paths.length;
  }
  search.oninput=render;
  form.elements.category.onchange=()=>{choices.scrollTop=0;render();};
  choices.onclick=e=>{
    const path=e.target.closest('button')?.dataset.path;
    if(!path) return;
    if(paths.includes(path)) paths.splice(paths.indexOf(path),1);
    else paths.push(path);
    render();
  };
  selected.onclick=e=>{
    const button=e.target.closest('button');
    if(!button) return;
    const i=Number(button.parentElement.dataset.index), shift=Number(button.dataset.move);
    const [path]=paths.splice(i,1);
    if(shift) paths.splice(i+shift,0,path);
    render();
  };
  form.querySelector('[data-cancel]').onclick=()=>dialog.close();
  form.onsubmit=async e=>{
    e.preventDefault();
    if(submit.disabled) return;
    if(tabs){
      const missing=tabs.findIndex(tab=>!tab.name.trim()||!tab.paths.length);
      if(missing>=0){
        selectTab(missing);
        error.textContent='Укажите название вкладки и выберите хотя бы один товар.';
        return;
      }
    }
    submit.disabled=true;
    try{
      const data={id,heading:fields.heading.value,title:fields.title.value,...(tabs?{tabs,type:'cms-catalog'}:{paths,type:'cms-products'})};
      if(id) {
        if(JSON.stringify([tabs||paths,data.heading])===initialSelection){
          await apply(null,data.title);
          dialog.close();
          return;
        }
        const {html}=await api('/api/recommendations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        await apply(html,data.title);
      } else await create(data);
      dialog.close();
    }catch(err){error.textContent=err.message;}
    finally{submit.disabled=false;}
  };
  return async function open(widget,source,title='',tabbed=false){
    id=widget?.id;
    form.reset();
    error.textContent='';
    form.elements.title.value=title;
    form.elements.title.required=true;
    submit.textContent=id?'Применить':'Создать и открыть';
    items=await api('/api/recommendations'+(id?'?id='+encodeURIComponent(id):''));
    const root=new DOMParser().parseFromString(source||'','text/html');
    controls.hidden=!tabbed;
    dialog.querySelector('h2').textContent=tabbed?'Каталог товаров':'Рекомендованная продукция';
    fields.heading.value=root.querySelector(tabbed?'.gallery-widget-title':'.widget-products-title')?.innerHTML||'';
    tabs=null;
    if(tabbed){
      tabs=[...root.querySelectorAll('.catalog-link')].map(tab=>{
        const panel=[...root.querySelectorAll('.catalog-rows')].find(row=>row.dataset.category===tab.dataset.category);
        return {name:tab.textContent.trim(),url:panel.querySelector('.catalog_product_show_all_products a')?.getAttribute('href')||'',
          paths:[...panel.querySelectorAll('a.category-title')].map(a=>a.getAttribute('href'))};
      });
      if(!tabs.length) tabs.push(newTab());
      selectTab(0);
    } else {
      paths=[...root.querySelectorAll('.widget-products__item-image > a')].map(a=>a.getAttribute('href'));
    }
    initialSelection=JSON.stringify([tabs||paths,fields.heading.value]);
    if(!tabs) render();
    dialog.showModal();
  };
}

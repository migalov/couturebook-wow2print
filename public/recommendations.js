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
  let items=[], paths=[], id, initialSelection;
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
    submit.disabled=!paths.length;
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
    if(!paths.length || submit.disabled) return;
    submit.disabled=true;
    try{
      const data={id,paths,heading:form.elements.heading.value,title:form.elements.title.value,type:'cms-products'};
      if(id) {
        if(JSON.stringify([paths,data.heading])===initialSelection){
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
  return async function open(widget,source,title=''){
    id=widget?.id;
    form.reset();
    error.textContent='';
    form.elements.title.value=title;
    form.elements.title.required=true;
    submit.textContent=id?'Применить':'Создать и открыть';
    items=await api('/api/recommendations'+(id?'?id='+encodeURIComponent(id):''));
    const root=new DOMParser().parseFromString(source||'','text/html');
    form.elements.heading.value=root.querySelector('.widget-products-title')?.innerHTML||'';
    paths=[...root.querySelectorAll('.widget-products__item-image > a')].map(a=>a.getAttribute('href'));
    initialSelection=JSON.stringify([paths,form.elements.heading.value]);
    render();
    dialog.showModal();
  };
}

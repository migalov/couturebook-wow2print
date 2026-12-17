import {catalogProductHidden,toggleCatalogProduct,catalogSelector,catalogOrder,validateCatalogSettings,catalogProductRank,catalogLayout,catalogSettingsFromLayout} from './catalog-settings.js';

export function createCatalogEditor({api,button,getSource,apply,getProducts}) {
  const dialog=document.createElement('dialog');
  dialog.className='admin-create-dialog admin-catalog-dialog';
  dialog.setAttribute('aria-labelledby','catalog-settings-title');
  dialog.innerHTML = `<form id="catalog-settings-form"><h2 id="catalog-settings-title">Порядок каталога</h2>
    <p>Перетаскивайте карточки и промоблоки, двигайте стрелками или задавайте номер позиции. Скрытые товары остаются в списке.</p>
    <label class="admin-label">Порядок по названиям или slug<textarea id="catalog-order-keys" rows="3" spellcheck="false" placeholder='["Azure", "Юбилей", "Almond"]'></textarea></label>
    <p class="admin-structure__hint">Без учета регистра. Часть заголовка может выбрать несколько товаров; внутри группы сохраняется порядок CMS. Неуказанные товары идут следом. Ручная перестановка записывает точные slug.</p>
    <button type="button" class="admin-button admin-button--light" data-action="keys">Обновить порядок</button>
    <p id="catalog-order-warning" role="status"></p>
    <details id="catalog-picker"><summary class="admin-button admin-button--light">+ Добавить продукцию</summary>
      <p>Товар попадет в конец списка. При фильтрации дополнительные карточки скрываются.</p>
      <input type="search" aria-label="Поиск продукции" placeholder="Название или адрес товара">
      <div class="rec-list"></div><p role="status"></p>
    </details>
    <div id="catalog-promo-add" role="group" aria-label="Добавить промоблок"></div>
    <ol class="admin-catalog-order" id="catalog-order-list" aria-label="Порядок карточек и промоблоков"></ol>
    <details><summary>JSON каталога</summary><label class="admin-label">JSON<textarea id="catalog-settings-json" rows="12" spellcheck="false"></textarea></label><button type="button" class="admin-button admin-button--light" data-action="json">Обновить список из JSON</button></details>
    <p id="catalog-settings-error" role="alert" hidden></p>
    <div class="admin-block-actions"><button type="button" class="admin-button admin-button--light" data-action="cancel">Отмена</button><button type="submit" class="admin-button">Применить</button></div>
    <p>После применения сохраните верхнюю область страницы.</p></form>`;
  document.body.append(dialog);
  const $=selector=>dialog.querySelector(selector);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let products=[],promos=[],settings={},layout=[],dragIndex;
  const picker=$('#catalog-picker'), search=picker.querySelector('input'), choices=picker.querySelector('.rec-list');
  let catalog, initialPaths;
  const extraPaths=()=>products.filter(p=>p.extra).map(p=>p.path);
  function showChoices(){
    if(!picker.open || !catalog)return;
    const normalize=s=>s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
    const query=normalize(search.value.trim());
    const used=new Set(products.map(p=>p.path));
    choices.innerHTML=catalog.filter(p=>!used.has(p.path)&&normalize(p.name+' '+p.path).includes(query))
      .map(p=>`<button type="button" data-action="product" data-path="${esc(p.path)}"><img loading="lazy" alt="" src="${esc(p.image)}"><span>${esc(p.name)}<small>${esc(p.path)}</small></span><b>+</b></button>`).join('') || '<p>Нет доступных товаров</p>';
  }
  picker.addEventListener('toggle',async()=>{
    if(!picker.open)return;
    search.focus();
    choices.textContent='Загрузка…';
    try{catalog??=await api('/api/recommendations');showChoices();}
    catch(err){choices.textContent=err.message;}
  });
  search.addEventListener('input',showChoices);
  search.addEventListener('keydown',event=>{if(event.key==='Enter')event.preventDefault();});
  function changeProduct(path,remove){
    if(!canEdit())return;
    if(remove){
      products=products.filter(p=>!p.extra||p.path!==path);
      layout=layout.filter(p=>p.path!==path);
      settings.hiddenProductPaths=settings.hiddenProductPaths?.filter(value=>value!==path);
    }else{
      const item=catalog.find(p=>p.path===path);
      if(!item||products.some(p=>p.path===path))return;
      const product={path,title:item.name,extra:true};
      products.push(product);
      if(catalogProductHidden(path,settings))settings=toggleCatalogProduct(path,products,settings);
      layout.push({...product,type:'product',visible:true});
    }
    settings=validate(catalogSettingsFromLayout(layout,settings));
    render();
    picker.querySelector('[role=status]').textContent=remove?'Товар удален':`Добавлено на позицию ${layout.length} · ${products.at(-1).title}`;
  }
  function error(err) { $('#catalog-settings-error').textContent=err.message;$('#catalog-settings-error').hidden=false; }
  function validate(value) { return validateCatalogSettings(value,promos.map(p=>p.id)); }
  function render() {
    showChoices();
    $('#catalog-settings-error').hidden=true;
    $('#catalog-settings-json').value=JSON.stringify(settings,null,2);
    $('#catalog-order-keys').value=JSON.stringify(settings.recommendedOrder||[],null,2);
    const missing=(settings.recommendedOrder||[]).filter(key=>!products.some(p=>catalogProductRank(p,[key])===0));
    $('#catalog-order-warning').textContent=missing.length?'Нет совпадений: '+missing.join(', '):'';
    const available=promos.filter(p=>!layout.some(item=>item.type==='promo'&&item.id===p.id));
    $('#catalog-promo-add').innerHTML=available.map(p=>`<button type="button" class="admin-button admin-button--light" data-action="add" data-promo="${esc(p.id)}">+ Добавить промоблок «${esc(p.title)}»</button>`).join('');
    $('#catalog-order-list').innerHTML=layout.map((item,index)=>`<li draggable="true" data-index="${index}" class="${item.type==='promo'?'is-promo':''}">
      <span class="admin-catalog-order__name"><small>${item.type==='promo'?'ПРОМОБЛОК':item.extra?'ДОБАВЛЕН':item.visible?'ТОВАР':'СКРЫТ'}</small><strong>${esc(item.title)}</strong><small>${esc(item.type==='promo'?item.id:item.path.split('/').pop())}</small></span>
      <label>Позиция <input type="number" min="1" max="${layout.length}" value="${index+1}" aria-label="Позиция: ${esc(item.title)}"></label>
      <button type="button" data-action="up" ${index===0?'disabled':''} aria-label="Выше: ${esc(item.title)}">↑</button><button type="button" data-action="down" ${index===layout.length-1?'disabled':''} aria-label="Ниже: ${esc(item.title)}">↓</button>
      ${item.extra?`<button type="button" data-action="remove-product" aria-label="Убрать «${esc(item.title)}»">Убрать</button>`:item.type==='promo'?`<button type="button" data-action="remove" aria-label="Удалить промоблок «${esc(item.title)}»">Удалить</button>`:`<button type="button" data-action="visibility" aria-label="${item.visible?'Скрыть':'Показать'} «${esc(item.title)}»">${item.visible?'Скрыть':'Показать'}</button>`}</li>`).join('');
  }
  function rebuild(value) { settings=validate(value);layout=catalogLayout(products,settings,promos);render(); }
  function canEdit() {
    if ($('#catalog-settings-json').value !== JSON.stringify(settings,null,2) || $('#catalog-order-keys').value !== JSON.stringify(settings.recommendedOrder||[],null,2)) {
      error(Error('Сначала примените изменения ключей или JSON кнопкой обновления списка.'));return false;
    }
    return true;
  }
  function changePromo(id,remove) {
    if(!canEdit())return;
    const promo=promos.find(p=>p.id===id);
    const index=layout.findIndex(item=>item.type==='promo'&&item.id===id);
    if(!promo || remove!==(index>=0))return;
    if(remove)layout.splice(index,1);
    else layout.push({...promo,type:'promo'});
    const {promoOrder,promoAfter}=catalogSettingsFromLayout(layout);
    settings=validate({...settings,promoOrder,promoAfter});
    render();
    if(remove)Array.from($('#catalog-promo-add').children).find(btn=>btn.dataset.promo===id)?.focus();
    else $('#catalog-order-list li:last-child input')?.focus();
  }
  function move(from,to) {
    if(!canEdit())return;
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=layout.length||to>=layout.length||from===to)return;
    layout.splice(to,0,layout.splice(from,1)[0]);
    settings=validate(catalogSettingsFromLayout(layout,settings));
    render();
    $(`li[data-index="${to}"] input`)?.focus();
  }
  button.addEventListener('click',async()=>{
    button.disabled=true;
    try {
      const doc=new DOMParser().parseFromString(getSource(),'text/html');
      const config=doc.querySelector(catalogSelector);
      promos=[...doc.querySelectorAll('[data-cb-native-catalog] [data-catalog-promo]')].map(n=>({id:n.dataset.catalogPromo,title:n.querySelector('h2,h3')?.textContent.trim()||n.dataset.catalogPromo}));
      products=await getProducts();
      picker.open=false;
      search.value='';
      picker.querySelector('[role=status]').textContent='';
      const template=doc.querySelector('template[data-cb-extra-products]');
      for(const link of template?.content.querySelectorAll('a.category-title')||[]){
        const path=link.getAttribute('href');
        if(!products.some(p=>p.path===path))products.push({path,title:link.textContent.trim(),extra:true});
      }
      initialPaths=extraPaths();
      if(!products.length)throw Error('В предпросмотре нет карточек каталога.');
      rebuild(catalogOrder(config));
      dialog.showModal();
    } catch(err) { apply(null,err); }
    finally {button.disabled=false;}
  });
  dialog.addEventListener('click',event=>{
    const action=event.target.closest('button')?.dataset.action;
    const row=event.target.closest('li[data-index]');
    try {
      if(action==='product')changeProduct(event.target.closest('button').dataset.path,false);
      if(action==='remove-product'&&row)changeProduct(layout[Number(row.dataset.index)].path,true);
      if(action==='visibility' && row && canEdit()) {
        const {path}=layout[Number(row.dataset.index)];
        rebuild(toggleCatalogProduct(path,products,settings));
        const index=layout.findIndex(item=>item.path===path);
        $(`li[data-index="${index}"] [data-action="visibility"]`)?.focus();
      }
      if(action==='add')changePromo(event.target.closest('button').dataset.promo,false);
      if(action==='remove'&&row)changePromo(layout[Number(row.dataset.index)].id,true);
      if(action==='cancel')dialog.close();
      if(action==='keys')rebuild({...settings,recommendedOrder:JSON.parse($('#catalog-order-keys').value)});
      if(action==='json')rebuild(JSON.parse($('#catalog-settings-json').value));
      if(row&&['up','down'].includes(action))move(Number(row.dataset.index),Number(row.dataset.index)+(action==='up'?-1:1));
    }catch(err){error(err);}
  });
  $('#catalog-order-list').addEventListener('keydown',event=>{
    if(event.key==='Enter'&&event.target.matches('input')){event.preventDefault();event.target.blur();}
  });
  $('#catalog-order-list').addEventListener('change',event=>{
    if(!event.target.matches('input'))return;
    const value=Number(event.target.value);
    if(!Number.isInteger(value)||value<1||value>layout.length){event.target.reportValidity();return;}
    move(Number(event.target.closest('li').dataset.index),value-1);
  });
  $('#catalog-order-list').addEventListener('dragstart',event=>{
    const row=event.target.closest('li');if(!row)return;
    dragIndex=Number(row.dataset.index);event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',String(dragIndex));
  });
  $('#catalog-order-list').addEventListener('dragover',event=>{if(dragIndex!==undefined)event.preventDefault();});
  $('#catalog-order-list').addEventListener('drop',event=>{
    event.preventDefault();const row=event.target.closest('li');
    if(row)move(dragIndex,Number(row.dataset.index));dragIndex=undefined;
  });
  $('#catalog-order-list').addEventListener('dragend',()=>{dragIndex=undefined;});
  $('#catalog-settings-form').addEventListener('submit',async event=>{
    event.preventDefault();
    try {
      const raw=validate(JSON.parse($('#catalog-settings-json').value));
      const keys=JSON.parse($('#catalog-order-keys').value);
      const rawChanged=JSON.stringify(raw)!==JSON.stringify(settings);
      const keysChanged=JSON.stringify(keys)!==JSON.stringify(settings.recommendedOrder||[]);
      if(rawChanged&&keysChanged)throw Error('Изменены и JSON, и список ключей. Сначала обновите список одной из кнопок.');
      const value=validate(keysChanged?{...raw,recommendedOrder:keys}:raw);
      const paths=extraPaths();
      let extraHtml;
      if(JSON.stringify(paths)!==JSON.stringify(initialPaths)){
        dialog.inert=true;
        extraHtml=paths.length?(await api('/api/recommendations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({paths})})).html:'';
      }
      await apply({...value,hiddenProductUrlFragments:value.hiddenProductUrlFragments??[]},null,extraHtml);dialog.close();
    }catch(err){error(err);}finally{dialog.inert=false;}
  });
  return dialog;

}

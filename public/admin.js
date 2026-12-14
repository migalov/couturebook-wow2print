import {indentHtml} from '/html-indent.js';
import {createSlideEditor} from '/slide-editor.js';
import {createImageEditor} from '/image-editor.js';
import {mobileTarget,setMobileText} from '/ui-mobile-text.js';
import {colorOptions,styleOptions,fillOptions,backgroundOptions,currentBackground,setBlockBackground,currentAppearance,setElementAppearance,elementRole,appearanceCss} from '/ui-appearance.js';
const $ = selector => document.querySelector(selector);
const codeField = $('#code');
let originalCode = '', displayedCode = '';
function setAreaCode(source) {
  originalCode = source;
  codeField.value = $('#show-code').checked ? indentHtml(source) : source;
  displayedCode = codeField.value;
}
function areaCode() {
  return codeField.value === displayedCode ? originalCode : codeField.value;
}
$('#code').insertAdjacentHTML('afterend',`<div id="widget-code-fields" hidden>
  <div class="admin-widget-options">
    <label><input id="widget-reset-style" type="checkbox"> Отключить стандартные стили виджета</label>
    <small>Полный сброс стилей темы внутри обертки site-widget-instance. Задайте оформление через CSS ниже.</small>
    <label><input id="widget-reset-script" type="checkbox"> Отключить встроенные скрипты виджета</label>
    <small>Отключает JS шаблона в HTML. Пользовательский JS ниже продолжит работать.</small>
  </div>
  <label for="widget-css">CSS</label><textarea id="widget-css" spellcheck="false" aria-label="CSS виджета"></textarea>
  <label for="widget-js">JS</label><textarea id="widget-js" spellcheck="false" aria-label="JS виджета"></textarea>
</div>`);
function loadWidgetCode(content){
  const doc=new DOMParser().parseFromString('<body>'+content+'</body>','text/html');
  const settings=doc.querySelector('script[data-cb-widget-settings]');
  const disableScripts=settings?.getAttribute('data-disable-scripts')==='true';settings?.remove();
  for(const [selector,field] of [['style[data-cb-widget-css]','#widget-css'],['script[data-cb-widget-js]','#widget-js']]){
    const node=doc.querySelector(selector);$(field).value=node?.textContent||'';node?.remove();
  }
  const reset=doc.querySelector('style[data-cb-widget-reset]');
  $('#widget-reset-style').checked=Boolean(reset);reset?.remove();
  $('#widget-reset-script').checked=disableScripts||Boolean(doc.querySelector('[data-cb-script-type]'));
  doc.querySelectorAll('script[data-cb-script-type]').forEach(node=>{const type=node.getAttribute('data-cb-script-type');node.removeAttribute('data-cb-script-type');if(type)node.setAttribute('type',type);else node.removeAttribute('type');});
  const wrapper=doc.querySelector('[data-cb-widget-wrapper]');
  if(wrapper)wrapper.replaceWith(...wrapper.childNodes);
  setAreaCode(doc.head.innerHTML+doc.body.innerHTML);
}
function widgetCode(html=areaCode()){
  if(section!=='widgets')return html;
  const doc=new DOMParser().parseFromString('<body>'+html+'</body>','text/html');
  if($('#widget-reset-script').checked)doc.querySelectorAll('script').forEach(node=>{
    if(/json/i.test(node.type))return;
    node.setAttribute('data-cb-script-type',node.getAttribute('type')||'');node.type='application/x-cb-disabled';
  });
  let content=doc.head.innerHTML+doc.body.innerHTML;
  if($('#widget-reset-style').checked){
    const scope='cb-widget-'+resource.id;
    content=`<div class="site-widget-instance site-widget-no-default-style ${scope}" data-cb-widget-wrapper>${content}</div><style data-cb-widget-reset>.${scope} *, .${scope} *::before, .${scope} *::after{all:revert;box-sizing:border-box}</style>`;
  }
  const css=$('#widget-css').value,js=$('#widget-js').value;
  content+='<script type="application/json" data-cb-widget-settings data-disable-scripts="'+$('#widget-reset-script').checked+'">{}</script>';
  if(css)content+='\n<style data-cb-widget-css>'+css.replace(/<\/style/gi,'<\\/style')+'</style>';
  if(js)content+='\n<script data-cb-widget-js>'+js.replace(/<\/script/gi,'<\\/script')+'</script>';
  return content;
}
$('#ui-block-variant').closest('label').after($('#ui-appearance-template').content.cloneNode(true));
$('#block-text').after($('#element-appearance-template').content.cloneNode(true));
$('#element-appearance').insertAdjacentHTML('beforeend',`<div id="element-width-controls">
  <label class="admin-label" for="element-max-width">Максимальная ширина текста</label>
  <div class="admin-width-controls"><input id="element-max-width" type="number" min="1" step="any" placeholder="Как в макете" aria-label="Максимальная ширина текста"><select id="element-width-unit" aria-label="Единица ширины"><option value="px">px</option><option value="ch">ch</option><option value="%">%</option></select></div>
  <button class="admin-back" id="reset-element-width" type="button">Как в макете</button>
  <p class="admin-structure__hint">ch — примерное число символов в строке. На узком экране текст ограничен шириной контейнера.</p>
</div>`);
$('#ui-block-variant').closest('label').after($('#ui-background-template').content.cloneNode(true));
$('#block-properties').prepend($('#block-background-template').content.cloneNode(true));
$('#duplicate-block').insertAdjacentHTML('afterend','<button class="admin-button admin-button--light" id="save-block-widget">Сохранить блок как виджет</button><button class="admin-back" id="edit-linked-widget" hidden>Редактировать этот виджет ↗</button>');
const labels = { pages:'Страницы', content:'Содержимое страницы', categories:'Категории', products:'Продукты', widgets:'Виджеты', layout:'Общий layout', top:'Верх страницы', bottom:'Низ страницы', gallery:'Под галереей', source:'Исходный код', header:'Шапка', footer:'Подвал', head:'HEAD', 'body-site':'BODY сайта', 'body-after-content':'После контента', 'body-constructor':'BODY конструктора' };
let project, section = 'categories', resource, slot, dirty = false, parsed, blocks = [], selectedBlock = -1, textNodes = [], previewSequence = 0;
let deviceWidth = 1440;
let uiLibrary;
let insertionAppearance={},insertionTargets=[],appearanceRequest=0;
let appearanceElements=[];
let previewNodes=new Map(),previewSession='',previewReady=false,previewScroll={x:0,y:0},previewSelected;
let createMode='page';
const categoryRestartMessage='Запущена прежняя версия сервера без импорта категорий. В терминале проекта нажмите Ctrl+C, выполните npm.cmd start, затем повторите импорт. Введенные данные сохранены в этой форме.';
const workspace=$('.admin-editor__workspace'),rail=document.createElement('aside');
rail.className='admin-tool-rail';rail.setAttribute('aria-label','Инструменты редактора');
rail.append($('.admin-editor__bar'),$('.admin-editor__tools'),$('.admin-structure'));
workspace.append(rail);
const structure=document.createElement('details');structure.className='admin-structure-tree';
structure.innerHTML='<summary>Структура области</summary>';
$('#blocks').before(structure);structure.append($('#blocks'));
$('.admin-structure__hint').textContent='Нажмите элемент в предпросмотре. Двойной щелчок — редактировать текст. Цвет и фон доступны рядом с выделением.';
$('.admin-intro').insertAdjacentHTML('afterend','<div class="admin-list-actions" id="list-actions"><button class="admin-button" id="create-page">+ Создать страницу</button><button class="admin-button admin-button--light" id="import-page">Импорт HTML</button><button class="admin-button" id="create-widget">+ Создать виджет</button></div>');
$('.admin-canvas').insertAdjacentHTML('beforeend','<div class="admin-canvas-hint">Щелчок — выбрать · Двойной щелчок — изменить текст · Enter — завершить · Esc — отменить текст</div>');
const optionsHtml=options=>options.map(([value,title])=>`<option value="${value}">${title}</option>`).join('');
$('#list-actions').insertAdjacentHTML('beforeend','<a class="admin-button admin-button--light" id="blog-catalog-link" href="/blog" target="_blank" rel="noopener" hidden>Каталог блога ↗</a><button class="admin-button" id="import-category" hidden>Импортировать категорию</button>');
$('#element-color').innerHTML=optionsHtml(colorOptions);$('#element-style').innerHTML=optionsHtml(styleOptions);$('#element-fill').innerHTML=optionsHtml(backgroundOptions);
$('#block-background').innerHTML=optionsHtml(backgroundOptions);$('#ui-block-background').innerHTML=optionsHtml(backgroundOptions);
const insertionQuery=()=>new URLSearchParams({appearance:JSON.stringify(insertionAppearance),background:$('#ui-block-background').value});
async function openUiLibrary() {
  uiLibrary ||= await api('/api/ui-blocks');
  $('#ui-block-type').innerHTML = uiLibrary.map(b=>`<option value="${b.id}">${esc(b.title)}</option>`).join('');
  updateUiVariants();
  $('#ui-library').showModal();
}
function updateUiVariants() {
  const block = uiLibrary.find(b=>b.id === $('#ui-block-type').value);
  $('#ui-block-description').textContent = block.description;
  $('#ui-block-background').value='default';
  $('#ui-block-variant').innerHTML = block.variants.map(v=>`<option value="${v.id}">${esc(v.title)}</option>`).join('');
  updateUiPreview(true).catch(reportError);
}
async function updateUiPreview(reset=false,preserve=false) {
  if(reset){
    const previousTarget=$('#ui-appearance-target').value;
    if(!preserve)insertionAppearance={};const request=++appearanceRequest;
    const block=await api(`/api/ui-blocks/${$('#ui-block-type').value}/${$('#ui-block-variant').value}`);
    if(request!==appearanceRequest)return;
    insertionTargets=block.appearanceTargets;
    insertionAppearance=Object.fromEntries(Object.entries(insertionAppearance).filter(([key])=>insertionTargets.some(t=>t.key===key)));
    $('#ui-appearance-controls').hidden=!insertionTargets.length;
    $('#ui-appearance-target').innerHTML=insertionTargets.map(t=>`<option value="${t.key}">${esc(t.title)}</option>`).join('');
    if(preserve&&insertionTargets.some(t=>t.key===previousTarget))$('#ui-appearance-target').value=previousTarget;
    $('#ui-appearance-color').innerHTML=optionsHtml(colorOptions);$('#ui-appearance-style').innerHTML=optionsHtml(styleOptions);$('#ui-appearance-fill').innerHTML=optionsHtml(fillOptions);
    syncInsertionAppearance();
  }
  $('#ui-block-preview').src = `/ui-kit/block/${$('#ui-block-type').value}/${$('#ui-block-variant').value}?`+insertionQuery();
}
function syncInsertionAppearance(){
  const key=$('#ui-appearance-target').value,value=insertionAppearance[key]||{};
  $('#ui-appearance-color').value=value.color||'default';$('#ui-appearance-style').value=value.style||'default';$('#ui-appearance-fill').value=value.fill||'default';
  const target=insertionTargets.find(t=>t.key===key);
  $('#ui-mobile-label').hidden=!target?.mobile;
  $('#ui-mobile-text').value=value.mobileText||'';
  $('#ui-appearance-fill-label').hidden=!target?.button&&target?.className!=='cb-ui-steps__item';
  $('#ui-appearance-visibility-label').hidden=!target?.optional;
  $('#ui-appearance-visibility').value=(value.hidden??target?.hidden)?'hide':'show';
}
function changeInsertionAppearance(){
  const key=$('#ui-appearance-target').value;
  insertionAppearance[key]={color:$('#ui-appearance-color').value,style:$('#ui-appearance-style').value,fill:$('#ui-appearance-fill').value};
  if(insertionTargets.find(t=>t.key===key)?.mobile)insertionAppearance[key].mobileText=$('#ui-mobile-text').value;
  if(insertionTargets.find(t=>t.key===key)?.optional)insertionAppearance[key].hidden=$('#ui-appearance-visibility').value==='hide';
  updateUiPreview().catch(reportError);
}
async function insertUiBlock() {
  const block = await api(`/api/ui-blocks/${$('#ui-block-type').value}/${$('#ui-block-variant').value}?`+insertionQuery());
  setAreaCode(areaCode().trimEnd() + '\n\n' + block.localCode + '\n');
  setDirty(true);parseBlocks();
  $('#ui-library').close();
  if(blocks.length) selectBlock(blocks.length-1);
  await refreshPreview();toast('Блок добавлен. Сохраните изменения, когда результат будет готов.');
}
function fitPreview() {
  const scale = Math.min(1,Math.max(100,$('.admin-preview-wrap').clientWidth - 24) / deviceWidth);
  const height = Math.max(200,($('.admin-preview-wrap').clientHeight - 24) / scale);
  $('#preview').style.cssText = `width:${deviceWidth}px;height:${height}px;min-height:0;transform:scale(${scale});transform-origin:top left`;
  $('#preview-stage').style.cssText = `width:${deviceWidth*scale}px;height:${height*scale}px;position:relative;flex-shrink:0`;
  if(previewReady)postPreview('scale',{scale});
}
new ResizeObserver(fitPreview).observe($('.admin-preview-wrap'));
const esc = text => String(text ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let toastTimer;
function toast(text) { $('#toast').textContent = text; $('#toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(()=>$('#toast').hidden=true,3500); }
async function api(url,options) {
  const response = await fetch(url,options);
  if(url==='/api/categories'&&[404,405].includes(response.status))throw new Error(categoryRestartMessage);
  if (!response.ok) { const result = await response.json().catch(()=>({error:`HTTP ${response.status}`})); throw new Error(result.error); }
  return response.headers.get('content-type')?.includes('application/json') ? response.json() : response.text();
}
function setDirty(value) { dirty = value; $('#save-status').textContent = value ? 'Есть изменения' : 'Сохранено'; $('#save').disabled = !value; }
function canLeave() { return !dirty || window.confirm('Изменения не сохранены. Перейти без сохранения?'); }
function resourceList() {
  if (section === 'categories') return project.pages.filter(p=>p.type === 'category');
  if (section === 'pages') return project.pages.filter(p=>['landing','blog'].includes(p.type));
  if (section === 'layout') return project.layout.map(id=>({id,title:labels[id]}));
  return project[section];
}
async function showList(next = section) {
  if (!canLeave()) return;
  section = next; resource = undefined; setDirty(false);
  document.body.classList.remove('is-editing');previewReady=false;
  $('#import-blog').hidden=next!=='pages';
  $('#blog-catalog-link').hidden=next!=='pages';
  $('#import-category').hidden=next!=='categories';
  $('#create-page').hidden=next!=='pages';$('#import-page').hidden=next!=='pages';$('#create-widget').hidden=next!=='widgets';
  $('#list-screen').hidden = false; $('#editor-screen').hidden = true;
  $('#screen-title').textContent = labels[section];
  document.querySelectorAll('[data-section]').forEach(button=>button.classList.toggle('is-active',button.dataset.section === section));
  const descriptions = {pages:['Страницы сайта','Лендинги и статьи блога с редактируемым содержимым.'],categories:['Страницы категорий','Контент над каталогом и под ним. Каталог сохраняет разметку CMS.'], products:['Продукты коллекции Status','Три области контента для каждого продукта. Калькулятор показан как локальная копия.'], widgets:['Библиотека виджетов','Развернутые примеры с сайта. Изменения общих виджетов применяются к их локальным использованиям.'],layout:['Оболочка сайта','Общие области шапки, подвала, HEAD и BODY.']};
  $('#list-title').textContent = descriptions[section][0]; $('#list-description').textContent = descriptions[section][1];
  $('#resource-list').innerHTML = resourceList().map(item=>{
    const imageUrl = item.image ? project.assets?.[item.image]?.local || item.image : null;
    const detail = section === 'pages' ? (item.type==='blog'?'Блог · ':'Лендинг · ')+item.url : section === 'categories' ? '2 области · верх и низ каталога' : section === 'products' ? `${item.collectionLabel} · ${item.price}` : section === 'widgets' ? `${item.noDefaultStyle ? 'Со сбросом стилей' : 'Стандартные стили'} · ${item.usedOn.length} использований` : 'Общая область всех страниц';
    const href = ['pages','categories'].includes(section) ? item.url||'/'+item.id : section === 'products' ? item.url : section === 'widgets' ? `/widget/${item.id}` : '/status-collection';
    return `<article class="admin-card"><div class="admin-card__image">${imageUrl ? `<img src="${esc(imageUrl)}" alt="${esc(item.shortTitle || item.title)}" loading="lazy">` : `<span class="admin-card__letter">${section === 'categories' ? 'Status' : section === 'widgets' ? '◇' : 'CB'}</span>`}</div><div class="admin-card__body"><p class="admin-eyebrow">${esc(section === 'products' ? 'ПРОДУКТ' : labels[section].toUpperCase())}</p><h3>${esc(item.shortTitle || item.title)}</h3><div class="admin-card__description">${esc(detail)}</div><div class="admin-card__footer"><button class="admin-button admin-button--light" data-edit="${esc(item.id)}">Редактировать</button><a href="${esc(href)}" target="_blank" rel="noopener">Посмотреть ↗</a></div></div></article>`;
  }).join('');
  $('#resource-list').querySelectorAll('[data-edit]').forEach(button=>button.addEventListener('click',()=>openResource(button.dataset.edit).catch(reportError)));
}
async function openResource(id) {
  if(resource&&!canLeave())return;
  resource = await api(`/api/resource/${section}/${id}`);
  document.body.classList.add('is-editing');previewScroll={x:0,y:0};previewSelected=null;
  $('#list-screen').hidden = true; $('#editor-screen').hidden = false;
  fitPreview();
  $('#resource-name').textContent = resource.title;
  $('#export-ui-option').hidden = section !== 'pages' || !project.pages.some(page=>page.id===id && page.type==='landing');
  $('#export-ui-styles').checked = true;
  const top = new DOMParser().parseFromString(resource.content.top ?? '', 'text/html');
  setAssetDownload('#download-collection-css', top.querySelector('link[data-cb-collection-css]')?.getAttribute('href'), '/css/cb-collections.css');
  setAssetDownload('#download-collection-js', top.querySelector('script[data-cb-native-catalog-runtime]')?.getAttribute('src'), '/js/cb-native-catalog.js');
  $('#add-ui-block').textContent=section==='widgets'?'Добавить блок из UI-kit':'Добавить блок';
  $('#screen-title').textContent = labels[section];
  $('#slot-tabs').innerHTML = resource.slots.map(s=>`<button data-slot="${s}">${labels[s] || s}</button>`).join('');
  $('#slot-tabs').querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>changeSlot(button.dataset.slot)));
  changeSlot(resource.slots[0],true);
  $('#widget-info').replaceChildren();
  if (section === 'widgets') {
    const widget = project.widgets.find(w=>w.id === id);
    const insertion = widget.hash ? `<div class="widget-container" data-hash="${widget.hash}"></div>` : `<div class="widget-container" data-local-widget="${widget.id}"></div>`;
    $('#widget-info').innerHTML = `<p>CMS ID: ${esc(widget.cmsId || 'неизвестен')}<br>Хэш вставки: ${esc(widget.hash || 'неизвестен')}</p><p>Локальная вставка:</p><code>${esc(insertion)}</code><p>Использования: ${widget.usedOn.length ? widget.usedOn.map(u=>esc(`${u.id} / ${labels[u.slot]}`)).join('<br>') : 'пока нет'}</p>`;
  }
}
function changeSlot(next,initial = false) {
  if (!initial && !canLeave()) return;
  previewScroll={x:0,y:0};previewSelected=null;
  slot = next; setAreaCode(resource.content[slot]);
  $('#widget-code-fields').hidden=section!=='widgets';
  $('#code-panel label[for=code]').textContent=section==='widgets'?'HTML':'HTML / CSS / JS выбранной области';
  if(section==='widgets'){$('#show-code').checked=true;loadWidgetCode(resource.content[slot]);$('#code-panel').hidden=false;}
  setDirty(false);
  $('#slot-tabs').querySelectorAll('button').forEach(button=>button.classList.toggle('is-active',button.dataset.slot === slot));
  parseBlocks(); refreshPreview().catch(reportError);
}
async function refreshPreview() {
  const sequence = ++previewSequence;
  previewReady=false;previewNodes=new Map();
  [...parsed.querySelectorAll('body *')].forEach((node,index)=>{
    if(node.closest('script,style,template,svg')||node.matches('link,meta,br,source'))return;
    const id='n'+index;node.setAttribute('data-cb-preview-node',id);previewNodes.set(id,node);
  });
  const preview = await api(`/api/preview/${section}/${resource.id}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slot,content:widgetCode(parsed.head.innerHTML+parsed.body.innerHTML),editor:true})});
  if (sequence !== previewSequence) return;
  previewSession=crypto.randomUUID();
  $('#preview').removeAttribute('srcdoc');
  $('#preview').src = preview.url;
}
function parseBlocks() {
  previewReady=false;
  parsed = new DOMParser().parseFromString(`<body>${areaCode()}</body>`,'text/html');
  blocks=[];
  function collect(parent){
    for(const node of parent.children){
      if(['STYLE','SCRIPT','LINK','TEMPLATE'].includes(node.tagName))continue;
      const wrapper=node.matches('.cb-collection-page,.content-html-source,.container-widget,.site-widget-instance') || (node.tagName==='DIV'&&!node.matches('[data-cb-ui-block],.widget-container')&&node.querySelector('section,article,aside,[data-cb-ui-block],.widget-container'));
      if(wrapper&&node.children.length)collect(node);else blocks.push(node);
    }
  }
  collect(parsed.body);
  selectedBlock = -1; $('#block-properties').hidden = true;
  $('#blocks').innerHTML = blocks.length ? blocks.map((block,i)=>{const widget=project.widgets.find(w=>w.id===block.dataset.localWidget||(w.hash&&w.hash===block.dataset.hash));return `<button class="admin-block" data-block="${i}"><small>${String(i+1).padStart(2,'0')} · ${widget?'виджет':esc(block.tagName.toLowerCase())}</small>${esc(widget?.title||block.querySelector('h1,h2,h3')?.textContent.trim().slice(0,90) || block.getAttribute('aria-label') || block.className || 'Блок контента')}</button>`;}).join('') : '<p class="admin-structure__hint">В этой области нет крупных блоков. Редактируйте ее код.</p>';
  $('#blocks').querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>selectBlock(Number(button.dataset.block))));
}
const imageEditor=createImageEditor($('#block-properties'),()=>{
  syncSourceCode();
  setDirty(true);
  refreshPreview().catch(reportError);
});
const slideEditor=createSlideEditor($('#block-properties'),{
  show(root,index){if(previewReady)postPreview('slide',{id:previewId(root),index});},
  changed(){syncSourceCode();setDirty(true);refreshPreview().catch(reportError);},
  rebuild(structure){
    previewSelected=null;
    if(structure)serializeBlocks();else selectBlock(selectedBlock,false);
  }
});
function selectBlock(index,locate=true,node=null) {
  selectedBlock = index;
  $('#blocks').querySelectorAll('button').forEach(button=>button.classList.toggle('is-active',Number(button.dataset.block) === index));
  $('#block-properties').hidden = false;
  const scope=slideEditor.select(blocks[index],node);
  imageEditor.select(scope,node);
  const walker = document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
  textNodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.textContent.trim() && node.parentElement.closest('h1,h2,h3,h4,p,a,li') && !node.parentElement.closest('script,style,.cb-ui-copy--mobile')) textNodes.push(node);
  }
  $('#text-target').innerHTML = textNodes.map((e,i)=>`<option value="${i}">${esc(e.parentElement.tagName.toLowerCase()+' · '+e.textContent.trim().slice(0,45))}</option>`).join('');
  $('#block-text').value = textNodes[0]?.textContent.trim() || '';
  $('#block-text').disabled = !textNodes.length; $('#apply-text').disabled = !textNodes.length;
  const block=blocks[index],linked=block.matches('.widget-container[data-local-widget],.widget-container[data-hash]');
  $('#block-background-label').hidden=linked;
  $('#block-background').value=currentBackground(block);
  $('#save-block-widget').hidden=linked;
  $('#edit-linked-widget').hidden=!linked||!linkedWidget(block);
  appearanceElements=linked?[]:[block,...(scope===block?[]:[scope]),...scope.querySelectorAll('*')].filter(e=>!e.closest('script,style,template,svg')&&!['LINK','META','BR','WBR','SOURCE'].includes(e.tagName));
  $('#appearance-target').innerHTML=appearanceElements.map((e,i)=>`<option value="${i}">${esc(i===0?'Сам блок / секция':`${e.tagName.toLowerCase()}${e.classList[0]?'.'+e.classList[0]:''} · ${e.textContent.trim().replace(/\s+/g,' ').slice(0,40)}`)}</option>`).join('');
  syncElementAppearance();
  if(previewReady&&locate){const id=previewId(blocks[index]);if(id)postPreview('locate',{id});}
}
function linkedWidget(block){return project.widgets.find(w=>w.id===block?.dataset.localWidget||(w.hash&&w.hash===block?.dataset.hash));}
function selectedAppearanceRole(){
  const element=appearanceElements[Number($('#appearance-target').value)];
  if(!element)return null;
  const known=elementRole(element);
  return known?.element===element?known:{block:blocks[selectedBlock],element,className:/^H[1-6]$/.test(element.tagName)?'cb-ui-custom__heading':'cb-ui-custom__element'};
}
function syncElementAppearance(){
  const role=selectedAppearanceRole();
  $('#element-appearance').hidden=!role;
  if(!role)return;
  const mobile=mobileTarget(role.element);
  $('#element-mobile-controls').hidden=!mobile;
  $('#element-mobile-text').value=mobile?.querySelector(':scope > .cb-ui-copy--mobile')?.textContent||'';
  const value=currentAppearance(role.element,role.className);
  $('#element-color').value=value.color;$('#element-style').value=value.style;$('#element-fill').value=currentBackground(role.element)==='default'&&value.fill!=='default'?(value.fill==='bronze'?'bronze-fill':value.fill):currentBackground(role.element);
  $('#element-width-controls').hidden=!/^(H[1-6]|P|DIV|SECTION|ARTICLE|BLOCKQUOTE|LI|FIGCAPTION)$/.test(role.element.tagName);
  const width=role.element.dataset.cbMaxWidth?.match(/^([\d.]+)(px|ch|%)$/);
  $('#element-max-width').value=width?.[1]||'';$('#element-width-unit').value=width?.[2]||'px';
}
function changeElementWidth(reset=false){
  const role=selectedAppearanceRole();if(!role)return;
  const input=$('#element-max-width'),unit=$('#element-width-unit').value;
  if(!reset&&input.value!==''&&(!input.checkValidity()||!Number.isFinite(Number(input.value)))){input.reportValidity();return;}
  const element=role.element;
  if(reset||input.value===''){
    if(element.dataset.cbMaxWidth!==undefined){
      const previous=JSON.parse(element.dataset.cbOriginalMaxWidth||'["",""]');
      element.style.removeProperty('max-width');
      if(previous[0])element.style.setProperty('max-width',previous[0],previous[1]);
      delete element.dataset.cbMaxWidth;delete element.dataset.cbOriginalMaxWidth;
    }
  }else{
    if(element.dataset.cbMaxWidth===undefined)element.dataset.cbOriginalMaxWidth=JSON.stringify([element.style.getPropertyValue('max-width'),element.style.getPropertyPriority('max-width')]);
    element.dataset.cbMaxWidth=Number(input.value)+unit;
    element.style.setProperty('max-width',`min(100%, ${element.dataset.cbMaxWidth})`,'important');
  }
  const targetIndex=Number($('#appearance-target').value);
  serializeBlocks();$('#appearance-target').value=String(targetIndex);syncElementAppearance();
}
function changeElementAppearance(){
  const textIndex=Number($('#text-target').value),targetIndex=Number($('#appearance-target').value),role=selectedAppearanceRole();
  if(!role)return;
  const background=$('#element-fill').value;
  if($('#element-style').value!=='default')role.element.classList.add(role.className);
  setElementAppearance(role.element,role.className,{color:$('#element-color').value,style:$('#element-style').value});
  setBlockBackground(role.element,background);
  ensureAppearanceCss(role.block);
  serializeBlocks();
  $('#text-target').value=String(textIndex);$('#block-text').value=textNodes[textIndex]?.textContent.trim()||'';$('#appearance-target').value=String(targetIndex);syncElementAppearance();
}
function ensureAppearanceCss(block){
  // A unique scope also supports imported HTML and avoids affecting neighboring sections.
  const scope=block.dataset.cbStyleScope||('s-'+crypto.randomUUID());block.dataset.cbStyleScope=scope;
  let style=parsed.querySelector(`style[data-cb-editor-style="${scope}"]`);
  if(!style){style=parsed.createElement('style');style.setAttribute('data-cb-editor-style',scope);block.before(style);}
  style.textContent=appearanceCss(block.dataset.cbUiBlock,`[data-cb-style-scope="${scope}"]`);
}
function changeBlockBackground(){
  const block=blocks[selectedBlock];
  if(!block)return;
  setBlockBackground(block,$('#block-background').value);
  ensureAppearanceCss(block);
  serializeBlocks();
}
function serializeBlocks(index = selectedBlock) {
  syncSourceCode();
  setDirty(true); parseBlocks(); if (index >= 0 && blocks[index]) selectBlock(index);
  refreshPreview().catch(reportError);
}
function blockBundle(block) {
  const type=block.dataset.cbUiBlock;
  const nodes=[block];let before=block.previousElementSibling;
  while(before&&((type&&before.getAttribute('data-cb-ui-style')===type)||(block.dataset.cbStyleScope&&before.getAttribute('data-cb-editor-style')===block.dataset.cbStyleScope))){nodes.unshift(before);before=before.previousElementSibling;}
  const after=block.nextElementSibling;
  if(type&&after?.getAttribute('data-cb-ui-script')===type)nodes.push(after);
  return nodes;
}
function openSaveWidget(){
  const block=blocks[selectedBlock];if(!block)return;
  $('#new-widget-title').value=block.querySelector('h1,h2,h3')?.textContent.trim().slice(0,150)||'Новый виджет';
  $('#replace-with-widget').checked=true;$('#save-widget-dialog').showModal();$('#new-widget-title').focus();
}
async function saveBlockAsWidget(event){
  event.preventDefault();const block=blocks[selectedBlock];if(!block)return;
  const button=$('#confirm-save-widget');button.disabled=true;
  try{
    const marker=crypto.randomUUID();block.dataset.cbExtract=marker;
    const content=sourceHtml();delete block.dataset.cbExtract;
    const result=await api('/api/widgets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:$('#new-widget-title').value,content,marker})});
    project.widgets.push(result.widget);$('#count-widgets').textContent=project.widgets.length;
    if($('#replace-with-widget').checked){
      const insertion=parsed.createElement('div');insertion.className='widget-container';insertion.dataset.localWidget=result.widget.id;
      const bundle=blockBundle(block);block.replaceWith(insertion);
      // Other copies can still need the same shared styles/scripts. Keep those dependencies.
      bundle.filter(e=>e!==block).forEach(e=>{const type=e.getAttribute('data-cb-ui-style')||e.getAttribute('data-cb-ui-script');const scope=e.getAttribute('data-cb-editor-style');if((type&&!parsed.querySelector(`[data-cb-ui-block="${type}"]`))||(scope&&!parsed.querySelector(`[data-cb-style-scope="${scope}"]`)))e.remove();});
      serializeBlocks();
    }
    $('#save-widget-dialog').close();toast($('#replace-with-widget').checked?'Виджет создан. Сохраните область с общей вставкой.':'Виджет создан и доступен в библиотеке.');
  }finally{button.disabled=false;}
}
function moveBlock(direction) {
  const block=blocks[selectedBlock],target=blocks[selectedBlock+direction];
  if(!block||!target||block.parentNode!==target.parentNode)return;
  const moving=blockBundle(block),destination=blockBundle(target);
  const reference=direction<0?destination[0]:destination[destination.length-1].nextSibling;
  moving.forEach(node=>block.parentNode.insertBefore(node,reference));
  serializeBlocks(selectedBlock+direction);
}
async function save() {
  const saved=await api(`/api/resource/${section}/${resource.id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({slot,content:widgetCode()})});
  if(typeof saved.content==='string'){if(section==='widgets')loadWidgetCode(saved.content);else setAreaCode(saved.content);}
  resource.content[slot] = saved.content; setDirty(false); toast('Изменения сохранены на этом ПК');
  project = await api('/api/project');
}
function exportAreaCode() {
  const includeUiStyles = $('#export-ui-option').hidden || $('#export-ui-styles').checked;
  return api('/api/export-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:widgetCode(),includeUiStyles})});
}
async function copyCode() {
  const code=await exportAreaCode();
  await navigator.clipboard.writeText(section === 'categories' ? indentHtml(code) : code);
  toast('Код выбранной области скопирован');
}
async function downloadCss() {
  const filename = `${resource.id}-${slot}.css`;
  const html = await exportAreaCode();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const css = [...doc.querySelectorAll('style')]
    .filter(style => !style.type || style.type.toLowerCase() === 'text/css')
    .map(style => {
      const media = style.getAttribute('media')?.trim();
      const content = style.textContent.trim();
      return content && media ? `@media ${media} {\n${content}\n}` : content;
    })
    .filter(Boolean)
    .join('\n\n');
  if (!css) { toast('В выбранной области нет CSS для скачивания'); return; }
  await downloadText(filename, css + '\n', 'text/css');
}
async function downloadJs() {
  const filename = `${resource.id}-${slot}.js`;
  const html = await exportAreaCode();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const scripts = [...doc.querySelectorAll('script:not([src])')]
    .filter(script => /^(?:|(?:text|application)\/(?:java|ecma)script|module)$/i.test(script.type.trim()))
    .map(script => script.textContent.trim())
    .filter(Boolean);
  if (!scripts.length) { toast('В выбранной области нет встроенного JS для скачивания'); return; }
  await downloadText(filename, scripts.join('\n;\n\n') + '\n', 'text/javascript');
}
function setAssetDownload(selector, href, path) {
  const link = $(selector);
  link.hidden = href?.split('?')[0] !== path;
  if (link.hidden) link.removeAttribute('href');
  else link.href = href;
}
async function downloadText(filename, content, mimeType, minify = $('#minify-download').checked) {
  if (minify) {
    const loader = mimeType === 'text/css' ? 'css' : 'js';
    content = await api('/api/minify-download', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({content,loader})
    });
    filename = filename.replace(/\.(css|js)$/, '.min.$1');
  }
  const url = URL.createObjectURL(new Blob([content], {type: mimeType + ';charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function downloadSharedAsset(link, mimeType) {
  const url = new URL(link.href);
  const content = await api(url.href);
  await downloadText(url.pathname.split('/').pop(), content, mimeType, true);
}
function reportError(error) { toast(error.message); console.error(error); }

function postPreview(type,data={}){$('#preview').contentWindow?.postMessage({cbEditor:true,session:previewSession,type,...data},'*');}
function previewId(element){return [...previewNodes].find(([,node])=>node===element)?.[0];}
function syncSourceCode(){
  setAreaCode(sourceHtml());
}
function sourceHtml(){
  const copy=parsed.documentElement.cloneNode(true);
  copy.querySelectorAll('[data-cb-preview-node]').forEach(e=>e.removeAttribute('data-cb-preview-node'));
  return copy.querySelector('head').innerHTML+copy.querySelector('body').innerHTML;
}
function previewSelection(id){
  let node=previewNodes.get(id);
  if(!node||!parsed.contains(node))return;
  const index=blocks.findIndex(block=>block===node||block.contains(node));
  if(index<0)return;
  const linked=linkedWidget(blocks[index]);
  selectBlock(index,false,node);
  if(linked)node=blocks[index];
  node=node.closest('.cb-ui-copy--main,.cb-ui-copy--mobile')?.parentElement||node;
  const target=appearanceElements.indexOf(node);
  if(target>=0){$('#appearance-target').value=String(target);syncElementAppearance();}
  previewSelected=previewId(node);
  postPreview('selection',{id:previewSelected,label:linked?linked.title:node.tagName.toLowerCase()+(node===blocks[index]?' · весь блок':''),linked:Boolean(linked),color:$('#element-color').value,fill:$('#element-fill').value,style:$('#element-style').value});
}
function updatePreviewAppearance(data){
  if(!['color','fill','style'].includes(data.property))return;
  const allowed=data.property==='color'?colorOptions:data.property==='fill'?backgroundOptions:styleOptions;
  if(!allowed.some(([value])=>value===data.value))return;
  previewSelection(data.id);
  const role=selectedAppearanceRole();if(!role)return;
  $('#element-'+data.property).value=data.value;
  if($('#element-style').value!=='default')role.element.classList.add(role.className);
  setElementAppearance(role.element,role.className,{color:$('#element-color').value,style:$('#element-style').value});
  setBlockBackground(role.element,$('#element-fill').value);ensureAppearanceCss(role.block);
  syncSourceCode();setDirty(true);
  postPreview('patch',{id:previewId(role.element),classes:role.element.className,blockId:previewId(role.block),scope:role.block.dataset.cbStyleScope,css:[...parsed.querySelectorAll('style[data-cb-editor-style]')].map(e=>e.textContent).join('\n')});
  previewSelection(previewId(role.element));
}
function receiveText(data){
  const node=previewNodes.get(data.id);
  if(!node||!parsed.contains(node)||typeof data.html!=='string'||data.html.length>100000||node.closest('.widget-container[data-local-widget],.widget-container[data-hash]'))return;
  if(!node.matches('h1,h2,h3,h4,h5,h6,p,span,a,li,em,strong,b,i,small,figcaption,blockquote,button,label'))return;
  const fragment=new DOMParser().parseFromString('<body>'+data.html+'</body>','text/html');
  const links=[...node.querySelectorAll('a[href]')];
  const usedLinks=new Set();
  for(const child of [...fragment.body.querySelectorAll('*')]){
    if(child.tagName==='A'){
      const original=links.find(link=>link.getAttribute('data-cb-preview-node')===child.getAttribute('data-cb-preview-node') && child.hasAttribute('data-cb-preview-node'))
        || links.find(link=>link.getAttribute('href')===child.getAttribute('href'));
      if(!original){child.replaceWith(...child.childNodes);continue;}
      for(const attr of [...child.attributes])child.removeAttribute(attr.name);
      for(const attr of original.attributes){
        if(!usedLinks.has(original)||!['id','data-cb-preview-node'].includes(attr.name))child.setAttribute(attr.name,attr.value);
      }
      usedLinks.add(original);
      continue;
    }
    if(!['BR','EM','STRONG','B','I','SPAN','SMALL','U','S','SUB','SUP'].includes(child.tagName)){child.replaceWith(...child.childNodes);continue;}
    for(const attr of [...child.attributes])if(!['class','style','data-cb-preview-node'].includes(attr.name))child.removeAttribute(attr.name);
  }
  node.innerHTML=fragment.body.innerHTML;
  node.querySelectorAll('[data-cb-preview-node]').forEach(e=>previewNodes.set(e.getAttribute('data-cb-preview-node'),e));
  syncSourceCode();setDirty(true);
  const textIndex=Number($('#text-target').value);$('#block-text').value=textNodes[textIndex]?.textContent.trim()||'';
}
$('#preview').addEventListener('load',()=>{if(resource)postPreview('init',{scroll:previewScroll,scale:Math.min(1,Math.max(100,$('.admin-preview-wrap').clientWidth-24)/deviceWidth)});});
window.addEventListener('message',event=>{
  const data=event.data;
  if(event.source!==$('#preview').contentWindow||!data?.cbEditor||data.session!==previewSession||!resource)return;
  if(data.type==='ready'){previewReady=true;slideEditor.ready();if(previewSelected)previewSelection(previewSelected);return;}
  if(!previewReady)return;
  try{
    if(data.type==='select')previewSelection(data.id);
    if(data.type==='text')receiveText(data);
    if(data.type==='editing'&&!data.active&&previewSelected)previewSelection(previewSelected);
    if(data.type==='appearance')updatePreviewAppearance(data);
    if(data.type==='scroll'&&Number.isFinite(data.x)&&Number.isFinite(data.y))previewScroll={x:data.x,y:data.y};
    if(data.type==='block'){const block=blocks[selectedBlock];if(block)previewSelection(previewId(block));}
    if(data.type==='widget')$('#edit-linked-widget').click();
    if(data.type==='save')save().catch(reportError);
  }catch(error){reportError(error);}
});
$('#list-actions').insertAdjacentHTML('beforeend','<button class="admin-button" id="import-blog" hidden>Импортировать статью</button>');
$('#import-blog').addEventListener('click',()=>openCreate('blog'));
function openCreate(mode){
  createMode=mode;const form=$('#create-resource-form');form.reset();$('#create-error').hidden=true;
  const widget=mode==='widget';
  $('#create-resource-title').textContent=widget?'Создать виджет':mode==='import'?'Импортировать страницу':'Создать страницу';
  $('#create-slug-label').hidden=$('#create-display-label').hidden=widget;
  form.elements.slug.required=!widget;
  $('#create-import-fields').hidden=mode==='page';
  form.elements.content.required=mode==='import';
  const blog=mode==='blog',category=mode==='category'||blog;
  $('#category-source-label').firstChild.textContent=blog?'Источник статьи':'Источник категории';
  $('#category-url-label').firstChild.textContent=blog?'Ссылка на статью':'Ссылка на категорию';
  $('#category-url-label small').textContent=blog?'Загрузится статья с одной редактируемой областью.':'Загрузится категория с двумя редактируемыми областями.';
  $('#category-import-hint').textContent=blog?'Редактируется только содержимое .content-html-source. Оболочка статьи сохраняется.':'В категории должны быть две области .content-html-source: над каталогом и под ним.';
  if(category)$('#create-resource-title').textContent=blog?'Импортировать статью':'Импортировать категорию';
  $('#create-display-label').hidden=widget||category;
  $('#category-source-label').hidden=$('#category-import-hint').hidden=!category;
  $('#create-html-hint').hidden=category;
  updateCategorySource();
  $('#submit-create-resource').textContent=category?'Импортировать и открыть':'Создать и открыть';
  $('#create-resource-dialog').showModal();form.elements.title.focus();
}
$('#create-page').addEventListener('click',()=>openCreate('page'));
$('#import-category').addEventListener('click',()=>openCreate('category'));
function updateCategorySource(){
  const form=$('#create-resource-form'),byUrl=['category','blog'].includes(createMode)&&$('#category-source-mode').value==='url';
  $('#category-url-label').hidden=!byUrl;
  form.elements.sourceUrl.disabled=!byUrl;form.elements.sourceUrl.required=byUrl;
  $('#create-html-fields').hidden=byUrl;
  form.elements.content.disabled=byUrl;
  form.elements.content.required=!byUrl&&['import','category','blog'].includes(createMode);
  $('#import-html-file').disabled=byUrl;
}
$('#category-source-mode').addEventListener('change',updateCategorySource);
$('#import-page').addEventListener('click',()=>openCreate('import'));
$('#create-widget').addEventListener('click',()=>openCreate('widget'));
$('#cancel-create-resource').addEventListener('click',()=>$('#create-resource-dialog').close());
$('#import-html-file').addEventListener('change',async event=>{
  const file=event.target.files[0];if(!file)return;
  if(file.size>2_000_000){$('#create-error').textContent='HTML не должен превышать 2 МБ';$('#create-error').hidden=false;event.target.value='';return;}
  try{$('#create-resource-form').elements.content.value=await file.text();}catch(error){reportError(error);}
});
$('#create-resource-form').addEventListener('submit',async event=>{
  event.preventDefault();const button=$('#submit-create-resource');button.disabled=true;$('#create-error').hidden=true;
  const buttonTitle=button.textContent;
  if(createMode==='category')button.textContent='Импортируем…';
  try{
    const form=event.currentTarget,data=Object.fromEntries(new FormData(form));
    data.content??='';
    if(createMode==='category'){data.type='category';if(data.sourceUrl)data.content='';else if(!data.content.trim())throw Error('Выберите полный HTML-файл категории или вставьте его код');}
    if(createMode==='blog'){data.type='blog';if(data.sourceUrl)data.content='';else if(!data.content.trim())throw Error('Вставьте полный HTML статьи');}
    if(createMode==='import'&&!data.content.trim())throw Error('Выберите HTML-файл или вставьте код');
    const result=await api(createMode==='widget'?'/api/widgets':createMode==='category'?'/api/categories':'/api/pages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    project=await api('/api/project');
    $('#count-categories').textContent=project.pages.filter(p=>p.type==='category').length;
    $('#count-widgets').textContent=project.widgets.length;$('#count-pages').textContent=project.pages.filter(p=>['landing','blog'].includes(p.type)).length;
    const warningCount=result.page?.importWarnings?.length||0;
    $('#create-resource-dialog').close();await showList(createMode==='widget'?'widgets':createMode==='category'?'categories':'pages');
    await openResource((result.widget||result.page).id);toast(createMode==='widget'?'Виджет создан':'Страница создана');
    if(warningCount)toast(`Категория импортирована. Не загружено ресурсов: ${warningCount}. Подробности — в отчете импорта.`);
  }catch(error){$('#create-error').textContent=error.message;$('#create-error').hidden=false;}finally{button.disabled=false;button.textContent=buttonTitle;}
});
document.querySelectorAll('[data-section]').forEach(button=>button.addEventListener('click',()=>showList(button.dataset.section).catch(reportError)));
$('#back').addEventListener('click',()=>showList().catch(reportError));
$('#show-code').addEventListener('change',()=>{
  setAreaCode(areaCode());
  $('#code-panel').hidden = !$('#show-code').checked;
});
['#widget-css','#widget-js','#widget-reset-style','#widget-reset-script'].forEach(selector=>$(selector).addEventListener('input',()=>{setDirty(true);parseBlocks();}));
$('#code').addEventListener('input',()=>{setDirty(true);parseBlocks();});
$('#refresh').addEventListener('click',()=>refreshPreview().catch(reportError));
$('#save').addEventListener('click',()=>save().catch(reportError));
$('#copy').addEventListener('click',()=>copyCode().catch(reportError));
$('#download-css').addEventListener('click',()=>downloadCss().catch(reportError));
$('#download-js').addEventListener('click',()=>downloadJs().catch(reportError));
for (const [selector, mimeType] of [['#download-collection-css','text/css'], ['#download-collection-js','text/javascript']]) {
  $(selector).addEventListener('click',event=>{
    if (!$('#minify-download').checked) return;
    event.preventDefault();
    downloadSharedAsset(event.currentTarget,mimeType).catch(reportError);
  });
}
$('#add-ui-block').addEventListener('click',()=>openUiLibrary().catch(reportError));
$('#close-ui-library').addEventListener('click',()=>$('#ui-library').close());
$('#ui-block-type').addEventListener('change',updateUiVariants);
$('#ui-block-variant').addEventListener('change',()=>updateUiPreview(true,true).catch(reportError));
$('#ui-block-background').addEventListener('change',()=>updateUiPreview().catch(reportError));
$('#block-background').addEventListener('change',changeBlockBackground);
$('#appearance-target').addEventListener('change',()=>{
  syncElementAppearance();
  imageEditor.choose(selectedAppearanceRole()?.element);
});
$('#element-max-width').addEventListener('change',()=>changeElementWidth());
$('#element-width-unit').addEventListener('change',()=>changeElementWidth());
$('#reset-element-width').addEventListener('click',()=>changeElementWidth(true));
$('#save-block-widget').addEventListener('click',openSaveWidget);
$('#save-widget-form').addEventListener('submit',event=>saveBlockAsWidget(event).catch(reportError));
$('#cancel-save-widget').addEventListener('click',()=>$('#save-widget-dialog').close());
$('#edit-linked-widget').addEventListener('click',()=>{const widget=linkedWidget(blocks[selectedBlock]);if(!widget||!canLeave())return;setDirty(false);section='widgets';document.querySelectorAll('[data-section]').forEach(b=>b.classList.toggle('is-active',b.dataset.section==='widgets'));openResource(widget.id).catch(reportError);});
$('#ui-appearance-target').addEventListener('change',syncInsertionAppearance);
$('#ui-mobile-text').addEventListener('change',changeInsertionAppearance);
$('#apply-mobile-text').addEventListener('click',()=>{
  const target=mobileTarget(selectedAppearanceRole()?.element);
  if(!target)return;
  const index=appearanceElements.indexOf(target);
  setMobileText(target,$('#element-mobile-text').value);
  serializeBlocks();
  $('#appearance-target').value=String(index);
  syncElementAppearance();
});
['color','style','fill','visibility'].forEach(name=>$('#ui-appearance-'+name).addEventListener('change',changeInsertionAppearance));
$('#insert-ui-block').addEventListener('click',()=>insertUiBlock().catch(reportError));
$('#text-target').addEventListener('change',()=>{const node=textNodes[Number($('#text-target').value)];$('#block-text').value=node?.textContent.trim()||'';const parent=node?.parentElement,role=parent?elementRole(parent):null,index=appearanceElements.indexOf(role?.element||parent);if(index>=0)$('#appearance-target').value=String(index);syncElementAppearance();});
['color','style','fill'].forEach(name=>$('#element-'+name).addEventListener('change',changeElementAppearance));
$('#apply-text').addEventListener('click',()=>{const node = textNodes[Number($('#text-target').value)];if (node) {const previous=node.textContent;node.textContent = (previous.match(/^\s*/)?.[0] || '') + $('#block-text').value + (previous.match(/\s*$/)?.[0] || '');serializeBlocks();}});
$('#move-up').addEventListener('click',()=>moveBlock(-1));
$('#move-down').addEventListener('click',()=>moveBlock(1));
$('#duplicate-block').addEventListener('click',()=>{const block=blocks[selectedBlock];if(!block)return;const bundle=blockBundle(block),reference=bundle[bundle.length-1].nextSibling,oldScope=block.dataset.cbStyleScope,newScope='s-'+crypto.randomUUID();bundle.forEach(node=>{const clone=node.cloneNode(true);if(clone.nodeType===Node.ELEMENT_NODE){clone.removeAttribute('id');clone.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));if(oldScope){if(clone.dataset.cbStyleScope===oldScope)clone.dataset.cbStyleScope=newScope;if(clone.dataset.cbEditorStyle===oldScope){clone.dataset.cbEditorStyle=newScope;clone.textContent=clone.textContent.split(oldScope).join(newScope);}}}block.parentNode.insertBefore(clone,reference);});serializeBlocks(selectedBlock+1);});
document.querySelectorAll('[data-width]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('[data-width]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));deviceWidth = button.dataset.width === '100%' ? 1440 : parseInt(button.dataset.width,10);fitPreview();}));
window.addEventListener('beforeunload',event=>{if (dirty) {event.preventDefault();event.returnValue='';}});
try {project = await api('/api/project');$('#count-widgets').textContent=project.widgets.length;$('#count-pages').textContent=project.pages.filter(p=>['landing','blog'].includes(p.type)).length;$('#count-categories').textContent=project.pages.filter(p=>p.type==='category').length;await showList();} catch (error) {reportError(error);}

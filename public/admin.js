import {editFaq} from '/faq.js';
import {blockBundle,faqNeighbor,reorderBlocks,enableStructureDrag} from '/block-order.js';
import {widgetLibrary,widgetReference} from '/widget-library.js';
import {recommendationEditor} from '/recommendations.js';
import {validateCatalogSettings,catalogSettingsFromLayout,catalogSelector,catalogOrder,updateCatalogOrder,updateCatalogProducts} from '/catalog-settings.js';
import {createCatalogEditor} from '/catalog-editor.js';
import {indentHtml} from '/html-indent.js';
import {createSlideEditor} from '/slide-editor.js';
import {createImageEditor} from '/image-editor.js';
import {mobileTarget,setMobileText,mobileValue} from '/ui-mobile-text.js';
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
$('#download-collection-js').insertAdjacentHTML('afterend','<button type="button" class="admin-button admin-button--light" id="edit-catalog-settings" hidden>Порядок каталога</button>');

function catalogDocument() { return new DOMParser().parseFromString('<body>'+areaCode()+'</body>','text/html'); }
createCatalogEditor({api,button:$('#edit-catalog-settings'),getSource:areaCode,
  getProducts:()=>new Promise((resolve,reject)=>{
    if(!previewReady){reject(Error('Дождитесь загрузки предпросмотра.'));return;}
    const requestId=crypto.randomUUID(),session=previewSession;
    const timer=setTimeout(()=>{cleanup();reject(Error('Предпросмотр не ответил. Обновите его и повторите.'));},8000);
    function cleanup(){clearTimeout(timer);window.removeEventListener('message',receive);}
    function receive(event){
      const data=event.data;
      if(event.source!==$('#preview').contentWindow||!data?.cbEditor||data.session!==session||data.type!=='catalog-items'||data.requestId!==requestId)return;
      cleanup();if(data.error)reject(Error(data.error));else resolve(data.items);
    }
    window.addEventListener('message',receive);postPreview('catalog-items',{requestId});
  }),
  apply:async(settings,error,extraHtml)=>{
    if(error){reportError(error);return;}
    const config=catalogDocument().querySelector(catalogSelector);
    let {html}=updateCatalogOrder(areaCode(),config,settings);
    if(extraHtml!==undefined){
      const runtime=await fetch('/js/cb-native-catalog.js',{cache:'no-store'});
      if(!runtime.ok)throw Error('Не удалось получить скрипт каталога.');
      const hash=await crypto.subtle.digest('SHA-256',await runtime.arrayBuffer());
      const version=Array.from(new Uint8Array(hash,0,6),n=>n.toString(16).padStart(2,'0')).join('');
      html=updateCatalogProducts(html,extraHtml,version);
    }
    setAreaCode(html);setDirty(true);parseBlocks();await refreshPreview();
  }
});
function isFaq(){
  return section==='widgets' && project.widgets.find(w=>w.id===resource?.id)?.type==='faq';
}
function cmsProducts() {
  return section==='widgets' && ['cms-products','cms-catalog'].includes(project.widgets.find(w=>w.id===resource?.id)?.type);
}
function isTabbedCatalog(){
  return section==='widgets' && project.widgets.find(w=>w.id===resource?.id)?.type==='cms-catalog';
}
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
    const localScope=cmsProducts() && doc.querySelector('.site-widget-instance')?.className.match(/\b(?:cb-products-[a-f0-9-]+|site-widget-instance-\d+)\b/)?.[0];
    const scope=localScope || 'cb-widget-'+resource.id;
    if(!localScope) content=`<div class="site-widget-instance site-widget-no-default-style ${scope}" data-cb-widget-wrapper>${content}</div>`;
    content+=`<style data-cb-widget-reset>.${scope} *, .${scope} *::before, .${scope} *::after{all:revert;box-sizing:border-box}</style>`;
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
const labels = { articles:'Статьи', pages:'Страницы', content:'Содержимое страницы', categories:'Категории', products:'Продукты', widgets:'Виджеты', layout:'Общий layout', top:'Верх страницы', bottom:'Низ страницы', gallery:'Под галереей', source:'Исходный код', header:'Шапка', footer:'Подвал', head:'HEAD', 'body-site':'BODY сайта', 'body-after-content':'После контента', 'body-constructor':'BODY конструктора' };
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
$('.admin-structure__hint').textContent='Перетащите блок в структуре или выберите его в предпросмотре и потяните за ⠿. Двойной щелчок по тексту — редактирование.';
$('.admin-intro').insertAdjacentHTML('afterend','<div class="admin-list-actions" id="list-actions"><button class="admin-button" id="create-page">+ Создать страницу</button><button class="admin-button admin-button--light" id="import-page">Импорт HTML</button><button class="admin-button" id="create-recommendations">+ Рекомендованная продукция</button><button class="admin-button admin-button--light" id="create-catalog">+ Каталог товаров</button><button class="admin-button admin-button--light" id="create-widget">+ Создать виджет</button></div>');
$('.admin-canvas').insertAdjacentHTML('beforeend','<div class="admin-canvas-hint">Щелчок — выбрать · Двойной щелчок — изменить текст · Enter — завершить · Esc — отменить текст</div>');
const optionsHtml=options=>options.map(([value,title])=>`<option value="${value}">${title}</option>`).join('');
$('#list-actions').insertAdjacentHTML('beforeend','<a class="admin-button admin-button--light" id="blog-catalog-link" href="/blog" target="_blank" rel="noopener" hidden>Каталог блога ↗</a><button class="admin-button" id="import-category" hidden>Импортировать категорию</button>');
$('#element-color').innerHTML=optionsHtml(colorOptions);$('#element-style').innerHTML=optionsHtml(styleOptions);$('#element-fill').innerHTML=optionsHtml(backgroundOptions);
$('#block-background').innerHTML=optionsHtml(backgroundOptions);$('#ui-block-background').innerHTML=optionsHtml(backgroundOptions);
const insertionQuery=()=>new URLSearchParams({appearance:JSON.stringify(insertionAppearance),background:$('#ui-block-background').value});
let insertAfterGallery=null;
async function openUiLibrary(gallery=null) {
  insertAfterGallery=gallery;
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
  if(insertAfterGallery){
    const index=blocks.indexOf(insertAfterGallery);
    if(index<0)return;
    blockBundle(insertAfterGallery).at(-1).insertAdjacentHTML('afterend','\n'+block.localCode+'\n');
    previewSelected=null;
    serializeBlocks(index+1);
    $('#ui-library').close();
    return;
  }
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
// Wait for a new server process. Content edits alone also change the live revision.
$('#restart-project').addEventListener('click', async ({currentTarget: button}) => {
  if (dirty) return toast('Сначала сохраните изменения.');
  const label = button.textContent;
  button.disabled = true;
  button.textContent = 'Перезапускаем…';
  try {
    const {instance} = await api('/api/restart', {method:'POST', signal:AbortSignal.timeout(5000)});
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 400));
      const state = await api('/api/live-reload', {signal:AbortSignal.timeout(1500)}).catch(() => null);
      if (state?.instance && state.instance !== instance) {
        if (dirty || resource || document.querySelector('dialog[open]')) return toast('Проект перезапущен.');
        return location.reload();
      }
    }
    toast('Сервер не ответил. Проверьте окно запуска проекта.');
  } catch {
    toast('Не удалось перезапустить проект. Запустите его через start.cmd.');
  } finally {
    button.textContent = label;
    button.disabled = false;
  }
});
let contentDirty=false;
function setDirty(value, titleOnly=false) { if(!titleOnly) contentDirty=value; dirty = value; $('#save-status').textContent = value ? 'Есть изменения' : 'Сохранено'; $('#save').disabled = !value; }
function canLeave() { return !dirty || window.confirm('Изменения не сохранены. Перейти без сохранения?'); }
function resourceList() {
  if (section === 'categories') return project.pages.filter(p=>p.type === 'category');
  if (section === 'articles') return project.pages.filter(p=>p.type==='blog');
  if (section === 'pages') return project.pages.filter(p=>p.type==='landing');
  if (section === 'layout') return project.layout.map(id=>({id,title:labels[id]}));
  return project[section];
}
function adminUrl(section, id, slot) {
  const params = new URLSearchParams({section});
  if (id) params.set('id', id);
  if (slot) params.set('slot', slot);
  return '/admin?' + params;
}

async function restoreAdmin() {
  const params = new URLSearchParams(location.search);
  const requested = params.get('section');
  const valid = [...document.querySelectorAll('[data-section]')].some(button=>button.dataset.section === requested);
  await showList(valid ? requested : 'categories', true);
  const id = params.get('id');
  if (valid && id && resourceList().some(item=>item.id === id)) {
    await openResource(id, params.get('slot'));
  } else if (location.search) {
    history.replaceState(null, '', adminUrl(section));
    if (id) toast('Объект по этой ссылке не найден.');
  }
}

async function showList(next = section, initial = false) {
  if (!canLeave()) return;
  section = next; resource = undefined; setDirty(false);
  if (!initial) history.replaceState(null, '', adminUrl(section));
  document.body.classList.remove('is-editing');previewReady=false;
  $('#import-blog').hidden=next!=='articles';
  $('#blog-catalog-link').hidden=next!=='articles';
  $('#import-category').hidden=next!=='categories';
  $('#create-page').hidden=next!=='pages';$('#import-page').hidden=next!=='pages';$('#create-catalog').hidden=$('#create-recommendations').hidden=$('#create-widget').hidden=next!=='widgets';
  $('#list-screen').hidden = false; $('#editor-screen').hidden = true;
  $('#screen-title').textContent = labels[section];
  document.querySelectorAll('[data-section]').forEach(button=>button.classList.toggle('is-active',button.dataset.section === section));
  const descriptions = {articles:['Статьи блога','Редактирование содержимого статей в разрешенной области CMS.'],pages:['Страницы сайта','Лендинги с редактируемым содержимым.'],categories:['Страницы категорий','Контент над каталогом и под ним. Каталог сохраняет разметку CMS.'], products:['Продукты коллекции Status','Три области контента для каждого продукта. Калькулятор показан как локальная копия.'], widgets:['Библиотека виджетов','Развернутые примеры с сайта. Изменения общих виджетов применяются к их локальным использованиям.'],layout:['Оболочка сайта','Общие области шапки, подвала, HEAD и BODY.']};
  $('#list-title').textContent = descriptions[section][0]; $('#list-description').textContent = descriptions[section][1];
  const list = $('#resource-list');
  const items = resourceList();
  const categories = section === 'categories';
  list.classList.toggle('admin-category-lists', categories);
  const prefix = /^Идеи\s*·\s*/i;
  function renderRow(item) {
    const image = item.image && (project.assets?.[item.image]?.local || item.image);
    const title = item.shortTitle || item.title;
    const detail = categories ? item.url : ['pages','articles'].includes(section) ? (item.type==='blog'?'Блог · ':'Лендинг · ')+item.url : section === 'products' ? `${item.collectionLabel} · ${item.price}` : section === 'widgets' ? `${item.type==='faq'?'FAQ · ':item.type==='cms-products'?'Рекомендованная продукция · ':item.type==='cms-catalog'?'Каталог товаров · ':''}${item.noDefaultStyle ? 'Со сбросом стилей' : 'Стандартные стили'} · ${item.usedOn.length} использований` : 'Общая область всех страниц';
    return `<li class="admin-resource-row">
      ${image ? `<img src="${esc(image)}" alt="" loading="lazy">` : `<span aria-hidden="true">${section === 'widgets' ? '◇' : 'CB'}</span>`}
      <div><strong>${esc(categories ? title.replace(prefix, '') : title)}</strong><small>${esc(detail)}</small></div>
      <div class="admin-card__footer">
        <a class="admin-button admin-button--light" href="${esc(adminUrl(section, item.id))}" data-edit="${esc(item.id)}">Редактировать</a>
        <a href="${esc(localViewUrl(item))}" target="_blank" rel="noopener">Посмотреть ↗</a>
      </div>
    </li>`;
  }
  if (!categories) {
    list.innerHTML = `<ul>${items.map(renderRow).join('')}</ul>`;
    return;
  }
  const groups = [[], [], []];
  for (const item of items) groups[item.categoryGroup === 'collections' ? 0 : item.categoryGroup === 'ideas' || (!item.categoryGroup && prefix.test(item.title)) ? 1 : 2].push(item);
  list.innerHTML = groups.map((group, index) => group.length
    ? `<section><h3>${['Коллекции', 'Идеи', 'Каталог'][index]}</h3><ul>${group.map(renderRow).join('')}</ul></section>`
    : '').join('');
}
function localViewUrl(item) {
  if(section==='widgets')return '/widget/'+item.id;
  if(section==='layout')return project.pages.find(p=>p.id==='status-collection')?.url || '/status-collection';
  return item.url || '/'+item.id;
}
async function openResource(id, requestedSlot) {
  if(resource&&!canLeave())return;
  resource = await api(`/api/resource/${section === 'articles' ? 'pages' : section}/${id}`);
  document.body.classList.add('is-editing');previewScroll={x:0,y:0};previewSelected=null;
  $('#list-screen').hidden = true; $('#editor-screen').hidden = false;
  fitPreview();
  $('#resource-name').textContent = resource.title;
  const entries=section==='products' ? project.products : project.pages;
  $('#view-page').href=localViewUrl(entries.find(item=>item.id===id) || resource);
  if(['pages','articles','categories'].includes(section)){
    $('#resource-name').insertAdjacentHTML('beforeend','<label class="admin-label">URL страницы<input id="page-url" required maxlength="540" placeholder="/about_project/team" autocomplete="off" spellcheck="false"></label>');
    const input=$('#page-url');
    input.defaultValue=$('#view-page').getAttribute('href');
    input.oninput=()=>setDirty(contentDirty || input.value!==input.defaultValue,true);
  }
  if(section==='widgets'){
    $('#resource-name').innerHTML='<label class="admin-label">Название виджета<input id="widget-title" maxlength="150" required autocomplete="off"></label>';
    $('#widget-title').value=resource.title;
    const current=project.widgets.find(w=>w.id===id);
    if(id.startsWith('local-')){
      $('#resource-name').insertAdjacentHTML('beforeend','<label class="admin-label">Хэш CMS<input id="widget-hash" placeholder="Хэш или код вставки" autocomplete="off" pattern="[a-fA-F0-9]{32}" title="32 символа от 0 до 9 и от a до f"></label>');
      const field=$('#widget-hash');
      field.value=current.hash||'';
      field.oninput=()=>{
        const template=document.createElement('template');
        template.innerHTML=field.value.trim();
        const node=template.content.firstChild;
        delete field.dataset.label;
        if(template.content.childNodes.length===1 && node?.matches?.('div.widget-container[data-hash]')){
          field.value=node.dataset.hash.trim()||'—';
          field.dataset.label=node.textContent.trim().replace(/[ \t\n]+/g,' ');
        }else field.value=field.value.trim();
        $('#widget-title').oninput();
      };
    }
    $('#widget-title').oninput=()=>{
      setDirty(contentDirty || widgetHashChanged() || $('#widget-title').value!==resource.title,true);
      updateWidgetInsertion();
    };
  }
  $('#export-ui-option').hidden = section !== 'pages' || !project.pages.some(page=>page.id===id && page.type==='landing');
  $('#export-ui-styles').checked = true;
  const top = new DOMParser().parseFromString(resource.content.top ?? '', 'text/html');
  const hasWidget = hash => top.querySelector(`.widget-container[data-hash="${hash}"]`);
  const css = hasWidget('b9b4131d0a790d55c6acc4c7cbb72fdb') ? '/css/cb-collections.min.css' : '/css/cb-collections.css';
  setAssetDownload('#download-collection-css', top.querySelector('link[data-cb-collection-css]')?.getAttribute('href') || (css.endsWith('.min.css') ? css : null), css);
  const booksScript = top.querySelector('link[data-cb-books-preload]')?.getAttribute('href');
  if (booksScript) setAssetDownload('#download-collection-js', booksScript, '/js/cb-photobooks-catalog.js');
  else {
    const js = '/js/cb-native-catalog.js';
    setAssetDownload('#download-collection-js', hasWidget('305309b97aca9ff1f3e3441b5732e555') ? js : top.querySelector('script[data-cb-native-catalog-runtime]')?.getAttribute('src'), js);
  }
  $('#screen-title').textContent = labels[section];
  $('#slot-tabs').innerHTML = resource.slots.map(s=>`<button data-slot="${s}">${labels[s] || s}</button>`).join('');
  $('#slot-tabs').querySelectorAll('button').forEach(button=>button.addEventListener('click',()=>changeSlot(button.dataset.slot)));
  changeSlot(resource.slots.includes(requestedSlot) ? requestedSlot : resource.slots[0],true);
  $('#widget-info').replaceChildren();
  if (section === 'widgets') {
    const widget = project.widgets.find(w=>w.id === id);
    const insertion=widgetReference(document,widget).outerHTML;
    $('#widget-info').innerHTML = `<p>CMS ID: ${esc(widget.cmsId || 'неизвестен')}</p><p>Код вставки</p><code>${esc(insertion)}</code><p>Использования: ${widget.usedOn.length ? widget.usedOn.map(u=>esc(`${u.id} / ${labels[u.slot]}`)).join('<br>') : 'пока нет'}</p>`;
    if(cmsProducts()){
      $('#widget-info').insertAdjacentHTML('afterbegin','<p>'+(isTabbedCatalog()?'Каталог товаров · Настройте те же вкладки в CMS':'Рекомендованная продукция')+'</p><p>«Копировать код» собирает готовый блок. В&nbsp;виджете wow2print выберите те&nbsp;же товары и&nbsp;заголовок, включите сброс стилей и&nbsp;отключите встроенные скрипты.</p>'+
        (widget.cmsId?'':'<label class="admin-label">ID виджета wow2print для&nbsp;CSS и&nbsp;JS<input id="rec-cms-id" inputmode="numeric" placeholder="Числовой ID"><small>Без&nbsp;ID файлы подходят для&nbsp;сгенерированного блока.</small></label>'));
    }
  }
}
function changeSlot(next,initial = false) {
  if (!initial && !canLeave()) return;
  const urlField=$('#page-url');
  if(urlField)urlField.value=urlField.defaultValue;
  previewScroll={x:0,y:0};previewSelected=null;
  slot = next; setAreaCode(resource.content[slot]);
  history.replaceState(null, '', adminUrl(section, resource.id, slot));
  $('#edit-catalog-settings').hidden=section!=='categories'||slot!=='top'||!catalogDocument().querySelector(catalogSelector);
  $('#widget-code-fields').hidden=section!=='widgets';
  const products=cmsProducts(),structured=products||isFaq();
  $('#edit-faq').hidden=!isFaq();
  $('#copy').textContent=isFaq()?'Скопировать HTML':'Копировать код';
  $('#editor-screen').classList.toggle('cms-products',structured);
  $('#edit-recommendations').hidden=!products;
  $('#edit-recommendations').textContent=isTabbedCatalog()?'Заголовок, вкладки и товары':'Товары и заголовок';
  $('#insert-widget').hidden=structured || (section==='layout' && resource.id==='head');
  $('#code-panel label[for=code]').textContent=section==='widgets'?'HTML':'HTML / CSS / JS выбранной области';
  if(section==='widgets'){$('#show-code').checked=!products;loadWidgetCode(resource.content[slot]);$('#code-panel').hidden=products;}
  setDirty(false);
  $('#slot-tabs').querySelectorAll('button').forEach(button=>button.classList.toggle('is-active',button.dataset.slot === slot));
  parseBlocks(); refreshPreview().catch(reportError);
}
async function refreshPreview(locateBlock=null,selectNode=null) {
  const sequence = ++previewSequence;
  previewReady=false;previewNodes=new Map();
  if(!cmsProducts() && !isFaq()) [...parsed.querySelectorAll('body *')].forEach((node,index)=>{
    if(node.closest('script,style,template,svg')||node.matches('link,meta,br,source'))return;
    const id='n'+index;node.setAttribute('data-cb-preview-node',id);previewNodes.set(id,node);
  });
  if(selectNode)previewSelected=previewId(selectNode);
  const preview = await api(`/api/preview/${section === 'articles' ? 'pages' : section}/${resource.id}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slot,content:widgetCode(parsed.head.innerHTML+parsed.body.innerHTML),editor:!cmsProducts() && !isFaq()})});
  if (sequence !== previewSequence) return;
  locateInserted=locateBlock ? previewId(locateBlock) : null;
  previewSession=crypto.randomUUID();
  $('#preview').removeAttribute('srcdoc');
  $('#preview').src = preview.url;
}
function parseBlocks() {
  previewReady=false;
  parsed = new DOMParser().parseFromString(`<body>${areaCode()}</body>`,'text/html');
  rebuildBlockList();
}
function rebuildBlockList(){
  blocks=[];
  function collect(parent){
    for(const node of parent.children){
      if(['STYLE','SCRIPT','LINK','TEMPLATE'].includes(node.tagName))continue;
      const wrapper=node.matches('.cb-collection-page,.content-html-source,.container-widget,.site-widget-instance') || (node.tagName==='DIV'&&!node.matches('[data-cb-ui-block],.widget-container')&&node.querySelector('section,article,aside,[data-cb-ui-block],.widget-container'));
      if(wrapper)collect(node);else blocks.push(node);
    }
  }
  if(!cmsProducts() && !isFaq()) collect(parsed.body);
  $('#related-cms').hidden=!blocks.some(block=>relatedRef(block) && linkedWidget(block)?.type==='cms-products');
  selectedBlock = -1; $('#block-properties').hidden = true;
  $('#blocks').innerHTML = blocks.length ? blocks.map((block,i)=>{const widget=linkedWidget(block);return `<button class="admin-block" draggable="true" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" title="Перетащите блок или используйте Alt + ↑ / ↓" data-block="${i}"><small>${String(i+1).padStart(2,'0')} · ${widget?'виджет':esc(block.tagName.toLowerCase())}</small>${esc(widget?.title||block.querySelector('h1,h2,h3')?.textContent.trim().slice(0,90) || block.getAttribute('aria-label') || block.className || 'Блок контента')}</button>`;}).join('') : '<p class="admin-structure__hint">В этой области нет крупных блоков. Редактируйте ее код.</p>';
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
const galleryPanel=document.createElement('div');
galleryPanel.className='admin-slides';
galleryPanel.hidden=true;
galleryPanel.innerHTML=`<label class="admin-label">Карточка галереи<select id="gallery-card"></select></label>
  <div id="gallery-title-tools">
    <label class="admin-label">Заголовок карточки<input id="gallery-title" placeholder="Необязательно"></label>
    <div class="admin-slide-actions">
      <button type="button" id="apply-gallery-title">Применить заголовок</button>
      <button type="button" id="remove-gallery-title">Убрать заголовок</button>
    </div>
  </div>
  <div class="admin-slide-actions">
    <button type="button" id="add-gallery-card">Добавить карточку по образцу</button>
    <button type="button" id="add-after-gallery">Добавить блок после галереи</button>
  </div>`;
$('#block-properties').prepend(galleryPanel);
const galleryCard=$('#gallery-card');
let galleryRoot,locateGalleryCard=false;
function selectGallery(block,node){
  galleryPanel.hidden=!block.matches('.cb-collection-gallery');
  if(galleryPanel.hidden){galleryRoot=null;return block;}
  const cards=[...block.querySelectorAll(':scope > figure')];
  const clicked=cards.indexOf(node?.closest('figure'));
  const previous=galleryRoot===block||galleryRoot?.ownerDocument!==block.ownerDocument?galleryCard.selectedIndex:0;
  galleryRoot=block;
  galleryCard.replaceChildren(...cards.map((card,i)=>new Option((i+1)+' · '+(card.querySelector('figcaption')?.textContent.trim().replace(/\s+/g,' ').slice(0,55)||'Фото'),i)));
  galleryCard.selectedIndex=clicked>=0?clicked:Math.min(Math.max(0,previous),cards.length-1);
  $('#add-gallery-card').disabled=!cards.length;
  const card=cards[galleryCard.selectedIndex];
  const title=card?.querySelector(':scope > figcaption > strong:first-child');
  $('#gallery-title-tools').hidden=!card||!parsed.querySelector('.cb-idea-hero');
  $('#gallery-title').value=title?.textContent||'';
  $('#remove-gallery-title').disabled=!title;
  return card||block;
}
function setGalleryTitle(value){
  const index=galleryCard.selectedIndex;
  const card=galleryRoot?.querySelectorAll(':scope > figure')[index];
  if(!card)return;
  let caption=card.querySelector(':scope > figcaption');
  let title=caption?.querySelector(':scope > strong:first-child');
  if(value){
    if(!caption)card.append(caption=parsed.createElement('figcaption'));
    if(!title)caption.prepend(title=parsed.createElement('strong'));
    title.textContent=value;
  }else{
    if(!title)return;
    title.remove();
    if(!caption.textContent.trim()&&!caption.childElementCount)caption.remove();
  }
  previewSelected=null;
  locateGalleryCard=true;
  serializeBlocks(selectedBlock,index);
}
$('#apply-gallery-title').onclick=()=>setGalleryTitle($('#gallery-title').value.trim());
$('#remove-gallery-title').onclick=()=>setGalleryTitle('');
function locateCard(){
  const card=galleryRoot?.querySelectorAll(':scope > figure')[galleryCard.selectedIndex];
  const id=card&&previewId(card);
  if(id&&previewReady)postPreview('locate',{id});
}
galleryCard.onchange=()=>{
  selectBlock(selectedBlock,false);
  locateCard();
};
$('#add-gallery-card').onclick=()=>{
  const card=galleryRoot.querySelectorAll(':scope > figure')[galleryCard.selectedIndex];
  if(!card)return;
  const copy=card.cloneNode(true);
  copy.removeAttribute('id');
  copy.querySelectorAll('[id]').forEach(element=>element.removeAttribute('id'));
  card.after(copy);
  previewSelected=null;
  locateGalleryCard=true;
  serializeBlocks(selectedBlock, galleryCard.selectedIndex+1);
};
$('#add-after-gallery').onclick=()=>openUiLibrary(galleryRoot).catch(reportError);
const articleTools=document.createElement('div');
articleTools.hidden=true;
articleTools.innerHTML=`
  <label class="admin-label">Вставить после абзаца<select id="article-anchor"></select></label>
  <label class="admin-label">Что вставить<select id="article-kind">
    <option value="photo">Фото</option><option value="pair">Два фото рядом</option><option value="quote">Цитата</option>
  </select></label>
  <label class="admin-label">Ссылка на фото<input id="article-first" placeholder="https://… или /…"></label>
  <label class="admin-label" hidden>Второе фото<input id="article-second" placeholder="https://… или /…"></label>
  <label class="admin-label" hidden>Текст цитаты<textarea id="article-quote" rows="4"></textarea></label>
  <button type="button" class="admin-button" id="article-add">Вставить</button>`;
$('#block-properties').prepend(articleTools);
let articleAnchors=[];
function selectArticleAnchor(block,node){
  articleAnchors=section==='articles' ? [...block.querySelectorAll('.cb-blog-article__body p,.cb-blog-article__body blockquote')]
    .filter(p=>p.textContent.trim() || p.querySelector('img')) : [];
  articleTools.hidden=!articleAnchors.length;
  const select=$('#article-anchor');
  select.replaceChildren(...articleAnchors.map((p,i)=>new Option((i+1)+' · '+(p.textContent.trim().slice(0,55)||'Фото'),i)));
  select.selectedIndex=Math.max(0,articleAnchors.findIndex(p=>node && p.contains(node)));
}
$('#article-kind').onchange=({target:{value}})=>{
  $('#article-first').parentElement.hidden=value==='quote';
  $('#article-second').parentElement.hidden=value!=='pair';
  $('#article-quote').parentElement.hidden=value!=='quote';
};
$('#article-add').onclick=()=>{
  const anchor=articleAnchors[$('#article-anchor').selectedIndex];
  if(!anchor || !parsed.contains(anchor))return;
  const kind=$('#article-kind').value;
  const item=parsed.createElement(kind==='quote'?'blockquote':'p');
  if(kind==='quote'){
    const text=$('#article-quote').value.trim();
    if(!text)return $('#article-quote').focus();
    item.textContent=text;
  }else{
    for(const input of [$('#article-first'),$('#article-second')].slice(0,kind==='pair'?2:1)){
      const url=input.value.trim();
      input.setCustomValidity(/^(https?:\/\/|\/)/i.test(url)&&!/[\s\\]/.test(url)&&URL.canParse(url,location.href)?'':'Укажите ссылку https://… или /…');
      if(!input.reportValidity())return;
      const img=parsed.createElement('img');
      img.setAttribute('src',url);
      img.alt='';
      img.style.width=kind==='pair'?'50%':'100%';
      item.append(img);
    }
  }
  const next=$('#article-anchor').selectedIndex+1;
  anchor.after(item);
  serializeBlocks();
  $('#article-anchor').selectedIndex=next;
  articleTools.querySelectorAll('input,textarea').forEach(input=>input.value='');
};
let listAnchors = [];
function selectListAnchor(scope, selected) {
  listAnchors = scope ? [...scope.querySelectorAll('p,h1,h2,h3,h4,h5,h6,ul,ol')].filter(anchor =>
    !anchor.closest('a,button,li,nav,form,svg,.widget-container,[data-cb-native-catalog]') &&
    anchor.parentElement.matches('div,section,article,header,footer,aside,main,blockquote,figcaption') &&
    anchor.textContent.trim()
  ) : [];
  $('#list-editor').hidden = !listAnchors.length;
  const select = $('#list-anchor');
  select.replaceChildren(...listAnchors.map((anchor,index) =>
    new Option(anchor.textContent.trim().replace(/\s+/g,' ').slice(0,65),String(index))));
  const match = listAnchors.findIndex(anchor => anchor.contains(selected));
  if (match >= 0) select.selectedIndex = match;
  else if (scope?.matches('.cb-ui-hero')) select.selectedIndex = Math.max(0, listAnchors.findIndex(anchor => anchor.matches('h1,h2,h3')));
}
$('#insert-list').addEventListener('click', () => {
  const anchor = listAnchors[$('#list-anchor').selectedIndex];
  if (!anchor || !parsed.contains(anchor)) return;
  const input = $('#list-items');
  const lines = input.value.split(/\r?\n/).map(mobileValue).filter(Boolean);
  if (!lines.length) { input.focus(); return; }
  const list = parsed.createElement($('#list-type').value === 'ol' ? 'ol' : 'ul');
  if (anchor.parentElement.matches('.cb-ui-hero__content')) list.className = 'cb-ui-hero__description';
  for (const line of lines) {
    const item = parsed.createElement('li');
    item.textContent = line;
    list.append(item);
  }
  anchor.after(list);
  input.value = '';
  $('#list-editor').open = false;
  serializeBlocks();
});

function selectBlock(index,locate=true,node=null) {
  selectArticleAnchor(blocks[index],node);
  selectedBlock = index;
  $('#move-up').disabled=index===0;
  $('#move-down').disabled=index===blocks.length-1;
  $('#blocks').querySelectorAll('button').forEach(button=>button.classList.toggle('is-active',Number(button.dataset.block) === index));
  $('#block-properties').hidden = false;
  const scope=selectGallery(slideEditor.select(blocks[index],node),node);
  imageEditor.select(scope,node);
  const walker = document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
  textNodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!galleryPanel.hidden && !$('#gallery-title-tools').hidden && node.parentElement.closest('figcaption > strong:first-child')) continue;
    if (node.textContent.trim() && node.parentElement.closest('h1,h2,h3,h4,p,blockquote,a,li,.cb-collection-gallery figcaption') && !node.parentElement.closest('script,style,.cb-ui-copy--mobile')) textNodes.push(node);
  }
  $('#text-target').innerHTML = textNodes.map((e,i)=>`<option value="${i}">${esc(e.parentElement.tagName.toLowerCase()+' · '+e.textContent.trim().slice(0,45))}</option>`).join('');
  $('#block-text').value = textNodes[0]?.textContent.trim() || '';
  $('#block-text').disabled = !textNodes.length; $('#apply-text').disabled = !textNodes.length;
  $('#text-link').disabled = !textNodes.length;
  const block=blocks[index],linked=block.matches('.widget-container[data-local-widget],.widget-container[data-hash]');
  selectListAnchor(linked ? null : scope, node);
  $('#block-background-label').hidden=linked;
  $('#block-background').value=currentBackground(block);
  $('#save-block-widget').hidden=linked;
  $('#edit-linked-widget').hidden=!linkedWidget(block);
  const neighbor=faqNeighbor(block);
  $('#swap-faq').hidden=linkedWidget(block)?.type!=='faq' || linkedWidget(neighbor)?.type!=='faq';
  const faqTarget=faqPositions().find(({index})=>blocks[index].parentElement===block.parentElement ||
    blocks[index].parentElement===block.parentElement.parentElement);
  $('#insert-faq').hidden=!faqTarget;
  if(faqTarget){
    $('#insert-faq').textContent='Добавить '+faqTarget.label;
    $('#insert-faq').onclick=()=>showWidgetLibrary(faqTarget.index);
  }
  appearanceElements=linked?[]:[block,...(scope===block?[]:[scope]),...scope.querySelectorAll('*')].filter(e=>!e.closest('script,style,template,svg')&&!['LINK','META','BR','WBR','SOURCE'].includes(e.tagName));
  $('#appearance-target').innerHTML=appearanceElements.map((e,i)=>`<option value="${i}">${esc(i===0?'Сам блок / секция':`${e.tagName.toLowerCase()}${e.classList[0]?'.'+e.classList[0]:''} · ${e.textContent.trim().replace(/\s+/g,' ').slice(0,40)}`)}</option>`).join('');
  syncElementAppearance();
  if(previewReady&&locate){const id=previewId(blocks[index]);if(id)postPreview('locate',{id});}
}
function relatedRef(block){
  return block?.matches('.cb-status-related') ? block.querySelector(':scope > .widget-container:is([data-local-widget],[data-hash])') : null;
}
function linkedWidget(block){
  const ref=relatedRef(block)||block;
  return project.widgets.find(w=>w.id===ref?.dataset.localWidget||(w.hash&&w.hash===ref?.dataset.hash));
}
function selectedAppearanceRole(){
  const element=appearanceElements[Number($('#appearance-target').value)];
  if(!element)return null;
  const known=elementRole(element);
  return known?.element===element?known:{block:blocks[selectedBlock],element,className:/^H[1-6]$/.test(element.tagName)?'cb-ui-custom__heading':'cb-ui-custom__element'};
}
const widthSelector='h1,h2,h3,h4,h5,h6,p,div,section,article,blockquote,li,figcaption';
const elementActions=document.createElement('div');
elementActions.className='admin-block-actions';
elementActions.innerHTML='<button type="button" class="admin-back" data-action="add-paragraph">+ Абзац</button><button type="button" class="admin-back" data-action="copy-element">Дублировать элемент</button><button type="button" class="admin-back" data-action="remove-element">Удалить элемент</button>';
$('#appearance-target').closest('label').after(elementActions);
elementActions.addEventListener('click',event=>{
  const action=event.target.dataset.action;
  if(action)changeElement(action,selectedAppearanceRole()?.element);
});

function elementOptions(node){
  const block=blocks[selectedBlock];
  const protectedContent='.widget-container,[data-cb-native-catalog],.widget-products,form,script,style,template,svg,iframe,[data-cb-slider]';
  if(!node || !block?.contains(node) || node.closest(protectedContent))return {};
  const target=node.closest('.cb-ui-copy--main,.cb-ui-copy--mobile')?.parentElement || node.closest('picture') || node;
  const inner=target!==block && block.contains(target) && !target.querySelector(protectedContent) &&
    target.matches('p,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,figure,figcaption,picture,img,a,button,div,span,small,strong,em,b,i,hr');
  const anchor=target.closest('p,h1,h2,h3,h4,h5,h6,ul,ol,blockquote,figure');
  const after=anchor && anchor!==block && block.contains(anchor) && anchor.parentElement.matches('div,section,article,aside,main,header,footer,blockquote,figcaption') ? anchor : null;
  const container=target.matches('div,section,article,aside,main,header,footer,blockquote,figcaption') ?
    target.querySelector(':scope > .cb-ui-hero__content,:scope > .cb-collection-hero-copy') || target : null;
  return {target,after,container,'add-paragraph':Boolean(after || container),
    'copy-element':inner && !target.matches('figcaption') && !target.querySelector('[data-cb-ui-block]'),
    'remove-element':inner};
}

function changeElement(action,node){
  const options=elementOptions(node);
  if(!options[action] || !parsed.contains(node))return;
  const {target,after,container}=options;
  let next;
  if(action==='add-paragraph'){
    const text=mobileValue(prompt('Текст нового абзаца') || '');
    if(!text)return;
    next=parsed.createElement('p');
    next.textContent=text;
    const parent=after?.parentElement || container;
    if(parent.matches('.cb-ui-hero__content'))next.className='cb-ui-hero__description';
    else if(parent.matches('.cb-collection-hero-copy'))next.className='cb-ui-split__description';
    if(after)after.after(next);else parent.append(next);
  }else if(action==='copy-element'){
    next=target.cloneNode(true);
    next.removeAttribute('id');
    next.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));
    target.after(next);
  }else if(action==='remove-element'){
    const label=(target.textContent.trim() || target.getAttribute('alt') || '').replace(/\s+/g,' ').slice(0,70);
    if(!confirm('Удалить элемент <'+target.localName+'>'+(label?' «'+label+'»':'')+' из черновика?'))return;
    next=target.parentElement;
    target.remove();
  }else return;
  const block=blocks[selectedBlock];
  syncSourceCode();
  setDirty(true);
  rebuildBlockList();
  const index=blocks.indexOf(block);
  if(index>=0){
    selectBlock(index,false,next);
    const i=appearanceElements.indexOf(next);
    if(i>=0){$('#appearance-target').value=String(i);syncElementAppearance();}
  }
  refreshPreview(null,next).catch(reportError);
}

function syncElementAppearance(){
  const role=selectedAppearanceRole();
  $('#element-appearance').hidden=!role;
  if(!role)return;
  const actions=elementOptions(role.element);
  for(const button of elementActions.children)button.hidden=!actions[button.dataset.action];
  elementActions.hidden=![...elementActions.children].some(button=>!button.hidden);
  const mobile=mobileTarget(role.element);
  $('#element-mobile-controls').hidden=!mobile;
  $('#element-mobile-text').value=mobile?.querySelector(':scope > .cb-ui-copy--mobile')?.textContent||'';
  const value=currentAppearance(role.element,role.className);
  $('#element-color').value=value.color;$('#element-style').value=value.style;$('#element-fill').value=currentBackground(role.element)==='default'&&value.fill!=='default'?(value.fill==='bronze'?'bronze-fill':value.fill):currentBackground(role.element);
  $('#element-width-controls').hidden=!role.element.matches(widthSelector);
  const width=role.element.dataset.cbMaxWidth?.match(/^([\d.]+)(px|ch|%)$/);
  $('#element-max-width').value=width?.[1]||'';$('#element-width-unit').value=width?.[2]||'px';
}
function changeElementWidth(reset=false){
  const role=selectedAppearanceRole();if(!role)return;
  const input=$('#element-max-width'),unit=$('#element-width-unit').value;
  if(!reset&&input.value!==''&&(!input.checkValidity()||!Number.isFinite(Number(input.value)))){input.reportValidity();return;}
  setElementWidth(role.element,reset||input.value===''?'':Number(input.value)+unit);
  const targetIndex=Number($('#appearance-target').value);
  serializeBlocks();$('#appearance-target').value=String(targetIndex);syncElementAppearance();
}
function setElementWidth(element,width){
  if(!width){
    if(element.dataset.cbMaxWidth!==undefined){
      const previous=JSON.parse(element.dataset.cbOriginalMaxWidth||'["",""]');
      if(previous.length>=4)element.style.setProperty('width',previous[2],previous[3]);
      element.style.removeProperty('max-width');
      if(previous[0])element.style.setProperty('max-width',previous[0],previous[1]);
      delete element.dataset.cbMaxWidth;delete element.dataset.cbOriginalMaxWidth;
    }
  }else{
    const previous=element.dataset.cbOriginalMaxWidth
      ? JSON.parse(element.dataset.cbOriginalMaxWidth)
      : [element.style.getPropertyValue('max-width'),element.style.getPropertyPriority('max-width')];
    // Older drafts only stored max-width and did not override width.
    if(previous.length===2){
      previous.push(element.style.getPropertyValue('width'),element.style.getPropertyPriority('width'));
      element.dataset.cbOriginalMaxWidth=JSON.stringify(previous);
    }
    element.dataset.cbMaxWidth=width;
    element.style.setProperty('width','100%','important');
    element.style.setProperty('max-width',`min(100%, ${element.dataset.cbMaxWidth})`,'important');
  }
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
function serializeBlocks(index = selectedBlock,cardIndex) {
  syncSourceCode();
  setDirty(true); parseBlocks();
  if (index >= 0 && blocks[index]) selectBlock(index,true,cardIndex==null?null:blocks[index].querySelectorAll(':scope > figure')[cardIndex]);
  refreshPreview().catch(reportError);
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
      const insertion=widgetReference(parsed,result.widget);
      const bundle=blockBundle(block);block.replaceWith(insertion);
      // Other copies can still need the same shared styles/scripts. Keep those dependencies.
      bundle.filter(e=>e!==block).forEach(e=>{const type=e.getAttribute('data-cb-ui-style')||e.getAttribute('data-cb-ui-script');const scope=e.getAttribute('data-cb-editor-style');if((type&&!parsed.querySelector(`[data-cb-ui-block="${type}"]`))||(scope&&!parsed.querySelector(`[data-cb-style-scope="${scope}"]`)))e.remove();});
      serializeBlocks();
    }
    $('#save-widget-dialog').close();toast($('#replace-with-widget').checked?'Виджет создан. Сохраните область с общей вставкой.':'Виджет создан и доступен в библиотеке.');
  }finally{button.disabled=false;}
}
function moveAreaBlock(from,to,side){
  const block=blocks[from];
  if(!block || !parsed.body.contains(block) || !parsed.body.contains(blocks[to]) ||
      !reorderBlocks(blocks,from,to,side)) return false;
  previewSelected=null;
  syncSourceCode();
  setDirty(true);
  rebuildBlockList();
  const index=blocks.indexOf(block);
  if(index>=0){
    selectBlock(index,false);
    if(structure.open) $('#blocks .is-active')?.scrollIntoView({block:'nearest'});
  }
  refreshPreview(block).catch(reportError);
  return true;
}
function moveBlock(direction) {
  moveAreaBlock(selectedBlock,selectedBlock+direction,direction<0?'before':'after');
}
enableStructureDrag($('#blocks'),moveAreaBlock);
$('#duplicate-block').insertAdjacentHTML('afterend','<button type="button" class="admin-back" id="delete-block">Удалить секцию</button>');
for(const [id,shape] of [
  ['duplicate-block','<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a1 1 0 0 1 1 1v1"/>'],
  ['delete-block','<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>']
]){
  $('#'+id).insertAdjacentHTML('afterbegin',`<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${shape}</svg>`);
}
$('#delete-block').addEventListener('click',()=>{
  const block=blocks[selectedBlock];
  if(!block)return;
  const name=linkedWidget(block)?.title || block.querySelector('h1,h2,h3')?.textContent.trim().slice(0,90);
  const label=name ? '«'+name+'»' : '№'+(selectedBlock+1);
  if(!confirm('Удалить секцию '+label+' из текущей области? Изменение вступит в силу после сохранения.'))return;
  const nextIndex=Math.min(selectedBlock,blocks.length-2);
  blockBundle(block).forEach(node=>node.remove());
  serializeBlocks(nextIndex);
});
function widgetHashChanged(){
  const field=$('#widget-hash');
  const current=project.widgets.find(w=>w.id===resource.id);
  return !!field && (field.value!==(current.hash||'') || !!field.dataset.label);
}
function updateWidgetInsertion(){
  const widget=project.widgets.find(w=>w.id===resource.id);
  const field=$('#widget-hash');
  const hash=field?.value ?? widget.hash;
  const cmsLabel=field?.dataset.label || (hash===widget.hash ? widget.cmsLabel : '');
  $('#widget-info code').textContent=widgetReference(document,{...widget,hash,cmsLabel,title:$('#widget-title').value}).outerHTML;
}
async function save() {
  const urlField=$('#page-url');
  if(urlField && !urlField.reportValidity())return;
  const url=urlField && urlField.value!==urlField.defaultValue ? urlField.value : undefined;
  const titleField=section==='widgets' ? $('#widget-title') : null;
  if(titleField && !titleField.reportValidity()) return;
  const field=$('#widget-hash');
  if(field && !field.reportValidity()) return;
  const hash=field && widgetHashChanged() ? field.value : undefined;
  const title=titleField && (hash!==undefined || titleField.value!==resource.title) ? titleField.value : undefined;
  const content=(title!==undefined || url!==undefined) && !contentDirty ? undefined : widgetCode();
  const saved=await api(`/api/resource/${section === 'articles' ? 'pages' : section}/${resource.id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({slot,content,url,title,hash,cmsLabel:field?.dataset.label})});
  if(saved.url){
    urlField.defaultValue=urlField.value=saved.url;
    $('#view-page').href=saved.url;
  }
  if(typeof saved.content==='string'){if(section==='widgets')loadWidgetCode(saved.content);else setAreaCode(saved.content);}
  if(typeof saved.content==='string') resource.content[slot]=saved.content;
  if(saved.title!==undefined){
    resource.title=titleField.value=saved.title;
    if(field) delete field.dataset.label;
    updateWidgetInsertion();
  }
  setDirty(false);
  toast(section === 'categories' && saved.content!==undefined
    ? `Обновлен output/categories/${resource.id}/${slot}.html. ZIP-архивы остались без изменений.`
    : 'Изменения сохранены на этом ПК');
  project = await api('/api/project');
  if(field) updateWidgetInsertion();
}
function exportAreaCode() {
  const includeUiStyles = $('#export-ui-option').hidden || $('#export-ui-styles').checked;
  return api('/api/export-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:widgetCode(),includeUiStyles})});
}
$('#copy').insertAdjacentHTML('beforebegin','<button class="admin-button admin-button--light" id="related-cms" hidden>Подборка wow2print</button>');
const binding=document.createElement('dialog');
binding.className='admin-create-dialog';
binding.innerHTML=`<form>
  <h2>Подборка wow2print</h2>
  <p></p>
  <label class="admin-label">Код вставки товарного виджета из&nbsp;редактора wow2print
  <textarea rows="3" placeholder='&lt;div class="widget-container" data-hash="…"&gt;…&lt;/div&gt;'></textarea></label>
  <small>Надзаголовок останется на&nbsp;странице. Заголовок и&nbsp;товары задайте в&nbsp;самом виджете CMS. Без&nbsp;кода вставки экспортируются текущие карточки без&nbsp;связи с&nbsp;wow2print.</small>
  <p role="alert"></p>
  <div class="admin-block-actions"><button type="button" class="admin-button admin-button--light">Отмена</button><button class="admin-button" type="submit">Применить</button></div>
</form>`;
document.body.append(binding);
binding.querySelector('[type=button]').onclick=()=>binding.close();
$('#related-cms').onclick=()=>{
  const block=blocks.find(b=>relatedRef(b) && linkedWidget(b)?.type==='cms-products');
  const ref=relatedRef(block), widget=linkedWidget(block);
  const input=binding.querySelector('textarea'), error=binding.querySelector('[role=alert]');
  binding.querySelector('p').textContent=widget.title;
  input.value=ref.dataset.cbCmsHash ? widgetReference(document,{...widget,hash:ref.dataset.cbCmsHash}).outerHTML : '';
  error.textContent='';
  binding.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    const raw=input.value.trim();
    const template=document.createElement('template');
    template.innerHTML=raw;
    const tag=template.content.firstElementChild;
    const hash=tag?.dataset.hash;
    if(raw && (template.content.childNodes.length!==1 || !tag?.matches('div.widget-container') ||
        !/^[a-f0-9]{32}$/i.test(hash) || project.widgets.some(w=>w.hash===hash && w.type!=='cms-products'))){
      error.textContent='Вставьте один div.widget-container с data-hash товарного виджета. Номер и разметка публичной страницы не подходят.';
      return;
    }
    if(hash) ref.dataset.cbCmsHash=hash;
    else delete ref.dataset.cbCmsHash;
    binding.close();
    syncSourceCode();
    setDirty(true);
    toast('Сохраните область, чтобы запомнить способ экспорта.');
  };
  binding.showModal();
};
async function copyCode() {
  const code=await exportAreaCode();
  await navigator.clipboard.writeText(section === 'categories' ? indentHtml(code) : code);
  const snapshot=blocks.some(block=>relatedRef(block) && !relatedRef(block).dataset.cbCmsHash && !linkedWidget(block)?.hash);
  toast(snapshot?'Скопированы статические карточки. Для связи с CMS откройте «Подборка wow2print».':'Код выбранной области скопирован');
}
function recommendationAsset(field){
  const value=$(field).value, input=$('#rec-cms-id');
  if(!input || !input.value.trim()) return value;
  const id=input.value.trim();
  if(!/^[1-9]\d*$/.test(id)){input.focus();throw Error('Укажите числовой ID виджета wow2print');}
  const scope=areaCode().match(/\bcb-products-[a-f0-9-]+\b/)?.[0];
  return value.replaceAll('.site-widget-instance.'+scope,'.site-widget-instance[data-widget-id="'+id+'"]');
}
async function downloadCss() {
  const filename = `${resource.id}-${slot}.css`;
  if(cmsProducts()) return downloadText(filename,recommendationAsset('#widget-css'),'text/css');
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
  if(cmsProducts()) return downloadText(filename,recommendationAsset('#widget-js'),'text/javascript');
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
function widthTarget(node){
  if(!node || !parsed.contains(node) || node.closest('.widget-container[data-local-widget],.widget-container[data-hash],svg,template,script,style'))return;
  const target=node.matches(widthSelector)?node:node.closest('h1,h2,h3,h4,h5,h6,p,blockquote,li,figcaption');
  if(target && appearanceElements.includes(target) && target.textContent.trim())return target;
}
function previewSelection(id){
  let node=previewNodes.get(id);
  if(!node||!parsed.contains(node))return;
  const index=blocks.findIndex(block=>block===node||block.contains(node));
  if(index<0)return;
  const ref=relatedRef(blocks[index]);
  const linked=(!ref || node===ref) && linkedWidget(blocks[index]);
  selectBlock(index,false,node);
  if(linked)node=ref||blocks[index];
  node=node.closest('.cb-ui-copy--main,.cb-ui-copy--mobile')?.parentElement||node;
  const target=appearanceElements.indexOf(node);
  if(target>=0){$('#appearance-target').value=String(target);syncElementAppearance();}
  previewSelected=previewId(node);
  const widthNode=widthTarget(node);
  postPreview('selection',{id:previewSelected,actions:[...elementActions.children].filter(button=>!button.hidden&&!linked&&appearanceElements.includes(node)).map(button=>button.dataset.action),widthId:widthNode && previewId(widthNode),label:linked?linked.title:node.tagName.toLowerCase()+(node===blocks[index]?' · весь блок':''),linked:Boolean(linked),color:$('#element-color').value,fill:$('#element-fill').value,style:$('#element-style').value});
}
function receiveWidth({id,width}){
  const node=previewNodes.get(id);
  if(!node || node!==widthTarget(previewNodes.get(previewSelected)) || !Number.isSafeInteger(width) || width<1)return;
  setElementWidth(node,width+'px');
  syncSourceCode();setDirty(true);
  previewSelection(id);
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
function validTextLink(href){
  return !!href && !/[\s\\\x00-\x1f\x7f]/.test(href) &&
    /^(?:https?:\/\/[^/]|\/(?!\/)|#|mailto:.|tel:.)/i.test(href) && URL.canParse(href,location.href);
}
function setTextLinkTarget(link,newTab){
  if(newTab){
    link.target='_blank';
    link.relList.remove('opener');
    link.relList.add('noopener');
  }else{
    link.removeAttribute('target');
    link.relList.remove('noopener');
    if(!link.rel)link.removeAttribute('rel');
  }
}
function editTextLink(current,newTab,apply){
  const dialog=document.createElement('dialog');
  dialog.className='admin-create-dialog';
  dialog.innerHTML=`<form>
    <h2>Ссылка</h2>
    <label class="admin-label">Адрес ссылки<input required autofocus placeholder="https://… или /…"></label>
    <label class="admin-label">Открывать ссылку
      <select><option value="current">В текущей вкладке</option><option value="new">В новой вкладке</option></select>
    </label>
    <div class="admin-block-actions">
      <button type="button" class="admin-button admin-button--light">Отмена</button>
      <button type="button" class="admin-button admin-button--light" data-remove>Убрать ссылку</button>
      <button type="submit" class="admin-button">Применить</button>
    </div></form>`;
  document.body.append(dialog);
  const input=dialog.querySelector('input'), remove=dialog.querySelector('[data-remove]');
  input.value=current ?? '';
  const target=dialog.querySelector('select');
  target.value=newTab?'new':'current';
  input.oninput=()=>input.setCustomValidity('');
  dialog.querySelector('button').onclick=()=>dialog.close();
  remove.hidden=current==null;
  remove.onclick=()=>dialog.close('remove');
  dialog.querySelector('form').onsubmit=event=>{
    event.preventDefault();
    if(validTextLink(input.value.trim()))return dialog.close('apply');
    input.setCustomValidity('Укажите адрес https://… или http://…, путь /…, якорь #…, mailto: или tel:');
    input.reportValidity();
  };
  dialog.onclose=()=>{
    dialog.remove();
    apply(dialog.returnValue==='apply'?input.value.trim():dialog.returnValue==='remove'?null:undefined,target.value==='new');
  };
  dialog.showModal();
  input.select();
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
      const href=child.getAttribute('href');
      const target=child.target.toLowerCase();
      const original=links.find(link=>link.getAttribute('data-cb-preview-node')===child.getAttribute('data-cb-preview-node') && child.hasAttribute('data-cb-preview-node'));
      if(node.closest('a,button') || (!original && !validTextLink(href))){child.replaceWith(...child.childNodes);continue;}
      for(const attr of [...child.attributes])child.removeAttribute(attr.name);
      for(const attr of original?.attributes || []){
        if(!usedLinks.has(original)||!['id','data-cb-preview-node'].includes(attr.name))child.setAttribute(attr.name,attr.value);
      }
      if(validTextLink(href)){
        child.setAttribute('href',href);
        if(!original || target!==original.target.toLowerCase())setTextLinkTarget(child,target==='_blank');
      }
      if(original)usedLinks.add(original);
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
function receiveCatalogReorder(data) {
  if(section!=='categories'||slot!=='top'||!parsed.querySelector(catalogSelector))return;
  try {
    if(!Array.isArray(data.layout)||!data.layout.length||data.layout.some(item=>!item||!['product','promo'].includes(item.type)))throw Error('Неверный порядок каталога.');
    const doc=catalogDocument(),config=doc.querySelector(catalogSelector);
    const ids=[...doc.querySelectorAll('[data-cb-native-catalog] [data-catalog-promo]')].map(n=>n.dataset.catalogPromo);
    const order=validateCatalogSettings(catalogSettingsFromLayout(data.layout,catalogOrder(config)),ids);
    const {html,json,settings}=updateCatalogOrder(areaCode(),config,order);
    setAreaCode(html);
    // Keep the parsed authoring tree in sync without resetting node ids or reloading the iframe.
    parsed.querySelector(catalogSelector).textContent='\n'+json+'\n';
    setDirty(true);
    postPreview('catalog-reorder-result',{settings});
  }catch(error){postPreview('catalog-reorder-result',{error:error.message});reportError(error);}
}
$('#preview').addEventListener('load',()=>{if(resource)postPreview('init',{blockIds:blocks.map(block=>block.getAttribute('data-cb-preview-node')).filter(Boolean),catalogReorder:section==='categories'&&slot==='top'&&Boolean(parsed.querySelector(catalogSelector)),scroll:previewScroll,scale:Math.min(1,Math.max(100,$('.admin-preview-wrap').clientWidth-24)/deviceWidth)});});
window.addEventListener('message',event=>{
  const data=event.data;
  if(event.source!==$('#preview').contentWindow||!data?.cbEditor||data.session!==previewSession||!resource)return;
  if(data.type==='ready'){
    previewReady=true;slideEditor.ready();
    if(locateInserted){postPreview('locate',{id:locateInserted});locateInserted=null;}
    else if(locateGalleryCard){locateGalleryCard=false;locateCard();}
    else if(previewSelected)previewSelection(previewSelected);
    return;
  }
  if(!previewReady)return;
  try{
    if(data.type==='block-reorder'){
      const from=blocks.indexOf(previewNodes.get(data.from)),to=blocks.indexOf(previewNodes.get(data.to));
      if(from>=0 && to>=0) moveAreaBlock(from,to,data.side);
    }
    if(data.type==='catalog-reorder')receiveCatalogReorder(data);
    if(data.type==='select')previewSelection(data.id);
    if(['add-paragraph','copy-element','remove-element'].includes(data.type) && data.id===previewSelected)
      changeElement(data.type,previewNodes.get(data.id));
    if(data.type==='text')receiveText(data);
    if(data.type==='edit-link')editTextLink(data.href,data.newTab,(href,newTab)=>{
      if(data.session===previewSession)postPreview('link-result',{href,newTab});
    });
    if(data.type==='alignment' && ['left','center','right'].includes(data.value)){
      const node=previewNodes.get(data.id);
      if(node && parsed.contains(node) && node.matches('h1,h2,h3,h4,h5,h6,p,span,a,li,em,strong,b,i,small,figcaption,blockquote,button,label') &&
        !node.closest('.widget-container[data-local-widget],.widget-container[data-hash]')){
        node.style.setProperty('text-align',data.value,'important');
        syncSourceCode();setDirty(true);
      }
    }
    if(data.type==='width')receiveWidth(data);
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
const openRecommendations=recommendationEditor({api,esc,
  async create(data){
    const {widget}=await api('/api/widgets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    project=await api('/api/project');
    $('#count-widgets').textContent=project.widgets.length;
    await showList('widgets');
    await openResource(widget.id);
    toast('Виджет создан');
  },
  async apply(html,title){
    $('#widget-title').value=title;
    $('#widget-title').oninput();
    if(html===null) return;
    const doc=catalogDocument();
    doc.querySelector(isTabbedCatalog()?'.container-widget':'.widget-products').innerHTML=html;
    setAreaCode(doc.body.innerHTML);
    setDirty(true);
    parseBlocks();
    await refreshPreview();
    toast('Подборка обновлена. Сохраните изменения.');
  }
});
$('#widget-info').insertAdjacentHTML('beforebegin','<button class="admin-button" id="edit-faq" hidden>Вопросы и ответы</button>');
$('#edit-faq').onclick=()=>editFaq(areaCode(),html=>{
  setAreaCode(html);
  setDirty(true);
  parseBlocks();
  refreshPreview().catch(reportError);
  toast('FAQ обновлен. Сохраните изменения.');
});
$('#widget-info').insertAdjacentHTML('beforebegin','<button class="admin-button" id="edit-recommendations" hidden>Товары и&nbsp;заголовок</button>');
$('#edit-recommendations').onclick=()=>openRecommendations(resource,areaCode(),$('#widget-title').value,isTabbedCatalog()).catch(reportError);
$('#create-catalog').onclick=()=>openRecommendations(null,null,'',true).catch(reportError);
$('#create-recommendations').onclick=()=>openRecommendations().catch(reportError);
$('#create-resource-title').insertAdjacentHTML('afterend','<label class="admin-label" id="widget-type" hidden>Тип виджета<select><option>Исходный код</option><option>Рекомендованная продукция</option><option>Каталог товаров</option><option value="faq">FAQ — вопросы и ответы</option></select></label>');
$('#widget-type select').onchange=()=>{
  const type=$('#widget-type select').selectedIndex;
  $('#create-import-fields').hidden=type===3;
  if(type && type!==3){
    $('#create-resource-dialog').close();
    openRecommendations(null,null,$('#create-resource-form').elements.title.value,type===2).catch(reportError);
  }
};
function openCreate(mode){
  createMode=mode;const form=$('#create-resource-form');form.reset();$('#create-error').hidden=true;
  const widget=mode==='widget';
  $('#widget-type').hidden=!widget;
  $('#create-resource-title').textContent=widget?'Создать виджет':mode==='import'?'Импортировать страницу':'Создать страницу';
  $('#create-slug-label').hidden=$('#create-display-label').hidden=widget;
  $('#create-url-label').hidden=form.elements.url.disabled=widget;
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
    if(createMode==='widget' && $('#widget-type select').value==='faq')data.type='faq';
    if(createMode==='category'){data.type='category';if(data.sourceUrl)data.content='';else if(!data.content.trim())throw Error('Выберите полный HTML-файл категории или вставьте его код');}
    if(createMode==='blog'){data.type='blog';if(data.sourceUrl)data.content='';else if(!data.content.trim())throw Error('Вставьте полный HTML статьи');}
    if(createMode==='import'&&!data.content.trim())throw Error('Выберите HTML-файл или вставьте код');
    const result=await api(createMode==='widget'?'/api/widgets':createMode==='category'?'/api/categories':'/api/pages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    project=await api('/api/project');
    $('#count-categories').textContent=project.pages.filter(p=>p.type==='category').length;
    $('#count-widgets').textContent=project.widgets.length;$('#count-pages').textContent=project.pages.filter(p=>p.type==='landing').length;$('#count-articles').textContent=project.pages.filter(p=>p.type==='blog').length;
    const warningCount=result.page?.importWarnings?.length||0;
    $('#create-resource-dialog').close();await showList(createMode==='widget'?'widgets':createMode==='category'?'categories':createMode==='blog'?'articles':'pages');
    await openResource((result.widget||result.page).id);toast(createMode==='widget'?'Виджет создан':'Страница создана');
    if(data.type==='faq')$('#edit-faq').click();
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
    if (!$('#minify-download').checked || event.currentTarget.pathname.endsWith('.min.css')) return;
    event.preventDefault();
    downloadSharedAsset(event.currentTarget,mimeType).catch(reportError);
  });
}
$('#add-ui-block').addEventListener('click',()=>openUiLibrary().catch(reportError));
let locateInserted=null;
function faqPositions(){
  const positions=[];
  blocks.forEach((block,index)=>{
    if(!block.matches('.cb-idea-faq > div') || block.childElementCount || block.textContent.trim() || block.matches('.widget-container'))return;
    const row=block.parentElement;
    if(row.children.length!==2)return;
    const side=block===row.firstElementChild?'слева':'справа';
    positions.push({index,label:'FAQ '+side});
  });
  return positions;
}
const openWidgetLibrary=widgetLibrary((widget,where,index)=>{
  const node=widgetReference(parsed,widget.id.startsWith('local-') ? {...widget,hash:null} : widget);
  let targetIndex;
  if(where==='faq'){
    if(widget.type!=='faq' || !faqPositions().some(pos=>pos.index===index))return;
    blocks[index].append(node);
    targetIndex=index;
  }else if(where==='related'){
    const block=blocks[index];
    const previous=relatedRef(block)||block?.querySelector(':scope > .cb-native-catalog');
    if(!previous || widget.type!=='cms-products') return;
    if(linkedWidget(block)?.id===widget.id) return toast('Эта подборка уже установлена.');
    block.querySelector(':scope > header.cb-collection-heading > h2')?.remove();
    previous.replaceWith(node);
    targetIndex=index;
  }else if(where==='start' || where==='end'){
    targetIndex=where==='start'?0:blocks.length;
    const wrapper=parsed.body.querySelector(':scope > .cb-collection-page');
    const root=wrapper && blocks.every(block=>wrapper.contains(block)) ? wrapper : parsed.body;
    if(where==='start') root.prepend(node,'\n');
    else root.append('\n',node);
  }else{
    const bundle=blockBundle(blocks[index]);
    targetIndex=where==='before'?index:index+1;
    if(where==='before') bundle[0].before(node,'\n');
    else bundle.at(-1).after('\n',node);
  }
  previewSelected=null;
  syncSourceCode();
  setDirty(true);
  parseBlocks();
  if(blocks[targetIndex]) selectBlock(targetIndex,false);
  refreshPreview(blocks[targetIndex]).catch(reportError);
  toast('Виджет вставлен. Сохраните изменения на странице.');
});
$('#add-ui-block').insertAdjacentHTML('afterend','<button class="admin-button admin-button--light" id="insert-widget">Вставить виджет</button>');
$('#edit-linked-widget').insertAdjacentHTML('beforebegin','<button class="admin-button admin-button--light" id="insert-faq" hidden></button><button class="admin-button admin-button--light" id="swap-faq" hidden>Поменять FAQ местами</button>');
$('#swap-faq').onclick=()=>{
  const to=blocks.indexOf(faqNeighbor(blocks[selectedBlock]));
  if(to>=0) moveAreaBlock(selectedBlock,to,to<selectedBlock?'before':'after');
};
$('#insert-widget').onclick=()=>showWidgetLibrary();
function showWidgetLibrary(faqIndex){
  const labels=[...$('#blocks').querySelectorAll('[data-block]')].map(button=>button.lastChild.textContent.trim());
  const relatedIndex=section==='categories' && slot==='bottom' ? blocks.findIndex(block=>
    block.matches('.cb-status-related') && block.querySelector(':scope > header.cb-collection-heading') &&
    (relatedRef(block)||block.querySelector(':scope > .cb-native-catalog'))) : -1;
  openWidgetLibrary(project.widgets,section==='widgets'?resource.id:null,labels,selectedBlock,relatedIndex,faqPositions(),faqIndex);
}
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
$('#apply-text').insertAdjacentHTML('beforebegin','<button type="button" class="admin-button admin-button--light" id="text-link">Ссылка</button>');
function updateTextNode(node){
  const previous=node.textContent, prefix=previous.match(/^\s*/)[0];
  node.textContent=prefix+$('#block-text').value+previous.match(/\s*$/)[0];
  return prefix.length;
}
$('#apply-text').addEventListener('click',()=>{
  const node=textNodes[Number($('#text-target').value)];
  if(node){updateTextNode(node);serializeBlocks();}
});
$('#text-link').onclick=()=>{
  const node=textNodes[Number($('#text-target').value)], field=$('#block-text');
  if(!node || !parsed.contains(node))return;
  const parent=node.parentElement, link=parent.closest('a');
  if(parent.closest('button,.widget-container[data-local-widget],.widget-container[data-hash]'))return toast('Выберите обычный текст вне кнопки или связанного виджета.');
  const start=field.selectionStart, end=field.selectionEnd;
  if(!link && !field.value.slice(start,end).trim())return toast('Выделите текст для ссылки.');
  editTextLink(link?.getAttribute('href'),link?.target.toLowerCase()==='_blank',(href,newTab)=>{
    if(href===undefined || !parsed.contains(node))return;
    const offset=updateTextNode(node);
    if(link){
      if(href){
        link.setAttribute('href',href);
        setTextLinkTarget(link,newTab);
      }
      else link.replaceWith(...link.childNodes);
    }else{
      const range=parsed.createRange(), anchor=parsed.createElement('a');
      anchor.setAttribute('href',href);
      setTextLinkTarget(anchor,newTab);
      range.setStart(node,offset+start);
      range.setEnd(node,offset+end);
      range.surroundContents(anchor);
    }
    serializeBlocks();
  });
};
$('#move-up').addEventListener('click',()=>moveBlock(-1));
$('#move-down').addEventListener('click',()=>moveBlock(1));
$('#duplicate-block').addEventListener('click',()=>{const block=blocks[selectedBlock];if(!block)return;const bundle=blockBundle(block),reference=bundle[bundle.length-1].nextSibling,oldScope=block.dataset.cbStyleScope,newScope='s-'+crypto.randomUUID();bundle.forEach(node=>{const clone=node.cloneNode(true);if(clone.nodeType===Node.ELEMENT_NODE){clone.removeAttribute('id');clone.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));if(oldScope){if(clone.dataset.cbStyleScope===oldScope)clone.dataset.cbStyleScope=newScope;if(clone.dataset.cbEditorStyle===oldScope){clone.dataset.cbEditorStyle=newScope;clone.textContent=clone.textContent.split(oldScope).join(newScope);}}}block.parentNode.insertBefore(clone,reference);});serializeBlocks(selectedBlock+1);});
document.querySelectorAll('[data-width]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('[data-width]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));deviceWidth = button.dataset.width === '100%' ? 1440 : parseInt(button.dataset.width,10);fitPreview();}));
window.addEventListener('beforeunload',event=>{if (dirty) {event.preventDefault();event.returnValue='';}});
try {project = await api('/api/project');$('#count-widgets').textContent=project.widgets.length;$('#count-pages').textContent=project.pages.filter(p=>p.type==='landing').length;$('#count-articles').textContent=project.pages.filter(p=>p.type==='blog').length;$('#count-categories').textContent=project.pages.filter(p=>p.type==='category').length;await restoreAdmin();} catch (error) {reportError(error);}

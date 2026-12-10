import {colorOptions,styleOptions,fillOptions,backgroundOptions,currentBackground,setBlockBackground,currentAppearance,setElementAppearance,elementRole,appearanceCss} from '/ui-appearance.js';
const $ = selector => document.querySelector(selector);
$('#ui-block-variant').closest('label').after($('#ui-appearance-template').content.cloneNode(true));
$('#block-text').after($('#element-appearance-template').content.cloneNode(true));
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
$('#list-actions').insertAdjacentHTML('beforeend','<button class="admin-button" id="import-category" hidden>Импортировать категорию</button>');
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
  $('#ui-appearance-fill-label').hidden=!insertionTargets.find(t=>t.key===key)?.button;
}
function changeInsertionAppearance(){
  const key=$('#ui-appearance-target').value;
  insertionAppearance[key]={color:$('#ui-appearance-color').value,style:$('#ui-appearance-style').value,fill:$('#ui-appearance-fill').value};
  updateUiPreview().catch(reportError);
}
async function insertUiBlock() {
  const block = await api(`/api/ui-blocks/${$('#ui-block-type').value}/${$('#ui-block-variant').value}?`+insertionQuery());
  $('#code').value = $('#code').value.trimEnd() + '\n\n' + block.localCode + '\n';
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
  if (section === 'pages') return project.pages.filter(p=>p.type === 'landing');
  if (section === 'layout') return project.layout.map(id=>({id,title:labels[id]}));
  return project[section];
}
async function showList(next = section) {
  if (!canLeave()) return;
  section = next; resource = undefined; setDirty(false);
  document.body.classList.remove('is-editing');previewReady=false;
  $('#import-category').hidden=next!=='categories';
  $('#create-page').hidden=next!=='pages';$('#import-page').hidden=next!=='pages';$('#create-widget').hidden=next!=='widgets';
  $('#list-screen').hidden = false; $('#editor-screen').hidden = true;
  $('#screen-title').textContent = labels[section];
  document.querySelectorAll('[data-section]').forEach(button=>button.classList.toggle('is-active',button.dataset.section === section));
  const descriptions = {pages:['Страницы сайта','Лендинги, собранные из независимых блоков UI-kit.'],categories:['Страницы категорий','Контент над каталогом и под ним. Каталог сохраняет разметку CMS.'], products:['Продукты коллекции Status','Три области контента для каждого продукта. Калькулятор показан как локальная копия.'], widgets:['Библиотека виджетов','Развернутые примеры с сайта. Изменения общих виджетов применяются к их локальным использованиям.'],layout:['Оболочка сайта','Общие области шапки, подвала, HEAD и BODY.']};
  $('#list-title').textContent = descriptions[section][0]; $('#list-description').textContent = descriptions[section][1];
  $('#resource-list').innerHTML = resourceList().map(item=>{
    const imageUrl = item.image ? project.assets?.[item.image]?.local || item.image : null;
    const detail = section === 'pages' ? 'Лендинг · '+item.url : section === 'categories' ? '2 области · верх и низ каталога' : section === 'products' ? `${item.collectionLabel} · ${item.price}` : section === 'widgets' ? `${item.noDefaultStyle ? 'Со сбросом стилей' : 'Стандартные стили'} · ${item.usedOn.length} использований` : 'Общая область всех страниц';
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
  slot = next; $('#code').value = resource.content[slot]; setDirty(false);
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
  const preview = await api(`/api/preview/${section}/${resource.id}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slot,content:parsed.head.innerHTML+parsed.body.innerHTML,editor:true})});
  if (sequence !== previewSequence) return;
  previewSession=crypto.randomUUID();
  $('#preview').removeAttribute('srcdoc');
  $('#preview').src = preview.url;
}
function parseBlocks() {
  previewReady=false;
  parsed = new DOMParser().parseFromString(`<body>${$('#code').value}</body>`,'text/html');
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
function selectBlock(index,locate=true) {
  selectedBlock = index;
  $('#blocks').querySelectorAll('button').forEach(button=>button.classList.toggle('is-active',Number(button.dataset.block) === index));
  $('#block-properties').hidden = false;
  const walker = document.createTreeWalker(blocks[index],NodeFilter.SHOW_TEXT);
  textNodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.textContent.trim() && node.parentElement.closest('h1,h2,h3,h4,p,a,li') && !node.parentElement.closest('script,style')) textNodes.push(node);
  }
  $('#text-target').innerHTML = textNodes.map((e,i)=>`<option value="${i}">${esc(e.parentElement.tagName.toLowerCase()+' · '+e.textContent.trim().slice(0,45))}</option>`).join('');
  $('#block-text').value = textNodes[0]?.textContent.trim() || '';
  $('#block-text').disabled = !textNodes.length; $('#apply-text').disabled = !textNodes.length;
  const block=blocks[index],linked=block.matches('.widget-container[data-local-widget],.widget-container[data-hash]');
  $('#block-background-label').hidden=linked;
  $('#block-background').value=currentBackground(block);
  $('#save-block-widget').hidden=linked;
  $('#edit-linked-widget').hidden=!linked||!linkedWidget(block);
  appearanceElements=linked?[]:[block,...block.querySelectorAll('*')].filter(e=>!e.closest('script,style,template,svg')&&!['LINK','META','BR','WBR','SOURCE'].includes(e.tagName));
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
  const value=currentAppearance(role.element,role.className);
  $('#element-color').value=value.color;$('#element-style').value=value.style;$('#element-fill').value=currentBackground(role.element)==='default'&&value.fill!=='default'?(value.fill==='bronze'?'bronze-fill':value.fill):currentBackground(role.element);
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
  const saved=await api(`/api/resource/${section}/${resource.id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({slot,content:$('#code').value})});
  if(typeof saved.content==='string')$('#code').value=saved.content;
  resource.content[slot] = $('#code').value; setDirty(false); toast('Изменения сохранены на этом ПК');
  project = await api('/api/project');
}
async function copyCode() {
  const code=await api('/api/export-code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content:$('#code').value})});
  await navigator.clipboard.writeText(code); toast('Код выбранной области скопирован');
}
function reportError(error) { toast(error.message); console.error(error); }

function postPreview(type,data={}){$('#preview').contentWindow?.postMessage({cbEditor:true,session:previewSession,type,...data},'*');}
function previewId(element){return [...previewNodes].find(([,node])=>node===element)?.[0];}
function syncSourceCode(){
  $('#code').value=sourceHtml();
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
  selectBlock(index,false);
  if(linked)node=blocks[index];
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
  for(const child of [...fragment.body.querySelectorAll('*')]){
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
  if(data.type==='ready'){previewReady=true;if(previewSelected)previewSelection(previewSelected);return;}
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
function openCreate(mode){
  createMode=mode;const form=$('#create-resource-form');form.reset();$('#create-error').hidden=true;
  const widget=mode==='widget';
  $('#create-resource-title').textContent=widget?'Создать виджет':mode==='import'?'Импортировать страницу':'Создать страницу';
  $('#create-slug-label').hidden=$('#create-display-label').hidden=widget;
  form.elements.slug.required=!widget;
  $('#create-import-fields').hidden=mode==='page';
  form.elements.content.required=mode==='import';
  const category=mode==='category';
  if(category)$('#create-resource-title').textContent='Импортировать категорию';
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
  const form=$('#create-resource-form'),byUrl=createMode==='category'&&$('#category-source-mode').value==='url';
  $('#category-url-label').hidden=!byUrl;
  form.elements.sourceUrl.disabled=!byUrl;form.elements.sourceUrl.required=byUrl;
  $('#create-html-fields').hidden=byUrl;
  form.elements.content.disabled=byUrl;
  form.elements.content.required=!byUrl&&['import','category'].includes(createMode);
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
    if(createMode==='import'&&!data.content.trim())throw Error('Выберите HTML-файл или вставьте код');
    const result=await api(createMode==='widget'?'/api/widgets':createMode==='category'?'/api/categories':'/api/pages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    project=await api('/api/project');
    $('#count-categories').textContent=project.pages.filter(p=>p.type==='category').length;
    $('#count-widgets').textContent=project.widgets.length;$('#count-pages').textContent=project.pages.filter(p=>p.type==='landing').length;
    const warningCount=result.page?.importWarnings?.length||0;
    $('#create-resource-dialog').close();await showList(createMode==='widget'?'widgets':createMode==='category'?'categories':'pages');
    await openResource((result.widget||result.page).id);toast(createMode==='widget'?'Виджет создан':'Страница создана');
    if(warningCount)toast(`Категория импортирована. Не загружено ресурсов: ${warningCount}. Подробности — в отчете импорта.`);
  }catch(error){$('#create-error').textContent=error.message;$('#create-error').hidden=false;}finally{button.disabled=false;button.textContent=buttonTitle;}
});
document.querySelectorAll('[data-section]').forEach(button=>button.addEventListener('click',()=>showList(button.dataset.section).catch(reportError)));
$('#back').addEventListener('click',()=>showList().catch(reportError));
$('#show-code').addEventListener('change',()=>$('#code-panel').hidden = !$('#show-code').checked);
$('#code').addEventListener('input',()=>{setDirty(true);parseBlocks();});
$('#refresh').addEventListener('click',()=>refreshPreview().catch(reportError));
$('#save').addEventListener('click',()=>save().catch(reportError));
$('#copy').addEventListener('click',()=>copyCode().catch(reportError));
$('#add-ui-block').addEventListener('click',()=>openUiLibrary().catch(reportError));
$('#close-ui-library').addEventListener('click',()=>$('#ui-library').close());
$('#ui-block-type').addEventListener('change',updateUiVariants);
$('#ui-block-variant').addEventListener('change',()=>updateUiPreview(true,true).catch(reportError));
$('#ui-block-background').addEventListener('change',()=>updateUiPreview().catch(reportError));
$('#block-background').addEventListener('change',changeBlockBackground);
$('#appearance-target').addEventListener('change',syncElementAppearance);
$('#save-block-widget').addEventListener('click',openSaveWidget);
$('#save-widget-form').addEventListener('submit',event=>saveBlockAsWidget(event).catch(reportError));
$('#cancel-save-widget').addEventListener('click',()=>$('#save-widget-dialog').close());
$('#edit-linked-widget').addEventListener('click',()=>{const widget=linkedWidget(blocks[selectedBlock]);if(!widget||!canLeave())return;setDirty(false);section='widgets';document.querySelectorAll('[data-section]').forEach(b=>b.classList.toggle('is-active',b.dataset.section==='widgets'));openResource(widget.id).catch(reportError);});
$('#ui-appearance-target').addEventListener('change',syncInsertionAppearance);
['color','style','fill'].forEach(name=>$('#ui-appearance-'+name).addEventListener('change',changeInsertionAppearance));
$('#insert-ui-block').addEventListener('click',()=>insertUiBlock().catch(reportError));
$('#text-target').addEventListener('change',()=>{const node=textNodes[Number($('#text-target').value)];$('#block-text').value=node?.textContent.trim()||'';const parent=node?.parentElement,role=parent?elementRole(parent):null,index=appearanceElements.indexOf(role?.element||parent);if(index>=0)$('#appearance-target').value=String(index);syncElementAppearance();});
['color','style','fill'].forEach(name=>$('#element-'+name).addEventListener('change',changeElementAppearance));
$('#apply-text').addEventListener('click',()=>{const node = textNodes[Number($('#text-target').value)];if (node) {const previous=node.textContent;node.textContent = (previous.match(/^\s*/)?.[0] || '') + $('#block-text').value + (previous.match(/\s*$/)?.[0] || '');serializeBlocks();}});
$('#move-up').addEventListener('click',()=>moveBlock(-1));
$('#move-down').addEventListener('click',()=>moveBlock(1));
$('#duplicate-block').addEventListener('click',()=>{const block=blocks[selectedBlock];if(!block)return;const bundle=blockBundle(block),reference=bundle[bundle.length-1].nextSibling,oldScope=block.dataset.cbStyleScope,newScope='s-'+crypto.randomUUID();bundle.forEach(node=>{const clone=node.cloneNode(true);if(clone.nodeType===Node.ELEMENT_NODE){clone.removeAttribute('id');clone.querySelectorAll('[id]').forEach(e=>e.removeAttribute('id'));if(oldScope){if(clone.dataset.cbStyleScope===oldScope)clone.dataset.cbStyleScope=newScope;if(clone.dataset.cbEditorStyle===oldScope){clone.dataset.cbEditorStyle=newScope;clone.textContent=clone.textContent.split(oldScope).join(newScope);}}}block.parentNode.insertBefore(clone,reference);});serializeBlocks(selectedBlock+1);});
document.querySelectorAll('[data-width]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('[data-width]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));deviceWidth = button.dataset.width === '100%' ? 1440 : parseInt(button.dataset.width,10);fitPreview();}));
window.addEventListener('beforeunload',event=>{if (dirty) {event.preventDefault();event.returnValue='';}});
try {project = await api('/api/project');$('#count-widgets').textContent=project.widgets.length;$('#count-pages').textContent=project.pages.filter(p=>p.type==='landing').length;$('#count-categories').textContent=project.pages.filter(p=>p.type==='category').length;await showList();} catch (error) {reportError(error);}

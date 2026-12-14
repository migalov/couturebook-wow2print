// Shared by the snippet generator, server and editors; no DOM or page state is required.
const definitions = {
  typography:['cb-ui-type',[['kicker','Надзаголовок'],['h1','Заголовок H1','display'],['h2','Заголовок H2','display'],['h3','Заголовок H3','display'],['collection','Коллекция'],['body','Основной текст'],['description','Описание'],['price','Цена','display'],['caption','Подпись']]],
  heading:['cb-ui-heading',[['kicker','Надзаголовок'],['title','Заголовок','display'],['description','Описание']]],
  buttons:['cb-ui-buttons',[['button','Кнопка','body',true]]],
  link:['cb-ui-link',[['anchor','Ссылка']]],
  tag:['cb-ui-tag',[['label','Надпись']]],
  note:['cb-ui-note',[['text','Текст']]],
  announcement:['cb-ui-announcement',[['kicker','Метка'],['title','Заголовок','display'],['text','Текст'],['link','Ссылка']]],
  collection:['cb-ui-collection',[['title','Название коллекции','display'],['description','Описание'],['price','Цена','display']]],
  events:['cb-ui-events',[['kicker','Надзаголовок'],['title','Заголовок','display'],['description','Описание'],['name','Название карточки','display'],['summary','Описание карточки']]],
  quote:['cb-ui-quote',[['kicker','Надзаголовок'],['text','Текст цитаты','display']]],
  hero:['cb-ui-hero',[['kicker','Надзаголовок'],['title','Заголовок','display'],['description','Описание'],['button','Кнопка','body',true]]],
};
for(const id of ['split','feature-grid','story-gallery','steps','product-selection','service-price','service-table','request','community','faq','reviews','editorial','banner-slider','catalog-controls','gift-grid']){
  definitions[id]=['cb-ui-'+id,[['kicker','Надзаголовок'],['title','Заголовок','display'],['description','Текст'],['item-title','Заголовок карточки','display'],['button','Кнопка','body',true]]];
}
definitions.steps=['cb-ui-steps',[['kicker','Надзаголовок'],['title','Заголовок секции','display'],['number','Число шага','number'],['item-title','Заголовок шага'],['item-text','Текст шага'],['item-link','Ссылка шага'],['item','Карточка шага']]];
export const textureUrl='https://static0.wow2print.com/storage/1619/content/image/3888415056af6ea949b4942.49804096.jpg';
export const palette=[
  {id:'black',title:'Черный',hex:'#231F20',css:'var(--cb-ui-ink, var(--color-black, #231f20))'},
  {id:'white',title:'Белый',hex:'#FFFFFF',css:'#fff'},
  {id:'bronze',title:'Бронза · текст',hex:'#98825F',css:'var(--cb-ui-bronze-dark, #98825f)'},
  {id:'bronze-fill',title:'Бронза · фон',hex:'#AB9371',css:'var(--cb-ui-bronze, var(--color-brown, #ab9371))'},
  {id:'gray',title:'Серый',hex:'#D7D9D9',css:'var(--cb-ui-gray, #d7d9d9)'},
  {id:'light',title:'Светлый',hex:'#F2F2F3',css:'var(--cb-ui-light, #f2f2f3)'},
  {id:'red',title:'Бордовый',hex:'#860808',css:'var(--cb-ui-red, #860808)'},
  {id:'green',title:'Темно-зеленый',hex:'#1C3B2A',css:'var(--cb-ui-green, #1c3b2a)'},
];
const defaultOption=['default','Как в макете'];
export const colorOptions=[defaultOption,...palette.filter(c=>c.id!=='bronze-fill').map(c=>[c.id,c.title])];
export const styleOptions=[['default','Как в макете'],['normal','Нормал'],['italic','Италик']];
// Keep the existing API value "bronze" for the button's background color.
export const fillOptions=[defaultOption,...palette.filter(c=>c.id!=='bronze').map(c=>[c.id==='bronze-fill'?'bronze':c.id,c.title]),['transparent','Прозрачный']];
export const backgroundOptions=[defaultOption,...palette.map(c=>[c.id,c.title]),['transparent','Прозрачный'],['tartan','Клетка · изображение']];
const blockRoots={...Object.fromEntries(Object.entries(definitions).map(([id,[root]])=>[id,root])),filters:'cb-ui-filters',products:'cb-ui-products',quantity:'cb-ui-quantity',icons:'cb-ui-icons'};
export function checkedBackground(value='default'){
  if(!backgroundOptions.some(([key])=>key===value))throw new Error(`Unknown background: ${value}`);
  return value;
}
export function backgroundClass(value){
  return checkedBackground(value)==='default'?'':`cb-ui-bg--${value}`;
}
export function currentBackground(element){
  return [...element.classList].find(c=>c.startsWith('cb-ui-bg--'))?.slice('cb-ui-bg--'.length)||'default';
}
export function setBlockBackground(element,value){
  const name=backgroundClass(value);
  [...element.classList].filter(c=>c.startsWith('cb-ui-bg--')).forEach(c=>element.classList.remove(c));
  if(name)element.classList.add(name);
}
export function appearanceRoles(id){
  const definition=definitions[id];
  return definition ? definition[1].map(([key,title,font='body',button=false])=>({key,title,font,button,className:`${definition[0]}__${key}`})) : [];
}
export function checkedAppearance(value={}){
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid element appearance');
  const result={};
  for(const [name,allowed] of [['color',colorOptions],['style',styleOptions],['fill',fillOptions]]){
    const option=value[name]??'default';
    if(!allowed.some(([key])=>key===option))throw new Error(`Unknown ${name}: ${option}`);
    result[name]=option;
  }
  return result;
}
export function modifierClasses(base,value){
  const option=checkedAppearance(value),result=[];
  if(option.color!=='default')result.push(`cb-ui-text--${option.color}`);
  if(option.style!=='default')result.push(`${base}--type-${option.style}`);
  if(option.fill!=='default')result.push(`cb-ui-bg--${option.fill==='bronze'?'bronze-fill':option.fill}`);
  return result;
}
export function currentAppearance(element,base){
  const find=(prefix)=>[...element.classList].find(c=>c.startsWith(base+prefix))?.slice((base+prefix).length)||'default';
  const commonColor=[...element.classList].find(c=>c.startsWith('cb-ui-text--'))?.slice('cb-ui-text--'.length);
  const background=currentBackground(element);
  return {color:commonColor||find('--text-'),style:find('--type-'),fill:background==='default'?find('--fill-'):background==='bronze-fill'?'bronze':background};
}
export function setElementAppearance(element,base,value){
  const classes=modifierClasses(base,value);
  [...element.classList].filter(c=>c.startsWith('cb-ui-text--')||c.startsWith('cb-ui-bg--')||['--text-','--type-','--fill-'].some(prefix=>c.startsWith(base+prefix))).forEach(c=>element.classList.remove(c));
  if(classes.length)element.classList.add(...classes);
}
export function appearanceCss(id,scope){
  const root=scope|| (blockRoots[id] ? '.'+blockRoots[id] : '');
  if(!root)return '';
  const ink='var(--cb-ui-ink, var(--color-black, #231f20))',gold='var(--cb-ui-bronze-dark, #98825f)';
  const rules=['/* cb-ui-appearance: element choices are independent of panel themes */'];
  const generic=[{className:'cb-ui-custom__heading',font:'display'},{className:'cb-ui-custom__element',font:'body'}];
  for(const role of [...appearanceRoles(id),...generic]){
    const base=role.className;
    for(const [color,value] of [['black',ink],['white','#fff'],['bronze',gold]])rules.push(`${root} .${base}--text-${color}{color:${value}!important}`);
    for(const style of ['normal','italic']){
      const family=role.font==='number' ? 'Font2Light, "TT Livret Display", Georgia, serif' : role.font==='display' ? (style==='italic' ? 'var(--cb-ui-font-accent, var(--font-unique, "TT Livret Display")), Georgia, serif' : 'var(--cb-ui-font-display, Font2Light, "TT Livret Display", Georgia, serif)') : role.button ? 'var(--cb-ui-font-medium, FontMedium, Inter, Arial, sans-serif)' : 'var(--cb-ui-font-body, FontRegular, Inter, Arial, sans-serif)';
      rules.push(`${root}.${base}--type-${style},${root} .${base}--type-${style},${root} .${base}--type-${style} :where(em,i,span,strong){font-family:${family}!important;font-style:${style}!important}`);
    }
    if(role.button)for(const [fill,value] of [['black',ink],['white','#fff'],['bronze','var(--cb-ui-bronze, var(--color-brown, #ab9371))'],['transparent','transparent']])rules.push(`${root} .${base}--fill-${fill}{background:${value}!important;border-color:${fill==='transparent'?'currentColor':value}!important}`);
  }
  // Shared names, but each snippet carries rules scoped to its own root.
  // The earlier element-specific modifiers remain supported for existing pages.
  rules.push('/* cb-ui-palette-v2 */');
  const scoped=name=>`${root}.${name},${root} .${name}`;
  for(const color of palette){
    rules.push(`${scoped('cb-ui-text--'+color.id)}{color:${color.css}!important}`);
    rules.push(`${scoped('cb-ui-bg--'+color.id)}{background:${color.css}!important}`);
  }
  rules.push(`${scoped('cb-ui-bg--transparent')}{background:transparent!important}`);
  rules.push(`${scoped('cb-ui-bg--tartan')}{background:#1c3b2a url("${textureUrl}") repeat center/326px 326px!important}`);
  for(const role of appearanceRoles(id).filter(r=>r.button)){
    for(const color of palette)rules.push(`${root} .${role.className}.cb-ui-bg--${color.id}{border-color:${color.css}!important}`);
    rules.push(`${root} .${role.className}.cb-ui-bg--transparent{border-color:currentColor!important}`);
  }
  return rules.join('\n')+'\n';
}
export function elementRole(element){
  const block=element.closest('[data-cb-ui-block]');
  if(!block)return null;
  for(const role of appearanceRoles(block.dataset.cbUiBlock)){
    const target=element.closest('.'+role.className);
    if(target&&block.contains(target))return {block,element:target,...role};
  }
  return null;
}

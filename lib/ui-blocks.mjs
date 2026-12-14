import { read, json, rewriteAssets, previewPage } from './project.mjs';
import { textSelector, nestedContent, mobileValue, mobileCss } from '../public/ui-mobile-text.js';
import { load } from 'cheerio';
import { appearanceRoles, modifierClasses, colorOptions, styleOptions, fillOptions, backgroundOptions, backgroundClass, palette, textureUrl } from '../public/ui-appearance.js';
import { componentCss, uiStylesheet, communityHeadings, lightFace } from './ui-css.mjs';

export const uiBlocks = () => json('data/ui-blocks.json');
export async function uiBlock(id, variant, options = {}) {
  const block = (await uiBlocks()).find(b=>b.id === id);
  if (!block) throw new Error('Unknown UI block');
  const chosen = [...block.variants,...(block.legacyVariants||[])].find(v=>v.id === (variant || block.variants[0].id));
  if (!chosen) throw new Error('Unknown UI block variant');
  const base = `ui-blocks/${id}`;
  const $ = load(await read(`${base}/${chosen.id}.html`),{},false);
  const background=backgroundClass(options.background);
  if(background)$('[data-cb-ui-block]').first().addClass(background);
  const appearanceTargets=[];
  const appearance=options.appearance||{};
  if(typeof appearance!=='object'||Array.isArray(appearance))throw new Error('Invalid appearance settings');
  for(const role of appearanceRoles(id)){
    $('.'+role.className).each((index,el)=>{
      const key=`${role.key}:${index}`,target=$(el);
      const optional=id==='steps'&&['kicker','title','item-title','item-text','item-link'].includes(role.key);
      if(optional&&typeof appearance[key]?.hidden==='boolean')target.attr('hidden',appearance[key].hidden?'':null);
      const mobile=id!=='catalog-controls'&&target.is(textSelector)&&!target.find(nestedContent).length&&!!target.text().trim()&&!(role.key==='description'&&target.hasClass(block.className+'__kicker'));
      const mobileText=appearance[key]?.mobileText;
      if(mobile&&typeof mobileText==='string'&&mobileValue(mobileText)){
        target.wrapInner('<span class="cb-ui-copy--main"></span>');
        target.append($('<span class="cb-ui-copy--mobile"></span>').text(mobileValue(mobileText)));
      }
      appearanceTargets.push({...role,mobile,optional,hidden:target.is('[hidden]'),key,title:`${role.title}${$('.'+role.className).length>1?' '+(index+1):''}`,text:target.text().trim().slice(0,55)});
      if(appearance[key]){
        const old=(target.attr('class')||'').split(/\s+/).filter(c=>!c.startsWith('cb-ui-text--')&&!c.startsWith('cb-ui-bg--')&&!['--text-','--type-','--fill-'].some(p=>c.startsWith(role.className+p)));
        target.attr('class',[...old,...modifierClasses(role.className,appearance[key])].join(' '));
      }
    });
  }
  if(Object.keys(appearance).some(key=>!appearanceTargets.some(t=>t.key===key)))throw new Error('Unknown appearance target');
  const html=$.html();
  const css = ($(communityHeadings).length?lightFace+'\n':'')+await componentCss(id)+($('.cb-ui-copy--mobile').length?mobileCss:'');
  let script = '';
  if (!$('.cb-ui-seo').length) {
    try { script = await read(`${base}/script.js`); } catch(error) { if (error.code !== 'ENOENT') throw error; }
  }
  // Every snippet carries only its own dependencies. No page wrapper or shared component CSS is required.
  return { ...block, variant: chosen.id, html, css, script, appearanceTargets,
    localCode: `${html}${script ? `\n<script data-cb-ui-script="${id}">\n${script}\n</script>` : ''}`,
    code: `<style data-cb-ui-style="${id}">\n${css}\n</style>\n${html}${script ? `\n<script data-cb-ui-script="${id}">\n${script}\n</script>` : ''}` };
}

const escape = text => String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function appearanceControls(block){
  const options=values=>values.map(([value,title])=>`<option value="${value}">${title}</option>`).join('');
  return `<div class="uikit-appearance" aria-label="Оформление блока"><label>Фон блока<select data-block-background>${options(backgroundOptions)}</select></label>${block.appearanceTargets.length?`<label>Элемент<select data-appearance-target>${block.appearanceTargets.map(t=>`<option value="${t.key}" data-class="${t.className}" data-button="${t.button}" data-mobile="${t.mobile}" data-optional="${t.optional}" data-hidden="${t.hidden}">${escape(t.title)}</option>`).join('')}</select></label><label>Цвет текста<select data-appearance-color>${options(colorOptions)}</select></label><label>Начертание<select data-appearance-style>${options(styleOptions)}</select></label><label data-appearance-fill-label hidden>Фон элемента<select data-appearance-fill>${options(fillOptions)}</select></label><label data-visibility-label hidden>Показывать<select data-visibility><option value="show">Да</option><option value="hide">Нет</option></select></label><label data-mobile-label hidden>Текст на телефоне<textarea rows="2" data-mobile-text placeholder="Как на ПК"></textarea></label>`:''}</div>`;
}
export async function uiKitPage() {
  const blocks = await uiBlocks();
  const fragments = [], scripts = [];
  const swatches=palette.map(({hex,title})=>`<div><span style="background:${hex}"></span><b>${title}</b><code>${hex}</code></div>`).join('')+`<div><span style="background:#1c3b2a url('${textureUrl}') repeat center/163px 163px"></span><b>Клетка · изображение</b><code>cb-ui-bg--tartan</code></div>`;
  for (const block of blocks) {
    const examples = [];
    for (const variant of block.variants) {
      const b = await uiBlock(block.id,variant.id);
      if (variant === block.variants[0] && b.script) scripts.push(b.script);
      const canvas=block.id==='catalog-controls'
        ? `<iframe data-catalog-preview title="${escape(block.title)}" src="/ui-kit/block/${block.id}/${variant.id}" style="display:block;width:100%;height:800px;border:0"></iframe>`
        : b.html;
      examples.push(`<div class="uikit-example"><div class="uikit-example__bar"><span>${escape(variant.title)}</span><button type="button" data-copy-block="${block.id}" data-variant="${variant.id}">Копировать блок</button><a href="/ui-kit/block/${block.id}/${variant.id}" target="_blank" rel="noopener">Отдельно ↗</a></div>${appearanceControls(b)}<div class="uikit-example__canvas">${canvas}</div></div>`);
    }
    fragments.push(`<section class="uikit-section" id="ui-${block.id}"><header class="uikit-section__heading"><span>${String(fragments.length+1).padStart(2,'0')}</span><div><h2>${escape(block.title)}</h2><p>${escape(block.description)}</p><code>.${block.className}</code></div></header>${examples.join('')}</section>`);
  }
  const html = `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Couture Book · UI-kit</title><link rel="stylesheet" href="/ui-fonts.css"><link rel="stylesheet" href="/ui-kit.css"><link rel="stylesheet" href="${uiStylesheet}" data-cb-ui-components><script defer src="/ui-kit.js"></script></head><body><aside class="uikit-nav"><a class="uikit-nav__brand" href="/admin">COUTURE BOOK <span>UI / 2026</span></a><nav aria-label="Компоненты">${blocks.map((b,i)=>`<a href="#ui-${b.id}"><small>${String(i+1).padStart(2,'0')}</small>${escape(b.title)}</a>`).join('')}</nav><a class="uikit-nav__back" href="/admin">← В редактор</a></aside><main class="uikit-main"><header class="uikit-intro"><p>БИБЛИОТЕКА КОМПОНЕНТОВ</p><h1>Единый стиль.<br><em>Свобода</em> сочетаний.</h1><div>Готовые элементы и секции для COUTURE BOOK.<br>Каждый блок переносится отдельно вместе со своими стилями.</div><a href="#ui-events">Смотреть крупные блоки ↓</a></header><section class="uikit-palette" aria-label="Цветовая палитра">${swatches}</section>${fragments.join('')}</main><div class="uikit-toast" role="status" hidden></div>${scripts.map(s=>`<script>${s}</script>`).join('')}</body></html>`;
  return rewriteAssets(html);
}

// Only the preview supplies the native category context required by widget 496.
async function catalogPreview(block){
  const $=load(await previewPage('categories','fotoknigi'));
  const panel=load(block.html,{},false);
  const root=panel('[data-cb-ui-block]').first();
  const heading=$('.main > .heading-line h1').first();
  const filters=$('.bg-content-site .tags-block').first();
  const products=$('.bg-content-site .widget-products').first();
  const metadata=$('#cb-catalog-metadata').first();
  const productWidget=$('#cb-card-products,[data-cb-card-products-style],[data-cb-card-products-runtime]');
  const styles=$('style[data-catalog-styles]').first();
  const widget=$('.cb-catalog-promotions').first().next('script[src]');
  // Keep the title inside the editable block instead of moving sections out
  // of their appearance scope as the full page mount normally does.
  root.removeAttr('id').addClass('cb-fotoknigi');
  panel('[data-catalog-native-heading]').replaceWith($.html(heading.attr('id','cb-catalog-title')));
  products.find('img,source,script,iframe').remove();
  $('head script,head link[rel="preload"]').remove();
  $('title').text(block.title);
  $('head').append($('body link[rel="stylesheet"]'),styles,'<link rel="stylesheet" href="/ui-fonts.css"><style>body{margin:0!important;padding:0!important;min-height:0!important}body>.bg-content-site{display:none!important}</style>');
  const data=$('<div class="bg-content-site" hidden></div>').append(filters,products);
  $('body').empty().append(panel.html(),metadata,productWidget,data,widget);
  return $.html();
}

export async function uiBlockPage(id,variant,options={}) {
  const b = await uiBlock(id,variant,options);
  if(id==='catalog-controls')return catalogPreview(b);
  return rewriteAssets(`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(b.title)}</title><link rel="stylesheet" href="/ui-fonts.css"><link rel="stylesheet" href="${uiStylesheet}" data-cb-ui-components><style>body{margin:0;background:#fff}</style></head><body>${b.html}${b.script ? `<script>${b.script}</script>` : ''}</body></html>`);
}

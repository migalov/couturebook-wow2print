import {load} from 'cheerio';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {read,json,saveResource,exportCode} from '../lib/project.mjs';
import {buildUiStylesheet} from '../lib/ui-css.mjs';
import {applyPageLayouts} from '../lib/ui-standardization.mjs';
import {embedLargeButtons} from '../lib/ui-buttons.mjs';

const runtime=await read('ui-blocks/banner-slider/script.js');
function slider($,root){
  root.addClass('cb-slider');
  root.find('[data-home-hero]').removeAttr('data-home-hero').removeClass('home-hero').attr('data-cb-slider','');
  const slides=root.find('.home-hero__slide');
  slides.each((i,node)=>{
    const slide=$(node).attr('aria-label',(i+1)+' из '+slides.length);
    if(slide.find('[data-cb-slide-layout]').length)return;
    const overlay=slide.find('.home-hero__collection');
    if(overlay.length){
      overlay.wrap('<div class="cb-ui-split cb-ui-split--overlay" data-cb-slide-layout="overlay"></div>');
      overlay.removeClass('home-hero__collection home-hero__campaign').addClass('cb-ui-split__cover');
      overlay.find('picture').removeClass('home-hero__media').addClass('cb-ui-split__photo');
      overlay.find('.home-hero__message').removeClass('home-hero__message').addClass('cb-ui-split__message');
      overlay.find('h2').addClass('cb-ui-split__title');
      overlay.find('p:not(.home-hero__cta,.home-hero__kicker)').addClass('cb-ui-split__description');
      overlay.find('.home-hero__cta').addClass('cb-ui-split__button');
      return;
    }
    let panel=slide.find('.home-hero__split');
    if(!panel.length){
      slide.removeClass('home-hero__split home-hero__split--seasonal').wrapInner('<div></div>');
      panel=slide.children().first();
    }
    panel.removeClass('home-hero__split home-hero__edition').addClass('cb-ui-split cb-ui-split--viewport').attr({'data-cb-slide-layout':'split','data-cb-ui-variant':'slide'});
    panel.find('picture').removeClass('home-hero__media').addClass('ny-hero-media');
    panel.find('.home-hero__copy').removeClass('home-hero__copy home-hero__copy--gift').addClass('ny-hero-copy').wrapInner('<div></div>');
    panel.find('.home-hero__kicker').removeClass('home-hero__kicker').addClass('ny-kicker');
    panel.find('p:not(.ny-kicker)').addClass('ny-intro');
    panel.find('.home-hero__actions').removeClass('home-hero__actions').addClass('ny-actions');
    panel.find('.home-hero__button').each((j,n)=>$(n).removeClass('home-hero__button home-hero__button--red').addClass('cb-ui-split__button cb-ui-buttons__button cb-ui-buttons__button--'+(j?'bronze':'dark')));
  });
  root.find('.home-hero__progress').attr('style','--home-hero-count:'+slides.length);
}
function snapshot($){
  const values=$('a,picture img,picture source').map((i,n)=>JSON.stringify(['href','src','srcset','data-home-hero-src','data-home-hero-srcset','alt'].map(k=>$(n).attr(k)))).get();
  $('script,style').remove();
  return [values,$.root().text().replace(/\s+/g,' ').trim()];
}
function update($){
  const certificate=$('.cb-collection-certificate');
  certificate.addClass('cb-ui-split').attr('data-cb-ui-block','split');
  certificate.find('h2').addClass('cb-ui-split__title');
  certificate.find('p').addClass('cb-ui-split__description');
  certificate.find('.cb-collection-button').addClass('cb-ui-split__button');
  if(!$('.cb-ui-split--overlay').length)embedLargeButtons($,'split');
  applyPageLayouts($);
  $('.cb-service-team:not([data-cb-ui-block]),.cb-seo:not([data-cb-ui-block])').each((i,n)=>{
    const group=$(n),id=group.hasClass('cb-service-team')?'split':'editorial';
    group.addClass('cb-ui-'+id).attr('data-cb-ui-block',id);
    group.find('h2').addClass('cb-ui-'+id+'__title');
    group.find('p').addClass('cb-ui-'+id+'__description');
  });
}
await buildUiStylesheet();
const out='output/pages-ui';
await fs.mkdir(out,{recursive:true});
for(const p of await json('data/pages.json'))for(const slot of p.slots){
  const raw=await read('pages/'+p.id+'/'+slot+'.html');
  const $=load(raw,{sourceCodeLocationInfo:true},false);
  const patches=[];let template;
  const selector='.cb-ui-banner-slider,.cb-ui-split,.cb-ui-steps,.cb-banner-type-4-wrap,.cb-collection-hero,.cb-service-team,.cb-seo,.cb-collection-certificate';
  $(selector).each((i,n)=>{
    if($(n).parents(selector).length)return;
    const {startOffset,endOffset}=n.sourceCodeLocation;
    const original=raw.slice(startOffset,endOffset),doc=load(original,{},false),before=doc.html();
    let end=endOffset,extra='';
    if($(n).is('.cb-ui-banner-slider')){
      if($(n).hasClass('cb-slider')||p.id!=='home')return;
      slider(doc,doc('.cb-ui-banner-slider').first());
      const script=$(n).next('script');
      assert.ok(script.is('[data-cb-ui-script="banner-slider"]')||script.attr('src')?.includes('widget-js-ab01034e42cf7ae000ab727954d010cd'));
      end=script[0].sourceCodeLocation.endOffset;
      extra='<script data-cb-ui-script="banner-slider">\n'+runtime+'\n</script>';
      template=doc.html();
    }else update(doc);
    if(before!==doc.html()||extra)patches.push([startOffset,end,doc.html()+extra]);
  });
  let html=raw;
  for(const [a,b,replacement] of patches.reverse())html=html.slice(0,a)+replacement+html.slice(b);
  if(html===raw)continue;
  assert.deepEqual(snapshot(load(html,{},false)),snapshot(load(raw,{},false)),p.id);
  if(template)await fs.writeFile('ui-blocks/banner-slider/home-01.html',template);
  const kind=p.type==='category'?'categories':'pages';
  await saveResource(kind,p.id,slot,html);
  console.log(p.id,slot,patches.length);
  await fs.writeFile(out+'/'+p.id+'-'+slot+'.html',await exportCode(html));
}

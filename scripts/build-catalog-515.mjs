import fs from 'node:fs/promises';
import {load} from 'cheerio';
import {read,json,widgetInsertion} from '../lib/project.mjs';
import {catalogAsset,clean} from '../lib/recommendations.mjs';

const $=load(await read('imports/test-widget/515-desktop.html'));
const root=$('.site-widget-instance-515');
if(root.length!==1 || !root.find('.catalog-rows').length) throw Error('Нет каталога 515');
// The later snapshot supplies just the optional heading. Keep the original selection.
const example=load(await read('imports/test-widget/515-heading.html'));
root.find('.gallery-widget-title').text(clean(example('.site-widget-instance-515 .gallery-widget-title').text().trim()));
const dictionary=(await json('data/widgets.json')).find(w=>w.id==='local-product-card-data');
root.find('style').remove();
root.find('script').each((_,el)=>{
  $(el).attr('data-cb-script-type',$(el).attr('type')||'').attr('type','application/x-cb-disabled');
});
root.find('*:not(script,style,pre,code)').contents().each((_,node)=>{
  if(node.type==='text') node.data=clean(node.data).trim();
});
root.find('.price').before(' ');
root.find('.catalog-link').each((_,el)=>$(el).text(clean($(el).text())));
const parts=[widgetInsertion(dictionary),$.html(root),
  '<style data-cb-widget-reset>.site-widget-instance-515 *, .site-widget-instance-515 *::before, .site-widget-instance-515 *::after{all:revert;box-sizing:border-box}</style>',
  '<script type="application/json" data-cb-widget-settings data-disable-scripts="true">{}</script>'];
await fs.mkdir('output/widgets/catalog-515',{recursive:true});
for(const ext of ['css','js']){
  const asset=await catalogAsset(ext);
  await fs.writeFile('output/widgets/catalog-515/widget.'+ext,asset);
  const tag=ext==='css'?'style':'script';
  parts.push('<'+tag+' data-cb-widget-'+ext+'>'+asset+'</'+tag+'>');
}
await fs.mkdir('widgets/local-catalog-515',{recursive:true});
await fs.writeFile('widgets/local-catalog-515/source.html',parts.join('\n'));

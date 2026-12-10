import { load } from 'cheerio';

// The editor marks a copy of the selected section; source files are never changed here.
export function extractWidgetSection(content, marker) {
  if(typeof content!=='string'||Buffer.byteLength(content)>2_000_000||!/^[a-f0-9-]{36}$/.test(marker||''))throw new Error('Invalid section');
  const $=load(content,{},false), selected=$(`[data-cb-extract="${marker}"]`);
  if(selected.length!==1||selected.is('style,script,link'))throw new Error('Select one content section');
  selected.removeAttr('data-cb-extract');
  const ids=new Set(selected.find('[data-cb-ui-block]').addBack('[data-cb-ui-block]').map((i,e)=>$(e).attr('data-cb-ui-block')).get());
  const standalone=selected.is('[data-cb-ui-block]');
  const dependencies=$('style,link[rel="stylesheet"],script').filter((i,e)=>{
    if(selected.is(e)||selected.find(e).length)return false;
    const node=$(e),type=node.attr('data-cb-ui-style')||node.attr('data-cb-ui-script');
    if(type)return ids.has(type);
    if(node.closest('[data-cb-ui-block]').length)return false;
    if(standalone)return node.is('style[data-cb-editor-style]')&&selected.closest(`[data-cb-style-scope="${node.attr('data-cb-editor-style')}"]`).length>0;
    return true;
  });
  let html=$.html(selected);
  // Imported sections may use selectors beginning with a page wrapper. Preserve
  // that ancestor chain without copying siblings, catalog markup or other sections.
  if(!standalone){
    for(const ancestor of selected.parents().toArray()){
      if(['html','head','body'].includes(ancestor.tagName))continue;
      const wrapper=$(ancestor).clone().empty().removeAttr('data-cb-extract');
      wrapper.html(html);html=$.html(wrapper);
    }
  }
  const styles=dependencies.filter('style,link').map((i,e)=>$.html(e)).get().join('\n');
  const scripts=dependencies.filter('script').map((i,e)=>$.html(e)).get().join('\n');
  return [styles,html,scripts].filter(Boolean).join('\n');
}

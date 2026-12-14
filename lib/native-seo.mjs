export function nativeSeo(html){
  return html
    .replace(/<script\b[^>]*>\s*\(\(\) => \{\s*const seo = document\.getElementById\("ny-seo-content"\)[\s\S]*?<\/script>/g, '')
    .replace(/(<div class=")([^"]*\bcb-seo\b[^"]*)("[^>]*>)(\s*<div class="cb-seo-wrap\b[\s\S]*?)<(label|button)\b[^>]*class="cb-seo-buttton-spoiler\b[^"]*"[^>]*>[\s\S]*?<\/\5>/g,
      (_, start, classes, end, content) => {
        const copy = content
          .replace(/class="cb-seo-wrap[^"]*"[^>]*>/, 'class="cb-ui-seo__copy">')
          .replace(/class="cb-seo-column[^"]*"/g, 'class="cb-ui-seo__column"');
        const layout = classes.split(/\s+/).filter(name => name !== 'cb-seo');
        return start + [...layout, 'cb-ui-seo'].join(' ') + end + copy +
          '<details class="cb-ui-seo__toggle"><summary class="cb-ui-seo__summary"><span class="cb-ui-seo__more">Читать далее</span><span class="cb-ui-seo__less">Скрыть</span></summary></details>';
      });
}

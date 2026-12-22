import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from 'cheerio';
import {read,previewPage} from '../lib/project.mjs';

test('Idea catalogs share collection controls and keep the story series from each layout', async () => {
  const series = {arhiv:'kids', pregnancy:'pregnancy', kids:'kids', family:'family',
    forher:'family', love:'family', travel:'travel', svadba:'svadba'};
  const storyFiles = {
    kids: ["68974706969f355adaaa0a7.72677581.jpg","76130786969f355ae50dd31.31610645.jpg","168235188169f355ae9d9b29.52810130.jpg","106551875669f355af9ba012.95608108.jpg"],
    pregnancy: ["134826372369f9f5f7805c28.55633336.jpg","190368824369f9f5f7f11965.55306621.jpg","131575472569f9f5f85837e1.19327170.jpg","136356924769f9f5f8b9e1e9.78566400.jpg"],
    family: ["110988665969f1e7680d93f3.15855149.jpg","208388643069f1e76939efa3.59375233.jpg","174311326969f1e7685bcf00.28415736.jpg","145567987469f1e768c43274.38838801.jpg"],
    travel: ["72426179169f1ac74064db2.54150721.jpg","1037552569f1ac757933a3.64496731.jpg","202426305969f1ac74bd1fa4.71800310.jpg","133101667869f1ac7522c619.70996370.jpg"],
    svadba: ["56149050669d38ba79c1b22.39125597.jpg","108485329969d38ba5d790a1.49715698.jpg","106999965069d38ba811cd89.19214401.jpg","104601927769d38ba68114a2.82358181.jpg"],
  };
  for (const [id, group] of Object.entries(series)) {
    const top = load(await read(`pages/${id}/top.html`));
    const bottom = load(await read(`pages/${id}/bottom.html`));
    assert.equal(top('[data-cb-native-catalog] template[data-controls]').length, 1, id);
    assert.equal(top('[data-cb-promo-library] [data-hash="8ccb059cea5c8cc05bfd995c35df6202"]').length, 1, id);
    assert.equal(JSON.parse(top('#cb-status-product-data').text()).promoOrder.length, 3, id);
    assert.equal(top('[data-idea-topics]').length, 0, id);
    assert.equal(top('[data-cb-native-catalog][data-cb-collection-grid]').length, 1, id);
    assert.equal(top('[data-hash="305309b97aca9ff1f3e3441b5732e555"]').length, 1, id);
    assert.equal(top('link[href*="cb-ideas.css"]').length, 0, id);
    assert.equal(top('[data-hash="b9b4131d0a790d55c6acc4c7cbb72fdb"]').length, 1, id);
    const stories = bottom('.cb-idea-stories');
    assert.equal(stories.find('h2 em').text(), 'Истории', id);
    assert.equal(stories.next().hasClass('widget-container'), true, id);
    const cdn = 'https://static0.wow2print.com/storage/1619/content/image/';
    assert.equal(top('img').filter((_, img) => img.attribs.src?.startsWith(cdn)).length, 5, id);
    assert.deepEqual(stories.find('img').map((_, img) => img.attribs.src).get(),
      id === 'arhiv' ? [cdn + '18457684146b2927f5eb5f89.79805432.webp',
          cdn + '15993656526b2927f63be867.20183819.webp',
          cdn + '4350431916b2927f66b3392.25034616.webp',
          cdn + '18322469896b2927f68fc988.50272704.webp']
        : storyFiles[group].map(name => cdn + name), id);
  }
});

test('Idea exports keep the common FAQ reference and expand only the topic FAQ', async () => {
  const widgets = new Set();
  const hash = 'ab42557d46dc5ea8d3dac13b03263702';
  const common = load(await read('output/categories/widgets/common-faq.html'));
  assert.equal(common('.cb-faq details > summary').length, 6);
  assert.match(common('style[data-cb-widget-css]').text(), /header p::before,.cb-faq header p::after/);
  for (const id of ['travel','arhiv','kids','family','svadba','pregnancy','love','forher']) {
    const path = id + '/bottom.html';
    const page = load(await read('pages/' + path));
    const widget = page('.cb-ui-seo').prev('.cb-idea-faq');
    assert.equal(widget.prev().attr('data-hash'), '45dab27caaf890a50aff3628dda1a911', id);
    assert.equal(widget.find('[data-hash]').attr('data-hash'), hash, id);
    const topic = widget.find('[data-local-widget]').attr('data-local-widget');
    assert.ok(topic && !widgets.has(topic), id);
    widgets.add(topic);
    const html = await read('output/categories/' + path);
    assert.equal(html, await read('output/ideas/' + path));
    const faq = load(html)('.cb-idea-faq');
    assert.equal(faq.length, 1, id);
    assert.equal(faq.find('style[data-cb-widget-css]').length, 1, id);
    assert.equal(faq.find('details[open]').length, 0, id);
    assert.equal(faq.find('.cb-faq').length, 1, id);
    assert.equal(faq.find('[data-hash="'+hash+'"]').text(), 'Общий FAQ', id);
    assert.equal(faq.find('.cb-faq').last().find('details > summary').length, id === 'forher' ? 13 : 5, id);
    assert.doesNotMatch(faq.text(), /ФФФ|[?]{3}/);
    assert.equal(faq.next().hasClass('cb-ui-seo'), true, id);
    if (id === 'forher') assert.equal(faq.find('a[href^="mailto:"], a[href^="tel:"], a[href="/fotokniga-za-vas"]').length, 4);
  }
});

test('Idea heroes keep separate paragraphs, list items and explicit colors in both exports', async () => {
  for (const id of ['family','arhiv','pregnancy','kids','forher','svadba','travel','love']) {
    const path = id + '/top.html';
    const exported = await read('output/categories/' + path);
    assert.equal(exported, await read('output/ideas/' + path));
    for (const html of [await read('pages/' + path), exported]) {
      const hero = load(html)('.cb-idea-hero .cb-ui-hero--gray.cb-ui-bg--light');
      assert.equal(hero.find('.cb-ui-hero__kicker.cb-ui-text--bronze').length, 1, id);
      assert.equal(hero.find('.cb-ui-hero__button.cb-ui-bg--bronze-fill.cb-ui-text--white').length, 2, id);
      assert.equal(hero.find('ul > li').length, id === 'arhiv' ? 3 : ['family','pregnancy'].includes(id) ? 4 : 0, id);
      assert.equal(hero.find('p.cb-idea-summary + .cb-ui-hero__actions').length, id === 'travel' ? 1 : 0, id);
      if(id==='travel') assert.match(hero.text(), /тысячи фото/);
      assert.equal(hero.find('.cb-ui-hero__description br').length, 0, id);
    }
  }
});

test('Archive uses the collection grid with the original CMS products', async () => {
  const selector = 'body:has(.cb-collection-hero,[data-cb-collection-grid]) .widget-products .widget-products__items';
  const css = await read('public/css/cb-collections.css');
  assert.equal(css, await read('output/categories/css/cb-collections.css'));
  for (const columns of [4,3,2]) {
    assert.ok(css.includes(selector + '{grid-template-columns:repeat(' + columns) ||
      css.includes(selector + '{display:grid;grid-template-columns:repeat(' + columns));
  }
  for (const base of ['pages','output/categories','output/ideas']) {
    const top = load(await read(base + '/arhiv/top.html'));
    assert.equal(top('[data-cb-native-catalog][data-cb-collection-grid]:not([data-idea-topics])').length, 1);
    assert.equal(top('.widget-products__items').length, 0);
  }
});

test('Travel preserves the imported CMS grid between slots and exports only controls and promotions', async () => {
  const raw = load(await read('pages/travel/import-puteshestviya.html'));
  const preview = load(await previewPage('categories','travel'));
  const paths = $ => $('.bg-content-site .category-block a.category-title').map((_,a) =>
    new URL(a.attribs.href,'https://couturebook.ru').pathname).get();
  assert.equal(paths(raw).length,20);
  assert.deepEqual(paths(preview).sort(),paths(raw).sort());
  assert.equal(preview('.bg-content-site').length,1);
  assert.equal(preview('.bg-content-site').prevAll('.content-html-source').length,1);
  assert.equal(preview('.bg-content-site').nextAll('.content-html-source').length,1);
  for (const root of ['pages','output/categories','output/ideas']) {
    const top = load(await read(root+'/travel/top.html'));
    assert.equal(top('[data-cb-native-catalog][data-cb-collection-grid]').length,1);
    assert.equal(top('.bg-content-site,.category-block,[data-idea-topics]').length,0);
    assert.equal(top('[data-cb-promo-options][hidden] [data-catalog-promo]').length,5);
    assert.deepEqual(JSON.parse(top('#cb-status-product-data').text()).promoOrder,['service','gift','new-year']);
  }
});

test('Idea shells keep the collection CMS layout and both editable slots', async () => {
  for (const id of ['arhiv','travel','svadba','family','kids','pregnancy','love','forher']) {
    const $ = load(await read(`pages/${id}/shell.html`));
    const slots = $('.main > .container.content-html-source');
    assert.equal(slots.length, 2, id);
    assert.equal(slots.first().children().first().html().trim(), '<!-- CB:TOP -->', id);
    assert.equal(slots.last().children().first().html().trim(), '<!-- CB:BOTTOM -->', id);
    const middle = slots.first().nextUntil(slots.last());
    assert.equal(middle.filter('.heading-line').length, 1, id);
    assert.equal(middle.filter('.bg-content-site').find('.widget-products__items').length, 1, id);
    assert.equal($('.cb-idea-list,.page-full-container').length, 0, id);
    if (id === 'svadba') assert.ok($('.bg-content-site .category-block').length > 0);
  }
});

test('Archive preserves CMS order and separates the family tabs from the catalog', async () => {
  const raw = load(await read('pages/arhiv/import-arhiv.html'));
  const preview = load(await previewPage('categories','arhiv'));
  const urls = $ => $('.bg-content-site a.category-title').map((_,a) =>
    new URL(a.attribs.href,'https://couturebook.ru').href).get();
  const expected = urls(raw);
  assert.equal(expected.length,14);
  assert.deepEqual(urls(preview),expected);
  for (const root of ['pages','output/categories','output/ideas']) {
    const top = load(await read(root+'/arhiv/top.html'));
    const bottom = load(await read(root+'/arhiv/bottom.html'));
    const list = JSON.parse(top('[data-cb-idea-schema]').text())['@graph'].find(item => item['@type'] === 'ItemList');
    assert.deepEqual(list.itemListElement.map(entry => entry.item.url),expected);
    assert.equal(top('.cb-collection-gallery figcaption strong').length,4);
    assert.equal(bottom('.cb-idea-tabs [data-hash="ec9a4dfa1419bfe14a2fabe8d161e0df"]').length,1);
  }
});

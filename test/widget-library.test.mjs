import test from 'node:test';
import assert from 'node:assert/strict';
import {availableWidgets,widgetReference} from '../public/widget-library.js';
import {json,widgetInsertion,widgetTitle,exportCode,updateWidgetReferences} from '../lib/project.mjs';
import {load} from 'cheerio';

test('setting, replacing and clearing a hash keeps all matching references linked',async()=>{
  const [first,second]=(await json('data/widgets.json')).filter(w=>w.hash);
  const widget={id:'local-test',title:'Тест',hash:null};
  const local=widgetInsertion(widget);
  const untouched=`<!--${local}--><script>const text='${local}'</script><div class="widget-container" data-local-widget="other">Тест</div>`;
  const original=untouched+local+local;
  const assigned=updateWidgetReferences(original,{...widget,hash:first.hash},null);
  assert.equal(assigned,untouched+widgetInsertion({...widget,hash:first.hash}).repeat(2));
  const changed={...widget,hash:second.hash,cmsLabel:'A & B'};
  const replaced=updateWidgetReferences(assigned,changed,first.hash);
  assert.equal(replaced,untouched+widgetInsertion(changed).repeat(2));
  assert.equal(updateWidgetReferences(replaced,widget,second.hash),original);
});

test('widget library excludes self and all parents without hiding unrelated entries',()=>{
  const widgets=[
    {id:'child',usedOn:[{kind:'widgets',id:'parent'}]},
    {id:'parent',usedOn:[{kind:'widgets',id:'root'}]},
    {id:'root'}, {id:'other'}
  ];
  assert.deepEqual(availableWidgets(widgets,'child').map(w=>w.id),['other']);
  assert.deepEqual(availableWidgets(widgets,null), widgets);
});

test('widget references keep real hashes and use local IDs when the hash is unknown',async()=>{
  const doc={createElement:tag=>({tag,dataset:{}})};
  const widgets=await json('data/widgets.json');
  for(const widget of widgets){
    const node=widgetReference(doc,widget);
    assert.equal(node.tag,'div');
    assert.equal(node.className,'widget-container');
    assert.equal(node.textContent,(widget.cmsLabel || widget.title).replaceAll("\u00a0"," "));
    assert.deepEqual(node.dataset,widget.hash?{hash:widget.hash}:{localWidget:widget.id});
  }
});

test('widget names remain text and older CMS references use the current name on export',async()=>{
  const widget=(await json('data/widgets.json')).find(w=>w.hash);
  assert.throws(()=>widgetTitle('  '));
  assert.throws(()=>widgetTitle('a'.repeat(151)));
  const title=widgetTitle('  Еще   для подарка <em> &  ');
  assert.equal(title,'Еще для подарка <em> &');
  const snippet=widgetInsertion({...widget,title});
  const $=load(snippet,{},false);
  assert.equal($('.widget-container').text(),title.replaceAll('\u00a0',' '));
  assert.equal($('em').length,0);
  assert.equal($('.widget-container').attr('data-hash'),widget.hash);
  const old=widgetInsertion({...widget,title:''});
  const exported=load(await exportCode(old+snippet),{},false);
  assert.deepEqual(exported('.widget-container').map((_,el)=>exported(el).text()).get(),[widget.title,widget.title].map(t=>t.replaceAll('\u00a0',' ')));
});

test('CMS labels use ordinary spaces without changing surrounding copy',async()=>{
  const html='<p>С&nbsp;нами</p><div class="widget-container" data-hash="unknown">С&nbsp;нами до&#160;конца</div>';
  const result=await exportCode(html);
  assert.match(result,/>С нами до конца<\/div>/);
  assert.ok(result.includes('С&nbsp;нами'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {availableWidgets,widgetReference} from '../public/widget-library.js';
import {json,widgetInsertion,widgetTitle,exportCode} from '../lib/project.mjs';
import {load} from 'cheerio';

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
    assert.equal(node.textContent,widget.title);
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
  assert.equal($('.widget-container').text(),title);
  assert.equal($('em').length,0);
  assert.equal($('.widget-container').attr('data-hash'),widget.hash);
  const old=widgetInsertion({...widget,title:''});
  const exported=load(await exportCode(old+snippet),{},false);
  assert.deepEqual(exported('.widget-container').map((_,el)=>exported(el).text()).get(),[widget.title,widget.title]);
});

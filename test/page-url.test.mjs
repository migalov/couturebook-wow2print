import test from 'node:test';
import assert from 'node:assert/strict';
import { pageUrl } from '../lib/page-creation.mjs';

const pages = [{id:'home',url:'/'},{id:'travel',url:'/ideas/travel'},{id:'status-collection'}];

test('page URLs accept nested paths and site links independently of the local ID', () => {
  assert.equal(pageUrl(' about_project/team/ ',pages), '/about_project/team');
  assert.equal(pageUrl('https://couturebook.ru/blog/my-post',pages), '/blog/my-post');
  assert.equal(pageUrl('/ideas/travel',pages,'travel'), '/ideas/travel');
  assert.equal(pageUrl('/',pages,'home'), '/');
});

test('page URLs reject occupied paths, system routes and invalid addresses', () => {
  for(const path of ['/ideas/travel/','/status-collection','/','/admin','/blog','/api/health',
    '/widget/id','/produkciya/book','/preview-forms/photobook','//example.org','https://other.ru/test',
    '/one/../two','/one//two','/a?b','/a#b','',null]){
    assert.throws(()=>pageUrl(path,pages),String(path));
  }
});

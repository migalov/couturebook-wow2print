import test from 'node:test';
import assert from 'node:assert/strict';
import { indentHtml } from '../public/html-indent.js';

test('indent mixed blocks with tabs and keep inline runs together', () => {
  const input = '<div><span>01</span><h2>Title</h2><section><p>A <b>B</b> <i>C</i></p></section></div>';
  const expected = '<div>\n\t<span>01</span>\n\t<h2>Title</h2>\n\t<section>\n\t\t<p>A <b>B</b> <i>C</i></p>\n\t</section>\n</div>';
  assert.equal(indentHtml(input), expected);
  assert.equal(indentHtml(expected), expected);
});

test('preserve literal whitespace, code and nonbreaking spaces', () => {
  for (const fragment of ['<code><div><p>x</p></div></code>', '<pre>  a\n b</pre>',
    '<div style="white-space: pre-wrap"><div>  x</div>\n  <div>y</div></div>',
    '<script>let x = "<p></p>";</script>', '<style>p {\n  color: red;\n}</style>',
    '<span>a</span>\u00a0<span>b</span>']) {
    assert.ok(indentHtml('<main>' + fragment + '</main>').includes(fragment));
  }
});

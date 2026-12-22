// Only unwrap the known CMS spacers. An author's own div may also have margins.
export function categoryArea(root) {
  const child = root.children().first();
  const spacer = child.is('div') && Object.keys(child.attr()).length === 1 &&
    /^\s*(?:margin\s*:\s*15px\s+auto|margin-top\s*:\s*15px)\s*;?\s*$/i.test(child.attr('style') || '');
  return spacer && root.contents().toArray().every(n =>
    n === child[0] || n.type === 'comment' || (n.type === 'text' && !n.data.trim())
  ) ? child : root;
}

export function setCategoryMarker(root, slot) {
  if (!root.is('div.content-html-source')) throw Error('Expected category div.content-html-source');
  if (!root.hasClass('container')) root.attr('class', 'container ' + root.attr('class'));
  root.html(`<div style="margin: 15px auto"><!-- CB:${slot.toUpperCase()} --></div>`);
}

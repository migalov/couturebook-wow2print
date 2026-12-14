const block = /^(address|article|aside|blockquote|div|dl|dt|dd|fieldset|figure|figcaption|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|section|table|tbody|td|tfoot|th|thead|tr|ul)$/i;
const voidTag = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;

export function indentHtml(source) {
  const tokens = /<!--[^]*?-->|<(script|style|pre|textarea|svg|math|template|select)\b(?:[^>"']|"[^"]*"|'[^']*')*>[^]*?<\/\1\s*>|<\/?[a-z][\w:-]*(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+|</gi;
  const stack = [];
  let result = '';
  let previousBlock = false;
  let gap = '';
  for (const [token, protectedTag] of source.matchAll(tokens)) {
    if (/^\s+$/.test(token)) {
      gap += token;
      continue;
    }
    const tag = /^<(\/?)([a-z][\w:-]*)/i.exec(token);
    const name = tag?.[2].toLowerCase();
    const closing = tag?.[1] === '/';
    const isBlock = block.test(name || '') || /^(script|style|pre)$/.test(protectedTag || '');
    const parent = closing ? stack.lastIndexOf(name) : -1;
    if (parent >= 0) stack.length = parent;
    if (previousBlock && isBlock) result += '\n' + '\t'.repeat(stack.length);
    else result += gap;
    result += token;
    gap = '';
    previousBlock = isBlock;
    if (isBlock && !protectedTag && !closing && !voidTag.test(name)) stack.push(name);
  }
  return result + gap;
}

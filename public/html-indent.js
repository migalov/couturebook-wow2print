const block = /^(address|article|aside|blockquote|div|dl|dt|dd|fieldset|figure|figcaption|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|section|table|tbody|td|tfoot|th|thead|tr|ul)$/i;
const voidTag = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/i;

export function indentHtml(source) {
  const tokens = /<!--[^]*?-->|<(script|style|pre|code|textarea|svg|math|template|select)\b(?:[^>"']|"[^"]*"|'[^']*')*>[^]*?<\/\1\s*>|<\/?[a-z][\w:-]*(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+|</gi;
  const stack = [];
  const parts = [];
  let gap = '';
  for (const [token, protectedTag] of source.matchAll(tokens)) {
    if (/^[ \r\n\t\f]+$/.test(token)) {
      gap += token;
      continue;
    }
    const tag = /^<(\/?)([a-z][\w:-]*)/i.exec(token);
    const name = tag?.[2].toLowerCase();
    const closing = tag?.[1] === '/';
    const isBlock = block.test(name || '') || /^(script|style|pre|link|meta)$/.test(name || '');
    const rawGap = stack.at(-1)?.preserve;
    const opening = closing && stack.at(-1)?.name === name ? stack.pop() : null;
    const part = { name, token, gap, rawGap, depth: stack.length, before: false, after: false };
    part.preserve = opening?.preserve || stack.at(-1)?.preserve ||
      /\bstyle\s*=\s*["'][^"']*white-space\s*:\s*(?:pre(?:-wrap)?|break-spaces)\b/i.test(token);
    gap = '';
    // Keep inline runs intact, including spaces between adjacent links.
    if (opening) {
      part.before = opening.after;
      part.after = isBlock;
    } else if (isBlock && !stack.at(-1)?.preserve) {
      part.before = true;
      if (stack.length) stack.at(-1).after = true;
      part.after = !!protectedTag || voidTag.test(name);
    }
    if (name && !protectedTag && !closing && !voidTag.test(name)) stack.push(part);
    parts.push(part);
  }
  return parts.map((part, i) => {
    if (part.rawGap) return part.gap + part.token;
    const newline = part.before || parts[i - 1]?.after || /[\r\n]/.test(part.gap);
    const prefix = newline ? (i ? '\n' + '\t'.repeat(part.depth) : '') : part.gap;
    return prefix + part.token;
  }).join('') + (/[\r\n]/.test(gap) ? '\n' : gap);
}

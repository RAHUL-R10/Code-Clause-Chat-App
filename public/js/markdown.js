// A small, safe Markdown formatter for chat messages.
// It builds DOM nodes directly (textContent only), so message text can never inject HTML.
//
// Supports: ```code blocks```, `inline code`, **bold**, *italic* / _italic_, ~~strike~~,
// http(s) links and @mentions.

const INLINE_RULES = [
  { name: 'code', re: /`([^`\n]+)`/ },
  { name: 'bold', re: /\*\*([^*\n]+?)\*\*/ },
  { name: 'strike', re: /~~([^~\n]+?)~~/ },
  { name: 'italic', re: /(?<![\w*])\*([^*\n]+?)\*(?![\w*])/ },
  { name: 'italic', re: /(?<![\w])_([^_\n]+?)_(?![\w])/ },
  { name: 'link', re: /https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/ },
  { name: 'mention', re: /@[\w.-]+/ }
];

// Return an array of nodes for one line-ish chunk of text (no code blocks inside)
function renderInline(text) {
  const nodes = [];
  let rest = text;

  while (rest) {
    // Find the rule that matches earliest in the remaining text
    let best = null;
    for (const rule of INLINE_RULES) {
      const match = rule.re.exec(rest);
      if (match && (!best || match.index < best.match.index)) best = { rule, match };
    }

    if (!best) {
      nodes.push(document.createTextNode(rest));
      break;
    }

    const { rule, match } = best;
    if (match.index > 0) nodes.push(document.createTextNode(rest.slice(0, match.index)));

    switch (rule.name) {
      case 'code':
        nodes.push(el('code', 'md-code', match[1]));
        break;
      case 'bold':
      case 'strike':
      case 'italic': {
        const tag = { bold: 'strong', strike: 's', italic: 'em' }[rule.name];
        const node = el(tag, `md-${rule.name}`);
        node.append(...renderInline(match[1]));
        nodes.push(node);
        break;
      }
      case 'link': {
        const a = el('a', 'md-link', match[0]);
        a.href = match[0];
        a.target = '_blank';
        a.rel = 'noopener noreferrer nofollow';
        nodes.push(a);
        break;
      }
      case 'mention':
        nodes.push(el('span', 'mention-tag', match[0]));
        break;
    }

    rest = rest.slice(match.index + match[0].length);
  }

  return nodes;
}

// Return an array of nodes for a whole message
function renderMarkdown(text) {
  const nodes = [];
  // Split out fenced code blocks: ```lang\ncode```
  const parts = text.split(/```([\s\S]*?)```/);

  parts.forEach((part, i) => {
    if (i % 2 === 0) {
      if (part) nodes.push(...renderInline(part));
      return;
    }

    // Code block: optional language on the first line
    let lang = '';
    let code = part;
    const firstLine = part.match(/^([\w+#.-]*)\n/);
    if (firstLine) {
      lang = firstLine[1];
      code = part.slice(firstLine[0].length);
    }
    const pre = el('pre', 'md-codeblock');
    if (lang) pre.dataset.lang = lang;
    pre.appendChild(el('code', null, code.replace(/\n$/, '')));
    nodes.push(pre);
  });

  return nodes;
}

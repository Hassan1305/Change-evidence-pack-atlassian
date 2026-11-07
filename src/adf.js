// Flattens an Atlassian Document Format body to plain text for timelines, checks and the PDF.
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  const inner = (node.content || []).map(adfToText).join('');
  return node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem' ? inner + '\n' : inner;
}

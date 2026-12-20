// Flattens an Atlassian Document Format (ADF) body to plain text for timelines, checks and the PDF.
// ADF is the JSON tree Jira uses for rich text fields such as the description and the plan fields.
export function adfToText(node) {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  const inner = (node.content || []).map(adfToText).join('');
  return node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem' ? inner + '\n' : inner;
}

// True when a rich text field really contains something. A field that was filled in and then
// cleared can come back as an ADF document with one empty paragraph, which is "truthy" in
// JavaScript but is still an empty field to an auditor. Every place that says "recorded" or
// "not recorded" uses this one function so the panel, the PDF, the agent and the checks agree.
export function hasText(doc) {
  return adfToText(doc).trim().length > 0;
}

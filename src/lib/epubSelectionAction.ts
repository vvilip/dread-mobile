export type SelectionAction = { action: 'copy' | 'quote'; cfi: string; text: string };

export const EPUB_TAKE_SELECTION = `function takeSelection(rendition) {
  var all = rendition.getContents();
  for (var i = 0; i < all.length; i++) {
    var selection = all[i].window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) continue;
    var taken = { cfi: all[i].cfiFromRange(selection.getRangeAt(0)), text: selection.toString() };
    selection.removeAllRanges();
    return taken;
  }
  return null;
}`;

export function takeSelectionScript(action: SelectionAction['action']): string {
  return `(function(){
  ${EPUB_TAKE_SELECTION}
  var taken = takeSelection(rendition);
  if (!taken) return;
  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'dreadSelectionAction', action: '${action}', cfi: taken.cfi, text: taken.text }));
})(); true;`;
}

export function selectionAction(message: Record<string, unknown>): SelectionAction | null {
  if (message.type !== 'dreadSelectionAction') return null;
  const { action, cfi, text } = message;
  if (action !== 'copy' && action !== 'quote') return null;
  if (typeof cfi !== 'string' || typeof text !== 'string' || !text.trim()) return null;
  return { action, cfi, text };
}

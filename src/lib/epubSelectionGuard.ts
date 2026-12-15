export const EPUB_SELECTION_GUARD = `function installSelectionGuard(doc, inside) {
  var good = null;
  doc.addEventListener('selectionchange', function () {
    var selection = doc.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      good = null;
      return;
    }
    var rects = selection.getRangeAt(0).getClientRects();
    var fits = true;
    for (var i = 0; i < rects.length; i++) {
      if (rects[i].width > 0 && !inside(rects[i])) fits = false;
    }
    if (fits) {
      good = [selection.anchorNode, selection.anchorOffset, selection.focusNode, selection.focusOffset];
    } else if (good) {
      selection.setBaseAndExtent(good[0], good[1], good[2], good[3]);
    }
  });
}`;

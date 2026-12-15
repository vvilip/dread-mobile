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

export const EPUB_PAGE_SNAP = `function snapTarget(left, pageLeft, delta) {
  if (!delta) return null;
  var offset = Math.abs(left - pageLeft) % delta;
  if (offset < 2 || delta - offset < 2) return null;
  return pageLeft;
}
function installPageSnap(rendition) {
  var manager = rendition.manager;
  var container = manager && manager.container;
  if (!container) return;
  var pageLeft = container.scrollLeft;
  var resizing = false;
  rendition.on('resized', function () {
    resizing = true;
  });
  rendition.on('relocated', function () {
    resizing = false;
    pageLeft = container.scrollLeft;
  });
  container.addEventListener('scroll', function () {
    if (resizing) return;
    var target = snapTarget(container.scrollLeft, pageLeft, manager.layout && manager.layout.delta);
    if (target !== null) container.scrollLeft = target;
  });
  window.addEventListener('scroll', function () {
    if (window.scrollX !== 0 || window.scrollY !== 0) window.scrollTo(0, 0);
  });
}`;

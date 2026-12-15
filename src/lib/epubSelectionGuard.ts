export const EPUB_SELECTION_GUARD = `function onVisiblePage(rendition, contents) {
  return function (node, offset) {
    var location = rendition.location;
    if (!location || !location.start || !location.end) return true;
    try {
      var first = contents.range(location.start.cfi);
      var last = contents.range(location.end.cfi);
      return first.comparePoint(node, offset) >= 0 && last.comparePoint(node, offset) <= 0;
    } catch (error) {
      return true;
    }
  };
}
function installSelectionGuard(doc, visible) {
  var good = null;
  doc.addEventListener('selectionchange', function () {
    var selection = doc.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      good = null;
      return;
    }
    var anchor = [selection.anchorNode, selection.anchorOffset];
    var focus = [selection.focusNode, selection.focusOffset];
    if (visible(anchor[0], anchor[1]) && visible(focus[0], focus[1])) {
      good = anchor.concat(focus);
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

export const EPUB_SCROLL_LOCK = `function lockScroll(container) {
  var left = container.scrollLeft;
  var overflow = container.style.overflow;
  var views = Array.prototype.slice.call(container.children);
  views.forEach(function (view) {
    view.style.transform = 'translateX(' + -left + 'px)';
  });
  container.style.overflow = 'clip';
  container.scrollLeft = 0;
  return function unlock() {
    views.forEach(function (view) {
      view.style.transform = '';
    });
    container.style.overflow = overflow;
    void container.offsetWidth;
    container.scrollLeft = left;
  };
}`;

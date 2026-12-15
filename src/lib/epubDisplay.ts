export const EPUB_EXACT_DISPLAY = `function exactPosition(contents) {
  var proto = Object.getPrototypeOf(contents);
  if (proto.__dreadExactPosition) return;
  proto.__dreadExactPosition = true;
  var locationOf = proto.locationOf;
  proto.locationOf = function (target, ignoreClass) {
    var position = locationOf.call(this, target, ignoreClass);
    if (typeof target !== 'string' || target.indexOf('epubcfi(') !== 0) return position;
    try {
      var range = this.range(target, ignoreClass);
      var node = range && range.startContainer;
      if (!node || node.nodeType !== 3) return position;
      var text = node.textContent || '';
      var at = range.startOffset;
      while (at < text.length && /\\s/.test(text.charAt(at))) at++;
      if (at === range.startOffset || at >= text.length) return position;
      var character = this.document.createRange();
      character.setStart(node, at);
      character.setEnd(node, at + 1);
      var rect = character.getClientRects()[0];
      return rect ? { left: rect.left, top: rect.top } : position;
    } catch (error) {
      return position;
    }
  };
}
function exactDisplay(rendition) {
  if (rendition.__dreadExactDisplay) return;
  rendition.__dreadExactDisplay = true;
  var display = rendition.display.bind(rendition);
  rendition.display = function (target) {
    var shown = display(target);
    if (typeof target !== 'string' || target.indexOf('epubcfi(') !== 0) return shown;
    return shown.then(function () {
      return display(target);
    });
  };
}`;

export function initialDisplayScript(cfi: string | undefined): string {
  return `(function(){
  ${EPUB_EXACT_DISPLAY}
  exactDisplay(rendition);
  rendition.getContents().forEach(exactPosition);
  rendition.hooks.content.register(exactPosition);
  var initial = ${JSON.stringify(cfi ?? null)};
  if (initial) rendition.display(initial);
})();`;
}

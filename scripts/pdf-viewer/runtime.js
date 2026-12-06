const MAX_PIXELS = 12000000;
const PAGE_THEMES = {
  light: {
    page: '#ffffff',
    filter: 'none',
    highlight: '#e4572e',
    highlightOpacity: '0.3',
    highlightBlend: 'multiply',
  },
  sepia: {
    page: '#f8f1e2',
    filter: 'sepia(0.28) brightness(0.98)',
    highlight: '#e4572e',
    highlightOpacity: '0.3',
    highlightBlend: 'multiply',
  },
  dark: {
    page: '#262422',
    filter: 'invert(0.88) hue-rotate(180deg) brightness(1.05)',
    highlight: '#ff7a50',
    highlightOpacity: '0.42',
    highlightBlend: 'screen',
  },
};
const HIT_SLOP = 4;

const config = window.__DREAD_PDF__ || {};
const scroller = document.getElementById('scroller');
const post = (message) => {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
};
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const round4 = (v) => Math.round(v * 10000) / 10000;

let pdf = null;
let total = 0;
let baseSize = { width: 612, height: 792 };
const sizes = [];
const slots = [];
let horizontal = true;
let state = { page: Math.max(1, config.page || 1), offset: clamp01(config.offset || 0) };
let reported = { page: 0, offset: -1 };
let renderQueue = Promise.resolve();
let suppressReport = false;
const textLayers = new Map();
let selectionLock = null;
let highlights = [];
let selectionTimer = null;
let postedSelection = null;

function applyTheme(background, mode) {
  const theme = PAGE_THEMES[mode] || PAGE_THEMES.light;
  document.documentElement.style.setProperty('--bg', background || '#f7f4ee');
  document.documentElement.style.setProperty('--page', theme.page);
  document.documentElement.style.setProperty('--filter', theme.filter);
  document.documentElement.style.setProperty('--highlight', theme.highlight);
  document.documentElement.style.setProperty('--highlight-opacity', theme.highlightOpacity);
  document.documentElement.style.setProperty('--highlight-blend', theme.highlightBlend);
}

function loadBytes(uri) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('GET', uri);
    request.responseType = 'arraybuffer';
    request.onload = () =>
      request.response && (request.status === 0 || request.status === 200)
        ? resolve(new Uint8Array(request.response))
        : reject(new Error('Could not read the PDF file'));
    request.onerror = () => reject(new Error('Could not read the PDF file'));
    request.send();
  });
}

function startWorker(source) {
  return new Promise((resolve) => {
    let worker;
    try {
      worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })), {
        type: 'module',
      });
    } catch {
      resolve(null);
      return;
    }
    const timer = setTimeout(() => finish(null), 3000);
    function finish(result) {
      clearTimeout(timer);
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      if (!result) worker.terminate();
      resolve(result);
    }
    function onMessage() {
      finish(worker);
    }
    function onError() {
      finish(null);
    }
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
  });
}

function startFakeWorker(source) {
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.type = 'module';
    script.textContent = `${source}\nwindow.dispatchEvent(new Event('dread-worker'));`;
    window.addEventListener('dread-worker', () => resolve(), { once: true });
    document.head.appendChild(script);
  });
}

function zoom() {
  return window.visualViewport ? window.visualViewport.scale : 1;
}

function sizeOf(index) {
  return sizes[index] || baseSize;
}

function createSlots() {
  for (let i = 0; i < total; i++) {
    const el = document.createElement('div');
    el.className = 'slot';
    const page = document.createElement('div');
    page.className = 'page';
    el.appendChild(page);
    scroller.appendChild(el);
    slots.push({
      index: i,
      el,
      page,
      scale: 1,
      canvas: null,
      text: null,
      marks: null,
      textScale: 0,
      pixelScale: 0,
      busy: false,
    });
  }
}

let laidOut = { width: 0, height: 0 };

function viewportSize() {
  return { width: window.innerWidth, height: window.innerHeight };
}

function layout() {
  laidOut = viewportSize();
  horizontal = window.innerWidth <= window.innerHeight;
  scroller.className = horizontal ? 'paged' : 'scroll';
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  for (const slot of slots) {
    const size = sizeOf(slot.index);
    slot.scale = fitScale(size, viewport, horizontal);
    slot.page.style.width = `${Math.floor(size.width * slot.scale)}px`;
    slot.page.style.height = `${Math.floor(size.height * slot.scale)}px`;
    slot.page.style.setProperty('--total-scale-factor', String(slot.scale));
  }
}

function boxes() {
  return slots.map((slot) => ({ top: slot.el.offsetTop, height: slot.page.offsetHeight }));
}

function currentPosition() {
  if (!horizontal) return positionInPages(boxes(), scroller.scrollTop);
  const page = Math.min(
    total,
    Math.max(1, Math.round(scroller.scrollLeft / window.innerWidth) + 1),
  );
  const vv = window.visualViewport;
  let zoomed = null;
  if (vv && vv.scale > 1.01) {
    const slot = slots[page - 1];
    zoomed = round4(
      clamp01((vv.offsetTop - slot.page.offsetTop) / Math.max(1, slot.page.offsetHeight)),
    );
  }
  return pagedPosition(state, page, zoomed);
}

function scrollToPosition(page, offset, smooth) {
  const target = Math.min(total, Math.max(1, page));
  const behavior = smooth ? 'smooth' : 'auto';
  if (horizontal) scroller.scrollTo({ left: (target - 1) * window.innerWidth, behavior });
  else scroller.scrollTo({ top: scrollTargetFor(boxes(), target, offset), behavior });
  state = { page: target, offset: clamp01(offset) };
}

function report(force) {
  if (suppressReport || total === 0) return;
  if (!layoutIsCurrent(laidOut, viewportSize())) return;
  const position = currentPosition();
  state = position;
  if (
    !force &&
    position.page === reported.page &&
    Math.abs(position.offset - reported.offset) < 0.0001
  )
    return;
  reported = position;
  post({ type: 'position', page: position.page, offset: position.offset, totalPages: total });
}

let reportTimer = null;
let frame = 0;
function onScroll() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    const correction = selectionScrollCorrection(
      horizontal ? selectionLock : null,
      scroller.scrollLeft,
      window.innerWidth,
    );
    if (correction !== null) {
      scroller.scrollTo({ left: correction, behavior: 'auto' });
      return;
    }
    const position = currentPosition();
    if (position.page !== reported.page) report(false);
    clearTimeout(reportTimer);
    reportTimer = setTimeout(() => report(false), 180);
    ensureRendered();
  });
}

function wantedRange() {
  const position = currentPosition();
  if (horizontal) return [position.page - 2, position.page];
  const top = scroller.scrollTop - window.innerHeight;
  const bottom = scroller.scrollTop + window.innerHeight * 2;
  let first = position.page - 1;
  let last = position.page - 1;
  while (first > 0 && slots[first - 1].el.offsetTop + slots[first - 1].page.offsetHeight > top)
    first--;
  while (last < total - 1 && slots[last + 1].el.offsetTop < bottom) last++;
  return [first, last];
}

function release(slot) {
  if (slot.canvas) {
    slot.canvas.width = 0;
    slot.canvas.height = 0;
    slot.canvas.remove();
    slot.canvas = null;
  }
  if (slot.text) {
    detachTextLayer(slot.text);
    slot.text = null;
  }
  removeHighlights(slot);
  slot.pixelScale = 0;
  slot.textScale = 0;
}

function ensureRendered() {
  const [first, last] = wantedRange();
  const order = [];
  const current = currentPosition().page - 1;
  for (let i = Math.max(0, first); i <= Math.min(total - 1, last); i++) order.push(i);
  order.sort((a, b) => Math.abs(a - current) - Math.abs(b - current));
  for (const slot of slots) {
    if (slot.canvas && (slot.index < first - 3 || slot.index > last + 3)) release(slot);
  }
  for (const index of order) queueRender(slots[index]);
}

function queueRender(slot) {
  renderQueue = renderQueue.then(() => renderSlot(slot)).catch(() => {});
}

async function renderSlot(slot) {
  const size = sizeOf(slot.index);
  const cssWidth = size.width * slot.scale;
  const cssHeight = size.height * slot.scale;
  const pixelScale = renderScale({
    dpr: window.devicePixelRatio || 1,
    zoom: zoom(),
    cssWidth,
    cssHeight,
    maxPixels: MAX_PIXELS,
  });
  const fresh =
    slot.canvas &&
    Math.abs(slot.pixelScale - slot.scale * pixelScale) / (slot.scale * pixelScale) < 0.15;
  if ((fresh && slot.textScale === slot.scale) || slot.busy) return;
  slot.busy = true;
  try {
    const page = await pdf.getPage(slot.index + 1);
    const natural = page.getViewport({ scale: 1 });
    if (!sizes[slot.index]) {
      sizes[slot.index] = { width: natural.width, height: natural.height };
      if (Math.abs(natural.width / natural.height - size.width / size.height) > 0.01) {
        relayout();
        return;
      }
    }
    if (!fresh) {
      const viewport = page.getViewport({ scale: slot.scale * pixelScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await page.render({ canvas, viewport }).promise;
      if (slot.canvas) {
        slot.canvas.width = 0;
        slot.canvas.remove();
      }
      slot.page.insertBefore(canvas, slot.page.firstChild);
      slot.canvas = canvas;
      slot.pixelScale = slot.scale * pixelScale;
    }
    if (slot.textScale !== slot.scale) {
      if (slot.text) detachTextLayer(slot.text);
      removeHighlights(slot);
      const text = document.createElement('div');
      text.className = 'textLayer';
      slot.page.appendChild(text);
      slot.text = text;
      slot.textScale = slot.scale;
      await new window.pdfjsLib.TextLayer({
        textContentSource: page.streamTextContent(),
        container: text,
        viewport: page.getViewport({ scale: slot.scale }),
      }).render();
      attachTextLayer(text);
      renderHighlights(slot);
    }
  } finally {
    slot.busy = false;
  }
}

function relayout() {
  const keep = state;
  suppressReport = true;
  layout();
  scrollToPosition(keep.page, keep.offset, false);
  requestAnimationFrame(() => {
    suppressReport = false;
    ensureRendered();
  });
}

function attachTextLayer(layer) {
  const end = document.createElement('div');
  end.className = 'endOfContent';
  layer.append(end);
  layer.addEventListener('pointerdown', () => layer.classList.add('selecting'));
  textLayers.set(layer, end);
}

function detachTextLayer(layer) {
  textLayers.delete(layer);
  layer.remove();
}

function resetTextLayer(end, layer) {
  layer.append(end);
  end.style.width = '';
  end.style.height = '';
  end.style.userSelect = '';
  layer.classList.remove('selecting');
}

function textNodesOf(layer) {
  const nodes = [];
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) nodes.push(node);
  return nodes;
}

function boundaryOffset(layer, total, container, offset) {
  const bounds = document.createRange();
  bounds.selectNodeContents(layer);
  const side = bounds.comparePoint(container, offset);
  if (side !== 0) return side < 0 ? 0 : total;
  bounds.setEnd(container, offset);
  return bounds.toString().length;
}

function layerText(layer, start, end) {
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let text = '';
  let position = 0;
  let node;
  while (position < end && (node = walker.nextNode())) {
    if (node.nodeType === Node.TEXT_NODE) {
      const from = Math.max(start, position);
      const to = Math.min(end, position + node.length);
      if (from < to) text += node.data.slice(from - position, to - position);
      position += node.length;
    } else if (node.nodeName === 'BR' && position > start) {
      text += '\n';
    }
  }
  return text;
}

function selectionAnchor() {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  for (const slot of slots) {
    const layer = slot.text;
    if (!layer || !textLayers.has(layer) || !range.intersectsNode(layer)) continue;
    const total = textNodesOf(layer).reduce((sum, node) => sum + node.length, 0);
    const span = clampPdfSpan(
      boundaryOffset(layer, total, range.startContainer, range.startOffset),
      boundaryOffset(layer, total, range.endContainer, range.endOffset),
      total,
    );
    if (!span) continue;
    const text = layerText(layer, span.start, span.end);
    if (!text.trim()) return null;
    return { page: slot.index + 1, start: span.start, end: span.end, text };
  }
  return null;
}

function reportSelection() {
  const found = selectionAnchor();
  const key = found ? formatPdfAnchor(found) : null;
  if (key === postedSelection) return;
  postedSelection = key;
  post(
    found
      ? {
          type: 'selection',
          page: found.page,
          start: found.start,
          end: found.end,
          text: found.text,
        }
      : { type: 'selectionCleared' },
  );
}

function scheduleSelectionReport() {
  clearTimeout(selectionTimer);
  selectionTimer = setTimeout(reportSelection, 200);
}

function removeHighlights(slot) {
  if (slot.marks) {
    slot.marks.remove();
    slot.marks = null;
  }
}

function highlightRects(nodes, item, origin) {
  const lengths = nodes.map((node) => node.length);
  const from = pointAtOffset(lengths, item.start, 'start');
  const to = pointAtOffset(lengths, item.end, 'end');
  if (!from || !to) return [];
  const range = document.createRange();
  const rects = [];
  for (let i = from.index; i <= to.index; i++) {
    const node = nodes[i];
    const start = i === from.index ? from.offset : 0;
    const end = i === to.index ? to.offset : node.length;
    if (end <= start) continue;
    range.setStart(node, start);
    range.setEnd(node, end);
    for (const rect of range.getClientRects()) {
      if (rect.width > 0 && rect.height > 0) {
        rects.push({
          left: rect.left - origin.left,
          top: rect.top - origin.top,
          width: rect.width,
          height: rect.height,
        });
      }
    }
  }
  return rects;
}

function renderHighlights(slot) {
  removeHighlights(slot);
  const layer = slot.text;
  const items = highlights.filter((item) => item.page === slot.index + 1);
  if (!layer || !textLayers.has(layer) || items.length === 0) return;
  const nodes = textNodesOf(layer);
  const origin = slot.page.getBoundingClientRect();
  const marks = document.createElement('div');
  marks.className = 'highlights';
  for (const item of items) {
    const group = document.createElement('div');
    group.className = 'highlight';
    group.dataset.id = item.id;
    for (const rect of highlightRects(nodes, item, origin)) {
      const box = document.createElement('div');
      box.style.left = `${rect.left}px`;
      box.style.top = `${rect.top}px`;
      box.style.width = `${rect.width}px`;
      box.style.height = `${rect.height}px`;
      group.appendChild(box);
    }
    if (group.firstChild) marks.appendChild(group);
  }
  slot.page.insertBefore(marks, layer);
  slot.marks = marks;
}

function setHighlights(items) {
  highlights = Array.isArray(items) ? items : [];
  for (const slot of slots) renderHighlights(slot);
}

function highlightAt(x, y) {
  for (const box of document.querySelectorAll('.highlight > div')) {
    const rect = box.getBoundingClientRect();
    if (
      x >= rect.left - HIT_SLOP &&
      x <= rect.right + HIT_SLOP &&
      y >= rect.top - HIT_SLOP &&
      y <= rect.bottom + HIT_SLOP
    )
      return box.parentElement.dataset.id;
  }
  return null;
}

function clearSelection() {
  const selection = window.getSelection();
  if (selection) selection.removeAllRanges();
  selectionLock = null;
}

function textBoundary(layer, atEnd) {
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  if (!node) return null;
  if (!atEnd) return { node, offset: 0 };
  let last = node;
  while ((node = walker.nextNode())) last = node;
  return { node: last, offset: last.length };
}

function keepFocusOnPage(selection, page) {
  const layer = slots[page - 1] && slots[page - 1].text;
  if (!layer || !layer.contains(selection.anchorNode) || layer.contains(selection.focusNode))
    return;
  const bounds = document.createRange();
  bounds.selectNodeContents(layer);
  const side = bounds.comparePoint(selection.focusNode, selection.focusOffset);
  if (side === 0) return;
  const edge = textBoundary(layer, side > 0);
  if (edge) {
    selection.setBaseAndExtent(
      selection.anchorNode,
      selection.anchorOffset,
      edge.node,
      edge.offset,
    );
  }
}

function updateSelectionLock(selection) {
  if (!horizontal || !selection || selection.rangeCount === 0 || selection.isCollapsed) {
    selectionLock = null;
    return;
  }
  if (selectionLock === null) selectionLock = currentPosition().page;
  keepFocusOnPage(selection, selectionLock);
}

let selectionPointerDown = false;
let modernSelection;
let previousRange = null;

function usesModernSelection() {
  if (modernSelection === undefined) {
    const brand =
      navigator.userAgentData &&
      navigator.userAgentData.brands.find((entry) => entry.brand === 'Chromium');
    const version = brand
      ? brand.version
      : (/\bChrome\/(\d+)\b/.exec(navigator.userAgent) || [])[1];
    modernSelection = !!version && parseInt(version, 10) >= 148;
  }
  return modernSelection;
}

function markSelectingLayers(selection) {
  const active = new Set();
  for (let i = 0; i < selection.rangeCount; i++) {
    const range = selection.getRangeAt(i);
    if (range.collapsed && !selectionPointerDown) continue;
    for (const layer of textLayers.keys()) {
      if (range.intersectsNode(layer)) active.add(layer);
    }
  }
  for (const [layer, end] of textLayers) {
    if (active.has(layer)) layer.classList.add('selecting');
    else resetTextLayer(end, layer);
  }
}

// Port of pdf.js TextLayerBuilder's selection guard (web/pdf_viewer.mjs): older Chromium
// resolves a drag point outside the text spans to an arbitrary spot in the layer, so the
// selection jumps unless .endOfContent sits right behind the moving end.
function followSelectionEnd(selection) {
  const range = selection.getRangeAt(0);
  const modifyStart =
    previousRange &&
    (range.compareBoundaryPoints(Range.END_TO_END, previousRange) === 0 ||
      range.compareBoundaryPoints(Range.START_TO_END, previousRange) === 0);
  let anchor = modifyStart ? range.startContainer : range.endContainer;
  if (anchor.nodeType === Node.TEXT_NODE) anchor = anchor.parentNode;
  if (!modifyStart && range.endOffset === 0) {
    do {
      while (!anchor.previousSibling) anchor = anchor.parentNode;
      anchor = anchor.previousSibling;
    } while (!anchor.childNodes.length);
  }
  const layer = anchor.parentElement && anchor.parentElement.closest('.textLayer');
  const end = textLayers.get(layer);
  if (end) {
    end.style.width = layer.style.width;
    end.style.height = layer.style.height;
    end.style.userSelect = 'text';
    anchor.parentElement.insertBefore(end, modifyStart ? anchor : anchor.nextSibling);
  }
  previousRange = range.cloneRange();
}

document.addEventListener('selectionchange', () => {
  const selection = document.getSelection();
  updateSelectionLock(selection);
  if (!selection || selection.rangeCount === 0) {
    textLayers.forEach(resetTextLayer);
    previousRange = null;
    scheduleSelectionReport();
    return;
  }
  markSelectingLayers(selection);
  if (!usesModernSelection()) followSelectionEnd(selection);
  scheduleSelectionReport();
});

function turn(delta) {
  const position = currentPosition();
  if (!horizontal && delta < 0 && position.offset > 0.02) {
    scrollToPosition(position.page, 0, true);
    return;
  }
  scrollToPosition(position.page + delta, 0, true);
}

let pointer = null;
document.addEventListener(
  'pointerdown',
  (event) => {
    selectionPointerDown = true;
    pointer = event.isPrimary
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, time: Date.now() }
      : null;
  },
  { passive: true },
);
document.addEventListener('pointercancel', () => {
  pointer = null;
  selectionPointerDown = false;
});
document.addEventListener(
  'pointerup',
  (event) => {
    selectionPointerDown = false;
    textLayers.forEach(resetTextLayer);
    const start = pointer;
    pointer = null;
    if (!start || start.id !== event.pointerId) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) return;
    if (Date.now() - start.time > 350) return;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed) {
      selection.removeAllRanges();
      return;
    }
    if (event.target && event.target.closest && event.target.closest('a')) return;
    const highlight = highlightAt(event.clientX, event.clientY);
    if (highlight) {
      post({ type: 'highlightTap', id: highlight });
      return;
    }
    const vv = window.visualViewport;
    const x = vv ? (event.clientX - vv.offsetLeft) / vv.width : event.clientX / window.innerWidth;
    post({ type: 'tap', x: round4(clamp01(x)) });
  },
  { passive: true },
);

let zoomTimer = null;
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', () => {
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(ensureRendered, 250);
  });
  window.visualViewport.addEventListener('scroll', () => {
    clearTimeout(reportTimer);
    reportTimer = setTimeout(() => report(false), 250);
  });
}

let resizeTimer = null;
window.addEventListener('resize', () => {
  if (total === 0) return;
  const before = horizontal;
  clearTimeout(resizeTimer);
  if (before !== window.innerWidth <= window.innerHeight) relayout();
  else resizeTimer = setTimeout(relayout, 120);
});
scroller.addEventListener('scroll', onScroll, { passive: true });

window.dreadViewer = {
  receive(command) {
    if (command && command.type === 'highlights') {
      setHighlights(command.items);
      return;
    }
    if (!command || total === 0) return;
    if (command.type === 'clearSelection') {
      clearSelection();
    } else if (command.type === 'goTo') {
      clearSelection();
      scrollToPosition(command.page, command.offset || 0, false);
      report(true);
      ensureRendered();
    } else if (command.type === 'turn') {
      clearSelection();
      turn(command.delta);
    } else if (command.type === 'theme') {
      applyTheme(command.background, command.mode);
    }
  },
};

async function start() {
  applyTheme(config.background, config.mode);
  try {
    const worker = await startWorker(PDF_WORKER_SOURCE);
    if (worker) window.pdfjsLib.GlobalWorkerOptions.workerPort = worker;
    else await startFakeWorker(PDF_WORKER_SOURCE);
    const data = await loadBytes(config.fileUri);
    pdf = await window.pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
    total = pdf.numPages;
    const first = await pdf.getPage(1);
    const natural = first.getViewport({ scale: 1 });
    baseSize = { width: natural.width, height: natural.height };
    sizes[0] = baseSize;
    createSlots();
    layout();
    suppressReport = true;
    scrollToPosition(state.page, state.offset, false);
    await renderSlot(slots[state.page - 1]);
    post({ type: 'ready', totalPages: total });
    suppressReport = false;
    reported = { page: state.page, offset: state.offset };
    post({ type: 'position', page: state.page, offset: state.offset, totalPages: total });
    ensureRendered();
  } catch (error) {
    post({ type: 'error', message: (error && error.message) || 'Could not open this PDF' });
  }
}

start();

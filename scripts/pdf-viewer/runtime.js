const MAX_PIXELS = 12000000;
const PAGE_THEMES = {
  light: { page: '#ffffff', filter: 'none' },
  sepia: { page: '#f8f1e2', filter: 'sepia(0.28) brightness(0.98)' },
  dark: { page: '#262422', filter: 'invert(0.88) hue-rotate(180deg) brightness(1.05)' },
};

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

function applyTheme(background, mode) {
  const theme = PAGE_THEMES[mode] || PAGE_THEMES.light;
  document.documentElement.style.setProperty('--bg', background || '#f7f4ee');
  document.documentElement.style.setProperty('--page', theme.page);
  document.documentElement.style.setProperty('--filter', theme.filter);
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
    slot.text.remove();
    slot.text = null;
  }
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
      if (slot.text) slot.text.remove();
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
    pointer = event.isPrimary
      ? { id: event.pointerId, x: event.clientX, y: event.clientY, time: Date.now() }
      : null;
  },
  { passive: true },
);
document.addEventListener('pointercancel', () => {
  pointer = null;
});
document.addEventListener(
  'pointerup',
  (event) => {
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
    if (!command || total === 0) return;
    if (command.type === 'goTo') {
      scrollToPosition(command.page, command.offset || 0, false);
      report(true);
      ensureRendered();
    } else if (command.type === 'turn') {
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

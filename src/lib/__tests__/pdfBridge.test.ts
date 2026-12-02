import { decodeViewerEvent, encodeViewerCommand } from '../pdfBridge';

describe('encodeViewerCommand', () => {
  it('wraps a command into an injectable script', () => {
    const script = encodeViewerCommand({ type: 'goTo', page: 4, offset: 0.25 });
    expect(script).toBe(
      'window.dreadViewer&&window.dreadViewer.receive({"type":"goTo","page":4,"offset":0.25});true;',
    );
  });

  it('escapes characters that would break out of the script', () => {
    const script = encodeViewerCommand({ type: 'theme', background: '</script> ', mode: 'dark' });
    expect(script).not.toContain('</script>');
    expect(script).not.toContain(' ');
  });
});

describe('decodeViewerEvent', () => {
  it('reads a position update', () => {
    expect(decodeViewerEvent('{"type":"position","page":3,"offset":0.5,"totalPages":10}')).toEqual({
      type: 'position',
      page: 3,
      offset: 0.5,
      totalPages: 10,
    });
  });

  it('reads taps, readiness and errors', () => {
    expect(decodeViewerEvent('{"type":"tap","x":0.1}')).toEqual({ type: 'tap', x: 0.1 });
    expect(decodeViewerEvent('{"type":"ready","totalPages":7}')).toEqual({
      type: 'ready',
      totalPages: 7,
    });
    expect(decodeViewerEvent('{"type":"error","message":"broken"}')).toEqual({
      type: 'error',
      message: 'broken',
    });
  });

  it('rejects malformed or unknown messages', () => {
    expect(decodeViewerEvent('not json')).toBeNull();
    expect(decodeViewerEvent('{"type":"position","page":"3"}')).toBeNull();
    expect(decodeViewerEvent('{"type":"position","page":0,"offset":0,"totalPages":3}')).toBeNull();
    expect(decodeViewerEvent('{"type":"tap","x":2}')).toBeNull();
    expect(decodeViewerEvent('{"type":"hello"}')).toBeNull();
  });
});

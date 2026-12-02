import { DEFAULT_SERVER_URL, normalizeServerUrl } from '../serverUrl';

describe('normalizeServerUrl', () => {
  it('keeps an explicit scheme and strips trailing slashes', () => {
    expect(normalizeServerUrl('https://books.example.org/')).toBe('https://books.example.org');
  });

  it('strips a trailing /api path', () => {
    expect(normalizeServerUrl('https://books.example.org/api/')).toBe('https://books.example.org');
  });

  it('defaults public hosts to https', () => {
    expect(normalizeServerUrl('books.example.org')).toBe('https://books.example.org');
  });

  it('defaults LAN hosts to http', () => {
    expect(normalizeServerUrl('192.168.1.20:8080')).toBe('http://192.168.1.20:8080');
    expect(normalizeServerUrl('localhost:8080')).toBe('http://localhost:8080');
    expect(normalizeServerUrl('nas.local:8080')).toBe('http://nas.local:8080');
  });

  it('trims whitespace and keeps sub paths', () => {
    expect(normalizeServerUrl('  https://example.org/dread  ')).toBe('https://example.org/dread');
  });

  it('rejects empty input', () => {
    expect(() => normalizeServerUrl('   ')).toThrow();
  });
});

describe('DEFAULT_SERVER_URL', () => {
  it('is empty unless the build sets EXPO_PUBLIC_DEFAULT_SERVER_URL', () => {
    expect(DEFAULT_SERVER_URL).toBe('');
  });

  it('takes the build-time EXPO_PUBLIC_DEFAULT_SERVER_URL', () => {
    jest.resetModules();
    process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL = 'https://books.example.org';
    try {
      const fresh = jest.requireActual<typeof import('../serverUrl')>('../serverUrl');
      expect(fresh.DEFAULT_SERVER_URL).toBe('https://books.example.org');
    } finally {
      delete process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL;
    }
  });
});

const LAN_HOST =
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[^/:]+\.local(:|$|\/)|[^./:]+(:|$|\/))/i;

export function normalizeServerUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new Error('Server URL is required');
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `${LAN_HOST.test(trimmed) ? 'http' : 'https'}://${trimmed}`;
  return withScheme.replace(/\/+$/, '').replace(/\/api$/i, '');
}

export const DEFAULT_SERVER_URL = process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL ?? '';

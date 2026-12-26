import { vi } from 'vitest';

/** Captures the Blobs every download hands to URL.createObjectURL, without navigating. */
export function captureDownloads(): Blob[] {
  const blobs: Blob[] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => {
    blobs.push(b as Blob);
    return 'blob:test';
  });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  return blobs;
}

/** Waits past the debounce that keeps the address bar in sync. */
export const settle = (ms = 400): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Everything the page keeps in localStorage, as one string. */
export function storageDump(): string {
  let out = '';
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    out += `${k}=${localStorage.getItem(k)}\n`;
  }
  return out;
}

/** The URL with every ?s= value decoded, so a test can search the shared state as text. */
export function decodedUrl(): string {
  const params = new URLSearchParams(location.search);
  const s = params.get('s');
  if (!s) return location.href;
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return `${location.href}\n${new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))}`;
}

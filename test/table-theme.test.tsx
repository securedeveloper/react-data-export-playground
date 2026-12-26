// The HTML-table export with computed styles must give a readable file in Excel
// (white background) whatever theme the page is in: it exports the light theme.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Color, Style } from 'javascript-excel';
import { read } from 'javascript-excel/read';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import css from '../src/index.css?inline';
import { captureDownloads } from './helpers';

let blobs: Blob[] = [];
let style: HTMLStyleElement;
beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/?tab=table');
  blobs = captureDownloads();
  style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
});
afterEach(() => {
  vi.restoreAllMocks();
  style.remove();
  document.documentElement.classList.remove('dark');
});

const hex = (c: Color | undefined): string | undefined => (typeof c === 'string' ? c : c && 'rgb' in c ? c.rgb : undefined)?.replace(/^#/, '').slice(-6);
function luminance(h: string): number {
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const fillHex = (f: Style['fill']): string | undefined =>
  typeof f === 'string' ? hex(f) : f && 'pattern' in f && f.pattern === 'solid' ? hex(f.fgColor) : undefined;
const contrast = (a: string, b: string) => {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1! + 0.05) / (l2! + 0.05);
};

async function exportedCells(theme: 'light' | 'dark') {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  localStorage.setItem('rde-pg:theme', theme);
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Export orders.xlsx' }));
  await waitFor(() => expect(blobs).toHaveLength(1));
  const { workbook } = await read(blobs[0]!);
  return Array.from(workbook.sheets[0]!.rows, (r) => Array.from(r ?? [], (c) => c)).flat().filter((c) => c && c.value !== null && c.value !== undefined && c.value !== '');
}

describe('HTML table export with computed styles', () => {
  for (const theme of ['light', 'dark'] as const) {
    it(`writes readable colours in ${theme} mode`, async () => {
      const cells = await exportedCells(theme);
      expect(cells.length).toBeGreaterThan(10);
      for (const cell of cells) {
        const fg = hex(cell!.style?.font?.color) ?? '000000';
        const bg = fillHex(cell!.style?.fill) ?? 'FFFFFF';
        expect(contrast(fg, bg), `${String(cell!.value)}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  it('writes the same styles in dark mode as in light mode', async () => {
    const light = await exportedCells('light');
    blobs.length = 0;
    document.body.innerHTML = '';
    const dark = await exportedCells('dark');
    expect(dark.map((c) => c!.style)).toEqual(light.map((c) => c!.style));
  });
});

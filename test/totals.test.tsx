import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { read } from 'javascript-excel/read';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { generateDatasetCode } from '../src/lib/codegen';
import { DEFAULT_OPTIONS, datasetFor } from '../src/lib/options';
import { SAMPLES } from '../src/lib/samples';
import { captureDownloads } from './helpers';

let blobs: Blob[] = [];
beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  blobs = captureDownloads();
});
afterEach(() => vi.restoreAllMocks());

const values = async (blob: Blob) => {
  const { workbook } = await read(blob);
  return Array.from(workbook.sheets[0]!.rows, (r) => Array.from(r ?? [], (c) => c?.value ?? null));
};

describe('the "Totals row" checkbox', () => {
  it('writes the sum row when on', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Download sales.xlsx' }));
    await waitFor(() => expect(blobs).toHaveLength(1));
    const rows = await values(blobs[0]!);
    expect(rows).toHaveLength(7);
    expect(rows[6]![0]).toBe('Total');
  });

  it('writes no sum row when off (read back with javascript-excel)', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText('Totals row'));
    await user.click(screen.getByRole('button', { name: 'Download sales.xlsx' }));
    await waitFor(() => expect(blobs).toHaveLength(1));
    const rows = await values(blobs[0]!);
    expect(rows).toHaveLength(6);
    expect(rows.flat()).not.toContain('Total');
    expect(screen.getByLabelText('Generated code').textContent).not.toContain('total:');
  });

  it('the CSV example (totals off) has no sum row', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /CSV for European Excel/ }));
    await user.click(screen.getByRole('button', { name: 'Download inventory.csv' }));
    await waitFor(() => expect(blobs).toHaveLength(1));
    const lines = (await blobs[0]!.text()).replace(/^\uFEFF/, '').split('\r\n').filter(Boolean);
    const dataRows = SAMPLES.find((s) => s.id === 'inventory')!.dataset.data.length;
    expect(lines).toHaveLength(1 + dataRows);
  });
});

describe('datasetFor', () => {
  it('removes total from every column, grouped ones included, only when totals are off', () => {
    const sales = SAMPLES[0]!.dataset;
    expect(JSON.stringify(datasetFor(sales, { ...DEFAULT_OPTIONS, totals: false }))).not.toContain('"total"');
    expect(datasetFor(sales, DEFAULT_OPTIONS)).toBe(sales);
    expect(JSON.stringify(sales)).toContain('"total"');
    expect(generateDatasetCode(datasetFor(sales, { ...DEFAULT_OPTIONS, totals: false }), { ...DEFAULT_OPTIONS, totals: false }, '1.0.0').code).not.toContain('total');
  });
});

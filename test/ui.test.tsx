import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VERSION as ENGINE_VERSION } from 'javascript-excel';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { captureDownloads } from './helpers';

let blobs: Blob[] = [];
let osDark = false;
let listeners: Array<(e: { matches: boolean }) => void> = [];
beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  document.documentElement.classList.remove('dark');
  blobs = captureDownloads();
  osDark = false;
  listeners = [];
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      get matches() {
        return query.includes('dark') && osDark;
      },
      media: query,
      addEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.push(l),
      removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => (listeners = listeners.filter((x) => x !== l)),
    })),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('theme', () => {
  it('follows the OS and saves nothing until the user picks one', async () => {
    osDark = true;
    render(<App />);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('rde-pg:theme')).toBeNull();

    osDark = false;
    for (const l of listeners) l({ matches: false });
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(false));
    expect(localStorage.getItem('rde-pg:theme')).toBeNull();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(localStorage.getItem('rde-pg:theme')).toBe('dark');
    for (const l of listeners) l({ matches: false });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('keeps a saved choice over the OS setting', () => {
    osDark = true;
    localStorage.setItem('rde-pg:theme', 'light');
    render(<App />);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});

describe('export status', () => {
  it('resets the status and the file size when another example is picked', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Download sales.xlsx' }));
    await waitFor(() => expect(blobs).toHaveLength(1));
    expect(await screen.findByText(/Saved sales\.xlsx/)).toBeTruthy();
    const metrics = screen.getByLabelText('Performance');
    expect(within(metrics).getByText('File size').nextElementSibling!.textContent).not.toBe('–');

    await user.click(screen.getByRole('button', { name: /Payroll with formats/ }));
    expect(screen.queryByText(/Saved sales\.xlsx/)).toBeNull();
    expect(within(screen.getByLabelText('Performance')).getByText('File size').nextElementSibling!.textContent).toBe('–');
    expect(within(screen.getByLabelText('Performance')).getByText('Last export').nextElementSibling!.textContent).toBe('–');
  });
});

describe('export status, same data', () => {
  it('resets the status and the file size when the example picked uses the data already loaded', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Download sales.xlsx' }));
    await waitFor(() => expect(blobs).toHaveLength(1));
    expect(await screen.findByText(/Saved sales\.xlsx/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Sales report/ }));
    expect(screen.queryByText(/Saved sales\.xlsx/)).toBeNull();
    const metrics = within(screen.getByLabelText('Performance'));
    expect(metrics.getByText('File size').nextElementSibling!.textContent).toBe('–');
    expect(metrics.getByText('Last export').nextElementSibling!.textContent).toBe('–');
  });
});

describe('code panel', () => {
  it('puts "Copy code" in a bar above the code instead of over it', () => {
    render(<App />);
    const button = screen.getByRole('button', { name: 'Copy code' });
    const pre = screen.getByLabelText('Generated code');
    expect(button.closest('.absolute')).toBeNull();
    expect(pre.contains(button)).toBe(false);
    expect(button.compareDocumentPosition(pre) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('versions', () => {
  it('shows the javascript-excel version the page runs', () => {
    render(<App />);
    expect(screen.getByRole('contentinfo').textContent).toContain(`javascript-excel ${ENGINE_VERSION}`);
  });
});

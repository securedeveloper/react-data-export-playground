// "It stays in your browser. Nothing is uploaded": the contents of a file the user
// opens must never reach the address bar (sent to the server on reload) or storage.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { HISTORY_KEY } from '../src/lib/history';
import { encodeState } from '../src/lib/share';
import { captureDownloads, decodedUrl, settle, storageDump } from './helpers';

const SECRET_CSV = 'Customer,Card,Balance\r\nZebulon Quixote,4111-2222-3333-4444,98765.43\r\nPhilippa Marchbanks,5500-6600-7700-8800,1234.56\r\n';
const SECRETS = ['Zebulon', 'Quixote', '4111-2222', '98765.43', 'Philippa', 'Marchbanks', '1234.56'];

let blobs: Blob[] = [];
beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  blobs = captureDownloads();
});
afterEach(() => vi.restoreAllMocks());

async function upload(user: ReturnType<typeof userEvent.setup>, name = 'clients.csv', text = SECRET_CSV) {
  await user.upload(screen.getByLabelText('Upload a .csv or .json dataset'), new File([text], name, { type: 'text/csv' }));
  await waitFor(() => expect((screen.getByLabelText('Dataset (JSON)') as HTMLTextAreaElement).value).toContain('Zebulon Quixote'));
}

describe('an uploaded file stays in the browser', () => {
  it('keeps every cell value out of the URL and localStorage, also after an export', async () => {
    const user = userEvent.setup();
    render(<App />);
    await upload(user);
    await settle();

    await user.click(screen.getByRole('button', { name: 'Download clients.xlsx' }));
    await waitFor(() => expect(blobs).toHaveLength(1));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')).toHaveLength(1));
    await settle();

    const url = decodedUrl();
    const stored = storageDump();
    for (const secret of SECRETS) {
      expect(url).not.toContain(secret);
      expect(stored).not.toContain(secret);
    }
    // Neither does the file's name.
    expect(url).not.toContain('clients');
    expect(stored).not.toContain('clients');
  });

  it('keeps the uploaded file name out of the URL, storage and history state until the user types a name', async () => {
    const user = userEvent.setup();
    render(<App />);
    await upload(user, 'salaries-jane-doe.csv');
    expect(screen.getByRole('button', { name: 'Download salaries-jane-doe.xlsx' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Download salaries-jane-doe.xlsx' }));
    await waitFor(() => expect(blobs).toHaveLength(1));
    await waitFor(() => expect(JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')).toHaveLength(1));
    await settle();

    const everywhere = () => [decodedUrl(), storageDump(), JSON.stringify({ ...sessionStorage }), JSON.stringify(window.history.state ?? null)].join('\n');
    expect(everywhere()).not.toMatch(/jane|salaries/i);

    // A name the user types is a setting again and may be shared.
    const name = screen.getByLabelText('File name');
    await user.clear(name);
    await user.type(name, 'q3-report');
    await settle();
    expect(decodedUrl()).toContain('q3-report');
    expect(everywhere()).not.toMatch(/jane|salaries/i);
  });

  it('keeps edited data out of the link too, and says the link holds the settings only', async () => {
    const user = userEvent.setup();
    render(<App />);
    await upload(user);
    expect(screen.getByText(/your data is not included in the link/i)).toBeTruthy();

    await user.selectOptions(screen.getByLabelText('Sample dataset'), 'employees');
    expect(screen.queryByText(/your data is not included in the link/i)).toBeNull();
  });

  it('still opens an old link that carries the data, then removes the data from the address bar', async () => {
    const old = { o: { filename: 'legacy-link' }, d: { columns: [{ title: 'Name', key: 'name' }], data: [{ name: 'Zebulon Quixote' }] } };
    window.history.replaceState(null, '', `/?s=${encodeState(old)}`);
    render(<App />);
    expect((screen.getByLabelText('Dataset (JSON)') as HTMLTextAreaElement).value).toContain('Zebulon Quixote');
    expect(screen.getByRole('button', { name: 'Download legacy-link.xlsx' })).toBeTruthy();
    await settle();
    expect(decodedUrl()).not.toContain('Zebulon');
    expect(decodedUrl()).toContain('legacy-link');
  });

  it('removes data from history entries saved by earlier versions', async () => {
    const old = { o: { filename: 'old' }, d: { columns: [{ title: 'Name', key: 'name' }], data: [{ name: 'Zebulon Quixote' }] } };
    const entry = { id: '1-abc', at: 1, tab: 'dataset', api: 'exportDataset', filename: 'old.xlsx', bytes: 10, rows: 1, ms: 1, search: `?s=${encodeState(old)}` };
    localStorage.setItem(HISTORY_KEY, JSON.stringify([entry]));
    render(<App />);
    expect(screen.getByText('old.xlsx')).toBeTruthy();
    expect(storageDump()).not.toContain('Zebulon');
    expect(storageDump()).not.toContain(encodeState(old));
  });
});

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { refreshSession } from './lib/api';
import { session } from './lib/session';
import { RequireAuth } from './RequireAuth';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function LoginProbe() {
  const from = (useLocation().state as { from?: string } | null)?.from;
  return <p>login page, from={from}</p>;
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginProbe />} />
        <Route
          path="*"
          element={
            <RequireAuth>
              <h1>Protected</h1>
            </RequireAuth>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

describe('RequireAuth / refreshSession (SEC-05, critique T-004 #1, #7)', () => {
  beforeEach(() => session.reset());
  afterEach(() => vi.unstubAllGlobals());

  it('network failure on refresh → offline ErrorState, stays on the page (no /login)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderAt('/x?y=1');
    expect(await screen.findByRole('heading', { level: 1, name: "You're offline" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText(/login page/)).not.toBeInTheDocument();
    expect(session.get().status).toBe('offline');
  });

  it('5xx on refresh is treated as offline, not as signed out', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 503)));
    expect(await refreshSession()).toBe('offline');
    expect(session.get().status).toBe('offline');
  });

  it('network failure keeps an in-memory authenticated session', async () => {
    session.setToken('at', { id: 'u1' });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    expect(await refreshSession()).toBe('offline');
    expect(session.getToken()).toBe('at');
  });

  it.each([401, 403])('%i on refresh → /login with pathname + search preserved', async (status) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, status)));
    renderAt('/orders/42?tab=past&page=2');
    expect(await screen.findByText('login page, from=/orders/42?tab=past&page=2')).toBeInTheDocument();
    expect(session.get().status).toBe('anonymous');
  });

  it('Retry re-runs the refresh and recovers', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(json({ accessToken: 'at', user: { id: 'u1' } }));
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/');
    await user.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Protected' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('re-checks automatically when the browser comes back online', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(json({ accessToken: 'at' })),
    );
    renderAt('/');
    await screen.findByRole('heading', { level: 1, name: "You're offline" });
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(await screen.findByRole('heading', { name: 'Protected' })).toBeInTheDocument();
  });
});

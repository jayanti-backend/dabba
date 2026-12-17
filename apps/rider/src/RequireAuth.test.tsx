import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { refreshSession } from './lib/api';
import { PROFILE_KEY, session } from './lib/session';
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
              <h1>Route</h1>
            </RequireAuth>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

describe('rider RequireAuth offline (RIDAPP-FR-3, critique T-004 #1)', () => {
  beforeEach(() => {
    localStorage.clear();
    session.reset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('offline reload with cached profile renders the app, not /login', async () => {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ id: 'r1', name: 'Ravi' }));
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderAt('/route');
    expect(await screen.findByRole('heading', { name: 'Route' })).toBeInTheDocument();
    expect(screen.queryByText(/login page/)).not.toBeInTheDocument();
    expect(session.get()).toEqual({ status: 'offline', profile: { id: 'r1', name: 'Ravi' } });
  });

  it('offline with no cached profile shows retry, not /login', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderAt('/route');
    expect(await screen.findByRole('heading', { level: 1, name: "You're offline" })).toBeInTheDocument();
    expect(screen.queryByText(/login page/)).not.toBeInTheDocument();
  });

  it('401 clears cached profile and redirects to /login with return path', async () => {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ id: 'r1' }));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 401)));
    renderAt('/route?stop=3');
    expect(await screen.findByText('login page, from=/route?stop=3')).toBeInTheDocument();
    expect(localStorage.getItem(PROFILE_KEY)).toBeNull();
  });

  it('only whitelisted profile fields are persisted; tokens never stored', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(json({ accessToken: 'secret-at', user: { id: 'r1', name: 'Ravi', phone: '+919800000000' } })),
    );
    expect(await refreshSession()).toBe('authenticated');
    const stored = JSON.stringify({ ...localStorage });
    expect(stored).not.toContain('secret-at');
    expect(stored).not.toContain('+919800000000');
    expect(JSON.parse(localStorage.getItem(PROFILE_KEY)!)).toEqual({ id: 'r1', name: 'Ravi' });
  });
});

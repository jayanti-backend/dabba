import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { App } from './App';
import { session } from './lib/session';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('admin app shell', () => {
  beforeEach(() => session.reset());
  afterEach(() => vi.unstubAllGlobals());

  it('renders the admin login screen', () => {
    vi.stubGlobal('fetch', vi.fn());
    renderAt('/login');
    expect(screen.getByRole('heading', { level: 1, name: 'Admin log in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mobile number')).toBeInTheDocument();
  });

  it('requires a TOTP step after phone OTP, then shows the dashboard', async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ challengeId: 'c1', expiresAt: '', resendAfterSec: 0 }))
      .mockResolvedValueOnce(json({ totpRequired: true, totpChallengeId: 't1' }))
      .mockResolvedValueOnce(json({ accessToken: 'at', user: { scopes: ['ops'] } }));
    vi.stubGlobal('fetch', fetchMock);
    renderAt('/login');

    await user.type(screen.getByLabelText('Mobile number'), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(await screen.findByLabelText('One-time code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    await user.type(await screen.findByLabelText('6-digit code'), '654321');
    await user.click(screen.getByRole('button', { name: 'Verify' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      '/api/v1/auth/otp/request',
      '/api/v1/auth/otp/verify',
      '/api/v1/auth/totp/verify',
    ]);
    // ops-only user: finance group hidden
    expect(screen.queryByRole('link', { name: 'Ledger' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
  });

  describe('scope-aware nav fails closed (ADMAPP-BR-2, critique T-004 #2)', () => {
    beforeEach(() => vi.stubGlobal('fetch', vi.fn()));

    it.each([
      ['no scopes field', {}],
      ['null user', null],
      ['malformed scopes', { scopes: 'finance' }],
    ])('hides finance (and ops) when %s', (_name, user) => {
      session.setToken('at', user);
      renderAt('/policies');
      expect(screen.queryByRole('link', { name: 'Ledger' })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Policies' })).toBeInTheDocument();
    });

    it('shows finance only with the finance scope', () => {
      session.setToken('at', { scopes: ['finance'] });
      renderAt('/policies');
      expect(screen.getByRole('link', { name: 'Ledger' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument();
    });
  });
});

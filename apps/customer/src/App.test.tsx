import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { App } from './App';
import { session } from './lib/session';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('customer app shell', () => {
  beforeEach(() => {
    session.reset();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders the OTP login screen', () => {
    renderAt('/login');
    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mobile number')).toHaveAttribute('type', 'tel');
    expect(screen.getByRole('button', { name: 'Send code' })).toBeInTheDocument();
  });

  it('redirects to login when the refresh cookie is not valid', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toBe('/api/v1/auth/refresh');
    expect(init).toMatchObject({ credentials: 'include', headers: expect.objectContaining({ 'X-Dabba-Client': '1' }) });
  });

  it('shows the layout with bottom nav when authenticated', () => {
    session.setToken('t');
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Customer app' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  });
});

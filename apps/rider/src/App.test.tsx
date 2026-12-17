import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { App } from './App';
import { session } from './lib/session';
import { registerServiceWorker } from './sw';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe('rider app shell', () => {
  beforeEach(() => {
    session.reset();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders the OTP login screen with large targets', () => {
    renderAt('/login');
    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mobile number')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send code' })).toHaveClass('btn-lg');
  });

  it('shows the offline sync bar as a polite live region when offline', () => {
    session.setToken('t');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: "Today's route" })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('navigation', { name: 'Rider app' })).toBeInTheDocument();
  });

  it('does not register the service worker outside production', async () => {
    expect(await registerServiceWorker()).toBe('skipped');
  });
});

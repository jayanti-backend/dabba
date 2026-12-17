import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { App } from './App';
import { session } from './lib/session';
import { setLocale, t, tp } from './i18n';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe('cook app shell', () => {
  beforeEach(() => {
    session.reset();
    setLocale('en');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('renders the OTP login screen with large targets', () => {
    renderAt('/login');
    expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mobile number')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send code' })).toHaveClass('btn-lg');
  });

  it('switches login copy to Hindi and sets <html lang>', () => {
    renderAt('/login');
    act(() => setLocale('hi'));
    expect(document.documentElement.lang).toBe('hi');
    expect(screen.getByRole('heading', { level: 1, name: 'लॉग इन' })).toBeInTheDocument();
    expect(screen.getByLabelText('मोबाइल नंबर')).toBeInTheDocument();
  });

  it('shows Today with the persistent "I can\'t cook" action when authenticated', () => {
    session.setToken('t');
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: "Today's orders" })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "I can't cook" })).toHaveAttribute('href', '/unavailable');
    expect(screen.getByRole('navigation', { name: 'Cook app' })).toBeInTheDocument();
  });
});

describe('i18n t()', () => {
  afterEach(() => setLocale('en'));
  it('interpolates, pluralises and falls back to English', () => {
    expect(tp('meals.count', 1)).toBe('1 meal');
    expect(tp('meals.count', 12)).toBe('12 meals');
    setLocale('hi');
    expect(t('nav.today')).toBe('आज');
    expect(t('page.prices')).toBe('Plan prices'); // not yet translated → en
    expect(t('login.codeHint', { phone: '+91 ••••• 43210' })).toBe('Sent to +91 ••••• 43210.');
  });
});

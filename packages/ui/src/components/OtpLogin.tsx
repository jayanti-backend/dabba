import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from './Button';
import { Field } from './Field';
import { Page } from './Layout';

export type AuthCardProps = { appName: string; title: string; children: ReactNode; simple?: boolean };

/** Centered card used by login / verification screens (outside the AppShell). */
export function AuthCard({ appName, title, children, simple }: AuthCardProps) {
  return (
    <main id="main" className={simple ? 'auth-wrap simple' : 'auth-wrap'}>
      <div className="card auth-card">
        <div className="auth-brand">
          <span className="logo" aria-hidden="true">
            D
          </span>
          {appName}
        </div>
        <Page title={title} titleSuffix={appName}>
          {children}
        </Page>
      </div>
    </main>
  );
}

export type OtpLoginMessages = {
  phoneTitle: string;
  codeTitle: string;
  phoneLabel: string;
  phoneHint: string;
  phoneInvalid: string;
  sendCode: string;
  codeLabel: string;
  codeHint: (maskedPhone: string) => string;
  codeInvalid: string;
  verify: string;
  resend: string;
  resendIn: (s: number) => string;
  changeNumber: string;
  genericError: string;
};

export const defaultOtpLoginMessages: OtpLoginMessages = {
  phoneTitle: 'Log in',
  codeTitle: 'Enter code',
  phoneLabel: 'Mobile number',
  phoneHint: '10-digit Indian mobile number. We will send a one-time code by SMS.',
  phoneInvalid: 'Enter a 10-digit mobile number starting with 6, 7, 8 or 9.',
  sendCode: 'Send code',
  codeLabel: 'One-time code',
  codeHint: (p) => `Sent to ${p}.`,
  codeInvalid: 'Enter the 6-digit code.',
  verify: 'Verify',
  resend: 'Resend code',
  resendIn: (s) => `You can resend in ${s}s`,
  changeNumber: 'Change number',
  genericError: "Something went wrong. Please try again.",
};

export type OtpLoginFormProps = {
  appName: string;
  /** Called with the normalised 10-digit phone. */
  onRequestCode: (phone: string) => Promise<{ resendAfterSec?: number } | void>;
  /** Called with the code; resolve on success, throw Error(message) on failure. */
  onVerifyCode: (code: string) => Promise<void>;
  messages?: Partial<OtpLoginMessages>;
  /** Large targets (cook / rider). */
  simple?: boolean;
  codeLength?: number;
};

export function normalisePhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  const ten = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

/** Phone → OTP login (single input, autocomplete="one-time-code", inputmode numeric). */
export function OtpLoginForm({
  appName,
  onRequestCode,
  onVerifyCode,
  messages,
  simple,
  codeLength = 6,
}: OtpLoginFormProps) {
  const m = { ...defaultOtpLoginMessages, ...messages };
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const size = simple ? 'lg' : 'md';

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  const startTimer = (sec: number) => {
    if (timer.current) clearInterval(timer.current);
    setResendIn(sec);
    if (sec <= 0) return;
    timer.current = setInterval(() => {
      setResendIn((s) => {
        if (s <= 1 && timer.current) clearInterval(timer.current);
        return Math.max(0, s - 1);
      });
    }, 1000);
  };

  const request = async (normalised: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await onRequestCode(normalised);
      setStep('code');
      startTimer(res?.resendAfterSec ?? 30);
    } catch (e) {
      setError(errorMessage(e, m.genericError));
    } finally {
      setBusy(false);
    }
  };

  const submitPhone = (e: FormEvent) => {
    e.preventDefault();
    const n = normalisePhone(phone);
    if (!n) {
      setError(m.phoneInvalid);
      return;
    }
    void request(n);
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!new RegExp(`^\\d{${codeLength}}$`).test(code)) {
      setError(m.codeInvalid);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onVerifyCode(code);
    } catch (err) {
      setError(errorMessage(err, m.genericError));
      setBusy(false);
    }
  };

  const masked = (() => {
    const n = normalisePhone(phone);
    return n ? `+91 ••••• ${n.slice(5)}` : phone;
  })();

  if (step === 'phone') {
    return (
      <AuthCard appName={appName} title={m.phoneTitle} simple={simple}>
        <form className="col" onSubmit={submitPhone} noValidate>
          <Field
            label={m.phoneLabel}
            hint={m.phoneHint}
            error={error ?? undefined}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            name="phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Button type="submit" size={size} block loading={busy}>
            {m.sendCode}
          </Button>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard appName={appName} title={m.codeTitle} simple={simple}>
      <form className="col" onSubmit={submitCode} noValidate>
        <Field
          label={m.codeLabel}
          hint={m.codeHint(masked)}
          error={error ?? undefined}
          className="otp"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          name="code"
          maxLength={codeLength}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
        />
        <Button type="submit" size={size} block loading={busy}>
          {m.verify}
        </Button>
        <div className="row sb wrap">
          <Button
            variant="ghost"
            size={size}
            onClick={() => {
              setStep('phone');
              setCode('');
              setError(null);
            }}
          >
            {m.changeNumber}
          </Button>
          <Button
            variant="ghost"
            size={size}
            disabled={resendIn > 0 || busy}
            onClick={() => {
              const n = normalisePhone(phone);
              if (n) void request(n);
            }}
          >
            {m.resend}
          </Button>
        </div>
        {resendIn > 0 ? <p className="cap">{m.resendIn(resendIn)}</p> : null}
      </form>
    </AuthCard>
  );
}
